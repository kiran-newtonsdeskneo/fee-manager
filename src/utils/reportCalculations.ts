import { getCreatedAtMillis } from '../data/ops';
import { translations } from '../i18n/translations';
import { ChargeDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../types';
import { getPaymentMethodLabel } from './numberToWords';

export function getEndOfMonthISO(yyyyMm: string): string {
  if (!/^\d{4}-\d{2}$/.test(yyyyMm)) return `${yyyyMm}-31`;
  const [yStr, mStr] = yyyyMm.split('-');
  const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
  return `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

export function shiftMonthISO(yyyyMm: string, deltaMonths: number): string {
  if (!/^\d{4}-\d{2}$/.test(yyyyMm)) return yyyyMm;
  const [yStr, mStr] = yyyyMm.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

export function toISODateFromTimestamp(ts: unknown, fallback: string): string {
  if (!ts) return fallback;
  let date: Date | null = null;
  if (ts instanceof Date) date = ts;
  else if (typeof ts === 'object') {
    const obj = ts as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') date = obj.toDate();
    else if (typeof obj.seconds === 'number') date = new Date(obj.seconds * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return fallback;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isMonthLocked(
  dateOrMonth: string | undefined | null,
  lockedUntilMonth: string | undefined | null
): boolean {
  if (!dateOrMonth || !lockedUntilMonth) return false;
  const month = dateOrMonth.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month) || !/^\d{4}-\d{2}$/.test(lockedUntilMonth)) {
    return false;
  }
  return month <= lockedUntilMonth;
}

export function listMonthsInRange(fromMonth: string, toMonth: string): string[] {
  if (!/^\d{4}-\d{2}$/.test(fromMonth) || !/^\d{4}-\d{2}$/.test(toMonth) || fromMonth > toMonth) {
    return [];
  }
  const months: string[] = [];
  let cursor = fromMonth;
  let guard = 0;
  while (cursor <= toMonth && guard < 36) {
    months.push(cursor);
    cursor = shiftMonthISO(cursor, 1);
    guard += 1;
  }
  return months;
}

export function calendarDaysBetween(fromISO: string, toISO: string): number {
  const p1 = fromISO.split('-').map(Number);
  const p2 = toISO.split('-').map(Number);
  if (p1.length !== 3 || p2.length !== 3) return 0;
  if (p1.some((n) => !Number.isFinite(n)) || p2.some((n) => !Number.isFinite(n))) return 0;
  const ms1 = Date.UTC(p1[0], p1[1] - 1, p1[2]);
  const ms2 = Date.UTC(p2[0], p2[1] - 1, p2[2]);
  return Math.floor((ms2 - ms1) / 86400000);
}

export interface DemandBillRow {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  previousDues: number;
  thisMonthFee: number;
  discountsThisMonth: number;
  paidThisMonth: number;
  totalPayableNow: number;
}

export function computeDemandBillForStudent(params: {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  month: string;
  charges: ChargeDoc[];
  payments: PaymentDoc[];
}): DemandBillRow {
  const { student, classDoc, month, charges, payments } = params;

  const thisMonthFee = charges
    .filter(
      (c) =>
        c.studentId === student.id &&
        !c.voided &&
        c.amount > 0 &&
        c.type === 'monthly' &&
        c.month === month
    )
    .reduce((sum, c) => sum + c.amount, 0);

  const discountsThisMonth = charges
    .filter((c) => {
      if (c.studentId !== student.id || c.voided || c.amount >= 0) return false;
      if (c.month) return c.month === month;
      const createdDate = toISODateFromTimestamp(c.createdAt, '');
      return createdDate.startsWith(month);
    })
    .reduce((sum, c) => sum + Math.abs(c.amount), 0);

  const paidThisMonth = payments
    .filter(
      (p) =>
        p.studentId === student.id &&
        !p.voided &&
        typeof p.paidOn === 'string' &&
        p.paidOn.slice(0, 7) === month
    )
    .reduce((sum, p) => sum + p.amount, 0);

  const totalPayableNow = student.balance;
  const previousDues = totalPayableNow - thisMonthFee + paidThisMonth + discountsThisMonth;

  return {
    student,
    classDoc,
    previousDues,
    thisMonthFee,
    discountsThisMonth,
    paidThisMonth,
    totalPayableNow,
  };
}

export interface PeriodStatementEntry {
  id: string;
  kind: 'charge' | 'payment';
  date: string;
  sortMs: number;
  description: string;
  debit: number;
  credit: number;
  delta: number;
  runningBalance: number;
}

export interface StudentPeriodStatement {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  fromMonth: string;
  toMonth: string;
  openingBalance: number;
  entries: PeriodStatementEntry[];
  totalFees: number;
  totalPaid: number;
  closingBalance: number;
}

export function computeStudentPeriodStatement(params: {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  fromMonth: string;
  toMonth: string;
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  lang: Language;
}): StudentPeriodStatement {
  const { student, classDoc, fromMonth, toMonth, charges, payments, lang } = params;
  const t = translations[lang];
  const periodStart = `${fromMonth}-01`;
  const periodEnd = getEndOfMonthISO(toMonth);

  const chargeLabel = (ch: ChargeDoc): string => {
    const base =
      ch.type === 'opening'
        ? t.chargeOpening
        : ch.type === 'monthly'
          ? t.chargeMonthly
          : ch.type === 'discount'
            ? t.chargeDiscount
            : t.chargeAdjustment;
    const monthPart = ch.month ? ` (${ch.month})` : '';
    const notePart = ch.note && ch.note !== 'Opening dues' ? ` · ${ch.note}` : '';
    return `${base}${monthPart}${notePart}`;
  };

  interface RawEntry {
    id: string;
    kind: 'charge' | 'payment';
    date: string;
    sortMs: number;
    description: string;
    debit: number;
    credit: number;
    delta: number;
  }

  let openingBalance = 0;
  const periodRaw: RawEntry[] = [];

  charges.forEach((ch) => {
    if (ch.studentId !== student.id || ch.voided) return;
    // Charge date: first day of its month for monthly charges, otherwise its createdAt date
    const date =
      ch.type === 'monthly' && ch.month
        ? `${ch.month}-01`
        : toISODateFromTimestamp(ch.createdAt, student.joinDate || '0000-01-01');

    if (date < periodStart) {
      openingBalance += ch.amount;
      return;
    }
    if (date > periodEnd) {
      return;
    }

    periodRaw.push({
      id: ch.id,
      kind: 'charge',
      date,
      sortMs: getCreatedAtMillis(ch.createdAt, 0),
      description: chargeLabel(ch),
      debit: ch.amount >= 0 ? ch.amount : 0,
      credit: ch.amount < 0 ? Math.abs(ch.amount) : 0,
      delta: ch.amount,
    });
  });

  payments.forEach((p) => {
    if (p.studentId !== student.id || p.voided) return;
    const date = p.paidOn || toISODateFromTimestamp(p.createdAt, '0000-01-01');

    if (date < periodStart) {
      openingBalance -= p.amount;
      return;
    }
    if (date > periodEnd) {
      return;
    }

    const methodText = getPaymentMethodLabel(p.method, lang);
    const notePart = p.note ? ` · ${p.note}` : '';
    periodRaw.push({
      id: p.id,
      kind: 'payment',
      date,
      sortMs: getCreatedAtMillis(p.createdAt, 0),
      description: `${t.paymentPrefix} ${p.id} (${methodText}${notePart})`,
      debit: 0,
      credit: p.amount,
      delta: -p.amount,
    });
  });

  periodRaw.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.sortMs !== b.sortMs) return a.sortMs - b.sortMs;
    if (a.kind !== b.kind) return a.kind === 'charge' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  let cursor = openingBalance;
  let totalFees = 0;
  let totalPaid = 0;

  const entries: PeriodStatementEntry[] = periodRaw.map((item) => {
    cursor += item.delta;
    // Positive charges add to fees; payments and discounts/credits add to credits (totalPaid)
    totalFees += item.debit;
    totalPaid += item.credit;
    return {
      ...item,
      runningBalance: cursor,
    };
  });

  return {
    student,
    classDoc,
    fromMonth,
    toMonth,
    openingBalance,
    entries,
    totalFees,
    totalPaid,
    closingBalance: cursor,
  };
}

export type AgeingBucketKey = '0-30' | '31-60' | '61-90' | '90+';

export interface AgeingBucketSummary {
  key: AgeingBucketKey;
  studentCount: number;
  totalDue: number;
}

export interface OverdueStudentAgeing {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  oldestUnpaidDate: string;
  ageDays: number;
  bucket: AgeingBucketKey;
}

export interface OverdueAgeingResult {
  buckets: AgeingBucketSummary[];
  items: OverdueStudentAgeing[];
  overdue30Plus: OverdueStudentAgeing[];
}

/**
 * Pure FIFO overdue ageing calculation:
 * Allocates non-voided payments and discounts/credits to oldest positive charges first (FIFO)
 * to determine each indebted student's oldest unpaid charge date.
 *
 * Unit-style check cases:
 * 1) Charges [2026-09-01: 1000, 2026-10-01: 1000], Payment [1000], asOf=2026-12-13:
 *    Sept charge is fully settled; oldestUnpaidDate = 2026-10-01 -> 73 days -> bucket '61-90'.
 * 2) Charges [2026-08-01: 500, 2026-12-01: 500], Discount [-500], balance=500, asOf=2026-12-13:
 *    Discount acts as credit settling Aug charge; oldestUnpaidDate = 2026-12-01 -> 12 days -> bucket '0-30'.
 * 3) Charges [2026-08-01: 1000, 2026-11-01: 1000], Payment [400], balance=1600, asOf=2026-12-13:
 *    Aug charge still has 600 unpaid -> oldestUnpaidDate = 2026-08-01 -> 134 days -> bucket '90+'.
 */
export function computeOverdueAgeing(params: {
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  classes: ClassDoc[];
  asOfDate: string;
}): OverdueAgeingResult {
  const { students, charges, payments, classes, asOfDate } = params;

  const classMap = new Map<string, ClassDoc>();
  classes.forEach((c) => classMap.set(c.id, c));

  const chargesByStudent = new Map<string, ChargeDoc[]>();
  charges.forEach((ch) => {
    if (ch.voided) return;
    const arr = chargesByStudent.get(ch.studentId);
    if (arr) arr.push(ch);
    else chargesByStudent.set(ch.studentId, [ch]);
  });

  const paymentsByStudent = new Map<string, number>();
  payments.forEach((p) => {
    if (p.voided) return;
    const amt = Math.max(0, Math.round(p.amount));
    paymentsByStudent.set(p.studentId, (paymentsByStudent.get(p.studentId) ?? 0) + amt);
  });

  const bucketMap: Record<AgeingBucketKey, AgeingBucketSummary> = {
    '0-30': { key: '0-30', studentCount: 0, totalDue: 0 },
    '31-60': { key: '31-60', studentCount: 0, totalDue: 0 },
    '61-90': { key: '61-90', studentCount: 0, totalDue: 0 },
    '90+': { key: '90+', studentCount: 0, totalDue: 0 },
  };

  const items: OverdueStudentAgeing[] = [];

  for (const stu of students) {
    if (!stu.active || stu.balance <= 0) continue;

    const stuCharges = chargesByStudent.get(stu.id) || [];
    const totalPayments = paymentsByStudent.get(stu.id) ?? 0;

    let totalDiscounts = 0;
    const positiveCharges: Array<{ date: string; amount: number; sortMs: number; id: string }> = [];

    for (const ch of stuCharges) {
      const amt = Math.round(ch.amount);
      if (amt < 0) {
        totalDiscounts += Math.abs(amt);
      } else if (amt > 0) {
        const chDate =
          ch.type === 'monthly' && ch.month
            ? `${ch.month}-01`
            : toISODateFromTimestamp(ch.createdAt, stu.joinDate || asOfDate);
        positiveCharges.push({
          date: chDate,
          amount: amt,
          sortMs: getCreatedAtMillis(ch.createdAt, 0),
          id: ch.id,
        });
      }
    }

    positiveCharges.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.sortMs !== b.sortMs) return a.sortMs - b.sortMs;
      return a.id.localeCompare(b.id);
    });

    let remainingCredit = totalPayments + totalDiscounts;
    let oldestUnpaidDate = stu.joinDate || asOfDate;

    for (const pc of positiveCharges) {
      if (remainingCredit >= pc.amount) {
        remainingCredit -= pc.amount;
      } else {
        oldestUnpaidDate = pc.date;
        break;
      }
    }

    const ageDays = Math.max(0, calendarDaysBetween(oldestUnpaidDate, asOfDate));
    const bucket: AgeingBucketKey =
      ageDays <= 30 ? '0-30' : ageDays <= 60 ? '31-60' : ageDays <= 90 ? '61-90' : '90+';

    bucketMap[bucket].studentCount += 1;
    bucketMap[bucket].totalDue += Math.round(stu.balance);

    items.push({
      student: stu,
      classDoc: classMap.get(stu.classId) || null,
      oldestUnpaidDate,
      ageDays,
      bucket,
    });
  }

  items.sort((a, b) => b.ageDays - a.ageDays || b.student.balance - a.student.balance);
  const overdue30Plus = items.filter((item) => item.ageDays >= 31);

  return {
    buckets: [bucketMap['0-30'], bucketMap['31-60'], bucketMap['61-90'], bucketMap['90+']],
    items,
    overdue30Plus,
  };
}

export interface StudentUnpaidMonthlyInfo {
  unpaidMonths: Array<{ month: string; amount: number }>;
}

/**
 * Pure FIFO allocation of non-voided payments against non-voided monthly charges
 * sorted by month ascending. A month counts as unpaid if its charge is not fully covered
 * by the allocated payments (partial payment keeps the remaining unpaid amount).
 */
export function computeUnpaidMonthlyChargesMap(
  charges: ChargeDoc[],
  payments: PaymentDoc[]
): Map<string, StudentUnpaidMonthlyInfo> {
  const monthlyChargesByStudent = new Map<string, Array<{ month: string; amount: number; id: string }>>();
  for (const ch of charges) {
    if (ch.voided || ch.type !== 'monthly' || !ch.studentId || !ch.month) continue;
    if (!/^\d{4}-\d{2}$/.test(ch.month)) continue;
    const amt = Math.round(ch.amount);
    if (amt <= 0) continue;
    const list = monthlyChargesByStudent.get(ch.studentId);
    if (list) list.push({ month: ch.month, amount: amt, id: ch.id });
    else monthlyChargesByStudent.set(ch.studentId, [{ month: ch.month, amount: amt, id: ch.id }]);
  }

  const totalPaymentsByStudent = new Map<string, number>();
  for (const p of payments) {
    if (p.voided || !p.studentId) continue;
    const amt = Math.max(0, Math.round(p.amount));
    if (amt <= 0) continue;
    totalPaymentsByStudent.set(p.studentId, (totalPaymentsByStudent.get(p.studentId) ?? 0) + amt);
  }

  const result = new Map<string, StudentUnpaidMonthlyInfo>();

  for (const [studentId, list] of monthlyChargesByStudent.entries()) {
    list.sort((a, b) => a.month.localeCompare(b.month) || a.id.localeCompare(b.id));
    let remainingCredit = totalPaymentsByStudent.get(studentId) ?? 0;
    const unpaidMonths: Array<{ month: string; amount: number }> = [];

    for (const mc of list) {
      if (remainingCredit >= mc.amount) {
        remainingCredit -= mc.amount;
        continue;
      }
      const unpaidAmt = mc.amount - remainingCredit;
      remainingCredit = 0;

      const last = unpaidMonths[unpaidMonths.length - 1];
      if (last && last.month === mc.month) {
        last.amount += unpaidAmt;
      } else {
        unpaidMonths.push({ month: mc.month, amount: unpaidAmt });
      }
    }

    if (unpaidMonths.length > 0) {
      result.set(studentId, { unpaidMonths });
    }
  }

  return result;
}
