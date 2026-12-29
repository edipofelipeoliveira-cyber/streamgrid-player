import type {
  EnrichedMetadataRecord,
  GroupedVod,
  ParentalConfig,
  SeriesItem,
  WatchHistoryEntry,
} from '../types/media';
import { normalizeText } from './dedupe';

export type SmartGenreId =
  | 'adventure'
  | 'drama'
  | 'romance'
  | 'family'
  | 'action'
  | 'scifi'
  | 'comedy'
  | 'thriller'
  | 'horror'
  | 'docs'
  | 'crime'
  | 'superhero'
  | 'war'
  | 'anime'
  | 'romcom'
  | 'mystery'
  | 'sports'
  | 'music'
  | 'western'
  | 'classics';

export interface SmartHomeItem {
  id: string;
  kind: 'movie' | 'series';
  title: string;
  year?: string;
  rating?: string;
  poster?: string;
  subtitle: string;
  variantsCount?: number;
  movieGroup?: GroupedVod;
  seriesItem?: SeriesItem;
}

export interface SmartGenreRail {
  id: SmartGenreId;
  title: string;
  reasonTag?: string;
  items: SmartHomeItem[];
  affinityScore: number;
}

interface GenreRule {
  id: SmartGenreId;
  title: string;
  genreTokens: string[];
  plotTokens: string[];
  isHorror?: boolean;
}

