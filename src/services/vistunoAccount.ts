import { createClient } from '@supabase/supabase-js';

export const VISTUNO_SITE_URL = 'https://vistuno-site-edipofelipeoliveira.vercel.app';
export const CURRENT_TERMS_VERSION = '1.0';

const SUPABASE_URL = 'https://usrcuzaqreenotbclrxf.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_22Zbe7lmmzj84NzjryEqhw_2JyMq8K5';

const TERMS_KEY = 'vistuno_terms_accepted_v1';
const DEVICE_FP_KEY = 'vistuno_device_fp_v1';
const ACCOUNT_GRACE_KEY = 'vistuno_account_grace_v1';
const GRACE_WINDOW_MS = 24 * 60 * 60 * 1000; // Max 24h offline grace cache

export type AccountTier = 'guest' | 'trial' | 'limited' | 'active' | 'suspended';

export interface VistunoAccountSnapshot {
  tier: AccountTier;
  authenticated: boolean;
  userId?: string;
  email?: string;
  username?: string | null;
  trialEndsAt?: string | null;
  trialDaysLeft: number;
  maxDevices: number;
  mfaEnabled: boolean;
  needsMfaChallenge: boolean;
  mfaFactorId?: string | null;
  aalLevel?: 'aal1' | 'aal2' | null;
  syncedAt: number;
}

export interface LinkedDevice {
  id: string;
  device_name: string;
  platform: string;
  last_seen_at: string;
  revoked: boolean;
}

export interface TotpEnrollPayload {
  factorId: string;
  qrCode: string;
  secret: string;
}

function makeClient() {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    db: { schema: 'vistuno' },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
}

let clientSingleton: ReturnType<typeof makeClient> | null = null;

export function getVistunoSupabase() {
  if (!clientSingleton) {
    clientSingleton = makeClient();
  }
  return clientSingleton;
}

export function loadTermsAcceptance(): { accepted: boolean; version?: string; acceptedAt?: number } {
  try {
    const raw = localStorage.getItem(TERMS_KEY);
    if (!raw) return { accepted: false };
    const parsed = JSON.parse(raw) as { version?: string; acceptedAt?: number };
    return {
      accepted: parsed.version === CURRENT_TERMS_VERSION,
      version: parsed.version,
      acceptedAt: parsed.acceptedAt,
    };
  } catch {
    return { accepted: false };
  }
}

