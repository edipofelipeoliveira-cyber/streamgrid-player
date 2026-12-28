import React, { useMemo, useState } from 'react';
import {
  ArrowClockwise,
  ArrowLeft,
  CaretRight,
  Check,
  FilmSlate,
  HardDrives,
  House,
  Key,
  LockOpen,
  LockSimple,
  MonitorPlay,
  Palette,
  Plus,
  ShieldCheck,
  Smiley,
  Sparkle,
  Television,
  Trash,
  User,
  X,
} from '@phosphor-icons/react';
import {
  DEFAULT_USER_PREFERENCES,
  MAX_PROFILES,
  SKELETON_THEMES,
  type AccentId,
  type CategoryItem,
  type CustomThemePalette,
  type MetadataSettings,
  type ParentalConfig,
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

interface SettingsViewProps {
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
  onRefreshPlaylist: (pl: PlaylistSource) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenAddModal: () => void;
  onBack?: () => void;
}

type SettingsTab = 'appearance' | 'parental' | 'home_meta' | 'catalogs' | 'playlists';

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
    data-focusable="true"
    onClick={() => onChange(!checked)}
    className="w-full min-h-[54px] flex items-center justify-between gap-4 px-4 py-3 rounded-[12px] bg-elevated/70 hover:bg-elevated border border-white/10 text-left transition cursor-pointer"
  >
    <div className="min-w-0">
      <p className="text-[13px] sm:text-sm font-semibold text-ink leading-snug">{title}</p>
      {description && <p className="text-[11px] sm:text-xs text-muted mt-0.5 leading-relaxed">{description}</p>}
    </div>
    <span
      aria-hidden="true"
      className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${
        checked ? 'bg-accent' : 'bg-canvas border border-white/15'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform shadow ${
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
    <div className="space-y-2">
      <div>
        <p className="text-[13px] font-semibold text-ink">{label}</p>
        {hint && <p className="text-[11px] text-muted mt-0.5">{hint}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              data-focusable="true"
              onClick={() => onChange(opt.value)}
              className={`px-3.5 py-2 rounded-[10px] text-xs font-semibold border transition cursor-pointer ${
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
  onRefreshPlaylist,
  onDeletePlaylist,
  onOpenAddModal,
  onBack,
}) => {
  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [catScope, setCatScope] = useState<'live' | 'vod' | 'series'>('live');
  const [catFilter, setCatFilter] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [cacheCount, setCacheCount] = useState(() => getMetadataCacheCount());
  const [confirmReset, setConfirmReset] = useState(false);
  const [tmdbTesting, setTmdbTesting] = useState(false);
  const [tmdbStatus, setTmdbStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const isTopDock = userPrefs.navLayout === 'top';
  const activeThemeMeta = SKELETON_THEMES.find((t) => t.id === accent) || SKELETON_THEMES[0];
  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || playlists[0];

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
    summary: string;
    description: string;
    icon: React.ReactNode;
    statusDot?: 'accent' | 'live' | null;
  }[] = [
    {
      id: 'appearance',
      label: 'Perfil & Visual',
      shortLabel: 'Visual',
      summary: `${profileName} • ${hasCustomPaletteOverrides(accent, customPalette) ? 'Personalizado' : activeThemeMeta.label}`,
      description: 'Perfis isolados, posição da barra flutuante, temas prontos e cores por área.',
      icon: <Palette size={19} weight="regular" />,
    },
    {
      id: 'parental',
      label: 'Controle Parental',
      shortLabel: 'Parental',
      summary: parentalConfig.enabled
        ? hasParentalPin
          ? parentalUnlocked
            ? 'Sessão liberada'
            : 'Protegido por PIN'
          : 'Ativo (sem PIN)'
        : 'Desativado',
      description: 'PIN mestre de 4 dígitos, bloqueio automático +18/Terror, categorias travadas e VISTUNO KIDS.',
      icon: <ShieldCheck size={19} weight="regular" />,
      statusDot: parentalConfig.enabled ? (parentalUnlocked ? 'live' : 'accent') : null,
    },
    {
      id: 'home_meta',
      label: 'Início & Artes HD',
      shortLabel: 'Início',
      summary: `${userPrefs.home.carouselIntervalSec === 0 ? 'Manual' : `${userPrefs.home.carouselIntervalSec}s`} • ${
        metadataSettings.enableExternalProvider && metadataSettings.tmdbApiKey ? 'TMDB HD' : 'Fonte + TVMaze'
      }`,
      description: 'Carrossel Full-Bleed da tela inicial e enriquecimento legal de banners 16:9 e sinopses.',
      icon: <Sparkle size={19} weight="regular" />,
    },
    {
      id: 'catalogs',
      label: 'TV, Filmes & Séries',
      shortLabel: 'Catálogos',
      summary: `Sinal ${userPrefs.live.preferredQuality.toUpperCase()} • ${groupDuplicates ? 'Agrupado' : 'Individual'}`,
      description: 'Preferências do guia EPG, qualidade preferida do sinal, ordenação padrão e auto-play.',
      icon: <Television size={19} weight="regular" />,
    },
    {
      id: 'playlists',
      label: 'Minhas Playlists',
      shortLabel: 'Listas',
      summary: `${playlists.length} ${playlists.length === 1 ? 'lista' : 'listas'}${activePlaylist ? ` • ${activePlaylist.name}` : ''}`,
      description: 'Gerencie suas conexões Xtream Codes e M3U, atualize o catálogo ou adicione novas listas.',
      icon: <HardDrives size={19} weight="regular" />,
    },
  ];

  const activeNavMeta = navItems.find((i) => i.id === tab) || navItems[0];

  return (
    <div
      className={`flex-1 flex flex-col ${
        isTopDock ? '' : 'md:flex-row'
      } min-h-0 overflow-hidden bg-canvas text-ink`}
    >
      {/* MOBILE FLOATING CATEGORY STRIP (< md) */}
      <div className="md:hidden shrink-0 px-3 pt-3 pb-1">
        <div className="rounded-[14px] bg-surface border border-white/10 p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
                  active ? 'bg-accent text-accent-fg font-bold' : 'text-muted hover:text-ink'
                }`}
              >
                {item.icon}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* DESKTOP / SMART TV SEQUENTIAL FLOATING MENU — Adapts automatically to Side Dock or Top Dock! */}
      {isTopDock ? (
        <div className="hidden md:flex shrink-0 px-4 pt-1 pb-2 justify-center z-10 tv-dock-seq-top">
          <nav
            aria-label="Menu de Configurações"
            className="w-full max-w-6xl rounded-[18px] bg-surface/95 backdrop-blur-md border border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.42)] px-3 py-2 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1">
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => setTab(item.id)}
                    className={`relative shrink-0 flex items-center gap-2.5 px-3.5 py-2 rounded-[12px] text-left transition cursor-pointer ${
                      active
                        ? 'bg-elevated text-ink'
                        : 'text-muted hover:text-ink hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className={active ? 'text-accent' : 'text-muted'}>{item.icon}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-tight whitespace-nowrap flex items-center gap-1.5">
                        <span>{item.label}</span>
                        {item.statusDot && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              item.statusDot === 'accent' ? 'bg-accent' : 'bg-live'
                            }`}
                          />
                        )}
                      </p>
                      <p className="text-[10px] text-muted truncate max-w-[140px] mt-0.5">{item.summary}</p>
                    </div>
                    {active && (
                      <span className="absolute bottom-0.5 left-3 right-3 h-[2.5px] rounded-full bg-accent" />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-focusable="true"
              onClick={onOpenAddModal}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[12px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
            >
              <Plus size={15} weight="bold" />
              Nova Lista
            </button>
          </nav>
        </div>
      ) : (
        <aside
          aria-label="Menu de Configurações"
          className="hidden md:flex w-[272px] lg:w-[296px] shrink-0 my-3 ml-3 rounded-[20px] bg-surface/95 backdrop-blur-md border border-white/10 shadow-[0_14px_36px_rgba(0,0,0,0.44)] flex-col justify-between overflow-hidden z-10 tv-dock-seq-side"
        >
          <div className="flex flex-col min-h-0 flex-1">
            {/* Panel Header */}
            <div className="px-4 pt-5 pb-4 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {onBack && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onBack}
                    title="Voltar"
                    className="w-8 h-8 rounded-[10px] bg-elevated hover:bg-elevated/80 border border-white/10 text-ink flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ArrowLeft size={15} weight="bold" />
                  </button>
                )}
                <div className="min-w-0">
                  <h1 className="font-display text-base font-bold text-ink truncate">Configurações</h1>
                  <p className="text-[11px] text-muted truncate">Perfil: {profileName}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenProfileSwitcher}
                title="Trocar perfil"
                className="rounded-[9px] shrink-0 cursor-pointer"
              >
                <ProfileAvatar
                  avatarId={activeProfile.avatarId}
                  customImageUrl={activeProfile.customAvatarDataUrl}
                  name={profileName}
                  size="xs"
                />
              </button>
            </div>

            {/* 5 Large TV-Focused Sequential Menu Cards */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => setTab(item.id)}
                    className={`relative w-full flex items-center gap-3 px-3.5 py-3.5 rounded-[14px] text-left transition cursor-pointer ${
                      active
                        ? 'bg-elevated text-ink'
                        : 'text-muted hover:text-ink hover:bg-white/[0.04]'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-3 bottom-3 w-[3.5px] rounded-r-full bg-accent" />
                    )}
                    <span
                      className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 border ${
                        active
                          ? 'bg-accent/15 border-accent/40 text-accent'
                          : 'bg-canvas border-white/10 text-muted'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-ink truncate flex items-center gap-1.5">
                        <span>{item.label}</span>
                        {item.statusDot && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              item.statusDot === 'accent' ? 'bg-accent' : 'bg-live'
                            }`}
                          />
                        )}
                      </p>
                      <p className="text-[11px] text-muted truncate mt-0.5">{item.summary}</p>
                    </div>
                    <CaretRight
                      size={14}
                      weight="bold"
                      className={`shrink-0 transition ${active ? 'text-accent translate-x-0.5' : 'opacity-30'}`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Quick Action */}
          <div className="p-3 border-t border-white/10 space-y-2">
            <button
              type="button"
              data-focusable="true"
              onClick={onOpenAddModal}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[12px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
            >
              <Plus size={15} weight="bold" />
              Adicionar Nova Lista
            </button>
            <p className="text-[10px] text-muted text-center">
              ↑ ↓ Navegar • OK Selecionar • Voltar Sair
            </p>
          </div>
        </aside>
      )}

      {/* RIGHT / MAIN DETAIL VIEWPORT */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 lg:px-10 py-5 sm:py-6">
        <div key={tab} className="max-w-5xl mx-auto space-y-5 pb-12 tv-panel-enter">
          {/* Active Category Hero Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 text-accent text-xs font-semibold uppercase tracking-[0.1em]">
                {activeNavMeta.icon}
                <span>Configurações</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-ink mt-1">
                {activeNavMeta.label}
              </h2>
              <p className="text-xs sm:text-[13px] text-muted mt-0.5">{activeNavMeta.description}</p>
            </div>

            <button
              type="button"
              onClick={onOpenAddModal}
              className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-accent text-accent-fg text-xs font-bold cursor-pointer shrink-0"
            >
              <Plus size={14} weight="bold" />
              Nova Lista
            </button>
          </div>

          {/* ============================================================== */}
          {/* SECTION 1: PROFILE, FLOATING DOCK & COLOR STUDIO               */}
          {/* ============================================================== */}
          {tab === 'appearance' && (
            <div className="space-y-5">
              {/* Active Profile Card */}
              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ProfileAvatar
                      avatarId={activeProfile.avatarId}
                      customImageUrl={activeProfile.customAvatarDataUrl}
                      name={activeProfile.name}
                      size="md"
                      showSlotHint={true}
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
                        <User size={15} weight="regular" className="text-accent" />
                        Perfil Ativo ({profilesCount}/{MAX_PROFILES})
                      </h3>
                      <p className="text-xs text-muted mt-0.5">
                        Favoritos, histórico, buscas, tema, barra flutuante e controle parental ficam isolados neste perfil.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onOpenProfileSwitcher}
                    className="px-4 py-2.5 rounded-[10px] bg-accent text-accent-fg text-xs font-bold cursor-pointer shrink-0"
                  >
                    Trocar ou Gerenciar Perfis
                  </button>
                </div>

                <div className="pt-3 border-t border-white/10">
                  <label className="block text-xs font-medium text-muted mb-1.5">Nome deste perfil</label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => onChangeProfileName(e.target.value)}
                    placeholder="Ex.: Eduardo"
                    className="w-full sm:max-w-sm px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-sm text-ink placeholder-muted"
                  />
                </div>
              </section>

              {/* Floating Navigation Dock Position (Side vs Top) */}
              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-3.5">
                <div>
                  <h3 className="font-display text-sm font-semibold text-ink">
                    Posição da Barra Flutuante (TV / Desktop)
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    O menu de Configurações também acompanha automaticamente em sequência da barra escolhida.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => onUpdateUserPrefs({ ...userPrefs, navLayout: 'side' })}
                    className={`p-4 rounded-[12px] border text-left transition cursor-pointer flex items-center gap-3.5 ${
                      userPrefs.navLayout === 'side'
                        ? 'bg-elevated border-accent'
                        : 'bg-canvas border-white/10 hover:bg-elevated'
                    }`}
                  >
                    <div className="w-16 h-11 rounded-[8px] bg-surface border border-white/10 p-1.5 flex items-center gap-1.5 shrink-0">
                      <div className="w-2.5 h-full rounded-[4px] bg-accent" />
                      <div className="w-4 h-full rounded-[4px] bg-accent/35" />
                      <div className="flex-1 h-full rounded-[4px] bg-white/[0.06]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink">Lateral Flutuante</p>
                      <p className="text-[11px] text-muted mt-0.5">Menu em coluna dupla à esquerda (ideal para TV).</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => onUpdateUserPrefs({ ...userPrefs, navLayout: 'top' })}
                    className={`p-4 rounded-[12px] border text-left transition cursor-pointer flex items-center gap-3.5 ${
                      userPrefs.navLayout === 'top'
                        ? 'bg-elevated border-accent'
                        : 'bg-canvas border-white/10 hover:bg-elevated'
                    }`}
                  >
                    <div className="w-16 h-11 rounded-[8px] bg-surface border border-white/10 p-1.5 flex flex-col gap-1 shrink-0">
                      <div className="w-full h-2 rounded-[3px] bg-accent" />
                      <div className="w-full h-2 rounded-[3px] bg-accent/35" />
                      <div className="flex-1 w-full rounded-[3px] bg-white/[0.06]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink">Topo Flutuante</p>
                      <p className="text-[11px] text-muted mt-0.5">Menu horizontal em sequência na parte superior.</p>
                    </div>
                  </button>
                </div>
              </section>

              {/* Preset Themes */}
              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
                      <Palette size={16} weight="regular" className="text-accent" />
                      Temas Prontos
                      {hasCustomPaletteOverrides(accent, customPalette) && (
                        <span className="px-2 py-0.5 rounded-[5px] bg-accent/15 text-accent text-[10px] font-bold uppercase">
                          Personalizado
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      Aplique uma paleta inteira com 1 clique ou personalize cada cor abaixo.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {SKELETON_THEMES.map((theme) => {
                    const selected = theme.id === accent;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        data-focusable="true"
                        onClick={() => onChangeAccent(theme.id)}
                        className={`p-3.5 rounded-[12px] border text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                          selected
                            ? 'bg-elevated border-accent'
                            : 'bg-canvas border-white/10 hover:bg-elevated'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-semibold text-ink">{theme.label}</span>
                          <span className="flex items-center gap-1.5">
                            <span className="flex items-center -space-x-1">
                              {theme.swatches.map((hex, i) => (
                                <span
                                  key={i}
                                  className="w-3.5 h-3.5 rounded-full border border-black/50"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            {selected && <Check size={14} weight="bold" className="text-accent shrink-0" />}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted leading-snug">{theme.tagline}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Custom Color Studio */}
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
                    desc: 'Botões principais (Assistir), borda de foco dos cards, aba ativa e barras de progresso.',
                    presets: ['#25DCC3', '#477CF5', '#E5484D', '#F59E0B', '#A855F7', '#10B981', '#EC4899'],
                  },
                  {
                    key: 'bgCanvas',
                    label: 'Fundo Principal (Canvas)',
                    desc: 'Cor de fundo geral das páginas (Início, Filmes, Séries, TV e Busca).',
                    presets: ['#080D16', '#000000', '#0D0B08', '#060E0C', '#0E0F17', '#111827', '#18181B'],
                  },
                  {
                    key: 'bgSurface',
                    label: 'Menu Flutuante, Barras e Painéis',
                    desc: 'Barra flutuante, menu de configurações, barra mobile e modais.',
                    presets: ['#101827', '#0B0F17', '#150D11', '#0C1A16', '#181825', '#1F2937', '#27272A'],
                  },
                  {
                    key: 'bgElevated',
                    label: 'Cards, Campos e Botões Secundários',
                    desc: 'Botão Minha Lista, caixas de busca, seletores e superfícies elevadas.',
                    presets: ['#172235', '#151C2A', '#22151B', '#142822', '#232538', '#334155', '#3F3F46'],
                  },
                  {
                    key: 'textPrimary',
                    label: 'Texto Principal',
                    desc: 'Títulos de filmes, séries, canais e rótulos de destaque.',
                    presets: ['#F4F7FB', '#FFFFFF', '#E2E8F0', '#FAF5EE', '#CDD6F4', '#FEF08A'],
                  },
                  {
                    key: 'textSecondary',
                    label: 'Texto Secundário',
                    desc: 'Metadados como ano, categoria, duração e descrições sutis.',
                    presets: ['#8996A8', '#94A3B8', '#A1A1AA', '#9399B2', '#A39686', '#8AA19B'],
                  },
                  {
                    key: 'accentLive',
                    label: 'Indicador Ao Vivo & Alertas',
                    desc: 'Selo AO VIVO, coração de favoritos e avisos do controle parental.',
                    presets: ['#E5484D', '#EF4444', '#F43F5E', '#FB7185', '#F97316', '#22C55E'],
                  },
                ];

                return (
                  <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-ink">
                          Personalizar Cores por Área
                        </h3>
                        <p className="text-xs text-muted mt-0.5">
                          Ajuste cada parte do visual do VISTUNO — tudo atualiza em tempo real.
                        </p>
                      </div>
                      {isCustomized && (
                        <button
                          type="button"
                          data-focusable="true"
                          onClick={onResetCustomPalette}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                        >
                          <ArrowClockwise size={13} weight="bold" />
                          Voltar às cores do tema
                        </button>
                      )}
                    </div>

                    {/* Live Mini Preview */}
                    <div
                      className="rounded-[12px] border border-white/15 overflow-hidden flex flex-col sm:flex-row"
                      style={{ backgroundColor: activePalette.bgCanvas }}
                    >
                      <div
                        className="sm:w-14 p-2.5 flex sm:flex-col items-center justify-center gap-2.5 border-b sm:border-b-0 sm:border-r border-white/10"
                        style={{ backgroundColor: activePalette.bgSurface }}
                      >
                        <span
                          className="w-7 h-7 rounded-[8px] flex items-center justify-center relative"
                          style={{ backgroundColor: activePalette.bgElevated }}
                        >
                          <span
                            className="hidden sm:block absolute -left-2.5 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                            style={{ backgroundColor: activePalette.accentPrimary }}
                          />
                          <House size={14} weight="fill" style={{ color: activePalette.accentPrimary }} />
                        </span>
                        <Television size={14} style={{ color: activePalette.textSecondary }} />
                        <FilmSlate size={14} style={{ color: activePalette.textSecondary }} />
                      </div>

                      <div className="flex-1 p-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wider text-white"
                              style={{ backgroundColor: activePalette.accentLive }}
                            >
                              AO VIVO
                            </span>
                            <span className="text-[11px] font-medium" style={{ color: activePalette.textSecondary }}>
                              Pré-visualização do tema
                            </span>
                          </div>
                          <p className="font-display text-base font-bold truncate" style={{ color: activePalette.textPrimary }}>
                            Sua interface do seu jeito
                          </p>
                          <div className="flex items-center gap-2 pt-1">
                            <span
                              className="px-3 py-1.5 rounded-[8px] text-xs font-bold"
                              style={{ backgroundColor: activePalette.accentPrimary, color: previewBtnFg }}
                            >
                              ▶ Assistir
                            </span>
                            <span
                              className="px-3 py-1.5 rounded-[8px] text-xs font-semibold border border-white/10"
                              style={{ backgroundColor: activePalette.bgElevated, color: activePalette.textPrimary }}
                            >
                              + Minha Lista
                            </span>
                          </div>
                        </div>

                        <div
                          className="w-24 h-16 rounded-[10px] p-2 flex flex-col justify-end shrink-0"
                          style={{
                            backgroundColor: activePalette.bgSurface,
                            outline: `2px solid ${activePalette.accentPrimary}`,
                            outlineOffset: '2px',
                          }}
                        >
                          <span className="text-[10px] font-semibold truncate" style={{ color: activePalette.textPrimary }}>
                            Card em foco
                          </span>
                          <span className="text-[9px] truncate" style={{ color: activePalette.textSecondary }}>
                            2026 • 4K
                          </span>
                        </div>
                      </div>
                    </div>

                    {!contrastOk && (
                      <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-[10px] px-3.5 py-2.5">
                        Atenção: o contraste entre o <strong>Fundo Principal</strong> e o <strong>Texto Principal</strong> está baixo para leitura na TV.
                      </p>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {colorControls.map((ctrl) => {
                        const val = activePalette[ctrl.key];
                        return (
                          <div
                            key={ctrl.key}
                            className="p-3.5 rounded-[12px] bg-canvas border border-white/10 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink">{ctrl.label}</p>
                                <p className="text-[11px] text-muted mt-0.5 leading-snug">{ctrl.desc}</p>
                              </div>

                              <label className="relative shrink-0 cursor-pointer flex items-center gap-2 px-2 py-1 rounded-[8px] bg-elevated border border-white/10">
                                <input
                                  type="color"
                                  value={val}
                                  onChange={(e) => onUpdateCustomPalette({ [ctrl.key]: e.target.value.toUpperCase() })}
                                  aria-label={ctrl.label}
                                  className="w-6 h-6 rounded-[5px] border-0 bg-transparent cursor-pointer p-0"
                                />
                                <span className="text-[11px] font-mono text-ink uppercase">{val}</span>
                              </label>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                              {ctrl.presets.map((hex) => {
                                const isHit = val.toUpperCase() === hex.toUpperCase();
                                return (
                                  <button
                                    key={hex}
                                    type="button"
                                    title={hex}
                                    onClick={() => onUpdateCustomPalette({ [ctrl.key]: hex })}
                                    className={`w-5 h-5 rounded-full border transition cursor-pointer ${
                                      isHit ? 'scale-110 border-white ring-2 ring-accent/70' : 'border-white/25 hover:scale-110'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* Reset Preferences */}
              <section className="rounded-[14px] bg-surface border border-white/10 p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-ink">Restaurar preferências deste perfil</h3>
                  <p className="text-xs text-muted mt-0.5">
                    Restaura barra lateral, ordem da Home e opções de catálogo (sem apagar playlists ou favoritos).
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
                      className="px-4 py-2 rounded-[10px] bg-live text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmar restauração
                    </button>
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setConfirmReset(false)}
                      className="px-3.5 py-2 rounded-[10px] bg-elevated border border-white/10 text-xs text-ink cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => setConfirmReset(true)}
                    className="px-4 py-2 rounded-[10px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Restaurar padrões
                  </button>
                )}
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 2: GLOBAL PARENTAL CONTROL                             */}
          {/* ============================================================== */}
          {tab === 'parental' && (
            <div className="space-y-5">
              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                <TvToggleRow
                  title="Controle Parental Global (App Inteiro)"
                  description="Protege TV ao Vivo, Filmes, Séries, Busca, Início, Configurações e o Modo Infantil com um único PIN de 4 dígitos."
                  checked={parentalConfig.enabled}
                  onChange={(enabled) => onUpdateParentalConfig({ enabled })}
                />

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onSetupOrChangePin}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                  >
                    <Key size={15} weight="bold" />
                    {hasParentalPin ? 'Alterar PIN de 4 dígitos' : 'Criar PIN Mestre (4 dígitos)'}
                  </button>

                  {hasParentalPin && (
                    <>
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={onToggleParentalSessionLock}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                      >
                        {parentalUnlocked ? (
                          <>
                            <LockSimple size={14} weight="fill" className="text-accent" />
                            Trancar sessão agora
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
                        data-focusable="true"
                        onClick={onClearParentalPin}
                        className="px-3.5 py-2.5 rounded-[10px] bg-transparent hover:bg-live/15 border border-white/10 text-xs font-medium text-live cursor-pointer"
                      >
                        Remover PIN
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onOpenKidsMode}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer ml-auto"
                  >
                    <Smiley size={15} weight="fill" className="text-accent" />
                    Abrir VISTUNO KIDS
                  </button>
                </div>

                {hiddenByParentalCount > 0 && (
                  <p className="text-xs text-accent tabular-nums">
                    {hiddenByParentalCount} itens restritos estão ocultos no catálogo neste momento.
                  </p>
                )}
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-ink mb-1">Filtros Automáticos</h3>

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
                    description="Exige o PIN mestre para abrir esta tela ou alterar playlists."
                    checked={parentalConfig.protectSettings}
                    onChange={(protectSettings) => onUpdateParentalConfig({ protectSettings })}
                  />
                </section>

                <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">Comportamento do Bloqueio</h3>
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() => onUpdateParentalConfig({ mode: 'pin' })}
                        className={`p-3.5 rounded-[12px] border text-left cursor-pointer transition ${
                          parentalConfig.mode === 'pin'
                            ? 'bg-elevated border-accent'
                            : 'bg-canvas border-white/10 hover:bg-elevated'
                        }`}
                      >
                        <p className="text-xs font-semibold text-ink">Exigir PIN ao abrir</p>
                        <p className="text-[11px] text-muted mt-0.5">Mostra cadeado e pede PIN de 4 dígitos.</p>
                      </button>

                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() => onUpdateParentalConfig({ mode: 'hide' })}
                        className={`p-3.5 rounded-[12px] border text-left cursor-pointer transition ${
                          parentalConfig.mode === 'hide'
                            ? 'bg-elevated border-accent'
                            : 'bg-canvas border-white/10 hover:bg-elevated'
                        }`}
                      >
                        <p className="text-xs font-semibold text-ink">Ocultar completamente</p>
                        <p className="text-[11px] text-muted mt-0.5">Remove da listagem até desbloquear.</p>
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">Palavras-chave bloqueadas extras</h3>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={keywordInput}
                        onChange={(e) => setKeywordInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addBlockedKeyword()}
                        placeholder="Ex.: UFC, novela, aposta..."
                        className="flex-1 px-3 py-2 rounded-[10px] bg-canvas border border-white/10 text-xs text-ink placeholder-muted"
                      />
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={addBlockedKeyword}
                        className="px-4 py-2 rounded-[10px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                      >
                        Adicionar
                      </button>
                    </div>
                    {parentalConfig.blockedKeywords.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {parentalConfig.blockedKeywords.map((kw) => (
                          <span
                            key={kw}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-elevated border border-white/10 text-xs text-ink"
                          >
                            {kw}
                            <button
                              type="button"
                              onClick={() => removeBlockedKeyword(kw)}
                              className="text-muted hover:text-live cursor-pointer"
                            >
                              <X size={12} weight="bold" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>

              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">
                      Bloquear Categorias Específicas ({parentalConfig.blockedCategoryIds.length} marcadas)
                    </h3>
                    <p className="text-[12px] text-muted">
                      Escolha manualmente pastas da sua playlist para travar com o PIN mestre.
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
                        data-focusable="true"
                        onClick={() => setCatScope(s.id)}
                        className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer ${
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
                  className="w-full sm:max-w-xs px-3 py-2 rounded-[10px] bg-canvas border border-white/10 text-xs text-ink placeholder-muted"
                />

                <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pr-1">
                  {scopedCategories.map((cat) => {
                    const locked = parentalConfig.blockedCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-focusable="true"
                        onClick={() => toggleBlockedCategory(cat.id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] border text-left text-xs cursor-pointer transition ${
                          locked
                            ? 'bg-live/15 border-live/60 text-ink'
                            : 'bg-canvas border-white/10 text-muted hover:text-ink'
                        }`}
                      >
                        <span className="truncate">{cat.name}</span>
                        {locked ? (
                          <LockSimple size={14} weight="fill" className="text-live shrink-0" />
                        ) : (
                          <span className="text-[10px] tabular-nums opacity-60 shrink-0">{cat.count}</span>
                        )}
                      </button>
                    );
                  })}
                  {scopedCategories.length === 0 && (
                    <p className="text-xs text-muted col-span-full py-4">Nenhuma categoria encontrada.</p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 3: HOME CAROUSEL & HD METADATA ENRICHMENT              */}
          {/* ============================================================== */}
          {tab === 'home_meta' && (
            <div className="space-y-5">
              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-5">
                <TvPillGroup
                  label="Velocidade do Carrossel Full-Bleed"
                  hint="Tempo automático entre cada um dos 7 destaques no topo da página inicial."
                  value={userPrefs.home.carouselIntervalSec}
                  options={[
                    { value: 0, label: 'Manual' },
                    { value: 5, label: '5 seg' },
                    { value: 7, label: '7 seg' },
                    { value: 12, label: '12 seg (Padrão)' },
                    { value: 18, label: '18 seg' },
                  ]}
                  onChange={(carouselIntervalSec) =>
                    onUpdateUserPrefs({
                      ...userPrefs,
                      home: { ...userPrefs.home, carouselIntervalSec },
                    })
                  }
                />

                <div className="pt-4 border-t border-white/10">
                  <TvPillGroup
                    label="Conteúdo exibido no destaque do topo"
                    hint="Os 7 destaques rotacionam automaticamente a cada 24 horas."
                    value={userPrefs.home.heroSource}
                    options={[
                      { value: 'all', label: 'Filmes e Séries' },
                      { value: 'movies', label: 'Apenas Filmes' },
                      { value: 'series', label: 'Apenas Séries' },
                      { value: 'recent', label: 'Recém adicionados' },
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
                  Para ativar/desativar trilhos e mudar a ordem das seções na Home, use o botão <strong className="text-ink">Seções</strong> no topo da página inicial.
                </p>
              </section>

              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">
                      Artes 16:9 &amp; Metadados em Alta Qualidade (Carrossel da Home)
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      O VISTUNO atua apenas como reprodutor: melhora banners e sinopses de títulos já presentes na sua lista.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      clearMetadataCache();
                      setCacheCount(0);
                      setTmdbStatus(null);
                    }}
                    className="px-3.5 py-2 rounded-[10px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer tabular-nums"
                  >
                    Limpar cache ({cacheCount})
                  </button>
                </div>

                <div className="space-y-2.5">
                  <TvToggleRow
                    title="Camada 1 — Própria fonte (get_vod_info & get_series_info)"
                    description="Consulta sinopse, backdrop 16:9, elenco e duração direto no servidor da sua lista com cache local de 14 dias."
                    checked={metadataSettings.enableSourceDetails}
                    onChange={(enableSourceDetails) => onUpdateMetadataSettings({ enableSourceDetails })}
                  />

                  <TvToggleRow
                    title="Camada 2 — Artes 16:9 abertas para Séries (TVMaze CC BY-SA 4.0)"
                    description="Gratuito e sem chave. Busca fundos panorâmicos 1920×1080 apenas para séries do carrossel da Home."
                    checked={metadataSettings.enableOpenHeroArtwork}
                    onChange={(enableOpenHeroArtwork) => onUpdateMetadataSettings({ enableOpenHeroArtwork })}
                  />

                  <div className="rounded-[12px] bg-elevated/70 border border-white/10 p-4 space-y-3">
                    <TvToggleRow
                      title="Camada 3 (Opcional) — Artes 16:9 Cinema via TMDB (Chave Pessoal)"
                      description="Desbloqueia banners promocionais 16:9 limpos (Full HD) e sinopses em PT-BR para Filmes e Séries na Home. Uso comercial futuro exige licença TMDB."
                      checked={metadataSettings.enableExternalProvider}
                      onChange={(enableExternalProvider) => {
                        setTmdbStatus(null);
                        onUpdateMetadataSettings({ enableExternalProvider });
                      }}
                    />

                    {metadataSettings.enableExternalProvider && (
                      <div className="space-y-2.5 pt-1 px-1">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="password"
                            value={metadataSettings.tmdbApiKey}
                            onChange={(e) => {
                              setTmdbStatus(null);
                              onUpdateMetadataSettings({ tmdbApiKey: e.target.value });
                            }}
                            placeholder="Cole sua TMDB API Key (v3) ou Read Access Token (v4)"
                            className="flex-1 px-3.5 py-2.5 rounded-[10px] bg-canvas border border-white/10 text-xs text-ink placeholder-muted"
                          />
                          <button
                            type="button"
                            data-focusable="true"
                            disabled={tmdbTesting}
                            onClick={async () => {
                              setTmdbTesting(true);
                              const res = await testUserTmdbKey(metadataSettings.tmdbApiKey);
                              setTmdbStatus(res);
                              setTmdbTesting(false);
                            }}
                            className="px-4 py-2.5 rounded-[10px] bg-accent text-accent-fg text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {tmdbTesting ? 'Testando...' : 'Testar chave'}
                          </button>
                        </div>

                        {tmdbStatus && (
                          <p className={`text-xs font-medium ${tmdbStatus.ok ? 'text-accent' : 'text-live'}`}>
                            {tmdbStatus.message}
                          </p>
                        )}

                        <p className="text-[11px] text-muted leading-relaxed">
                          Para validar: crie conta gratuita em{' '}
                          <a
                            href="https://www.themoviedb.org/settings/api"
                            target="_blank"
                            rel="noreferrer"
                            className="text-accent underline"
                          >
                            themoviedb.org/settings/api
                          </a>{' '}
                          → copie a <em>API Key</em> ou <em>Read Access Token</em> e clique em <strong>Testar chave</strong>.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 4: LIVE TV, MOVIES & SERIES PREFERENCES                */}
          {/* ============================================================== */}
          {tab === 'catalogs' && (
            <div className="space-y-5">
              {/* Live TV */}
              <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
                  <Television size={17} weight="fill" className="text-accent" />
                  TV ao Vivo
                </h3>

                <TvPillGroup
                  label="Layout padrão da TV"
                  value={userPrefs.live.viewMode}
                  options={[
                    { value: 'epg', label: 'Guia EPG + Preview' },
                    { value: 'compact', label: 'Lista Compacta' },
                    { value: 'grid', label: 'Grade de Canais' },
                  ]}
                  onChange={(viewMode) =>
                    onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, viewMode } })
                  }
                />

                <div className="pt-2">
                  <TvPillGroup
                    label="Qualidade preferida do sinal"
                    value={userPrefs.live.preferredQuality}
                    options={[
                      { value: 'auto', label: 'Automático' },
                      { value: '4k', label: '4K' },
                      { value: 'fhd', label: 'FHD' },
                      { value: 'hd', label: 'HD' },
                      { value: 'sd', label: 'SD (mais leve)' },
                    ]}
                    onChange={(preferredQuality) =>
                      onUpdateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, preferredQuality } })
                    }
                  />
                </div>

                <div className="space-y-2.5 pt-2">
                  <TvToggleRow
                    title="Agrupar sinais e versões repetidas (4K / FHD / HD / SD)"
                    description="Une canais e filmes duplicados em um único card com seletor rápido de qualidade."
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

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Movies */}
                <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                  <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
                    <FilmSlate size={17} weight="fill" className="text-accent" />
                    Catálogo de Filmes
                  </h3>

                  <TvPillGroup
                    label="Visualização (Desktop/TV)"
                    value={userPrefs.movies.viewMode}
                    options={[
                      { value: 'grid', label: 'Grade de Pôsteres' },
                      { value: 'list', label: 'Lista Detalhada' },
                    ]}
                    onChange={(viewMode) =>
                      onUpdateUserPrefs({ ...userPrefs, movies: { ...userPrefs.movies, viewMode } })
                    }
                  />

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
                </section>

                {/* Series */}
                <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
                  <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
                    <MonitorPlay size={17} weight="fill" className="text-accent" />
                    Catálogo de Séries
                  </h3>

                  <TvPillGroup
                    label="Visualização (Desktop/TV)"
                    value={userPrefs.series.viewMode}
                    options={[
                      { value: 'grid', label: 'Grade de Pôsteres' },
                      { value: 'list', label: 'Lista Detalhada' },
                    ]}
                    onChange={(viewMode) =>
                      onUpdateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, viewMode } })
                    }
                  />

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

                  <TvToggleRow
                    title="Auto-play próximo episódio"
                    checked={userPrefs.series.autoPlayNextEpisode}
                    onChange={(autoPlayNextEpisode) =>
                      onUpdateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, autoPlayNextEpisode } })
                    }
                  />
                </section>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 5: PLAYLISTS                                           */}
          {/* ============================================================== */}
          {tab === 'playlists' && (
            <section className="rounded-[14px] bg-surface border border-white/10 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-ink">
                  Listas configuradas ({playlists.length})
                </h3>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={onOpenAddModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                >
                  <Plus size={15} weight="bold" />
                  Nova Lista
                </button>
              </div>

              <div className="space-y-3">
                {playlists.map((pl) => {
                  const isActive = pl.id === activePlaylistId;
                  const isSyncing = syncingId === pl.id;
                  return (
                    <div
                      key={pl.id}
                      className={`p-4 rounded-[12px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isActive ? 'bg-elevated border-accent' : 'bg-canvas border-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-ink truncate">{pl.name}</span>
                          <span className="px-2 py-0.5 rounded-[5px] bg-white/10 text-[10px] font-semibold uppercase text-ink">
                            {pl.type === 'xtream' ? 'Xtream API' : pl.type === 'm3u' ? 'M3U' : 'Demo'}
                          </span>
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-[5px] bg-accent text-accent-fg text-[10px] font-bold">
                              Ativa
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted mt-1 truncate">
                          {pl.type === 'xtream'
                            ? `${pl.xtream?.serverUrl} · usuário: ${pl.xtream?.username}`
                            : pl.type === 'm3u'
                              ? pl.m3u?.url || pl.m3u?.fileName || 'Arquivo local'
                              : 'Streams públicos de demonstração'}
                        </p>
                        {pl.stats && (
                          <p className="text-[11px] text-muted mt-1 tabular-nums">
                            {pl.stats.live} canais · {pl.stats.movies} filmes · {pl.stats.series} séries
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            data-focusable="true"
                            onClick={() => onSelectPlaylist(pl.id)}
                            className="px-4 py-2 rounded-[10px] bg-accent text-accent-fg text-xs font-bold cursor-pointer"
                          >
                            Usar
                          </button>
                        )}
                        <button
                          type="button"
                          data-focusable="true"
                          disabled={isSyncing}
                          onClick={() => onRefreshPlaylist(pl)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-elevated border border-white/10 text-xs font-semibold text-ink disabled:opacity-50 cursor-pointer"
                        >
                          <ArrowClockwise size={14} weight="bold" className={isSyncing ? 'animate-spin' : ''} />
                          Atualizar
                        </button>
                        <button
                          type="button"
                          data-focusable="true"
                          onClick={() => onDeletePlaylist(pl.id)}
                          className="p-2.5 rounded-[10px] bg-elevated hover:bg-live border border-white/10 text-ink transition cursor-pointer"
                          title="Remover lista"
                        >
                          <Trash size={15} weight="regular" />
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
