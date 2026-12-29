import React, { useState } from 'react';
import { X } from '@phosphor-icons/react';
import { APP_STRINGS, type AppLocale } from '../i18n/translations';
import {
  signInVistunoAccount,
  signUpVistunoAccount,
  verifyTotpCode,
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

/**
 * Clean, restrained optional account modal (ONLY opened when the user chooses to sign in/register
 * inside the app — NEVER shown upfront on startup!).
 */
export const ComplianceOnboardingModal: React.FC<ComplianceOnboardingModalProps> = ({
  locale,
  onComplete,
  onDismiss,
}) => {
  const [step, setStep] = useState<'auth' | 'mfa'>('auth');
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const t = APP_STRINGS[locale].onboarding;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      if (authTab === 'signin') {
        const res = await signInVistunoAccount(email, password);
        if (!res.ok || !res.snapshot) {
          setFeedback({ ok: false, text: res.error || 'E-mail ou senha inválidos.' });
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
            text: 'Conta criada. Confirme o link enviado no seu e-mail e faça login.',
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
      onClick={() => onDismiss?.()}
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[16px] bg-surface border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <VistunoLogo size="sm" />
          <button
            type="button"
            data-focusable="true"
            onClick={() => onDismiss?.()}
            className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/15 text-ink flex items-center justify-center cursor-pointer"
            aria-label="Fechar"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {step === 'auth' ? (
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 rounded-[10px] bg-canvas p-1 text-xs font-semibold">
              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setAuthTab('signin');
                  setFeedback(null);
                }}
                className={`py-2 rounded-[8px] cursor-pointer transition ${
                  authTab === 'signin' ? 'bg-elevated text-ink' : 'text-muted'
                }`}
              >
                {t.signInTab}
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setAuthTab('signup');
                  setFeedback(null);
                }}
                className={`py-2 rounded-[8px] cursor-pointer transition ${
                  authTab === 'signup' ? 'bg-elevated text-ink' : 'text-muted'
                }`}
              >
                {t.signUpTab}
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authTab === 'signup' && (
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">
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
                <label className="block text-[11px] font-medium text-muted mb-1">
                  {t.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  {t.passwordLabel}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete={authTab === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>

              {feedback && (
                <p className={`text-xs ${feedback.ok ? 'text-accent' : 'text-rose-300'}`}>
                  {feedback.text}
                </p>
              )}

              <button
                type="submit"
                data-focusable="true"
                data-tv-autofocus="true"
                disabled={busy}
                className="w-full py-3 rounded-[10px] bg-accent text-accent-fg font-display text-sm font-bold hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? 'Validando...'
                  : authTab === 'signin'
                    ? t.submitSignIn
                    : t.submitSignUp}
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleVerifyMfa} className="p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-ink">Código 2FA</h2>
            <p className="text-xs text-muted">Digite os 6 dígitos do seu app autenticador.</p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-full py-3 rounded-[10px] bg-canvas border border-white/15 text-center font-mono text-2xl tracking-[0.4em] text-ink focus:border-accent focus:outline-none"
            />
            {feedback && <p className="text-xs text-rose-300">{feedback.text}</p>}
            <button
              type="submit"
              data-focusable="true"
              disabled={busy}
              className="w-full py-3 rounded-[10px] bg-accent text-accent-fg text-sm font-bold cursor-pointer"
            >
              {busy ? 'Confirmando...' : 'Confirmar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
