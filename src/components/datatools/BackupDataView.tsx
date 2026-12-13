import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Share2,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { createServerBackup, getCreatedAtMillis, recordBackupCompleted } from '../../data/ops';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { getFriendlyErrorMessage, translations } from '../../i18n/translations';
import { APP_VERSION, AppConfigDoc, Language, UserRole } from '../../types';
import { downloadOrShareBlob, shareBlobOnMobile } from '../../utils/fileDownload';

interface BackupDataViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  appConfig: AppConfigDoc | null;
  onBack: () => void;
}

function formatBackupFilename(now: Date): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `fee-manager-backup-${yyyy}-${mm}-${dd}-${hh}${min}.json`;
}

export const BackupDataView: React.FC<BackupDataViewProps> = ({
  lang,
  role,
  uid,
  appConfig,
  onBack,
}) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();

  const [backingUp, setBackingUp] = useState(false);
  const [progress, setProgress] = useState<{
    collectionName: string;
    completed: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [completedFile, setCompletedFile] = useState<{
    blob: Blob;
    filename: string;
    totalRecords: number;
    blocked: boolean;
  } | null>(null);

  const canShareFiles = useMemo(() => {
    try {
      return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';
    } catch {
      return false;
    }
  }, []);

  if (role !== 'admin') return null;

  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);

  const lastBackupMs = appConfig?.lastBackupAt ? getCreatedAtMillis(appConfig.lastBackupAt, 0) : 0;
  const formattedLastBackup = lastBackupMs
    ? new Date(lastBackupMs).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-IN')
    : t.neverBackedUpLabel;

  const handleCreateBackup = async () => {
    if (!isOnline || backingUp || versionBlocked) return;
    setError(null);
    setCompletedFile(null);
    setBackingUp(true);
    setProgress({ collectionName: 'classes', completed: 0, total: 12 });

    try {
      const payload = await createServerBackup({
        role,
        instituteName: appConfig?.instituteName?.trim() || t.appName,
        onProgress: (collectionName, completed, total) =>
          setProgress({ collectionName, completed, total }),
      });

      const totalRecords = Object.values(payload.meta.counts).reduce((s, n) => s + n, 0);
      const filename = formatBackupFilename(new Date());
      const jsonText = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });

      const dlRes = await downloadOrShareBlob({
        blob,
        filename,
        mimeType: 'application/json',
        shareTitle: filename,
      });

      await recordBackupCompleted({
        byUid: uid,
        role,
        totalRecords,
      });

      setCompletedFile({
        blob,
        filename,
        totalRecords,
        blocked: dlRes.method === 'blocked',
      });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setBackingUp(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={backingUp}
          className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{t.backButton}</span>
        </button>
        <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
          {t.dataToolBackupTitle}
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

      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 text-slate-800">
          <ShieldCheck className="h-5 w-5 text-[#00A87E] shrink-0" />
          <p className="text-[17px] md:text-base">
            <span className="font-semibold">{t.lastBackupLabel}:</span>{' '}
            <span className="tabular-nums text-slate-600">{formattedLastBackup}</span>
          </p>
        </div>

        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[15px] md:text-sm text-amber-950">
          {t.backupPrivacyTip}
        </p>

        {backingUp && progress && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-semibold text-emerald-900 tabular-nums">
            {t.backupProgressLabel
              .replace('{collection}', progress.collectionName)
              .replace('{current}', String(progress.completed))
              .replace('{total}', String(progress.total))}
          </div>
        )}

        <button
          type="button"
          disabled={!isOnline || backingUp || versionBlocked}
          onClick={() => void handleCreateBackup()}
          className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-6 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] disabled:opacity-50"
        >
          <Download className="h-5 w-5 shrink-0" />
          <span>{!isOnline ? t.needsInternetLabel : t.createBackupButton}</span>
        </button>
      </section>

      {completedFile && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 md:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            <p className="text-[17px] md:text-base font-semibold text-emerald-950 break-all">
              {t.backupCompletedMsg
                .replace('{file}', completedFile.filename)
                .replace('{count}', String(completedFile.totalRecords))}
            </p>
          </div>
          {completedFile.blocked && (
            <p className="text-[15px] md:text-sm text-amber-900">{t.exportMobileHintMsg}</p>
          )}
          {canShareFiles && (
            <button
              type="button"
              onClick={() =>
                void shareBlobOnMobile({
                  blob: completedFile.blob,
                  filename: completedFile.filename,
                  mimeType: 'application/json',
                  shareTitle: completedFile.filename,
                })
              }
              className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-[17px] md:text-base font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Share2 className="h-5 w-5" />
              <span>{t.exportShareFileButton}</span>
            </button>
          )}
        </section>
      )}
    </div>
  );
};
