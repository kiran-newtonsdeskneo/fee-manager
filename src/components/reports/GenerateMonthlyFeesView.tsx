import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Search,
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
import { formatShortMonthLabel } from '../../reports/feeReportTemplate';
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

interface UnifiedPreviewRow {
  studentId: string;
  roll: string;
  name: string;
  className: string;
  monthlyFee: number;
  status: 'will_generate' | 'skipped';
  reason?: MonthlyFeeSkipReason;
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
  const [selectedClassId, setSelectedClassId] = useState<string>('all');

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<MonthlyFeePreviewResult | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lockOverrideOpen, setLockOverrideOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [result, setResult] = useState<MonthlyFeeGenerationResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [indexInfo, setIndexInfo] = useState<{ url: string | null; message: string } | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4000);
  };

  const activeClasses = useMemo(
    () => classes.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
  );

  const selectedClassDoc = useMemo(
    () =>
      selectedClassId === 'all'
        ? null
        : activeClasses.find((c) => c.id === selectedClassId) ?? null,
    [activeClasses, selectedClassId]
  );

  const noFeeClassesForMonth = useMemo(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) return [];
    if (selectedClassId === 'all') {
      return activeClasses.filter((c) => c.noFeeMonths?.includes(month));
    }
    return selectedClassDoc?.noFeeMonths?.includes(month) ? [selectedClassDoc] : [];
  }, [activeClasses, month, selectedClassDoc, selectedClassId]);

  const isSingleSelectedClassNoFeeMonth =
    selectedClassId !== 'all' && noFeeClassesForMonth.length > 0;

  const endedClassesForMonth = useMemo(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) return [];
    const candidates =
      selectedClassId === 'all' ? activeClasses : selectedClassDoc ? [selectedClassDoc] : [];
    return candidates.filter(
      (c) =>
        Boolean(c.feesEndMonth) &&
        month > c.feesEndMonth! &&
        !c.noFeeMonths?.includes(month)
    );
  }, [activeClasses, month, selectedClassDoc, selectedClassId]);

  const isSingleSelectedClassEndedMonth =
    selectedClassId !== 'all' && endedClassesForMonth.length > 0;

  const unifiedRows = useMemo<UnifiedPreviewRow[]>(() => {
    if (!preview) return [];
    const list: UnifiedPreviewRow[] = [
      ...preview.billable.map((b) => ({
        studentId: b.studentId,
        roll: b.roll,
        name: b.name,
        className: b.className,
        monthlyFee: b.amount,
        status: 'will_generate' as const,
      })),
      ...preview.skipped.map((sk) => ({
        studentId: sk.studentId,
        roll: sk.roll,
        name: sk.name,
        className: sk.className,
        monthlyFee: sk.monthlyFee,
        status: 'skipped' as const,
        reason: sk.reason,
      })),
    ];

    list.sort(
      (a, b) =>
        a.roll.localeCompare(b.roll, undefined, { numeric: true }) ||
        a.name.localeCompare(b.name)
    );
    return list;
  }, [preview]);

  if (role !== 'admin') return null;

  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);
  const lockedUntil = appConfig?.lockedUntilMonth || '';
  const monthLocked = Boolean(
    lockedUntil && /^\d{4}-\d{2}$/.test(lockedUntil) && month && month <= lockedUntil
  );

  const handleErrorDisplay = (err: unknown) => {
    const idx = extractFirestoreIndexInfo(err);
    if (idx.isIndexError) {
      setIndexInfo({ url: idx.url, message: idx.message });
    } else {
      setIndexInfo(null);
    }
    setError(getFriendlyErrorMessage(err, lang));
  };

  const loadPreview = async (targetMonth: string, targetClassId: string) => {
    if (!isOnline || loadingPreview || versionBlocked) return;
    if (!/^\d{4}-\d{2}$/.test(targetMonth)) {
      setError(t.errRequiredFields);
      return;
    }
    setError(null);
    setIndexInfo(null);
    setLoadingPreview(true);
    try {
      const data = await previewMonthlyFees({
        month: targetMonth,
        classIds: targetClassId === 'all' ? 'all' : [targetClassId],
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

  const handlePreviewClick = () => {
    if (generating) return;
    setResult(null);
    void loadPreview(month, selectedClassId);
  };

  const executeGenerate = async (overrideReason?: string) => {
    if (
      !preview ||
      preview.billable.length === 0 ||
      generating ||
      loadingPreview ||
      !isOnline ||
      versionBlocked ||
      isSingleSelectedClassNoFeeMonth ||
      isSingleSelectedClassEndedMonth
    ) {
      return;
    }
    setConfirmOpen(false);
    setLockOverrideOpen(false);
    setGenerating(true);
    setError(null);
    setIndexInfo(null);
    setResult(null);
    setProgress({ current: 1, total: Math.ceil(preview.billable.length / 150) });

    const targetMonth = preview.month;
    const targetClassId = selectedClassId;

    try {
      const res = await generateMonthlyFeesInChunks({
        month: targetMonth,
        billable: preview.billable,
        classes: activeClasses,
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
        const displayMonth = formatMonthLabel(targetMonth, lang);
        showToast(
          t.generatedFeesToast
            .replace('{count}', String(res.createdCount))
            .replace('{month}', displayMonth)
        );
        // Refresh preview so already-generated students update immediately
        setLoadingPreview(true);
        try {
          const refreshed = await previewMonthlyFees({
            month: targetMonth,
            classIds: targetClassId === 'all' ? 'all' : [targetClassId],
            role,
            lockedUntilMonth: lockedUntil,
          });
          setPreview(refreshed);
        } catch (refreshErr) {
          setPreview(null);
          handleErrorDisplay(refreshErr);
        } finally {
          setLoadingPreview(false);
        }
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
      case 'joined_after_month':
        return t.skipReasonJoinedAfterMonth;
      case 'zero_fee':
        return t.skipReasonZeroFee;
      case 'inactive':
        return t.skipReasonInactive;
      case 'no_fee_month':
        return t.skipReasonNoFeeMonth;
      case 'class_ended':
        return t.skipReasonClassEnded;
    }
  };

  const monthLabel = formatMonthLabel(preview?.month || month, lang);
  const classScopeLabel =
    selectedClassId === 'all' ? t.allClasses : selectedClassDoc?.name || t.allClasses;

  const billableCount = preview?.billable.length ?? 0;
  const skippedCount = preview?.skipped.length ?? 0;
  const totalAmount = preview?.totalAmount ?? 0;

  const canGenerate =
    Boolean(preview) &&
    billableCount > 0 &&
    !loadingPreview &&
    !generating &&
    isOnline &&
    !versionBlocked &&
    !isSingleSelectedClassNoFeeMonth &&
    !isSingleSelectedClassEndedMonth;

  const confirmDesc = preview
    ? t.generateConfirmDesc
        .replace('{count}', String(preview.billable.length))
        .replace('{amount}', formatRupees(preview.totalAmount))
        .replace('{month}', monthLabel)
        .replace('{class}', classScopeLabel)
    : '';

  return (
    <div className="space-y-5 pb-10 text-[#1B2430]">
      {/* 1. Title & Subtitle */}
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={generating}
          aria-label={t.backButton}
          className="inline-flex min-h-[48px] md:min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[#DDE3EA] bg-white px-3 text-[#1B2430] hover:bg-[#F2F5F8] disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[22px] md:text-2xl font-bold text-[#1B2430] leading-tight">
              {t.reportsGenerateFeesTitle}
            </h2>
            {monthLocked && <LockedMonthBadge lang={lang} />}
          </div>
          <p className="mt-1 text-[15px] md:text-sm text-[#5B6675]">
            {t.reportsGenerateFeesDesc}
          </p>
        </div>
      </div>

      {!isOnline && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-[#E8C97A] bg-[#FFF6E5] px-4 py-3 text-[15px] md:text-sm font-semibold text-[#1B2430]"
        >
          <WifiOff className="h-5 w-5 shrink-0 text-amber-800" />
          <span>{t.needsInternetLabel}</span>
        </div>
      )}

      {versionBlocked && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-[#FDECEA] px-4 py-3 text-[15px] md:text-sm font-semibold text-[#B3261E]"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{t.errUpdateRequired}</span>
        </div>
      )}

      {/* 2. Controls Row */}
      <section className="rounded-2xl border border-[#DDE3EA] bg-white p-4 md:p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px_auto] md:items-end">
          <div>
            <label
              htmlFor="gen-class"
              className="block text-[15px] md:text-sm font-semibold text-[#1B2430]"
            >
              {t.classLabel}
            </label>
            <select
              id="gen-class"
              value={selectedClassId}
              disabled={!isOnline || generating}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setPreview(null);
                setResult(null);
                setError(null);
                setIndexInfo(null);
              }}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[44px] rounded-xl border border-[#DDE3EA] bg-white px-3.5 py-2 text-[16px] md:text-sm font-medium text-[#1B2430] focus:border-[#0B7A5A] focus:outline-none focus:ring-2 focus:ring-[#0B7A5A]/20 disabled:bg-slate-100"
            >
              <option value="all">{t.allClasses}</option>
              {activeClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="gen-month"
              className="block text-[15px] md:text-sm font-semibold text-[#1B2430]"
            >
              {t.selectMonthLabel}
            </label>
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
              className="mt-1.5 w-full min-h-[52px] md:min-h-[44px] rounded-xl border border-[#DDE3EA] bg-white px-3.5 py-2 text-[16px] md:text-sm font-medium text-[#1B2430] tabular-nums focus:border-[#0B7A5A] focus:outline-none focus:ring-2 focus:ring-[#0B7A5A]/20 disabled:bg-slate-100"
            />
          </div>

          <button
            type="button"
            disabled={!isOnline || loadingPreview || generating || versionBlocked}
            onClick={handlePreviewClick}
            className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0B7A5A] bg-white px-5 py-2.5 text-[16px] md:text-sm font-bold text-[#0B7A5A] hover:bg-[#E6F4EF] active:scale-[0.99] transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A]"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span>{loadingPreview ? t.loadingPreviewLabel : t.previewShortButton}</span>
          </button>
        </div>

        {/* 3. Notice Banner (fee-free month) */}
        {noFeeClassesForMonth.length > 0 && (
          <div
            role="status"
            className="rounded-xl border border-[#E8C97A] bg-[#FFF6E5] px-4 py-3 text-[15px] md:text-sm font-bold text-[#1B2430]"
          >
            {t.noFeeMonthBanner
              .replace('{month}', formatMonthLabel(month, lang))
              .replace('{classes}', noFeeClassesForMonth.map((c) => c.name).join(', '))}
          </div>
        )}

        {/* Notice Banner (fee collection ended for class) */}
        {endedClassesForMonth.map((cls) => (
          <div
            key={cls.id}
            role="status"
            className="rounded-xl border border-[#E8C97A] bg-[#FFF6E5] px-4 py-3 text-[15px] md:text-sm font-bold text-[#1B2430]"
          >
            {t.feesEndedBanner
              .replace('{class}', cls.name)
              .replace(
                '{month}',
                `${formatShortMonthLabel(cls.feesEndMonth!, lang, false)} ${cls.feesEndMonth!.slice(0, 4)}`
              )}
          </div>
        ))}

        {monthLocked && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#E8C97A] bg-[#FFF6E5] px-4 py-3 text-[15px] md:text-sm font-medium text-[#1B2430]"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
            <span>{t.errGenerateMonthLocked.replace('{month}', lockedUntil)}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-[#FDECEA] px-4 py-3 text-[15px] md:text-sm font-medium text-[#B3261E] space-y-2"
          >
            <p>{error}</p>
            {indexInfo && (
              <div className="text-[14px] md:text-xs space-y-1">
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
                <p className="break-words">
                  {t.indexHelpNeededPrefix} {indexInfo.message}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Progress */}
      {generating && progress && (
        <section className="rounded-xl border border-[#0B7A5A]/30 bg-[#E6F4EF] px-4 py-3">
          <p className="text-[15px] md:text-sm font-bold text-[#0B7A5A]">
            {t.savingChunkProgress
              .replace('{current}', String(progress.current))
              .replace('{total}', String(progress.total))}
          </p>
        </section>
      )}

      {/* Partial Failure */}
      {result && result.failedChunkIndex !== null && (
        <section className="rounded-xl border border-[#E8C97A] bg-[#FFF6E5] p-4 space-y-1.5">
          <h3 className="text-[16px] md:text-base font-bold text-[#1B2430]">
            {t.generatePartialFailureTitle}
          </h3>
          <p className="text-[15px] md:text-sm text-[#1B2430]">
            {t.generatePartialFailureDesc
              .replace('{succeeded}', String(result.succeededChunks))
              .replace('{total}', String(result.totalChunks))
              .replace('{failed}', String(result.failedChunkIndex))}
          </p>
        </section>
      )}

      {/* Post-generation success bar */}
      {result && result.failedChunkIndex === null && (
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#0B7A5A]/25 bg-[#E6F4EF] px-4 py-3.5">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B7A5A]" />
            <div>
              <p className="text-[15px] md:text-sm font-bold text-[#1B2430]">
                {t.generateSuccessTitle}
              </p>
              <p className="text-[14px] md:text-sm text-[#1B2430]/90">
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
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0B7A5A] bg-white px-3.5 py-2 text-[14px] md:text-sm font-semibold text-[#0B7A5A] hover:bg-emerald-50 transition whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>{t.openDemandBillsForMonth}</span>
          </button>
        </section>
      )}

      {/* 4. Summary Cards (three small cards in one row) */}
      <section className="grid grid-cols-3 gap-2.5 md:gap-4">
        <div className="rounded-xl border border-[#DDE3EA] bg-white p-3 md:p-4 min-w-0">
          <p className="text-[13px] md:text-xs font-medium text-[#5B6675] truncate">
            {t.willGenerateLabel}
          </p>
          <p className="mt-1 text-[22px] md:text-2xl font-bold text-[#0B7A5A] tabular-nums">
            {preview ? billableCount : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-[#DDE3EA] bg-white p-3 md:p-4 min-w-0">
          <p className="text-[13px] md:text-xs font-medium text-[#5B6675] truncate">
            {t.skippedLabel}
          </p>
          <p className="mt-1 text-[22px] md:text-2xl font-bold text-[#5B6675] tabular-nums">
            {preview ? skippedCount : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-[#DDE3EA] bg-white p-3 md:p-4 min-w-0">
          <p className="text-[13px] md:text-xs font-medium text-[#5B6675] truncate">
            {t.totalAmountToChargeLabel}
          </p>
          <p className="mt-1 text-[20px] md:text-2xl font-bold text-[#1B2430] tabular-nums truncate">
            {preview ? formatRupees(totalAmount) : '—'}
          </p>
        </div>
      </section>

      {/* 5. Result Table (desktop) & Stacked Cards (mobile) */}
      {!preview && !loadingPreview && (
        <div className="rounded-2xl border border-[#DDE3EA] bg-white p-6 text-center text-[15px] md:text-sm text-[#5B6675]">
          {t.noResultsPreviewHint}
        </div>
      )}

      {preview && (
        <section className="space-y-4">
          {unifiedRows.length === 0 ? (
            <div className="rounded-2xl border border-[#DDE3EA] bg-white p-6 text-center text-[15px] md:text-sm text-[#5B6675]">
              {t.noStudentsToCharge}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-hidden rounded-2xl border border-[#DDE3EA] bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="bg-[#F2F5F8] border-b border-[#DDE3EA]">
                      <tr className="text-[12px] font-semibold uppercase tracking-wider text-[#5B6675]">
                        <th scope="col" className="px-4 py-3 whitespace-nowrap">
                          {t.rollLabel}
                        </th>
                        <th scope="col" className="px-4 py-3">
                          {t.studentColumn}
                        </th>
                        <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                          {t.monthlyFeeLabel}
                        </th>
                        <th scope="col" className="px-4 py-3 whitespace-nowrap">
                          {t.resultColumn}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE3EA]">
                      {unifiedRows.map((row) => (
                        <tr key={row.studentId} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 text-[#5B6675] tabular-nums whitespace-nowrap">
                            {row.roll}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-[#1B2430]">{row.name}</span>
                            {selectedClassId === 'all' && row.className && (
                              <span className="ml-2 text-xs text-[#5B6675]">({row.className})</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-[#1B2430] tabular-nums whitespace-nowrap">
                            {formatRupees(row.monthlyFee)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {row.status === 'will_generate' ? (
                              <span className="inline-flex items-center rounded-full bg-[#E6F4EF] px-2.5 py-0.5 text-xs font-semibold text-[#0B7A5A]">
                                {t.willGenerateLabel}
                              </span>
                            ) : (
                              <span className="inline-flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center rounded-full bg-[#EEF2F6] px-2.5 py-0.5 text-xs font-semibold text-[#5B6675]">
                                  {t.skippedLabel}
                                </span>
                                {row.reason && (
                                  <span className="text-xs text-[#5B6675]">
                                    {skipReasonText(row.reason)}
                                  </span>
                                )}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="space-y-2.5 md:hidden">
                {unifiedRows.map((row) => (
                  <div
                    key={row.studentId}
                    className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[17px] font-bold text-[#1B2430] truncate">{row.name}</p>
                        <p className="text-[14px] text-[#5B6675] tabular-nums">
                          {t.rollLabel} {row.roll}
                          {selectedClassId === 'all' && row.className ? ` · ${row.className}` : ''}
                        </p>
                      </div>
                      <p className="text-[17px] font-bold text-[#1B2430] tabular-nums shrink-0">
                        {formatRupees(row.monthlyFee)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {row.status === 'will_generate' ? (
                        <span className="inline-flex items-center rounded-full bg-[#E6F4EF] px-2.5 py-0.5 text-[13px] font-semibold text-[#0B7A5A]">
                          {t.willGenerateLabel}
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center rounded-full bg-[#EEF2F6] px-2.5 py-0.5 text-[13px] font-semibold text-[#5B6675]">
                            {t.skippedLabel}
                          </span>
                          {row.reason && (
                            <span className="text-[14px] text-[#5B6675]">
                              {skipReasonText(row.reason)}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* 6. Primary Button at Bottom Right */}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={!canGenerate}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center rounded-xl bg-[#0B7A5A] px-6 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#09644a] active:scale-[0.99] transition disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A] focus-visible:ring-offset-2"
            >
              {t.generateNButton.replace('{count}', String(billableCount))}
            </button>
          </div>
        </section>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#1B2430] px-4 py-2.5 text-[15px] md:text-sm font-semibold text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={t.generateConfirmTitle}
        description={confirmDesc}
        confirmLabel={t.generateNButton.replace('{count}', String(billableCount))}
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
