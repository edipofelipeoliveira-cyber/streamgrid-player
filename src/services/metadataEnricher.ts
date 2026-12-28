import type { EnrichedMetadataRecord, MetadataSettings, PlaylistSource } from '../types/media';
import { cleanMediaTitle, extractYear, normalizeText } from '../utils/dedupe';
import { fetchXtreamSeriesInfoMeta, fetchXtreamVodInfo } from './xtreamClient';

const CACHE_KEY = 'vistuno_metadata_cache_v1';
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_CACHE_ENTRIES = 250;

const inFlight = new Map<string, Promise<EnrichedMetadataRecord | null>>();

function readCacheMap(): Record<string, EnrichedMetadataRecord> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, EnrichedMetadataRecord>) : {};
  } catch {
    return {};
  }
}

function writeCacheMap(map: Record<string, EnrichedMetadataRecord>): void {
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_CACHE_ENTRIES) {
      entries.sort((a, b) => b[1].fetchedAt - a[1].fetchedAt);
      const trimmed = Object.fromEntries(entries.slice(0, MAX_CACHE_ENTRIES));
      localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // storage quota exceeded; ignore cleanly
  }
}

export function getCachedMetadata(itemKey: string): EnrichedMetadataRecord | null {
  const map = readCacheMap();
  const hit = map[itemKey];
  if (!hit) return null;
  if (Date.now() - hit.fetchedAt > CACHE_TTL_MS) return null;
  return hit;
}

export function removeCachedMetadata(itemKey: string): void {
  const map = readCacheMap();
  if (map[itemKey]) {
    delete map[itemKey];
    writeCacheMap(map);
  }
}

export function clearMetadataCache(): void {
  localStorage.removeItem(CACHE_KEY);
}

export function getMetadataCacheCount(): number {
  return Object.keys(readCacheMap()).length;
}

/**
 * Safely requests a higher-resolution variant ONLY for `image.tmdb.org/t/p/` URLs
 * already supplied by the user's own source (e.g. w300/w500 -> w1280 for Home Hero).
 * Leaves all other domains completely untouched.
 */
export function upgradeKnownImageUrl(
  url?: string,
  targetSize: 'w1280' | 'original' = 'w1280'
): string | undefined {
  if (!url) return undefined;
  try {
    if (!url.includes('image.tmdb.org/t/p/')) return url;
    return url.replace(
      /\/t\/p\/(w185|w300|w342|w500|w600_and_h900_bestv2|w780)\//i,
      `/t/p/${targetSize}/`
    );
  } catch {
    return url;
  }
}

/**
 * Computes conservative title+year match confidence (0..1) so ambiguous external results
 * are NEVER automatically associated with an unrelated movie or series.
 */
function computeMatchConfidence(
  queryTitle: string,
  queryYear: string | undefined,
  candTitle: string,
  candOriginalTitle: string | undefined,
  candDate: string | undefined
): number {
  const normQ = normalizeText(queryTitle);
  const normC = normalizeText(candTitle);
  const normOrig = candOriginalTitle ? normalizeText(candOriginalTitle) : '';
  if (!normQ || !normC) return 0;

  let score = 0;
  if (normQ === normC || (normOrig && normQ === normOrig)) {
    score = 0.82;
  } else if (normC.includes(normQ) || normQ.includes(normC)) {
    const lenRatio = Math.min(normQ.length, normC.length) / Math.max(normQ.length, normC.length);
    score = 0.45 + lenRatio * 0.3;
  } else {
    const qTokens = new Set(normQ.split(' ').filter(Boolean));
    const cTokens = new Set(normC.split(' ').filter(Boolean));
    let overlap = 0;
    for (const t of qTokens) if (cTokens.has(t)) overlap++;
    const jaccard = overlap / Math.max(1, qTokens.size + cTokens.size - overlap);
    score = jaccard * 0.72;
  }

  const candYear = candDate ? candDate.slice(0, 4) : '';
  if (queryYear && candYear) {
    if (queryYear === candYear) score += 0.16;
    else if (Math.abs(Number(queryYear) - Number(candYear)) === 1) score += 0.05;
    else score -= 0.25;
  }

  return Math.max(0, Math.min(1, Number(score.toFixed(2))));
}

