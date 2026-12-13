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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-[#00C896] text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xl font-extrabold text-[#00A87E]">
              ₹
            </div>
            <span className="text-xl font-bold tracking-tight">{t.loginTitle}</span>
          </div>
          <div className="flex items-center rounded-xl bg-white/20 p-1">
            <button
              type="button"
              onClick={() => onChangeLang('bn')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-base font-semibold transition ${
                lang === 'bn' ? 'bg-white text-[#008c69]' : 'text-white hover:bg-white/10'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-base font-semibold transition ${
                lang === 'en' ? 'bg-white text-[#008c69]' : 'text-white hover:bg-white/10'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
          <h1 className="text-2xl font-bold text-slate-900">{t.loginTitle}</h1>
          <p className="mt-1.5 text-base text-slate-600">{t.loginSubtitle}</p>

          {!isOnline && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-base font-medium text-amber-900">
              <WifiOff className="h-5 w-5 shrink-0 text-amber-700" />
              <span>{t.errNeedsInternet}</span>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base font-medium text-red-700"
            >
              {displayError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-base font-semibold text-slate-800">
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
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white pl-11 pr-4 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-base font-semibold text-slate-800"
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
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white pl-11 pr-12 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t.hidePassword : t.showPassword}
                  className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !isOnline}
              className="mt-2 w-full min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition disabled:opacity-50"
            >
              {!isOnline ? t.needsInternetLabel : loading ? t.loggingIn : t.loginButton}
            </button>
          </form>

          <div className="mt-4">
            <PWAInstallButton lang={lang} variant="card" />
          </div>
        </div>
      </main>
    </div>
  );
};
