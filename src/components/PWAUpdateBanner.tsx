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
      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-base text-emerald-900">
        <span className="font-medium">{t.newVersionAvailable}</span>
        <button
          type="button"
          onClick={() => void applyPWAUpdate()}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#00C896] px-3 py-1.5 text-sm font-bold text-white hover:bg-[#00b386] active:scale-[0.98] transition"
        >
          <RefreshCw className="h-4 w-4" />
          <span>{t.reloadButton}</span>
        </button>
      </div>
    </div>
  );
};
