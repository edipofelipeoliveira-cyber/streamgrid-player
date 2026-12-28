import type { CustomThemePalette, SkeletonThemeId } from '../types/media';

export const PRESET_PALETTES: Record<SkeletonThemeId, CustomThemePalette> = {
  vistuno: {
    bgCanvas: '#080D16',
    bgSurface: '#101827',
    bgElevated: '#172235',
    accentPrimary: '#25DCC3',
    accentSecondary: '#477CF5',
    accentLive: '#E5484D',
    textPrimary: '#F4F7FB',
    textSecondary: '#8996A8',
  },
  oled: {
    bgCanvas: '#000000',
    bgSurface: '#0B0F17',
    bgElevated: '#151C2A',
    accentPrimary: '#25DCC3',
    accentSecondary: '#477CF5',
    accentLive: '#E5484D',
    textPrimary: '#F8FAFC',
    textSecondary: '#8B96A8',
  },
  cerberus: {
    bgCanvas: '#070B14',
    bgSurface: '#0E1526',
    bgElevated: '#162038',
    accentPrimary: '#477CF5',
    accentSecondary: '#25DCC3',
    accentLive: '#E5484D',
    textPrimary: '#F4F7FB',
    textSecondary: '#8996A8',
  },
  crimson: {
    bgCanvas: '#0C0709',
    bgSurface: '#150D11',
    bgElevated: '#22151B',
    accentPrimary: '#E5484D',
    accentSecondary: '#F59E0B',
    accentLive: '#FB7185',
    textPrimary: '#F4F7FB',
    textSecondary: '#A19198',
  },
  catppuccin: {
    bgCanvas: '#11111B',
    bgSurface: '#181825',
    bgElevated: '#232336',
    accentPrimary: '#89B4FA',
    accentSecondary: '#CBA6F7',
    accentLive: '#F38BA8',
    textPrimary: '#CDD6F4',
    textSecondary: '#9399B2',
  },
  dracula: {
    bgCanvas: '#0E0F17',
    bgSurface: '#171824',
    bgElevated: '#232538',
    accentPrimary: '#BD93F9',
    accentSecondary: '#FF79C6',
    accentLive: '#FF5555',
    textPrimary: '#F8F8F2',
    textSecondary: '#9599B3',
  },
  wintry: {
    bgCanvas: '#060B13',
    bgSurface: '#0C1626',
    bgElevated: '#142239',
    accentPrimary: '#38BDF8',
    accentSecondary: '#818CF8',
    accentLive: '#F43F5E',
    textPrimary: '#F4F7FB',
    textSecondary: '#8996A8',
  },
  pine: {
    bgCanvas: '#060E0C',
    bgSurface: '#0C1A16',
    bgElevated: '#142822',
    accentPrimary: '#10B981',
    accentSecondary: '#14B8A6',
    accentLive: '#EF4444',
    textPrimary: '#F2FBF8',
    textSecondary: '#8AA19B',
  },
  mona: {
    bgCanvas: '#0D0B08',
    bgSurface: '#17130E',
    bgElevated: '#241D15',
    accentPrimary: '#F59E0B',
    accentSecondary: '#FB7185',
    accentLive: '#EF4444',
    textPrimary: '#FAF5EE',
    textSecondary: '#A39686',
  },
};

