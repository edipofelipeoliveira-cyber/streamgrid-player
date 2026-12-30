import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  GameController,
  HardDrives,
  House,
  Key,
  Keyboard,
  LockOpen,
  LockSimple,
  Palette,
  PencilSimple,
  Plus,
  ShieldCheck,
  Smiley,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Television,
  Trash,
  X,
} from '@phosphor-icons/react';
import {
  DEFAULT_HOME_SECTION_ORDER,
  DEFAULT_USER_PREFERENCES,
  MAX_PROFILES,
  PLAYER_BUFFER_PRESETS,
  PLAYER_ENGINES,
  SKELETON_THEMES,
  type AccentId,
  type CategoryItem,
  type CustomThemePalette,
  type HomePreferences,
  type HomeSectionId,
  type MetadataSettings,
  type ParentalConfig,
  type PlayerBufferMode,
  type PlayerEngineId,
  type PlaylistSource,
  type TvScalePreset,
  type UserPreferences,
  type UserProfile,
} from '../types/media';
import { isNativeAndroidTvPlayerAvailable } from '../services/nativePlayer';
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
import { FEATURE_FLAGS } from '../config/featureFlags';

export type SettingsTab = 'appearance' | 'parental' | 'home_meta' | 'catalogs' | 'remote' | 'playlists';

const HOME_SECTION_META: Partial<Record<HomeSectionId, { label: string; toggleKey: keyof HomePreferences }>> = {
  top10: { label: 'Top 10 Destaques VISTUNO', toggleKey: 'showTop10' },
  continueWatching: { label: 'Continuar assistindo', toggleKey: 'showContinueWatching' },
  liveRail: { label: 'TV ao vivo agora', toggleKey: 'showLiveRail' },
  recentlyAdded: { label: 'Filmes recém-adicionados', toggleKey: 'showRecentlyAdded' },
  seriesRail: { label: 'Séries recém-adicionadas', toggleKey: 'showSeriesRail' },
  collections: { label: 'Explorar por estilo (IA 24h por perfil)', toggleKey: 'showCollections' },
  favoriteChannels: { label: 'Canais favoritos', toggleKey: 'showFavoriteChannels' },
  ...(FEATURE_FLAGS.kids ? { kidsCard: { label: 'Infantil & Controle Parental', toggleKey: 'showKidsCard' as keyof HomePreferences } } : {}),
};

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

/* ============================================================================
   EDITORIAL ARCHITECTURAL PRIMITIVES (aligned 1:1 with vistuno-site design)
   ============================================================================ */

const SectionLabel: React.FC<{ num: string; title: string; right?: React.ReactNode }> = ({
  num,
  title,
  right,
}) => (
  <div className="flex items-center justify-between gap-3 pt-9 pb-3 border-b border-white/[0.08]">
    <div className="flex items-baseline gap-2.5">
      <span className="font-mono-meta text-[11px] text-accent">{num}</span>
      <h3 className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">{title}</h3>
    </div>
    {right}
  </div>
);

