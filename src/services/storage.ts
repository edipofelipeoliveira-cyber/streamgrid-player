import {
  DEFAULT_HOME_SECTION_ORDER,
  DEFAULT_METADATA_SETTINGS,
  DEFAULT_PARENTAL_CONFIG,
  DEFAULT_USER_PREFERENCES,
  MAX_PROFILES,
  SKELETON_THEMES,
  type AccentId,
  type CustomThemePalette,
  type HomeSectionId,
  type MetadataSettings,
  type ParentalConfig,
  type PlaylistCatalog,
  type PlaylistSource,
  type UserPreferences,
  type UserProfile,
  type WatchHistoryEntry,
} from '../types/media';

export const DEFAULT_PROFILE_ID = 'profile_main';

const KEYS = {
  // Household / device-wide shared keys (playlists & catalog shared by all profiles)
  playlists: 'streamgrid_playlists_v1',
  activePlaylistId: 'streamgrid_active_playlist_v1',
  groupDuplicates: 'streamgrid_group_duplicates_v1',
  parentalPin: 'vistuno_parental_pin_v1',
  metadataSettings: 'vistuno_metadata_settings_v1',
  profiles: 'vistuno_profiles_v1',
  activeProfileId: 'vistuno_active_profile_id_v1',

  // Legacy global keys (read once as fallback for DEFAULT_PROFILE_ID migration)
  legacyAccent: 'streamgrid_accent_v1',
  legacyFavorites: 'streamgrid_favorites_v1',
  legacyHistory: 'streamgrid_history_v1',
  legacyHiddenCategories: 'streamgrid_hidden_categories_v1',
  legacyKidsLocked: 'vistuno_kids_locked_v1',
  legacyProfileName: 'vistuno_profile_name_v1',
  legacyUserPreferences: 'vistuno_user_prefs_v1',
  legacyParentalConfig: 'vistuno_parental_config_v1',
  legacyCustomPalette: 'vistuno_custom_palette_v1',
  legacySearchHistory: 'vistuno_search_history_v1',
};

const PROFILE_SCOPED_SUFFIXES = [
  'accent',
  'custom_palette',
  'favorites',
  'history',
  'hidden_categories',
  'kids_locked',
  'user_prefs',
  'parental_config',
  'search_history',
] as const;

type ProfileScopedSuffix = (typeof PROFILE_SCOPED_SUFFIXES)[number];

function profileKey(profileId: string, suffix: ProfileScopedSuffix): string {
  return `vistuno_p_${profileId || DEFAULT_PROFILE_ID}_${suffix}`;
}

function readScopedRaw(profileId: string, suffix: ProfileScopedSuffix, legacyKey?: string): string | null {
  const scoped = localStorage.getItem(profileKey(profileId, suffix));
  if (scoped !== null) return scoped;
  if (profileId === DEFAULT_PROFILE_ID && legacyKey) {
    return localStorage.getItem(legacyKey);
  }
  return null;
}

const DB_NAME = 'streamgrid_idb_v1';
const STORE_CATALOGS = 'catalogs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CATALOGS)) {
        db.createObjectStore(STORE_CATALOGS, { keyPath: 'playlistId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCatalogCache(catalog: PlaylistCatalog): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CATALOGS, 'readwrite');
      tx.objectStore(STORE_CATALOGS).put(catalog);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB unavailable in some restricted private modes; continue gracefully
  }
}

