import type {
  CategoryItem,
  EpgProgram,
  LiveChannel,
  PlaylistCatalog,
  SeriesEpisode,
  SeriesItem,
  VodItem,
  XtreamConfig,
} from '../types/media';
import { applyProxy, parseXmltvContent } from './m3uParser';
import { extractYear } from '../utils/dedupe';
import { shouldProxyMediaUrl } from '../config/proxy';

function normalizeBaseUrl(raw: string): string {
  let u = raw.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) {
    u = `http://${u}`;
  }
  return u;
}

async function xtreamFetchJson<T>(config: XtreamConfig, action?: string, extraParams?: Record<string, string>): Promise<T> {
  const base = normalizeBaseUrl(config.serverUrl);
  const params = new URLSearchParams({
    username: config.username.trim(),
    password: config.password.trim(),
  });
  if (action) params.set('action', action);
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      params.set(k, v);
    }
  }
  const directUrl = `${base}/player_api.php?${params.toString()}`;
  const targetUrl = applyProxy(directUrl, config.proxyUrl);

  let res: Response;
  try {
    res = await fetch(targetUrl);
  } catch (err) {
    const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const isHttpServer = base.startsWith('http://');
    if (isHttpsPage && isHttpServer && !config.proxyUrl) {
      throw new Error(
        'O navegador bloqueou a conexão (Mixed Content / CORS): este site está em HTTPS e o servidor informado usa HTTP sem CORS. Informe um CORS Proxy HTTPS no campo avançado ou execute o app localmente.'
      );
    }
    throw new Error(
      `Não foi possível conectar ao servidor (${err instanceof Error ? err.message : 'erro de rede/CORS'}). Verifique a URL ou configure um CORS Proxy.`
    );
  }

  if (!res.ok) {
    throw new Error(`Servidor retornou HTTP ${res.status}. Verifique usuário, senha e URL.`);
  }
  return (await res.json()) as T;
}

interface XtreamAuthResponse {
  user_info?: {
    auth?: number | string;
    status?: string;
    exp_date?: string;
    active_cons?: string;
    max_connections?: string;
  };
}

interface XtreamCategory {
  category_id: string;
  category_name: string;
}

interface XtreamLiveStream {
  num?: number;
  name?: string;
  stream_id?: number | string;
  stream_icon?: string;
  epg_channel_id?: string;
  category_id?: string;
  tv_archive?: number;
  is_adult?: string | number;
}

interface XtreamVodStream {
  stream_id?: number | string;
  name?: string;
  stream_icon?: string;
  rating?: string | number;
  added?: string;
  category_id?: string;
  container_extension?: string;
  is_adult?: string | number;
}

interface XtreamSeriesRaw {
  series_id?: number | string;
  name?: string;
  cover?: string;
  plot?: string;
  cast?: string;
  genre?: string;
  releaseDate?: string;
  rating?: string | number;
  backdrop_path?: string[];
  category_id?: string;
}

