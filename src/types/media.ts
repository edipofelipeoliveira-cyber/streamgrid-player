export type PlaylistType = 'xtream' | 'm3u' | 'demo';

export type NavSection =
  | 'home'
  | 'live'
  | 'movies'
  | 'series'
  | 'kids'
  | 'mylist'
  | 'multiview'
  | 'search'
  | 'settings';

export type SkeletonThemeId =
  | 'vistuno'
  | 'oled'
  | 'cerberus'
  | 'crimson'
  | 'catppuccin'
  | 'dracula'
  | 'wintry'
  | 'pine'
  | 'mona'
  | 'custom';

export type AccentId = SkeletonThemeId;

export interface CustomThemePalette {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  accentPrimary: string;
  accentSecondary: string;
  accentLive: string;
  textPrimary: string;
  textSecondary: string;
}

export interface SkeletonThemeOption {
  id: SkeletonThemeId;
  label: string;
  tagline: string;
  swatches: [string, string, string]; // primary, secondary, surface
}

export const SKELETON_THEMES: SkeletonThemeOption[] = [
  { id: 'vistuno', label: 'Vistuno Oficial', tagline: 'Midnight Navy & Electric Turquoise', swatches: ['#25DCC3', '#477CF5', '#101827'] },
  { id: 'oled', label: 'OLED Puro', tagline: 'Preto absoluto & Turquesa', swatches: ['#25DCC3', '#477CF5', '#000000'] },
  { id: 'cerberus', label: 'Digital Blue', tagline: 'Azul Digital & Grafite', swatches: ['#477CF5', '#25DCC3', '#0E1526'] },
  { id: 'crimson', label: 'Crimson', tagline: 'Cinema & Alto contraste', swatches: ['#E5484D', '#F59E0B', '#150D11'] },
  { id: 'catppuccin', label: 'Catppuccin', tagline: 'Lavanda & Pastel profundo', swatches: ['#89B4FA', '#CBA6F7', '#181825'] },
  { id: 'dracula', label: 'Dracula', tagline: 'Roxo vibrante & Editorial', swatches: ['#BD93F9', '#FF79C6', '#171824'] },
  { id: 'wintry', label: 'Wintry', tagline: 'Ártico & Azul limpo', swatches: ['#38BDF8', '#818CF8', '#0C1626'] },
  { id: 'pine', label: 'Pine', tagline: 'Esmeralda & Sofisticado', swatches: ['#10B981', '#14B8A6', '#0C1A16'] },
  { id: 'mona', label: 'Mona', tagline: 'Âmbar & Editorial escuro', swatches: ['#F59E0B', '#FB7185', '#17130E'] },
];

export interface XtreamConfig {
  serverUrl: string;
  username: string;
  password: string;
  proxyUrl?: string;
  streamFormat?: 'm3u8' | 'ts';
}

export interface M3uConfig {
  url?: string;
  epgUrl?: string;
  proxyUrl?: string;
  fileName?: string;
  rawContent?: string;
  rawEpgContent?: string;
}

export interface PlaylistSource {
  id: string;
  name: string;
  type: PlaylistType;
  addedAt: number;
  lastSyncedAt?: number;
  xtream?: XtreamConfig;
  m3u?: M3uConfig;
  accountInfo?: {
    status?: string;
    expDate?: string;
    activeCons?: string;
    maxCons?: string;
  };
  stats?: {
    live: number;
    movies: number;
    series: number;
  };
}

export interface CategoryItem {
  id: string;
  name: string;
  count: number;
}

export interface LiveChannel {
  id: string;
  playlistId: string;
  num: number;
  name: string;
  streamUrl: string;
  fallbackUrl?: string;
  logo?: string;
  categoryId: string;
  categoryName: string;
  epgChannelId?: string;
  quality?: string;
  hasArchive?: boolean;
  isAdult?: boolean;
}

export interface GroupedLiveVariant {
  channel: LiveChannel;
  label: string;
  tags: string[];
  priority: number;
}

export interface GroupedLiveChannel {
  groupKey: string;
  cleanName: string;
  num: number;
  logo?: string;
  categoryId: string;
  categoryName: string;
  epgChannelId?: string;
  variants: GroupedLiveVariant[];
}

export interface VodItem {
  id: string;
  playlistId: string;
  name: string;
  streamUrl: string;
  poster?: string;
  backdrop?: string;
  categoryId: string;
  categoryName: string;
  rating?: string;
  year?: string;
  plot?: string;
  duration?: string;
  added?: string;
  containerExt?: string;
  isAdult?: boolean;
}

export interface GroupedVodVariant {
  item: VodItem;
  label: string;
  tags: string[];
}

