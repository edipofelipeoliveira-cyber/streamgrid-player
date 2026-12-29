/**
 * VISTUNO KIDS — Full Illustrated Worlds Theme System & Filter Persistence
 *
 * Each of the 4 Kids worlds transforms the ENTIRE interface palette:
 * accents, buttons, top bar tint, card borders, focus rings, ambient ornaments,
 * and pre-wired PNG frame/border slots (`public/kids/frame-*.png`).
 */

export type KidsBackdropId = 'sky' | 'forest' | 'space' | 'ocean';
export type KidsFilterLevel = 'rigoroso' | 'moderado' | 'leve';

export interface KidsBackdropPreset {
  id: KidsBackdropId;
  label: string;
  shortLabel: string;
  imagePath: string;
  /** Rich dark-friendly storybook fallback gradient shown underneath or before PNG exists */
  fallbackGradient: string;
  /** Full design-system tokens that repaint the entire Kids UI when selected */
  accentHex: string;
  secondaryHex: string;
  accentFg: string;
  headerBg: string;
  surfaceBg: string;
  surfaceElevated: string;
  borderColor: string;
  glowHex: string;
  heroTint: string;
  badgeBg: string;
  badgeText: string;
  buttonGradient: string;
  barGradient: string;
  /** Matched companion mascot for this world */
  mascotPath: string;
  /** Optional PNG ornamental frame & header decoration slots (graceful fallback to built-in SVG ornaments) */
  cardFramePng: string;
  headerOrnamentPng: string;
}

