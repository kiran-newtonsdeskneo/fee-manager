import React, { useMemo, useState } from 'react';
import { ArrowLeft, Ban, Banknote, CheckCircle2, X } from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { LockedMonthBadge } from '../LockedMonthBadge';
import { LockedMonthOverrideDialog } from '../LockedMonthOverrideDialog';
import { SyncBadge } from '../SyncBadge';
import { generateTeacherSalaryBatch, voidTeacherPayroll } from '../../data/ops';
import { formatRupees, getFriendlyErrorMessage, todayISO, translations } from '../../i18n/translations';
import {
  AppConfigDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  MonthSkipDoc,
  TeacherDoc,
  TeacherPayMode,
  TeacherPayrollDoc,
  UserRole,
} from '../../types';
import { isMonthLocked } from '../../utils/reportCalculations';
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
  appConfig?: AppConfigDoc | null;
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
  appConfig,
  onBack,
  onOpenTeacherLogs,
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [genLockOverrideOpen, setGenLockOverrideOpen] = useState(false);

  // Void payroll state
  const [voidTarget, setVoidTarget] = useState<{
    payroll: TeacherPayrollDoc;
    teacherName: string;
  } | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidConfirmOpen, setVoidConfirmOpen] = useState(false);
  const [voidLockOverrideOpen, setVoidLockOverrideOpen] = useState(false);
  const [voiding, setVoiding] = useState(false);

  const lockedUntilMonth = appConfig?.lockedUntilMonth?.trim() || '';
  const monthIsLocked = isMonthLocked(month, lockedUntilMonth);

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

  const executeGenerate = async (overrideReason?: string) => {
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
        lockedUntilMonth,
        allowLockedMonthOverride: Boolean(overrideReason),
        lockedMonthOverrideReason: overrideReason,
      });
      setGenLockOverrideOpen(false);
      setSuccessMsg(t.salaryGeneratedSuccessToast.replace('{count}', String(count)));
    } catch (err) {
      setGenLockOverrideOpen(false);
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateClick = () => {
    if (saving || pendingItems.length === 0) return;
    if (monthIsLocked) {
      setGenLockOverrideOpen(true);
      return;
    }
    void executeGenerate();
  };

  const openVoidPayroll = (payroll: TeacherPayrollDoc, teacherName: string) => {
    if (payroll.voided) return;
    setVoidTarget({ payroll, teacherName });
    setVoidReason('');
    setVoidConfirmOpen(false);
    setVoidLockOverrideOpen(false);
    setError(null);
  };

  const handleVoidFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) {
      setError(t.errVoidPayrollReasonRequired);
      return;
    }
    setError(null);
    setVoidConfirmOpen(true);
  };

  const executeVoidPayroll = async (overrideReason?: string) => {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    setError(null);
    try {
      await voidTeacherPayroll({
        payroll: voidTarget.payroll,
        reason: voidReason,
        teacherName: voidTarget.teacherName,
        byUid: uid,
        role,
        lockedUntilMonth,
        allowLockedMonthOverride: Boolean(overrideReason),
        lockedMonthOverrideReason: overrideReason,
      });
      setVoidConfirmOpen(false);
      setVoidLockOverrideOpen(false);
      setVoidTarget(null);
      setVoidReason('');
    } catch (err) {
      setVoidConfirmOpen(false);
      setVoidLockOverrideOpen(false);
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setVoiding(false);
    }
  };

  const handleConfirmVoidPayroll = () => {
    if (!voidTarget) return;
    if (isMonthLocked(voidTarget.payroll.month, lockedUntilMonth)) {
      setVoidConfirmOpen(false);
      setVoidLockOverrideOpen(true);
      return;
    }
    void executeVoidPayroll();
  };

  const voidDesc = voidTarget
    ? t.voidSalaryDesc
        .replace('{name}', voidTarget.teacherName)
        .replace('{month}', voidTarget.payroll.month)
        .replace('{amount}', formatRupees(voidTarget.payroll.totalAmount))
    : '';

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
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sal-month"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.selectMonthLabel}
              </label>
              {monthIsLocked && <LockedMonthBadge lang={lang} />}
            </div>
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
              onClick={handleGenerateClick}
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
                  <th className="py-3 px-4 text-right font-semibold">{t.actionsColumn}</th>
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
                      <td className="py-3 px-4 text-right">
                        {existingPayroll && (
                          <button
                            type="button"
                            onClick={() => openVoidPayroll(existingPayroll, teacher.name)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Ban className="h-4 w-4" />
                            <span>{t.voidSalaryButton}</span>
                          </button>
                        )}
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

                  {existingPayroll && (
                    <button
                      type="button"
                      onClick={() => openVoidPayroll(existingPayroll, teacher.name)}
                      className="inline-flex w-full min-h-[52px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[17px] font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Ban className="h-5 w-5" />
                      <span>{t.voidSalaryButton}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Generate Locked-Month Override Dialog */}
      <LockedMonthOverrideDialog
        open={genLockOverrideOpen}
        lang={lang}
        lockedUntilMonth={lockedUntilMonth}
        loading={saving}
        onConfirm={(overrideReason) => void executeGenerate(overrideReason)}
        onCancel={() => setGenLockOverrideOpen(false)}
      />

      {/* Void Payroll Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !voiding) setVoidTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
                {t.voidSalaryTitle}
              </h3>
              <button
                type="button"
                disabled={voiding}
                onClick={() => setVoidTarget(null)}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-[15px] md:text-sm text-slate-600">{voidDesc}</p>

            <form onSubmit={handleVoidFormSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="void-payroll-reason"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.voidReasonInputLabel} *
                </label>
                <input
                  id="void-payroll-reason"
                  type="text"
                  required
                  value={voidReason}
                  placeholder={t.voidReasonPlaceholder}
                  onChange={(e) => setVoidReason(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 md:flex-row">
                <button
                  type="button"
                  disabled={voiding}
                  onClick={() => setVoidTarget(null)}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={voiding}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-red-600 px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-red-700"
                >
                  {t.continueToConfirmButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={voidConfirmOpen}
        title={t.voidSalaryTitle}
        description={voidDesc}
        confirmLabel={t.voidSalaryButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={voiding}
        onConfirm={handleConfirmVoidPayroll}
        onCancel={() => setVoidConfirmOpen(false)}
      />

      <LockedMonthOverrideDialog
        open={voidLockOverrideOpen}
        lang={lang}
        lockedUntilMonth={lockedUntilMonth}
        description={voidDesc}
        loading={voiding}
        onConfirm={(overrideReason) => void executeVoidPayroll(overrideReason)}
        onCancel={() => setVoidLockOverrideOpen(false)}
      />
    </div>
  );
};