export interface GroupedVod {
  groupKey: string;
  cleanTitle: string;
  year?: string;
  poster?: string;
  backdrop?: string;
  rating?: string;
  plot?: string;
  categoryId: string;
  categoryName: string;
  variants: GroupedVodVariant[];
}

export interface SeriesEpisode {
  id: string;
  season: number;
  episodeNum: number;
  title: string;
  streamUrl: string;
  duration?: string;
  plot?: string;
  thumbnail?: string;
}

export interface SeriesItem {
  id: string;
  playlistId: string;
  name: string;
  poster?: string;
  backdrop?: string;
  categoryId: string;
  categoryName: string;
  rating?: string;
  year?: string;
  plot?: string;
  genre?: string;
  cast?: string;
  seasons?: Record<number, SeriesEpisode[]>;
}

export interface EpgProgram {
  id: string;
  channelId: string;
  title: string;
  description?: string;
  start: number; // unix ms
  end: number;   // unix ms
  category?: string;
}

export interface PlaylistCatalog {
  playlistId: string;
  syncedAt: number;
  epgSyncedAt?: number;
  liveCategories: CategoryItem[];
  liveChannels: LiveChannel[];
  vodCategories: CategoryItem[];
  vodItems: VodItem[];
  seriesCategories: CategoryItem[];
  seriesItems: SeriesItem[];
  epgByChannel: Record<string, EpgProgram[]>;
}

export interface WatchHistoryEntry {
  id: string;
  mediaType: 'live' | 'movie' | 'series';
  playlistId: string;
  title: string;
  subtitle?: string;
  poster?: string;
  streamUrl: string;
  fallbackUrl?: string;
  watchedAt: number;
  progressSec?: number;
  durationSec?: number;
}

export interface MultiviewSlot {
  slotId: number;
  channel: LiveChannel | null;
}

export interface PlaybackTarget {
  id: string;
  mediaType: 'live' | 'movie' | 'series';
  playlistId: string;
  title: string;
  subtitle?: string;
  poster?: string;
  streamUrl: string;
  fallbackUrl?: string;
  channel?: LiveChannel;
  initialTimeSec?: number;
}

export type HomeSectionId =
  | 'continueWatching'
  | 'quickSpaces'
  | 'favoriteChannels'
  | 'featuredRow'
  | 'liveRail'
  | 'top10'
  | 'recentlyAdded'
  | 'seriesRail'
  | 'collections'
  | 'kidsCard';

export const DEFAULT_HOME_SECTION_ORDER: HomeSectionId[] = [
  'top10',
  'continueWatching',
  'liveRail',
  'recentlyAdded',
  'seriesRail',
  'collections',
  'favoriteChannels',
  'kidsCard',
];

export interface HomePreferences {
  carouselIntervalSec: 0 | 5 | 7 | 12 | 15 | 18 | 25;
  heroSource: 'all' | 'movies' | 'series' | 'recent';
  sectionOrder: HomeSectionId[];
  showQuickSpaces: boolean;
  showContinueWatching: boolean;
  showFavoriteChannels: boolean;
  showFeaturedRow: boolean;
  showTop10: boolean;
  showRecentlyAdded: boolean;
  showLiveRail: boolean;
  showSeriesRail: boolean;
  showCollections: boolean;
  showKidsCard: boolean;
}

export interface MoviesPreferences {
  viewMode: 'grid' | 'list';
  density: 'compact' | 'comfortable' | 'large';
  defaultSort: 'default' | 'recent' | 'az' | 'rating' | 'year';
  showMetadataBadges: boolean;
}

export interface SeriesPreferences {
  viewMode: 'grid' | 'list';
  density: 'compact' | 'comfortable' | 'large';
  defaultSort: 'default' | 'az' | 'rating' | 'year';
  autoPlayNextEpisode: boolean;
  showMetadataBadges: boolean;
}

export interface LivePreferences {
  viewMode: 'epg' | 'compact' | 'grid';
  preferredQuality: 'auto' | '4k' | 'fhd' | 'hd' | 'sd';
  showChannelNumbers: boolean;
  showEpgProgress: boolean;
  autoPlayLastChannel: boolean;
}

export type PageTransitionStyle = 'slide' | 'zoom' | 'fade';
export type PageTransitionDurationMs = 550 | 750 | 1000;
export type SfxVolumeLevel = 'soft' | 'medium' | 'crisp';
export type SfxProfileId = 'vistuno' | 'cinema' | 'crystal' | 'retro';
export type PlayerBufferMode = 'minimal' | 'small' | 'normal' | 'large' | 'xlarge';
export type PlayerEngineId = 'native_exoplayer' | 'hls_mpegts' | 'shaka' | 'external';
export type TvScalePreset = 'compact' | 'standard' | 'comfortable';