export function normalizeHex(raw: string, fallback: string): string {
  const clean = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): [number, number, number] {
  const safe = normalizeHex(hex, '#080D16');
  const num = parseInt(safe.slice(1), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function hexToRgbTriplet(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  return `${r} ${g} ${b}`;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Automatically chooses dark or white foreground text for buttons using WCAG luminance
 * so any custom accent color the user picks remains crisp and legible.
 */
export function getContrastForeground(bgHex: string): string {
  return relativeLuminance(bgHex) > 0.34 ? '#080D16' : '#FFFFFF';
}

export function resolveActivePalette(
  themeId: SkeletonThemeId,
  customOverrides?: Partial<CustomThemePalette> | null
): CustomThemePalette {
  const base = PRESET_PALETTES[themeId] || PRESET_PALETTES.vistuno;
  if (!customOverrides) return { ...base };
  return {
    bgCanvas: normalizeHex(customOverrides.bgCanvas || base.bgCanvas, base.bgCanvas),
    bgSurface: normalizeHex(customOverrides.bgSurface || base.bgSurface, base.bgSurface),
    bgElevated: normalizeHex(customOverrides.bgElevated || base.bgElevated, base.bgElevated),
    accentPrimary: normalizeHex(customOverrides.accentPrimary || base.accentPrimary, base.accentPrimary),
    accentSecondary: normalizeHex(customOverrides.accentSecondary || base.accentSecondary, base.accentSecondary),
    accentLive: normalizeHex(customOverrides.accentLive || base.accentLive, base.accentLive),
    textPrimary: normalizeHex(customOverrides.textPrimary || base.textPrimary, base.textPrimary),
    textSecondary: normalizeHex(customOverrides.textSecondary || base.textSecondary, base.textSecondary),
  };
}

export function hasCustomPaletteOverrides(
  themeId: SkeletonThemeId,
  customOverrides?: Partial<CustomThemePalette> | null
): boolean {
  if (!customOverrides) return false;
  const base = PRESET_PALETTES[themeId] || PRESET_PALETTES.vistuno;
  const resolved = resolveActivePalette(themeId, customOverrides);
  return (Object.keys(base) as (keyof CustomThemePalette)[]).some(
    (k) => resolved[k].toUpperCase() !== base[k].toUpperCase()
  );
}

/**
 * Applies the active theme preset + any custom user colors directly to document root CSS variables
 * so 100% of surfaces, cards, hero gradients, buttons, focus rings, and mobile chrome update live.
 */
export function applyThemeToDocument(
  themeId: SkeletonThemeId,
  customOverrides?: Partial<CustomThemePalette> | null
): CustomThemePalette {
  const palette = resolveActivePalette(themeId, customOverrides);
  const root = document.documentElement;
  const isLight = relativeLuminance(palette.bgCanvas) > 0.45;
  const accentFg = getContrastForeground(palette.accentPrimary);
  const accentRgb = hexToRgbTriplet(palette.accentPrimary);
  const canvasRgb = hexToRgbTriplet(palette.bgCanvas);
  const surfaceRgb = hexToRgbTriplet(palette.bgSurface);
  const elevatedRgb = hexToRgbTriplet(palette.bgElevated);
  const liveRgb = hexToRgbTriplet(palette.accentLive);

  root.setAttribute('data-theme', themeId);
  root.setAttribute('data-light-canvas', isLight ? 'true' : 'false');

  const vars: Record<string, string> = {
    '--bg-canvas': palette.bgCanvas,
    '--bg-canvas-rgb': canvasRgb,
    '--bg-surface': palette.bgSurface,
    '--bg-surface-rgb': surfaceRgb,
    '--bg-elevated': palette.bgElevated,
    '--bg-elevated-rgb': elevatedRgb,
    '--accent-primary': palette.accentPrimary,
    '--accent-primary-rgb': accentRgb,
    '--accent-contrast': accentFg,
    '--accent-secondary': palette.accentSecondary,
    '--accent-live': palette.accentLive,
    '--accent-live-rgb': liveRgb,
    '--text-primary': palette.textPrimary,
    '--text-secondary': palette.textSecondary,
    '--border-subtle': isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(244, 247, 251, 0.10)',
    '--focus-ring': `2px solid ${palette.accentPrimary}`,

    // Legacy / utility aliases
    '--sg-bg': palette.bgCanvas,
    '--sg-panel': palette.bgSurface,
    '--sg-surface': palette.bgElevated,
    '--sg-surface-glass': `rgb(${surfaceRgb} / 0.96)`,
    '--sg-bar': palette.bgSurface,
    '--sg-border': isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(244, 247, 251, 0.10)',
    '--sg-accent': palette.accentPrimary,
    '--sg-accent-soft': `rgb(${accentRgb} / 0.16)`,
    '--sg-accent-text': palette.accentPrimary,
    '--sg-accent-contrast': accentFg,
    '--sg-nav-blue': palette.accentSecondary,
  };

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }

  // Keep mobile browser status bar harmonized with user's chosen surface color
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', palette.bgSurface);
  }

  return palette;
}
