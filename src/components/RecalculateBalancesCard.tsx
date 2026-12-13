import React, { useState } from 'react';
import { Calculator } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { applyBalanceRecalculation, previewBalanceRecalculation } from '../data/ops';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatRupees, getFriendlyErrorMessage, translations } from '../i18n/translations';
import { Language, RecalculatePreviewResult } from '../types';

interface RecalculateBalancesCardProps {
  lang: Language;
  uid: string;
}

export const RecalculateBalancesCard: React.FC<RecalculateBalancesCardProps> = ({ lang, uid }) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();

  const [scanning, setScanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState<RecalculatePreviewResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleScan = async () => {
    setError(null);
    setSuccessMsg(null);
    setScanning(true);
    try {
      const result = await previewBalanceRecalculation();
      setPreview(result);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setScanning(false);
    }
  };

  const handleApply = async () => {
    if (!preview) return;
    setApplying(true);
    setError(null);
    try {
      await applyBalanceRecalculation({
        studentDiffs: preview.studentDiffs,
        classDiffs: preview.classDiffs,
        byUid: uid,
      });
      setConfirmOpen(false);
      setPreview(null);
      setSuccessMsg(t.recalculateSuccess);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
      setConfirmOpen(false);
    } finally {
      setApplying(false);
    }
  };

  const hasDiffs =
    preview && (preview.studentDiffs.length > 0 || preview.classDiffs.length > 0);

  return (
    <div className="rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100 space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-start md:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-[#00A87E] shrink-0" />
            <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
              {t.recalculateTitle}
            </h2>
          </div>
          <p className="mt-1 text-[17px] md:text-base text-slate-600">{t.recalculateDesc}</p>
        </div>

        <button
          type="button"
          disabled={!isOnline || scanning || applying}
          onClick={() => void handleScan()}
          className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2 text-[17px] md:text-base font-semibold text-white hover:bg-[#00b386] disabled:opacity-50"
        >
          <span>
            {!isOnline
              ? t.needsInternetLabel
              : scanning
              ? t.scanningLabel
              : t.scanDifferencesButton}
          </span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-semibold text-emerald-800">
          {successMsg}
        </div>
      )}

      {preview && !hasDiffs && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-medium text-emerald-800">
          {t.noDifferencesFound}
        </div>
      )}

      {preview && hasDiffs && (
        <div className="space-y-4">
          {preview.studentDiffs.length > 0 && (
            <div>
              <h3 className="mb-2 text-[18px] md:text-base font-bold text-slate-800">
                {t.studentDifferencesHeading} ({preview.studentDiffs.length})
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-[15px] md:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">{t.rollLabel}</th>
                      <th className="px-3 py-2.5">{t.studentNameLabel}</th>
                      <th className="px-3 py-2.5">{t.classLabel}</th>
                      <th className="px-3 py-2.5 text-right">{t.oldLabel}</th>
                      <th className="px-3 py-2.5 text-right">{t.newLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.studentDiffs.map((d) => (
                      <tr key={d.studentId}>
                        <td className="px-3 py-2.5 tabular-nums">{d.roll}</td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{d.name}</td>
                        <td className="px-3 py-2.5 text-slate-600">{d.className}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                          {formatRupees(d.oldBalance)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-red-600">
                          {formatRupees(d.newBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {preview.classDiffs.length > 0 && (
            <div>
              <h3 className="mb-2 text-[18px] md:text-base font-bold text-slate-800">
                {t.classDifferencesHeading} ({preview.classDiffs.length})
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-[15px] md:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">{t.classLabel}</th>
                      <th className="px-3 py-2.5 text-right">{t.oldLabel}</th>
                      <th className="px-3 py-2.5 text-right">{t.newLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.classDiffs.map((d) => (
                      <tr key={d.classId}>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{d.name}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                          {formatRupees(d.oldTotalDues)} ({d.oldStudentCount})
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-red-600">
                          {formatRupees(d.newTotalDues)} ({d.newStudentCount})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={!isOnline || applying}
            onClick={() => setConfirmOpen(true)}
            className="w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-red-600 px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {applying ? t.fixingLabel : t.applyFixButton}
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={t.recalculateConfirmTitle}
        description={t.recalculateConfirmDesc
          .replace('{students}', String(preview?.studentDiffs.length ?? 0))
          .replace('{classes}', String(preview?.classDiffs.length ?? 0))}
        confirmLabel={t.applyFixButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={applying}
        onConfirm={() => void handleApply()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