export const TV_SCALE_ROOT_PX: Record<TvScalePreset, number> = {
  compact: 11.2,
  standard: 12.5,
  comfortable: 14,
};

export interface PlayerEngineMeta {
  id: PlayerEngineId;
  label: string;
  shortLabel: string;
  license: string;
  description: string;
}

export const PLAYER_ENGINES: Record<PlayerEngineId, PlayerEngineMeta> = {
  native_exoplayer: {
    id: 'native_exoplayer',
    label: 'ExoPlayer Nativo 4K (Hardware TV)',
    shortLabel: 'ExoPlayer 4K',
    license: 'Open Source · AndroidX Media3 (Apache 2.0)',
    description: 'Player nativo acelerado por hardware da Smart TV (SurfaceView + MediaCodec). Máxima fluidez em 4K, H.265/HEVC, MKV, HLS e MPEG-TS sem travamentos.',
  },
  hls_mpegts: {
    id: 'hls_mpegts',
    label: 'HLS.js + MPEG-TS (WebView)',
    shortLabel: 'HLS.js / TS',
    license: 'Open Source · Apache 2.0',
    description: 'Motor integrado na WebView otimizado para IPTV (.m3u8 e .ts) e prévia no navegador com buffer ajustável.',
  },
  shaka: {
    id: 'shaka',
    label: 'Shaka Player (Google)',
    shortLabel: 'Shaka (Google)',
    license: 'Open Source · Apache 2.0',
    description: 'Motor oficial de código aberto do Google com ABR avançado, excelente estabilidade em HLS, DASH e VOD.',
  },
  external: {
    id: 'external',
    label: 'Reprodutor Externo',
    shortLabel: 'Externo',
    license: 'App externo do aparelho',
    description: 'Abre filmes, séries e canais diretamente em players instalados na TV (VLC, MX Player, Nova ou Kodi).',
  },
};

export interface PlayerBufferPreset {
  id: PlayerBufferMode;
  label: string;
  shortLabel: string;
  description: string;
  hlsMaxBufferLength: number;
  hlsMaxMaxBufferLength: number;
  hlsBackBufferLength: number;
  hlsLiveSyncCount: number;
  hlsLowLatency: boolean;
  tsEnableStash: boolean;
  tsStashInitialSize: number;
  tsLazyLoadMaxDuration: number;
}

export const PLAYER_BUFFER_PRESETS: Record<PlayerBufferMode, PlayerBufferPreset> = {
  minimal: {
    id: 'minimal',
    label: 'Mínimo (Sem atraso)',
    shortLabel: 'Mínimo',
    description: 'Menor latência possível na TV ao vivo e troca instantânea de canal.',
    hlsMaxBufferLength: 6,
    hlsMaxMaxBufferLength: 12,
    hlsBackBufferLength: 10,
    hlsLiveSyncCount: 2,
    hlsLowLatency: true,
    tsEnableStash: false,
    tsStashInitialSize: 128 * 1024,
    tsLazyLoadMaxDuration: 30,
  },
  small: {
    id: 'small',
    label: 'Pequeno (15s)',
    shortLabel: 'Pequeno',
    description: 'Abertura rápida com reserva leve contra pequenas oscilações.',
    hlsMaxBufferLength: 15,
    hlsMaxMaxBufferLength: 30,
    hlsBackBufferLength: 20,
    hlsLiveSyncCount: 3,
    hlsLowLatency: true,
    tsEnableStash: true,
    tsStashInitialSize: 256 * 1024,
    tsLazyLoadMaxDuration: 60,
  },
  normal: {
    id: 'normal',
    label: 'Normal (30s • Padrão)',
    shortLabel: 'Normal',
    description: 'Equilíbrio ideal entre abertura rápida e proteção antitravamento.',
    hlsMaxBufferLength: 30,
    hlsMaxMaxBufferLength: 60,
    hlsBackBufferLength: 30,
    hlsLiveSyncCount: 3,
    hlsLowLatency: false,
    tsEnableStash: true,
    tsStashInitialSize: 384 * 1024,
    tsLazyLoadMaxDuration: 180,
  },
  large: {
    id: 'large',
    label: 'Grande (60s)',
    shortLabel: 'Grande',
    description: 'Antitravamento reforçado para Wi-Fi instável ou redes congestionadas.',
    hlsMaxBufferLength: 60,
    hlsMaxMaxBufferLength: 120,
    hlsBackBufferLength: 45,
    hlsLiveSyncCount: 5,
    hlsLowLatency: false,
    tsEnableStash: true,
    tsStashInitialSize: 768 * 1024,
    tsLazyLoadMaxDuration: 300,
  },
  xlarge: {
    id: 'xlarge',
    label: 'Máximo (120s)',
    shortLabel: 'Máximo',
    description: 'Pré-carregamento máximo para filmes 4K/Full HD em conexões oscilantes.',
    hlsMaxBufferLength: 120,
    hlsMaxMaxBufferLength: 240,
    hlsBackBufferLength: 60,
    hlsLiveSyncCount: 6,
    hlsLowLatency: false,
    tsEnableStash: true,
    tsStashInitialSize: 1536 * 1024,
    tsLazyLoadMaxDuration: 600,
  },
};