export const KIDS_BACKDROPS: KidsBackdropPreset[] = [
  {
    id: 'sky',
    label: 'Reino nas Nuvens',
    shortLabel: 'Nuvens',
    imagePath: 'kids/bg-sky-kingdom.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 90% 60% at 80% 10%, rgba(86, 194, 255, 0.24) 0%, transparent 62%), radial-gradient(ellipse 70% 55% at 12% 85%, rgba(255, 217, 102, 0.16) 0%, transparent 60%), linear-gradient(180deg, #101d4f 0%, #111a42 55%, #0c1230 100%)',
    accentHex: '#56C2FF',
    secondaryHex: '#FFD966',
    accentFg: '#071733',
    headerBg: 'rgba(18, 30, 78, 0.90)',
    surfaceBg: 'rgba(21, 35, 90, 0.86)',
    surfaceElevated: 'rgba(32, 51, 122, 0.92)',
    borderColor: 'rgba(130, 206, 255, 0.30)',
    glowHex: 'rgba(86, 194, 255, 0.34)',
    heroTint: 'rgba(14, 24, 66, 0.92)',
    badgeBg: 'rgba(86, 194, 255, 0.20)',
    badgeText: '#9EE2FF',
    buttonGradient: 'linear-gradient(135deg, #56C2FF 0%, #3B9BFF 52%, #7D8BFF 100%)',
    barGradient: 'linear-gradient(90deg, #56C2FF 0%, #FFD966 100%)',
    mascotPath: 'kids/char-fox.png',
    cardFramePng: 'kids/frame-sky.png',
    headerOrnamentPng: 'kids/ornament-sky.png',
  },
  {
    id: 'forest',
    label: 'Floresta Encantada',
    shortLabel: 'Floresta',
    imagePath: 'kids/bg-magic-forest.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 85% 58% at 78% 12%, rgba(54, 229, 167, 0.24) 0%, transparent 62%), radial-gradient(ellipse 68% 52% at 15% 88%, rgba(255, 206, 84, 0.18) 0%, transparent 58%), linear-gradient(180deg, #0b2633 0%, #0d2030 56%, #081522 100%)',
    accentHex: '#36E5A7',
    secondaryHex: '#FFCE54',
    accentFg: '#052119',
    headerBg: 'rgba(11, 37, 45, 0.90)',
    surfaceBg: 'rgba(15, 47, 56, 0.86)',
    surfaceElevated: 'rgba(23, 68, 78, 0.92)',
    borderColor: 'rgba(86, 238, 178, 0.30)',
    glowHex: 'rgba(54, 229, 167, 0.34)',
    heroTint: 'rgba(9, 28, 36, 0.92)',
    badgeBg: 'rgba(54, 229, 167, 0.20)',
    badgeText: '#84FFD2',
    buttonGradient: 'linear-gradient(135deg, #36E5A7 0%, #1DC797 52%, #9CE85B 100%)',
    barGradient: 'linear-gradient(90deg, #36E5A7 0%, #FFCE54 100%)',
    mascotPath: 'kids/char-dragon.png',
    cardFramePng: 'kids/frame-forest.png',
    headerOrnamentPng: 'kids/ornament-forest.png',
  },
  {
    id: 'space',
    label: 'Galáxia dos Sonhos',
    shortLabel: 'Galáxia',
    imagePath: 'kids/bg-starry-galaxy.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 88% 60% at 76% 12%, rgba(199, 139, 255, 0.26) 0%, transparent 60%), radial-gradient(ellipse 66% 52% at 18% 85%, rgba(255, 133, 200, 0.18) 0%, transparent 58%), linear-gradient(180deg, #1b144f 0%, #151440 55%, #0c0b29 100%)',
    accentHex: '#C78BFF',
    secondaryHex: '#FF85C8',
    accentFg: '#190836',
    headerBg: 'rgba(28, 20, 72, 0.90)',
    surfaceBg: 'rgba(35, 25, 88, 0.86)',
    surfaceElevated: 'rgba(52, 37, 122, 0.92)',
    borderColor: 'rgba(205, 148, 255, 0.32)',
    glowHex: 'rgba(199, 139, 255, 0.36)',
    heroTint: 'rgba(20, 14, 56, 0.92)',
    badgeBg: 'rgba(199, 139, 255, 0.22)',
    badgeText: '#E8CBFF',
    buttonGradient: 'linear-gradient(135deg, #C78BFF 0%, #9E7BFF 46%, #FF7BC3 100%)',
    barGradient: 'linear-gradient(90deg, #C78BFF 0%, #FF85C8 55%, #FFE066 100%)',
    mascotPath: 'kids/char-astro-bear.png',
    cardFramePng: 'kids/frame-space.png',
    headerOrnamentPng: 'kids/ornament-space.png',
  },
  {
    id: 'ocean',
    label: 'Reino do Mar',
    shortLabel: 'Mar',
    imagePath: 'kids/bg-coral-ocean.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 85% 58% at 80% 10%, rgba(43, 230, 224, 0.26) 0%, transparent 62%), radial-gradient(ellipse 68% 52% at 14% 85%, rgba(255, 147, 123, 0.18) 0%, transparent 60%), linear-gradient(180deg, #092848 0%, #0b2042 56%, #07142e 100%)',
    accentHex: '#2BE6E0',
    secondaryHex: '#FF937B',
    accentFg: '#05222E',
    headerBg: 'rgba(9, 39, 68, 0.90)',
    surfaceBg: 'rgba(13, 50, 84, 0.86)',
    surfaceElevated: 'rgba(19, 70, 114, 0.92)',
    borderColor: 'rgba(68, 232, 228, 0.30)',
    glowHex: 'rgba(43, 230, 224, 0.35)',
    heroTint: 'rgba(7, 29, 54, 0.92)',
    badgeBg: 'rgba(43, 230, 224, 0.20)',
    badgeText: '#90FAF7',
    buttonGradient: 'linear-gradient(135deg, #2BE6E0 0%, #38BDF8 54%, #FF937B 100%)',
    barGradient: 'linear-gradient(90deg, #2BE6E0 0%, #FF937B 100%)',
    mascotPath: 'kids/char-owl.png',
    cardFramePng: 'kids/frame-ocean.png',
    headerOrnamentPng: 'kids/ornament-ocean.png',
  },
];

export const KIDS_CUSTOM_ASSETS = {
  logoCustom: 'kids/logo-kids-custom.png',
  bannerBiblicos: 'kids/banner-biblicos.jpg',
  icons: {
    all: 'kids/icon-home.png',
    movies: 'kids/icon-movies.png',
    series: 'kids/icon-series.png',
    biblical: 'kids/icon-biblical.png',
    live: 'kids/icon-tv.png',
    pin: 'kids/icon-pin.png',
  },
  characters: {
    fox: 'kids/char-fox.png',
    dragon: 'kids/char-dragon.png',
    owl: 'kids/char-owl.png',
    bunny: 'kids/char-bunny.png',
    astroBear: 'kids/char-astro-bear.png',
    doveLamb: 'kids/char-dove-lamb.png',
  },
} as const;

