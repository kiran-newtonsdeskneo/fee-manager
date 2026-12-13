import { getCreatedAtMillis } from '../data/ops';
import {
  ClassDoc,
  ClassLogDoc,
  MonthSkipDoc,
  TeacherDoc,
  TeacherPayMode,
} from '../types';

export function shiftDaysISO(dateISO: string, deltaDays: number): string {
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateISO;
  const d = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function normalizeLogPeriods(periods: unknown): number {
  const n = Number(periods);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.round(n);
}

export function isClassMonthSkipped(
  monthSkips: MonthSkipDoc[],
  classId: string,
  yyyyMm: string
): boolean {
  if (!classId || !yyyyMm) return false;
  return monthSkips.some(
    (s) =>
      s.active &&
      (s.classId === classId || s.classId === 'ALL') &&
      (s.month === yyyyMm || s.month === 'ALL')
  );
}

export function doesLogBelongToTeacher(log: ClassLogDoc, teacher: TeacherDoc): boolean {
  if (log.teacherId && log.teacherId === teacher.id) return true;
  if (!log.teacherId && teacher.userId && log.teacherUserId === teacher.userId) return true;
  return false;
}

export function computeTeacherPayAmount(params: {
  payMode: TeacherPayMode;
  ratePerClass: number;
  monthlySalary: number;
  periodsCount: number;
}): number {
  const rate = Math.max(0, Math.round(params.ratePerClass || 0));
  const salary = Math.max(0, Math.round(params.monthlySalary || 0));
  const periods = Math.max(0, Math.round(params.periodsCount || 0));

  switch (params.payMode) {
    case 'monthly':
      return salary;
    case 'both':
      return salary + periods * rate;
    case 'per_class':
    default:
      return periods * rate;
  }
}

export interface PerClassPeriodCount {
  classId: string;
  className: string;
  periods: number;
  logs: number;
  skipped: boolean;
}

export interface TeacherMonthDiarySummary {
  teacher: TeacherDoc;
  daysTaught: number;
  totalPeriods: number;
  totalLogs: number;
  countedPeriodsForPay: number;
  countedLogsForPay: number;
  perClass: PerClassPeriodCount[];
  payableAmount: number;
}

export function computeTeacherMonthDiarySummary(params: {
  teacher: TeacherDoc;
  month: string;
  classLogs: ClassLogDoc[];
  classes: ClassDoc[];
  monthSkips: MonthSkipDoc[];
}): TeacherMonthDiarySummary {
  const { teacher, month, classLogs, classes, monthSkips } = params;
  const classMap = new Map<string, ClassDoc>();
  classes.forEach((c) => classMap.set(c.id, c));

  const matchingLogs = classLogs.filter(
    (l) => !l.voided && l.date.startsWith(month) && doesLogBelongToTeacher(l, teacher)
  );

  const uniqueDates = new Set<string>();
  const perClassMap = new Map<string, PerClassPeriodCount>();
  let totalPeriods = 0;
  let countedPeriodsForPay = 0;
  let countedLogsForPay = 0;

  for (const log of matchingLogs) {
    const p = normalizeLogPeriods(log.periods);
    uniqueDates.add(log.date);
    totalPeriods += p;

    const skipped = isClassMonthSkipped(monthSkips, log.classId, month);
    if (!skipped) {
      countedPeriodsForPay += p;
      countedLogsForPay += 1;
    }

    const existing = perClassMap.get(log.classId);
    if (existing) {
      existing.periods += p;
      existing.logs += 1;
    } else {
      perClassMap.set(log.classId, {
        classId: log.classId,
        className: classMap.get(log.classId)?.name || '-',
        periods: p,
        logs: 1,
        skipped,
      });
    }
  }

  const perClass = Array.from(perClassMap.values()).sort((a, b) =>
    a.className.localeCompare(b.className)
  );

  const payableAmount = computeTeacherPayAmount({
    payMode: teacher.payMode,
    ratePerClass: teacher.ratePerClass,
    monthlySalary: teacher.monthlySalary,
    periodsCount: countedPeriodsForPay,
  });

  return {
    teacher,
    daysTaught: uniqueDates.size,
    totalPeriods,
    totalLogs: matchingLogs.length,
    countedPeriodsForPay,
    countedLogsForPay,
    perClass,
    payableAmount,
  };
}

export interface ClassShareTeacherRow {
  teacherKey: string;
  teacherName: string;
  periods: number;
  percentage: number;
}

export interface ClassShareReportRow {
  classDoc: ClassDoc;
  totalPeriods: number;
  teachers: ClassShareTeacherRow[];
}

export function computeClassShareReport(params: {
  month: string;
  classes: ClassDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
}): ClassShareReportRow[] {
  const { month, classes, teachers, classLogs } = params;

  const teacherById = new Map<string, TeacherDoc>();
  const teacherByUid = new Map<string, TeacherDoc>();
  teachers.forEach((t) => {
    teacherById.set(t.id, t);
    if (t.userId) teacherByUid.set(t.userId, t);
  });

  const activeClasses = classes.filter((c) => c.active);
  const classIdsIncluded = new Set(activeClasses.map((c) => c.id));
  const targetClasses = [...activeClasses];

  // Also include inactive classes if they have non-voided logs in this month
  const monthLogs = classLogs.filter((l) => !l.voided && l.date.startsWith(month));
  for (const l of monthLogs) {
    if (!classIdsIncluded.has(l.classId)) {
      const cls = classes.find((c) => c.id === l.classId);
      if (cls) {
        classIdsIncluded.add(cls.id);
        targetClasses.push(cls);
      }
    }
  }
  targetClasses.sort((a, b) => a.name.localeCompare(b.name));

  return targetClasses.map((cls) => {
    const logsForClass = monthLogs.filter((l) => l.classId === cls.id);
    const byTeacher = new Map<string, { teacherKey: string; teacherName: string; periods: number }>();
    let totalPeriods = 0;

    for (const log of logsForClass) {
      const p = normalizeLogPeriods(log.periods);
      totalPeriods += p;
      const matchedTeacher =
        (log.teacherId ? teacherById.get(log.teacherId) : undefined) ||
        (log.teacherUserId ? teacherByUid.get(log.teacherUserId) : undefined);
      const key = matchedTeacher?.id || log.teacherId || log.teacherUserId || 'unknown';
      const name = matchedTeacher?.name || log.teacherUserId || '-';
      const cur = byTeacher.get(key);
      if (cur) {
        cur.periods += p;
      } else {
        byTeacher.set(key, { teacherKey: key, teacherName: name, periods: p });
      }
    }

    const teacherRows: ClassShareTeacherRow[] = Array.from(byTeacher.values())
      .map((item) => ({
        teacherKey: item.teacherKey,
        teacherName: item.teacherName,
        periods: item.periods,
        percentage: totalPeriods > 0 ? Math.round((item.periods / totalPeriods) * 100) : 0,
      }))
      .sort((a, b) => b.periods - a.periods || a.teacherName.localeCompare(b.teacherName));

    return {
      classDoc: cls,
      totalPeriods,
      teachers: teacherRows,
    };
  });
}

export function sortClassLogsNewestFirst(logs: ClassLogDoc[]): ClassLogDoc[] {
  return [...logs].sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    const timeDiff = getCreatedAtMillis(b.createdAt, 0) - getCreatedAtMillis(a.createdAt, 0);
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });
}
