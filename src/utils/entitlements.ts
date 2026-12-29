import type { AccountTier } from '../services/vistunoAccount';

export interface VistunoEntitlements {
  tier: AccountTier;
  maxPlaylists: number;
  maxProfiles: number;
  canMultiview: boolean;
  kidsAccess: 'locked' | 'basic' | 'full';
  themeAccess: 'default_only' | 'presets_3' | 'all';
  canCustomRemote: boolean;
}

/**
 * Google Play & Apple compliant non-blocking access matrix (zero billing in v1.0):
 * - guest: 1 playlist, 1 profile, full Cinema Player & Live EPG, no Multi-View, Kids locked, default theme
 * - trial (5 days with free account): ALL features unlocked
 * - limited (post-5d free account): 1 playlist, 1 profile, full Cinema Player & Live EPG, Kids basic (1 world), 3 themes
 * - active: ALL features unlocked (up to 5 profiles)
 */
export function resolveEntitlements(tier: AccountTier): VistunoEntitlements {
  switch (tier) {
    case 'active':
      return {
        tier,
        maxPlaylists: 99,
        maxProfiles: 5,
        canMultiview: true,
        kidsAccess: 'full',
        themeAccess: 'all',
        canCustomRemote: true,
      };
    case 'trial':
      return {
        tier,
        maxPlaylists: 99,
        maxProfiles: 3,
        canMultiview: true,
        kidsAccess: 'full',
        themeAccess: 'all',
        canCustomRemote: true,
      };
    case 'limited':
      return {
        tier,
        maxPlaylists: 1,
        maxProfiles: 1,
        canMultiview: false,
        kidsAccess: 'basic',
        themeAccess: 'presets_3',
        canCustomRemote: false,
      };
    case 'suspended':
    case 'guest':
    default:
      return {
        tier,
        maxPlaylists: 1,
        maxProfiles: 1,
        canMultiview: false,
        kidsAccess: 'locked',
        themeAccess: 'default_only',
        canCustomRemote: false,
      };
  }
}