interface TvmazeSearchItem {
  show?: {
    id: number;
    name?: string;
    premiered?: string;
    genres?: string[];
    rating?: { average?: number | null };
    image?: { original?: string; medium?: string } | null;
  };
}

interface TvmazeImageItem {
  type?: string;
  main?: boolean;
  resolutions?: {
    original?: { url?: string; width?: number; height?: number };
  };
}

/**
 * Open, zero-key, CORS-enabled TVMaze adapter (CC BY-SA 4.0) used strictly for Home Hero Series
 * promotional 16:9 widescreen backgrounds (`type === 'background'`, width >= 1000).
 * Always displays TVMaze CC BY-SA attribution and strictly requires confidence >= 0.78.
 */
async function queryTvmazeHeroBackdrop(
  rawTitle: string,
  year: string | undefined
): Promise<Omit<EnrichedMetadataRecord, 'itemKey'> | null> {
  const clean = cleanMediaTitle(rawTitle);
  if (clean.length < 2) return null;

  try {
    const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(clean)}`);
    if (!res.ok) return null;
    const list = (await res.json()) as TvmazeSearchItem[];
    if (!Array.isArray(list) || list.length === 0) return null;

    let best: { show: NonNullable<TvmazeSearchItem['show']>; confidence: number } | null = null;
    for (const entry of list.slice(0, 6)) {
      if (!entry.show?.name) continue;
      const conf = computeMatchConfidence(clean, year, entry.show.name, undefined, entry.show.premiered);
      if (!best || conf > best.confidence) {
        best = { show: entry.show, confidence: conf };
      }
    }

    if (!best || best.confidence < 0.78) return null;

    const imgRes = await fetch(`https://api.tvmaze.com/shows/${best.show.id}/images`);
    let bestBackdrop: string | undefined;
    if (imgRes.ok) {
      const imgs = (await imgRes.json()) as TvmazeImageItem[];
      const backgrounds = (Array.isArray(imgs) ? imgs : [])
        .filter((im) => {
          const orig = im.resolutions?.original;
          if (!orig?.url) return false;
          const w = orig.width || 0;
          const h = orig.height || 0;
          return im.type === 'background' && w >= 1000 && h > 0 && w / h >= 1.25;
        })
        .sort((a, b) => (b.resolutions?.original?.width || 0) - (a.resolutions?.original?.width || 0));

      bestBackdrop = backgrounds[0]?.resolutions?.original?.url;
    }

    if (!bestBackdrop) return null;

    return {
      provider: 'tvmaze_open',
      externalId: String(best.show.id),
      confidence: best.confidence,
      fetchedAt: Date.now(),
      language: 'pt-BR',
      poster: best.show.image?.original || best.show.image?.medium || undefined,
      backdrop: bestBackdrop,
      genre: best.show.genres?.length ? best.show.genres.slice(0, 3).join(', ') : undefined,
      year: best.show.premiered ? best.show.premiered.slice(0, 4) : undefined,
      rating: best.show.rating?.average ? best.show.rating.average.toFixed(1) : undefined,
      attribution: 'TVMaze (CC BY-SA 4.0)',
    };
  } catch {
    return null;
  }
}

interface TmdbSearchResult {
  id: number;
  title?: string;
  original_title?: string;
  name?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genres?: { id: number; name: string }[];
  runtime?: number;
  images?: {
    backdrops?: {
      file_path: string;
      width: number;
      height: number;
      aspect_ratio: number;
      iso_639_1: string | null;
      vote_average: number;
    }[];
  };
}

function buildTmdbRequest(
  path: string,
  params: URLSearchParams,
  key: string
): { url: string; headers: Record<string, string> } {
  const isBearer = key.length > 45;
  if (!isBearer) params.set('api_key', key);
  return {
    url: `https://api.themoviedb.org/3/${path}?${params.toString()}`,
    headers: isBearer
      ? { Authorization: `Bearer ${key}`, Accept: 'application/json' }
      : { Accept: 'application/json' },
  };
}

