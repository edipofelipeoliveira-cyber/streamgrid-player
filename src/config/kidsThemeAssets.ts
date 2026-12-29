/**
 * VISTUNO KIDS — Custom Illustrated Theme Assets Registry
 *
 * All paths resolve against Vite's BASE_URL (`public/kids/...`).
 * Every slot degrades gracefully (zero broken icons) until the user drops
 * their generated Nano Banana PNGs into `public/kids/`.
 */

export type KidsBackdropId = 'sky' | 'forest' | 'space' | 'ocean';

export interface KidsBackdropPreset {
  id: KidsBackdropId;
  label: string;
  imagePath: string;
  /** Rich dark-friendly storybook fallback gradient shown underneath or before PNG exists */
  fallbackGradient: string;
  accentHex: string;
  glowHex: string;
}

export const KIDS_BACKDROPS: KidsBackdropPreset[] = [
  {
    id: 'sky',
    label: 'Reino nas Nuvens',
    imagePath: 'kids/bg-sky-kingdom.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 90% 60% at 80% 10%, rgba(56, 189, 248, 0.22) 0%, transparent 62%), radial-gradient(ellipse 70% 55% at 12% 85%, rgba(168, 85, 247, 0.20) 0%, transparent 60%), linear-gradient(180deg, #0f1a46 0%, #11183c 55%, #0c122e 100%)',
    accentHex: '#38BDF8',
    glowHex: 'rgba(56, 189, 248, 0.28)',
  },
  {
    id: 'forest',
    label: 'Floresta Encantada',
    imagePath: 'kids/bg-magic-forest.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 85% 58% at 78% 12%, rgba(37, 220, 195, 0.22) 0%, transparent 62%), radial-gradient(ellipse 68% 52% at 15% 88%, rgba(250, 204, 21, 0.14) 0%, transparent 58%), linear-gradient(180deg, #0c2238 0%, #0e1a36 56%, #0a1228 100%)',
    accentHex: '#25DCC3',
    glowHex: 'rgba(37, 220, 195, 0.28)',
  },
  {
    id: 'space',
    label: 'Galáxia dos Sonhos',
    imagePath: 'kids/bg-starry-galaxy.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 88% 60% at 76% 12%, rgba(192, 132, 252, 0.24) 0%, transparent 60%), radial-gradient(ellipse 66% 52% at 18% 85%, rgba(244, 114, 182, 0.16) 0%, transparent 58%), linear-gradient(180deg, #161447 0%, #12153a 55%, #0b0e28 100%)',
    accentHex: '#C084FC',
    glowHex: 'rgba(192, 132, 252, 0.28)',
  },
  {
    id: 'ocean',
    label: 'Reino do Mar',
    imagePath: 'kids/bg-coral-ocean.jpg',
    fallbackGradient:
      'radial-gradient(ellipse 85% 58% at 80% 10%, rgba(45, 212, 191, 0.24) 0%, transparent 62%), radial-gradient(ellipse 68% 52% at 14% 85%, rgba(96, 165, 250, 0.20) 0%, transparent 60%), linear-gradient(180deg, #0a2542 0%, #0d1d3e 56%, #09132b 100%)',
    accentHex: '#2DD4BF',
    glowHex: 'rgba(45, 212, 191, 0.28)',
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
  return `${cleanBase}/${cleanPath}?v=2`;
}

const KIDS_BG_STORAGE_KEY = 'vistuno_kids_backdrop_v1';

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
