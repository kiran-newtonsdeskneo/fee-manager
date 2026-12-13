import React from 'react';
import { CheckCircle2, Clock, Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface SyncStatusBarProps {
  lang: Language;
  pendingCount: number;
}

export const SyncStatusBar: React.FC<SyncStatusBarProps> = ({ lang, pendingCount }) => {
  const isOnline = useOnlineStatus();
  const t = translations[lang];

  const pendingText =
    pendingCount === 0
      ? t.allSyncedLabel
      : pendingCount === 1
      ? t.pendingChangesSingular
      : t.pendingChangesPlural.replace('{count}', String(pendingCount));

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-[15px] md:text-sm md:px-6 lg:px-8">
        <div
          className={`inline-flex items-center gap-1.5 font-semibold ${
            isOnline ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {isOnline ? (
            <Wifi className="h-4 w-4 shrink-0" />
          ) : (
            <WifiOff className="h-4 w-4 shrink-0" />
          )}
          <span>{isOnline ? t.statusOnline : t.statusOffline}</span>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 font-medium tabular-nums ${
            pendingCount > 0 ? 'text-amber-700' : 'text-slate-600'
          }`}
        >
          {pendingCount > 0 ? (
            <Clock className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          )}
          <span>{pendingText}</span>
        </div>
      </div>
    </div>
  );
};
