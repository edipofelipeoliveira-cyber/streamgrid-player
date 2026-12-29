import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Check,
  FilmSlate,
  GameController,
  HardDrives,
  House,
  Key,
  Keyboard,
  LockOpen,
  LockSimple,
  MonitorPlay,
  Palette,
  PencilSimple,
  Plus,
  ShieldCheck,
  Smiley,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Stack,
  Television,
  Trash,
  User,
  X,
} from '@phosphor-icons/react';
import {
  DEFAULT_USER_PREFERENCES,
  MAX_PROFILES,
  PLAYER_BUFFER_PRESETS,
  SKELETON_THEMES,
  type AccentId,
  type CategoryItem,
  type CustomThemePalette,
  type MetadataSettings,
  type ParentalConfig,
  type PlayerBufferMode,
  type PlaylistSource,
  type UserPreferences,
  type UserProfile,
} from '../types/media';
import { ProfileAvatar } from './ProfileAvatar';
import { clearMetadataCache, getMetadataCacheCount, testUserTmdbKey } from '../services/metadataEnricher';
import {
  getContrastForeground,
  getContrastRatio,
  hasCustomPaletteOverrides,
  resolveActivePalette,
} from '../utils/themeEngine';
import { configureSfx, playSfx } from '../utils/sfxEngine';
import {
  createBindingFromEvent,
  DEFAULT_REMOTE_CONFIG,
  loadRemoteControlConfig,
  REMOTE_ACTIONS_META,
  saveRemoteControlConfig,
  setRemoteCaptureMode,
  type RemoteActionId,
  type RemoteControlConfig,
} from '../config/remoteControl';

import type { AppLocale } from '../i18n/translations';
import type { VistunoAccountSnapshot } from '../services/vistunoAccount';
import { AccountSecuritySection } from './AccountSecuritySection';

export type SettingsTab = 'appearance' | 'parental' | 'home_meta' | 'catalogs' | 'remote' | 'playlists';

interface SettingsViewProps {
  activeTab: SettingsTab;
  tabDirection?: 'fwd' | 'back';
  onSelectTab: (tab: SettingsTab) => void;
  appLocale: AppLocale;
  onChangeAppLocale: (next: AppLocale) => void;
  accountSnapshot: VistunoAccountSnapshot;
  onAccountSnapshotChanged: (next: VistunoAccountSnapshot) => void;
  onOpenAuthModal: () => void;
  playlists: PlaylistSource[];
  activePlaylistId: string | null;
  syncingId: string | null;
  accent: AccentId;
  customPalette: Partial<CustomThemePalette> | null;
  groupDuplicates: boolean;
  activeProfile: UserProfile;
  profilesCount: number;
  profileName: string;
  hasParentalPin: boolean;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  hiddenByParentalCount: number;
  liveCategories: CategoryItem[];
  vodCategories: CategoryItem[];
  seriesCategories: CategoryItem[];
  userPrefs: UserPreferences;
  metadataSettings: MetadataSettings;
  onUpdateUserPrefs: (next: UserPreferences) => void;
  onUpdateMetadataSettings: (patch: Partial<MetadataSettings>) => void;
  onUpdateParentalConfig: (patch: Partial<ParentalConfig>) => void;
  onSetupOrChangePin: () => void;
  onClearParentalPin: () => void;
  onToggleParentalSessionLock: () => void;
  onChangeProfileName: (name: string) => void;
  onOpenProfileSwitcher: () => void;
  onOpenKidsMode: () => void;
  onChangeAccent: (accent: AccentId) => void;
  onUpdateCustomPalette: (patch: Partial<CustomThemePalette>) => void;
  onResetCustomPalette: () => void;
  onToggleGroupDuplicates: () => void;
  onSelectPlaylist: (id: string) => void;
  onEditPlaylist: (pl: PlaylistSource) => void;
  onRefreshPlaylist: (pl: PlaylistSource) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenAddModal: () => void;
  onBack?: () => void;
}