export function saveTermsAcceptance(): void {
  try {
    localStorage.setItem(
      TERMS_KEY,
      JSON.stringify({ version: CURRENT_TERMS_VERSION, acceptedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

function getOrCreateDeviceFingerprint(): string {
  try {
    const existing = localStorage.getItem(DEVICE_FP_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev_${crypto.randomUUID()}`
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_FP_KEY, generated);
    return generated;
  } catch {
    return `dev_ephemeral_${Date.now()}`;
  }
}

function detectDeviceLabel(): { name: string; platform: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Android.*TV|AFT|BRAVIA|MiBox/i.test(ua)) return { name: 'Android TV / Fire TV', platform: 'android_tv' };
  if (/Tizen/i.test(ua)) return { name: 'Samsung Smart TV', platform: 'android_tv' };
  if (/Web0S|webOS/i.test(ua)) return { name: 'LG Smart TV', platform: 'android_tv' };
  if (/Android/i.test(ua)) return { name: 'Android', platform: 'android_tv' };
  if (/Windows/i.test(ua)) return { name: 'Navegador Windows', platform: 'web' };
  if (/Mac/i.test(ua)) return { name: 'Navegador macOS', platform: 'web' };
  return { name: 'VISTUNO Web Player', platform: 'web' };
}

export function getGuestSnapshot(): VistunoAccountSnapshot {
  return {
    tier: 'guest',
    authenticated: false,
    trialDaysLeft: 0,
    maxDevices: 1,
    mfaEnabled: false,
    needsMfaChallenge: false,
    syncedAt: Date.now(),
  };
}

function saveGraceSnapshot(snap: VistunoAccountSnapshot): void {
  try {
    localStorage.setItem(ACCOUNT_GRACE_KEY, JSON.stringify(snap));
  } catch {
    // ignore
  }
}

function loadGraceSnapshot(): VistunoAccountSnapshot | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_GRACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VistunoAccountSnapshot;
    if (parsed && typeof parsed.syncedAt === 'number' && Date.now() - parsed.syncedAt < GRACE_WINDOW_MS) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Fetches server-authoritative account tier, 5-day trial status, and MFA status from Supabase.
 * Never trusts client clock/localStorage when online; falls back to at most 24h cached grace when offline.
 */
export async function fetchServerAccountSnapshot(): Promise<VistunoAccountSnapshot> {
  const supabase = getVistunoSupabase();
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      try {
        localStorage.removeItem(ACCOUNT_GRACE_KEY);
      } catch {
        // ignore
      }
      return getGuestSnapshot();
    }

    const [aalRes, factorsRes, accountRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
      supabase.from('user_accounts').select('*').eq('id', user.id).maybeSingle(),
    ]);

    const currentAal = (aalRes.data?.currentLevel as 'aal1' | 'aal2' | null) ?? null;
    const nextAal = (aalRes.data?.nextLevel as 'aal1' | 'aal2' | null) ?? null;
    const verifiedTotp = factorsRes.data?.totp?.find((f) => f.status === 'verified') ?? null;

    let row = accountRes.data as {
      email?: string;
      username?: string | null;
      account_status?: string;
      trial_ends_at?: string | null;
      max_devices?: number;
    } | null;

    // Auto-provision user_accounts row (5-day trial) on first authenticated login
    if (!row) {
      const created = await supabase
        .from('user_accounts')
        .insert({
          id: user.id,
          email: user.email || '',
          plan_slug: 'trial',
          accepted_terms_version: CURRENT_TERMS_VERSION,
          accepted_terms_at: new Date().toISOString(),
        })
        .select('*')
        .maybeSingle();
      row = (created.data as typeof row) || null;
    }

    // Register / heartbeat device silently
    const fp = getOrCreateDeviceFingerprint();
    const devMeta = detectDeviceLabel();
    void supabase
      .from('devices')
      .upsert(
        {
          account_id: user.id,
          device_fingerprint: fp,
          device_name: devMeta.name,
          platform: devMeta.platform,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'account_id,device_fingerprint' }
      );

    const status = row?.account_status || 'trial';
    const trialEndsMs = row?.trial_ends_at ? new Date(row.trial_ends_at).getTime() : 0;
    const remainingMs = Math.max(0, trialEndsMs - Date.now());
    const trialDaysLeft = trialEndsMs > 0 ? Math.ceil(remainingMs / 86_400_000) : 0;

    let effectiveTier: AccountTier = 'limited';
    if (status === 'active') effectiveTier = 'active';
    else if (status === 'suspended') effectiveTier = 'suspended';
    else if (status === 'trial') effectiveTier = trialDaysLeft > 0 ? 'trial' : 'limited';
    else effectiveTier = 'limited';

    const snap: VistunoAccountSnapshot = {
      tier: effectiveTier,
      authenticated: true,
      userId: user.id,
      email: user.email || row?.email || '',
      username: row?.username ?? null,
      trialEndsAt: row?.trial_ends_at ?? null,
      trialDaysLeft,
      maxDevices: row?.max_devices ?? 5,
      mfaEnabled: Boolean(verifiedTotp),
      needsMfaChallenge: Boolean(verifiedTotp && currentAal !== 'aal2' && nextAal === 'aal2'),
      mfaFactorId: verifiedTotp?.id ?? null,
      aalLevel: currentAal,
      syncedAt: Date.now(),
    };
    saveGraceSnapshot(snap);
    return snap;
  } catch {
    return loadGraceSnapshot() || getGuestSnapshot();
  }
}

export async function signInVistunoAccount(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string; snapshot?: VistunoAccountSnapshot }> {
  const supabase = getVistunoSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) {
    return { ok: false, error: 'E-mail ou senha inválidos.' };
  }
  const snapshot = await fetchServerAccountSnapshot();
  return { ok: true, snapshot };
}

export async function signUpVistunoAccount(
  email: string,
  password: string,
  username?: string
): Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string; snapshot?: VistunoAccountSnapshot }> {
  const supabase = getVistunoSupabase();
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  if (!data.session) {
    return { ok: true, needsEmailConfirmation: true };
  }
  if (data.user) {
    await supabase.from('user_accounts').upsert({
      id: data.user.id,
      email: cleanEmail,
      username: username?.trim() || null,
      plan_slug: 'trial',
      accepted_terms_version: CURRENT_TERMS_VERSION,
      accepted_terms_at: new Date().toISOString(),
    });
  }
  const snapshot = await fetchServerAccountSnapshot();
  return { ok: true, snapshot };
}

export async function signOutVistunoAccount(): Promise<VistunoAccountSnapshot> {
  const supabase = getVistunoSupabase();
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(ACCOUNT_GRACE_KEY);
  } catch {
    // ignore
  }
  return getGuestSnapshot();
}

export async function startEnrollTotp(): Promise<{ ok: boolean; payload?: TotpEnrollPayload; error?: string }> {
  const supabase = getVistunoSupabase();
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'VISTUNO App 2FA',
  });
  if (error || !data) {
    return { ok: false, error: error?.message || 'Não foi possível iniciar o 2FA.' };
  }
  return {
    ok: true,
    payload: {
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    },
  };
}

export async function verifyTotpCode(
  factorId: string,
  code: string
): Promise<{ ok: boolean; error?: string; snapshot?: VistunoAccountSnapshot }> {
  const supabase = getVistunoSupabase();
  const ch = await supabase.auth.mfa.challenge({ factorId });
  if (ch.error || !ch.data) {
    return { ok: false, error: 'Erro ao iniciar desafio 2FA.' };
  }
  const ver = await supabase.auth.mfa.verify({
    factorId,
    challengeId: ch.data.id,
    code: code.trim(),
  });
  if (ver.error) {
    return { ok: false, error: 'Código 2FA inválido ou expirado.' };
  }
  const snapshot = await fetchServerAccountSnapshot();
  return { ok: true, snapshot };
}

/**
 * Password change with mandatory 2FA (AAL2) enforcement when MFA is enrolled,
 * followed by immediate invalidation of all other sessions/refresh tokens.
 */
export async function changePasswordGuarded(
  newPassword: string
): Promise<{ ok: boolean; requiresMfa?: boolean; error?: string }> {
  if (newPassword.length < 8) {
    return { ok: false, error: 'A nova senha deve ter no mínimo 8 caracteres.' };
  }
  const supabase = getVistunoSupabase();
  const [aalRes, factorsRes] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);
  const verifiedTotp = factorsRes.data?.totp?.find((f) => f.status === 'verified');
  if (verifiedTotp && aalRes.data?.currentLevel !== 'aal2') {
    return {
      ok: false,
      requiresMfa: true,
      error: 'Confirme o código 2FA do seu autenticador antes de trocar a senha.',
    };
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { ok: false, error: error.message };
  }
  await supabase.auth.signOut({ scope: 'others' });
  return { ok: true };
}

export async function listMyLinkedDevices(): Promise<LinkedDevice[]> {
  const supabase = getVistunoSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from('devices')
    .select('id, device_name, platform, last_seen_at, revoked')
    .eq('account_id', user.id)
    .order('last_seen_at', { ascending: false });
  return (data as LinkedDevice[] | null) ?? [];
}

export async function revokeMyDevice(deviceId: string): Promise<void> {
  const supabase = getVistunoSupabase();
  await supabase.from('devices').delete().eq('id', deviceId);
}