export async function loadCatalogCache(playlistId: string): Promise<PlaylistCatalog | null> {
  try {
    const db = await openDb();
    return await new Promise<PlaylistCatalog | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CATALOGS, 'readonly');
      const req = tx.objectStore(STORE_CATALOGS).get(playlistId);
      req.onsuccess = () => resolve((req.result as PlaylistCatalog) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteCatalogCache(playlistId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CATALOGS, 'readwrite');
      tx.objectStore(STORE_CATALOGS).delete(playlistId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

// ============================================================================
// NETFLIX-STYLE PROFILES (Max 3, each with 100% isolated personal cache)
// ============================================================================

export function loadProfiles(): UserProfile[] {
  try {
    const raw = localStorage.getItem(KEYS.profiles);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.slice(0, MAX_PROFILES);
      }
    }
  } catch {
    // fall through to default
  }

  const legacyName = localStorage.getItem(KEYS.legacyProfileName) || 'Perfil Principal';
  const initial: UserProfile[] = [
    {
      id: DEFAULT_PROFILE_ID,
      name: legacyName,
      avatarId: 'avatar-01',
      isKids: false,
      createdAt: Date.now(),
    },
  ];
  saveProfiles(initial);
  return initial;
}

export function saveProfiles(profiles: UserProfile[]): void {
  localStorage.setItem(KEYS.profiles, JSON.stringify(profiles.slice(0, MAX_PROFILES)));
}

export function loadActiveProfileId(profiles?: UserProfile[]): string {
  const list = profiles || loadProfiles();
  const saved = localStorage.getItem(KEYS.activeProfileId);
  if (saved && list.some((p) => p.id === saved)) {
    return saved;
  }
  return list[0]?.id || DEFAULT_PROFILE_ID;
}

export function saveActiveProfileId(profileId: string): void {
  localStorage.setItem(KEYS.activeProfileId, profileId);
}

/**
 * Completely clears every isolated cache/storage key belonging to a removed profile.
 */
export function deleteProfileStorage(profileId: string): void {
  for (const suffix of PROFILE_SCOPED_SUFFIXES) {
    localStorage.removeItem(profileKey(profileId, suffix));
  }
}

// ============================================================================
// SHARED HOUSEHOLD STORAGE (Playlists & Global Master PIN)
// ============================================================================

export function loadPlaylists(): PlaylistSource[] {
  try {
    const raw = localStorage.getItem(KEYS.playlists);
    return raw ? (JSON.parse(raw) as PlaylistSource[]) : [];
  } catch {
    return [];
  }
}

export function savePlaylists(playlists: PlaylistSource[]): void {
  localStorage.setItem(KEYS.playlists, JSON.stringify(playlists));
}

export function loadActivePlaylistId(): string | null {
  return localStorage.getItem(KEYS.activePlaylistId);
}

export function saveActivePlaylistId(id: string | null): void {
  if (id) localStorage.setItem(KEYS.activePlaylistId, id);
  else localStorage.removeItem(KEYS.activePlaylistId);
}

export function loadGroupDuplicates(): boolean {
  const raw = localStorage.getItem(KEYS.groupDuplicates);
  return raw === null ? true : raw === 'true';
}

export function saveGroupDuplicates(enabled: boolean): void {
  localStorage.setItem(KEYS.groupDuplicates, String(enabled));
}

export function loadParentalPin(): string {
  return localStorage.getItem(KEYS.parentalPin) || '';
}

export function saveParentalPin(pin: string): void {
  if (pin) localStorage.setItem(KEYS.parentalPin, pin);
  else localStorage.removeItem(KEYS.parentalPin);
}

export function loadMetadataSettings(): MetadataSettings {
  try {
    const raw = localStorage.getItem(KEYS.metadataSettings);
    if (!raw) return DEFAULT_METADATA_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<MetadataSettings>;
    return { ...DEFAULT_METADATA_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_METADATA_SETTINGS;
  }
}

export function saveMetadataSettings(settings: MetadataSettings): void {
  localStorage.setItem(KEYS.metadataSettings, JSON.stringify(settings));
}

// ============================================================================
// ISOLATED PER-PROFILE STORAGE (Unique Cache per Profile)
// ============================================================================

export function loadAccent(profileId: string = DEFAULT_PROFILE_ID): AccentId {
  const saved = readScopedRaw(profileId, 'accent', KEYS.legacyAccent) as AccentId | null;
  if (saved === 'custom' || (saved && SKELETON_THEMES.some((t) => t.id === saved))) {
    return saved;
  }
  return 'vistuno';
}

export function saveAccent(accent: AccentId, profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'accent'), accent);
}

