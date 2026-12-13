import React, { useEffect, useState } from 'react';
import { ArrowLeft, RotateCcw, WifiOff, X } from 'lucide-react';
import {
  UndoImportResult,
  getCreatedAtMillis,
  subscribeImportBatches,
  undoImportBatch,
} from '../../data/ops';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { getFriendlyErrorMessage, translations } from '../../i18n/translations';
import { ClassDoc, ImportBatchDoc, Language, UserRole } from '../../types';

interface ImportHistoryViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  classes: ClassDoc[];
  onBack: () => void;
}

export const ImportHistoryView: React.FC<ImportHistoryViewProps> = ({
  lang,
  role,
  uid,
  classes,
  onBack,
}) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();

  const [batches, setBatches] = useState<ImportBatchDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [undoTarget, setUndoTarget] = useState<ImportBatchDoc | null>(null);
  const [undoConfirmText, setUndoConfirmText] = useState('');
  const [undoing, setUndoing] = useState(false);
  const [undoProgress, setUndoProgress] = useState<{ current: number; total: number } | null>(null);
  const [undoResult, setUndoResult] = useState<UndoImportResult | null>(null);

  useEffect(() => {
    if (role !== 'admin') {
      setLoading(false);
      return;
    }
    const unsub = subscribeImportBatches(
      role,
      (list) => {
        setBatches(list);
        setLoading(false);
      },
      (err) => {
        setError(getFriendlyErrorMessage(err, lang));
        setLoading(false);
      }
    );
    return unsub;
  }, [role, lang]);

  if (role !== 'admin') return null;

  const statusLabel = (s: ImportBatchDoc['status']): string => {
    switch (s) {
      case 'running':
        return t.importStatusRunning;
      case 'partial':
        return t.importStatusPartial;
      case 'done':
        return t.importStatusDone;
      case 'undone':
        return t.importStatusUndone;
    }
  };

  const statusClass = (s: ImportBatchDoc['status']): string => {
    switch (s) {
      case 'done':
        return 'text-emerald-700 font-bold';
      case 'undone':
        return 'text-slate-500 font-semibold';
      case 'partial':
        return 'text-amber-800 font-bold';
      default:
        return 'text-slate-700 font-semibold';
    }
  };

  const formatDate = (createdAt: unknown): string => {
    if (!createdAt) return '-';
    const ms = getCreatedAtMillis(createdAt, 0);
    if (!ms) return '-';
    return new Date(ms).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const handleConfirmUndo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!undoTarget || undoing || !isOnline) return;
    if (undoConfirmText.trim().toUpperCase() !== 'UNDO') return;

    setUndoing(true);
    setError(null);
    setUndoResult(null);
    setUndoProgress({ current: 1, total: 1 });

    try {
      const res = await undoImportBatch({
        batchDoc: undoTarget,
        byUid: uid,
        role,
        onProgress: (current, total) => setUndoProgress({ current, total }),
      });
      setUndoResult(res);
      setUndoTarget(null);
      setUndoConfirmText('');
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setUndoing(false);
      setUndoProgress(null);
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
          {t.dataToolImportHistoryTitle}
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

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {undoResult && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm space-y-3">
          <p className="text-[17px] md:text-base font-bold text-slate-900">
            {undoResult.undoneCount > 0
              ? t.undoImportDoneMsg.replace('{count}', String(undoResult.undoneCount))
              : t.undoImportBlockedAllMsg}
          </p>

          {undoResult.skippedWithPayments.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
              <p className="text-[15px] md:text-sm font-bold text-amber-950">
                {t.undoSkippedPaymentsHeading}
              </p>
              <ul className="divide-y divide-amber-200/70 text-[15px] md:text-sm text-amber-900">
                {undoResult.skippedWithPayments.map((sk) => {
                  const clsName = classes.find((c) => c.id === sk.classId)?.name || '-';
                  return (
                    <li key={sk.studentId} className="py-1.5 flex items-center justify-between gap-2">
                      <span>
                        {sk.name} ({clsName} · {t.rollLabel} {sk.roll})
                      </span>
                      <span className="font-semibold">{t.undoSkippedReasonTag}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm">
        {loading ? (
          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
        ) : batches.length === 0 ? (
          <p className="py-4 text-center text-[17px] md:text-base text-slate-500">
            {t.noImportHistoryText}
          </p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 pr-3">{t.importBatchIdLabel}</th>
                    <th className="py-2.5 pr-3">{t.receiptDateLabel}</th>
                    <th className="py-2.5 pr-3">{t.importFileNameLabel}</th>
                    <th className="py-2.5 pr-3 text-right">{t.importCountLabel}</th>
                    <th className="py-2.5 pr-3">{t.statusColumn}</th>
                    <th className="py-2.5 text-right">{t.actionsColumn}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 pr-3 font-mono text-sm font-bold text-slate-900">
                        {b.id}
                      </td>
                      <td className="py-3 pr-3 tabular-nums text-slate-600">
                        {formatDate(b.createdAt)}
                      </td>
                      <td className="py-3 pr-3 max-w-[220px] truncate text-slate-800">
                        {b.fileName}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums font-semibold">
                        {b.importedCount}
                      </td>
                      <td className={`py-3 pr-3 ${statusClass(b.status)}`}>
                        {statusLabel(b.status)}
                      </td>
                      <td className="py-3 text-right">
                        {b.status === 'done' && (
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => {
                              setUndoTarget(b);
                              setUndoConfirmText('');
                              setError(null);
                            }}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                          >
                            <RotateCcw className="h-4 w-4" />
                            <span>{!isOnline ? t.needsInternetLabel : t.undoImportButton}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {batches.map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[16px] font-bold text-slate-900">{b.id}</p>
                      <p className="truncate text-[15px] text-slate-700">{b.fileName}</p>
                    </div>
                    <span className={`shrink-0 text-[15px] ${statusClass(b.status)}`}>
                      {statusLabel(b.status)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[15px] text-slate-600 tabular-nums">
                    <span>{formatDate(b.createdAt)}</span>
                    <span>
                      {t.importCountLabel}: {b.importedCount}
                    </span>
                  </div>
                  {b.status === 'done' && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => {
                        setUndoTarget(b);
                        setUndoConfirmText('');
                        setError(null);
                      }}
                      className="flex w-full min-h-[52px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[17px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-5 w-5" />
                      <span>{!isOnline ? t.needsInternetLabel : t.undoImportButton}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Undo Confirmation Modal */}
      {undoTarget && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !undoing) setUndoTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
                {t.undoImportTitle}
              </h3>
              <button
                type="button"
                disabled={undoing}
                onClick={() => setUndoTarget(null)}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-[17px] md:text-base text-slate-600">
              {t.undoImportDesc
                .replace('{id}', undoTarget.id)
                .replace('{file}', undoTarget.fileName)}
            </p>

            {undoing && undoProgress && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[15px] font-semibold text-amber-900">
                {t.undoImportProgressLabel
                  .replace('{current}', String(undoProgress.current))
                  .replace('{total}', String(undoProgress.total))}
              </p>
            )}

            <form onSubmit={(e) => void handleConfirmUndo(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="undo-confirm-input"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.undoImportTypeConfirmLabel}
                </label>
                <input
                  id="undo-confirm-input"
                  type="text"
                  autoComplete="off"
                  value={undoConfirmText}
                  onChange={(e) => setUndoConfirmText(e.target.value)}
                  placeholder="UNDO"
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base font-mono uppercase text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 md:flex-row">
                <button
                  type="button"
                  disabled={undoing}
                  onClick={() => setUndoTarget(null)}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={
                    undoing || !isOnline || undoConfirmText.trim().toUpperCase() !== 'UNDO'
                  }
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-red-600 px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {t.undoImportButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
