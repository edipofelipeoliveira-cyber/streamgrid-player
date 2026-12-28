import type { LiveChannel, SeriesItem, VodItem } from '../types/media';
import { normalizeText } from './dedupe';

const BLOCKED_ADULT_KEYWORDS = [
  'adulto',
  'adult',
  'xxx',
  '+18',
  '18+',
  'sexy',
  'porno',
  'erotico',
  'terror',
  'horror',
  'playboy',
  'venus',
  'sextreme',
  'privet',
  'hentai',
];

const KIDS_KEYWORDS = [
  'infantil',
  'infantis',
  'kids',
  'kid',
  'desenho',
  'desenhos',
  'animacao',
  'animation',
  'disney',
  'pixar',
  'dreamworks',
  'cartoon',
  'nickelodeon',
  'nick jr',
  'nickjr',
  'gloob',
  'gloobinho',
  'discovery kids',
  'boomerang',
  'tooncast',
  'tv ra tim bum',
  'ratimbum',
  'zoo moo',
  'zoomoo',
  'baby tv',
  'babytv',
  'familia',
  'family',
  'crianca',
  'peppa',
  'patrulha',
  'galinha',
  'mundo bita',
  'bob esponja',
  'turma da monica',
  'big buck bunny',
  'sintel',
  'teca',
  'alice no pais',
  'apenas um show',
  'casa magica',
  '31 minutos',
  'frozen',
  'toy story',
  'minions',
  'shrek',
  'pokemon',
  'barbie',
  'sonic',
  'mario',
];

export function isBlockedForKids(name: string, categoryName: string): boolean {
  const hay = normalizeText(`${name} ${categoryName}`);
  return BLOCKED_ADULT_KEYWORDS.some((kw) => hay.includes(kw));
}

export function isKidsItem(
  name: string,
  categoryName: string,
  categoryId: string,
  extraAllowedCategoryIds: Set<string>
): boolean {
  if (isBlockedForKids(name, categoryName)) return false;
  if (extraAllowedCategoryIds.has(categoryId)) return true;
  const hay = normalizeText(`${name} ${categoryName}`);
  return KIDS_KEYWORDS.some((kw) => hay.includes(kw));
}

export function filterKidsCatalog(
  channels: LiveChannel[],
  movies: VodItem[],
  series: SeriesItem[],
  extraAllowedCategoryIds: Set<string>
) {
  return {
    kidsChannels: channels.filter((c) => isKidsItem(c.name, c.categoryName, c.categoryId, extraAllowedCategoryIds)),
    kidsMovies: movies.filter((m) => isKidsItem(m.name, m.categoryName, m.categoryId, extraAllowedCategoryIds)),
    kidsSeries: series.filter((s) => isKidsItem(s.name, s.categoryName, s.categoryId, extraAllowedCategoryIds)),
  };
}
