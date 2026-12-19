import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface LockedMonthOverrideDialogProps {
  open: boolean;
  lang: Language;
  lockedUntilMonth: string;
  description?: string;
  loading?: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export const LockedMonthOverrideDialog: React.FC<LockedMonthOverrideDialogProps> = ({
  open,
  lang,
  lockedUntilMonth,
  description,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const t = translations[lang];
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError(t.errMonthLockReasonRequired);
      return;
    }
    setError('');
    onConfirm(trimmed);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-center overflow-y-auto bg-white px-4 py-6 md:items-center md:bg-slate-900/50 md:p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        className="w-full md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <Lock className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
              {t.lockedMonthOverrideTitle}
            </h3>
            {lockedUntilMonth && (
              <p className="text-[14px] md:text-xs font-medium text-amber-700">
                {t.monthLockCurrentLabel}: {lockedUntilMonth}
              </p>
            )}
          </div>
        </div>

        <p className="mt-3 text-[17px] md:text-sm font-semibold text-slate-800">
          {t.lockedMonthConfirmQuestion}
        </p>
        {description && (
          <p className="mt-1 text-[15px] md:text-xs leading-relaxed text-slate-600">{description}</p>
        )}

        <div className="mt-4">
          <label
            htmlFor="locked-month-override-reason"
            className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
          >
            {t.lockedMonthOverrideReasonLabel}
          </label>
          <textarea
            id="locked-month-override-reason"
            rows={2}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError('');
            }}
            placeholder={t.lockedMonthOverrideReasonPlaceholder}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-sm text-slate-900 outline-none focus:border-amber-500"
          />
          {error && <p className="mt-1.5 text-[15px] md:text-xs font-medium text-red-600">{error}</p>}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 md:flex-row md:gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {t.cancelButton}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] rounded-xl bg-amber-600 px-4 py-2.5 text-[17px] md:text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {loading ? t.savingButton : t.continueButton}
          </button>
        </div>
      </form>
    </div>
  );
};
