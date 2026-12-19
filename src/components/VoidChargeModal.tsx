import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { voidCharge } from '../data/ops';
import { formatRupees, getFriendlyErrorMessage, todayISO, translations } from '../i18n/translations';
import { AppConfigDoc, ChargeDoc, Language, UserRole } from '../types';
import { isMonthLocked, toISODateFromTimestamp } from '../utils/reportCalculations';
import { ConfirmDialog } from './ConfirmDialog';
import { LockedMonthOverrideDialog } from './LockedMonthOverrideDialog';

interface VoidChargeModalProps {
  open: boolean;
  lang: Language;
  role: UserRole;
  uid: string;
  charge: ChargeDoc | null;
  studentName?: string;
  appConfig?: AppConfigDoc | null;
  onClose: () => void;
  onVoided?: () => void;
}

export const VoidChargeModal: React.FC<VoidChargeModalProps> = ({
  open,
  lang,
  role,
  uid,
  charge,
  studentName,
  appConfig,
  onClose,
  onVoided,
}) => {
  const t = translations[lang];
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lockOverrideOpen, setLockOverrideOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
      setConfirmOpen(false);
      setLockOverrideOpen(false);
      setSaving(false);
    }
  }, [open, charge?.id]);

  useEffect(() => {
    if (!open || confirmOpen || lockOverrideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmOpen, lockOverrideOpen, onClose]);

  if (!open || !charge || role !== 'admin') return null;

  const lockedUntilMonth = appConfig?.lockedUntilMonth?.trim() || '';
  const chargeDate = charge.month
    ? `${charge.month}-01`
    : toISODateFromTimestamp(charge.createdAt, todayISO());
  const isLocked = isMonthLocked(chargeDate, lockedUntilMonth);

  const chargeTypeText =
    charge.type === 'opening'
      ? t.chargeOpening
      : charge.type === 'monthly'
        ? t.chargeMonthly
        : charge.type === 'discount'
          ? t.chargeDiscount
          : t.chargeAdjustment;
  const chargeLabel = `${chargeTypeText}${charge.month ? ` (${charge.month})` : ''}`;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError(t.errVoidReasonChargeRequired);
      return;
    }
    setError(null);
    setConfirmOpen(true);
  };

  const executeVoid = async (overrideReason?: string) => {
    setSaving(true);
    setError(null);
    try {
      await voidCharge({
        charge,
        reason,
        studentName,
        byUid: uid,
        role,
        lockedUntilMonth,
        allowLockedMonthOverride: Boolean(overrideReason),
        lockedMonthOverrideReason: overrideReason,
      });
      setConfirmOpen(false);
      setLockOverrideOpen(false);
      onVoided?.();
      onClose();
    } catch (err) {
      setConfirmOpen(false);
      setLockOverrideOpen(false);
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmVoid = () => {
    if (isLocked) {
      setConfirmOpen(false);
      setLockOverrideOpen(true);
      return;
    }
    void executeVoid();
  };

  const confirmDesc = t.voidChargeConfirmDesc
    .replace('{label}', chargeLabel)
    .replace('{amount}', formatRupees(Math.abs(charge.amount)));

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white px-4 py-4 md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={t.voidChargeTitle}
      >
        <div className="w-full md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-xl">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
              {t.voidChargeTitle}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeButton}
              className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              <X className="h-6 w-6 md:h-5 md:w-5" />
            </button>
          </div>

          <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-[17px] md:text-base">
            <p className="font-bold text-slate-900 tabular-nums">
              {chargeLabel} · {formatRupees(Math.abs(charge.amount))}
            </p>
            {studentName && <p className="text-slate-600">{studentName}</p>}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="void-charge-reason"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.voidReasonInputLabel} *
              </label>
              <textarea
                id="void-charge-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t.voidReasonPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base text-slate-900 placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
              />
            </div>

            <div className="flex flex-col-reverse gap-2.5 md:flex-row md:gap-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                {t.cancelButton}
              </button>
              <button
                type="submit"
                className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-red-600 px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
              >
                {t.continueToConfirmButton}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={t.voidChargeTitle}
        description={confirmDesc}
        confirmLabel={t.voidButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={saving}
        onConfirm={handleConfirmVoid}
        onCancel={() => setConfirmOpen(false)}
      />

      <LockedMonthOverrideDialog
        open={lockOverrideOpen}
        lang={lang}
        lockedUntilMonth={lockedUntilMonth}
        description={confirmDesc}
        loading={saving}
        onConfirm={(overrideReason) => void executeVoid(overrideReason)}
        onCancel={() => setLockOverrideOpen(false)}
      />
    </>
  );
};