const GENRE_RULES: GenreRule[] = [
  {
    id: 'adventure',
    title: 'Aventura & Épicos',
    genreTokens: ['aventura', 'adventure', 'epico', 'epicos', 'faroeste', 'western'],
    plotTokens: ['expedicao', 'jornada', 'tesouro', 'ilha', 'selva', 'pirata', 'viagem', 'missao epica', 'reino'],
  },
  {
    id: 'drama',
    title: 'Drama & Histórias Marcantes',
    genreTokens: ['drama', 'biografia', 'biography', 'historico', 'historia', 'history', 'melodrama'],
    plotTokens: ['emocionante', 'tribunal', 'sobrevivencia', 'superacao', 'tragedia', 'conflito familiar', 'redencao'],
  },
  {
    id: 'romance',
    title: 'Romance & Paixão',
    genreTokens: ['romance', 'romantico', 'romantica', 'comedia romantica', 'dorama', 'novela'],
    plotTokens: ['amor', 'paixao', 'apaixona', 'casamento', 'namoro', 'coracao', 'relacionamento', 'beijo'],
  },
  {
    id: 'family',
    title: 'Família & Animação',
    genreTokens: ['familia', 'family', 'animacao', 'animation', 'infantil', 'kids', 'desenho', 'disney', 'pixar'],
    plotTokens: ['crianca', 'criancas', 'amizade', 'magico', 'escola de magia', 'animal falante', 'conto de fadas'],
  },
  {
    id: 'action',
    title: 'Ação & Adrenalina',
    genreTokens: ['acao', 'action', 'guerra', 'war', 'artes marciais', 'luta', 'super-heroi', 'herois'],
    plotTokens: ['combate', 'agente secreto', 'explosao', 'perseguicao', 'mercenarios', 'vinganca', 'batalha', 'resgate'],
  },
  {
    id: 'scifi',
    title: 'Ficção Científica & Fantasia',
    genreTokens: ['ficcao', 'sci-fi', 'science fiction', 'fantasia', 'fantasy', 'anime', 'cyberpunk'],
    plotTokens: ['futuro', 'espaco', 'espacial', 'galaxia', 'multiverso', 'robo', 'alien', 'dragao', 'feiticeiro', 'magia'],
  },
  {
    id: 'comedy',
    title: 'Comédia & Alto Astral',
    genreTokens: ['comedia', 'comedy', 'humor', 'stand-up', 'parodia', 'sitcom'],
    plotTokens: ['divertido', 'divertida', 'trapalhada', 'mal-entendido', 'risada', 'hilariante', 'comico', 'engraçado'],
  },
  {
    id: 'thriller',
    title: 'Suspense & Mistério',
    genreTokens: ['suspense', 'thriller', 'misterio', 'mystery', 'crime', 'policial', 'investigacao'],
    plotTokens: ['detetive', 'desaparecimento', 'conspiracao', 'assassino', 'segredo', 'sequestro', 'fuga', 'enigma'],
  },
  {
    id: 'horror',
    title: 'Terror & Sobrenatural',
    genreTokens: ['terror', 'horror', 'sobrenatural', 'slasher'],
    plotTokens: ['assombracao', 'fantasma', 'demonio', 'exorcismo', 'zumbi', 'vampiro', 'maldicao', 'pesadelo'],
    isHorror: true,
  },
  {
    id: 'docs',
    title: 'Documentários & Mundo Real',
    genreTokens: ['documentario', 'documentarios', 'documentary', 'ciencia', 'natureza'],
    plotTokens: ['bastidores', 'historia real', 'entrevistas', 'planeta', 'vida selvagem', 'investigativo'],
  },
  {
    id: 'crime',
    title: 'Crime & Investigação',
    genreTokens: ['crime', 'policial', 'mafia', 'gangster', 'cartel', 'noir'],
    plotTokens: ['cartel', 'trafico', 'assalto', 'ladrao', 'policia', 'investigador', 'crime organizado', 'gangue'],
  },
  {
    id: 'superhero',
    title: 'Super-Heróis & Quadrinhos',
    genreTokens: ['super-heroi', 'herois', 'marvel', 'dc', 'hq', 'quadrinhos'],
    plotTokens: ['superpoder', 'vingadores', 'aranha', 'batman', 'superman', 'mutante', 'vilao', 'identidade secreta'],
  },
  {
    id: 'war',
    title: 'Guerra & Estratégia',
    genreTokens: ['guerra', 'war', 'militar', 'batalha'],
    plotTokens: ['exercito', 'soldado', 'trincheira', 'segunda guerra', 'combate militar', 'esquadrao', 'veterano'],
  },
  {
    id: 'anime',
    title: 'Animes & Cultura Oriental',
    genreTokens: ['anime', 'animes', 'manga', 'japones', 'coreano', 'dorama', 'k-drama'],
    plotTokens: ['toquio', 'seul', 'samurai', 'ninja', 'shonen', 'escola japonesa'],
  },
  {
    id: 'romcom',
    title: 'Comédia Romântica',
    genreTokens: ['comedia romantica', 'romcom'],
    plotTokens: ['encontro', 'casal', 'noivado', 'falso namoro', 'apaixonar', 'comedia romantica'],
  },
  {
    id: 'mystery',
    title: 'Mistério Psicológico',
    genreTokens: ['misterio', 'mystery', 'psicologico', 'enigma'],
    plotTokens: ['memoria', 'mente', 'paranoia', 'reviravolta', 'desaparecido', 'obsessao', 'labirinto'],
  },
  {
    id: 'sports',
    title: 'Esportes & Superação',
    genreTokens: ['esporte', 'esportes', 'sport', 'futebol', 'boxe', 'corrida', 'luta'],
    plotTokens: ['campeonato', 'atleta', 'treinador', 'torneio', 'olimpiada', 'ringue', 'corrida', 'rugbi', 'basquete'],
  },
  {
    id: 'music',
    title: 'Musical & Shows',
    genreTokens: ['musical', 'musica', 'music', 'show', 'shows', 'concerto', 'danca'],
    plotTokens: ['banda', 'cantor', 'cantora', 'palco', 'turne', 'orquestra', 'cancao', 'festival'],
  },
  {
    id: 'western',
    title: 'Faroeste & Fronteira',
    genreTokens: ['faroeste', 'western', 'velho oeste', 'bang-bang'],
    plotTokens: ['xerife', 'pistoleiro', 'cavalo', 'deserto', 'fronteira', 'foras da lei', 'rancho'],
  },
  {
    id: 'classics',
    title: 'Clássicos Inesquecíveis',
    genreTokens: ['classico', 'classicos', 'retro', 'anos 80', 'anos 90', 'cult'],
    plotTokens: ['classico', 'nostalgia', 'geracao', 'lenda do cinema'],
  },
];

