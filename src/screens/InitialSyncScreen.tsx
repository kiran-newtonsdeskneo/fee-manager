import React from 'react';
import { CheckCircle2, CloudDownload, LogOut, RefreshCw, WifiOff } from 'lucide-react';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface InitialSyncScreenProps {
  lang: Language;
  status: 'syncing' | 'ready' | 'needs_internet' | 'error';
  completed: number;
  total: number;
  errorMessage?: string | null;
  onRetry: () => void;
  onContinue: () => void;
  onLogout: () => void;
}

export const InitialSyncScreen: React.FC<InitialSyncScreenProps> = ({
  lang,
  status,
  completed,
  total,
  errorMessage,
  onRetry,
  onContinue,
  onLogout,
}) => {
  const t = translations[lang];
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-4 md:p-6 shadow-sm border border-slate-100 text-center">
        {status === 'syncing' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00A87E]">
              <CloudDownload className="h-7 w-7 animate-bounce" />
            </div>
            <h1 className="mt-4 text-[22px] md:text-xl font-bold text-slate-900">
              {t.downloadingDataTitle}
            </h1>
            <p className="mt-2 text-[17px] md:text-base text-slate-600">{t.downloadingDataDesc}</p>

            <div className="mt-5">
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#00C896] transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="mt-2 text-[15px] md:text-sm font-semibold text-slate-600 tabular-nums">
                {completed} / {total || 1} ({pct}%)
              </p>
            </div>
          </>
        )}

        {status === 'ready' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-[22px] md:text-xl font-bold text-slate-900">
              {t.readyForOfflineTitle}
            </h1>
            <button
              type="button"
              onClick={onContinue}
              className="mt-5 w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] active:scale-[0.99] transition"
            >
              {t.continueButton}
            </button>
          </>
        )}

        {(status === 'needs_internet' || status === 'error') && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <WifiOff className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-[22px] md:text-xl font-bold text-slate-900">
              {t.internetNeededOnceTitle}
            </h1>
            <p className="mt-2 text-[17px] md:text-base leading-relaxed text-slate-600">
              {errorMessage || t.internetNeededOnceDesc}
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onRetry}
                className="flex w-full min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386]"
              >
                <RefreshCw className="h-5 w-5" />
                <span>{t.retryButton}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-5 w-5" />
                <span>{t.logout}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
