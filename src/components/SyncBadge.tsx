import React from 'react';
import { Check, Clock } from 'lucide-react';
import { translations } from '../i18n/translations';
import { Language } from '../types';

export const SyncBadge: React.FC<{ hasPendingWrites?: boolean; lang: Language }> = ({
  hasPendingWrites,
  lang,
}) => {
  const t = translations[lang];
  if (hasPendingWrites) {
    return (
      <span
        title={t.recordPendingTooltip}
        aria-label={t.recordPendingTooltip}
        className="inline-flex items-center text-amber-600 shrink-0"
      >
        <Clock className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span
      title={t.recordSyncedTooltip}
      aria-label={t.recordSyncedTooltip}
      className="inline-flex items-center text-emerald-600 shrink-0"
    >
      <Check className="h-4 w-4" />
    </span>
  );
};