function deterministicHash(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 10000) / 10000;
}

function readAllCachedMetadata(): Record<string, EnrichedMetadataRecord> {
  try {
    const raw = localStorage.getItem('vistuno_metadata_cache_v1');
    return raw ? (JSON.parse(raw) as Record<string, EnrichedMetadataRecord>) : {};
  } catch {
    return {};
  }
}

function detectGenresFromText(
  primaryGenreText: string,
  categoryText: string,
  plotText: string,
  titleText: string
): Map<SmartGenreId, number> {
  const scores = new Map<SmartGenreId, number>();
  const gNorm = normalizeText(primaryGenreText);
  const cNorm = normalizeText(categoryText);
  const pNorm = normalizeText(plotText);
  const tNorm = normalizeText(titleText);

  for (const rule of GENRE_RULES) {
    let score = 0;
    for (const tk of rule.genreTokens) {
      if (gNorm && gNorm.includes(tk)) score += 6;
      if (cNorm && cNorm.includes(tk)) score += 3.5;
      if (tNorm && tNorm.includes(tk)) score += 1.4;
    }
    if (pNorm) {
      for (const ptk of rule.plotTokens) {
        if (pNorm.includes(ptk)) {
          score += 2.2;
          break;
        }
      }
    }
    if (score > 0) {
      scores.set(rule.id, score);
    }
  }

  return scores;
}

/**
 * Computes per-profile taste affinity across cinematic genres based on watch history & favorites.
 * Strictly isolated to the active profile so each family member gets tailored Home discovery rails.
 */
export function computeProfileGenreAffinity(
  history: WatchHistoryEntry[],
  favorites: Set<string>,
  movies: GroupedVod[],
  series: SeriesItem[],
  enrichedMap: Record<string, EnrichedMetadataRecord>
): Map<SmartGenreId, number> {
  const affinity = new Map<SmartGenreId, number>();
  const movieByItemId = new Map<string, GroupedVod>();
  for (const g of movies) {
    movieByItemId.set(g.groupKey, g);
    for (const v of g.variants) {
      movieByItemId.set(v.item.id, g);
    }
  }
  const seriesById = new Map<string, SeriesItem>();
  for (const s of series) {
    seriesById.set(s.id, s);
  }

  const addAffinity = (genres: Map<SmartGenreId, number>, weight: number) => {
    for (const [gid, sc] of genres.entries()) {
      affinity.set(gid, (affinity.get(gid) || 0) + sc * weight);
    }
  };

  // Weight recent watch history strongest
  history.slice(0, 35).forEach((entry, idx) => {
    const recencyWeight = Math.max(0.35, 1.5 - idx * 0.04);
    const completionBoost =
      entry.durationSec && entry.progressSec && entry.progressSec / entry.durationSec > 0.3 ? 1.35 : 1.0;

    if (entry.mediaType === 'movie') {
      const g = movieByItemId.get(entry.id);
      if (g) {
        const meta = enrichedMap[g.groupKey];
        const genres = detectGenresFromText(
          meta?.genre || '',
          g.categoryName,
          meta?.plot || g.plot || '',
          g.cleanTitle
        );
        addAffinity(genres, recencyWeight * completionBoost);
      }
    } else if (entry.mediaType === 'series') {
      const serId = entry.id.split(':').slice(0, 3).join(':');
      const s = seriesById.get(entry.id) || seriesById.get(serId);
      if (s) {
        const meta = enrichedMap[`ser_${s.id}`];
        const genres = detectGenresFromText(
          meta?.genre || s.genre || '',
          s.categoryName,
          meta?.plot || s.plot || '',
          s.name
        );
        addAffinity(genres, recencyWeight * completionBoost);
      }
    }
  });

  // Weight favorites strongly (explicit taste signal!)
  for (const favId of favorites) {
    const g = movieByItemId.get(favId);
    if (g) {
      const meta = enrichedMap[g.groupKey];
      const genres = detectGenresFromText(
        meta?.genre || '',
        g.categoryName,
        meta?.plot || g.plot || '',
        g.cleanTitle
      );
      addAffinity(genres, 1.8);
      continue;
    }
    const s = seriesById.get(favId);
    if (s) {
      const meta = enrichedMap[`ser_${s.id}`];
      const genres = detectGenresFromText(
        meta?.genre || s.genre || '',
        s.categoryName,
        meta?.plot || s.plot || '',
        s.name
      );
      addAffinity(genres, 1.8);
    }
  }

  return affinity;
}

