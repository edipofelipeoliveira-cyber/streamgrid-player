/**
 * VISTUNO Module Feature Flags
 *
 * Disabled modules (`kids`, `multiview`) remain 100% preserved in the repository
 * (`KidsView.tsx`, `MultiviewScreen.tsx`, `kidsThemeAssets.ts`, `kidsFilter.ts`, etc.),
 * but are detached from active imports and UI entry points so they add zero bundle weight
 * or runtime memory overhead.
 */
export const FEATURE_FLAGS = {
  kids: false,
  multiview: false,
} as const;