interface TvToggleRowProps {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const TvToggleRow: React.FC<TvToggleRowProps> = ({ title, description, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="w-full min-h-[46px] flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-[10px] bg-canvas hover:bg-elevated border border-white/10 hover:border-white/20 text-left transition cursor-pointer"
  >
    <div className="min-w-0">
      <p className="text-[12.5px] font-semibold text-ink leading-snug">{title}</p>
      {description && <p className="text-[11px] text-muted mt-0.5 leading-snug">{description}</p>}
    </div>
    <span
      aria-hidden="true"
      className={`relative w-10 h-5 rounded-full shrink-0 transition-colors ${
        checked ? 'bg-accent' : 'bg-surface border border-white/15'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform shadow ${
          checked ? 'translate-x-5 bg-accent-fg' : 'translate-x-0 bg-muted'
        }`}
      />
    </span>
  </button>
);

interface TvPillOption<T extends string | number> {
  value: T;
  label: string;
}

function TvPillGroup<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: TvPillOption<T>[];
  onChange: (val: T) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-1">
      <div className="min-w-0">
        <p className="text-[12.5px] font-semibold text-ink">{label}</p>
        {hint && <p className="text-[11px] text-muted mt-0.5">{hint}</p>}
      </div>
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`px-3 py-1.5 rounded-[8px] text-[11px] font-semibold border transition cursor-pointer ${
                active
                  ? 'bg-accent text-accent-fg border-transparent font-bold'
                  : 'bg-canvas hover:bg-elevated border-white/10 text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  activeTab: tab,
  tabDirection = 'fwd',
  onSelectTab: setTab,
  appLocale,
  onChangeAppLocale,
  accountSnapshot,
  onAccountSnapshotChanged,
  onOpenAuthModal,
  playlists,
  activePlaylistId,
  syncingId,
  accent,
  customPalette,
  groupDuplicates,
  activeProfile,
  profilesCount,
  profileName,
  hasParentalPin,
  parentalConfig,
  parentalUnlocked,
  hiddenByParentalCount,
  liveCategories,
  vodCategories,
  seriesCategories,
  userPrefs,
  metadataSettings,
  onUpdateUserPrefs,
  onUpdateMetadataSettings,
  onUpdateParentalConfig,
  onSetupOrChangePin,
  onClearParentalPin,
  onToggleParentalSessionLock,
  onChangeProfileName,
  onOpenProfileSwitcher,
  onOpenKidsMode,
  onChangeAccent,
  onUpdateCustomPalette,
  onResetCustomPalette,
  onToggleGroupDuplicates,
  onSelectPlaylist,
  onEditPlaylist,
  onRefreshPlaylist,
  onDeletePlaylist,
  onOpenAddModal,
}) => {
  const [catScope, setCatScope] = useState<'live' | 'vod' | 'series'>('live');
  const [catFilter, setCatFilter] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [cacheCount, setCacheCount] = useState(() => getMetadataCacheCount());
  const [confirmReset, setConfirmReset] = useState(false);
  const [tmdbTesting, setTmdbTesting] = useState(false);
  const [tmdbStatus, setTmdbStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [previewTick, setPreviewTick] = useState(0);

  // Universal Remote Control Standardization, Remapping & Live Tester state
  const [remoteConfig, setRemoteConfig] = useState<RemoteControlConfig>(() =>
    loadRemoteControlConfig()
  );
  const [capturingAction, setCapturingAction] = useState<RemoteActionId | null>(null);
  const [lastTelemetry, setLastTelemetry] = useState<{
    key: string;
    code: string;
    keyCode: number;
    label: string;
    action: string | null;
    kind: 'press' | 'longpress';
  } | null>(null);

  const updateRemoteConfig = (next: RemoteControlConfig) => {
    setRemoteConfig(next);
    saveRemoteControlConfig(next);
  };

  // Interactive "Aprender Botão" capture listener
  useEffect(() => {
    if (!capturingAction) {
      setRemoteCaptureMode(false);
      return;
    }
    setRemoteCaptureMode(true);
    const onCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      const binding = createBindingFromEvent(e);
      const next: RemoteControlConfig = {
        ...remoteConfig,
        customBindings: {
          ...remoteConfig.customBindings,
          [capturingAction]: binding,
        },
      };
      updateRemoteConfig(next);
      playSfx('select');
      setCapturingAction(null);
      setRemoteCaptureMode(false);
    };
    window.addEventListener('keydown', onCaptureKey, true);
    return () => {
      window.removeEventListener('keydown', onCaptureKey, true);
      setRemoteCaptureMode(false);
    };
  }, [capturingAction, remoteConfig]);

  // Live Remote / Keyboard Telemetry Listener (active when viewing Remote tab)
  useEffect(() => {
    if (tab !== 'remote') return;
    const onTelemetry = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          key: string;
          code: string;
          keyCode: number;
          label: string;
          action: string | null;
          kind: 'press' | 'longpress';
        }>
      ).detail;
      if (detail) setLastTelemetry(detail);
    };
    window.addEventListener('vistuno:remote-telemetry', onTelemetry);
    return () => window.removeEventListener('vistuno:remote-telemetry', onTelemetry);
  }, [tab]);

  const panelTransitionClass =
    userPrefs.pageTransition === 'zoom'
      ? 'vistuno-trans-zoom'
      : userPrefs.pageTransition === 'fade'
        ? 'vistuno-trans-fade'
        : tabDirection === 'back'
          ? 'vistuno-trans-slide-back'
          : 'vistuno-trans-slide-fwd';

  const scopedCategories = useMemo(() => {
    const raw =
      catScope === 'live' ? liveCategories : catScope === 'vod' ? vodCategories : seriesCategories;
    if (!catFilter.trim()) return raw;
    const q = catFilter.toLowerCase();
    return raw.filter((c) => c.name.toLowerCase().includes(q));
  }, [catScope, liveCategories, vodCategories, seriesCategories, catFilter]);

  const toggleBlockedCategory = (catId: string) => {
    const exists = parentalConfig.blockedCategoryIds.includes(catId);
    const next = exists
      ? parentalConfig.blockedCategoryIds.filter((id) => id !== catId)
      : [...parentalConfig.blockedCategoryIds, catId];
    onUpdateParentalConfig({ blockedCategoryIds: next });
  };

  const addBlockedKeyword = () => {
    const clean = keywordInput.trim();
    if (!clean) return;
    if (parentalConfig.blockedKeywords.includes(clean)) {
      setKeywordInput('');
      return;
    }
    onUpdateParentalConfig({ blockedKeywords: [...parentalConfig.blockedKeywords, clean] });
    setKeywordInput('');
  };

  const removeBlockedKeyword = (kw: string) => {
    onUpdateParentalConfig({
      blockedKeywords: parentalConfig.blockedKeywords.filter((k) => k !== kw),
    });
  };

  const navItems: {
    id: SettingsTab;
    label: string;
    shortLabel: string;
    description: string;
    icon: (active: boolean) => React.ReactNode;
    statusDot?: 'accent' | 'live' | null;
  }[] = [
    {
      id: 'appearance',
      label: 'Perfil & Visual',
      shortLabel: 'Visual',
      description: 'Perfis isolados, barra flutuante, temas prontos e cores personalizadas.',
      icon: (active) => <Palette size={17} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'parental',
      label: 'Controle Parental',
      shortLabel: 'Parental',
      description: 'PIN mestre, bloqueios +18/Terror, categorias travadas e VISTUNO KIDS.',
      icon: (active) => <ShieldCheck size={17} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
      statusDot: parentalConfig.enabled ? (parentalUnlocked ? 'live' : 'accent') : null,
    },
    {
      id: 'home_meta',
      label: 'Início & Artes HD',
      shortLabel: 'Início',
      description: 'Carrossel Full-Bleed e enriquecimento de banners 16:9 e sinopses.',
      icon: (active) => <Sparkle size={17} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'catalogs',
      label: 'TV, Filmes & Séries',
      shortLabel: 'Catálogos',
      description: 'Guia EPG, qualidade preferida do sinal, agrupamento e ordenação.',
      icon: (active) => <Television size={17} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'remote',
      label: 'Controle Remoto',
      shortLabel: 'Controle',
      description: 'Padronização multi-TV, Clique e Segure OK/Enter, mapeamento de botões e testador.',
      icon: (active) => <GameController size={17} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'playlists',
      label: 'Minhas Playlists',
      shortLabel: 'Listas',
      description: 'Gerencie suas conexões Xtream Codes e M3U ou adicione novas listas.',
      icon: (active) => <HardDrives size={17} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
  ];

  const activeNavMeta = navItems.find((i) => i.id === tab) || navItems[0];

  return (
    <div data-tv-zone="content" className="flex-1 flex flex-col min-h-0 overflow-hidden bg-canvas text-ink">
      {/* MOBILE FLOATING CATEGORY STRIP (< md — on Desktop/TV the sub-menu unfolds directly from inside the main floating dock) */}
      <div className="md:hidden shrink-0 px-3 pt-2.5 pb-1">
        <div className="rounded-[14px] bg-surface border border-white/10 p-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-[11px] font-semibold transition cursor-pointer ${
                  active ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {item.icon(active)}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SINGLE-COLUMN FOCUSED TV SETTINGS VIEWPORT (One stacked card below the other) */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 sm:py-5">
        <div key={tab} className={`max-w-3xl mx-auto space-y-4 pb-12 ${panelTransitionClass}`}>
          {/* Compact Category Header */}
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/10">
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-ink flex items-center gap-2">
                {activeNavMeta.icon(true)}
                <span>{activeNavMeta.label}</span>
              </h2>
              <p className="text-[11.5px] text-muted mt-0.5">{activeNavMeta.description}</p>
            </div>

            <button
              type="button"
              onClick={onOpenAddModal}
              className="md:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-accent text-accent-fg text-[11px] font-bold cursor-pointer shrink-0"
            >
              <Plus size={13} weight="bold" />
              Lista
            </button>
          </div>

          {/* ============================================================== */}
          {/* SECTION 1: PROFILE, FLOATING DOCK & COLOR STUDIO               */}
          {/* ============================================================== */}
          {tab === 'appearance' && (
            <div className="space-y-4">
              {/* Language (10 idioms) + Account / 2FA / Terms / Deletion */}
              <AccountSecuritySection
                locale={appLocale}
                onChangeLocale={onChangeAppLocale}
                account={accountSnapshot}
                onAccountChanged={onAccountSnapshotChanged}
                onOpenAuthModal={onOpenAuthModal}
              />

              {/* Active Profile */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProfileAvatar
                      avatarId={activeProfile.avatarId}
                      customImageUrl={activeProfile.customAvatarDataUrl}
                      name={activeProfile.name}
                      size="sm"
                      showSlotHint={true}
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-1.5">
                        <User size={14} weight="regular" className="text-accent" />
                        Perfil Ativo ({profilesCount}/{MAX_PROFILES})
                      </h3>
                      <p className="text-[11px] text-muted mt-0.5">
                        Favoritos, histórico, tema e preferências são isolados por perfil.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenProfileSwitcher}
                    className="px-3.5 py-2 rounded-[8px] bg-accent text-accent-fg text-xs font-bold hover:brightness-105 transition cursor-pointer shrink-0"
                  >
                    Trocar / Gerenciar Perfis
                  </button>
                </div>

                <div className="pt-2.5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-medium text-muted">Nome deste perfil</label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => onChangeProfileName(e.target.value)}
                    placeholder="Ex.: Sala, Família..."
                    className="w-full sm:w-64 px-3 py-1.5 rounded-[8px] bg-canvas border border-white/10 text-xs text-ink placeholder-muted"
                  />
                </div>
              </section>

              {/* Floating Navigation Dock Position */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <div>
                  <h3 className="font-display text-[13px] font-semibold text-ink">
                    Posição da Barra Flutuante (TV / Desktop)
                  </h3>
                  <p className="text-[11px] text-muted mt-0.5">
                    Define onde a barra principal e o menu sequencial aparecem.
                  </p>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onUpdateUserPrefs({ ...userPrefs, navLayout: 'side' })}
                    className={`w-full p-3 rounded-[10px] border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                      userPrefs.navLayout === 'side'
                        ? 'bg-elevated border-accent'
                        : 'bg-canvas border-white/10 hover:bg-elevated'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-8 rounded-[6px] bg-surface border border-white/10 p-1 flex items-center gap-1 shrink-0">
                        <div className="w-2 h-full rounded-[3px] bg-accent" />
                        <div className="w-3 h-full rounded-[3px] bg-accent/35" />
                        <div className="flex-1 h-full rounded-[3px] bg-white/[0.06]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">Lateral Flutuante</p>
                        <p className="text-[11px] text-muted">Barra vertical arredondada à esquerda.</p>
                      </div>
                    </div>
                    {userPrefs.navLayout === 'side' && <Check size={15} weight="bold" className="text-accent shrink-0" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateUserPrefs({ ...userPrefs, navLayout: 'top' })}
                    className={`w-full p-3 rounded-[10px] border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                      userPrefs.navLayout === 'top'
                        ? 'bg-elevated border-accent'
                        : 'bg-canvas border-white/10 hover:bg-elevated'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-8 rounded-[6px] bg-surface border border-white/10 p-1 flex flex-col gap-1 shrink-0">
                        <div className="w-full h-1.5 rounded-[2px] bg-accent" />
                        <div className="w-full h-1.5 rounded-[2px] bg-accent/35" />
                        <div className="flex-1 w-full rounded-[2px] bg-white/[0.06]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">Topo Flutuante</p>
                        <p className="text-[11px] text-muted">Barra horizontal arredondada na parte superior.</p>
                      </div>
                    </div>
                    {userPrefs.navLayout === 'top' && <Check size={15} weight="bold" className="text-accent shrink-0" />}
                  </button>
                </div>
              </section>

              {/* Page Transition Animation Selector (3 distinct Smart TV animations) */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[13px] font-semibold text-ink">
                      Animação de Transição entre Menus
                    </h3>
                    <p className="text-[11px] text-muted mt-0.5">
                      Aplicada ao alternar entre Início, TV, Filmes, Séries, Lista, Kids, Multi e Configurações.
                    </p>
                  </div>
                </div>

                {/* Live Transition Demo Strip */}
                <div className="rounded-[10px] bg-canvas border border-white/10 px-3.5 py-2.5 overflow-hidden">
                  <div
                    key={`${userPrefs.pageTransition}-${previewTick}`}
                    className={`flex items-center justify-between gap-3 ${
                      userPrefs.pageTransition === 'zoom'
                        ? 'vistuno-trans-zoom'
                        : userPrefs.pageTransition === 'fade'
                          ? 'vistuno-trans-fade'
                          : 'vistuno-trans-slide-fwd'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
                      <span className="text-xs font-semibold text-ink truncate">
                        Prévia ativa:{' '}
                        {userPrefs.pageTransition === 'slide'
                          ? 'Deslizar Direcional'
                          : userPrefs.pageTransition === 'zoom'
                            ? 'Zoom Cinema'
                            : 'Dissolver Suave'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewTick((t) => t + 1)}
                      className="px-2.5 py-1 rounded-[7px] bg-elevated hover:bg-elevated/80 border border-white/10 text-[10.5px] font-semibold text-accent cursor-pointer shrink-0"
                    >
                      Rever animação
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      {
                        id: 'slide',
                        label: 'Deslizar Direcional',
                        desc: 'A tela desliza suavemente na direção do menu escolhido (estilo Google TV / tvOS).',
                      },
                      {
                        id: 'zoom',
                        label: 'Zoom Cinema',
                        desc: 'A nova tela emerge com profundidade suave em foco (estilo streaming premium).',
                      },
                      {
                        id: 'fade',
                        label: 'Dissolver Suave',
                        desc: 'Transição editorial com dissolução e desfoque sutil entre as páginas.',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = userPrefs.pageTransition === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onUpdateUserPrefs({ ...userPrefs, pageTransition: opt.id });
                          setPreviewTick((t) => t + 1);
                        }}
                        className={`w-full p-3 rounded-[10px] border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                          active
                            ? 'bg-elevated border-accent'
                            : 'bg-canvas border-white/10 hover:bg-elevated'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink">{opt.label}</p>
                          <p className="text-[11px] text-muted mt-0.5">{opt.desc}</p>
                        </div>
                        {active && <Check size={15} weight="bold" className="text-accent shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2 border-t border-white/10">
                  <TvPillGroup
                    label="Duração da animação"
                    hint="Escolha a velocidade de transição entre as telas."
                    value={userPrefs.pageTransitionDurationMs}
                    options={[
                      { value: 550, label: '0,55s (Padrão)' },
                      { value: 750, label: '0,75s (Suave)' },
                      { value: 1000, label: '1,0s (Imersiva)' },
                    ]}
                    onChange={(pageTransitionDurationMs) => {
                      onUpdateUserPrefs({ ...userPrefs, pageTransitionDurationMs });
                      setPreviewTick((t) => t + 1);
                    }}
                  />
                </div>
              </section>

              {/* UI SFX / Tactile Navigation Audio */}
              <section className="vistuno-card-surface rounded-[14px] bg-surface border border-white/[0.08] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-2">
                      {userPrefs.sfxEnabled ? (
                        <SpeakerHigh size={15} weight="fill" className="text-accent" />
                      ) : (
                        <SpeakerSlash size={15} weight="regular" className="text-muted" />
                      )}
                      Sons de Navegação (SFX)
                    </h3>
                    <p className="text-[11px] text-muted mt-0.5">
                      Efeitos táteis sutis ao navegar pelos menus, confirmar seleção e abrir o VISTUNO KIDS.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={userPrefs.sfxEnabled}
                    data-sfx="none"
                    onClick={() => {
                      const nextEnabled = !userPrefs.sfxEnabled;
                      configureSfx(nextEnabled, userPrefs.sfxVolume, userPrefs.sfxProfile);
                      onUpdateUserPrefs({ ...userPrefs, sfxEnabled: nextEnabled });
                      if (nextEnabled) playSfx('toggleOn', true);
                    }}
                    className={`relative w-11 h-6 rounded-full shrink-0 transition-colors cursor-pointer ${
                      userPrefs.sfxEnabled ? 'bg-accent' : 'bg-elevated border border-white/15'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform shadow ${
                        userPrefs.sfxEnabled ? 'translate-x-5 bg-accent-fg' : 'translate-x-0 bg-muted'
                      }`}
                    />
                  </button>
                </div>

                {userPrefs.sfxEnabled && (
                  <>
                    <div className="pt-2 border-t border-white/[0.07] space-y-2">
                      <div>
                        <p className="text-[12.5px] font-semibold text-ink">Perfil de som (4 estilos)</p>
                        <p className="text-[11px] text-muted mt-0.5">
                          Escolha a assinatura acústica da navegação — toque para ouvir na hora.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(
                          [
                            {
                              id: 'vistuno',
                              label: 'Vistuno Clássico',
                              desc: 'Toque orgânico de vidro e madeira suave (estilo tvOS).',
                            },
                            {
                              id: 'cinema',
                              label: 'Cinema OLED',
                              desc: 'Subgrave aveludado e profundo de sala de cinema.',
                            },
                            {
                              id: 'crystal',
                              label: 'Cristal Studio',
                              desc: 'Harmônicos cristalinos, leves e arejados.',
                            },
                            {
                              id: 'retro',
                              label: 'TV Retrô',
                              desc: 'Cliques táteis rápidos e tons limpos nostálgicos.',
                            },
                          ] as const
                        ).map((prof) => {
                          const active = (userPrefs.sfxProfile || 'vistuno') === prof.id;
                          return (
                            <button
                              key={prof.id}
                              type="button"
                              data-sfx="none"
                              onClick={() => {
                                configureSfx(true, userPrefs.sfxVolume, prof.id);
                                onUpdateUserPrefs({ ...userPrefs, sfxProfile: prof.id });
                                playSfx('select', true);
                              }}
                              className={`p-3 rounded-[10px] border text-left transition cursor-pointer flex items-center justify-between gap-2.5 ${
                                active
                                  ? 'bg-elevated border-accent'
                                  : 'bg-canvas border-white/10 hover:bg-elevated'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink">{prof.label}</p>
                                <p className="text-[10.5px] text-muted mt-0.5 leading-snug">{prof.desc}</p>
                              </div>
                              {active && <Check size={14} weight="bold" className="text-accent shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.07]">
                      <TvPillGroup
                        label="Volume dos efeitos"
                        hint="Ajuste a intensidade dos sons de navegação."
                        value={userPrefs.sfxVolume}
                        options={[
                          { value: 'soft', label: 'Suave' },
                          { value: 'medium', label: 'Médio' },
                          { value: 'crisp', label: 'Nítido' },
                        ]}
                        onChange={(sfxVolume) => {
                          configureSfx(true, sfxVolume, userPrefs.sfxProfile);
                          onUpdateUserPrefs({ ...userPrefs, sfxVolume });
                          playSfx('select', true);
                        }}
                      />
                    </div>

                    <div className="pt-2 border-t border-white/[0.07] flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-muted mr-1">Testar sons:</span>
                      {(
                        [
                          { id: 'focus', label: 'Foco TV' },
                          { id: 'nav', label: 'Menu' },
                          { id: 'select', label: 'Confirmar' },
                          { id: 'back', label: 'Voltar' },
                          { id: 'kidsEnter', label: 'Entrada Kids' },
                        ] as const
                      ).map((demo) => (
                        <button
                          key={demo.id}
                          type="button"
                          data-sfx="none"
                          onClick={() => playSfx(demo.id, true)}
                          className="px-2.5 py-1.5 rounded-[8px] bg-canvas hover:bg-elevated border border-white/[0.09] text-[11px] font-semibold text-ink hover:text-accent transition cursor-pointer"
                        >
                          {demo.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </section>
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-2">
                      <Palette size={15} weight="regular" className="text-accent" />
                      Temas Prontos
                      {hasCustomPaletteOverrides(accent, customPalette) && (
                        <span className="px-1.5 py-0.5 rounded-[4px] bg-accent/15 text-accent text-[10px] font-bold uppercase">
                          Personalizado
                        </span>
                      )}
                    </h3>
                    <p className="text-[11px] text-muted mt-0.5">
                      Escolha uma paleta pronta para aplicar em todo o aplicativo.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {SKELETON_THEMES.map((theme) => {
                    const selected = theme.id === accent;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onChangeAccent(theme.id)}
                        className={`w-full px-3.5 py-2.5 rounded-[10px] border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                          selected
                            ? 'bg-elevated border-accent'
                            : 'bg-canvas border-white/10 hover:bg-elevated'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2.5 min-w-0">
                          <span className="font-display text-xs font-semibold text-ink truncate">{theme.label}</span>
                          <span className="hidden sm:inline text-muted/40">•</span>
                          <span className="text-[11px] text-muted truncate">{theme.tagline}</span>
                        </div>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="flex items-center -space-x-1">
                            {theme.swatches.map((hex, i) => (
                              <span
                                key={i}
                                className="w-3.5 h-3.5 rounded-full border border-black/50"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                          {selected && <Check size={14} weight="bold" className="text-accent" />}
                        </span>
                      </button>
                    );
                  })}

                  {/* Dynamic "Personalizado" theme row — appears automatically when user customizes any color */}
                  {hasCustomPaletteOverrides(accent, customPalette) && (() => {
                    const customPreview = resolveActivePalette('custom', customPalette);
                    const selected = accent === 'custom';
                    const swatches = [
                      customPreview.accentPrimary,
                      customPreview.bgSurface,
                      customPreview.bgCanvas,
                    ];
                    return (
                      <button
                        type="button"
                        onClick={() => onChangeAccent('custom')}
                        className={`w-full px-3.5 py-2.5 rounded-[10px] border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                          selected
                            ? 'bg-elevated border-accent'
                            : 'bg-canvas border-white/10 hover:bg-elevated'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2.5 min-w-0">
                          <span className="font-display text-xs font-semibold text-ink truncate">Personalizado</span>
                          <span className="hidden sm:inline text-muted/40">•</span>
                          <span className="text-[11px] text-muted truncate">Suas cores escolhidas</span>
                        </div>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="flex items-center -space-x-1">
                            {swatches.map((hex, i) => (
                              <span
                                key={i}
                                className="w-3.5 h-3.5 rounded-full border border-black/50"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                          {selected && <Check size={14} weight="bold" className="text-accent" />}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </section>

              {/* Custom Color Studio — Clean Single-Column Stack (1 row per area!) */}
              {(() => {
                const activePalette = resolveActivePalette(accent, customPalette);
                const isCustomized = hasCustomPaletteOverrides(accent, customPalette);
                const contrastOk = getContrastRatio(activePalette.bgCanvas, activePalette.textPrimary) >= 4.5;
                const previewBtnFg = getContrastForeground(activePalette.accentPrimary);

                const colorControls: {
                  key: keyof CustomThemePalette;
                  label: string;
                  desc: string;
                  presets: string[];
                }[] = [
                  {
                    key: 'accentPrimary',
                    label: 'Cor de Destaque Principal',
                    desc: 'Botões principais, borda de foco e aba ativa.',
                    presets: ['#25DCC3', '#477CF5', '#E5484D', '#F59E0B', '#A855F7', '#10B981', '#EC4899'],
                  },
                  {
                    key: 'bgCanvas',
                    label: 'Fundo Principal (Canvas)',
                    desc: 'Fundo geral das telas.',
                    presets: ['#080D16', '#000000', '#0D0B08', '#060E0C', '#0E0F17', '#111827', '#18181B'],
                  },
                  {
                    key: 'bgSurface',
                    label: 'Menu Flutuante, Barras e Painéis',
                    desc: 'Barras flutuantes, cabeçalhos e modais.',
                    presets: ['#101827', '#0B0F17', '#150D11', '#0C1A16', '#181825', '#1F2937', '#27272A'],
                  },
                  {
                    key: 'bgElevated',
                    label: 'Cards, Campos e Botões Secundários',
                    desc: 'Botão Minha Lista, busca e seletores.',
                    presets: ['#172235', '#151C2A', '#22151B', '#142822', '#232538', '#334155', '#3F3F46'],
                  },
                  {
                    key: 'textPrimary',
                    label: 'Texto Principal',
                    desc: 'Títulos de filmes, séries e canais.',
                    presets: ['#F4F7FB', '#FFFFFF', '#E2E8F0', '#FAF5EE', '#CDD6F4', '#FEF08A'],
                  },
                  {
                    key: 'textSecondary',
                    label: 'Texto Secundário',
                    desc: 'Metadados como ano, categoria e duração.',
                    presets: ['#8996A8', '#94A3B8', '#A1A1AA', '#9399B2', '#A39686', '#8AA19B'],
                  },
                  {
                    key: 'accentLive',
                    label: 'Indicador Ao Vivo & Alertas',
                    desc: 'Selo AO VIVO, favoritos e avisos.',
                    presets: ['#E5484D', '#EF4444', '#F43F5E', '#FB7185', '#F97316', '#22C55E'],
                  },
                ];

                return (
                  <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-[13px] font-semibold text-ink">
                          Personalizar Cores por Área
                        </h3>
                        <p className="text-[11px] text-muted mt-0.5">
                          Cada ajuste aplica instantaneamente em toda a interface.
                        </p>
                      </div>
                      {isCustomized && (
                        <button
                          type="button"
                          onClick={onResetCustomPalette}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-[11px] font-semibold text-ink cursor-pointer"
                        >
                          <ArrowClockwise size={12} weight="bold" />
                          Remover personalizado
                        </button>
                      )}
                    </div>

                    {/* Compact Live Preview */}
                    <div
                      className="rounded-[10px] border border-white/15 overflow-hidden flex items-center justify-between gap-3 px-4 py-3"
                      style={{ backgroundColor: activePalette.bgCanvas }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: activePalette.bgSurface, border: '1px solid rgba(255,255,255,0.1)' }}
                        >
                          <House size={15} weight="fill" style={{ color: activePalette.accentPrimary }} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold uppercase text-white"
                              style={{ backgroundColor: activePalette.accentLive }}
                            >
                              AO VIVO
                            </span>
                            <span className="font-display text-xs font-bold truncate" style={{ color: activePalette.textPrimary }}>
                              Pré-visualização do tema
                            </span>
                          </div>
                          <p className="text-[10px] truncate mt-0.5" style={{ color: activePalette.textSecondary }}>
                            2026 • 4K UHD • Seu catálogo
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className="px-2.5 py-1 rounded-[6px] text-[11px] font-bold"
                          style={{ backgroundColor: activePalette.accentPrimary, color: previewBtnFg }}
                        >
                          ▶ Assistir
                        </span>
                        <span
                          className="hidden sm:inline-block px-2.5 py-1 rounded-[6px] text-[11px] font-semibold border border-white/10"
                          style={{ backgroundColor: activePalette.bgElevated, color: activePalette.textPrimary }}
                        >
                          + Lista
                        </span>
                      </div>
                    </div>

                    {!contrastOk && (
                      <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-[8px] px-3 py-2">
                        Contraste baixo entre <strong>Fundo Principal</strong> e <strong>Texto Principal</strong>. Prefira cores com mais contraste para leitura na TV.
                      </p>
                    )}

                    {/* Stacked Single-Column Color Rows */}
                    <div className="space-y-2">
                      {colorControls.map((ctrl) => {
                        const val = activePalette[ctrl.key];
                        return (
                          <div
                            key={ctrl.key}
                            className="px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-ink">{ctrl.label}</p>
                              <p className="text-[10.5px] text-muted">{ctrl.desc}</p>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                              <div className="flex items-center gap-1.5">
                                {ctrl.presets.map((hex) => {
                                  const isHit = val.toUpperCase() === hex.toUpperCase();
                                  return (
                                    <button
                                      key={hex}
                                      type="button"
                                      title={hex}
                                      onClick={() => onUpdateCustomPalette({ [ctrl.key]: hex })}
                                      className={`w-4 h-4 rounded-full border transition cursor-pointer ${
                                        isHit ? 'scale-115 border-white ring-2 ring-accent/70' : 'border-white/25 hover:scale-110'
                                      }`}
                                      style={{ backgroundColor: hex }}
                                    />
                                  );
                                })}
                              </div>

                              <label className="cursor-pointer flex items-center gap-1.5 px-2 py-1 rounded-[7px] bg-elevated border border-white/10">
                                <input
                                  type="color"
                                  value={val}
                                  onChange={(e) => onUpdateCustomPalette({ [ctrl.key]: e.target.value.toUpperCase() })}
                                  aria-label={ctrl.label}
                                  className="w-5 h-5 rounded-[4px] border-0 bg-transparent cursor-pointer p-0"
                                />
                                <span className="text-[10.5px] font-mono text-ink uppercase">{val}</span>
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* Reset Preferences */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-[13px] font-semibold text-ink">Restaurar preferências deste perfil</h3>
                  <p className="text-[11px] text-muted mt-0.5">
                    Restaura posição da barra, ordem da Home e visualização (mantém playlists e favoritos).
                  </p>
                </div>
                {confirmReset ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateUserPrefs(DEFAULT_USER_PREFERENCES);
                        setConfirmReset(false);
                      }}
                      className="px-3.5 py-1.5 rounded-[8px] bg-live text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-3 py-1.5 rounded-[8px] bg-elevated border border-white/10 text-xs text-ink cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="px-3.5 py-1.5 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Restaurar padrões
                  </button>
                )}
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 2: GLOBAL PARENTAL CONTROL (Single-Column Stack)       */}
          {/* ============================================================== */}
          {tab === 'parental' && (
            <div className="space-y-4">
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <TvToggleRow
                  title="Controle Parental Global (App Inteiro)"
                  description="Protege TV ao Vivo, Filmes, Séries, Busca, Início, Configurações e Modo Infantil com um PIN de 4 dígitos."
                  checked={parentalConfig.enabled}
                  onChange={(enabled) => onUpdateParentalConfig({ enabled })}
                />

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={onSetupOrChangePin}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                  >
                    <Key size={14} weight="bold" />
                    {hasParentalPin ? 'Alterar PIN (4 dígitos)' : 'Criar PIN Mestre'}
                  </button>

                  {hasParentalPin && (
                    <>
                      <button
                        type="button"
                        onClick={onToggleParentalSessionLock}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                      >
                        {parentalUnlocked ? (
                          <>
                            <LockSimple size={14} weight="fill" className="text-accent" />
                            Trancar sessão
                          </>
                        ) : (
                          <>
                            <LockOpen size={14} weight="regular" />
                            Desbloquear sessão
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={onClearParentalPin}
                        className="px-3 py-2 rounded-[8px] bg-transparent hover:bg-live/15 border border-white/10 text-xs font-medium text-live cursor-pointer"
                      >
                        Remover PIN
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={onOpenKidsMode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer ml-auto"
                  >
                    <Smiley size={14} weight="fill" className="text-accent" />
                    Abrir VISTUNO KIDS
                  </button>
                </div>

                {hiddenByParentalCount > 0 && (
                  <p className="text-[11px] text-accent tabular-nums">
                    {hiddenByParentalCount} itens restritos estão ocultos no catálogo neste momento.
                  </p>
                )}
              </section>

              {/* Filtros Automáticos — Stacked Single Column */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-2">
                <h3 className="font-display text-[13px] font-semibold text-ink mb-1">Filtros Automáticos</h3>

                <TvToggleRow
                  title="Bloquear Adulto (+18 / XXX)"
                  description="Detecta categorias e títulos adultos em TV, Filmes, Séries e Busca."
                  checked={parentalConfig.blockAdult}
                  onChange={(blockAdult) => onUpdateParentalConfig({ blockAdult })}
                />

                <TvToggleRow
                  title="Bloquear Terror / Horror"
                  description="Restringe categorias e filmes marcados como Terror ou Horror."
                  checked={parentalConfig.blockHorror}
                  onChange={(blockHorror) => onUpdateParentalConfig({ blockHorror })}
                />

                <TvToggleRow
                  title="Proteger Configurações com PIN"
                  description="Exige o PIN mestre para abrir Configurações ou alterar playlists."
                  checked={parentalConfig.protectSettings}
                  onChange={(protectSettings) => onUpdateParentalConfig({ protectSettings })}
                />
              </section>

              {/* Comportamento do Bloqueio + Palavras-chave — Stacked Directly Below */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-4">
                <TvPillGroup
                  label="Comportamento do Bloqueio"
                  hint="Define o que acontece quando um item restrito aparece na navegação."
                  value={parentalConfig.mode}
                  options={[
                    { value: 'pin', label: 'Exigir PIN ao abrir' },
                    { value: 'hide', label: 'Ocultar completamente' },
                  ]}
                  onChange={(mode) => onUpdateParentalConfig({ mode })}
                />

                <div className="pt-3 border-t border-white/10 space-y-2">
                  <h3 className="font-display text-[12.5px] font-semibold text-ink">Palavras-chave bloqueadas extras</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={keywordInput}
                      onChange={(e) => setKeywordInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addBlockedKeyword()}
                      placeholder="Ex.: UFC, novela, aposta..."
                      className="flex-1 px-3 py-2 rounded-[8px] bg-canvas border border-white/10 text-xs text-ink placeholder-muted"
                    />
                    <button
                      type="button"
                      onClick={addBlockedKeyword}
                      className="px-3.5 py-2 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>
                  {parentalConfig.blockedKeywords.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {parentalConfig.blockedKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-elevated border border-white/10 text-[11px] text-ink"
                        >
                          {kw}
                          <button
                            type="button"
                            onClick={() => removeBlockedKeyword(kw)}
                            className="text-muted hover:text-live cursor-pointer"
                          >
                            <X size={11} weight="bold" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Categorias Específicas — Stacked Below */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[13px] font-semibold text-ink">
                      Bloquear Categorias Específicas ({parentalConfig.blockedCategoryIds.length} marcadas)
                    </h3>
                    <p className="text-[11px] text-muted">
                      Escolha pastas da playlist para travar com o PIN mestre.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'live' as const, label: `TV (${liveCategories.length})` },
                      { id: 'vod' as const, label: `Filmes (${vodCategories.length})` },
                      { id: 'series' as const, label: `Séries (${seriesCategories.length})` },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setCatScope(s.id)}
                        className={`px-2.5 py-1.5 rounded-[7px] text-[11px] font-semibold cursor-pointer ${
                          catScope === s.id
                            ? 'bg-accent text-accent-fg font-bold'
                            : 'bg-elevated text-muted hover:text-ink'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  placeholder="Filtrar categoria..."
                  className="w-full sm:max-w-xs px-3 py-1.5 rounded-[8px] bg-canvas border border-white/10 text-xs text-ink placeholder-muted"
                />

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {scopedCategories.map((cat) => {
                    const locked = parentalConfig.blockedCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleBlockedCategory(cat.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] border text-left text-xs cursor-pointer transition ${
                          locked
                            ? 'bg-live/15 border-live/60 text-ink'
                            : 'bg-canvas border-white/10 text-muted hover:text-ink hover:bg-elevated'
                        }`}
                      >
                        <span className="truncate">{cat.name}</span>
                        {locked ? (
                          <LockSimple size={13} weight="fill" className="text-live shrink-0" />
                        ) : (
                          <span className="text-[10px] tabular-nums opacity-60 shrink-0">{cat.count}</span>
                        )}
                      </button>
                    );
                  })}
                  {scopedCategories.length === 0 && (
                    <p className="text-xs text-muted py-3">Nenhuma categoria encontrada.</p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 3: HOME CAROUSEL & HD METADATA                         */}
          {/* ============================================================== */}
          {tab === 'home_meta' && (
            <div className="space-y-4">
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3.5">
                <TvPillGroup
                  label="Velocidade do Carrossel"
                  hint="Intervalo automático entre os 12 destaques da Home."
                  value={userPrefs.home.carouselIntervalSec}
                  options={[
                    { value: 0, label: 'Manual' },
                    { value: 7, label: '7s' },
                    { value: 12, label: '12s' },
                    { value: 15, label: '15s (Padrão)' },
                    { value: 25, label: '25s' },
                  ]}
                  onChange={(carouselIntervalSec) =>
                    onUpdateUserPrefs({
                      ...userPrefs,
                      home: { ...userPrefs.home, carouselIntervalSec },
                    })
                  }
                />

                <div className="pt-3 border-t border-white/10">
                  <TvPillGroup
                    label="Conteúdo no destaque"
                    hint="Rotação automática a cada 24 horas."
                    value={userPrefs.home.heroSource}
                    options={[
                      { value: 'all', label: 'Todos' },
                      { value: 'movies', label: 'Filmes' },
                      { value: 'series', label: 'Séries' },
                      { value: 'recent', label: 'Recentes' },
                    ]}
                    onChange={(heroSource) =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        home: { ...userPrefs.home, heroSource },
                      })
                    }
                  />
                </div>

                <p className="text-[11px] text-muted pt-2 border-t border-white/10">
                  Para ativar/ocultar e reordenar os trilhos da Home, use o botão <strong className="text-ink">Seções</strong> no topo da página inicial.
                </p>
              </section>

              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[13px] font-semibold text-ink">
                      Artes 16:9 &amp; Metadados HD (Carrossel da Home)
                    </h3>
                    <p className="text-[11px] text-muted mt-0.5">
                      Apenas melhora banners e sinopses de itens já existentes na sua lista.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearMetadataCache();
                      setCacheCount(0);
                      setTmdbStatus(null);
                    }}
                    className="px-3 py-1.5 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-[11px] font-semibold text-ink cursor-pointer tabular-nums"
                  >
                    Limpar cache ({cacheCount})
                  </button>
                </div>

                <div className="space-y-2">
                  <TvToggleRow
                    title="Camada 1 — Própria fonte (Filmes e Séries)"
                    description="Consulta get_vod_info e get_series_info direto no servidor da sua lista (cache 14 dias)."
                    checked={metadataSettings.enableSourceDetails}
                    onChange={(enableSourceDetails) => onUpdateMetadataSettings({ enableSourceDetails })}
                  />

                  <TvToggleRow
                    title="Camada 2 — Artes 16:9 abertas para Séries (TVMaze)"
                    description="Gratuito e sem chave (CC BY-SA 4.0). Busca fundos panorâmicos 1080p apenas para séries na Home."
                    checked={metadataSettings.enableOpenHeroArtwork}
                    onChange={(enableOpenHeroArtwork) => onUpdateMetadataSettings({ enableOpenHeroArtwork })}
                  />

                  <div className="rounded-[10px] bg-canvas border border-white/10 p-3 space-y-2.5">
                    <TvToggleRow
                      title="Camada 3 (Opcional) — Artes 16:9 via TMDB (Chave Pessoal)"
                      description="Banners promocionais 16:9 limpos (Full HD) e sinopses PT-BR para Filmes e Séries na Home."
                      checked={metadataSettings.enableExternalProvider}
                      onChange={(enableExternalProvider) => {
                        setTmdbStatus(null);
                        onUpdateMetadataSettings({ enableExternalProvider });
                      }}
                    />

                    {metadataSettings.enableExternalProvider && (
                      <div className="space-y-2 pt-1 px-0.5">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="password"
                            value={metadataSettings.tmdbApiKey}
                            onChange={(e) => {
                              setTmdbStatus(null);
                              onUpdateMetadataSettings({ tmdbApiKey: e.target.value });
                            }}
                            placeholder="Cole sua TMDB API Key (v3) ou Read Access Token (v4)"
                            className="flex-1 px-3 py-2 rounded-[8px] bg-surface border border-white/10 text-xs text-ink placeholder-muted"
                          />
                          <button
                            type="button"
                            disabled={tmdbTesting}
                            onClick={async () => {
                              setTmdbTesting(true);
                              const res = await testUserTmdbKey(metadataSettings.tmdbApiKey);
                              setTmdbStatus(res);
                              setTmdbTesting(false);
                            }}
                            className="px-3.5 py-2 rounded-[8px] bg-accent text-accent-fg text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {tmdbTesting ? 'Testando...' : 'Testar chave'}
                          </button>
                        </div>

                        {tmdbStatus && (
                          <p className={`text-[11px] font-medium ${tmdbStatus.ok ? 'text-accent' : 'text-live'}`}>
                            {tmdbStatus.message}
                          </p>
                        )}

                        <p className="text-[10.5px] text-muted leading-relaxed">
                          Chave gratuita de validação em{' '}
                          <a
                            href="https://www.themoviedb.org/settings/api"
                            target="_blank"
                            rel="noreferrer"
                            className="text-accent underline"
                          >
                            themoviedb.org/settings/api
                          </a>{' '}
                          (uso comercial futuro requer licença TMDB).
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 4: TV, MOVIES & SERIES (Single-Column Stack)           */}
          {/* ============================================================== */}
          {tab === 'catalogs' && (
            <div className="space-y-4">
              {/* Player & Buffer (Anti-stutter) */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-2">
                  <Stack size={15} weight="fill" className="text-accent" />
                  Player Interno &amp; Buffer (Antitravamento)
                </h3>

                <TvPillGroup
                  label="Tamanho do buffer"
                  hint={PLAYER_BUFFER_PRESETS[userPrefs.playerBufferMode].description}
                  value={userPrefs.playerBufferMode}
                  options={(Object.keys(PLAYER_BUFFER_PRESETS) as PlayerBufferMode[]).map((id) => ({
                    value: id,
                    label: PLAYER_BUFFER_PRESETS[id].shortLabel,
                  }))}
                  onChange={(playerBufferMode) =>
                    onUpdateUserPrefs({ ...userPrefs, playerBufferMode })
                  }
                />
              </section>

              {/* Live TV */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-2">
                  <Television size={15} weight="fill" className="text-accent" />
                  TV ao Vivo
                </h3>

                <TvPillGroup
                  label="Layout padrão da TV"
                  value={userPrefs.live.viewMode}
                  options={[
                    { value: 'epg', label: 'Guia EPG' },
                    { value: 'compact', label: 'Compacta' },
                    { value: 'grid', label: 'Grade' },
                  ]}
                  onChange={(viewMode) =>
                    onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, viewMode } })
                  }
                />

                <div className="pt-2 border-t border-white/10">
                  <TvPillGroup
                    label="Qualidade preferida do sinal"
                    value={userPrefs.live.preferredQuality}
                    options={[
                      { value: 'auto', label: 'Auto' },
                      { value: '4k', label: '4K' },
                      { value: 'fhd', label: 'FHD' },
                      { value: 'hd', label: 'HD' },
                      { value: 'sd', label: 'SD' },
                    ]}
                    onChange={(preferredQuality) =>
                      onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, preferredQuality } })
                    }
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <TvToggleRow
                    title="Agrupar sinais e versões repetidas (4K / FHD / HD / SD)"
                    description="Une canais e filmes duplicados em um único card com seletor rápido."
                    checked={groupDuplicates}
                    onChange={() => onToggleGroupDuplicates()}
                  />
                  <TvToggleRow
                    title="Exibir número dos canais"
                    checked={userPrefs.live.showChannelNumbers}
                    onChange={(showChannelNumbers) =>
                      onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, showChannelNumbers } })
                    }
                  />
                  <TvToggleRow
                    title="Exibir barra de progresso do EPG"
                    checked={userPrefs.live.showEpgProgress}
                    onChange={(showEpgProgress) =>
                      onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, showEpgProgress } })
                    }
                  />
                  <TvToggleRow
                    title="Auto-reproduzir preview ao abrir TV ao Vivo"
                    checked={userPrefs.live.autoPlayLastChannel}
                    onChange={(autoPlayLastChannel) =>
                      onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, autoPlayLastChannel } })
                    }
                  />
                </div>
              </section>

              {/* Movies — Stacked Directly Below */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-2">
                  <FilmSlate size={15} weight="fill" className="text-accent" />
                  Catálogo de Filmes
                </h3>

                <TvPillGroup
                  label="Visualização (Desktop / TV)"
                  value={userPrefs.movies.viewMode}
                  options={[
                    { value: 'grid', label: 'Grade de Pôsteres' },
                    { value: 'list', label: 'Lista Detalhada' },
                  ]}
                  onChange={(viewMode) =>
                    onUpdateUserPrefs({ ...userPrefs, movies: { ...userPrefs.movies, viewMode } })
                  }
                />

                <div className="pt-2 border-t border-white/10">
                  <TvPillGroup
                    label="Ordenação padrão"
                    value={userPrefs.movies.defaultSort}
                    options={[
                      { value: 'default', label: 'Original' },
                      { value: 'recent', label: 'Recentes' },
                      { value: 'az', label: 'A → Z' },
                      { value: 'rating', label: 'Nota' },
                      { value: 'year', label: 'Ano' },
                    ]}
                    onChange={(defaultSort) =>
                      onUpdateUserPrefs({ ...userPrefs, movies: { ...userPrefs.movies, defaultSort } })
                    }
                  />
                </div>
              </section>

              {/* Series — Stacked Directly Below */}
              <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
                <h3 className="font-display text-[13px] font-semibold text-ink flex items-center gap-2">
                  <MonitorPlay size={15} weight="fill" className="text-accent" />
                  Catálogo de Séries
                </h3>

                <TvPillGroup
                  label="Visualização (Desktop / TV)"
                  value={userPrefs.series.viewMode}
                  options={[
                    { value: 'grid', label: 'Grade de Pôsteres' },
                    { value: 'list', label: 'Lista Detalhada' },
                  ]}
                  onChange={(viewMode) =>
                    onUpdateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, viewMode } })
                  }
                />

                <div className="pt-2 border-t border-white/10">
                  <TvPillGroup
                    label="Ordenação padrão"
                    value={userPrefs.series.defaultSort}
                    options={[
                      { value: 'default', label: 'Original' },
                      { value: 'az', label: 'A → Z' },
                      { value: 'rating', label: 'Nota' },
                      { value: 'year', label: 'Ano' },
                    ]}
                    onChange={(defaultSort) =>
                      onUpdateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, defaultSort } })
                    }
                  />
                </div>

                <div className="pt-2 border-t border-white/10">
                  <TvToggleRow
                    title="Auto-play próximo episódio"
                    checked={userPrefs.series.autoPlayNextEpisode}
                    onChange={(autoPlayNextEpisode) =>
                      onUpdateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, autoPlayNextEpisode } })
                    }
                  />
                </div>
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 4B: CONTROLE REMOTO & BOTÕES (MULTI-TV + LONG-PRESS)   */}
          {/* ============================================================== */}
          {tab === 'remote' && (
            <section className="space-y-5">
              {/* Press-and-Hold ("Clique e Segure OK / Enter") Configuration */}
              <div className="rounded-[18px] bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
                      <GameController size={18} weight="duotone" className="text-accent" />
                      Clique e Segure (OK / Enter)
                    </h3>
                    <p className="text-xs text-muted mt-1 max-w-xl leading-relaxed">
                      Segure o botão central <strong className="text-ink">OK</strong> no controle da TV
                      (ou a tecla <strong className="text-ink">Enter</strong> no PC) sobre qualquer filme,
                      série ou canal para abrir o menu rápido de <strong className="text-ink">Assistir, Favoritos, Trailer, Multi-Tela e Detalhes</strong>.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={remoteConfig.enableLongPress}
                    data-focusable="true"
                    onClick={() =>
                      updateRemoteConfig({
                        ...remoteConfig,
                        enableLongPress: !remoteConfig.enableLongPress,
                      })
                    }
                    className={`px-4 py-2 rounded-[10px] text-xs font-bold border transition cursor-pointer shrink-0 ${
                      remoteConfig.enableLongPress
                        ? 'bg-accent text-accent-fg border-transparent'
                        : 'bg-elevated text-muted border-white/10'
                    }`}
                  >
                    {remoteConfig.enableLongPress ? 'Ativado' : 'Desativado'}
                  </button>
                </div>

                {remoteConfig.enableLongPress && (
                  <div className="pt-2 border-t border-white/[0.07]">
                    <TvPillGroup<number>
                      label="Tempo segurando OK / Enter para abrir opções"
                      hint="No PC ou controle físico, uma barrinha visual aparece enquanto você segura."
                      value={remoteConfig.longPressDurationMs}
                      options={[
                        { value: 800, label: '0,8s (Rápido TV)' },
                        { value: 1500, label: '1,5s (Equilibrado)' },
                        { value: 3000, label: '3,0s (Longo)' },
                      ]}
                      onChange={(ms: number) =>
                        updateRemoteConfig({ ...remoteConfig, longPressDurationMs: ms })
                      }
                    />
                  </div>
                )}
              </div>

              {/* PC / TV Live Tester & Cheat Sheet */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-[18px] bg-surface border border-white/10 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                      <Keyboard size={16} weight="duotone" className="text-accent" />
                      Testador de Botões ao Vivo
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[10px] font-bold uppercase tracking-wider">
                      Escutando
                    </span>
                  </div>
                  <p className="text-[11.5px] text-muted leading-relaxed">
                    Aperte qualquer tecla no teclado do PC ou botão no controle remoto da TV para ver o código exato captado e qual ação do VISTUNO ele dispara:
                  </p>

                  {lastTelemetry ? (
                    <div className="rounded-[12px] bg-canvas border border-white/10 p-3.5 space-y-1.5 font-mono-meta text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted">Botão detectado:</span>
                        <span className="text-ink font-bold">{lastTelemetry.label}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted">Ação VISTUNO:</span>
                        <span className="text-accent font-bold">
                          {lastTelemetry.action
                            ? `${lastTelemetry.action.toUpperCase()} (${
                                lastTelemetry.kind === 'longpress' ? 'Segure / Opções' : 'Clique'
                              })`
                            : 'Sem ação atribuída'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted pt-1 border-t border-white/[0.06]">
                        <span>key: "{lastTelemetry.key}"</span>
                        <span>keyCode: {lastTelemetry.keyCode}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[12px] bg-canvas border border-dashed border-white/15 p-4 text-center text-xs text-muted">
                      Pressione qualquer seta, Enter, M, Esc ou botão do controle...
                    </div>
                  )}
                </div>

                <div className="rounded-[18px] bg-surface border border-white/10 p-5 space-y-2.5">
                  <h4 className="font-display text-sm font-bold text-ink">
                    Como testar no PC agora mesmo
                  </h4>
                  <ul className="space-y-1.5 text-[11.5px] text-muted leading-relaxed">
                    <li>
                      <strong className="text-ink">Setas (↑ ↓ ← →):</strong> navegam em 120fps exatamente como o D-Pad da TV.
                    </li>
                    <li>
                      <strong className="text-ink">Enter (clique rápido):</strong> abre o filme, série ou canal normalmente.
                    </li>
                    <li>
                      <strong className="text-ink">Enter (clique e segure):</strong> sobre qualquer card da Home, Filmes, Séries ou TV ao Vivo abre o Menu Rápido (Favoritos, Trailer, Multi-Tela...).
                    </li>
                    <li>
                      <strong className="text-ink">Tecla M ou Botão Direito:</strong> atalho instantâneo do mesmo Menu Rápido (como o botão Menu/Info da TV).
                    </li>
                    <li>
                      <strong className="text-ink">Esc / Backspace:</strong> funciona como o botão Voltar físico do controle.
                    </li>
                    <li>
                      <strong className="text-ink">F1 / F3 / B / PageUp / PageDown:</strong> Início, Busca, Minha Lista e troca de canal CH+/CH-.
                    </li>
                  </ul>
                </div>
              </div>

              {/* Universal Multi-TV Button Remapper ("Aprender Botão") */}
              <div className="rounded-[18px] bg-surface border border-white/10 p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-display text-base font-bold text-ink">
                      Mapeamento de Botões por Controle (Multi-TV)
                    </h3>
                    <p className="text-xs text-muted mt-1 max-w-2xl">
                      O VISTUNO já vem padronizado para <strong className="text-ink">Android TV, Google TV, Fire TV, Mi Box, Samsung Tizen, LG webOS e TV Boxes genéricas</strong>. Se algum botão físico do seu controle não corresponder, clique em <strong className="text-ink">Mapear</strong> e aperte o botão desejado no controle.
                    </p>
                  </div>

                  {Object.keys(remoteConfig.customBindings).length > 0 && (
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() =>
                        updateRemoteConfig({
                          ...DEFAULT_REMOTE_CONFIG,
                          enableLongPress: remoteConfig.enableLongPress,
                          longPressDurationMs: remoteConfig.longPressDurationMs,
                          customBindings: {},
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-elevated hover:bg-white/10 border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                    >
                      <ArrowCounterClockwise size={14} weight="bold" />
                      Restaurar padrão
                    </button>
                  )}
                </div>

                <div className="divide-y divide-white/[0.07] rounded-[14px] border border-white/[0.08] bg-canvas/55 overflow-hidden">
                  {REMOTE_ACTIONS_META.map((meta) => {
                    const custom = remoteConfig.customBindings[meta.id];
                    const isCapturing = capturingAction === meta.id;
                    return (
                      <div
                        key={meta.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-ink">{meta.label}</p>
                          <p className="text-[11px] text-muted">{meta.description}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <span
                            className={`px-2.5 py-1 rounded-[8px] text-[11px] font-mono-meta font-semibold border ${
                              custom
                                ? 'bg-accent/15 border-accent/40 text-accent'
                                : 'bg-elevated border-white/10 text-muted'
                            }`}
                          >
                            {custom ? `Personalizado: ${custom.label}` : meta.defaultLabel}
                          </span>

                          <button
                            type="button"
                            data-focusable="true"
                            onClick={() => setCapturingAction(isCapturing ? null : meta.id)}
                            className={`px-3 py-1.5 rounded-[8px] text-xs font-bold border transition cursor-pointer ${
                              isCapturing
                                ? 'bg-amber-400 text-[#121212] border-transparent animate-pulse'
                                : 'bg-elevated hover:bg-white/10 border-white/12 text-ink'
                            }`}
                          >
                            {isCapturing ? 'Aperte um botão...' : 'Mapear'}
                          </button>

                          {custom && (
                            <button
                              type="button"
                              data-focusable="true"
                              onClick={() => {
                                const nextBindings = { ...remoteConfig.customBindings };
                                delete nextBindings[meta.id];
                                updateRemoteConfig({
                                  ...remoteConfig,
                                  customBindings: nextBindings,
                                });
                              }}
                              title="Voltar ao botão padrão"
                              className="p-1.5 rounded-[8px] bg-elevated hover:bg-rose-500/20 border border-white/10 text-muted hover:text-rose-300 cursor-pointer"
                            >
                              <X size={14} weight="bold" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Capturing Overlay Banner */}
              {capturingAction && (
                <div className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
                  <div className="w-full max-w-md rounded-[22px] bg-surface border-2 border-accent p-6 text-center space-y-4 shadow-2xl">
                    <div className="w-12 h-12 rounded-2xl bg-accent/15 text-accent flex items-center justify-center mx-auto animate-pulse">
                      <GameController size={26} weight="duotone" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-ink">
                      Pressione o botão desejado agora
                    </h3>
                    <p className="text-xs text-muted leading-relaxed">
                      Aguardando sinal do controle remoto ou teclado para mapear a função:{' '}
                      <strong className="text-accent">
                        {REMOTE_ACTIONS_META.find((m) => m.id === capturingAction)?.label}
                      </strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => setCapturingAction(null)}
                      className="px-5 py-2 rounded-[10px] bg-elevated hover:bg-white/10 border border-white/12 text-xs font-semibold text-ink cursor-pointer"
                    >
                      Cancelar captura
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ============================================================== */}
          {/* SECTION 5: PLAYLISTS                                           */}
          {/* ============================================================== */}
          {tab === 'playlists' && (
            <section className="rounded-[12px] bg-surface border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-[13px] font-semibold text-ink">
                  Listas configuradas ({playlists.length})
                </h3>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                >
                  <Plus size={14} weight="bold" />
                  Nova Lista
                </button>
              </div>

              <div className="space-y-2.5">
                {playlists.map((pl) => {
                  const isActive = pl.id === activePlaylistId;
                  const isSyncing = syncingId === pl.id;
                  return (
                    <div
                      key={pl.id}
                      className={`p-3.5 rounded-[10px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isActive ? 'bg-elevated border-accent' : 'bg-canvas border-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold text-ink truncate">{pl.name}</span>
                          <span className="px-1.5 py-0.5 rounded-[4px] bg-white/10 text-[10px] font-semibold uppercase text-ink">
                            {pl.type === 'xtream' ? 'Xtream API' : pl.type === 'm3u' ? 'M3U' : 'Demo'}
                          </span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded-[4px] bg-accent text-accent-fg text-[10px] font-bold">
                              Ativa
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted mt-1 truncate">
                          {pl.type === 'xtream'
                            ? `${pl.xtream?.serverUrl} · usuário: ${pl.xtream?.username}`
                            : pl.type === 'm3u'
                              ? pl.m3u?.url || pl.m3u?.fileName || 'Arquivo local'
                              : 'Streams públicos de demonstração'}
                        </p>
                        {pl.stats && (
                          <p className="text-[10.5px] text-muted mt-0.5 tabular-nums">
                            {pl.stats.live} canais · {pl.stats.movies} filmes · {pl.stats.series} séries
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => onSelectPlaylist(pl.id)}
                            className="px-3.5 py-1.5 rounded-[8px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                          >
                            Usar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditPlaylist(pl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                          title="Editar dados da lista"
                        >
                          <PencilSimple size={13} weight="bold" />
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={isSyncing}
                          onClick={() => onRefreshPlaylist(pl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-elevated border border-white/10 text-xs font-semibold text-ink disabled:opacity-50 cursor-pointer"
                        >
                          <ArrowClockwise size={13} weight="bold" className={isSyncing ? 'animate-spin' : ''} />
                          Atualizar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePlaylist(pl.id)}
                          className="p-2 rounded-[8px] bg-elevated hover:bg-live border border-white/10 text-ink transition cursor-pointer"
                          title="Remover lista"
                        >
                          <Trash size={14} weight="regular" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
