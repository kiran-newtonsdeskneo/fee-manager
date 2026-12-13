import React, { useMemo, useState } from 'react';
import { ArrowLeft, Banknote, CheckCircle2 } from 'lucide-react';
import { SyncBadge } from '../SyncBadge';
import { generateTeacherSalaryBatch } from '../../data/ops';
import { formatRupees, getFriendlyErrorMessage, todayISO, translations } from '../../i18n/translations';
import {
  ClassDoc,
  ClassLogDoc,
  Language,
  MonthSkipDoc,
  TeacherDoc,
  TeacherPayMode,
  TeacherPayrollDoc,
  UserRole,
} from '../../types';
import {
  TeacherMonthDiarySummary,
  computeTeacherMonthDiarySummary,
} from '../../utils/teacherDiaryCalculations';

interface GenerateTeacherSalaryViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  classes: ClassDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  monthSkips: MonthSkipDoc[];
  teacherPayrolls: TeacherPayrollDoc[];
  onBack: () => void;
  onOpenTeacherLogs: (month: string, teacherId: string) => void;
}

export const GenerateTeacherSalaryView: React.FC<GenerateTeacherSalaryViewProps> = ({
  lang,
  role,
  uid,
  classes,
  teachers,
  classLogs,
  monthSkips,
  teacherPayrolls,
  onBack,
  onOpenTeacherLogs,
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const payModeLabel = (mode: TeacherPayMode): string => {
    switch (mode) {
      case 'monthly':
        return t.payModeMonthly;
      case 'both':
        return t.payModeBoth;
      case 'per_class':
      default:
        return t.payModePerClass;
    }
  };

  const payrollByTeacherId = useMemo(() => {
    const map = new Map<string, TeacherPayrollDoc>();
    teacherPayrolls.forEach((p) => {
      if (!p.voided && p.month === month) {
        map.set(p.teacherId, p);
      }
    });
    return map;
  }, [teacherPayrolls, month]);

  const rows = useMemo(() => {
    const relevantTeachers = teachers
      .filter((tr) => tr.active || payrollByTeacherId.has(tr.id))
      .sort((a, b) => a.name.localeCompare(b.name));

    return relevantTeachers.map((teacher) => {
      const summary: TeacherMonthDiarySummary = computeTeacherMonthDiarySummary({
        teacher,
        month,
        classLogs,
        classes,
        monthSkips,
      });
      const existingPayroll = payrollByTeacherId.get(teacher.id) || null;
      return {
        teacher,
        summary,
        existingPayroll,
      };
    });
  }, [teachers, payrollByTeacherId, month, classLogs, classes, monthSkips]);

  const pendingItems = useMemo(
    () =>
      rows
        .filter((r) => r.teacher.active && !r.existingPayroll)
        .map((r) => ({
          teacher: r.teacher,
          perClassCount: r.summary.countedPeriodsForPay,
          logCount: r.summary.countedLogsForPay,
        })),
    [rows]
  );

  if (role !== 'admin') return null;

  const handleGenerate = async () => {
    if (saving || pendingItems.length === 0) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const count = await generateTeacherSalaryBatch({
        month,
        items: pendingItems,
        byUid: uid,
        role,
      });
      setSuccessMsg(t.salaryGeneratedSuccessToast.replace('{count}', String(count)));
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{t.backButton}</span>
        </button>
        <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
          {t.reportsGenerateSalaryTitle}
        </h2>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-semibold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[#00A87E]" />
          <span>{successMsg}</span>
        </div>
      )}

      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="w-full md:max-w-xs">
            <label
              htmlFor="sal-month"
              className="block text-[17px] md:text-base font-semibold text-slate-800"
            >
              {t.selectMonthLabel}
            </label>
            <input
              id="sal-month"
              type="month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setSuccessMsg(null);
                setError(null);
              }}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            />
          </div>

          {pendingItems.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleGenerate()}
              className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition disabled:opacity-50"
            >
              <Banknote className="h-5 w-5 shrink-0" />
              <span>
                {saving
                  ? t.savingButton
                  : t.generateSelectedSalariesButton.replace('{count}', String(pendingItems.length))}
              </span>
            </button>
          )}
        </div>

        {rows.length > 0 && pendingItems.length === 0 && (
          <p className="text-[15px] md:text-sm text-slate-600">{t.noPendingSalariesNote}</p>
        )}
      </section>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
          <p className="text-[17px] md:text-base text-slate-600">{t.noTeachersText}</p>
        </div>
      ) : (
        <section className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-4 font-semibold">{t.teacherColumn}</th>
                  <th className="py-3 px-4 font-semibold">{t.payModeLabel}</th>
                  <th className="py-3 px-4 text-right font-semibold">
                    {t.salaryPerClassPeriodsLabel}
                  </th>
                  <th className="py-3 px-4 font-semibold">{t.statusColumn}</th>
                  <th className="py-3 px-4 text-right font-semibold">
                    {t.salaryPayableAmountLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ teacher, summary, existingPayroll }) => {
                  const perClassCount = existingPayroll
                    ? existingPayroll.perClassCount
                    : summary.countedPeriodsForPay;
                  const logCount = existingPayroll
                    ? existingPayroll.logCount
                    : summary.countedLogsForPay;
                  const payable = existingPayroll
                    ? existingPayroll.totalAmount
                    : summary.payableAmount;

                  return (
                    <tr key={teacher.id}>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {teacher.name}
                        {!teacher.active ? ` (${t.inactiveLabel})` : ''}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div>{payModeLabel(teacher.payMode)}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {teacher.payMode !== 'monthly' && `${formatRupees(teacher.ratePerClass)}/class`}
                          {teacher.payMode === 'both' ? ' · ' : ''}
                          {teacher.payMode !== 'per_class' &&
                            `${formatRupees(teacher.monthlySalary)}/mo`}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <div className="font-bold text-slate-900">{perClassCount}</div>
                        <button
                          type="button"
                          onClick={() => onOpenTeacherLogs(month, teacher.id)}
                          className="text-xs font-semibold text-[#00A87E] underline underline-offset-2 hover:text-[#008c69]"
                        >
                          {t.fromNLogsLink.replace('{count}', String(logCount))}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        {existingPayroll ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                              {t.salaryGeneratedBadge}
                            </span>
                            <SyncBadge
                              hasPendingWrites={existingPayroll.hasPendingWrites}
                              lang={lang}
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-emerald-700">
                        {formatRupees(payable)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {rows.map(({ teacher, summary, existingPayroll }) => {
              const perClassCount = existingPayroll
                ? existingPayroll.perClassCount
                : summary.countedPeriodsForPay;
              const logCount = existingPayroll
                ? existingPayroll.logCount
                : summary.countedLogsForPay;
              const payable = existingPayroll
                ? existingPayroll.totalAmount
                : summary.payableAmount;

              return (
                <div key={teacher.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[18px] font-bold text-slate-900">
                        {teacher.name}
                        {!teacher.active ? ` (${t.inactiveLabel})` : ''}
                      </p>
                      <p className="text-[15px] text-slate-600">{payModeLabel(teacher.payMode)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[18px] font-bold text-emerald-700 tabular-nums">
                        {formatRupees(payable)}
                      </p>
                      {existingPayroll && (
                        <div className="mt-0.5 inline-flex items-center gap-1">
                          <span className="text-[13px] font-semibold text-emerald-800">
                            {t.salaryGeneratedBadge}
                          </span>
                          <SyncBadge
                            hasPendingWrites={existingPayroll.hasPendingWrites}
                            lang={lang}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[15px] tabular-nums">
                    <span className="text-slate-700">
                      {t.salaryPerClassPeriodsLabel}: <strong>{perClassCount}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenTeacherLogs(month, teacher.id)}
                      className="min-h-[44px] px-1 text-[15px] font-semibold text-[#00A87E] underline underline-offset-2"
                    >
                      {t.fromNLogsLink.replace('{count}', String(logCount))}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
