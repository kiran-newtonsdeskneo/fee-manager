import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  WifiOff,
} from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { LockedMonthBadge } from '../LockedMonthBadge';
import { LockedMonthOverrideDialog } from '../LockedMonthOverrideDialog';
import {
  MonthlyFeeGenerationResult,
  extractFirestoreIndexInfo,
  generateMonthlyFeesInChunks,
  previewMonthlyFees,
} from '../../data/ops';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  formatRupees,
  getFriendlyErrorMessage,
  todayISO,
  translations,
} from '../../i18n/translations';
import {
  APP_VERSION,
  AppConfigDoc,
  ClassDoc,
  Language,
  MonthlyFeePreviewResult,
  MonthlyFeeSkipReason,
  UserRole,
} from '../../types';
import { formatMonthLabel } from '../../utils/messageTemplates';

interface GenerateMonthlyFeesViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  classes: ClassDoc[];
  appConfig: AppConfigDoc | null;
  onBack: () => void;
  onOpenDemandBills: (month: string) => void;
}

export const GenerateMonthlyFeesView: React.FC<GenerateMonthlyFeesViewProps> = ({
  lang,
  role,
  uid,
  classes,
  appConfig,
  onBack,
  onOpenDemandBills,
}) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();

  const [month, setMonth] = useState(() => todayISO().slice(0, 7));
  const [classScope, setClassScope] = useState<'all' | 'specific'>('all');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<MonthlyFeePreviewResult | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lockOverrideOpen, setLockOverrideOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [result, setResult] = useState<MonthlyFeeGenerationResult | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [indexInfo, setIndexInfo] = useState<{ url: string | null; message: string } | null>(null);

  const activeClasses = useMemo(
    () => classes.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
  );

  if (role !== 'admin') return null;

  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);
  const lockedUntil = appConfig?.lockedUntilMonth || '';
  const monthLocked = Boolean(
    lockedUntil && /^\d{4}-\d{2}$/.test(lockedUntil) && month && month <= lockedUntil
  );

  const handleToggleClass = (classId: string) => {
    setPreview(null);
    setResult(null);
    setSelectedClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const handleErrorDisplay = (err: unknown) => {
    const idx = extractFirestoreIndexInfo(err);
    if (idx.isIndexError) {
      setIndexInfo({ url: idx.url, message: idx.message });
    } else {
      setIndexInfo(null);
    }
    setError(getFriendlyErrorMessage(err, lang));
  };

  const handleLoadPreview = async () => {
    if (!isOnline || loadingPreview || generating || versionBlocked) return;
    if (classScope === 'specific' && selectedClassIds.length === 0) {
      setError(t.errRequiredFields);
      return;
    }
    setError(null);
    setIndexInfo(null);
    setResult(null);
    setLoadingPreview(true);
    try {
      const data = await previewMonthlyFees({
        month,
        classIds: classScope === 'all' ? 'all' : selectedClassIds,
        role,
        lockedUntilMonth: lockedUntil,
      });
      setPreview(data);
    } catch (err) {
      setPreview(null);
      handleErrorDisplay(err);
    } finally {
      setLoadingPreview(false);
    }
  };

  const executeGenerate = async (overrideReason?: string) => {
    if (!preview || preview.billable.length === 0 || generating || !isOnline || versionBlocked) {
      return;
    }
    setConfirmOpen(false);
    setLockOverrideOpen(false);
    setGenerating(true);
    setError(null);
    setIndexInfo(null);
    setResult(null);
    setProgress({ current: 1, total: Math.ceil(preview.billable.length / 150) });

    try {
      const res = await generateMonthlyFeesInChunks({
        month: preview.month,
        billable: preview.billable,
        byUid: uid,
        role,
        lockedUntilMonth: lockedUntil,
        allowLockedMonthOverride: Boolean(overrideReason),
        lockedMonthOverrideReason: overrideReason,
        onProgress: (current, total) => setProgress({ current, total }),
      });
      setResult(res);
      if (res.failedChunkIndex !== null && res.error) {
        handleErrorDisplay(res.error);
      } else {
        setPreview(null);
      }
    } catch (err) {
      handleErrorDisplay(err);
    } finally {
      setGenerating(false);
      setProgress(null);
    }
  };

  const handleConfirmGenerate = () => {
    if (monthLocked) {
      setConfirmOpen(false);
      setLockOverrideOpen(true);
      return;
    }
    void executeGenerate();
  };

  const skipReasonText = (reason: MonthlyFeeSkipReason): string => {
    switch (reason) {
      case 'already_generated':
        return t.skipReasonAlreadyGenerated;
      case 'zero_fee':
        return t.skipReasonZeroFee;
      case 'inactive':
        return t.skipReasonInactive;
      case 'joined_after_month':
        return t.skipReasonJoinedAfterMonth;
    }
  };

  const monthLabel = formatMonthLabel(preview?.month || month, lang);
  const confirmDesc = preview
    ? t.generateConfirmDesc
        .replace('{count}', String(preview.billable.length))
        .replace('{amount}', formatRupees(preview.totalAmount))
        .replace('{month}', monthLabel)
    : '';

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={generating}
          className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{t.backButton}</span>
        </button>
        <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
          {t.reportsGenerateFeesTitle}
        </h2>
      </div>

      {!isOnline && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-[17px] md:text-base font-semibold text-amber-900"
        >
          <WifiOff className="h-5 w-5 shrink-0 text-amber-700" />
          <span>{t.needsInternetLabel}</span>
        </div>
      )}

      {versionBlocked && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-[17px] md:text-base font-semibold text-red-700"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{t.errUpdateRequired}</span>
        </div>
      )}

      {/* Selection Form */}
      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="gen-month"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.selectMonthLabel}
              </label>
              {monthLocked && <LockedMonthBadge lang={lang} />}
            </div>
            <input
              id="gen-month"
              type="month"
              disabled={!isOnline || generating}
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPreview(null);
                setResult(null);
                setError(null);
                setIndexInfo(null);
              }}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25 disabled:bg-slate-100"
            />
          </div>

          <div>
            <p className="block text-[17px] md:text-base font-semibold text-slate-800">
              {t.selectClassesLabel}
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                disabled={!isOnline || generating}
                onClick={() => {
                  setClassScope('all');
                  setPreview(null);
                  setResult(null);
                }}
                className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition ${
                  classScope === 'all'
                    ? 'bg-[#00C896] text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {t.allClasses}
              </button>
              <button
                type="button"
                disabled={!isOnline || generating}
                onClick={() => {
                  setClassScope('specific');
                  setPreview(null);
                  setResult(null);
                }}
                className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition ${
                  classScope === 'specific'
                    ? 'bg-[#00C896] text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {t.specificClassesOption}
              </button>
            </div>
          </div>
        </div>

        {classScope === 'specific' && (
          <div className="rounded-xl border border-slate-200 p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {activeClasses.map((cls) => (
                <label
                  key={cls.id}
                  className="flex min-h-[48px] items-center gap-3 rounded-lg px-2 cursor-pointer hover:bg-slate-50 text-[17px] md:text-base text-slate-800"
                >
                  <input
                    type="checkbox"
                    disabled={!isOnline || generating}
                    checked={selectedClassIds.includes(cls.id)}
                    onChange={() => handleToggleClass(cls.id)}
                    className="h-5 w-5 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
                  />
                  <span className="truncate">{cls.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {monthLocked && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[17px] md:text-base font-medium text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <span>{t.errGenerateMonthLocked.replace('{month}', lockedUntil)}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700 space-y-2"
          >
            <p>{error}</p>
            {indexInfo && (
              <div className="text-[15px] md:text-sm space-y-1">
                {indexInfo.url && (
                  <a
                    href={indexInfo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold underline break-all"
                  >
                    <span>{t.indexHelpConsoleLink}</span>
                    <ExternalLink className="h-4 w-4 shrink-0" />
                  </a>
                )}
                <p className="text-red-800 break-words">
                  {t.indexHelpNeededPrefix} {indexInfo.message}
                </p>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={!isOnline || loadingPreview || generating || versionBlocked}
          onClick={() => void handleLoadPreview()}
          className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
        >
          <CalendarPlus className="h-5 w-5 shrink-0" />
          <span>
            {!isOnline
              ? t.needsInternetLabel
              : loadingPreview
                ? t.loadingPreviewLabel
                : t.previewChargesButton}
          </span>
        </button>
      </section>

      {/* Progress */}
      {generating && progress && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 md:p-5">
          <p className="text-[17px] md:text-base font-bold text-emerald-900">
            {t.savingChunkProgress
              .replace('{current}', String(progress.current))
              .replace('{total}', String(progress.total))}
          </p>
        </section>
      )}

      {/* Partial Failure */}
      {result && result.failedChunkIndex !== null && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 md:p-5 space-y-2">
          <h3 className="text-[18px] md:text-lg font-bold text-amber-950">
            {t.generatePartialFailureTitle}
          </h3>
          <p className="text-[17px] md:text-base text-amber-900">
            {t.generatePartialFailureDesc
              .replace('{succeeded}', String(result.succeededChunks))
              .replace('{total}', String(result.totalChunks))
              .replace('{failed}', String(result.failedChunkIndex))}
          </p>
        </section>
      )}

      {/* Success Summary */}
      {result && result.failedChunkIndex === null && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 md:p-5 space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            <div>
              <h3 className="text-[18px] md:text-lg font-bold text-emerald-950">
                {t.generateSuccessTitle}
              </h3>
              <p className="mt-1 text-[17px] md:text-base text-emerald-900">
                {t.generateSuccessDesc
                  .replace('{count}', String(result.createdCount))
                  .replace('{amount}', formatRupees(result.createdAmount))
                  .replace('{month}', formatMonthLabel(month, lang))}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenDemandBills(month)}
            className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
          >
            <FileSpreadsheet className="h-5 w-5 shrink-0" />
            <span>{t.openDemandBillsForMonth}</span>
          </button>
        </section>
      )}

      {/* Preview Details */}
      {preview && (
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
              {t.generateFeesPreviewHeading} — {monthLabel}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-[15px] md:text-sm font-medium text-slate-600">
                {t.studentsToChargeLabel}
              </p>
              <p className="mt-1 text-[28px] md:text-2xl font-bold text-slate-900 tabular-nums">
                {preview.billable.length}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="text-[15px] md:text-sm font-medium text-emerald-800">
                {t.totalAmountToChargeLabel}
              </p>
              <p className="mt-1 text-[28px] md:text-2xl font-bold text-emerald-900 tabular-nums">
                {formatRupees(preview.totalAmount)}
              </p>
            </div>
          </div>

          {/* Per-class summary */}
          {preview.classSummaries.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-[17px] md:text-base font-bold text-slate-900">
                {t.classSummaryHeading}
              </h4>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-base">
                  <thead className="bg-slate-50 text-sm font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">{t.classLabel}</th>
                      <th className="px-4 py-2.5 text-right">{t.studentsToChargeLabel}</th>
                      <th className="px-4 py-2.5 text-right">{t.totalAmountToChargeLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.classSummaries.map((cs) => (
                      <tr key={cs.classId}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{cs.className}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{cs.studentCount}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatRupees(cs.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="space-y-2 md:hidden">
                {preview.classSummaries.map((cs) => (
                  <div
                    key={cs.classId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <p className="text-[18px] font-bold text-slate-900">{cs.className}</p>
                      <p className="text-[15px] text-slate-600 tabular-nums">
                        {cs.studentCount} {t.studentsCountLabel}
                      </p>
                    </div>
                    <p className="text-[18px] font-bold text-slate-900 tabular-nums">
                      {formatRupees(cs.totalAmount)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {preview.billable.length === 0 ? (
            <p className="text-[17px] md:text-base text-slate-600">{t.noStudentsToCharge}</p>
          ) : (
            <button
              type="button"
              disabled={!isOnline || generating || versionBlocked}
              onClick={() => setConfirmOpen(true)}
              className="w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
            >
              {t.generateChargesButton} ({preview.billable.length})
            </button>
          )}

          {/* Skipped students */}
          {preview.skipped.length > 0 && (
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <h4 className="text-[17px] md:text-base font-bold text-slate-900">
                {t.skippedStudentsHeading.replace('{count}', String(preview.skipped.length))}
              </h4>

              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">{t.studentColumn}</th>
                      <th className="px-4 py-2.5">{t.classLabel}</th>
                      <th className="px-4 py-2.5">{t.rollLabel}</th>
                      <th className="px-4 py-2.5">{t.statusColumn}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.skipped.map((sk) => (
                      <tr key={sk.studentId}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{sk.name}</td>
                        <td className="px-4 py-2.5 text-slate-700">{sk.className}</td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-700">{sk.roll}</td>
                        <td className="px-4 py-2.5 font-medium text-amber-800">
                          {skipReasonText(sk.reason)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2 md:hidden">
                {preview.skipped.map((sk) => (
                  <div
                    key={sk.studentId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1"
                  >
                    <p className="text-[18px] font-bold text-slate-900">{sk.name}</p>
                    <p className="text-[15px] text-slate-600 tabular-nums">
                      {sk.className} · {t.rollLabel} {sk.roll}
                    </p>
                    <p className="text-[15px] font-semibold text-amber-800">
                      {skipReasonText(sk.reason)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={t.generateConfirmTitle}
        description={confirmDesc}
        confirmLabel={t.generateChargesButton}
        cancelLabel={t.cancelButton}
        loading={generating}
        onConfirm={handleConfirmGenerate}
        onCancel={() => setConfirmOpen(false)}
      />

      <LockedMonthOverrideDialog
        open={lockOverrideOpen}
        lang={lang}
        lockedUntilMonth={lockedUntil}
        description={confirmDesc}
        loading={generating}
        onConfirm={(overrideReason) => void executeGenerate(overrideReason)}
        onCancel={() => setLockOverrideOpen(false)}
      />
    </div>
  );
};