/**
 * Builds 6 to 8 smart, metadata-driven, profile-personalized Genre Discovery rails for the Home screen.
 * - Crosses playlist folder boundaries using cached metadata genres, series genres, plot & categories.
 * - Adapts order and highlights based on the active profile's taste affinity.
 * - Automatically rotates recommendations every 24 hours via `dayKey + profileId`.
 */
export function buildSmartGenreRails(params: {
  movies: GroupedVod[];
  series: SeriesItem[];
  history: WatchHistoryEntry[];
  favorites: Set<string>;
  liveEnrichedMap: Record<string, EnrichedMetadataRecord>;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  dayKey: number;
  profileId: string;
  maxRails?: number;
  itemsPerRail?: number;
}): SmartGenreRail[] {
  const {
    movies,
    series,
    history,
    favorites,
    liveEnrichedMap,
    parentalConfig,
    parentalUnlocked,
    dayKey,
    profileId,
    maxRails = 8,
    itemsPerRail = 14,
  } = params;

  const cachedMeta = readAllCachedMetadata();
  const mergedMeta: Record<string, EnrichedMetadataRecord> = { ...cachedMeta, ...liveEnrichedMap };

  const blockHorror = parentalConfig.enabled && !parentalUnlocked && parentalConfig.blockHorror;
  const affinity = computeProfileGenreAffinity(history, favorites, movies, series, mergedMeta);

  // Bucket candidates across genres (a single movie with "Aventura, Drama, Família" can enrich multiple rails!)
  const buckets = new Map<SmartGenreId, Array<{ item: SmartHomeItem; score: number }>>();
  for (const rule of GENRE_RULES) {
    if (rule.isHorror && blockHorror) continue;
    buckets.set(rule.id, []);
  }

  const pushToBuckets = (
    item: SmartHomeItem,
    genres: Map<SmartGenreId, number>,
    baseQuality: number
  ) => {
    for (const [gid, matchScore] of genres.entries()) {
      const bucket = buckets.get(gid);
      if (!bucket) continue;
      // 24-hour native deterministic rotation per profile
      const dailySpin = deterministicHash(`${dayKey}:${profileId}:${gid}:${item.id}`) * 18;
      bucket.push({ item, score: matchScore * 6 + baseQuality + dailySpin });
    }
  };

  // Sample fast across the catalog (capped at 1400 movies + 700 series for instant <8ms frames)
  const movieStep = movies.length > 1400 ? Math.ceil(movies.length / 1400) : 1;
  for (let i = 0; i < movies.length; i += movieStep) {
    const g = movies[i];
    const meta = mergedMeta[g.groupKey];
    const genres = detectGenresFromText(
      meta?.genre || '',
      g.categoryName,
      meta?.plot || g.plot || '',
      g.cleanTitle
    );
    const yr = parseInt(meta?.year || g.year || '0', 10);
    // Tag pre-2005 movies automatically as Clássicos Inesquecíveis!
    if (yr > 1940 && yr <= 2004 && !genres.has('classics')) {
      genres.set('classics', 4.5);
    }
    if (genres.size === 0) continue;

    const rt = parseFloat(meta?.rating || g.rating || '0');
    const quality =
      (g.poster ? 14 : 0) +
      (yr >= 2024 ? 10 : yr >= 2020 ? 5 : 0) +
      (!Number.isNaN(rt) && rt > 0 ? Math.min(18, rt * 1.8) : 0);

    pushToBuckets(
      {
        id: g.groupKey,
        kind: 'movie',
        title: g.cleanTitle,
        year: meta?.year || g.year,
        rating: meta?.rating || g.rating,
        poster: g.poster || meta?.poster,
        subtitle: meta?.genre?.split(',')[0]?.trim() || g.year || g.categoryName,
        variantsCount: g.variants.length,
        movieGroup: g,
      },
      genres,
      quality
    );
  }

  const seriesStep = series.length > 700 ? Math.ceil(series.length / 700) : 1;
  for (let i = 0; i < series.length; i += seriesStep) {
    const s = series[i];
    const meta = mergedMeta[`ser_${s.id}`];
    const genres = detectGenresFromText(
      meta?.genre || s.genre || '',
      s.categoryName,
      meta?.plot || s.plot || '',
      s.name
    );
    if (genres.size === 0) continue;

    const yr = parseInt(meta?.year || s.year || '0', 10);
    const rt = parseFloat(meta?.rating || s.rating || '0');
    const quality =
      (s.poster ? 14 : 0) +
      (yr >= 2024 ? 10 : yr >= 2020 ? 5 : 0) +
      (!Number.isNaN(rt) && rt > 0 ? Math.min(18, rt * 1.8) : 0);

    pushToBuckets(
      {
        id: `ser_${s.id}`,
        kind: 'series',
        title: s.name,
        year: meta?.year || s.year,
        rating: meta?.rating || s.rating,
        poster: s.poster || meta?.poster,
        subtitle: s.genre?.split(',')[0]?.trim() || s.year || 'Série',
        seriesItem: s,
      },
      genres,
      quality
    );
  }

  const usedGlobally = new Set<string>();
  const rawRails: SmartGenreRail[] = [];

  // Rank genres: Profile's learned affinity FIRST, then daily 24h rotation among discovery genres!
  const rankedRules = GENRE_RULES.filter((r) => buckets.has(r.id)).sort((a, b) => {
    const affA = affinity.get(a.id) || 0;
    const affB = affinity.get(b.id) || 0;
    if (affA !== affB) return affB - affA;
    const spinA = deterministicHash(`${dayKey}:${profileId}:order:${a.id}`);
    const spinB = deterministicHash(`${dayKey}:${profileId}:order:${b.id}`);
    return spinB - spinA;
  });

  const hasProfileHistory = affinity.size > 0;

  for (const rule of rankedRules) {
    if (rawRails.length >= maxRails) break;
    const bucket = buckets.get(rule.id) || [];
    if (bucket.length < 3) continue;

    bucket.sort((a, b) => b.score - a.score);

    const picked: SmartHomeItem[] = [];
    for (const entry of bucket) {
      if (picked.length >= itemsPerRail) break;
      // Avoid showing the exact same title across two adjacent genre rails when plenty of titles exist
      if (usedGlobally.has(entry.item.id) && bucket.length > itemsPerRail * 2) continue;
      picked.push(entry.item);
      usedGlobally.add(entry.item.id);
    }

    if (picked.length >= 3) {
      const aff = affinity.get(rule.id) || 0;
      rawRails.push({
        id: rule.id,
        title: rule.title,
        reasonTag:
          hasProfileHistory && aff > 0
            ? rawRails.length === 0
              ? 'Baseado no seu perfil'
              : 'Para o seu gosto'
            : 'Seleção de hoje',
        items: picked,
        affinityScore: aff,
      });
    }
  }

  return rawRails;
}