export async function fetchXtreamCatalog(
  playlistId: string,
  config: XtreamConfig
): Promise<{
  catalog: PlaylistCatalog;
  accountInfo: { status?: string; expDate?: string; activeCons?: string; maxCons?: string };
}> {
  const base = normalizeBaseUrl(config.serverUrl);
  const user = encodeURIComponent(config.username.trim());
  const pass = encodeURIComponent(config.password.trim());
  const format = config.streamFormat || 'm3u8';

  const auth = await xtreamFetchJson<XtreamAuthResponse>(config);
  if (!auth?.user_info || String(auth.user_info.auth) === '0') {
    throw new Error('Autenticação recusada pelo servidor. Verifique usuário e senha.');
  }

  const [liveCatsRaw, liveStreamsRaw, vodCatsRaw, vodStreamsRaw, seriesCatsRaw, seriesRaw] = await Promise.all([
    xtreamFetchJson<XtreamCategory[]>(config, 'get_live_categories').catch(() => []),
    xtreamFetchJson<XtreamLiveStream[]>(config, 'get_live_streams').catch(() => []),
    xtreamFetchJson<XtreamCategory[]>(config, 'get_vod_categories').catch(() => []),
    xtreamFetchJson<XtreamVodStream[]>(config, 'get_vod_streams').catch(() => []),
    xtreamFetchJson<XtreamCategory[]>(config, 'get_series_categories').catch(() => []),
    xtreamFetchJson<XtreamSeriesRaw[]>(config, 'get_series').catch(() => []),
  ]);

  const liveCatName = new Map<string, string>();
  for (const c of Array.isArray(liveCatsRaw) ? liveCatsRaw : []) {
    liveCatName.set(String(c.category_id), c.category_name);
  }
  const vodCatName = new Map<string, string>();
  for (const c of Array.isArray(vodCatsRaw) ? vodCatsRaw : []) {
    vodCatName.set(String(c.category_id), c.category_name);
  }
  const seriesCatName = new Map<string, string>();
  for (const c of Array.isArray(seriesCatsRaw) ? seriesCatsRaw : []) {
    seriesCatName.set(String(c.category_id), c.category_name);
  }

  const liveCounts = new Map<string, number>();
  const liveChannels: LiveChannel[] = (Array.isArray(liveStreamsRaw) ? liveStreamsRaw : []).map((s, idx) => {
    const catId = String(s.category_id || 'uncategorized');
    liveCounts.set(catId, (liveCounts.get(catId) || 0) + 1);
    const sid = String(s.stream_id ?? idx);
    const primaryUrl = `${base}/live/${user}/${pass}/${sid}.${format}`;
    const fallbackUrl = `${base}/live/${user}/${pass}/${sid}.${format === 'm3u8' ? 'ts' : 'm3u8'}`;
    return {
      id: `${playlistId}:live:${sid}`,
      playlistId,
      num: s.num || idx + 1,
      name: s.name || `Canal ${idx + 1}`,
      streamUrl: applyProxy(primaryUrl, config.proxyUrl),
      fallbackUrl: applyProxy(fallbackUrl, config.proxyUrl),
      logo: shouldProxyMediaUrl(s.stream_icon, config.proxyUrl),
      categoryId: catId,
      categoryName: liveCatName.get(catId) || 'Sem Categoria',
      epgChannelId: s.epg_channel_id || sid,
      hasArchive: s.tv_archive === 1,
      isAdult: String(s.is_adult || '0') === '1',
    };
  });

  const vodCounts = new Map<string, number>();
  const vodItems: VodItem[] = (Array.isArray(vodStreamsRaw) ? vodStreamsRaw : []).map((v, idx) => {
    const catId = String(v.category_id || 'uncategorized');
    vodCounts.set(catId, (vodCounts.get(catId) || 0) + 1);
    const sid = String(v.stream_id ?? idx);
    const ext = v.container_extension || 'mp4';
    const rawUrl = `${base}/movie/${user}/${pass}/${sid}.${ext}`;
    return {
      id: `${playlistId}:vod:${sid}`,
      playlistId,
      name: v.name || `Filme ${idx + 1}`,
      streamUrl: applyProxy(rawUrl, config.proxyUrl),
      poster: shouldProxyMediaUrl(v.stream_icon, config.proxyUrl),
      categoryId: catId,
      categoryName: vodCatName.get(catId) || 'Sem Categoria',
      rating: v.rating ? String(v.rating) : undefined,
      year: extractYear(v.name || ''),
      added: v.added,
      containerExt: ext,
      isAdult: String(v.is_adult || '0') === '1',
    };
  });

  const seriesCounts = new Map<string, number>();
  const seriesItems: SeriesItem[] = (Array.isArray(seriesRaw) ? seriesRaw : []).map((sr, idx) => {
    const catId = String(sr.category_id || 'uncategorized');
    seriesCounts.set(catId, (seriesCounts.get(catId) || 0) + 1);
    const sid = String(sr.series_id ?? idx);
    return {
      id: `${playlistId}:series:${sid}`,
      playlistId,
      name: sr.name || `Série ${idx + 1}`,
      poster: shouldProxyMediaUrl(sr.cover, config.proxyUrl),
      backdrop: Array.isArray(sr.backdrop_path)
        ? shouldProxyMediaUrl(sr.backdrop_path[0], config.proxyUrl)
        : undefined,
      categoryId: catId,
      categoryName: seriesCatName.get(catId) || 'Sem Categoria',
      rating: sr.rating ? String(sr.rating) : undefined,
      year: sr.releaseDate?.slice(0, 4) || extractYear(sr.name || ''),
      plot: sr.plot || undefined,
      genre: sr.genre || undefined,
      cast: sr.cast || undefined,
    };
  });

  const buildCats = (raw: XtreamCategory[], counts: Map<string, number>): CategoryItem[] => {
    const list: CategoryItem[] = (Array.isArray(raw) ? raw : [])
      .map((c) => ({
        id: String(c.category_id),
        name: c.category_name,
        count: counts.get(String(c.category_id)) || 0,
      }))
      .filter((c) => c.count > 0);
    return list;
  };

  return {
    catalog: {
      playlistId,
      syncedAt: Date.now(),
      liveCategories: buildCats(liveCatsRaw, liveCounts),
      liveChannels,
      vodCategories: buildCats(vodCatsRaw, vodCounts),
      vodItems,
      seriesCategories: buildCats(seriesCatsRaw, seriesCounts),
      seriesItems,
      epgByChannel: {},
    },
    accountInfo: {
      status: auth.user_info.status,
      expDate: auth.user_info.exp_date,
      activeCons: auth.user_info.active_cons,
      maxCons: auth.user_info.max_connections,
    },
  };
}