export function loadCustomPalette(profileId: string = DEFAULT_PROFILE_ID): Partial<CustomThemePalette> | null {
  try {
    const raw = readScopedRaw(profileId, 'custom_palette', KEYS.legacyCustomPalette);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomThemePalette>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCustomPalette(
  palette: Partial<CustomThemePalette> | null,
  profileId: string = DEFAULT_PROFILE_ID
): void {
  const k = profileKey(profileId, 'custom_palette');
  if (!palette || Object.keys(palette).length === 0) {
    localStorage.removeItem(k);
    return;
  }
  localStorage.setItem(k, JSON.stringify(palette));
}

export function loadFavorites(profileId: string = DEFAULT_PROFILE_ID): string[] {
  try {
    const raw = readScopedRaw(profileId, 'favorites', KEYS.legacyFavorites);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[], profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'favorites'), JSON.stringify(ids));
}

export function loadHistory(profileId: string = DEFAULT_PROFILE_ID): WatchHistoryEntry[] {
  try {
    const raw = readScopedRaw(profileId, 'history', KEYS.legacyHistory);
    return raw ? (JSON.parse(raw) as WatchHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: WatchHistoryEntry[], profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'history'), JSON.stringify(entries.slice(0, 60)));
}

export function loadHiddenCategories(profileId: string = DEFAULT_PROFILE_ID): string[] {
  try {
    const raw = readScopedRaw(profileId, 'hidden_categories', KEYS.legacyHiddenCategories);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveHiddenCategories(ids: string[], profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'hidden_categories'), JSON.stringify(ids));
}

export function loadKidsLocked(profileId: string = DEFAULT_PROFILE_ID): boolean {
  return readScopedRaw(profileId, 'kids_locked', KEYS.legacyKidsLocked) === 'true';
}

export function saveKidsLocked(locked: boolean, profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'kids_locked'), String(locked));
}

export function loadSearchHistory(profileId: string = DEFAULT_PROFILE_ID): string[] {
  try {
    const raw = readScopedRaw(profileId, 'search_history', KEYS.legacySearchHistory);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveSearchHistory(queries: string[], profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'search_history'), JSON.stringify(queries.slice(0, 10)));
}

export function loadUserPreferences(profileId: string = DEFAULT_PROFILE_ID): UserPreferences {
  try {
    const raw = readScopedRaw(profileId, 'user_prefs', KEYS.legacyUserPreferences);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const savedOrder = Array.isArray(parsed.home?.sectionOrder) ? parsed.home.sectionOrder : [];
    const isLegacyOrder =
      savedOrder.includes('featuredRow') || savedOrder.includes('quickSpaces');
    const cleanedOrder: HomeSectionId[] = isLegacyOrder
      ? [...DEFAULT_HOME_SECTION_ORDER]
      : [
          ...savedOrder.filter(
            (id): id is HomeSectionId =>
              id !== 'featuredRow' &&
              id !== 'quickSpaces' &&
              DEFAULT_HOME_SECTION_ORDER.includes(id as HomeSectionId)
          ),
          ...DEFAULT_HOME_SECTION_ORDER.filter((id) => !savedOrder.includes(id)),
        ];
    // Guarantee "Continuar assistindo" always sits right after "Top 10"
    const mergedOrder: HomeSectionId[] = cleanedOrder.filter((id) => id !== 'continueWatching');
    const top10Idx = mergedOrder.indexOf('top10');
    mergedOrder.splice(top10Idx >= 0 ? top10Idx + 1 : 0, 0, 'continueWatching');

    const resolvedCarouselInterval =
      isLegacyOrder && parsed.home?.carouselIntervalSec === 12
        ? 15
        : parsed.home?.carouselIntervalSec ?? DEFAULT_USER_PREFERENCES.home.carouselIntervalSec;
    const pageTransition =
      parsed.pageTransition === 'zoom' || parsed.pageTransition === 'fade' ? parsed.pageTransition : 'slide';
    const pageTransitionDurationMs =
      parsed.pageTransitionDurationMs === 750 || parsed.pageTransitionDurationMs === 1000
        ? parsed.pageTransitionDurationMs
        : 550;
    const sfxEnabled = typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true;
    const sfxVolume =
      parsed.sfxVolume === 'soft' || parsed.sfxVolume === 'crisp' ? parsed.sfxVolume : 'medium';
    const sfxProfile =
      parsed.sfxProfile === 'cinema' ||
      parsed.sfxProfile === 'crystal' ||
      parsed.sfxProfile === 'retro'
        ? parsed.sfxProfile
        : 'vistuno';
    const playerEngine =
      parsed.playerEngine === 'native_exoplayer' ||
      parsed.playerEngine === 'hls_mpegts' ||
      parsed.playerEngine === 'shaka' ||
      parsed.playerEngine === 'external'
        ? parsed.playerEngine
        : 'native_exoplayer';
    const tvScale =
      parsed.tvScale === 'compact' || parsed.tvScale === 'comfortable'
        ? parsed.tvScale
        : 'standard';
    const playerBufferMode =
      parsed.playerBufferMode === 'minimal' ||
      parsed.playerBufferMode === 'small' ||
      parsed.playerBufferMode === 'large' ||
      parsed.playerBufferMode === 'xlarge'
        ? parsed.playerBufferMode
        : 'normal';
    const showClock = typeof parsed.showClock === 'boolean' ? parsed.showClock : true;
    const showClockDate = typeof parsed.showClockDate === 'boolean' ? parsed.showClockDate : false;
    return {
      navLayout: parsed.navLayout === 'top' ? 'top' : 'side',
      tvScale,
      pageTransition,
      pageTransitionDurationMs,
      sfxEnabled,
      sfxVolume,
      sfxProfile,
      playerEngine,
      playerBufferMode,
      showClock,
      showClockDate,
      home: {
        ...DEFAULT_USER_PREFERENCES.home,
        ...(parsed.home || {}),
        carouselIntervalSec: resolvedCarouselInterval,
        sectionOrder: mergedOrder,
      },
      movies: { ...DEFAULT_USER_PREFERENCES.movies, ...(parsed.movies || {}) },
      series: { ...DEFAULT_USER_PREFERENCES.series, ...(parsed.series || {}) },
      live: { ...DEFAULT_USER_PREFERENCES.live, ...(parsed.live || {}) },
    };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function saveUserPreferences(prefs: UserPreferences, profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'user_prefs'), JSON.stringify(prefs));
}