function pickBestTmdbBackdrop(
  fallbackPath: string | null | undefined,
  backdrops?: NonNullable<TmdbSearchResult['images']>['backdrops']
): string | undefined {
  if (Array.isArray(backdrops) && backdrops.length > 0) {
    // Prefer textless (iso_639_1 === null) high-res 16:9 promotional stills for clean Full-Bleed Hero
    const sorted = [...backdrops]
      .filter((b) => b.file_path && b.width >= 1200 && b.aspect_ratio >= 1.5)
      .sort((a, b) => {
        const cleanA = a.iso_639_1 === null ? 1 : 0;
        const cleanB = b.iso_639_1 === null ? 1 : 0;
        if (cleanA !== cleanB) return cleanB - cleanA;
        if (Math.abs(b.vote_average - a.vote_average) > 0.3) return b.vote_average - a.vote_average;
        return b.width - a.width;
      });
    if (sorted[0]?.file_path) {
      return `https://image.tmdb.org/t/p/w1280${sorted[0].file_path}`;
    }
  }
  return fallbackPath ? `https://image.tmdb.org/t/p/w1280${fallbackPath}` : undefined;
}

/**
 * Tests the user's personal TMDB API Key (v3) or Read Access Token (v4) in Settings.
 */
export async function testUserTmdbKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, message: 'Cole sua API Key (v3) ou Read Access Token (v4) do TMDB.' };

  try {
    const req = buildTmdbRequest('configuration', new URLSearchParams(), key);
    const res = await fetch(req.url, { headers: req.headers });
    if (res.ok) {
      return {
        ok: true,
        message: 'Chave TMDB validada! Os 7 destaques da Home agora receberão artes 16:9 em Full HD.',
      };
    }
    if (res.status === 401) {
      return { ok: false, message: 'Chave inválida ou expirada (HTTP 401). Verifique no painel do TMDB.' };
    }
    return { ok: false, message: `TMDB retornou HTTP ${res.status}. Tente novamente.` };
  } catch {
    return { ok: false, message: 'Não foi possível contatar api.themoviedb.org. Verifique sua conexão.' };
  }
}

/**
 * Optional, opt-in TMDB adapter using ONLY the user's own personal validation API key/token.
 * - Never bundled with any hardcoded key.
 * - Never creates playable items or alters stream URLs.
 * - Uses direct ID lookup when source provides `tmdb_id`, or strictly requires confidence >= 0.78.
 * - Selects clean 16:9 widescreen promotional backdrops (`w1280`) for the Home Hero carousel.
 */
