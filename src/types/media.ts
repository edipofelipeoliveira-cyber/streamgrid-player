export type PlaylistType = 'xtream' | 'm3u' | 'demo';

export type NavSection =
  | 'search'
  | 'live'
  | 'movies'
  | 'series'
  | 'multiview'
  | 'mylist'
  | 'settings';

export type AccentId =
  | 'blue'
  | 'cyan'
  | 'teal'
  | 'indigo'
  | 'purple'
  | 'pink'
  | 'emerald'
  | 'amber';

export interface AccentTheme {
  id: AccentId;
  label: string;
  hex: string;
  softHex: string;
  glowHex: string;
  ring: string;
}

export const ACCENT_THEMES: AccentTheme[] = [
  { id: 'blue', label: 'Azul Apple', hex: '#0a84ff', softHex: 'rgba(10,132,255,0.16)', glowHex: 'rgba(10,132,255,0.22)', ring: '#60a5fa' },
  { id: 'cyan', label: 'Ciano', hex: '#06b6d4', softHex: 'rgba(6,182,212,0.16)', glowHex: 'rgba(6,182,212,0.20)', ring: '#22d3ee' },
  { id: 'teal', label: 'Turquesa', hex: '#14b8a6', softHex: 'rgba(20,184,166,0.16)', glowHex: 'rgba(20,184,166,0.20)', ring: '#2dd4bf' },
  { id: 'indigo', label: 'Índigo', hex: '#6366f1', softHex: 'rgba(99,102,241,0.18)', glowHex: 'rgba(99,102,241,0.24)', ring: '#818cf8' },
  { id: 'purple', label: 'Violeta', hex: '#8b5cf6', softHex: 'rgba(139,92,246,0.18)', glowHex: 'rgba(139,92,246,0.24)', ring: '#a78bfa' },
  { id: 'pink', label: 'Magenta', hex: '#ec4899', softHex: 'rgba(236,72,153,0.16)', glowHex: 'rgba(236,72,153,0.20)', ring: '#f472b6' },
  { id: 'emerald', label: 'Esmeralda', hex: '#10b981', softHex: 'rgba(16,185,129,0.16)', glowHex: 'rgba(16,185,129,0.20)', ring: '#34d399' },
  { id: 'amber', label: 'Âmbar', hex: '#f59e0b', softHex: 'rgba(245,158,11,0.16)', glowHex: 'rgba(245,158,11,0.20)', ring: '#fbbf24' },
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