export function loadParentalConfig(profileId: string = DEFAULT_PROFILE_ID): ParentalConfig {
  try {
    const raw = readScopedRaw(profileId, 'parental_config', KEYS.legacyParentalConfig);
    if (!raw) return DEFAULT_PARENTAL_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ParentalConfig>;
    return {
      ...DEFAULT_PARENTAL_CONFIG,
      ...parsed,
      blockedCategoryIds: Array.isArray(parsed.blockedCategoryIds) ? parsed.blockedCategoryIds : [],
      blockedKeywords: Array.isArray(parsed.blockedKeywords) ? parsed.blockedKeywords : [],
    };
  } catch {
    return DEFAULT_PARENTAL_CONFIG;
  }
}

export function saveParentalConfig(config: ParentalConfig, profileId: string = DEFAULT_PROFILE_ID): void {
  localStorage.setItem(profileKey(profileId, 'parental_config'), JSON.stringify(config));
}

// ============================================================================
// KIDS SAFETY NOTICE ACKNOWLEDGEMENT (Persisted in Browser Cookie + localStorage)
// ============================================================================

const KIDS_NOTICE_COOKIE_NAME = 'vistuno_kids_notice_ack';

export function hasAcceptedKidsNotice(): boolean {
  try {
    if (typeof document !== 'undefined' && document.cookie) {
      const cookies = document.cookie.split(';');
      for (const part of cookies) {
        const [k, v] = part.trim().split('=');
        if (k === KIDS_NOTICE_COOKIE_NAME && v === '1') {
          return true;
        }
      }
    }
    return localStorage.getItem(KIDS_NOTICE_COOKIE_NAME) === '1';
  } catch {
    return false;
  }
}

export function setAcceptedKidsNotice(remember: boolean): void {
  if (!remember) return;
  try {
    if (typeof document !== 'undefined') {
      // Persist for 1 year in standard cookie
      document.cookie = `${KIDS_NOTICE_COOKIE_NAME}=1; max-age=31536000; path=/; SameSite=Lax`;
    }
    localStorage.setItem(KIDS_NOTICE_COOKIE_NAME, '1');
  } catch {
    // ignore restricted cookie contexts
  }
}
