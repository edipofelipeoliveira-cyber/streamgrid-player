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
  | 'cerberus'
  | 'crimson'
  | 'catppuccin'
  | 'dracula'
  | 'wintry'
  | 'pine'
  | 'mona';

export type AccentId = SkeletonThemeId;

export interface SkeletonThemeOption {
  id: SkeletonThemeId;
  label: string;
  tagline: string;
  swatches: [string, string, string]; // primary, secondary, surface
}

export const SKELETON_THEMES: SkeletonThemeOption[] = [
  { id: 'vistuno', label: 'Vistuno Oficial', tagline: 'Midnight Navy & Electric Turquoise', swatches: ['#25DCC3', '#477CF5', '#101827'] },
  { id: 'cerberus', label: 'Digital Blue', tagline: 'Azul Digital & Grafite', swatches: ['#477CF5', '#25DCC3', '#0d1322'] },
  { id: 'crimson', label: 'Crimson', tagline: 'Cinema & Alto contraste', swatches: ['#e11d48', '#f59e0b', '#170d12'] },
  { id: 'catppuccin', label: 'Catppuccin', tagline: 'Lavanda & Pastel profundo', swatches: ['#89b4fa', '#cba6f7', '#1e1e2e'] },
  { id: 'dracula', label: 'Dracula', tagline: 'Roxo vibrante & Neon', swatches: ['#bd93f9', '#ff79c6', '#191a26'] },
  { id: 'wintry', label: 'Wintry', tagline: 'Ártico & Azul limpo', swatches: ['#38bdf8', '#818cf8', '#0b1526'] },
  { id: 'pine', label: 'Pine', tagline: 'Esmeralda & Sofisticado', swatches: ['#10b981', '#14b8a6', '#0b1b17'] },
  { id: 'mona', label: 'Mona', tagline: 'Âmbar & Editorial escuro', swatches: ['#f59e0b', '#fb7185', '#1a140e'] },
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
  'continueWatching',
  'quickSpaces',
  'favoriteChannels',
  'featuredRow',
  'liveRail',
  'top10',
  'recentlyAdded',
  'seriesRail',
  'collections',
  'kidsCard',
];

export interface HomePreferences {
  carouselIntervalSec: 0 | 5 | 7 | 12 | 18;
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

export interface UserPreferences {
  home: HomePreferences;
  movies: MoviesPreferences;
  series: SeriesPreferences;
  live: LivePreferences;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  home: {
    carouselIntervalSec: 12,
    heroSource: 'all',
    sectionOrder: DEFAULT_HOME_SECTION_ORDER,
    showQuickSpaces: true,
    showContinueWatching: true,
    showFavoriteChannels: true,
    showFeaturedRow: true,
    showTop10: true,
    showRecentlyAdded: true,
    showLiveRail: true,
    showSeriesRail: true,
    showCollections: true,
    showKidsCard: true,
  },
  movies: {
    viewMode: 'grid',
    density: 'comfortable',
    defaultSort: 'default',
    showMetadataBadges: false,
  },
  series: {
    viewMode: 'grid',
    density: 'comfortable',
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