async function queryUserTmdbAdapter(
  kind: 'movie' | 'series',
  rawTitle: string,
  year: string | undefined,
  settings: MetadataSettings,
  knownTmdbId?: string
): Promise<Omit<EnrichedMetadataRecord, 'itemKey'> | null> {
  const key = settings.tmdbApiKey.trim();
  if (!settings.enableExternalProvider || !key) return null;

  const lang = settings.language || 'pt-BR';
  const mediaSegment = kind === 'movie' ? 'movie' : 'tv';

  try {
    let chosenId: number | null = knownTmdbId && /^\d+$/.test(knownTmdbId) ? Number(knownTmdbId) : null;
    let confidence = chosenId ? 1.0 : 0;
    let fallbackItem: TmdbSearchResult | null = null;

    if (!chosenId) {
      const clean = cleanMediaTitle(rawTitle);
      const searchParams = new URLSearchParams({
        query: clean,
        language: lang,
        include_adult: 'false',
      });
      if (year) {
        searchParams.set(kind === 'movie' ? 'year' : 'first_air_date_year', year);
      }
      const searchReq = buildTmdbRequest(`search/${mediaSegment}`, searchParams, key);
      const searchRes = await fetch(searchReq.url, { headers: searchReq.headers });
      if (!searchRes.ok) return null;
      const searchJson = (await searchRes.json()) as { results?: TmdbSearchResult[] };
      const candidates = searchJson.results || [];
      if (candidates.length === 0) return null;

      let best: { item: TmdbSearchResult; confidence: number } | null = null;
      for (const cand of candidates.slice(0, 6)) {
        const title = cand.title || cand.name || '';
        const orig = cand.original_title || cand.original_name;
        const date = cand.release_date || cand.first_air_date;
        const conf = computeMatchConfidence(clean, year, title, orig, date);
        if (!best || conf > best.confidence) {
          best = { item: cand, confidence: conf };
        }
      }

      if (!best || best.confidence < 0.78) return null;
      chosenId = best.item.id;
      confidence = best.confidence;
      fallbackItem = best.item;
    }

    // Fetch full detail + clean promotional 16:9 backdrops
    const detailParams = new URLSearchParams({
      language: lang,
      append_to_response: 'images',
      include_image_language: 'null,pt,en',
    });
    const detailReq = buildTmdbRequest(`${mediaSegment}/${chosenId}`, detailParams, key);
    const detailRes = await fetch(detailReq.url, { headers: detailReq.headers });
    const detail: TmdbSearchResult | null = detailRes.ok
      ? ((await detailRes.json()) as TmdbSearchResult)
      : fallbackItem;

    if (!detail) return null;

    const date = detail.release_date || detail.first_air_date;
    const genreText = detail.genres?.length
      ? detail.genres
          .map((g) => g.name)
          .slice(0, 3)
          .join(', ')
      : undefined;
    const durationText =
      detail.runtime && detail.runtime > 0
        ? detail.runtime >= 60
          ? `${Math.floor(detail.runtime / 60)}h ${detail.runtime % 60}min`
          : `${detail.runtime} min`
        : undefined;

    return {
      provider: 'tmdb_user_key',
      externalId: String(detail.id),
      confidence,
      fetchedAt: Date.now(),
      language: lang,
      poster: detail.poster_path ? `https://image.tmdb.org/t/p/w500${detail.poster_path}` : undefined,
      backdrop: pickBestTmdbBackdrop(detail.backdrop_path, detail.images?.backdrops),
      plot: detail.overview?.trim() || undefined,
      genre: genreText,
      year: date ? date.slice(0, 4) : undefined,
      duration: durationText,
      rating: detail.vote_average && detail.vote_average > 0 ? detail.vote_average.toFixed(1) : undefined,
      attribution: 'TMDB (chave pessoal)',
    };
  } catch {
    return null;
  }
}

export interface EnrichRequest {
  itemKey: string;
  itemId: string;
  kind: 'movie' | 'series';
  rawTitle: string;
  year?: string;
  hasBackdrop?: boolean;
  hasPlot?: boolean;
  heroOnly?: boolean;
  playlist: PlaylistSource | null;
  settings: MetadataSettings;
}

/**
 * Layered enrichment resolver per VISTUNO Spec 4.12.1:
 * Layer 1: Local cache check (auto-upgrades if user later enables TMDB personal key).
 * Layer 2: Source's own API (`get_vod_info` / `get_series_info` on Xtream Codes) — 100% source-native.
 * Layer 3a: Free open TVMaze CC BY-SA 4.0 widescreen backgrounds strictly for Home Hero Series.
 * Layer 3b: Optional opt-in TMDB personal validation key for cinema-grade 16:9 backdrops on Home Hero Movies + Series.
 * Never alters stream URLs or creates playback availability.
 */
