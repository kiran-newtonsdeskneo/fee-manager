import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { createDiscount } from '../data/ops';
import { formatRupees, getFriendlyErrorMessage, todayISO, translations } from '../i18n/translations';
import { Language, StudentDoc, UserRole } from '../types';
import { isMonthLocked } from '../utils/reportCalculations';
import { ConfirmDialog } from './ConfirmDialog';
import { LockedMonthBadge } from './LockedMonthBadge';
import { LockedMonthOverrideDialog } from './LockedMonthOverrideDialog';

interface DiscountModalProps {
  open: boolean;
  mode: 'discount' | 'waive';
  lang: Language;
  student: StudentDoc | null;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  onSaved: (message: string) => void;
  onClose: () => void;
}

export const DiscountModal: React.FC<DiscountModalProps> = ({
  open,
  mode,
  lang,
  student,
  byUid,
  role,
  lockedUntilMonth,
  onSaved,
  onClose,
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);

  const [amountStr, setAmountStr] = useState('');
  const [reason, setReason] = useState('');
  const [month, setMonth] = useState(currentMonth);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [showAdvanceConfirm, setShowAdvanceConfirm] = useState(false);
  const [showLockOverride, setShowLockOverride] = useState(false);

  useEffect(() => {
    if (open && student) {
      setAmountStr(mode === 'waive' && student.balance > 0 ? String(Math.round(student.balance)) : '');
      setReason(mode === 'waive' ? (lang === 'bn' ? 'সম্পূর্ণ বকেয়া মওকুফ' : 'Full due waived') : '');
      setMonth(todayISO().slice(0, 7));
      setError('');
      setSaving(false);
      setShowAdvanceConfirm(false);
      setShowLockOverride(false);
    }
  }, [open, mode, student, lang]);

  if (!open || !student) return null;

  const trimmedMonth = month.trim();
  const effectiveLockCheckTarget = trimmedMonth || todayISO().slice(0, 7);
  const isTargetMonthLocked = isMonthLocked(effectiveLockCheckTarget, lockedUntilMonth);

  const parsedAmount = Number(amountStr);
  const isAmountValid = Number.isInteger(parsedAmount) && parsedAmount >= 1;

  const commitDiscount = async (overrideReason?: string) => {
    if (!isAmountValid) {
      setError(t.errInvalidAmount);
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      setError(t.errDiscountReasonRequired);
      return;
    }

    setSaving(true);
    setError('');
    try {
      await createDiscount({
        student,
        amount: parsedAmount,
        reason: cleanReason,
        month: trimmedMonth || undefined,
        byUid,
        role,
        lockedUntilMonth,
        allowLockedMonthOverride: Boolean(overrideReason),
        lockedMonthOverrideReason: overrideReason,
      });
      setShowAdvanceConfirm(false);
      setShowLockOverride(false);
      onSaved(t.discountSavedToast);
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAmountValid) {
      setError(t.errInvalidAmount);
      return;
    }
    if (!reason.trim()) {
      setError(t.errDiscountReasonRequired);
      return;
    }
    setError('');

    const currentDue = Math.max(0, student.balance);
    if (parsedAmount > currentDue) {
      setShowAdvanceConfirm(true);
      return;
    }

    if (isTargetMonthLocked) {
      setShowLockOverride(true);
      return;
    }

    void commitDiscount();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white px-4 py-6 md:items-center md:justify-center md:bg-slate-900/50 md:p-4">
        <div
          role="dialog"
          aria-modal="true"
          className="w-full md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[22px] md:text-lg font-bold text-slate-900">
                {mode === 'waive' ? t.waiveModalTitle : t.discountModalTitle}
              </h3>
              <p className="mt-1 text-[15px] md:text-sm text-slate-600">
                {student.name} • {t.rollLabel} {student.roll}
              </p>
              <p className="mt-0.5 text-[15px] md:text-xs font-semibold text-slate-700">
                {student.balance > 0
                  ? `${t.statusDue}: ${formatRupees(student.balance)}`
                  : student.balance < 0
                    ? `${t.statusAdvance}: ${formatRupees(Math.abs(student.balance))}`
                    : `${t.statusPaid} (${formatRupees(0)})`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeButton}
              className="flex h-12 w-12 md:h-9 md:w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="discount-amount"
                className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
              >
                {t.discountAmountLabel}
              </label>
              <input
                id="discount-amount"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="e.g. 200"
                className="h-[52px] md:h-11 w-full rounded-xl border border-slate-200 px-3.5 text-[17px] md:text-sm font-semibold text-slate-900 outline-none focus:border-[#00C896]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="discount-month"
                  className="block text-[15px] md:text-xs font-semibold text-slate-700"
                >
                  {t.discountMonthLabel}
                </label>
                {isTargetMonthLocked && <LockedMonthBadge lang={lang} />}
              </div>
              <input
                id="discount-month"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="h-[52px] md:h-11 w-full rounded-xl border border-slate-200 px-3.5 text-[17px] md:text-sm text-slate-900 outline-none focus:border-[#00C896]"
              />
            </div>

            <div>
              <label
                htmlFor="discount-reason"
                className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
              >
                {t.discountReasonLabel}
              </label>
              <textarea
                id="discount-reason"
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t.discountReasonPlaceholder}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-sm text-slate-900 outline-none focus:border-[#00C896]"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[15px] md:text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2.5 pt-2 md:flex-row md:gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t.cancelButton}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] rounded-xl bg-[#00C896] px-4 py-2.5 text-[17px] md:text-sm font-semibold text-white hover:bg-[#00b386] disabled:opacity-60"
              >
                {saving ? t.savingButton : t.saveButton}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={showAdvanceConfirm}
        title={t.discountOverDueTitle}
        description={t.discountOverDueDesc}
        confirmLabel={t.discountOverDueConfirm}
        cancelLabel={t.cancelButton}
        loading={saving}
        onConfirm={() => {
          setShowAdvanceConfirm(false);
          if (isTargetMonthLocked) {
            setShowLockOverride(true);
          } else {
            void commitDiscount();
          }
        }}
        onCancel={() => setShowAdvanceConfirm(false)}
      />

      <LockedMonthOverrideDialog
        open={showLockOverride}
        lang={lang}
        lockedUntilMonth={lockedUntilMonth || ''}
        loading={saving}
        onConfirm={(overrideReason) => void commitDiscount(overrideReason)}
        onCancel={() => setShowLockOverride(false)}
      />
    </>
  );
};
