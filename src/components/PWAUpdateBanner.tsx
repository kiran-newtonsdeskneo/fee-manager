import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { applyPWAUpdate, subscribePWAUpdate } from '../pwaUpdate';
import { translations } from '../i18n/translations';
import { Language } from '../types';

export const PWAUpdateBanner: React.FC<{ lang: Language }> = ({ lang }) => {
  const [updateReady, setUpdateReady] = useState(false);
  const t = translations[lang];

  useEffect(() => {
    return subscribePWAUpdate(setUpdateReady);
  }, []);

  if (!updateReady) return null;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pt-3 md:px-6 lg:px-8">
      <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 md:flex-row md:items-center md:justify-between md:gap-3 md:px-3.5 md:py-2.5 text-[17px] md:text-base text-emerald-900">
        <span className="font-medium">{t.newVersionAvailable}</span>
        <button
          type="button"
          onClick={() => void applyPWAUpdate()}
          className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#00C896] px-3 py-1.5 text-[17px] md:text-sm font-bold text-white hover:bg-[#00b386] active:scale-[0.98] transition"
        >
          <RefreshCw className="h-4 w-4" />
          <span>{t.reloadButton}</span>
        </button>
      </div>
    </div>
  );
};