export interface UserPreferences {
  navLayout: 'side' | 'top';
  tvScale: TvScalePreset;
  pageTransition: PageTransitionStyle;
  pageTransitionDurationMs: PageTransitionDurationMs;
  sfxEnabled: boolean;
  sfxVolume: SfxVolumeLevel;
  sfxProfile: SfxProfileId;
  playerEngine: PlayerEngineId;
  playerBufferMode: PlayerBufferMode;
  showClock: boolean;
  showClockDate: boolean;
  home: HomePreferences;
  movies: MoviesPreferences;
  series: SeriesPreferences;
  live: LivePreferences;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  navLayout: 'side',
  tvScale: 'standard',
  pageTransition: 'slide',
  pageTransitionDurationMs: 550,
  sfxEnabled: true,
  sfxVolume: 'medium',
  sfxProfile: 'vistuno',
  playerEngine: 'native_exoplayer',
  playerBufferMode: 'normal',
  showClock: true,
  showClockDate: false,
  home: {
    carouselIntervalSec: 15,
    heroSource: 'all',
    sectionOrder: DEFAULT_HOME_SECTION_ORDER,
    showQuickSpaces: false,
    showContinueWatching: true,
    showFavoriteChannels: true,
    showFeaturedRow: false,
    showTop10: true,
    showRecentlyAdded: true,
    showLiveRail: true,
    showSeriesRail: true,
    showCollections: true,
    showKidsCard: true,
  },
  movies: {
    viewMode: 'grid',
    density: 'compact',
    defaultSort: 'default',
    showMetadataBadges: false,
  },
  series: {
    viewMode: 'grid',
    density: 'compact',
    defaultSort: 'default',
    autoPlayNextEpisode: true,
    showMetadataBadges: false,
  },
  live: {
    viewMode: 'epg',
    preferredQuality: 'auto',
    showChannelNumbers: true,
    showEpgProgress: true,
    autoPlayLastChannel: true,
  },
};

export type MetadataProviderOrigin = 'source' | 'source_api' | 'tvmaze_open' | 'tmdb_user_key';

export interface EnrichedMetadataRecord {
  itemKey: string;
  provider: MetadataProviderOrigin;
  externalId?: string;
  confidence: number; // 0..1
  fetchedAt: number;
  language: string;
  poster?: string;
  backdrop?: string;
  plot?: string;
  genre?: string;
  year?: string;
  duration?: string;
  rating?: string;
  cast?: string;
  director?: string;
  attribution?: string;
}

export interface MetadataSettings {
  enableSourceDetails: boolean; // Xtream get_vod_info & get_series_info (from user's own source)
  enableOpenHeroArtwork: boolean; // Free CC BY-SA 4.0 TVMaze 1080p backdrops for Home Hero Series
  enableExternalProvider: boolean; // Opt-in personal validation TMDB key (disabled by default)
  tmdbApiKey: string; // Optional user-provided personal validation key/token
  language: string; // e.g. 'pt-BR'
}

export const DEFAULT_METADATA_SETTINGS: MetadataSettings = {
  enableSourceDetails: true,
  enableOpenHeroArtwork: true,
  enableExternalProvider: false,
  tmdbApiKey: '',
  language: 'pt-BR',
};

export const MAX_PROFILES = 3;

export interface UserProfile {
  id: string;
  name: string;
  avatarId: string; // 'avatar-01' .. 'avatar-10'
  customAvatarDataUrl?: string; // Optional user-imported PNG/WebP preview
  isKids: boolean;
  pin?: string; // Optional 4-digit per-profile lock PIN
  createdAt: number;
}

export interface ParentalConfig {
  enabled: boolean;
  blockAdult: boolean;
  blockHorror: boolean;
  mode: 'hide' | 'pin';
  blockedCategoryIds: string[];
  blockedKeywords: string[];
  protectSettings: boolean;
}

export const DEFAULT_PARENTAL_CONFIG: ParentalConfig = {
  enabled: true,
  blockAdult: true,
  blockHorror: false,
  mode: 'pin',
  blockedCategoryIds: [],
  blockedKeywords: [],
  protectSettings: false,
};
