import {
  DEFAULT_HOME_SECTION_ORDER,
  DEFAULT_METADATA_SETTINGS,
  DEFAULT_PARENTAL_CONFIG,
  DEFAULT_USER_PREFERENCES,
  SKELETON_THEMES,
  type AccentId,
  type CustomThemePalette,
  type HomeSectionId,
  type MetadataSettings,
  type ParentalConfig,
  type PlaylistCatalog,
  type PlaylistSource,
  type UserPreferences,
  type WatchHistoryEntry,
} from '../types/media';

const KEYS = {
  playlists: 'streamgrid_playlists_v1',
  activePlaylistId: 'streamgrid_active_playlist_v1',
  accent: 'streamgrid_accent_v1',
  favorites: 'streamgrid_favorites_v1',
  history: 'streamgrid_history_v1',
  groupDuplicates: 'streamgrid_group_duplicates_v1',
  hiddenCategories: 'streamgrid_hidden_categories_v1',
  parentalPin: 'vistuno_parental_pin_v1',
  kidsLocked: 'vistuno_kids_locked_v1',
  profileName: 'vistuno_profile_name_v1',
  userPreferences: 'vistuno_user_prefs_v1',
  parentalConfig: 'vistuno_parental_config_v1',
  metadataSettings: 'vistuno_metadata_settings_v1',
  customPalette: 'vistuno_custom_palette_v1',
};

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

export function loadAccent(): AccentId {
  const saved = localStorage.getItem(KEYS.accent) as AccentId | null;
  if (saved && SKELETON_THEMES.some((t) => t.id === saved)) {
    return saved;
  }
  return 'vistuno';
}

export function saveAccent(accent: AccentId): void {
  localStorage.setItem(KEYS.accent, accent);
}

export function loadCustomPalette(): Partial<CustomThemePalette> | null {
  try {
    const raw = localStorage.getItem(KEYS.customPalette);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomThemePalette>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCustomPalette(palette: Partial<CustomThemePalette> | null): void {
  if (!palette || Object.keys(palette).length === 0) {
    localStorage.removeItem(KEYS.customPalette);
    return;
  }
  localStorage.setItem(KEYS.customPalette, JSON.stringify(palette));
}

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.favorites);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[]): void {
  localStorage.setItem(KEYS.favorites, JSON.stringify(ids));
}

export function loadHistory(): WatchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.history);
    return raw ? (JSON.parse(raw) as WatchHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: WatchHistoryEntry[]): void {
  localStorage.setItem(KEYS.history, JSON.stringify(entries.slice(0, 60)));
}

export function loadGroupDuplicates(): boolean {
  const raw = localStorage.getItem(KEYS.groupDuplicates);
  return raw === null ? true : raw === 'true';
}

export function saveGroupDuplicates(enabled: boolean): void {
  localStorage.setItem(KEYS.groupDuplicates, String(enabled));
}

export function loadHiddenCategories(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.hiddenCategories);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveHiddenCategories(ids: string[]): void {
  localStorage.setItem(KEYS.hiddenCategories, JSON.stringify(ids));
}

export function loadParentalPin(): string {
  return localStorage.getItem(KEYS.parentalPin) || '';
}

export function saveParentalPin(pin: string): void {
  if (pin) localStorage.setItem(KEYS.parentalPin, pin);
  else localStorage.removeItem(KEYS.parentalPin);
}

export function loadKidsLocked(): boolean {
  return localStorage.getItem(KEYS.kidsLocked) === 'true';
}

export function saveKidsLocked(locked: boolean): void {
  localStorage.setItem(KEYS.kidsLocked, String(locked));
}

export function loadProfileName(): string {
  return localStorage.getItem(KEYS.profileName) || 'Perfil Principal';
}

export function saveProfileName(name: string): void {
  localStorage.setItem(KEYS.profileName, name.trim() || 'Perfil Principal');
}

export function loadUserPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(KEYS.userPreferences);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const savedOrder = Array.isArray(parsed.home?.sectionOrder) ? parsed.home.sectionOrder : [];
    const mergedOrder: HomeSectionId[] = [
      ...savedOrder.filter((id): id is HomeSectionId => DEFAULT_HOME_SECTION_ORDER.includes(id as HomeSectionId)),
      ...DEFAULT_HOME_SECTION_ORDER.filter((id) => !savedOrder.includes(id)),
    ];
    return {
      home: {
        ...DEFAULT_USER_PREFERENCES.home,
        ...(parsed.home || {}),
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

export function saveUserPreferences(prefs: UserPreferences): void {
  localStorage.setItem(KEYS.userPreferences, JSON.stringify(prefs));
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

export function loadParentalConfig(): ParentalConfig {
  try {
    const raw = localStorage.getItem(KEYS.parentalConfig);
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

export function saveParentalConfig(config: ParentalConfig): void {
  localStorage.setItem(KEYS.parentalConfig, JSON.stringify(config));
}
