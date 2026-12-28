export type PlaylistType = 'xtream' | 'm3u' | 'demo';

export type NavSection =
  | 'search'
  | 'live'
  | 'movies'
  | 'series'
  | 'multiview'
  | 'mylist'
  | 'settings';

export type SkeletonThemeId =
  | 'cerberus'
  | 'catppuccin'
  | 'crimson'
  | 'dracula'
  | 'wintry'
  | 'vox'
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
  { id: 'cerberus', label: 'Cerberus', tagline: 'Safira & Grafite moderno', swatches: ['#0ea5e9', '#a855f7', '#0f172a'] },
  { id: 'crimson', label: 'Crimson', tagline: 'Cinema & Alto contraste', swatches: ['#e11d48', '#f59e0b', '#140f14'] },
  { id: 'catppuccin', label: 'Catppuccin', tagline: 'Lavanda & Pastel profundo', swatches: ['#b4befe', '#f5c2e7', '#1e1e2e'] },
  { id: 'dracula', label: 'Dracula', tagline: 'Roxo vibrante & Neon', swatches: ['#bd93f9', '#ff79c6', '#191a24'] },
  { id: 'wintry', label: 'Wintry', tagline: 'Ártico & Azul limpo', swatches: ['#38bdf8', '#818cf8', '#0b1120'] },
  { id: 'vox', label: 'Vox', tagline: 'Cyber Violeta & Elétrico', swatches: ['#8b5cf6', '#06b6d4', '#100c1c'] },
  { id: 'pine', label: 'Pine', tagline: 'Esmeralda & Sofisticado', swatches: ['#10b981', '#14b8a6', '#0a1412'] },
  { id: 'mona', label: 'Mona', tagline: 'Âmbar & Editorial escuro', swatches: ['#f59e0b', '#fb7185', '#17120e'] },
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
}
