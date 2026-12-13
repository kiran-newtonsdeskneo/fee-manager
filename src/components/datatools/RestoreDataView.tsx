import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Upload,
  WifiOff,
} from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  applyBalanceRecalculation,
  executeServerRestore,
  previewBalanceRecalculation,
  previewServerRestore,
} from '../../data/ops';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { formatRupees, getFriendlyErrorMessage, translations } from '../../i18n/translations';
import {
  APP_VERSION,
  AppConfigDoc,
  BackupFilePayload,
  Language,
  RecalculatePreviewResult,
  RestoreChunkLog,
  RestoreCollectionKey,
  RestoreCollectionPreview,
  UserRole,
} from '../../types';

const MAX_BACKUP_BYTES = 25 * 1024 * 1024; // 25 MB

interface RestoreDataViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  appConfig: AppConfigDoc | null;
  onBack: () => void;
}

export const RestoreDataView: React.FC<RestoreDataViewProps> = ({
  lang,
  role,
  uid,
  appConfig,
  onBack,
}) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{
    collectionName: string;
    completed: number;
    total: number;
  } | null>(null);
  const [previews, setPreviews] = useState<RestoreCollectionPreview[] | null>(null);

  const [confirmText, setConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{
    collectionName: RestoreCollectionKey;
    chunkIndex: number;
    totalChunks: number;
  } | null>(null);

  const [restoreResult, setRestoreResult] = useState<{
    chunkLogs: RestoreChunkLog[];
    totalCreated: number;
    failedChunks: number;
  } | null>(null);

  // Automatic post-restore recalculate balances preview
  const [recalcLoading, setRecalcLoading] = useState(false);
  const [recalcPreview, setRecalcPreview] = useState<RecalculatePreviewResult | null>(null);
  const [recalcConfirmOpen, setRecalcConfirmOpen] = useState(false);
  const [applyingRecalc, setApplyingRecalc] = useState(false);
  const [recalcSuccess, setRecalcSuccess] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const totalToCreate = useMemo(
    () => (previews ? previews.reduce((sum, p) => sum + p.toCreate.length, 0) : 0),
    [previews]
  );

  if (role !== 'admin') return null;

  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);

  const formatBalanceText = (bal: number): string => {
    const n = Math.round(bal);
    if (n > 0) return `${t.statusDue} ${formatRupees(n)}`;
    if (n < 0) return `${t.advanceLabel} ${formatRupees(Math.abs(n))}`;
    return `${t.statusPaid} (${formatRupees(0)})`;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setPreviews(null);
    setRestoreResult(null);
    setRecalcPreview(null);
    setRecalcSuccess(false);
    setConfirmText('');

    if (!isOnline) {
      setError(t.errNeedsInternet);
      return;
    }
    if (versionBlocked) {
      setError(t.errUpdateRequired);
      return;
    }
    if (file.size > MAX_BACKUP_BYTES) {
      setError(t.restoreErrTooLarge);
      return;
    }

    setScanning(true);
    setScanProgress({ collectionName: 'classes', completed: 0, total: 9 });

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<BackupFilePayload> | null;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.meta ||
        parsed.meta.app !== 'fee-manager' ||
        parsed.meta.dataContract !== 1 ||
        !parsed.data ||
        typeof parsed.data !== 'object'
      ) {
        setError(t.restoreErrInvalidFile);
        return;
      }

      const result = await previewServerRestore({
        payload: parsed as BackupFilePayload,
        role,
        onProgress: (collectionName, completed, total) =>
          setScanProgress({ collectionName, completed, total }),
      });
      setFileName(file.name);
      setPreviews(result);
    } catch (err) {
      if (err instanceof SyntaxError) {
        setError(t.restoreErrInvalidFile);
      } else {
        setError(getFriendlyErrorMessage(err, lang));
      }
    } finally {
      setScanning(false);
      setScanProgress(null);
    }
  };

  const handleStartRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !previews ||
      totalToCreate === 0 ||
      restoring ||
      !isOnline ||
      versionBlocked ||
      confirmText.trim().toUpperCase() !== 'RESTORE'
    ) {
      return;
    }

    setRestoring(true);
    setError(null);
    setRestoreResult(null);
    setRecalcPreview(null);
    setRecalcSuccess(false);

    try {
      const res = await executeServerRestore({
        previews,
        byUid: uid,
        role,
        onProgress: (collectionName, chunkIndex, totalChunks) =>
          setRestoreProgress({ collectionName, chunkIndex, totalChunks }),
      });
      setRestoreResult(res);
      setPreviews(null);
      setConfirmText('');

      // Automatically run Recalculate balances check
      setRecalcLoading(true);
      try {
        const recalc = await previewBalanceRecalculation();
        setRecalcPreview(recalc);
      } catch (recalcErr) {
        setError(getFriendlyErrorMessage(recalcErr, lang));
      } finally {
        setRecalcLoading(false);
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setRestoring(false);
      setRestoreProgress(null);
    }
  };

  const handleApplyRecalc = async () => {
    if (!recalcPreview || applyingRecalc) return;
    setApplyingRecalc(true);
    setError(null);
    try {
      await applyBalanceRecalculation({
        studentDiffs: recalcPreview.studentDiffs,
        classDiffs: recalcPreview.classDiffs,
        byUid: uid,
      });
      setRecalcConfirmOpen(false);
      setRecalcPreview(null);
      setRecalcSuccess(true);
    } catch (err) {
      setRecalcConfirmOpen(false);
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setApplyingRecalc(false);
    }
  };

  const hasRecalcDiffs =
    recalcPreview &&
    (recalcPreview.studentDiffs.length > 0 || recalcPreview.classDiffs.length > 0);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={scanning || restoring || applyingRecalc}
          className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{t.backButton}</span>
        </button>
        <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
          {t.dataToolRestoreTitle}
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

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {/* Upload & Safety Notes */}
      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[15px] md:text-sm text-slate-700">
          <p className="font-semibold text-slate-900">{t.restoreOnlyModeNote}</p>
          <p>{t.restoreSkippedCollectionsNote}</p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
        />

        <button
          type="button"
          disabled={!isOnline || scanning || restoring || versionBlocked}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] disabled:opacity-50"
        >
          <Upload className="h-5 w-5 shrink-0" />
          <span>
            {!isOnline
              ? t.needsInternetLabel
              : scanning
                ? t.loadingPreviewLabel
                : t.chooseBackupFileLabel}
          </span>
        </button>

        {scanning && scanProgress && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[15px] md:text-base font-semibold text-emerald-900 tabular-nums">
            {t.restoreScanningLabel
              .replace('{collection}', scanProgress.collectionName)
              .replace('{current}', String(scanProgress.completed))
              .replace('{total}', String(scanProgress.total))}
          </p>
        )}

        {fileName && previews && (
          <p className="text-[15px] md:text-sm text-slate-600">
            {t.importFileNameLabel}: <span className="font-bold text-slate-900">{fileName}</span>
          </p>
        )}
      </section>

      {/* Restore Progress */}
      {restoring && restoreProgress && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 md:p-5">
          <p className="text-[17px] md:text-base font-bold text-emerald-900 tabular-nums">
            {t.restoreProgressLabel
              .replace('{collection}', restoreProgress.collectionName)
              .replace('{current}', String(restoreProgress.chunkIndex))
              .replace('{total}', String(restoreProgress.totalChunks))}
          </p>
        </section>
      )}

      {/* Preview Table */}
      {previews && (
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
          <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
            {t.restorePreviewHeading}
          </h3>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-[15px] md:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="px-3 py-2.5">{t.restoreColCollection}</th>
                  <th className="px-3 py-2.5 text-right">{t.restoreColInBackup}</th>
                  <th className="px-3 py-2.5 text-right">{t.restoreColAlreadyExist}</th>
                  <th className="px-3 py-2.5 text-right">{t.restoreColWillCreate}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previews.map((row) => (
                  <tr key={row.collection}>
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                      {row.collection}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {row.inBackup}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                      {row.alreadyExist}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right tabular-nums font-bold ${
                        row.toCreate.length > 0 ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {row.toCreate.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalToCreate === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[17px] md:text-base font-medium text-slate-700">
              {t.restoreNothingToCreate}
            </p>
          ) : (
            <form onSubmit={(e) => void handleStartRestore(e)} className="space-y-4 pt-1">
              <div>
                <label
                  htmlFor="restore-confirm-input"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.restoreTypeConfirmLabel}
                </label>
                <input
                  id="restore-confirm-input"
                  type="text"
                  autoComplete="off"
                  value={confirmText}
                  disabled={restoring}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="RESTORE"
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base font-mono uppercase text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <button
                type="submit"
                disabled={
                  !isOnline ||
                  restoring ||
                  versionBlocked ||
                  confirmText.trim().toUpperCase() !== 'RESTORE'
                }
                className="inline-flex w-full min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] disabled:opacity-50"
              >
                <RotateCcw className="h-5 w-5 shrink-0" />
                <span>
                  {!isOnline
                    ? t.needsInternetLabel
                    : t.restoreStartButton.replace('{count}', String(totalToCreate))}
                </span>
              </button>
            </form>
          )}
        </section>
      )}

      {/* Restore Summary + Per-Chunk Logs */}
      {restoreResult && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            <div>
              <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
                {t.restoreSummaryHeading}
              </h3>
              <p className="mt-1 text-[17px] md:text-base text-slate-700">
                {t.restoreSummaryCreated
                  .replace('{count}', String(restoreResult.totalCreated))
                  .replace('{failed}', String(restoreResult.failedChunks))}
              </p>
            </div>
          </div>

          {restoreResult.chunkLogs.length > 0 && (
            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 text-sm">
              {restoreResult.chunkLogs.map((log, idx) => (
                <div
                  key={`${log.collection}-${log.chunkIndex}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="font-mono text-slate-800">
                    {log.collection} ({log.chunkIndex}/{log.totalChunks}) · {log.count}
                  </span>
                  <span
                    className={
                      log.status === 'ok'
                        ? 'font-bold text-emerald-700'
                        : 'font-bold text-red-700'
                    }
                  >
                    {log.status === 'ok' ? 'OK' : log.errorMessage || 'Failed'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {recalcLoading && (
            <p className="text-[15px] md:text-sm font-semibold text-slate-600">
              {t.restoreRecalcRunningNote}
            </p>
          )}

          {recalcSuccess && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-semibold text-emerald-800">
              {t.recalculateSuccess}
            </div>
          )}

          {recalcPreview && !hasRecalcDiffs && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-medium text-emerald-800">
              {t.noDifferencesFound}
            </div>
          )}

          {recalcPreview && hasRecalcDiffs && (
            <div className="space-y-4 border-t border-slate-100 pt-4">
              <p className="text-[15px] md:text-sm font-medium text-amber-900">
                {t.restoreRecalcDoneNote}
              </p>

              {recalcPreview.studentDiffs.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full border-collapse text-left text-[15px] md:text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">{t.rollLabel}</th>
                        <th className="px-3 py-2">{t.studentNameLabel}</th>
                        <th className="px-3 py-2">{t.classLabel}</th>
                        <th className="px-3 py-2 text-right">{t.oldLabel}</th>
                        <th className="px-3 py-2 text-right">{t.newLabel}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recalcPreview.studentDiffs.map((d) => (
                        <tr key={d.studentId}>
                          <td className="px-3 py-2 tabular-nums">{d.roll}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{d.name}</td>
                          <td className="px-3 py-2 text-slate-600">{d.className}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {formatBalanceText(d.oldBalance)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-bold text-slate-900">
                            {formatBalanceText(d.newBalance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {recalcPreview.classDiffs.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full border-collapse text-left text-[15px] md:text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">{t.classLabel}</th>
                        <th className="px-3 py-2 text-right">{t.oldLabel}</th>
                        <th className="px-3 py-2 text-right">{t.newLabel}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recalcPreview.classDiffs.map((d) => (
                        <tr key={d.classId}>
                          <td className="px-3 py-2 font-semibold text-slate-900">{d.name}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {formatBalanceText(d.oldTotalDues)} ({d.oldStudentCount})
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-bold text-slate-900">
                            {formatBalanceText(d.newTotalDues)} ({d.newStudentCount})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <button
                type="button"
                disabled={!isOnline || applyingRecalc}
                onClick={() => setRecalcConfirmOpen(true)}
                className="w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-red-600 px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {applyingRecalc ? t.fixingLabel : t.applyFixButton}
              </button>
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={recalcConfirmOpen}
        title={t.recalculateConfirmTitle}
        description={t.recalculateConfirmDesc
          .replace('{students}', String(recalcPreview?.studentDiffs.length ?? 0))
          .replace('{classes}', String(recalcPreview?.classDiffs.length ?? 0))}
        confirmLabel={t.applyFixButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={applyingRecalc}
        onConfirm={() => void handleApplyRecalc()}
        onCancel={() => setRecalcConfirmOpen(false)}
      />
    </div>
  );
};
