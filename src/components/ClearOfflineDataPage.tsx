import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, WifiOff } from 'lucide-react';
import { reauthenticateCurrentUser } from '../data/ops';
import { getFriendlyErrorMessage, translations } from '../i18n/translations';
import { Language } from '../types';

interface ClearOfflineDataPageProps {
  open: boolean;
  lang: Language;
  pendingCount: number;
  isOnline: boolean;
  onCancel: () => void;
  onSuccessClear: () => Promise<void>;
}

const HOLD_DURATION_MS = 3000;
const RING_RADIUS = 10;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const ClearOfflineDataPage: React.FC<ClearOfflineDataPageProps> = ({
  open,
  lang,
  pendingCount,
  isOnline,
  onCancel,
  onSuccessClear,
}) => {
  const t = translations[lang];

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHoldHint, setShowHoldHint] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);

  const rafRef = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const completedRef = useRef(false);
  const holdStartRef = useRef(0);

  const stopHoldAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    holdingRef.current = false;
    setHoldProgress(0);
  }, []);

  const resetFormState = useCallback(() => {
    stopHoldAnimation();
    completedRef.current = false;
    setPassword('');
    setShowPassword(false);
    setUnderstood(false);
    setClearing(false);
    setError(null);
    setShowHoldHint(false);
  }, [stopHoldAnimation]);

  useEffect(() => {
    if (!open) {
      resetFormState();
      return;
    }
    resetFormState();
  }, [open, resetFormState]);

  useEffect(() => {
    return () => {
      stopHoldAnimation();
    };
  }, [stopHoldAnimation]);

  const handleClose = useCallback(() => {
    if (clearing) return;
    resetFormState();
    onCancel();
  }, [clearing, onCancel, resetFormState]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !clearing) {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, clearing, handleClose]);

  const blockedBySync = pendingCount > 0;
  const blockedByOffline = !isOnline;
  const controlsDisabled = blockedBySync || blockedByOffline || clearing;
  const canConfirm = !controlsDisabled && password.length > 0 && understood;

  // Cancel active hold immediately if preconditions change mid-hold
  useEffect(() => {
    if (!canConfirm && holdingRef.current) {
      stopHoldAnimation();
    }
  }, [canConfirm, stopHoldAnimation]);

  const executeClear = useCallback(async () => {
    if (clearing || pendingCount > 0 || !isOnline || !password || !understood) return;
    setClearing(true);
    setError(null);
    setShowHoldHint(false);
    try {
      await reauthenticateCurrentUser(password);
      setPassword('');
      await onSuccessClear();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setError(t.errWrongPasswordNothingCleared);
      } else if (code === 'auth/requires-recent-login') {
        setError(t.errReauthLoginRequired);
      } else {
        setError(getFriendlyErrorMessage(err, lang));
      }
      setClearing(false);
      completedRef.current = false;
    }
  }, [clearing, isOnline, lang, onSuccessClear, password, pendingCount, t, understood]);

  const startHold = () => {
    if (!canConfirm || holdingRef.current || clearing) return;
    setError(null);
    setShowHoldHint(false);
    completedRef.current = false;
    holdingRef.current = true;
    holdStartRef.current = performance.now();

    const tick = (now: number) => {
      if (!holdingRef.current) return;
      const elapsed = now - holdStartRef.current;
      const ratio = Math.min(1, elapsed / HOLD_DURATION_MS);
      setHoldProgress(ratio);
      if (ratio >= 1) {
        completedRef.current = true;
        stopHoldAnimation();
        void executeClear();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const cancelHoldEarly = (showHintOnRelease: boolean) => {
    if (!holdingRef.current) return;
    const finished = completedRef.current;
    stopHoldAnimation();
    if (!finished && showHintOnRelease) {
      setShowHoldHint(true);
    }
  };

  if (!open) return null;

  const unsyncedReason =
    pendingCount === 1
      ? t.clearDataDisabledSingular
      : pendingCount > 1
        ? t.clearDataDisabledReason.replace('{count}', String(pendingCount))
        : '';

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - holdProgress);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="clear-offline-page-title"
      className="fixed inset-0 z-50 flex flex-col bg-slate-50 overflow-y-auto"
    >
      {/* Top Bar with Cancel */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <h1
            id="clear-offline-page-title"
            className="text-[22px] md:text-xl font-bold text-slate-900"
          >
            {t.clearDataPageTitle}
          </h1>
          <button
            type="button"
            disabled={clearing}
            onClick={handleClose}
            className="inline-flex min-h-[52px] md:min-h-[48px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            {t.cancelButton}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6 space-y-5">
        {/* Warning Box */}
        <section className="rounded-2xl border border-red-200 bg-red-50 p-4 md:p-5 space-y-2">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
            <p className="text-[17px] md:text-base leading-relaxed font-medium text-red-900">
              {t.clearDataConfirmDesc}
            </p>
          </div>
        </section>

        {/* Pending Sync Count & Blocker Reasons */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[17px] md:text-base font-semibold text-slate-800">
              {t.clearDataPendingCountLabel}
            </span>
            <span
              className={`rounded-lg px-3 py-1 text-[18px] md:text-base font-bold tabular-nums ${
                pendingCount > 0
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {pendingCount}
            </span>
          </div>

          {blockedBySync && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[15px] md:text-sm font-medium text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <span>{unsyncedReason}</span>
            </div>
          )}

          {blockedByOffline && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[15px] md:text-sm font-medium text-amber-900">
              <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <span>{t.clearDataNeedsInternetPassword}</span>
            </div>
          )}
        </section>

        {/* Confirmation Controls */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="clear-admin-password"
              className="block text-[17px] md:text-base font-semibold text-slate-800"
            >
              {t.clearDataPasswordLabel}
            </label>
            <div className="relative mt-1.5">
              <input
                id="clear-admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                disabled={controlsDisabled}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={t.passwordPlaceholder}
                className="w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white pl-3.5 pr-14 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25 disabled:bg-slate-100 disabled:text-slate-400"
              />
              <button
                type="button"
                disabled={controlsDisabled}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t.hidePassword : t.showPassword}
                className="absolute right-1.5 top-1/2 flex h-12 w-12 md:h-11 md:w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <label
            className={`flex min-h-[48px] items-start gap-3 rounded-xl border border-slate-200 p-3.5 ${
              controlsDisabled ? 'cursor-not-allowed bg-slate-50 opacity-60' : 'cursor-pointer hover:bg-slate-50'
            }`}
          >
            <input
              type="checkbox"
              disabled={controlsDisabled}
              checked={understood}
              onChange={(e) => setUnderstood(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-red-600 focus:ring-red-500"
            />
            <span className="text-[17px] md:text-base font-medium leading-snug text-slate-800">
              {t.clearDataUnderstandCheckbox}
            </span>
          </label>

          {/* Hold-to-clear red button */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={!canConfirm}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                startHold();
              }}
              onPointerUp={() => cancelHoldEarly(true)}
              onPointerLeave={() => cancelHoldEarly(false)}
              onPointerCancel={() => cancelHoldEarly(false)}
              onKeyDown={(e) => {
                if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                  e.preventDefault();
                  startHold();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  cancelHoldEarly(true);
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
              className="relative flex w-full min-h-[56px] md:min-h-[52px] select-none touch-none items-center justify-center gap-3 rounded-xl bg-red-600 px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 26 26"
                aria-hidden="true"
                className="shrink-0 -rotate-90"
              >
                <circle
                  cx="13"
                  cy="13"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(255,255,255,0.3)"
                  strokeWidth="3"
                />
                <circle
                  cx="13"
                  cy="13"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <span>{clearing ? t.clearingDataLabel : t.holdToClearButton}</span>
            </button>

            <div className="min-h-[24px] text-center" aria-live="polite">
              {showHoldHint && canConfirm && !clearing && (
                <p className="text-[15px] md:text-sm font-semibold text-red-700">
                  {t.pressAndHoldHint}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bottom Cancel Button */}
        <div className="pt-2 pb-6">
          <button
            type="button"
            disabled={clearing}
            onClick={handleClose}
            className="w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-3 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            {t.cancelButton}
          </button>
        </div>
      </main>
    </div>
  );
};
