import React, { useEffect, useState } from 'react';
import {
  CheckCircle,
  Globe,
  Key,
  ShieldCheck,
  SignOut,
  Trash,
  UserCircle,
} from '@phosphor-icons/react';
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
import { resolveEntitlements } from '../utils/entitlements';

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
  const ent = resolveEntitlements(account.tier);

  const [devices, setDevices] = useState<LinkedDevice[]>([]);
  const [enrollData, setEnrollData] = useState<TotpEnrollPayload | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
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
        ? `${t.trialBadge} • ${account.trialDaysLeft}d`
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
        setStatusMsg({ ok: true, text: '2FA (Autenticação em dois fatores) ativado com sucesso!' });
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
          text: 'Senha alterada! Todas as demais sessões foram desconectadas por segurança.',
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
      onAccountChanged(next);
      setStatusMsg({ ok: true, text: 'Você saiu da sua conta. Modo Visitante ativo.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Language Selector (10 Global Languages + Auto RTL) */}
      <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-1.5">
              <Globe size={15} weight="fill" className="text-accent" />
              Idioma do Aplicativo (10 Idiomas)
            </h3>
            <p className="text-[11px] text-muted mt-0.5">
              Detecção automática do sistema + suporte nativo RTL para Árabe.
            </p>
          </div>
          <select
            aria-label="Selecionar idioma"
            value={locale}
            onChange={(e) => onChangeLocale(e.target.value as AppLocale)}
            className="px-3 py-1.5 rounded-[8px] bg-canvas border border-white/10 text-xs font-semibold text-ink cursor-pointer"
          >
            {APP_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code} className="bg-surface text-ink">
                {loc.short} — {loc.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Account, 5-Day Trial Status & 2FA Security */}
      <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-1.5">
              <UserCircle size={15} weight="fill" className="text-accent" />
              {t.tabLabel}
            </h3>
            <p className="text-[11px] text-muted mt-0.5">
              {account.authenticated ? account.email : 'Modo local sem cadastro — sem anúncios.'}
            </p>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-accent/15 text-accent text-[11px] font-bold">
            {tierLabel}
          </span>
        </div>

        {/* Active Limits Summary (Zero Billing) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div className="rounded-[8px] bg-canvas border border-white/10 px-2.5 py-2">
            <p className="text-muted">Playlists</p>
            <p className="font-bold text-ink mt-0.5">
              {ent.maxPlaylists > 10 ? 'Ilimitadas' : `${ent.maxPlaylists} lista`}
            </p>
          </div>
          <div className="rounded-[8px] bg-canvas border border-white/10 px-2.5 py-2">
            <p className="text-muted">Perfis</p>
            <p className="font-bold text-ink mt-0.5">Até {ent.maxProfiles}</p>
          </div>
          <div className="rounded-[8px] bg-canvas border border-white/10 px-2.5 py-2">
            <p className="text-muted">Multi-Tela</p>
            <p className="font-bold text-ink mt-0.5">{ent.canMultiview ? 'Liberada' : 'Conta grátis'}</p>
          </div>
          <div className="rounded-[8px] bg-canvas border border-white/10 px-2.5 py-2">
            <p className="text-muted">VISTUNO KIDS</p>
            <p className="font-bold text-ink mt-0.5">
              {ent.kidsAccess === 'full' ? 'Completo (4 mundos)' : ent.kidsAccess === 'basic' ? 'Básico (1 mundo)' : 'Conta grátis'}
            </p>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`rounded-[8px] border px-3 py-2 text-xs ${
              statusMsg.ok
                ? 'border-accent/35 bg-accent/10 text-accent'
                : 'border-live/40 bg-live/10 text-rose-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {!account.authenticated ? (
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="w-full py-2.5 px-4 rounded-[10px] bg-accent text-accent-fg text-xs font-bold hover:brightness-105 cursor-pointer"
          >
            {t.signInCta}
          </button>
        ) : (
          <div className="space-y-3 pt-2 border-t border-white/10">
            {/* 2FA TOTP Enrollment */}
            <div className="rounded-[10px] bg-canvas border border-white/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <ShieldCheck size={15} weight="fill" className="text-accent" />
                  {t.security2faTitle}
                </p>
                {account.mfaEnabled ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent">
                    <CheckCircle size={13} weight="fill" />
                    Ativo
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleStart2FA}
                    className="px-2.5 py-1 rounded-[7px] bg-accent text-accent-fg text-[11px] font-bold cursor-pointer"
                  >
                    Ativar 2FA
                  </button>
                )}
              </div>

              {enrollData && (
                <form onSubmit={handleConfirm2FA} className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="flex justify-center rounded-[10px] bg-white p-2.5">
                    <img src={enrollData.qrCode} alt="QR Code 2FA" className="w-36 h-36" />
                  </div>
                  <p className="text-[10px] font-mono text-muted break-all">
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
                      className="flex-1 px-3 py-1.5 rounded-[8px] bg-surface border border-white/10 text-xs font-mono text-ink"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-[8px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                    >
                      Confirmar
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Password Change Guarded by 2FA */}
            <form onSubmit={handleChangePassword} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Key size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nova senha (exige 2FA se ativo)"
                  className="w-full pl-8 pr-3 py-2 rounded-[8px] bg-canvas border border-white/10 text-xs text-ink"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3.5 py-2 rounded-[8px] bg-elevated hover:bg-white/15 border border-white/10 text-xs font-semibold text-ink cursor-pointer shrink-0"
              >
                Trocar senha
              </button>
            </form>

            {/* Linked Devices */}
            {devices.length > 0 && (
              <div className="rounded-[10px] bg-canvas border border-white/10 p-3 space-y-2">
                <p className="text-[11px] font-semibold text-muted">
                  Dispositivos vinculados ({devices.length}/{account.maxDevices})
                </p>
                <div className="space-y-1.5">
                  {devices.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-ink truncate">{d.device_name}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await revokeMyDevice(d.id);
                          setDevices((prev) => prev.filter((x) => x.id !== d.id));
                        }}
                        className="p-1.5 rounded-[6px] text-rose-300 hover:bg-live/15 cursor-pointer"
                        title="Desvincular dispositivo"
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-canvas hover:bg-elevated border border-white/10 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
            >
              <SignOut size={14} />
              <span>{t.signOutCta}</span>
            </button>
          </div>
        )}

        {/* Legal & Data Deletion Links (Google Play Mandatory) */}
        <div className="pt-2.5 border-t border-white/10 flex flex-wrap gap-3 text-[11px] text-muted">
          <a
            href={`${VISTUNO_SITE_URL}/termos`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent underline underline-offset-4"
          >
            Termos de Uso
          </a>
          <a
            href={`${VISTUNO_SITE_URL}/privacidade`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent underline underline-offset-4"
          >
            Política de Privacidade
          </a>
          <a
            href={`${VISTUNO_SITE_URL}/excluir-conta`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-rose-300 hover:underline underline-offset-4"
          >
            {t.deleteAccountLink}
          </a>
        </div>
      </section>
    </div>
  );
};
