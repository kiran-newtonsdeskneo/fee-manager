import React, { useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, MessageCircle, Printer } from 'lucide-react';
import { formatRupees, todayISO, translations } from '../../i18n/translations';
import { formatFullMonthLabel, formatShortMonthLabel } from '../../reports/feeReportTemplate';
import {
  AppConfigDoc,
  ChargeDoc,
  ClassDoc,
  Language,
  PaymentDoc,
  StudentDoc,
  UserRole,
} from '../../types';
import { buildDueReminderMessageFromTemplate } from '../../utils/messageTemplates';
import { formatDateDDMMYYYY } from '../../utils/numberToWords';
import {
  computeDemandBillForStudent,
  computeOverdueAgeing,
  listMonthsInRange,
  shiftMonthISO,
} from '../../utils/reportCalculations';
import { CustomWhatsAppSharePayload } from '../WhatsAppShareModal';
import { ClassDuesHorizontalChart, FeesVsCollectionChart } from './DashboardCharts';

interface DashboardViewProps {
  lang: Language;
  role: UserRole;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  appConfig: AppConfigDoc | null;
  onBack: () => void;
  onOpenStudent: (studentId: string) => void;
  onOpenDemandBills: (preselectedIds: string[]) => void;
  onShareWhatsApp: (payload: CustomWhatsAppSharePayload) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  role,
  classes,
  students,
  charges,
  payments,
  appConfig,
  onBack,
  onOpenStudent,
  onOpenDemandBills,
  onShareWhatsApp,
}) => {
  const t = translations[lang];
  const today = todayISO();
  const currentMonth = today.slice(0, 7);

  const [classFilter, setClassFilter] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => currentMonth);

  const activeClasses = useMemo(
    () => classes.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
  );

  const classMap = useMemo(() => {
    const map = new Map<string, ClassDoc>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const filteredStudents = useMemo(
    () =>
      students.filter((s) => s.active && (classFilter === 'all' || s.classId === classFilter)),
    [students, classFilter]
  );

  const filteredPayments = useMemo(
    () =>
      payments.filter(
        (p) => !p.voided && (classFilter === 'all' || p.classId === classFilter)
      ),
    [payments, classFilter]
  );

  const filteredCharges = useMemo(
    () =>
      charges.filter(
        (c) => !c.voided && (classFilter === 'all' || c.classId === classFilter)
      ),
    [charges, classFilter]
  );

  // Build available month options from charges, payments, noFeeMonths, and currentMonth
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    set.add(currentMonth);
    set.add(selectedMonth);
    charges.forEach((c) => {
      if (!c.voided && c.month && /^\d{4}-\d{2}$/.test(c.month)) {
        set.add(c.month);
      }
    });
    payments.forEach((p) => {
      if (!p.voided && p.paidOn && /^\d{4}-\d{2}/.test(p.paidOn)) {
        set.add(p.paidOn.slice(0, 7));
      }
    });
    activeClasses.forEach((cls) => {
      cls.noFeeMonths?.forEach((m) => {
        if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
      });
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [charges, payments, activeClasses, currentMonth, selectedMonth]);

  // Chart months: from first month with any charge or payment up to selectedMonth (max 12 months)
  const chartMonths = useMemo(() => {
    const candidates: string[] = [];
    filteredCharges.forEach((c) => {
      if (
        c.type === 'monthly' &&
        c.month &&
        c.amount > 0 &&
        /^\d{4}-\d{2}$/.test(c.month) &&
        c.month <= selectedMonth
      ) {
        candidates.push(c.month);
      }
    });
    filteredPayments.forEach((p) => {
      if (p.paidOn && p.paidOn.length >= 7) {
        const m = p.paidOn.slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(m) && m <= selectedMonth) {
          candidates.push(m);
        }
      }
    });

    if (candidates.length === 0) return [selectedMonth];
    candidates.sort();
    const earliest = candidates[0];
    const earliestAllowed = shiftMonthISO(selectedMonth, -11);
    const startMonth = earliest < earliestAllowed ? earliestAllowed : earliest;
    const list = listMonthsInRange(startMonth, selectedMonth);
    return list.length > 0 ? list : [selectedMonth];
  }, [filteredCharges, filteredPayments, selectedMonth]);

  // Fees vs collection monthly bars
  const feesVsCollection = useMemo(() => {
    const collectedByMonth = new Map<string, number>();
    filteredPayments.forEach((p) => {
      const m = p.paidOn ? p.paidOn.slice(0, 7) : '';
      if (!m) return;
      collectedByMonth.set(m, (collectedByMonth.get(m) ?? 0) + Math.max(0, Math.round(p.amount)));
    });

    const feesByMonth = new Map<string, number>();
    filteredCharges.forEach((c) => {
      if (c.type !== 'monthly' || !c.month || c.amount <= 0) return;
      feesByMonth.set(c.month, (feesByMonth.get(c.month) ?? 0) + Math.round(c.amount));
    });

    return chartMonths.map((m) => ({
      month: m,
      label: formatShortMonthLabel(m, lang, false),
      fees: feesByMonth.get(m) ?? 0,
      collected: collectedByMonth.get(m) ?? 0,
      isCurrent: m === selectedMonth,
    }));
  }, [chartMonths, filteredPayments, filteredCharges, lang, selectedMonth]);

  // KPI metrics
  const kpis = useMemo(() => {
    // 1. Collected this month (same rule as collectedByMonth)
    let collectedThisMonth = 0;
    let paymentCountThisMonth = 0;
    filteredPayments.forEach((p) => {
      const m = p.paidOn ? p.paidOn.slice(0, 7) : '';
      if (m !== selectedMonth) return;
      collectedThisMonth += Math.max(0, Math.round(p.amount));
      paymentCountThisMonth += 1;
    });

    // 2. Billed this month (same rule as feesByMonth: type === 'monthly' && month && amount > 0)
    let billedThisMonth = 0;
    const billedStudentIds = new Set<string>();
    filteredCharges.forEach((c) => {
      if (c.type !== 'monthly' || c.month !== selectedMonth || c.amount <= 0) return;
      billedThisMonth += Math.round(c.amount);
      if (c.studentId) billedStudentIds.add(c.studentId);
    });

    const isNoFeeMonth =
      classFilter === 'all'
        ? activeClasses.length > 0 &&
          activeClasses.every((cls) => cls.noFeeMonths?.includes(selectedMonth))
        : Boolean(classMap.get(classFilter)?.noFeeMonths?.includes(selectedMonth));

    const isFeesEndedMonth =
      classFilter === 'all'
        ? activeClasses.length > 0 &&
          activeClasses.every(
            (cls) => Boolean(cls.feesEndMonth) && selectedMonth > cls.feesEndMonth!
          )
        : (() => {
            const cls = classMap.get(classFilter);
            return Boolean(cls?.feesEndMonth && selectedMonth > cls.feesEndMonth);
          })();

    // 3. Collection rate, all time (total non-voided payments / total non-voided charges)
    const allTimeCollected = filteredPayments.reduce(
      (sum, p) => sum + Math.max(0, Math.round(p.amount)),
      0
    );
    const allTimeCharged = filteredCharges.reduce((sum, c) => sum + Math.round(c.amount), 0);
    const collectionRatePct =
      allTimeCharged > 0 ? Math.round((allTimeCollected / allTimeCharged) * 100) : null;

    // 4. Total dues (sum of positive balances; never subtract advances)
    let totalDues = 0;
    let dueStudentCount = 0;
    filteredStudents.forEach((stu) => {
      if (stu.balance > 0) {
        totalDues += Math.round(stu.balance);
        dueStudentCount += 1;
      }
    });

    return {
      collectedThisMonth,
      paymentCountThisMonth,
      billedThisMonth,
      billedStudentCount: billedStudentIds.size,
      isNoFeeMonth,
      isFeesEndedMonth,
      allTimeCollected,
      allTimeCharged,
      collectionRatePct,
      totalDues,
      dueStudentCount,
      totalStudentsCount: filteredStudents.length,
    };
  }, [filteredPayments, filteredCharges, filteredStudents, selectedMonth, classFilter, activeClasses, classMap]);

  const classDuesComparison = useMemo(() => {
    const map = new Map<
      string,
      { classId: string; className: string; studentCount: number; totalDue: number }
    >();
    filteredStudents.forEach((stu) => {
      if (stu.balance <= 0) return;
      const clsName = classMap.get(stu.classId)?.name || '-';
      const cur = map.get(stu.classId);
      if (cur) {
        cur.studentCount += 1;
        cur.totalDue += Math.round(stu.balance);
      } else {
        map.set(stu.classId, {
          classId: stu.classId,
          className: clsName,
          studentCount: 1,
          totalDue: Math.round(stu.balance),
        });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.totalDue - a.totalDue || a.className.localeCompare(b.className)
    );
  }, [filteredStudents, classMap]);

  const top10Dues = useMemo(() => {
    return filteredStudents
      .filter((s) => s.balance > 0)
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name))
      .slice(0, 10);
  }, [filteredStudents]);

  // Keep computeOverdueAgeing calculation completely unchanged
  const ageing = useMemo(
    () =>
      computeOverdueAgeing({
        students: filteredStudents,
        charges: filteredCharges,
        payments: filteredPayments,
        classes,
        asOfDate: today,
      }),
    [filteredStudents, filteredCharges, filteredPayments, classes, today]
  );

  // Combine 61-90 and 90+ buckets purely for presentation
  const ageingRows = useMemo(() => {
    const b0 = ageing.buckets.find((b) => b.key === '0-30') ?? {
      studentCount: 0,
      totalDue: 0,
    };
    const b31 = ageing.buckets.find((b) => b.key === '31-60') ?? {
      studentCount: 0,
      totalDue: 0,
    };
    const b61 = ageing.buckets.find((b) => b.key === '61-90') ?? {
      studentCount: 0,
      totalDue: 0,
    };
    const b90 = ageing.buckets.find((b) => b.key === '90+') ?? {
      studentCount: 0,
      totalDue: 0,
    };

    const rows = [
      {
        key: '0-30',
        label: t.dashboardBucket0to30,
        totalDue: b0.totalDue,
        studentCount: b0.studentCount,
        barColor: '#9AA5B1',
      },
      {
        key: '31-60',
        label: t.dashboardBucket31to60,
        totalDue: b31.totalDue,
        studentCount: b31.studentCount,
        barColor: '#C77700',
      },
      {
        key: '61+',
        label: t.dashboardBucket61Plus,
        totalDue: b61.totalDue + b90.totalDue,
        studentCount: b61.studentCount + b90.studentCount,
        barColor: '#B3261E',
      },
    ];

    const maxBucketDue = Math.max(1, ...rows.map((r) => r.totalDue));
    const totalOverdue = rows.reduce((sum, r) => sum + r.totalDue, 0);

    return { rows, maxBucketDue, totalOverdue };
  }, [ageing.buckets, t.dashboardBucket0to30, t.dashboardBucket31to60, t.dashboardBucket61Plus]);

  // Preserve existing permission rule exactly
  if (role !== 'admin') return null;

  const hasAnyChartOrDuesData =
    feesVsCollection.some((b) => b.fees > 0 || b.collected > 0) ||
    top10Dues.length > 0 ||
    kpis.allTimeCharged > 0 ||
    kpis.allTimeCollected > 0;

  const studentWord = (count: number) =>
    count === 1 ? t.dashboardStudentOneSuffix : t.dashboardStudentsSuffix;

  const paymentsCountLabel =
    kpis.paymentCountThisMonth === 1
      ? t.dashboardPaymentsCountOne
      : t.dashboardPaymentsCount.replace('{count}', String(kpis.paymentCountThisMonth));

  const billedSubtext =
    kpis.isNoFeeMonth && kpis.billedThisMonth === 0
      ? t.dashboardFeeFreeMonth
      : kpis.isFeesEndedMonth && kpis.billedThisMonth === 0
        ? t.dashboardFeesEnded
        : kpis.billedStudentCount === 1
          ? t.dashboardStudentsBilledCountOne
          : t.dashboardStudentsBilledCount.replace('{count}', String(kpis.billedStudentCount));

  const handleSendReminder = (student: StudentDoc) => {
    const bill = computeDemandBillForStudent({
      student,
      classDoc: classMap.get(student.classId) || null,
      month: currentMonth,
      charges,
      payments,
    });
    const defaultMessage = buildDueReminderMessageFromTemplate({
      lang,
      appConfig,
      month: currentMonth,
      student: bill.student,
      classDoc: bill.classDoc,
      previousDue: bill.previousDues,
      thisMonthFee: bill.thisMonthFee,
      paidThisMonth: bill.paidThisMonth,
    });
    onShareWhatsApp({
      title: t.whatsappReminderEditorTitle,
      phone: student.phone,
      defaultMessage,
    });
  };

  return (
    <div className="space-y-4 pb-6 text-[#1B2430]">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#DDE3EA] bg-white px-3.5 py-2 text-[15px] md:text-sm font-semibold text-[#1B2430] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backButton}</span>
        </button>
      </div>

      {/* 1. Top row: Title / subtitle + Class & Month selects */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h2 className="text-[24px] md:text-[22px] font-bold tracking-tight text-[#1B2430]">
            {t.reportsDashboardTitle}
          </h2>
          <p className="mt-0.5 text-[15px] md:text-sm text-[#5B6675]">
            {t.reportsDashboardDesc}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
          <div className="min-w-[160px]">
            <label
              htmlFor="dash-class"
              className="block text-[13px] md:text-xs font-semibold text-[#5B6675]"
            >
              {t.classLabel}
            </label>
            <select
              id="dash-class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-[10px] border border-[#DDE3EA] bg-white px-3 py-2 text-[15px] md:text-sm font-medium text-[#1B2430] focus:border-[#0B7A5A] focus:outline-none focus:ring-2 focus:ring-[#0B7A5A]/20"
            >
              <option value="all">{t.allClasses}</option>
              {activeClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[165px]">
            <label
              htmlFor="dash-month"
              className="block text-[13px] md:text-xs font-semibold text-[#5B6675]"
            >
              {t.dashboardMonthLabel}
            </label>
            <select
              id="dash-month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-[10px] border border-[#DDE3EA] bg-white px-3 py-2 text-[15px] md:text-sm font-medium text-[#1B2430] tabular-nums focus:border-[#0B7A5A] focus:outline-none focus:ring-2 focus:ring-[#0B7A5A]/20"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatFullMonthLabel(m, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. KPI Cards (4 equal in one row; 2 columns on mobile) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* Collected this month */}
        <div className="rounded-[10px] border border-[#DDE3EA] bg-white p-3.5 md:p-4">
          <p className="text-[13px] md:text-xs font-medium text-[#5B6675]">
            {t.dashboardCollectedThisMonthLabel}
          </p>
          <p className="mt-1.5 text-[22px] md:text-[24px] font-bold leading-tight text-[#1B2430] tabular-nums">
            {formatRupees(kpis.collectedThisMonth)}
          </p>
          <p className="mt-1 text-[13px] md:text-xs text-[#5B6675] tabular-nums">
            {paymentsCountLabel}
          </p>
        </div>

        {/* Billed this month */}
        <div className="rounded-[10px] border border-[#DDE3EA] bg-white p-3.5 md:p-4">
          <p className="text-[13px] md:text-xs font-medium text-[#5B6675]">
            {t.dashboardBilledThisMonthLabel}
          </p>
          <p className="mt-1.5 text-[22px] md:text-[24px] font-bold leading-tight text-[#1B2430] tabular-nums">
            {formatRupees(kpis.billedThisMonth)}
          </p>
          <p className="mt-1 text-[13px] md:text-xs text-[#5B6675] tabular-nums">
            {billedSubtext}
          </p>
        </div>

        {/* Collection rate, all time */}
        <div className="rounded-[10px] border border-[#DDE3EA] bg-white p-3.5 md:p-4">
          <p className="text-[13px] md:text-xs font-medium text-[#5B6675]">
            {t.dashboardCollectionRateLabel}
          </p>
          <p className="mt-1.5 text-[22px] md:text-[24px] font-bold leading-tight text-[#1B2430] tabular-nums">
            {kpis.collectionRatePct === null ? '—' : `${kpis.collectionRatePct}%`}
          </p>
          <p className="mt-1 text-[13px] md:text-xs text-[#5B6675] tabular-nums">
            {t.dashboardAmountOfTotal
              .replace('{collected}', formatRupees(kpis.allTimeCollected))
              .replace('{total}', formatRupees(kpis.allTimeCharged))}
          </p>
        </div>

        {/* Total dues */}
        <div className="rounded-[10px] border border-[#F0C4C0] bg-[#FDF3F2] p-3.5 md:p-4">
          <p className="text-[13px] md:text-xs font-medium text-[#B3261E]">
            {t.dashboardTotalDuesLabel}
          </p>
          <p className="mt-1.5 text-[22px] md:text-[24px] font-bold leading-tight text-[#B3261E] tabular-nums">
            {formatRupees(kpis.totalDues)}
          </p>
          <p className="mt-1 text-[13px] md:text-xs text-[#B3261E]/85 tabular-nums">
            {t.dashboardStudentsOfTotal
              .replace('{due}', String(kpis.dueStudentCount))
              .replace('{total}', String(kpis.totalStudentsCount))}
          </p>
        </div>
      </div>

      {!hasAnyChartOrDuesData ? (
        <section className="rounded-[10px] border border-[#DDE3EA] bg-white p-6 md:p-8 text-center">
          <BarChart3 className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-[17px] md:text-base font-bold text-[#1B2430]">
            {t.dashboardEmptyStateTitle}
          </h3>
          <p className="mt-1 text-[15px] md:text-sm text-[#5B6675]">
            {t.dashboardEmptyStateDesc}
          </p>
        </section>
      ) : (
        <>
          {/* 3 & 4. Main two-column row: Fees vs collection | Overdue ageing */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 min-w-0">
              <FeesVsCollectionChart
                title={t.dashboardFeesVsCollectionTitle}
                feesLegend={t.dashboardFeesChargedLegend}
                collectedLegend={t.dashboardCollectedLegend}
                monthHeader={t.dashboardColMonth}
                data={feesVsCollection}
              />
            </div>

            {/* Right panel: Overdue ageing */}
            <section className="lg:col-span-5 rounded-[10px] border border-[#DDE3EA] bg-white p-4 flex flex-col justify-between">
              <div>
                <h3 className="text-[16px] md:text-[15px] font-bold text-[#1B2430]">
                  {t.dashboardOverdueAgeingTitle}
                </h3>
                <p className="mt-0.5 text-[13px] md:text-xs text-[#5B6675]">
                  {t.dashboardOverdueSubtitle}
                </p>

                <div className="mt-4 space-y-3.5">
                  {ageingRows.rows.map((row) => {
                    const widthPct =
                      row.totalDue > 0
                        ? Math.max(3, Math.round((row.totalDue / ageingRows.maxBucketDue) * 100))
                        : 0;
                    return (
                      <div key={row.key} className="space-y-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[14px] md:text-[13.5px] font-medium text-[#1B2430]">
                            {row.label}
                          </span>
                          <span className="text-[14px] md:text-[13.5px] tabular-nums">
                            <span className="font-bold text-[#1B2430]">
                              {formatRupees(row.totalDue)}
                            </span>
                            <span className="ml-1.5 text-[13px] md:text-xs text-[#5B6675]">
                              · {row.studentCount} {studentWord(row.studentCount)}
                            </span>
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#EEF2F6] overflow-hidden">
                          {widthPct > 0 && (
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: row.barColor,
                              }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex items-baseline justify-between gap-2 border-t border-[#DDE3EA] pt-3">
                <span className="text-[15px] md:text-sm font-semibold text-[#1B2430]">
                  {t.dashboardTotalOverdueLabel}
                </span>
                <span className="text-[17px] md:text-base font-bold text-[#B3261E] tabular-nums">
                  {formatRupees(ageingRows.totalOverdue)}
                </span>
              </div>
            </section>
          </div>

          {/* Secondary existing panels: Class dues & Top 10 dues */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
            <ClassDuesHorizontalChart
              title={t.dashboardClassDuesTitle}
              emptyText={t.dashboardNoDuesStudents}
              studentsSuffix={t.dashboardStudentsSuffix}
              data={classDuesComparison}
            />

            <section className="rounded-[10px] border border-[#DDE3EA] bg-white p-4 space-y-3">
              <h3 className="text-[16px] md:text-[15px] font-bold text-[#1B2430]">
                {t.dashboardTop10DuesTitle}
              </h3>

              {top10Dues.length === 0 ? (
                <p className="text-[15px] md:text-sm text-[#5B6675]">{t.dashboardNoDuesStudents}</p>
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#DDE3EA] text-[#5B6675]">
                          <th className="py-2 pr-2 font-semibold">#</th>
                          <th className="py-2 pr-3 font-semibold">{t.studentColumn}</th>
                          <th className="py-2 pr-3 font-semibold">{t.classLabel}</th>
                          <th className="py-2 text-right font-semibold">{t.duesLabel}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {top10Dues.map((stu, idx) => (
                          <tr
                            key={stu.id}
                            onClick={() => onOpenStudent(stu.id)}
                            className="cursor-pointer hover:bg-emerald-50/40"
                          >
                            <td className="py-2.5 pr-2 text-[#5B6675] tabular-nums">{idx + 1}</td>
                            <td className="py-2.5 pr-3 font-bold text-[#1B2430]">{stu.name}</td>
                            <td className="py-2.5 pr-3 text-[#5B6675]">
                              {classMap.get(stu.classId)?.name || '-'}
                            </td>
                            <td className="py-2.5 text-right font-bold text-[#B3261E] tabular-nums">
                              {formatRupees(stu.balance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-slate-100 md:hidden">
                    {top10Dues.map((stu, idx) => (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => onOpenStudent(stu.id)}
                        className="flex w-full min-h-[60px] items-center justify-between gap-3 py-3 text-left active:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[16px] font-bold text-[#1B2430]">
                            {idx + 1}. {stu.name}
                          </p>
                          <p className="text-[14px] text-[#5B6675]">
                            {classMap.get(stu.classId)?.name || '-'} · {t.rollLabel} {stu.roll}
                          </p>
                        </div>
                        <span className="shrink-0 text-[16px] font-bold text-[#B3261E] tabular-nums">
                          {formatRupees(stu.balance)}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Existing 30+ days overdue follow-up list */}
          <section className="rounded-[10px] border border-[#DDE3EA] bg-white p-4 space-y-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <h3 className="text-[16px] md:text-[15px] font-bold text-[#1B2430]">
                {t.dashboardOverdue30PlusTitle} ({ageing.overdue30Plus.length})
              </h3>

              {ageing.overdue30Plus.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenDemandBills(ageing.overdue30Plus.map((item) => item.student.id))
                  }
                  className="inline-flex w-full md:w-auto min-h-[48px] md:min-h-[40px] items-center justify-center gap-2 rounded-[10px] bg-[#0B7A5A] px-4 py-2 text-[15px] md:text-sm font-semibold text-white hover:bg-[#09674c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A]"
                >
                  <Printer className="h-4 w-4 shrink-0" />
                  <span>{t.dashboardSelectAllDemandBillsBtn}</span>
                </button>
              )}
            </div>

            {ageing.overdue30Plus.length === 0 ? (
              <p className="text-[15px] md:text-sm text-[#5B6675]">
                {t.dashboardNoOverdue30Plus}
              </p>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#DDE3EA] text-[#5B6675]">
                        <th className="py-2.5 pr-3 font-semibold">{t.studentColumn}</th>
                        <th className="py-2.5 pr-3 font-semibold">{t.classLabel}</th>
                        <th className="py-2.5 pr-3 font-semibold">
                          {t.dashboardOldestUnpaidLabel}
                        </th>
                        <th className="py-2.5 pr-3 text-right font-semibold">{t.duesLabel}</th>
                        <th className="py-2.5 text-right font-semibold">{t.actionsColumn}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ageing.overdue30Plus.map((item) => (
                        <tr key={item.student.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3">
                            <button
                              type="button"
                              onClick={() => onOpenStudent(item.student.id)}
                              className="font-bold text-[#1B2430] hover:text-[#0B7A5A] text-left"
                            >
                              {item.student.name}
                            </button>
                          </td>
                          <td className="py-2.5 pr-3 text-[#5B6675]">
                            {item.classDoc?.name || '-'} · {t.rollLabel} {item.student.roll}
                          </td>
                          <td className="py-2.5 pr-3 tabular-nums text-[#1B2430]">
                            {formatDateDDMMYYYY(item.oldestUnpaidDate)}{' '}
                            <span className="ml-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-900">
                              {t.dashboardDaysOverdue.replace('{days}', String(item.ageDays))}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold text-[#B3261E] tabular-nums">
                            {formatRupees(item.student.balance)}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleSendReminder(item.student)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-[#0B7A5A] hover:bg-emerald-100"
                            >
                              <MessageCircle className="h-4 w-4" />
                              <span>{t.dashboardSendReminderBtn}</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-slate-100 md:hidden">
                  {ageing.overdue30Plus.map((item) => (
                    <div key={item.student.id} className="py-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenStudent(item.student.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-[16px] font-bold text-[#1B2430]">
                            {item.student.name}
                          </p>
                          <p className="text-[14px] text-[#5B6675]">
                            {item.classDoc?.name || '-'} · {t.rollLabel} {item.student.roll}
                          </p>
                          <p className="mt-0.5 text-[14px] font-semibold text-[#C77700] tabular-nums">
                            {t.dashboardOldestUnpaidLabel}:{' '}
                            {formatDateDDMMYYYY(item.oldestUnpaidDate)} (
                            {t.dashboardDaysOverdue.replace('{days}', String(item.ageDays))})
                          </p>
                        </button>
                        <span className="shrink-0 text-[16px] font-bold text-[#B3261E] tabular-nums">
                          {formatRupees(item.student.balance)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSendReminder(item.student)}
                        className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-2 text-[15px] font-semibold text-[#0B7A5A] hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>{t.dashboardSendReminderBtn}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
};
