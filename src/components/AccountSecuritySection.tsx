import React, { useEffect, useState } from 'react';
import { CheckCircle, Key, ShieldCheck, SignOut, Trash } from '@phosphor-icons/react';
import { APP_LOCALES, APP_STRINGS, type AppLocale } from '../i18n/translations';
import {
  changePasswordGuarded,
  listMyLinkedDevices,
  revokeMyDevice,
  signOutVistunoAccount,
  startEnrollTotp,
  verifyTotpCode,
  VISTUNO_SITE_URL,
  type LinkedDevice,
  type TotpEnrollPayload,
  type VistunoAccountSnapshot,
} from '../services/vistunoAccount';

interface AccountSecuritySectionProps {
  locale: AppLocale;
  onChangeLocale: (next: AppLocale) => void;
  account: VistunoAccountSnapshot;
  onAccountChanged: (next: VistunoAccountSnapshot) => void;
  onOpenAuthModal: () => void;
}

export const AccountSecuritySection: React.FC<AccountSecuritySectionProps> = ({
  locale,
  onChangeLocale,
  account,
  onAccountChanged,
  onOpenAuthModal,
}) => {
  const t = APP_STRINGS[locale].account;

  const [devices, setDevices] = useState<LinkedDevice[]>([]);
  const [enrollData, setEnrollData] = useState<TotpEnrollPayload | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showSecurityPanel, setShowSecurityPanel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!account.authenticated) {
      setDevices([]);
      return;
    }
    let cancelled = false;
    listMyLinkedDevices().then((rows) => {
      if (!cancelled) setDevices(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [account.authenticated, account.userId]);

  const tierLabel =
    account.tier === 'active'
      ? t.activeBadge
      : account.tier === 'trial'
        ? `${t.trialBadge} · ${account.trialDaysLeft}d`
        : account.tier === 'limited'
          ? t.limitedBadge
          : t.guestBadge;

  const handleStart2FA = async () => {
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await startEnrollTotp();
      if (!res.ok || !res.payload) {
        setStatusMsg({ ok: false, text: res.error || 'Erro ao iniciar 2FA.' });
      } else {
        setEnrollData(res.payload);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollData || totpCode.trim().length < 6) return;
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await verifyTotpCode(enrollData.factorId, totpCode);
      if (!res.ok || !res.snapshot) {
        setStatusMsg({ ok: false, text: res.error || 'Código 2FA inválido.' });
      } else {
        setEnrollData(null);
        setTotpCode('');
        onAccountChanged(res.snapshot);
        setStatusMsg({ ok: true, text: 'Autenticação em dois fatores (2FA) ativada.' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await changePasswordGuarded(newPassword);
      if (!res.ok) {
        setStatusMsg({ ok: false, text: res.error || 'Não foi possível alterar a senha.' });
      } else {
        setNewPassword('');
        setStatusMsg({
          ok: true,
          text: 'Senha atualizada. Outras sessões foram desconectadas por segurança.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      const next = await signOutVistunoAccount();
      setEnrollData(null);
      setShowSecurityPanel(false);
      onAccountChanged(next);
      setStatusMsg({ ok: true, text: 'Sessão encerrada. Modo local ativo.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="divide-y divide-white/[0.07]">
      {/* Language Row */}
      <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13.5px] font-medium text-ink">Idioma do aplicativo</p>
          <p className="text-xs text-muted mt-0.5">
            10 idiomas com detecção automática e suporte RTL para Árabe.
          </p>
        </div>
        <select
          aria-label="Selecionar idioma"
          data-focusable="true"
          value={locale}
          onChange={(e) => onChangeLocale(e.target.value as AppLocale)}
          className="px-3.5 py-2 rounded-full bg-surface border border-white/[0.1] text-xs font-medium text-ink cursor-pointer focus:outline-none focus:border-accent shrink-0"
        >
          {APP_LOCALES.map((loc) => (
            <option key={loc.code} value={loc.code} className="bg-surface text-ink">
              {loc.short} — {loc.label}
            </option>
          ))}
        </select>
      </div>

      {/* Account & Security Row */}
      <div className="py-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <p className="text-[13.5px] font-medium text-ink">{t.tabLabel}</p>
              <span className="inline-flex items-center gap-1.5 font-mono-meta text-[11px] text-accent">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                {tierLabel}
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5 truncate">
              {account.authenticated
                ? account.email
                : 'Opcional — suas listas ficam salvas localmente no dispositivo.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {!account.authenticated ? (
              <button
                type="button"
                data-focusable="true"
                onClick={onOpenAuthModal}
                className="px-4 py-2 rounded-full bg-accent text-accent-fg text-xs font-bold hover:brightness-105 transition cursor-pointer"
              >
                {t.signInCta}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setShowSecurityPanel((v) => !v)}
                  className="px-4 py-2 rounded-full border border-white/[0.12] bg-surface hover:bg-elevated text-xs font-medium text-ink transition cursor-pointer"
                >
                  {showSecurityPanel ? 'Ocultar segurança' : 'Segurança & 2FA'}
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  disabled={busy}
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.1] text-xs text-muted hover:text-ink hover:border-white/25 transition cursor-pointer"
                >
                  <SignOut size={13} />
                  <span>{t.signOutCta}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {statusMsg && (
          <p className={`text-xs ${statusMsg.ok ? 'text-accent' : 'text-live'}`}>{statusMsg.text}</p>
        )}

        {/* Expandable 2FA + Password + Devices Drawer (keeps Settings calm until needed) */}
        {account.authenticated && showSecurityPanel && (
          <div className="pt-4 border-t border-white/[0.06] space-y-5">
            {/* 2FA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <ShieldCheck size={14} weight="fill" className="text-accent" />
                  {t.security2faTitle}
                </p>
                <p className="text-[11px] text-muted mt-0.5">
                  Exige código temporário (TOTP) ao entrar e alterar senha.
                </p>
              </div>
              {account.mfaEnabled ? (
                <span className="inline-flex items-center gap-1 font-mono-meta text-xs text-accent">
                  <CheckCircle size={13} weight="fill" />
                  Ativado
                </span>
              ) : (
                <button
                  type="button"
                  data-focusable="true"
                  disabled={busy}
                  onClick={handleStart2FA}
                  className="px-4 py-1.5 rounded-full bg-ink text-canvas text-xs font-semibold hover:bg-accent hover:text-accent-fg transition cursor-pointer shrink-0"
                >
                  Ativar 2FA
                </button>
              )}
            </div>

            {enrollData && (
              <form onSubmit={handleConfirm2FA} className="max-w-xs space-y-3 pt-1">
                <div className="inline-block rounded-xl bg-white p-2.5">
                  <img src={enrollData.qrCode} alt="QR Code 2FA" className="w-32 h-32" />
                </div>
                <p className="text-[10.5px] font-mono-meta text-muted break-all">
                  Chave: <span className="text-ink">{enrollData.secret}</span>
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Código 6 dígitos"
                    className="flex-1 px-3 py-2 rounded-xl bg-surface border border-white/[0.1] text-xs font-mono-meta text-ink"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-full bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                  >
                    Confirmar
                  </button>
                </div>
              </form>
            )}

            {/* Password */}
            <form onSubmit={handleChangePassword} className="flex flex-col sm:flex-row gap-2.5 max-w-md">
              <div className="relative flex-1">
                <Key size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nova senha (mín. 8 caracteres)"
                  className="w-full pl-9 pr-3.5 py-2 rounded-full bg-surface border border-white/[0.1] text-xs text-ink placeholder-muted"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-full border border-white/[0.14] text-xs font-medium text-ink hover:border-white/30 transition cursor-pointer shrink-0"
              >
                Atualizar senha
              </button>
            </form>

            {/* Devices */}
            {devices.length > 0 && (
              <div className="space-y-2">
                <p className="font-mono-meta text-[11px] text-muted">
                  Dispositivos vinculados ({devices.length}/{account.maxDevices})
                </p>
                <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                  {devices.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <span className="text-ink truncate">{d.device_name}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await revokeMyDevice(d.id);
                          setDevices((prev) => prev.filter((x) => x.id !== d.id));
                        }}
                        className="inline-flex items-center gap-1 text-live hover:underline cursor-pointer shrink-0"
                      >
                        <Trash size={13} />
                        <span>Desvincular</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quiet Legal & Deletion Links */}
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-[11px] text-muted">
          <a
            href={`${VISTUNO_SITE_URL}/termos`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-ink underline underline-offset-4"
          >
            Termos de Uso
          </a>
          <a
            href={`${VISTUNO_SITE_URL}/privacidade`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-ink underline underline-offset-4"
          >
            Privacidade
          </a>
          <a
            href={`${VISTUNO_SITE_URL}/excluir-conta`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-live/85 hover:text-live underline underline-offset-4"
          >
            {t.deleteAccountLink}
          </a>
        </div>
      </div>
    </div>
  );
};
