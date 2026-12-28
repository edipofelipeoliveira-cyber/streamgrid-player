import type { CategoryItem, LiveChannel, ParentalConfig, PlaylistCatalog, SeriesItem, VodItem } from '../types/media';
import { normalizeText } from './dedupe';

const ADULT_KEYWORDS = [
  'adulto',
  'adultos',
  'adult',
  'xxx',
  '+18',
  '18+',
  'sexy',
  'sextreme',
  'sex priv',
  'porno',
  'porn',
  'erotico',
  'erotica',
  'playboy',
  'venus',
  'privet',
  'hentai',
  'hot ',
  ' hot',
  'brazzers',
  'penthouse',
  'hustler',
  'dorcel',
  'vivid',
  'redlight',
  'somente adultos',
  'para adultos',
];

const HORROR_KEYWORDS = [
  'terror',
  'horror',
  'slasher',
  'gore',
  'suspense +18',
];

export function matchesAdultKeywords(text: string): boolean {
  const hay = ` ${normalizeText(text)} `;
  return ADULT_KEYWORDS.some((kw) => hay.includes(kw));
}

export function matchesHorrorKeywords(text: string): boolean {
  const hay = ` ${normalizeText(text)} `;
  return HORROR_KEYWORDS.some((kw) => hay.includes(kw));
}

export function isCategoryRestricted(
  categoryId: string,
  categoryName: string,
  config: ParentalConfig
): boolean {
  if (!config.enabled) return false;
  if (config.blockedCategoryIds.includes(categoryId)) return true;
  if (config.blockAdult && matchesAdultKeywords(categoryName)) return true;
  if (config.blockHorror && matchesHorrorKeywords(categoryName)) return true;
  if (config.blockedKeywords.length > 0) {
    const hay = normalizeText(categoryName);
    if (config.blockedKeywords.some((kw) => kw.trim() && hay.includes(normalizeText(kw)))) {
      return true;
    }
  }
  return false;
}

export function isItemRestricted(
  name: string,
  categoryId: string,
  categoryName: string,
  config: ParentalConfig
): boolean {
  if (!config.enabled) return false;
  if (isCategoryRestricted(categoryId, categoryName, config)) return true;
  const hay = `${name} ${categoryName}`;
  if (config.blockAdult && matchesAdultKeywords(hay)) return true;
  if (config.blockHorror && matchesHorrorKeywords(hay)) return true;
  if (config.blockedKeywords.length > 0) {
    const norm = normalizeText(hay);
    if (config.blockedKeywords.some((kw) => kw.trim() && norm.includes(normalizeText(kw)))) {
      return true;
    }
  }
  return false;
}

export interface ParentalFilterResult {
  liveCategories: CategoryItem[];
  liveChannels: LiveChannel[];
  vodCategories: CategoryItem[];
  vodItems: VodItem[];
  seriesCategories: CategoryItem[];
  seriesItems: SeriesItem[];
  hiddenCount: number;
}

/**
 * Applies global parental control across Live TV, Movies and Series.
 * - When `sessionUnlocked` is true, everything is visible.
 * - When `config.enabled` is true and `config.mode === 'hide'`, restricted items/categories are hidden.
 * - When `config.mode === 'pin'`, categories remain listed (with lock indicators) and items are guarded by PIN on playback/open.
 */
export function applyParentalFilter(
  catalog: PlaylistCatalog,
  config: ParentalConfig,
  sessionUnlocked: boolean
): ParentalFilterResult {
  if (!config.enabled || sessionUnlocked || config.mode !== 'hide') {
    return {
      liveCategories: catalog.liveCategories,
      liveChannels: catalog.liveChannels,
      vodCategories: catalog.vodCategories,
      vodItems: catalog.vodItems,
      seriesCategories: catalog.seriesCategories,
      seriesItems: catalog.seriesItems,
      hiddenCount: 0,
    };
  }

  const liveChannels = catalog.liveChannels.filter(
    (c) => !isItemRestricted(c.name, c.categoryId, c.categoryName, config)
  );
  const vodItems = catalog.vodItems.filter(
    (m) => !isItemRestricted(m.name, m.categoryId, m.categoryName, config)
  );
  const seriesItems = catalog.seriesItems.filter(
    (s) => !isItemRestricted(s.name, s.categoryId, s.categoryName, config)
  );

  const liveCategories = catalog.liveCategories.filter(
    (cat) => !isCategoryRestricted(cat.id, cat.name, config)
  );
  const vodCategories = catalog.vodCategories.filter(
    (cat) => !isCategoryRestricted(cat.id, cat.name, config)
  );
  const seriesCategories = catalog.seriesCategories.filter(
    (cat) => !isCategoryRestricted(cat.id, cat.name, config)
  );

  const hiddenCount =
    catalog.liveChannels.length -
    liveChannels.length +
    (catalog.vodItems.length - vodItems.length) +
    (catalog.seriesItems.length - seriesItems.length);

  return {
    liveCategories,
    liveChannels,
    vodCategories,
    vodItems,
    seriesCategories,
    seriesItems,
    hiddenCount,
  };
}
