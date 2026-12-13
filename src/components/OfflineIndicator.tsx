import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { translations } from '../i18n/translations';
import { Language } from '../types';

export const OfflineIndicator: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pt-3 md:px-6 lg:px-8">
      <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-base font-medium text-amber-900">
        <WifiOff className="h-5 w-5 shrink-0 text-amber-700" />
        <span>{translations[lang].offlineBanner}</span>
      </div>
    </div>
  );
};