export async function resolveEnrichedMetadata(req: EnrichRequest): Promise<EnrichedMetadataRecord | null> {
  const wantsTmdb = Boolean(req.settings.enableExternalProvider && req.settings.tmdbApiKey.trim());
  const cached = getCachedMetadata(req.itemKey);
  if (cached) {
    const canUpgradeWithTmdb = wantsTmdb && cached.provider !== 'tmdb_user_key' && !cached.attribution?.includes('TMDB');
    if (!canUpgradeWithTmdb) return cached;
  }

  const inflightKey = `${req.itemKey}:${wantsTmdb ? 'tmdb' : 'base'}`;
  const existingPromise = inFlight.get(inflightKey);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<EnrichedMetadataRecord | null> => {
    try {
      let record: EnrichedMetadataRecord | null = cached;

      // Layer 1: Query user's own Xtream source for richer Movie or Series details
      if (
        !record &&
        req.settings.enableSourceDetails &&
        req.playlist?.type === 'xtream' &&
        req.playlist.xtream
      ) {
        const sourceInfo =
          req.kind === 'movie'
            ? await fetchXtreamVodInfo(req.playlist.xtream, req.itemId)
            : await fetchXtreamSeriesInfoMeta(req.playlist.xtream, req.itemId);

        if (
          sourceInfo &&
          (sourceInfo.backdrop || sourceInfo.plot || sourceInfo.genre || sourceInfo.cast || sourceInfo.duration || sourceInfo.tmdbId)
        ) {
          record = {
            itemKey: req.itemKey,
            provider: 'source_api',
            externalId: sourceInfo.tmdbId,
            confidence: 1.0,
            fetchedAt: Date.now(),
            language: req.settings.language || 'pt-BR',
            poster: sourceInfo.poster,
            backdrop: upgradeKnownImageUrl(sourceInfo.backdrop, 'w1280'),
            plot: sourceInfo.plot,
            genre: sourceInfo.genre,
            year: sourceInfo.year,
            duration: sourceInfo.duration,
            rating: sourceInfo.rating,
            cast: sourceInfo.cast,
            director: sourceInfo.director,
            attribution: 'Detalhes oficiais da própria fonte',
          };
        }
      }

      const inferredYear = req.year || record?.year || extractYear(req.rawTitle);

      // Layer 2 (Opt-in TMDB Personal Key): Upgrades Home Hero Movies & Series to 16:9 Full HD promotional backdrops
      if (wantsTmdb) {
        const knownTmdbId = record?.provider === 'source_api' ? record.externalId : undefined;
        const ext = await queryUserTmdbAdapter(req.kind, req.rawTitle, inferredYear, req.settings, knownTmdbId);
        if (ext) {
          record = {
            itemKey: req.itemKey,
            provider: 'tmdb_user_key',
            externalId: ext.externalId || record?.externalId,
            confidence: ext.confidence,
            fetchedAt: Date.now(),
            language: ext.language,
            poster: record?.poster || ext.poster,
            // When user explicitly enabled TMDB, prioritize TMDB's clean 16:9 w1280 promotional backdrop
            backdrop: ext.backdrop || record?.backdrop,
            plot: ext.plot || record?.plot,
            genre: ext.genre || record?.genre,
            year: record?.year || ext.year,
            duration: record?.duration || ext.duration,
            rating: ext.rating || record?.rating,
            cast: record?.cast,
            director: record?.director,
            attribution: ext.attribution,
          };
        }
      }

      // Layer 3 (Free Open TVMaze CC BY-SA 4.0): Strictly for Home Hero Series lacking a clean widescreen backdrop
      if (
        req.heroOnly &&
        req.kind === 'series' &&
        req.settings.enableOpenHeroArtwork &&
        !record?.backdrop &&
        !req.hasBackdrop
      ) {
        const tvmaze = await queryTvmazeHeroBackdrop(req.rawTitle, inferredYear);
        if (tvmaze) {
          record = {
            itemKey: req.itemKey,
            provider: record ? record.provider : tvmaze.provider,
            externalId: record?.externalId || tvmaze.externalId,
            confidence: record ? Math.min(record.confidence, tvmaze.confidence) : tvmaze.confidence,
            fetchedAt: Date.now(),
            language: tvmaze.language,
            poster: record?.poster || tvmaze.poster,
            backdrop: tvmaze.backdrop,
            plot: record?.plot || tvmaze.plot,
            genre: record?.genre || tvmaze.genre,
            year: record?.year || tvmaze.year,
            duration: record?.duration,
            rating: record?.rating || tvmaze.rating,
            cast: record?.cast,
            director: record?.director,
            attribution: tvmaze.attribution,
          };
        }
      }

      if (record) {
        const cache = readCacheMap();
        cache[req.itemKey] = record;
        writeCacheMap(cache);
      }
      return record;
    } finally {
      inFlight.delete(inflightKey);
    }
  })();

  inFlight.set(inflightKey, task);
  return task;
}
