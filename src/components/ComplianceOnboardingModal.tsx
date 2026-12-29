import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  Globe,
  ShieldCheck,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import {
  APP_LOCALES,
  APP_STRINGS,
  type AppLocale,
} from '../i18n/translations';
import {
  saveTermsAcceptance,
  signInVistunoAccount,
  signUpVistunoAccount,
  verifyTotpCode,
  VISTUNO_SITE_URL,
  type VistunoAccountSnapshot,
} from '../services/vistunoAccount';
import { VistunoLogo } from './VistunoLogo';

interface ComplianceOnboardingModalProps {
  locale: AppLocale;
  onChangeLocale: (next: AppLocale) => void;
  initialStep: 'terms' | 'auth';
  canDismiss?: boolean;
  onComplete: (snapshot?: VistunoAccountSnapshot) => void;
  onDismiss?: () => void;
}

export const ComplianceOnboardingModal: React.FC<ComplianceOnboardingModalProps> = ({
  locale,
  onChangeLocale,
  initialStep,
  canDismiss = false,
  onComplete,
  onDismiss,
}) => {
  const [step, setStep] = useState<'terms' | 'auth' | 'mfa'>(initialStep);
  const [authTab, setAuthTab] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const t = APP_STRINGS[locale].onboarding;

  const handleAcceptTerms = () => {
    saveTermsAcceptance();
    setStep('auth');
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      if (authTab === 'signin') {
        const res = await signInVistunoAccount(email, password);
        if (!res.ok || !res.snapshot) {
          setFeedback({ ok: false, text: res.error || 'Falha no login.' });
          return;
        }
        if (res.snapshot.needsMfaChallenge && res.snapshot.mfaFactorId) {
          setPendingFactorId(res.snapshot.mfaFactorId);
          setStep('mfa');
          return;
        }
        onComplete(res.snapshot);
      } else {
        const res = await signUpVistunoAccount(email, password, username);
        if (!res.ok) {
          setFeedback({ ok: false, text: res.error || 'Não foi possível criar a conta.' });
          return;
        }
        if (res.needsEmailConfirmation) {
          setFeedback({
            ok: true,
            text: 'Conta criada! Confirme o link enviado ao seu e-mail e depois faça login.',
          });
          setAuthTab('signin');
          return;
        }
        onComplete(res.snapshot);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFactorId || totpCode.trim().length < 6) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await verifyTotpCode(pendingFactorId, totpCode);
      if (!res.ok || !res.snapshot) {
        setFeedback({ ok: false, text: res.error || 'Código 2FA inválido.' });
        return;
      }
      onComplete(res.snapshot);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-tv-scope="modal"
      className="fixed inset-0 z-[120] bg-canvas/95 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-[20px] bg-surface border border-white/12 shadow-[0_32px_90px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Top bar: Brand + Language Selector */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <VistunoLogo size="sm" />
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-[10px] bg-canvas border border-white/10 px-2.5 py-1.5 text-xs text-ink">
              <Globe size={14} className="text-accent" />
              <select
                aria-label="Idioma"
                value={locale}
                onChange={(e) => onChangeLocale(e.target.value as AppLocale)}
                className="bg-transparent text-xs font-semibold text-ink focus:outline-none cursor-pointer"
              >
                {APP_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code} className="bg-surface text-ink">
                    {loc.short} — {loc.label}
                  </option>
                ))}
              </select>
            </label>
            {canDismiss && onDismiss && (
              <button
                type="button"
                data-focusable="true"
                onClick={onDismiss}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-ink flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X size={15} weight="bold" />
              </button>
            )}
          </div>
        </div>

        {/* STEP 1: MANDATORY TERMS & PRIVACY ACCEPTANCE */}
        {step === 'terms' && (
          <div className="p-6 sm:p-7 space-y-5">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                <ShieldCheck size={22} weight="fill" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold text-ink">{t.termsTitle}</h2>
                <p className="text-xs text-muted mt-0.5">{t.termsSubtitle}</p>
              </div>
            </div>

            <div className="rounded-[14px] bg-canvas border border-white/10 p-4 space-y-3 text-xs leading-relaxed text-muted">
              <p className="text-ink font-medium">{t.termsBody}</p>
              <ul className="space-y-2">
                {[t.termsBullet1, t.termsBullet2, t.termsBullet3].map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <CheckCircle size={15} weight="fill" className="text-accent shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-white/10 flex flex-wrap gap-4 text-[11px]">
                <a
                  href={`${VISTUNO_SITE_URL}/termos`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline underline-offset-4"
                >
                  Ler Termos de Uso completos
                </a>
                <a
                  href={`${VISTUNO_SITE_URL}/privacidade`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline underline-offset-4"
                >
                  Ler Política de Privacidade
                </a>
              </div>
            </div>

            <button
              type="button"
              data-focusable="true"
              data-tv-autofocus="true"
              onClick={handleAcceptTerms}
              className="w-full py-3.5 px-5 rounded-[12px] bg-accent text-accent-fg font-display text-sm font-bold flex items-center justify-center gap-2 hover:brightness-105 cursor-pointer"
            >
              <span>{t.acceptBtn}</span>
              <ArrowRight size={16} weight="bold" />
            </button>
          </div>
        )}

        {/* STEP 2: OPTIONAL ACCOUNT (5-DAY FULL TRIAL) OR GUEST MODE */}
        {step === 'auth' && (
          <div className="p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-ink">{t.choiceTitle}</h2>
              <p className="text-xs text-muted leading-relaxed">{t.choiceSubtitle}</p>
            </div>

            <div className="grid grid-cols-2 rounded-[12px] bg-canvas border border-white/10 p-1 text-xs font-semibold">
              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setAuthTab('signup');
                  setFeedback(null);
                }}
                className={`py-2 rounded-[9px] cursor-pointer transition ${
                  authTab === 'signup' ? 'bg-elevated text-ink' : 'text-muted'
                }`}
              >
                {t.signUpTab}
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setAuthTab('signin');
                  setFeedback(null);
                }}
                className={`py-2 rounded-[9px] cursor-pointer transition ${
                  authTab === 'signin' ? 'bg-elevated text-ink' : 'text-muted'
                }`}
              >
                {t.signInTab}
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authTab === 'signup' && (
                <div>
                  <label className="block text-[11px] font-semibold text-muted mb-1">
                    {t.usernameLabel}
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="meu_usuario"
                    className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  {t.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  {t.passwordLabel}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>

              {feedback && (
                <div
                  className={`rounded-[10px] border px-3.5 py-2.5 text-xs ${
                    feedback.ok
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-live/40 bg-live/10 text-rose-300'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="submit"
                data-focusable="true"
                disabled={busy}
                className="w-full py-3 rounded-[12px] bg-accent text-accent-fg font-display text-sm font-bold hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? 'Validando...'
                  : authTab === 'signin'
                    ? t.submitSignIn
                    : t.submitSignUp}
              </button>
            </form>

            {!canDismiss && (
              <div className="pt-3 border-t border-white/10 space-y-2 text-center">
                <button
                  type="button"
                  data-focusable="true"
                  data-tv-autofocus="true"
                  onClick={() => onComplete()}
                  className="w-full py-2.5 px-4 rounded-[12px] bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-semibold text-ink inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCircle size={16} className="text-muted" />
                  <span>{t.guestBtn}</span>
                </button>
                <p className="text-[11px] text-muted">{t.guestHint}</p>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: 2FA TOTP CHALLENGE */}
        {step === 'mfa' && (
          <form onSubmit={handleVerifyMfa} className="p-6 sm:p-7 space-y-4">
            <h2 className="font-display text-lg font-bold text-ink">
              Verificação em Dois Fatores (2FA)
            </h2>
            <p className="text-xs text-muted">
              Digite o código de 6 dígitos do seu aplicativo autenticador.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-full py-3 rounded-[12px] bg-canvas border border-white/15 text-center font-mono text-2xl tracking-[0.4em] text-ink focus:border-accent focus:outline-none"
            />
            {feedback && <p className="text-xs text-rose-300">{feedback.text}</p>}
            <button
              type="submit"
              data-focusable="true"
              disabled={busy}
              className="w-full py-3 rounded-[12px] bg-accent text-accent-fg text-sm font-bold cursor-pointer"
            >
              {busy ? 'Confirmando...' : 'Confirmar 2FA'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
