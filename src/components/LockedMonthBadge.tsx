import React from 'react';
import { Lock } from 'lucide-react';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface LockedMonthBadgeProps {
  lang: Language;
  className?: string;
}

export const LockedMonthBadge: React.FC<LockedMonthBadgeProps> = ({ lang, className = '' }) => {
  const t = translations[lang];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[12px] font-semibold text-amber-800 ${className}`}
    >
      <Lock className="h-3 w-3 shrink-0" />
      <span>{t.lockedMonthBadgeLabel}</span>
    </span>
  );
};
