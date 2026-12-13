import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface Props {
  lang: Language;
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<Props> = ({ lang, variant = 'card' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = translations[lang];

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'header'
            ? 'inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl bg-white/20 px-3.5 py-2 text-[17px] md:text-base font-semibold text-white hover:bg-white/30 active:scale-[0.98] transition whitespace-nowrap shrink-0'
            : 'flex w-full min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-semibold text-white hover:bg-[#00b386] active:scale-[0.98] transition'
        }
      >
        <Download className="h-5 w-5 shrink-0" />
        <span>{t.installAppButton}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'header'
              ? 'inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl bg-white/20 px-3.5 py-2 text-[17px] md:text-base font-semibold text-white hover:bg-white/30 active:scale-[0.98] transition whitespace-nowrap shrink-0'
              : 'flex w-full min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#00C896] bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-semibold text-[#008c69] hover:bg-emerald-100 active:scale-[0.98] transition'
          }
        >
          <Download className="h-5 w-5 shrink-0" />
          <span>{t.installIOSButton}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex flex-col justify-center overflow-y-auto bg-white px-4 py-6 md:items-center md:bg-slate-900/50 md:p-4">
            <div className="w-full md:max-w-sm md:rounded-2xl md:bg-white md:p-6 md:shadow-xl">
              <h3 className="text-[22px] md:text-lg font-bold text-slate-900">
                {t.installIOSTitle}
              </h3>
              <p className="mt-3 whitespace-pre-line text-[17px] md:text-base leading-relaxed text-slate-600">
                {t.installIOSSteps}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-slate-100 px-4 py-3 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-200"
              >
                {t.closeButton}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