export async function fetchXtreamSeriesEpisodes(
  config: XtreamConfig,
  seriesIdRaw: string
): Promise<Record<number, SeriesEpisode[]>> {
  const cleanId = seriesIdRaw.split(':').pop() || seriesIdRaw;
  const base = normalizeBaseUrl(config.serverUrl);
  const user = encodeURIComponent(config.username.trim());
  const pass = encodeURIComponent(config.password.trim());

  interface SeriesInfoResp {
    episodes?: Record<
      string,
      Array<{
        id: string;
        episode_num: number | string;
        title?: string;
        container_extension?: string;
        info?: { plot?: string; duration?: string; movie_image?: string };
      }>
    >;
  }

  const data = await xtreamFetchJson<SeriesInfoResp>(config, 'get_series_info', { series_id: cleanId });
  const result: Record<number, SeriesEpisode[]> = {};

  if (data?.episodes) {
    for (const [seasonKey, eps] of Object.entries(data.episodes)) {
      const seasonNum = parseInt(seasonKey, 10) || 1;
      result[seasonNum] = (eps || []).map((ep) => {
        const ext = ep.container_extension || 'mp4';
        const rawUrl = `${base}/series/${user}/${pass}/${ep.id}.${ext}`;
        return {
          id: String(ep.id),
          season: seasonNum,
          episodeNum: Number(ep.episode_num) || 1,
          title: ep.title || `Episódio ${ep.episode_num}`,
          streamUrl: applyProxy(rawUrl, config.proxyUrl),
          duration: ep.info?.duration,
          plot: ep.info?.plot,
          thumbnail: shouldProxyMediaUrl(ep.info?.movie_image, config.proxyUrl),
        };
      });
    }
  }
  return result;
}

/**
 * Fetches full XMLTV EPG guide for ALL channels from an Xtream Codes server (`xmltv.php`).
 * Designed for 24-hour IndexedDB caching and silent background updates on app boot.
 */