export function resolveKidsAssetUrl(relativePath: string): string {
  const envBase = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  const cleanBase = envBase.replace(/\/+$/, '');
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${cleanBase}/${cleanPath}?v=4`;
}

const KIDS_BG_STORAGE_KEY = 'vistuno_kids_backdrop_v1';
const KIDS_FILTER_LEVEL_KEY = 'vistuno_kids_filter_level_v1';
const KIDS_CATEGORY_OVERRIDES_KEY = 'vistuno_kids_category_overrides_v1';

export type KidsCategoryScope = 'movies' | 'series' | 'live';

export interface KidsCategoryOverrides {
  /** Scoped normalized keys (`movies::...`, `series::...`, `live::...`) explicitly approved by parents */
  allowedKeys: string[];
  /** Scoped normalized keys explicitly hidden/blocked by parents */
  blockedKeys: string[];
}

export function buildKidsCategoryKey(scope: KidsCategoryScope, categoryName: string): string {
  const norm = (categoryName || 'sem categoria')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${scope}::${norm}`;
}

export function loadKidsCategoryOverrides(): KidsCategoryOverrides {
  try {
    const raw = window.localStorage.getItem(KIDS_CATEGORY_OVERRIDES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<KidsCategoryOverrides>;
      return {
        allowedKeys: Array.isArray(parsed.allowedKeys)
          ? parsed.allowedKeys.filter((x): x is string => typeof x === 'string')
          : [],
        blockedKeys: Array.isArray(parsed.blockedKeys)
          ? parsed.blockedKeys.filter((x): x is string => typeof x === 'string')
          : [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return { allowedKeys: [], blockedKeys: [] };
}

export function saveKidsCategoryOverrides(overrides: KidsCategoryOverrides): void {
  try {
    window.localStorage.setItem(KIDS_CATEGORY_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {
    // ignore
  }
}

export function loadKidsBackdropId(): KidsBackdropId {
  try {
    const raw = window.localStorage.getItem(KIDS_BG_STORAGE_KEY);
    if (raw === 'sky' || raw === 'forest' || raw === 'space' || raw === 'ocean') {
      return raw;
    }
  } catch {
    // ignore storage restrictions
  }
  return 'sky';
}

export function saveKidsBackdropId(id: KidsBackdropId): void {
  try {
    window.localStorage.setItem(KIDS_BG_STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

export function loadKidsFilterLevel(): KidsFilterLevel {
  try {
    const raw = window.localStorage.getItem(KIDS_FILTER_LEVEL_KEY);
    if (raw === 'rigoroso' || raw === 'moderado' || raw === 'leve') {
      return raw;
    }
    const cookieMatch = document.cookie.match(/(?:^|;\s*)vistuno_kids_level=([^;]+)/);
    if (cookieMatch) {
      const v = decodeURIComponent(cookieMatch[1]);
      if (v === 'rigoroso' || v === 'moderado' || v === 'leve') return v;
    }
  } catch {
    // ignore
  }
  return 'moderado';
}

export function saveKidsFilterLevel(level: KidsFilterLevel): void {
  try {
    window.localStorage.setItem(KIDS_FILTER_LEVEL_KEY, level);
    document.cookie = `vistuno_kids_level=${encodeURIComponent(level)}; max-age=31536000; path=/; SameSite=Lax`;
  } catch {
    // ignore
  }
}

export const KIDS_FILTER_LEVEL_META: Record<
  KidsFilterLevel,
  {
    label: string;
    shortLabel: string;
    ageHint: string;
    summary: string;
    badgeColor: string;
  }
> = {
  rigoroso: {
    label: 'Rigoroso',
    shortLabel: 'Rigoroso',
    ageHint: '0 a 6 anos',
    summary:
      'Máxima trava: exibe somente pastas 100% infantis e desenhos bíblicos seguros. Menos títulos, porém rigor extremo.',
    badgeColor: '#36E5A7',
  },
  moderado: {
    label: 'Moderado',
    shortLabel: 'Moderado',
    ageHint: '7 a 10 anos • Recomendado',
    summary:
      'Equilíbrio ideal: libera infantis, bíblicos, animações e filmes de família (Pixar, Disney, DreamWorks), barrando terror, violência e +14/+18.',
    badgeColor: '#56C2FF',
  },
  leve: {
    label: 'Amplo Seguro',
    shortLabel: 'Amplo',
    ageHint: 'Família Livre',
    summary:
      'Mais opções de catálogo: soma aventuras, fantasias e comédias leves para a família, mantendo bloqueio ativo contra adulto, terror, crime e animes pesados.',
    badgeColor: '#FFD966',
  },
};