interface EditorialToggleRowProps {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const EditorialToggleRow: React.FC<EditorialToggleRowProps> = ({
  title,
  description,
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    data-focusable="true"
    onClick={() => onChange(!checked)}
    className="w-full py-4 px-2 -mx-2 rounded-xl flex items-center justify-between gap-5 text-left transition-colors hover:bg-white/[0.025] cursor-pointer"
  >
    <div className="min-w-0">
      <p className="text-[13.5px] font-medium text-ink leading-snug">{title}</p>
      {description && <p className="text-xs text-muted mt-0.5 leading-relaxed">{description}</p>}
    </div>
    <span
      aria-hidden="true"
      className={`relative w-10 h-5 rounded-full shrink-0 transition-colors ${
        checked ? 'bg-accent' : 'bg-elevated border border-white/[0.14]'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform ${
          checked ? 'translate-x-5 bg-accent-fg' : 'translate-x-0 bg-muted'
        }`}
      />
    </span>
  </button>
);

interface PillOption<T extends string | number> {
  value: T;
  label: string;
}

function EditorialPillRow<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: PillOption<T>[];
  onChange: (val: T) => void;
}) {
  return (
    <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-ink">{label}</p>
        {hint && <p className="text-xs text-muted mt-0.5 leading-relaxed">{hint}</p>}
      </div>
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              data-focusable="true"
              onClick={() => onChange(opt.value)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                active
                  ? 'bg-accent text-accent-fg border-transparent font-semibold'
                  : 'bg-transparent border-white/[0.1] text-muted hover:text-ink hover:border-white/25'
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
  const [showColorStudio, setShowColorStudio] = useState(false);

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
  }[] = [
    {
      id: 'appearance',
      label: 'Perfil & Visual',
      shortLabel: 'Visual',
      description: 'Conta, idioma, relógio, posição da barra, animações, sons e cores.',
      icon: (active) => <Palette size={15} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'parental',
      label: 'Controle Parental',
      shortLabel: 'Parental',
      description: FEATURE_FLAGS.kids
        ? 'PIN de 4 dígitos, filtros automáticos, categorias bloqueadas e VISTUNO KIDS.'
        : 'PIN de 4 dígitos, filtros automáticos (+18/Terror) e categorias bloqueadas.',
      icon: (active) => <ShieldCheck size={15} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'home_meta',
      label: 'Início & Artes HD',
      shortLabel: 'Início',
      description: 'Carrossel da página inicial e enriquecimento opcional de artes 16:9.',
      icon: (active) => <Sparkle size={15} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'catalogs',
      label: 'Player, TV & Catálogos',
      shortLabel: 'Catálogos',
      description: 'Buffer antitravamento, guia EPG, qualidade preferida e ordenação.',
      icon: (active) => <Television size={15} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'remote',
      label: 'Controle Remoto',
      shortLabel: 'Controle',
      description: 'Clique e segure OK/Enter, testador de teclas e remapeamento Multi-TV.',
      icon: (active) => <GameController size={15} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
    {
      id: 'playlists',
      label: 'Minhas Playlists',
      shortLabel: 'Listas',
      description: 'Gerencie, edite, sincronize ou adicione novas listas M3U e Xtream Codes.',
      icon: (active) => <HardDrives size={15} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />,
    },
  ];

  const activeNavMeta = navItems.find((i) => i.id === tab) || navItems[0];

  return (
    <div data-tv-zone="content" className="flex-1 flex flex-col min-h-0 overflow-hidden bg-canvas text-ink">
      {/* EDITORIAL ARCHITECTURAL VIEWPORT (100% Smart TV 10-Foot Layout — Zero Mobile Chrome) */}
      <div className="flex-1 overflow-y-auto px-8 py-8">
        <div key={tab} className={`max-w-3xl mx-auto pb-16 ${panelTransitionClass}`}>
          {/* Clean Editorial Page Header */}
          <header className="flex items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
            <div className="min-w-0 space-y-1">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.035em] text-ink leading-tight">
                {activeNavMeta.label}
              </h1>
              <p className="text-xs sm:text-[13px] text-muted leading-relaxed">
                {activeNavMeta.description}
              </p>
            </div>
          </header>

          {/* ============================================================== */}
          {/* TAB 1: PERFIL & VISUAL                                         */}
          {/* ============================================================== */}
          {tab === 'appearance' && (
            <div>
              {/* 01 · Conta & Idioma */}
              <SectionLabel num="01" title="Conta & Idioma" />
              <AccountSecuritySection
                locale={appLocale}
                onChangeLocale={onChangeAppLocale}
                account={accountSnapshot}
                onAccountChanged={onAccountSnapshotChanged}
                onOpenAuthModal={onOpenAuthModal}
              />

              {/* 02 · Perfil & Barra de Navegação */}
              <SectionLabel num="02" title="Perfil & Barra de Navegação" />
              <div className="divide-y divide-white/[0.07]">
                {/* Active Profile */}
                <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ProfileAvatar
                      avatarId={activeProfile.avatarId}
                      customImageUrl={activeProfile.customAvatarDataUrl}
                      name={activeProfile.name}
                      size="sm"
                      showSlotHint={false}
                    />
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink">
                        Perfil ativo{' '}
                        <span className="font-mono-meta text-xs text-muted ml-1">
                          ({profilesCount}/{MAX_PROFILES})
                        </span>
                      </p>
                      <p className="text-xs text-muted mt-0.5">
                        Histórico, favoritos, tema e preferências ficam isolados por perfil.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onOpenProfileSwitcher}
                    className="px-4 py-2 rounded-full bg-accent text-accent-fg text-xs font-bold hover:brightness-105 transition cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    Trocar / Gerenciar
                  </button>
                </div>

                {/* Profile Name */}
                <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="text-[13.5px] font-medium text-ink">Nome deste perfil</label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => onChangeProfileName(e.target.value)}
                    placeholder="Ex.: Sala, Família..."
                    className="w-full sm:w-64 px-3.5 py-2 rounded-full bg-surface border border-white/[0.1] text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
                  />
                </div>

                {/* Floating Dock Layout */}
                <EditorialPillRow
                  label="Posição da barra flutuante"
                  hint="Lateral esquerda (vertical) ou topo centralizado (horizontal)."
                  value={userPrefs.navLayout}
                  options={[
                    { value: 'side', label: 'Lateral' },
                    { value: 'top', label: 'Topo' },
                  ]}
                  onChange={(navLayout) => onUpdateUserPrefs({ ...userPrefs, navLayout })}
                />

                {/* 4K TV Interface Scale */}
                <EditorialPillRow<TvScalePreset>
                  label="Escala da interface (TV 4K)"
                  hint="Ajusta o tamanho geral de menus, capas e textos na tela da TV sem perder nitidez."
                  value={userPrefs.tvScale || 'standard'}
                  options={[
                    { value: 'compact', label: 'Ultra-compacta (62%)' },
                    { value: 'standard', label: 'Padrão 4K (68%)' },
                    { value: 'comfortable', label: 'Confortável (76%)' },
                  ]}
                  onChange={(tvScale) => onUpdateUserPrefs({ ...userPrefs, tvScale })}
                />
              </div>

              {/* 03 · Relógio & Transições */}
              <SectionLabel num="03" title="Relógio & Animações" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialToggleRow
                  title="Exibir relógio na tela"
                  description="Mostra apenas a hora de forma discreta no canto superior direito."
                  checked={userPrefs.showClock}
                  onChange={(showClock) => onUpdateUserPrefs({ ...userPrefs, showClock })}
                />

                {userPrefs.showClock && (
                  <EditorialToggleRow
                    title="Mostrar data junto com a hora"
                    description="Desativado por padrão — quando desligado, a data aparece apenas ao passar o cursor."
                    checked={userPrefs.showClockDate}
                    onChange={(showClockDate) => onUpdateUserPrefs({ ...userPrefs, showClockDate })}
                  />
                )}

                <EditorialPillRow
                  label="Transição entre menus"
                  hint="Animação aplicada ao alternar entre Início, TV, Filmes, Séries e Configurações."
                  value={userPrefs.pageTransition}
                  options={[
                    { value: 'slide', label: 'Deslizar' },
                    { value: 'zoom', label: 'Zoom Cinema' },
                    { value: 'fade', label: 'Dissolver' },
                  ]}
                  onChange={(pageTransition) => {
                    onUpdateUserPrefs({ ...userPrefs, pageTransition });
                    setPreviewTick((t) => t + 1);
                  }}
                />

                <EditorialPillRow
                  label="Duração da transição"
                  value={userPrefs.pageTransitionDurationMs}
                  options={[
                    { value: 550, label: '0,55s' },
                    { value: 750, label: '0,75s' },
                    { value: 1000, label: '1,0s' },
                  ]}
                  onChange={(pageTransitionDurationMs) => {
                    onUpdateUserPrefs({ ...userPrefs, pageTransitionDurationMs });
                    setPreviewTick((t) => t + 1);
                  }}
                />

                {/* Quiet inline preview trigger */}
                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div
                    key={`${userPrefs.pageTransition}-${previewTick}`}
                    className={`flex items-center gap-2 text-xs text-muted ${
                      userPrefs.pageTransition === 'zoom'
                        ? 'vistuno-trans-zoom'
                        : userPrefs.pageTransition === 'fade'
                          ? 'vistuno-trans-fade'
                          : 'vistuno-trans-slide-fwd'
                    }`}
                  >
                    <Clock size={13} className="text-accent shrink-0" />
                    <span>
                      Prévia ativa:{' '}
                      <strong className="text-ink font-medium">
                        {userPrefs.pageTransition === 'slide'
                          ? 'Deslizar'
                          : userPrefs.pageTransition === 'zoom'
                            ? 'Zoom Cinema'
                            : 'Dissolver'}
                      </strong>{' '}
                      ({(userPrefs.pageTransitionDurationMs / 1000).toFixed(2).replace('.', ',')}s)
                    </span>
                  </div>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => setPreviewTick((t) => t + 1)}
                    className="px-3 py-1 rounded-full border border-white/[0.1] text-[11px] font-medium text-accent hover:border-accent/40 transition cursor-pointer shrink-0"
                  >
                    Rever
                  </button>
                </div>
              </div>

              {/* 04 · Sons de Navegação (SFX) */}
              <SectionLabel
                num="04"
                title="Sons de Navegação (SFX)"
                right={
                  userPrefs.sfxEnabled ? (
                    <SpeakerHigh size={15} weight="fill" className="text-accent" />
                  ) : (
                    <SpeakerSlash size={15} className="text-muted" />
                  )
                }
              />
              <div className="divide-y divide-white/[0.07]">
                <EditorialToggleRow
                  title="Ativar efeitos sonoros sutis"
                  description="Feedback tátil discreto ao navegar pelas setas, confirmar seleção e abrir o Kids."
                  checked={userPrefs.sfxEnabled}
                  onChange={(nextEnabled) => {
                    configureSfx(nextEnabled, userPrefs.sfxVolume, userPrefs.sfxProfile);
                    onUpdateUserPrefs({ ...userPrefs, sfxEnabled: nextEnabled });
                    if (nextEnabled) playSfx('toggleOn', true);
                  }}
                />

                {userPrefs.sfxEnabled && (
                  <>
                    <EditorialPillRow
                      label="Estilo acústico"
                      hint="Toque em qualquer perfil para ouvir na hora."
                      value={userPrefs.sfxProfile || 'vistuno'}
                      options={[
                        { value: 'vistuno', label: 'Clássico' },
                        { value: 'cinema', label: 'Cinema OLED' },
                        { value: 'crystal', label: 'Cristal' },
                        { value: 'retro', label: 'TV Retrô' },
                      ]}
                      onChange={(sfxProfile) => {
                        configureSfx(true, userPrefs.sfxVolume, sfxProfile);
                        onUpdateUserPrefs({ ...userPrefs, sfxProfile });
                        playSfx('select', true);
                      }}
                    />

                    <EditorialPillRow
                      label="Intensidade"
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

                    <div className="py-3.5 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted mr-1">Testar:</span>
                      {(
                        [
                          { id: 'focus', label: 'Foco' },
                          { id: 'nav', label: 'Menu' },
                          { id: 'select', label: 'Confirmar' },
                          { id: 'back', label: 'Voltar' },
                          { id: 'kidsEnter', label: 'Kids' },
                        ] as const
                      ).map((demo) => (
                        <button
                          key={demo.id}
                          type="button"
                          data-focusable="true"
                          data-sfx="none"
                          onClick={() => playSfx(demo.id, true)}
                          className="px-3 py-1 rounded-full border border-white/[0.1] text-[11px] font-medium text-muted hover:text-ink hover:border-white/25 transition cursor-pointer"
                        >
                          {demo.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* 05 · Temas & Cores Personalizadas */}
              <SectionLabel
                num="05"
                title="Temas & Cores"
                right={
                  hasCustomPaletteOverrides(accent, customPalette) ? (
                    <button
                      type="button"
                      onClick={onResetCustomPalette}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink transition cursor-pointer"
                    >
                      <ArrowClockwise size={12} />
                      <span>Remover personalizado</span>
                    </button>
                  ) : null
                }
              />

              <div className="divide-y divide-white/[0.06]">
                {SKELETON_THEMES.map((theme) => {
                  const selected = theme.id === accent;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      data-focusable="true"
                      onClick={() => onChangeAccent(theme.id)}
                      className={`w-full py-3.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-4 text-left transition cursor-pointer ${
                        selected ? 'bg-white/[0.04]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex items-center -space-x-1 shrink-0">
                          {theme.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-3.5 h-3.5 rounded-full border border-black/50"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                        <span className="text-[13.5px] font-medium text-ink truncate">
                          {theme.label}
                        </span>
                        <span className="hidden sm:inline text-xs text-muted truncate">
                          {theme.tagline}
                        </span>
                      </div>
                      {selected && <Check size={15} weight="bold" className="text-accent shrink-0" />}
                    </button>
                  );
                })}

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
                      data-focusable="true"
                      onClick={() => onChangeAccent('custom')}
                      className={`w-full py-3.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-4 text-left transition cursor-pointer ${
                        selected ? 'bg-white/[0.04]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex items-center -space-x-1 shrink-0">
                          {swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-3.5 h-3.5 rounded-full border border-black/50"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                        <span className="text-[13.5px] font-medium text-accent truncate">
                          Personalizado
                        </span>
                        <span className="hidden sm:inline text-xs text-muted truncate">
                          Suas cores escolhidas
                        </span>
                      </div>
                      {selected && <Check size={15} weight="bold" className="text-accent shrink-0" />}
                    </button>
                  );
                })()}
              </div>

              {/* Clean Collapsible Custom Color Editor */}
              {(() => {
                const activePalette = resolveActivePalette(accent, customPalette);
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
                    label: 'Cor de destaque',
                    desc: 'Botões principais, foco D-Pad e abas ativas.',
                    presets: ['#14E3C2', '#477CF5', '#F43F5E', '#F59E0B', '#A855F7', '#10B981', '#EC4899'],
                  },
                  {
                    key: 'bgCanvas',
                    label: 'Fundo principal',
                    desc: 'Cor de base das telas.',
                    presets: ['#08090C', '#000000', '#0D0B08', '#060E0C', '#0E0F17', '#111827', '#18181B'],
                  },
                  {
                    key: 'bgSurface',
                    label: 'Barras e painéis',
                    desc: 'Dock flutuante, cabeçalhos e modais.',
                    presets: ['#0E1117', '#0B0F17', '#150D11', '#0C1A16', '#181825', '#1F2937', '#27272A'],
                  },
                  {
                    key: 'bgElevated',
                    label: 'Superfícies elevadas',
                    desc: 'Campos, seletores e estados ativos.',
                    presets: ['#151923', '#151C2A', '#22151B', '#142822', '#232538', '#334155', '#3F3F46'],
                  },
                  {
                    key: 'textPrimary',
                    label: 'Texto principal',
                    desc: 'Títulos e rótulos em destaque.',
                    presets: ['#F5F6F8', '#FFFFFF', '#E2E8F0', '#FAF5EE', '#CDD6F4', '#FEF08A'],
                  },
                  {
                    key: 'textSecondary',
                    label: 'Texto secundário',
                    desc: 'Ano, categoria e descrições.',
                    presets: ['#8A909E', '#94A3B8', '#A1A1AA', '#9399B2', '#A39686', '#8AA19B'],
                  },
                  {
                    key: 'accentLive',
                    label: 'Indicador Ao Vivo',
                    desc: 'Selo AO VIVO e alertas.',
                    presets: ['#F43F5E', '#E5484D', '#EF4444', '#FB7185', '#F97316', '#22C55E'],
                  },
                ];

                return (
                  <div className="pt-5">
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setShowColorStudio((v) => !v)}
                      className="px-4 py-2 rounded-full border border-white/[0.12] bg-surface hover:bg-elevated text-xs font-medium text-ink transition cursor-pointer"
                    >
                      {showColorStudio ? 'Ocultar editor de cores' : 'Editar cores por área'}
                    </button>

                    {showColorStudio && (
                      <div className="mt-5 space-y-4">
                        {/* Minimal Preview Bar */}
                        <div
                          className="rounded-xl border border-white/[0.12] flex items-center justify-between gap-3 px-4 py-3"
                          style={{ backgroundColor: activePalette.bgCanvas }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                              style={{ backgroundColor: activePalette.bgSurface, border: '1px solid rgba(255,255,255,0.1)' }}
                            >
                              <House size={14} weight="fill" style={{ color: activePalette.accentPrimary }} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase text-white"
                                  style={{ backgroundColor: activePalette.accentLive }}
                                >
                                  AO VIVO
                                </span>
                                <span className="font-display text-xs font-semibold truncate" style={{ color: activePalette.textPrimary }}>
                                  Prévia do tema
                                </span>
                              </div>
                              <p className="text-[11px] truncate mt-0.5" style={{ color: activePalette.textSecondary }}>
                                2026 · 4K UHD
                              </p>
                            </div>
                          </div>
                          <span
                            className="px-3 py-1 rounded-full text-[11px] font-bold shrink-0"
                            style={{ backgroundColor: activePalette.accentPrimary, color: previewBtnFg }}
                          >
                            ▶ Assistir
                          </span>
                        </div>

                        {!contrastOk && (
                          <p className="text-xs text-amber-300">
                            Contraste baixo entre Fundo Principal e Texto Principal para leitura na TV.
                          </p>
                        )}

                        <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                          {colorControls.map((ctrl) => {
                            const val = activePalette[ctrl.key];
                            return (
                              <div
                                key={ctrl.key}
                                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0">
                                  <p className="text-[13px] font-medium text-ink">{ctrl.label}</p>
                                  <p className="text-[11px] text-muted">{ctrl.desc}</p>
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0">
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

                                  <label className="cursor-pointer flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-white/[0.1]">
                                    <input
                                      type="color"
                                      value={val}
                                      onChange={(e) => onUpdateCustomPalette({ [ctrl.key]: e.target.value.toUpperCase() })}
                                      aria-label={ctrl.label}
                                      className="w-4 h-4 rounded-full border-0 bg-transparent cursor-pointer p-0"
                                    />
                                    <span className="text-[10.5px] font-mono-meta text-ink uppercase">{val}</span>
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Reset Preferences */}
              <div className="mt-10 pt-6 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium text-ink">Restaurar preferências deste perfil</p>
                  <p className="text-xs text-muted mt-0.5">
                    Restaura layout, animações e visualização mantendo playlists e favoritos.
                  </p>
                </div>
                {confirmReset ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => {
                        onUpdateUserPrefs(DEFAULT_USER_PREFERENCES);
                        setConfirmReset(false);
                      }}
                      className="px-4 py-1.5 rounded-full bg-live text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setConfirmReset(false)}
                      className="px-4 py-1.5 rounded-full border border-white/[0.12] text-xs text-ink cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => setConfirmReset(true)}
                    className="px-4 py-1.5 rounded-full border border-white/[0.12] text-xs font-medium text-muted hover:text-ink hover:border-white/25 transition cursor-pointer"
                  >
                    Restaurar padrões
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: CONTROLE PARENTAL                                       */}
          {/* ============================================================== */}
          {tab === 'parental' && (
            <div>
              <SectionLabel num="01" title="Proteção Mestre & PIN" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialToggleRow
                  title="Controle Parental Global"
                  description="Protege TV ao Vivo, Filmes, Séries, Busca, Configurações e saída do VISTUNO KIDS com PIN de 4 dígitos."
                  checked={parentalConfig.enabled}
                  onChange={(enabled) => onUpdateParentalConfig({ enabled })}
                />

                <div className="py-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onSetupOrChangePin}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent text-accent-fg text-xs font-bold hover:brightness-105 transition cursor-pointer"
                  >
                    <Key size={13} weight="bold" />
                    {hasParentalPin ? 'Alterar PIN (4 dígitos)' : 'Criar PIN Mestre'}
                  </button>

                  {hasParentalPin && (
                    <>
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={onToggleParentalSessionLock}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/[0.12] bg-surface text-xs font-medium text-ink hover:border-white/25 transition cursor-pointer"
                      >
                        {parentalUnlocked ? (
                          <>
                            <LockSimple size={13} weight="fill" className="text-accent" />
                            Trancar sessão
                          </>
                        ) : (
                          <>
                            <LockOpen size={13} />
                            Desbloquear sessão
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        data-focusable="true"
                        onClick={onClearParentalPin}
                        className="px-4 py-2 rounded-full border border-live/30 text-xs font-medium text-live hover:bg-live/10 transition cursor-pointer"
                      >
                        Remover PIN
                      </button>
                    </>
                  )}

                  {FEATURE_FLAGS.kids && (
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={onOpenKidsMode}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/[0.12] text-xs font-medium text-ink hover:border-accent/40 transition cursor-pointer sm:ml-auto"
                    >
                      <Smiley size={14} weight="fill" className="text-accent" />
                      Abrir VISTUNO KIDS
                    </button>
                  )}
                </div>

                {hiddenByParentalCount > 0 && (
                  <p className="py-3 font-mono-meta text-xs text-accent">
                    {hiddenByParentalCount} itens restritos estão ocultos neste momento.
                  </p>
                )}
              </div>

              <SectionLabel num="02" title="Filtros Automáticos" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialToggleRow
                  title="Bloquear Adulto (+18 / XXX)"
                  description="Detecta categorias e títulos adultos em TV, Filmes, Séries e Busca."
                  checked={parentalConfig.blockAdult}
                  onChange={(blockAdult) => onUpdateParentalConfig({ blockAdult })}
                />
                <EditorialToggleRow
                  title="Bloquear Terror / Horror"
                  description="Restringe categorias e títulos marcados como Terror ou Horror."
                  checked={parentalConfig.blockHorror}
                  onChange={(blockHorror) => onUpdateParentalConfig({ blockHorror })}
                />
                <EditorialToggleRow
                  title="Proteger Configurações com PIN"
                  description="Exige o PIN mestre para abrir Configurações ou editar playlists."
                  checked={parentalConfig.protectSettings}
                  onChange={(protectSettings) => onUpdateParentalConfig({ protectSettings })}
                />
                <EditorialPillRow
                  label="Comportamento ao encontrar item restrito"
                  value={parentalConfig.mode}
                  options={[
                    { value: 'pin', label: 'Exigir PIN' },
                    { value: 'hide', label: 'Ocultar' },
                  ]}
                  onChange={(mode) => onUpdateParentalConfig({ mode })}
                />
              </div>

              <SectionLabel num="03" title="Palavras-chave & Categorias Travadas" />
              <div className="py-5 space-y-6">
                {/* Keywords */}
                <div className="space-y-2.5">
                  <p className="text-xs text-muted">Palavras-chave extras para bloqueio</p>
                  <div className="flex gap-2 max-w-md">
                    <input
                      type="text"
                      value={keywordInput}
                      onChange={(e) => setKeywordInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addBlockedKeyword()}
                      placeholder="Ex.: UFC, novela, aposta..."
                      className="flex-1 px-3.5 py-2 rounded-full bg-surface border border-white/[0.1] text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={addBlockedKeyword}
                      className="px-4 py-2 rounded-full border border-white/[0.12] bg-surface hover:bg-elevated text-xs font-medium text-ink cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>
                  {parentalConfig.blockedKeywords.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {parentalConfig.blockedKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/[0.1] bg-surface text-xs text-ink"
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

                {/* Specific Categories */}
                <div className="space-y-3 pt-4 border-t border-white/[0.07]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-medium text-ink">
                      Categorias da lista ({parentalConfig.blockedCategoryIds.length} bloqueadas)
                    </p>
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
                          className={`px-3 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                            catScope === s.id
                              ? 'bg-accent text-accent-fg border-transparent font-semibold'
                              : 'border-white/[0.1] text-muted hover:text-ink'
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
                    className="w-full sm:max-w-xs px-3.5 py-2 rounded-full bg-surface border border-white/[0.1] text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
                  />

                  <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    {scopedCategories.map((cat) => {
                      const locked = parentalConfig.blockedCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          data-focusable="true"
                          onClick={() => toggleBlockedCategory(cat.id)}
                          className="w-full flex items-center justify-between gap-2 py-2.5 px-2 text-left text-xs cursor-pointer transition hover:bg-white/[0.025]"
                        >
                          <span className={`truncate ${locked ? 'text-ink font-medium' : 'text-muted'}`}>
                            {cat.name}
                          </span>
                          {locked ? (
                            <LockSimple size={13} weight="fill" className="text-live shrink-0" />
                          ) : (
                            <span className="font-mono-meta text-[11px] text-muted/60 shrink-0">{cat.count}</span>
                          )}
                        </button>
                      );
                    })}
                    {scopedCategories.length === 0 && (
                      <p className="text-xs text-muted py-4">Nenhuma categoria encontrada.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: INÍCIO & ARTES HD                                       */}
          {/* ============================================================== */}
          {tab === 'home_meta' && (
            <div>
              <SectionLabel num="01" title="Carrossel da Página Inicial" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialPillRow
                  label="Velocidade do carrossel"
                  hint="Intervalo automático entre os destaques da Home."
                  value={userPrefs.home.carouselIntervalSec}
                  options={[
                    { value: 0, label: 'Manual' },
                    { value: 7, label: '7s' },
                    { value: 12, label: '12s' },
                    { value: 15, label: '15s' },
                    { value: 25, label: '25s' },
                  ]}
                  onChange={(carouselIntervalSec) =>
                    onUpdateUserPrefs({
                      ...userPrefs,
                      home: { ...userPrefs.home, carouselIntervalSec },
                    })
                  }
                />

                <EditorialPillRow
                  label="Fonte dos destaques"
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

              <SectionLabel
                num="02"
                title="Seções Visíveis & Ordem da Home"
                right={
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() =>
                      onUpdateUserPrefs({
                        ...userPrefs,
                        home: { ...userPrefs.home, sectionOrder: [...DEFAULT_HOME_SECTION_ORDER] },
                      })
                    }
                    className="font-mono-meta text-[11px] text-muted hover:text-ink transition cursor-pointer"
                  >
                    Restaurar ordem
                  </button>
                }
              />
              {(() => {
                const orderedVisibleIds = userPrefs.home.sectionOrder.filter((id) =>
                  Boolean(HOME_SECTION_META[id])
                );
                const moveHomeSection = (visibleIdx: number, delta: -1 | 1) => {
                  const targetIdx = visibleIdx + delta;
                  if (targetIdx < 0 || targetIdx >= orderedVisibleIds.length) return;
                  const nextVisible = [...orderedVisibleIds];
                  [nextVisible[visibleIdx], nextVisible[targetIdx]] = [
                    nextVisible[targetIdx],
                    nextVisible[visibleIdx],
                  ];
                  const hiddenRemainder = userPrefs.home.sectionOrder.filter(
                    (id) => !HOME_SECTION_META[id]
                  );
                  onUpdateUserPrefs({
                    ...userPrefs,
                    home: { ...userPrefs.home, sectionOrder: [...nextVisible, ...hiddenRemainder] },
                  });
                };

                return (
                  <div className="divide-y divide-white/[0.06]">
                    {orderedVisibleIds.map((secId, idx) => {
                      const meta = HOME_SECTION_META[secId]!;
                      const checked = Boolean(userPrefs.home[meta.toggleKey]);
                      return (
                        <div
                          key={secId}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            data-focusable="true"
                            onClick={() =>
                              onUpdateUserPrefs({
                                ...userPrefs,
                                home: { ...userPrefs.home, [meta.toggleKey]: !checked },
                              })
                            }
                            className="flex items-center gap-3 flex-1 min-w-0 text-left px-2 -mx-2 py-1 rounded-xl hover:bg-white/[0.025] transition-colors cursor-pointer"
                          >
                            <span className="font-mono-meta text-[11px] text-muted w-5 shrink-0 tabular-nums">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${
                                checked ? 'bg-accent' : 'bg-elevated border border-white/[0.14]'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform ${
                                  checked ? 'translate-x-4 bg-accent-fg' : 'translate-x-0 bg-muted'
                                }`}
                              />
                            </span>
                            <span
                              className={`text-[13.5px] font-medium truncate ${
                                checked ? 'text-ink' : 'text-muted'
                              }`}
                            >
                              {meta.label}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              data-focusable="true"
                              disabled={idx === 0}
                              onClick={() => moveHomeSection(idx, -1)}
                              aria-label={`Mover ${meta.label} para cima`}
                              className="w-8 h-8 rounded-full border border-white/[0.1] text-ink hover:border-white/25 disabled:opacity-25 flex items-center justify-center transition cursor-pointer"
                            >
                              <ArrowUp size={13} weight="bold" />
                            </button>
                            <button
                              type="button"
                              data-focusable="true"
                              disabled={idx === orderedVisibleIds.length - 1}
                              onClick={() => moveHomeSection(idx, 1)}
                              aria-label={`Mover ${meta.label} para baixo`}
                              className="w-8 h-8 rounded-full border border-white/[0.1] text-ink hover:border-white/25 disabled:opacity-25 flex items-center justify-center transition cursor-pointer"
                            >
                              <ArrowDown size={13} weight="bold" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <SectionLabel
                num="03"
                title="Artes 16:9 & Sinopses (Carrossel)"
                right={
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      clearMetadataCache();
                      setCacheCount(0);
                      setTmdbStatus(null);
                    }}
                    className="font-mono-meta text-[11px] text-muted hover:text-ink transition cursor-pointer"
                  >
                    Limpar cache ({cacheCount})
                  </button>
                }
              />
              <div className="divide-y divide-white/[0.07]">
                <EditorialToggleRow
                  title="Detalhes da própria fonte (Filmes e Séries)"
                  description="Consulta metadados direto no servidor da sua lista (cache local 14 dias)."
                  checked={metadataSettings.enableSourceDetails}
                  onChange={(enableSourceDetails) => onUpdateMetadataSettings({ enableSourceDetails })}
                />

                <EditorialToggleRow
                  title="Artes 16:9 abertas para Séries (TVMaze)"
                  description="Gratuito e sem chave (CC BY-SA 4.0) para banners panorâmicos na Home."
                  checked={metadataSettings.enableOpenHeroArtwork}
                  onChange={(enableOpenHeroArtwork) => onUpdateMetadataSettings({ enableOpenHeroArtwork })}
                />

                <div className="py-2 space-y-3">
                  <EditorialToggleRow
                    title="Chave pessoal TMDB (opcional)"
                    description="Enriquece banners 16:9 e sinopses PT-BR apenas para itens da sua própria lista."
                    checked={metadataSettings.enableExternalProvider}
                    onChange={(enableExternalProvider) => {
                      setTmdbStatus(null);
                      onUpdateMetadataSettings({ enableExternalProvider });
                    }}
                  />

                  {metadataSettings.enableExternalProvider && (
                    <div className="pb-4 space-y-2.5 max-w-lg">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="password"
                          value={metadataSettings.tmdbApiKey}
                          onChange={(e) => {
                            setTmdbStatus(null);
                            onUpdateMetadataSettings({ tmdbApiKey: e.target.value });
                          }}
                          placeholder="TMDB API Key (v3) ou Read Access Token (v4)"
                          className="flex-1 px-3.5 py-2 rounded-full bg-surface border border-white/[0.1] text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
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
                          className="px-4 py-2 rounded-full bg-accent text-accent-fg text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {tmdbTesting ? 'Testando...' : 'Testar chave'}
                        </button>
                      </div>
                      {tmdbStatus && (
                        <p className={`text-xs ${tmdbStatus.ok ? 'text-accent' : 'text-live'}`}>
                          {tmdbStatus.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: PLAYER, TV & CATÁLOGOS                                  */}
          {/* ============================================================== */}
          {tab === 'catalogs' && (
            <div>
              <SectionLabel num="01" title="Player Interno & Motor de Vídeo" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialPillRow<PlayerEngineId>
                  label="Motor de reprodução"
                  hint={
                    !isNativeAndroidTvPlayerAvailable()
                      ? `${PLAYER_ENGINES[userPrefs.playerEngine].license} — No APK Android TV roda nativamente em hardware; nesta prévia Web usa fallback HTML5.`
                      : `${PLAYER_ENGINES[userPrefs.playerEngine].license} — ${PLAYER_ENGINES[userPrefs.playerEngine].description}`
                  }
                  value={userPrefs.playerEngine}
                  options={(Object.keys(PLAYER_ENGINES) as PlayerEngineId[]).map((id) => ({
                    value: id,
                    label: PLAYER_ENGINES[id].shortLabel,
                  }))}
                  onChange={(playerEngine) =>
                    onUpdateUserPrefs({ ...userPrefs, playerEngine })
                  }
                />

                <EditorialPillRow
                  label="Perfil de buffer (antitravamento)"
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
              </div>

              <SectionLabel num="02" title="TV ao Vivo & EPG" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialPillRow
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

                <EditorialPillRow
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

                <EditorialToggleRow
                  title="Agrupar sinais e versões repetidas (4K / FHD / HD / SD)"
                  description="Une canais e filmes duplicados em um único card com seletor rápido."
                  checked={groupDuplicates}
                  onChange={() => onToggleGroupDuplicates()}
                />
                <EditorialToggleRow
                  title="Exibir número dos canais"
                  checked={userPrefs.live.showChannelNumbers}
                  onChange={(showChannelNumbers) =>
                    onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, showChannelNumbers } })
                  }
                />
                <EditorialToggleRow
                  title="Exibir barra de progresso do EPG"
                  checked={userPrefs.live.showEpgProgress}
                  onChange={(showEpgProgress) =>
                    onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, showEpgProgress } })
                  }
                />
                <EditorialToggleRow
                  title="Auto-reproduzir prévia ao abrir TV ao Vivo"
                  checked={userPrefs.live.autoPlayLastChannel}
                  onChange={(autoPlayLastChannel) =>
                    onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, autoPlayLastChannel } })
                  }
                />
              </div>

              <SectionLabel num="03" title="Filmes & Séries" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialPillRow
                  label="Visualização de Filmes"
                  value={userPrefs.movies.viewMode}
                  options={[
                    { value: 'grid', label: 'Grade' },
                    { value: 'list', label: 'Lista' },
                  ]}
                  onChange={(viewMode) =>
                    onUpdateUserPrefs({ ...userPrefs, movies: { ...userPrefs.movies, viewMode } })
                  }
                />

                <EditorialPillRow
                  label="Ordenação padrão de Filmes"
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

                <EditorialPillRow
                  label="Visualização de Séries"
                  value={userPrefs.series.viewMode}
                  options={[
                    { value: 'grid', label: 'Grade' },
                    { value: 'list', label: 'Lista' },
                  ]}
                  onChange={(viewMode) =>
                    onUpdateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, viewMode } })
                  }
                />

                <EditorialPillRow
                  label="Ordenação padrão de Séries"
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

                <EditorialToggleRow
                  title="Auto-play próximo episódio"
                  checked={userPrefs.series.autoPlayNextEpisode}
                  onChange={(autoPlayNextEpisode) =>
                    onUpdateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, autoPlayNextEpisode } })
                  }
                />
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 5: CONTROLE REMOTO (MULTI-TV + CLIQUE LONGO)               */}
          {/* ============================================================== */}
          {tab === 'remote' && (
            <div>
              <SectionLabel num="01" title="Clique e Segure (OK / Enter)" />
              <div className="divide-y divide-white/[0.07]">
                <EditorialToggleRow
                  title="Menu rápido ao segurar OK / Enter"
                  description="Segure o botão central sobre qualquer filme, série ou canal para abrir Assistir, Favoritos, Trailer e Detalhes."
                  checked={remoteConfig.enableLongPress}
                  onChange={(enableLongPress) =>
                    updateRemoteConfig({ ...remoteConfig, enableLongPress })
                  }
                />

                {remoteConfig.enableLongPress && (
                  <EditorialPillRow<number>
                    label="Tempo segurando o botão"
                    value={remoteConfig.longPressDurationMs}
                    options={[
                      { value: 800, label: '0,8s' },
                      { value: 1500, label: '1,5s' },
                      { value: 3000, label: '3,0s' },
                    ]}
                    onChange={(longPressDurationMs: number) =>
                      updateRemoteConfig({ ...remoteConfig, longPressDurationMs })
                    }
                  />
                )}
              </div>

              <SectionLabel
                num="02"
                title="Testador ao Vivo"
                right={
                  <span className="inline-flex items-center gap-1.5 font-mono-meta text-[11px] text-accent">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                    Escutando
                  </span>
                }
              />
              <div className="py-5 space-y-3">
                <p className="text-xs text-muted">
                  Aperte qualquer tecla no teclado ou botão no controle remoto para verificar o sinal recebido.
                </p>
                {lastTelemetry ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 py-3 px-4 rounded-xl border border-white/[0.08] bg-surface font-mono-meta text-xs">
                    <div>
                      <span className="text-muted mr-2">Botão:</span>
                      <span className="text-ink font-semibold">{lastTelemetry.label}</span>
                    </div>
                    <div>
                      <span className="text-muted mr-2">Ação:</span>
                      <span className="text-accent font-semibold">
                        {lastTelemetry.action
                          ? `${lastTelemetry.action.toUpperCase()} (${lastTelemetry.kind === 'longpress' ? 'Segure' : 'Clique'})`
                          : 'Livre'}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted">keyCode {lastTelemetry.keyCode}</span>
                  </div>
                ) : (
                  <div className="py-4 px-4 rounded-xl border border-dashed border-white/[0.12] text-xs text-muted flex items-center gap-2">
                    <Keyboard size={15} className="text-muted shrink-0" />
                    <span>Pressione setas, Enter, M, Esc ou qualquer tecla do controle...</span>
                  </div>
                )}
              </div>

              <SectionLabel
                num="03"
                title="Mapeamento Multi-TV"
                right={
                  Object.keys(remoteConfig.customBindings).length > 0 ? (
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
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink transition cursor-pointer"
                    >
                      <ArrowCounterClockwise size={12} />
                      <span>Restaurar padrão</span>
                    </button>
                  ) : null
                }
              />
              <div className="divide-y divide-white/[0.07]">
                {REMOTE_ACTIONS_META.map((meta) => {
                  const custom = remoteConfig.customBindings[meta.id];
                  const isCapturing = capturingAction === meta.id;
                  return (
                    <div
                      key={meta.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-ink">{meta.label}</p>
                        <p className="text-xs text-muted">{meta.description}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <span
                          className={`font-mono-meta text-[11px] ${
                            custom ? 'text-accent font-semibold' : 'text-muted'
                          }`}
                        >
                          {custom ? custom.label : meta.defaultLabel}
                        </span>

                        <button
                          type="button"
                          data-focusable="true"
                          onClick={() => setCapturingAction(isCapturing ? null : meta.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                            isCapturing
                              ? 'bg-accent text-accent-fg border-transparent font-bold animate-pulse'
                              : 'border-white/[0.12] bg-surface hover:border-white/25 text-ink'
                          }`}
                        >
                          {isCapturing ? 'Aperte...' : 'Mapear'}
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
                            title="Voltar ao padrão"
                            className="p-1.5 rounded-full border border-white/[0.1] text-muted hover:text-live cursor-pointer"
                          >
                            <X size={13} weight="bold" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {capturingAction && (
                <div className="fixed inset-0 z-[95] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                  <div className="w-full max-w-sm rounded-2xl bg-surface border border-accent/60 p-6 text-center space-y-4 shadow-2xl">
                    <h3 className="font-display text-lg font-bold text-ink">
                      Pressione o botão desejado
                    </h3>
                    <p className="text-xs text-muted leading-relaxed">
                      Mapeando:{' '}
                      <strong className="text-accent">
                        {REMOTE_ACTIONS_META.find((m) => m.id === capturingAction)?.label}
                      </strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => setCapturingAction(null)}
                      className="px-5 py-2 rounded-full border border-white/[0.14] text-xs font-medium text-ink hover:bg-elevated cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 6: MINHAS PLAYLISTS                                        */}
          {/* ============================================================== */}
          {tab === 'playlists' && (
            <div>
              <SectionLabel
                num="01"
                title={`Listas configuradas (${playlists.length})`}
                right={
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onOpenAddModal}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent text-accent-fg text-xs font-bold hover:brightness-105 transition cursor-pointer"
                  >
                    <Plus size={13} weight="bold" />
                    Nova Lista
                  </button>
                }
              />

              <div className="divide-y divide-white/[0.07]">
                {playlists.map((pl) => {
                  const isActive = pl.id === activePlaylistId;
                  const isSyncing = syncingId === pl.id;
                  return (
                    <div
                      key={pl.id}
                      className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-display text-[15px] font-semibold text-ink truncate">
                            {pl.name}
                          </span>
                          <span className="font-mono-meta text-[10.5px] uppercase text-muted">
                            {pl.type === 'xtream' ? 'Xtream API' : pl.type === 'm3u' ? 'M3U' : 'Demo'}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1.5 font-mono-meta text-[11px] text-accent">
                              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                              Ativa
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted truncate">
                          {pl.type === 'xtream'
                            ? `${pl.xtream?.serverUrl} · ${pl.xtream?.username}`
                            : pl.type === 'm3u'
                              ? pl.m3u?.url || pl.m3u?.fileName || 'Arquivo local'
                              : 'Streams públicos de demonstração'}
                        </p>
                        {pl.stats && (
                          <p className="font-mono-meta text-[11px] text-muted/75 tabular-nums">
                            {pl.stats.live} canais · {pl.stats.movies} filmes · {pl.stats.series} séries
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {!isActive && (
                          <button
                            type="button"
                            data-focusable="true"
                            onClick={() => onSelectPlaylist(pl.id)}
                            className="px-4 py-1.5 rounded-full bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                          >
                            Usar
                          </button>
                        )}
                        <button
                          type="button"
                          data-focusable="true"
                          onClick={() => onEditPlaylist(pl)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-white/[0.12] bg-surface hover:border-white/25 text-xs font-medium text-ink transition cursor-pointer"
                        >
                          <PencilSimple size={12} weight="bold" />
                          Editar
                        </button>
                        <button
                          type="button"
                          data-focusable="true"
                          disabled={isSyncing}
                          onClick={() => onRefreshPlaylist(pl)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-white/[0.12] bg-surface hover:border-white/25 text-xs font-medium text-ink disabled:opacity-50 transition cursor-pointer"
                        >
                          <ArrowClockwise size={12} weight="bold" className={isSyncing ? 'animate-spin' : ''} />
                          Atualizar
                        </button>
                        <button
                          type="button"
                          data-focusable="true"
                          onClick={() => onDeletePlaylist(pl.id)}
                          className="p-2 rounded-full border border-white/[0.1] text-muted hover:text-live hover:border-live/40 transition cursor-pointer"
                          title="Remover lista"
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