export async function fetchXtreamFullXmltvEpg(
  config: XtreamConfig
): Promise<Record<string, EpgProgram[]>> {
  const base = normalizeBaseUrl(config.serverUrl);
  const params = new URLSearchParams({
    username: config.username.trim(),
    password: config.password.trim(),
  });
  const directUrl = `${base}/xmltv.php?${params.toString()}`;
  const targetUrl = applyProxy(directUrl, config.proxyUrl);

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(targetUrl, { signal: controller.signal });
    if (!res.ok) return {};
    const xml = await res.text();
    if (!xml || !xml.includes('<programme')) return {};
    return parseXmltvContent(xml);
  } catch {
    return {};
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function fetchXtreamShortEpg(
  config: XtreamConfig,
  channelStreamId: string
): Promise<EpgProgram[]> {
  const cleanId = channelStreamId.split(':').pop() || channelStreamId;
  interface ShortEpgResp {
    epg_listings?: Array<{
      id?: string;
      title?: string;
      description?: string;
      start_timestamp?: string | number;
      stop_timestamp?: string | number;
    }>;
  }

  const decodeB64 = (val?: string): string => {
    if (!val) return '';
    try {
      return decodeURIComponent(escape(atob(val)));
    } catch {
      return val;
    }
  };

  try {
    const data = await xtreamFetchJson<ShortEpgResp>(config, 'get_short_epg', {
      stream_id: cleanId,
      limit: '8',
    });
    return (data?.epg_listings || []).map((item, idx) => ({
      id: item.id || `${cleanId}:${idx}`,
      channelId: cleanId,
      title: decodeB64(item.title) || 'Programação',
      description: decodeB64(item.description),
      start: Number(item.start_timestamp || 0) * 1000,
      end: Number(item.stop_timestamp || 0) * 1000,
    }));
  } catch {
    return [];
  }
}

export interface XtreamVodDetails {
  tmdbId?: string;
  poster?: string;
  backdrop?: string;
  plot?: string;
  genre?: string;
  year?: string;
  duration?: string;
  rating?: string;
  cast?: string;
  director?: string;
}

/**
 * Fetches rich VOD metadata directly from the user's own Xtream Codes source (`get_vod_info`).
 * 100% source-native: never alters playback URLs or relies on third-party scraping.
 */
export async function fetchXtreamVodInfo(
  config: XtreamConfig,
  vodStreamIdRaw: string
): Promise<XtreamVodDetails | null> {
  const cleanId = vodStreamIdRaw.split(':').pop() || vodStreamIdRaw;
  interface VodInfoResp {
    info?: {
      tmdb_id?: string | number;
      movie_image?: string;
      cover_big?: string;
      backdrop_path?: string[] | string;
      plot?: string;
      description?: string;
      genre?: string;
      releasedate?: string;
      release_date?: string;
      duration?: string;
      rating?: string | number;
      cast?: string;
      actors?: string;
      director?: string;
    };
  }

  try {
    const data = await xtreamFetchJson<VodInfoResp>(config, 'get_vod_info', { vod_id: cleanId });
    const info = data?.info;
    if (!info) return null;

    const rawBackdrop = Array.isArray(info.backdrop_path)
      ? info.backdrop_path.find((u) => typeof u === 'string' && u.trim().length > 0)
      : typeof info.backdrop_path === 'string' && info.backdrop_path.trim().length > 0
        ? info.backdrop_path
        : undefined;

    const relDate = info.releasedate || info.release_date || '';
    return {
      tmdbId: info.tmdb_id ? String(info.tmdb_id) : undefined,
      poster: shouldProxyMediaUrl(info.cover_big || info.movie_image, config.proxyUrl),
      backdrop: shouldProxyMediaUrl(rawBackdrop, config.proxyUrl),
      plot: (info.plot || info.description || '').trim() || undefined,
      genre: (info.genre || '').trim() || undefined,
      year: relDate.slice(0, 4) || undefined,
      duration: (info.duration || '').trim() || undefined,
      rating: info.rating ? String(info.rating) : undefined,
      cast: (info.cast || info.actors || '').trim() || undefined,
      director: (info.director || '').trim() || undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches rich Series metadata (including full-res backdrop_path, plot, genre, cast, tmdb_id)
 * directly from the user's own Xtream Codes source (`get_series_info`).
 */
export async function fetchXtreamSeriesInfoMeta(
  config: XtreamConfig,
  seriesIdRaw: string
): Promise<XtreamVodDetails | null> {
  const cleanId = seriesIdRaw.split(':').pop() || seriesIdRaw;
  interface SeriesMetaResp {
    info?: {
      tmdb_id?: string | number;
      cover?: string;
      backdrop_path?: string[] | string;
      plot?: string;
      genre?: string;
      releaseDate?: string;
      release_date?: string;
      rating?: string | number;
      cast?: string;
      director?: string;
    };
  }

  try {
    const data = await xtreamFetchJson<SeriesMetaResp>(config, 'get_series_info', { series_id: cleanId });
    const info = data?.info;
    if (!info) return null;

    const rawBackdrop = Array.isArray(info.backdrop_path)
      ? info.backdrop_path.find((u) => typeof u === 'string' && u.trim().length > 0)
      : typeof info.backdrop_path === 'string' && info.backdrop_path.trim().length > 0
        ? info.backdrop_path
        : undefined;

    const relDate = info.releaseDate || info.release_date || '';
    return {
      tmdbId: info.tmdb_id ? String(info.tmdb_id) : undefined,
      poster: shouldProxyMediaUrl(info.cover, config.proxyUrl),
      backdrop: shouldProxyMediaUrl(rawBackdrop, config.proxyUrl),
      plot: (info.plot || '').trim() || undefined,
      genre: (info.genre || '').trim() || undefined,
      year: relDate.slice(0, 4) || undefined,
      rating: info.rating ? String(info.rating) : undefined,
      cast: (info.cast || '').trim() || undefined,
      director: (info.director || '').trim() || undefined,
    };
  } catch {
    return null;
  }
}
