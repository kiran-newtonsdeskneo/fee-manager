import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, WifiOff } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { loginWithEmail } from '../data/ops';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getFriendlyErrorMessage, translations } from '../i18n/translations';
import { Language } from '../types';

interface LoginScreenProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  externalError?: string | null;
  onClearExternalError?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  lang,
  onChangeLang,
  externalError,
  onClearExternalError,
}) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayError = error || externalError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearExternalError?.();
    setError(null);

    if (!isOnline) {
      setError(t.errNeedsInternet);
      return;
    }

    if (!email.trim() || !password) {
      setError(t.errRequiredFields);
      return;
    }

    setLoading(true);
    try {
      await loginWithEmail(email, password);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const illustrationSrc = import.meta.env.BASE_URL + 'login-illustration.png';

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] lg:grid lg:grid-cols-2">
      {/* Top-right language toggle pill */}
      <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
        <div
          role="group"
          aria-label={t.languageTitle}
          className="inline-flex items-center rounded-full border border-slate-200 bg-white p-1 shadow-sm"
        >
          <button
            type="button"
            onClick={() => onChangeLang('bn')}
            aria-pressed={lang === 'bn'}
            className={`min-h-[52px] md:min-h-[44px] whitespace-nowrap shrink-0 rounded-full px-4 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2 ${
              lang === 'bn'
                ? 'bg-[#00C896] text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            aria-pressed={lang === 'en'}
            className={`min-h-[52px] md:min-h-[44px] whitespace-nowrap shrink-0 rounded-full px-4 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2 ${
              lang === 'en'
                ? 'bg-[#00C896] text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      {/* Left column: visible on desktop (lg and up) */}
      <section
        aria-label={t.loginWelcomeHeading}
        className="hidden lg:flex lg:min-h-screen lg:flex-col lg:items-center lg:justify-center lg:bg-[#E6F8F2] lg:px-10 lg:py-10"
      >
        <div className="flex w-full max-w-[560px] flex-col items-center text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 text-balance xl:text-4xl">
            {t.loginWelcomeHeading}
          </h2>
          <p className="mt-3 max-w-[460px] text-lg leading-relaxed text-slate-600">
            {t.loginWelcomeTagline}
          </p>
          <img
            src={illustrationSrc}
            alt="Fee Manager illustration"
            width={1280}
            height={1023}
            loading="eager"
            className="mt-8 mx-auto block h-auto w-full max-w-[560px] object-contain"
          />
        </div>
      </section>

      {/* Right column: full width on mobile/tablet with 24px padding, 50% on desktop */}
      <main className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F8FAFC] p-6 pt-24 lg:px-10 lg:py-20">
        <div className="w-full max-w-[420px]">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00C896] text-2xl font-extrabold text-white shadow-sm"
          >
            ₹
          </div>

          <h1 className="mt-5 text-[22px] font-extrabold tracking-tight text-slate-900 md:text-3xl">
            {t.signInHeading}
          </h1>
          <p className="mt-2 text-[17px] md:text-base leading-relaxed text-slate-600">
            {t.signInSubtitle}
          </p>

          {!isOnline && (
            <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[17px] md:text-base font-medium text-amber-900">
              <WifiOff className="h-5 w-5 shrink-0 text-amber-700" />
              <span>{t.errNeedsInternet}</span>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
            >
              {displayError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.emailLabel}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.emailPlaceholder}
                  className="min-h-[52px] md:min-h-[48px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-11 pr-4 text-[17px] md:text-base text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.passwordLabel}
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.passwordPlaceholder}
                  className="min-h-[52px] md:min-h-[48px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-11 pr-14 md:pr-12 text-[17px] md:text-base text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t.hidePassword : t.showPassword}
                  className="absolute right-1.5 top-1/2 flex h-12 w-12 md:h-11 md:w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !isOnline}
              className="mt-2 min-h-[52px] md:min-h-[48px] w-full rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white shadow-sm transition hover:bg-[#00b386] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {!isOnline ? t.needsInternetLabel : loading ? t.loggingIn : t.loginButton}
            </button>
          </form>

          <div className="mt-5">
            <PWAInstallButton lang={lang} variant="card" />
          </div>
        </div>
      </main>
    </div>
  );
};
