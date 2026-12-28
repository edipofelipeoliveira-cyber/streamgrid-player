import type { EnrichedMetadataRecord, MetadataSettings, PlaylistSource } from '../types/media';
import { cleanMediaTitle, extractYear, normalizeText } from '../utils/dedupe';
import { fetchXtreamVodInfo } from './xtreamClient';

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
}

/**
 * Optional, opt-in TMDB adapter using ONLY the user's own personal validation API key/token.
 * - Never bundled with any hardcoded key.
 * - Never creates playable items or alters stream URLs.
 * - Strictly requires confidence >= 0.78 before associating metadata.
 */
async function queryUserTmdbAdapter(
  kind: 'movie' | 'series',
  rawTitle: string,
  year: string | undefined,
  settings: MetadataSettings
): Promise<Omit<EnrichedMetadataRecord, 'itemKey'> | null> {
  const key = settings.tmdbApiKey.trim();
  if (!settings.enableExternalProvider || !key) return null;

  const clean = cleanMediaTitle(rawTitle);
  const endpoint = kind === 'movie' ? 'search/movie' : 'search/tv';
  const params = new URLSearchParams({
    query: clean,
    language: settings.language || 'pt-BR',
    include_adult: 'false',
  });
  if (year) {
    params.set(kind === 'movie' ? 'year' : 'first_air_date_year', year);
  }

  const isBearer = key.length > 45;
  if (!isBearer) params.set('api_key', key);

  try {
    const res = await fetch(`https://api.themoviedb.org/3/${endpoint}?${params.toString()}`, {
      headers: isBearer ? { Authorization: `Bearer ${key}`, Accept: 'application/json' } : { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: TmdbSearchResult[] };
    const candidates = json.results || [];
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

    // Reject ambiguous matches (< 0.78 confidence) per Spec 4.12.3 & META-08
    if (!best || best.confidence < 0.78) return null;

    const chosen = best.item;
    const date = chosen.release_date || chosen.first_air_date;
    return {
      provider: 'tmdb_user_key',
      externalId: String(chosen.id),
      confidence: best.confidence,
      fetchedAt: Date.now(),
      language: settings.language || 'pt-BR',
      poster: chosen.poster_path ? `https://image.tmdb.org/t/p/w500${chosen.poster_path}` : undefined,
      backdrop: chosen.backdrop_path ? `https://image.tmdb.org/t/p/w1280${chosen.backdrop_path}` : undefined,
      plot: chosen.overview?.trim() || undefined,
      year: date ? date.slice(0, 4) : undefined,
      rating: chosen.vote_average && chosen.vote_average > 0 ? chosen.vote_average.toFixed(1) : undefined,
      attribution: 'TMDB (chave pessoal de validação)',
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
  playlist: PlaylistSource | null;
  settings: MetadataSettings;
}

/**
 * Layered enrichment resolver per VISTUNO Spec 4.12.1:
 * Layer 1: Local cache check.
 * Layer 2: Source's own API (`get_vod_info` on Xtream Codes) — 100% legal & source-native.
 * Layer 3: Optional opt-in external metadata adapter (only if user explicitly enabled & provided personal key).
 * Never alters stream URLs or creates playback availability.
 */
export async function resolveEnrichedMetadata(req: EnrichRequest): Promise<EnrichedMetadataRecord | null> {
  const cached = getCachedMetadata(req.itemKey);
  if (cached) return cached;

  const existingPromise = inFlight.get(req.itemKey);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<EnrichedMetadataRecord | null> => {
    try {
      let record: EnrichedMetadataRecord | null = null;

      // Layer 2: Query user's own Xtream source for richer VOD details (backdrop, plot, cast, duration)
      if (
        req.settings.enableSourceDetails &&
        req.kind === 'movie' &&
        req.playlist?.type === 'xtream' &&
        req.playlist.xtream
      ) {
        const vodInfo = await fetchXtreamVodInfo(req.playlist.xtream, req.itemId);
        if (vodInfo && (vodInfo.backdrop || vodInfo.plot || vodInfo.genre || vodInfo.cast || vodInfo.duration)) {
          record = {
            itemKey: req.itemKey,
            provider: 'source_api',
            externalId: vodInfo.tmdbId,
            confidence: 1.0,
            fetchedAt: Date.now(),
            language: req.settings.language || 'pt-BR',
            poster: vodInfo.poster,
            backdrop: vodInfo.backdrop,
            plot: vodInfo.plot,
            genre: vodInfo.genre,
            year: vodInfo.year,
            duration: vodInfo.duration,
            rating: vodInfo.rating,
            cast: vodInfo.cast,
            director: vodInfo.director,
            attribution: 'Detalhes oficiais da própria fonte',
          };
        }
      }

      // Layer 3: Optional opt-in external adapter (only if still missing backdrop/plot and user configured it)
      const needsMore = !record?.backdrop || !record?.plot;
      if (needsMore && req.settings.enableExternalProvider && req.settings.tmdbApiKey.trim()) {
        const inferredYear = req.year || extractYear(req.rawTitle);
        const ext = await queryUserTmdbAdapter(req.kind, req.rawTitle, inferredYear, req.settings);
        if (ext) {
          record = {
            itemKey: req.itemKey,
            provider: record ? record.provider : ext.provider,
            externalId: record?.externalId || ext.externalId,
            confidence: record ? Math.min(record.confidence, ext.confidence) : ext.confidence,
            fetchedAt: Date.now(),
            language: ext.language,
            poster: record?.poster || ext.poster,
            backdrop: record?.backdrop || ext.backdrop,
            plot: record?.plot || ext.plot,
            genre: record?.genre || ext.genre,
            year: record?.year || ext.year,
            duration: record?.duration,
            rating: record?.rating || ext.rating,
            cast: record?.cast,
            director: record?.director,
            attribution: record
              ? `${record.attribution} + ${ext.attribution}`
              : ext.attribution,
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
      inFlight.delete(req.itemKey);
    }
  })();

  inFlight.set(req.itemKey, task);
  return task;
}
