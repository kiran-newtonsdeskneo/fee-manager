import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Clock,
  MessageCircle,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { formatRupees, todayISO, translations } from '../../i18n/translations';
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
  AgeingBucketKey,
  computeDemandBillForStudent,
  computeOverdueAgeing,
  listMonthsInRange,
  shiftMonthISO,
} from '../../utils/reportCalculations';
import { CustomWhatsAppSharePayload } from '../WhatsAppShareModal';
import {
  ClassDuesHorizontalChart,
  FeesVsCollectionChart,
  MonthCollectionBarChart,
} from './DashboardCharts';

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

function formatShortMonthLabel(yyyyMm: string, lang: Language): string {
  if (!/^\d{4}-\d{2}$/.test(yyyyMm)) return yyyyMm;
  const [yStr, mStr] = yyyyMm.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  if (Number.isNaN(d.getTime())) return yyyyMm;
  return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-IN', {
    month: 'short',
  });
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

  const [fromMonth, setFromMonth] = useState(() => shiftMonthISO(currentMonth, -5));
  const [toMonth, setToMonth] = useState(() => currentMonth);
  const [classFilter, setClassFilter] = useState<string>('all');

  const activeClasses = useMemo(
    () => classes.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
  );

  const classMap = useMemo(() => {
    const map = new Map<string, ClassDoc>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const months = useMemo(() => {
    const safeFrom = fromMonth && toMonth && fromMonth > toMonth ? toMonth : fromMonth;
    const list = listMonthsInRange(safeFrom, toMonth);
    return list.length > 0 ? list : [currentMonth];
  }, [fromMonth, toMonth, currentMonth]);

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

  const monthlyChartsData = useMemo(() => {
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

    const collectionBars = months.map((m) => ({
      month: m,
      label: formatShortMonthLabel(m, lang),
      amount: collectedByMonth.get(m) ?? 0,
      isCurrent: m === currentMonth,
    }));

    const feesVsCollection = months.map((m) => ({
      month: m,
      label: formatShortMonthLabel(m, lang),
      fees: feesByMonth.get(m) ?? 0,
      collected: collectedByMonth.get(m) ?? 0,
      isCurrent: m === currentMonth,
    }));

    return { collectionBars, feesVsCollection };
  }, [months, filteredPayments, filteredCharges, lang, currentMonth]);

  const classDuesComparison = useMemo(() => {
    const map = new Map<string, { classId: string; className: string; studentCount: number; totalDue: number }>();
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

  if (role !== 'admin') return null;

  const hasAnyChartOrDuesData =
    monthlyChartsData.collectionBars.some((b) => b.amount > 0) ||
    monthlyChartsData.feesVsCollection.some((b) => b.fees > 0 || b.collected > 0) ||
    top10Dues.length > 0;

  const bucketLabel = (key: AgeingBucketKey): string => {
    switch (key) {
      case '0-30':
        return t.dashboardBucket0to30;
      case '31-60':
        return t.dashboardBucket31to60;
      case '61-90':
        return t.dashboardBucket61to90;
      case '90+':
        return t.dashboardBucket90Plus;
    }
  };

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
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{t.backButton}</span>
        </button>
        <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
          {t.reportsDashboardTitle}
        </h2>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4 md:items-end">
          <div>
            <label
              htmlFor="dash-from"
              className="block text-[17px] md:text-sm font-semibold text-slate-800"
            >
              {t.dashboardFromMonth}
            </label>
            <input
              id="dash-from"
              type="month"
              value={fromMonth}
              max={toMonth || currentMonth}
              onChange={(e) => setFromMonth(e.target.value)}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            />
          </div>

          <div>
            <label
              htmlFor="dash-to"
              className="block text-[17px] md:text-sm font-semibold text-slate-800"
            >
              {t.dashboardToMonth}
            </label>
            <input
              id="dash-to"
              type="month"
              value={toMonth}
              min={fromMonth}
              onChange={(e) => setToMonth(e.target.value)}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            />
          </div>

          <div>
            <label
              htmlFor="dash-class"
              className="block text-[17px] md:text-sm font-semibold text-slate-800"
            >
              {t.dashboardFilterClass}
            </label>
            <select
              id="dash-class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            >
              <option value="all">{t.allClasses}</option>
              {activeClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setFromMonth(shiftMonthISO(currentMonth, -5));
              setToMonth(currentMonth);
              setClassFilter('all');
            }}
            className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-[17px] md:text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>{t.dashboardLast6MonthsBtn}</span>
          </button>
        </div>
      </section>

      {!hasAnyChartOrDuesData ? (
        <section className="rounded-2xl border border-slate-100 bg-white p-6 md:p-8 text-center shadow-sm">
          <BarChart3 className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-[18px] md:text-lg font-bold text-slate-800">
            {t.dashboardEmptyStateTitle}
          </h3>
          <p className="mt-1 text-[16px] md:text-base text-slate-600">
            {t.dashboardEmptyStateDesc}
          </p>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <MonthCollectionBarChart
              title={t.dashboardMonthlyCollectionTitle}
              currentMonthTag={t.dashboardCurrentMonthTag}
              data={monthlyChartsData.collectionBars}
            />

            <FeesVsCollectionChart
              title={t.dashboardFeesVsCollectionTitle}
              feesLegend={t.dashboardFeesChargedLegend}
              collectedLegend={t.dashboardCollectedLegend}
              data={monthlyChartsData.feesVsCollection}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
            <ClassDuesHorizontalChart
              title={t.dashboardClassDuesTitle}
              emptyText={t.dashboardNoDuesStudents}
              studentsSuffix={t.dashboardStudentsSuffix}
              data={classDuesComparison}
            />

            {/* Top 10 Dues */}
            <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
              <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
                {t.dashboardTop10DuesTitle}
              </h3>

              {top10Dues.length === 0 ? (
                <p className="text-[16px] md:text-sm text-slate-500">{t.dashboardNoDuesStudents}</p>
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600">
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
                            <td className="py-2.5 pr-2 text-slate-500 tabular-nums">{idx + 1}</td>
                            <td className="py-2.5 pr-3 font-bold text-slate-900">{stu.name}</td>
                            <td className="py-2.5 pr-3 text-slate-600">
                              {classMap.get(stu.classId)?.name || '-'}
                            </td>
                            <td className="py-2.5 text-right font-bold text-red-600 tabular-nums">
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
                          <p className="truncate text-[17px] font-bold text-slate-900">
                            {idx + 1}. {stu.name}
                          </p>
                          <p className="text-[15px] text-slate-600">
                            {classMap.get(stu.classId)?.name || '-'} · {t.rollLabel} {stu.roll}
                          </p>
                        </div>
                        <span className="shrink-0 text-[18px] font-bold text-red-600 tabular-nums">
                          {formatRupees(stu.balance)}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Overdue Ageing */}
          <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-amber-600 shrink-0" />
              <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
                {t.dashboardOverdueAgeingTitle}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {ageing.buckets.map((bucket) => {
                const isSevere = bucket.key === '61-90' || bucket.key === '90+';
                return (
                  <div
                    key={bucket.key}
                    className={`rounded-xl border p-3.5 ${
                      isSevere && bucket.studentCount > 0
                        ? 'border-red-200 bg-red-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <p className="text-[15px] md:text-sm font-semibold text-slate-700">
                      {bucketLabel(bucket.key)}
                    </p>
                    <p
                      className={`mt-1 text-[22px] md:text-xl font-extrabold tabular-nums ${
                        bucket.totalDue > 0 ? 'text-red-600' : 'text-slate-700'
                      }`}
                    >
                      {formatRupees(bucket.totalDue)}
                    </p>
                    <p className="mt-0.5 text-[14px] md:text-xs font-medium text-slate-600 tabular-nums">
                      {bucket.studentCount} {t.dashboardStudentsSuffix}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h4 className="text-[17px] md:text-base font-bold text-slate-900">
                  {t.dashboardOverdue30PlusTitle} ({ageing.overdue30Plus.length})
                </h4>

                {ageing.overdue30Plus.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDemandBills(ageing.overdue30Plus.map((item) => item.student.id))
                    }
                    className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2.5 text-[17px] md:text-sm font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                  >
                    <Printer className="h-5 w-5 shrink-0" />
                    <span>{t.dashboardSelectAllDemandBillsBtn}</span>
                  </button>
                )}
              </div>

              {ageing.overdue30Plus.length === 0 ? (
                <p className="text-[16px] md:text-sm text-slate-500">
                  {t.dashboardNoOverdue30Plus}
                </p>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600">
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
                                className="font-bold text-slate-900 hover:text-[#008c69] text-left"
                              >
                                {item.student.name}
                              </button>
                            </td>
                            <td className="py-2.5 pr-3 text-slate-600">
                              {item.classDoc?.name || '-'} · {t.rollLabel} {item.student.roll}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums text-slate-700">
                              {formatDateDDMMYYYY(item.oldestUnpaidDate)}{' '}
                              <span className="ml-1 rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-xs font-bold text-amber-900">
                                {t.dashboardDaysOverdue.replace('{days}', String(item.ageDays))}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-bold text-red-600 tabular-nums">
                              {formatRupees(item.student.balance)}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleSendReminder(item.student)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-[#008c69] hover:bg-emerald-100"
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

                  {/* Mobile Cards */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {ageing.overdue30Plus.map((item) => (
                      <div key={item.student.id} className="py-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenStudent(item.student.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-[18px] font-bold text-slate-900">
                              {item.student.name}
                            </p>
                            <p className="text-[15px] text-slate-600">
                              {item.classDoc?.name || '-'} · {t.rollLabel} {item.student.roll}
                            </p>
                            <p className="mt-0.5 text-[15px] text-amber-800 font-semibold tabular-nums">
                              {t.dashboardOldestUnpaidLabel}:{' '}
                              {formatDateDDMMYYYY(item.oldestUnpaidDate)} (
                              {t.dashboardDaysOverdue.replace('{days}', String(item.ageDays))})
                            </p>
                          </button>
                          <span className="shrink-0 text-[18px] font-bold text-red-600 tabular-nums">
                            {formatRupees(item.student.balance)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSendReminder(item.student)}
                          className="inline-flex w-full min-h-[52px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-[17px] font-semibold text-[#008c69] hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-5 w-5" />
                          <span>{t.dashboardSendReminderBtn}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
