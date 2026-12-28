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
  ring: string;
}

export const ACCENT_THEMES: AccentTheme[] = [
  { id: 'blue', label: 'Azul', hex: '#2563eb', softHex: 'rgba(37,99,235,0.18)', ring: '#60a5fa' },
  { id: 'cyan', label: 'Ciano', hex: '#0891b2', softHex: 'rgba(8,145,178,0.18)', ring: '#22d3ee' },
  { id: 'teal', label: 'Turquesa', hex: '#0d9488', softHex: 'rgba(13,148,136,0.18)', ring: '#2dd4bf' },
  { id: 'indigo', label: 'Índigo', hex: '#4f46e5', softHex: 'rgba(79,70,229,0.18)', ring: '#818cf8' },
  { id: 'purple', label: 'Roxo', hex: '#7c3aed', softHex: 'rgba(124,58,237,0.18)', ring: '#a78bfa' },
  { id: 'pink', label: 'Rosa', hex: '#db2777', softHex: 'rgba(219,39,119,0.18)', ring: '#f472b6' },
  { id: 'emerald', label: 'Verde', hex: '#059669', softHex: 'rgba(5,150,105,0.18)', ring: '#34d399' },
  { id: 'amber', label: 'Âmbar', hex: '#d97706', softHex: 'rgba(217,119,6,0.18)', ring: '#fbbf24' },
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
