import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, Unlock } from 'lucide-react';
import { updateMonthLock } from '../data/ops';
import { getFriendlyErrorMessage, todayISO, translations } from '../i18n/translations';
import { AppConfigDoc, Language, UserRole } from '../types';
import { shiftMonthISO } from '../utils/reportCalculations';

interface MonthLockCardProps {
  lang: Language;
  role: UserRole;
  byUid: string;
  isOnline: boolean;
  appConfig: AppConfigDoc | null;
  showBackButton?: boolean;
  onBack?: () => void;
  onSavedToast: (msg: string) => void;
  visibilityClassName?: string;
}

function formatMonthYear(yyyyMm: string, lang: Language): string {
  if (!yyyyMm || !/^\d{4}-\d{2}$/.test(yyyyMm)) return '';
  const [yStr, mStr] = yyyyMm.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-IN' : 'en-IN', {
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return yyyyMm;
  }
}

export const MonthLockCard: React.FC<MonthLockCardProps> = ({
  lang,
  role,
  byUid,
  isOnline,
  appConfig,
  showBackButton = false,
  onBack,
  onSavedToast,
  visibilityClassName = '',
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);
  const maxAllowedMonth = shiftMonthISO(currentMonth, -1);
  const currentLocked = (appConfig?.lockedUntilMonth || '').trim();

  const [pickedMonth, setPickedMonth] = useState(
    currentLocked && currentLocked <= maxAllowedMonth ? currentLocked : maxAllowedMonth
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Unlock / lower confirmation modal state
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockTargetMonth, setUnlockTargetMonth] = useState('');
  const [unlockConfirmText, setUnlockConfirmText] = useState('');
  const [unlockReason, setUnlockReason] = useState('');
  const [unlockError, setUnlockError] = useState('');

  useEffect(() => {
    setPickedMonth(
      currentLocked && currentLocked <= maxAllowedMonth ? currentLocked : maxAllowedMonth
    );
  }, [currentLocked, maxAllowedMonth]);

  if (role !== 'admin') return null;

  const isSelectedFutureOrCurrent = Boolean(pickedMonth && pickedMonth >= currentMonth);
  const isLoweringSelection = Boolean(currentLocked && pickedMonth && pickedMonth < currentLocked);

  const handleLockClick = async () => {
    setError('');
    if (!isOnline) {
      setError(t.errNeedsInternet);
      return;
    }
    if (!pickedMonth || pickedMonth >= currentMonth) {
      setError(t.errLockFutureMonth);
      return;
    }

    if (currentLocked && pickedMonth < currentLocked) {
      setUnlockTargetMonth(pickedMonth);
      setUnlockConfirmText('');
      setUnlockReason('');
      setUnlockError('');
      setUnlockModalOpen(true);
      return;
    }

    setSaving(true);
    try {
      await updateMonthLock({
        newLockedUntilMonth: pickedMonth,
        currentConfig: appConfig,
        byUid,
        role,
      });
      onSavedToast(t.monthLockSavedToast);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenClearUnlockModal = () => {
    setError('');
    if (!isOnline) {
      setError(t.errNeedsInternet);
      return;
    }
    setUnlockTargetMonth('');
    setUnlockConfirmText('');
    setUnlockReason('');
    setUnlockError('');
    setUnlockModalOpen(true);
  };

  const handleConfirmUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setUnlockError(t.errNeedsInternet);
      return;
    }
    if (unlockConfirmText.trim() !== 'UNLOCK') {
      setUnlockError(t.errUnlockConfirmRequired);
      return;
    }
    if (!unlockReason.trim()) {
      setUnlockError(t.errUnlockReasonRequired);
      return;
    }

    setSaving(true);
    setUnlockError('');
    try {
      await updateMonthLock({
        newLockedUntilMonth: unlockTargetMonth,
        currentConfig: appConfig,
        unlockConfirmText: unlockConfirmText.trim(),
        unlockReason: unlockReason.trim(),
        byUid,
        role,
      });
      setUnlockModalOpen(false);
      onSavedToast(t.monthLockSavedToast);
    } catch (err) {
      setUnlockError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`space-y-4 ${visibilityClassName}`}>
      {showBackButton && onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] md:min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[16px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backButton}</span>
        </button>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Lock className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-[18px] md:text-lg font-bold text-slate-900">{t.monthLockTitle}</h2>
            <p className="mt-1 text-[15px] md:text-sm text-slate-500">{t.monthLockDesc}</p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <p className="text-[14px] md:text-xs font-semibold uppercase tracking-wide text-slate-500">
            {t.monthLockCurrentLabel}
          </p>
          <p className="mt-1 text-[18px] md:text-base font-bold text-slate-900">
            {currentLocked ? `${formatMonthYear(currentLocked, lang)} (${currentLocked})` : t.monthLockNone}
          </p>
        </div>

        {!isOnline && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[15px] md:text-xs font-semibold text-amber-800">
            {t.needsInternetLabel}
          </div>
        )}

        <div className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="month-lock-picker"
              className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
            >
              {t.monthLockPickLabel}
            </label>
            <input
              id="month-lock-picker"
              type="month"
              max={maxAllowedMonth}
              disabled={!isOnline || saving}
              value={pickedMonth}
              onChange={(e) => setPickedMonth(e.target.value)}
              className="h-[52px] md:h-11 w-full md:max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 text-[17px] md:text-sm text-slate-900 outline-none focus:border-[#00C896] disabled:bg-slate-50"
            />
            <p className="mt-1 text-[14px] md:text-xs text-slate-500">{t.monthLockMaxHelper}</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[15px] md:text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1 md:flex-row md:items-center">
            <button
              type="button"
              disabled={!isOnline || saving || !pickedMonth || isSelectedFutureOrCurrent}
              onClick={() => void handleLockClick()}
              className="w-full md:w-auto min-h-[52px] md:min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-2.5 text-[17px] md:text-sm font-semibold text-white hover:bg-[#00b386] disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              <span>
                {saving
                  ? t.savingButton
                  : isLoweringSelection
                    ? t.monthLockUnlockBtn
                    : t.monthLockSaveBtn}
              </span>
            </button>

            {currentLocked && (
              <button
                type="button"
                disabled={!isOnline || saving}
                onClick={handleOpenClearUnlockModal}
                className="w-full md:w-auto min-h-[52px] md:min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-[17px] md:text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                <Unlock className="h-4 w-4" />
                <span>{t.monthLockUnlockBtn}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {unlockModalOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-center overflow-y-auto bg-white px-4 py-6 md:items-center md:bg-slate-900/50 md:p-4">
          <form
            onSubmit={handleConfirmUnlock}
            role="dialog"
            aria-modal="true"
            className="w-full md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
          >
            <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
              {t.monthLockUnlockDialogTitle}
            </h3>
            <p className="mt-2 text-[15px] md:text-sm leading-relaxed text-slate-600">
              {t.monthLockUnlockDialogDesc}
            </p>
            <p className="mt-1 text-[14px] md:text-xs font-semibold text-slate-700">
              {currentLocked} → {unlockTargetMonth || t.monthLockNone}
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="unlock-confirm-text"
                  className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
                >
                  {t.monthLockUnlockTypePrompt}
                </label>
                <input
                  id="unlock-confirm-text"
                  type="text"
                  value={unlockConfirmText}
                  onChange={(e) => setUnlockConfirmText(e.target.value)}
                  placeholder="UNLOCK"
                  className="h-[52px] md:h-11 w-full rounded-xl border border-slate-200 px-3.5 text-[17px] md:text-sm font-semibold text-slate-900 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label
                  htmlFor="unlock-reason-input"
                  className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
                >
                  {t.monthLockUnlockReasonLabel}
                </label>
                <textarea
                  id="unlock-reason-input"
                  rows={2}
                  value={unlockReason}
                  onChange={(e) => setUnlockReason(e.target.value)}
                  placeholder={t.monthLockUnlockReasonPlaceholder}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-sm text-slate-900 outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {unlockError && (
              <p className="mt-3 text-[15px] md:text-xs font-medium text-red-600">{unlockError}</p>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2.5 md:flex-row md:gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setUnlockModalOpen(false)}
                className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t.cancelButton}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] rounded-xl bg-amber-600 px-4 py-2.5 text-[17px] md:text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {saving ? t.savingButton : t.confirmButton}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
