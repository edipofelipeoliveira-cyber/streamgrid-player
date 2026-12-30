import type { NavSection } from '../types/media';

export interface HeroPromoSlide {
  id: string;
  enabled: boolean;
  /** Position in the 12-slide Hero carousel (0-based, e.g., 2 = 3rd slide) */
  positionIndex: number;
  badge: string;
  title: string;
  subtitle: string;
  /** Relative filename inside `public/promos/` (e.g. 'vistuno-kids-hero.png'). Falls back to built-in art if file is not added yet. */
  imageFile: string;
  primaryCtaLabel: string;
  primaryAction: NavSection | { externalUrl: string };
  secondaryCtaLabel?: string;
  secondaryAction?: NavSection;
  /** Optional kids emblem overlay */
  isKidsPromo?: boolean;
  /** Fallback gradient when image file has not been generated/placed yet */
  fallbackGradient: string;
}

/**
 * Pre-configured Hero Promo & Announcement Slots for VISTUNO.
 * To add a new promo banner later:
 * 1. Drop a 16:9 image (1920x1080) into `public/promos/<filename>.png`
 * 2. Add an entry below with `enabled: true` and desired `positionIndex`.
 */
export const HERO_PROMO_SLIDES: HeroPromoSlide[] = [
  {
    id: 'promo-vistuno-kids',
    enabled: false,
    positionIndex: 2,
    badge: 'VISTUNO KIDS',
    title: 'Diversão segura feita sob medida para as crianças',
    subtitle:
      'Ambiente infantil separado com filtro rígido, memória isolada do seu perfil e proteção global por PIN parental.',
    imageFile: 'vistuno-kids-hero.jpg',
    primaryCtaLabel: 'Entrar no Kids',
    primaryAction: 'kids',
    secondaryCtaLabel: 'Controle Parental',
    secondaryAction: 'settings',
    isKidsPromo: true,
    fallbackGradient:
      'radial-gradient(circle at 75% 38%, rgba(37,220,195,0.38) 0%, rgba(71,124,245,0.28) 38%, rgba(255,95,162,0.18) 65%, #0B1126 100%)',
  },
];

export function resolvePromoImageUrl(fileName: string): string {
  const envBase = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  return `${envBase.replace(/\/+$/, '')}/promos/${fileName}?v=2`;
}
