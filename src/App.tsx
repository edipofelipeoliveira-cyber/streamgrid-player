import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkSimple,
  CircleNotch,
  FilmSlate,
  GameController,
  Gear,
  HardDrives,
  House,
  List,
  LockOpen,
  LockSimple,
  MagnifyingGlass,
  MonitorPlay,
  Palette,
  Plus,
  ShieldCheck,
  Smiley,
  Sparkle,
  SquaresFour,
  Television,
  X,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import {
  MAX_PROFILES,
  SKELETON_THEMES,
  type AccentId,
  type CustomThemePalette,
  type GroupedLiveVariant,
  type GroupedVod,
  type LiveChannel,
  type M3uConfig,
  type MetadataSettings,
  type MultiviewSlot,
  type NavSection,
  type ParentalConfig,
  type PlaybackTarget,
  type PlaylistCatalog,
  type PlaylistSource,
  type SeriesEpisode,
  type SeriesItem,
  type UserPreferences,
  type UserProfile,
  type VodItem,
  type WatchHistoryEntry,
  type XtreamConfig,
} from './types/media';
import {
  DEFAULT_PROFILE_ID,
  deleteCatalogCache,
  deleteProfileStorage,
  loadAccent,
  loadActivePlaylistId,
  loadActiveProfileId,
  loadCatalogCache,
  loadCustomPalette,
  loadFavorites,
  loadGroupDuplicates,
  loadHistory,
  loadKidsLocked,
  loadMetadataSettings,
  loadParentalConfig,
  loadParentalPin,
  loadPlaylists,
  loadProfiles,
  loadUserPreferences,
  saveAccent,
  saveActivePlaylistId,
  saveActiveProfileId,
  saveCatalogCache,
  saveCustomPalette,
  saveFavorites,
  saveGroupDuplicates,
  saveHistory,
  saveKidsLocked,
  saveMetadataSettings,
  saveParentalConfig,
  saveParentalPin,
  savePlaylists,
  saveProfiles,
  saveUserPreferences,
} from './services/storage';
import {
  buildDemoCatalogWithOpenBrazilTv,
  createDemoPlaylistSource,
  DEMO_PLAYLIST_ID,
} from './services/demoCatalog';
import { applyProxy, fetchM3uCatalog, parseXmltvContent } from './services/m3uParser';
import { unwrapProxiedUrl } from './config/proxy';
import {
  fetchXtreamCatalog,
  fetchXtreamFullXmltvEpg,
  fetchXtreamSeriesEpisodes,
  fetchXtreamShortEpg,
} from './services/xtreamClient';
import { applyParentalFilter } from './utils/parental';
import { applyThemeToDocument, resolveActivePalette } from './utils/themeEngine';
import { configureSfx, playSfx } from './utils/sfxEngine';
import { initTvSpatialNavigation } from './utils/tvSpatialNav';
import { groupVodItems } from './utils/dedupe';
import { VistunoLogo } from './components/VistunoLogo';
import { VistunoKidsLogo } from './components/VistunoKidsLogo';
import { ClockWidget } from './components/ClockWidget';
import {
  KIDS_BACKDROPS,
  KIDS_CUSTOM_ASSETS,
  loadKidsBackdropId,
  resolveKidsAssetUrl,
} from './config/kidsThemeAssets';
import { ProfileAvatar } from './components/ProfileAvatar';
import { ProfileSelectorOverlay } from './components/ProfileSelectorOverlay';
import { PlaylistModal } from './components/PlaylistModal';
import { ParentalPinModal } from './components/ParentalPinModal';
import { TvContextMenuModal } from './components/TvContextMenuModal';
import type { TvContextMenuPayload } from './utils/tvContextMenu';
import type { RemoteActionId } from './config/remoteControl';
import { HomeView } from './components/HomeView';
import { LiveTvView } from './components/LiveTvView';
import { MoviesView } from './components/MoviesView';
import { SeriesView } from './components/SeriesView';
import { KidsView } from './components/KidsView';
import { MultiviewScreen } from './components/MultiviewScreen';
import { SearchView } from './components/SearchView';
import { MyListView } from './components/MyListView';
import { SettingsView, type SettingsTab } from './components/SettingsView';
import { FullscreenPlayerModal } from './components/FullscreenPlayerModal';
import { ComplianceOnboardingModal } from './components/ComplianceOnboardingModal';
import {
  APP_STRINGS,
  applyAndSaveAppLocale,
  detectInitialAppLocale,
  type AppLocale,
} from './i18n/translations';
import {
  fetchServerAccountSnapshot,
  getGuestSnapshot,
  type VistunoAccountSnapshot,
} from './services/vistunoAccount';
import { resolveEntitlements } from './utils/entitlements';

const RAIL_PRIMARY_ITEMS: { id: NavSection; label: string; shortLabel: string; icon: PhosphorIcon }[] = [
  { id: 'search', label: 'Busca', shortLabel: 'Busca', icon: MagnifyingGlass },
  { id: 'home', label: 'Início', shortLabel: 'Início', icon: House },
  { id: 'live', label: 'TV ao Vivo', shortLabel: 'TV', icon: Television },
  { id: 'movies', label: 'Filmes', shortLabel: 'Filmes', icon: FilmSlate },
  { id: 'series', label: 'Séries', shortLabel: 'Séries', icon: MonitorPlay },
  { id: 'mylist', label: 'Minha Lista', shortLabel: 'Lista', icon: BookmarkSimple },
  { id: 'kids', label: 'Infantil', shortLabel: 'Kids', icon: Smiley },
  { id: 'multiview', label: 'Multi-Tela', shortLabel: 'Multi', icon: SquaresFour },
];

const ALL_NAV_LABELS: Record<NavSection, string> = {
  home: 'Início',
  live: 'TV ao Vivo',
  movies: 'Filmes',
  series: 'Séries',
  kids: 'Infantil',
  mylist: 'Minha Lista',
  multiview: 'Multi-Tela',
  search: 'Busca',
  settings: 'Configurações',
};

const ALL_NAV_ORDER: NavSection[] = [
  'search',
  'home',
  'live',
  'movies',
  'series',
  'mylist',
  'kids',
  'multiview',
  'settings',
];

const MOBILE_BOTTOM_NAV: NavSection[] = ['home', 'live', 'movies', 'series', 'kids'];

const SETTINGS_SUB_ITEMS: { id: SettingsTab; label: string; icon: PhosphorIcon }[] = [
  { id: 'appearance', label: 'Perfil & Visual', icon: Palette },
  { id: 'parental', label: 'Controle Parental', icon: ShieldCheck },
  { id: 'home_meta', label: 'Início & Artes HD', icon: Sparkle },
  { id: 'catalogs', label: 'TV, Filmes & Séries', icon: Television },
  { id: 'remote', label: 'Controle Remoto', icon: GameController },
  { id: 'playlists', label: 'Minhas Playlists', icon: HardDrives },
];

interface PendingPinRequest {
  mode: 'verify' | 'setup';
  title?: string;
  subtitle?: string;
  expectedPin?: string;
  onSuccess: (pin: string) => void;
}

export default function App() {
  const [profiles, setProfiles] = useState<UserProfile[]>(() => loadProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string>(() => loadActiveProfileId());
  const [showProfileGate, setShowProfileGate] = useState<boolean>(() => loadProfiles().length > 1);
  const [profileGateDismissable, setProfileGateDismissable] = useState<boolean>(() => loadProfiles().length <= 1);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0],
    [profiles, activeProfileId]
  );
  const profileName = activeProfile?.name || 'Perfil Principal';

  const [playlists, setPlaylists] = useState<PlaylistSource[]>(() => loadPlaylists());
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(() => loadActivePlaylistId());
  const [catalog, setCatalog] = useState<PlaylistCatalog | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [kidsLocked, setKidsLockedState] = useState<boolean>(() => loadKidsLocked(activeProfileId));
  const [parentalPin, setParentalPinState] = useState<string>(() => loadParentalPin());
  const [parentalConfig, setParentalConfigState] = useState<ParentalConfig>(() => loadParentalConfig(activeProfileId));
  const [parentalUnlocked, setParentalUnlocked] = useState<boolean>(false);
  const [pinRequest, setPinRequest] = useState<PendingPinRequest | null>(null);
  const [contextMenuPayload, setContextMenuPayload] = useState<TvContextMenuPayload | null>(null);
  const [holdProgress, setHoldProgress] = useState<{
    active: boolean;
    durationMs: number;
    rect?: { top: number; left: number; right: number; bottom: number; width: number; height: number };
  }>({
    active: false,
    durationMs: 0,
  });

  const [userPrefs, setUserPrefsState] = useState<UserPreferences>(() => loadUserPreferences(activeProfileId));
  const [metadataSettings, setMetadataSettingsState] = useState<MetadataSettings>(() => loadMetadataSettings());

  const [nav, setNav] = useState<NavSection>(() =>
    loadKidsLocked(activeProfileId) || activeProfile?.isKids ? 'kids' : 'home'
  );
  const [navDir, setNavDir] = useState<'fwd' | 'back'>('fwd');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('appearance');
  const [settingsDir, setSettingsDir] = useState<'fwd' | 'back'>('fwd');
  const [navHistory, setNavHistory] = useState<NavSection[]>([]);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<PlaylistSource | null>(null);
  const [kidsPortal, setKidsPortal] = useState<'entering' | 'exiting' | null>(null);
  const kidsPortalTimersRef = useRef<number[]>([]);

  const [accent, setAccent] = useState<AccentId>(() => loadAccent(activeProfileId));
  const [customPalette, setCustomPalette] = useState<Partial<CustomThemePalette> | null>(() =>
    loadCustomPalette(activeProfileId)
  );
  const [groupDuplicates, setGroupDuplicates] = useState<boolean>(() => loadGroupDuplicates());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavorites(activeProfileId));
  const [history, setHistory] = useState<WatchHistoryEntry[]>(() => loadHistory(activeProfileId));

  // Dedicated 100% isolated memory space for VISTUNO KIDS (never leaks into adult profiles!)
  const kidsMemoryId = activeProfile?.isKids ? activeProfileId : 'kids_space_isolated';
  const [kidsHistory, setKidsHistory] = useState<WatchHistoryEntry[]>(() => loadHistory(kidsMemoryId));
  const [kidsFavoriteIds, setKidsFavoriteIds] = useState<string[]>(() => loadFavorites(kidsMemoryId));

  const [selectedChannel, setSelectedChannel] = useState<LiveChannel | null>(null);
  const [previousChannel, setPreviousChannel] = useState<LiveChannel | null>(null);
  const [pendingOpenSeries, setPendingOpenSeries] = useState<SeriesItem | null>(null);
  const [pendingOpenMovie, setPendingOpenMovie] = useState<GroupedVod | null>(null);
  const [fullscreenTarget, setFullscreenTarget] = useState<PlaybackTarget | null>(null);
  const [fullscreenVariants, setFullscreenVariants] = useState<GroupedLiveVariant[]>([]);
  const [multiviewSlots, setMultiviewSlots] = useState<MultiviewSlot[]>([
    { slotId: 1, channel: null },
    { slotId: 2, channel: null },
  ]);

  const [toast, setToast] = useState<string | null>(null);
  const [appLocale, setAppLocaleState] = useState<AppLocale>(() => detectInitialAppLocale());
  const [accountSnapshot, setAccountSnapshot] = useState<VistunoAccountSnapshot>(() => getGuestSnapshot());
  const [onboardingModal, setOnboardingModal] = useState<'auth' | null>(null);
  const [onboardingDismissable, setOnboardingDismissable] = useState(true);

  const entitlements = useMemo(() => resolveEntitlements(accountSnapshot.tier), [accountSnapshot.tier]);
  const navStrings = APP_STRINGS[appLocale].nav;

  const handleChangeAppLocale = useCallback((next: AppLocale) => {
    setAppLocaleState(next);
    applyAndSaveAppLocale(next);
  }, []);

  useEffect(() => {
    applyAndSaveAppLocale(appLocale);
  }, [appLocale]);

  useEffect(() => {
    let cancelled = false;
    fetchServerAccountSnapshot().then((snap) => {
      if (!cancelled) setAccountSnapshot(snap);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const openFreeAccountModal = useCallback((reasonMsg?: string) => {
    if (reasonMsg) {
      setToast(reasonMsg);
      window.setTimeout(() => {
        setToast((prev) => (prev === reasonMsg ? null : prev));
      }, 3600);
    }
    setOnboardingDismissable(true);
    setOnboardingModal('auth');
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const updateUserPrefs = useCallback(
    (next: UserPreferences) => {
      setUserPrefsState(next);
      saveUserPreferences(next, activeProfileId);
    },
    [activeProfileId]
  );

  const updateMetadataSettings = useCallback((patch: Partial<MetadataSettings>) => {
    setMetadataSettingsState((prev) => {
      const next = { ...prev, ...patch };
      saveMetadataSettings(next);
      return next;
    });
  }, []);

  const updateParentalConfig = useCallback(
    (patch: Partial<ParentalConfig>) => {
      setParentalConfigState((prev) => {
        const next = { ...prev, ...patch };
        saveParentalConfig(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
  );

  const handleSaveParentalPin = useCallback(
    (pin: string) => {
      setParentalPinState(pin);
      saveParentalPin(pin);
      if (!pin) setParentalUnlocked(false);
      showToast(pin ? 'PIN Parental salvo.' : 'PIN Parental removido.');
    },
    [showToast]
  );

  const requestParentalUnlock = useCallback(
    (reason: string, onUnlocked: () => void) => {
      if (!parentalPin) {
        // No PIN set yet: ask user to create a 4-digit PIN first or unlock directly
        setPinRequest({
          mode: 'setup',
          title: 'Criar PIN Parental',
          subtitle: `Defina um PIN de 4 dígitos para proteger conteúdos restritos (${reason}).`,
          onSuccess: (newPin) => {
            handleSaveParentalPin(newPin);
            setParentalUnlocked(true);
            setPinRequest(null);
            onUnlocked();
          },
        });
        return;
      }

      setPinRequest({
        mode: 'verify',
        title: 'Controle Parental',
        subtitle: reason,
        onSuccess: () => {
          setParentalUnlocked(true);
          setPinRequest(null);
          showToast('Sessão parental desbloqueada.');
          onUnlocked();
        },
      });
    },
    [parentalPin, handleSaveParentalPin, showToast]
  );

  const handleSetKidsLocked = useCallback(
    (locked: boolean) => {
      setKidsLockedState(locked);
      saveKidsLocked(locked, activeProfileId);
      if (locked) {
        setNav('kids');
        setNavHistory([]);
        setMobileDrawerOpen(false);
        showToast('Modo Infantil travado com PIN.');
      } else {
        showToast('Trava Infantil desativada.');
      }
    },
    [activeProfileId, showToast]
  );

  const activateProfile = useCallback(
    (prof: UserProfile) => {
      const pid = prof.id || DEFAULT_PROFILE_ID;
      setActiveProfileId(pid);
      saveActiveProfileId(pid);

      // Load 100% isolated personal cache for this profile
      const nextAccent = loadAccent(pid);
      const nextPalette = loadCustomPalette(pid);
      const nextKidsLocked = loadKidsLocked(pid);

      setAccent(nextAccent);
      setCustomPalette(nextPalette);
      setFavoriteIds(loadFavorites(pid));
      setHistory(loadHistory(pid));
      const nextKidsMemId = prof.isKids ? pid : 'kids_space_isolated';
      setKidsHistory(loadHistory(nextKidsMemId));
      setKidsFavoriteIds(loadFavorites(nextKidsMemId));
      setUserPrefsState(loadUserPreferences(pid));
      setParentalConfigState(loadParentalConfig(pid));
      setKidsLockedState(nextKidsLocked);

      setParentalUnlocked(false);
      setFullscreenTarget(null);
      setPendingOpenMovie(null);
      setPendingOpenSeries(null);
      setNavHistory([]);
      setMobileDrawerOpen(false);
      setNav(nextKidsLocked || prof.isKids ? 'kids' : 'home');
      setShowProfileGate(false);
      setProfileGateDismissable(true);
      showToast(`Perfil ativo: ${prof.name}`);
    },
    [showToast]
  );

  const handleSelectProfileFromGate = useCallback(
    (prof: UserProfile) => {
      if (prof.pin && prof.pin.length === 4) {
        setPinRequest({
          mode: 'verify',
          title: `Perfil: ${prof.name}`,
          subtitle: 'Digite o PIN de 4 dígitos deste perfil para entrar.',
          expectedPin: prof.pin,
          onSuccess: () => {
            setPinRequest(null);
            activateProfile(prof);
          },
        });
        return;
      }
      activateProfile(prof);
    },
    [activateProfile]
  );

  const handleCreateProfile = useCallback(
    (draft: Omit<UserProfile, 'id' | 'createdAt'>) => {
      const allowedProfiles = Math.min(MAX_PROFILES, entitlements.maxProfiles);
      if (profiles.length >= allowedProfiles) {
        if (allowedProfiles < MAX_PROFILES) {
          openFreeAccountModal(
            'Crie sua conta gratuita (teste completo de 5 dias) para usar até 3 perfis isolados.'
          );
        } else {
          showToast(`Limite atual de ${MAX_PROFILES} perfis atingido.`);
        }
        return;
      }
      const newProf: UserProfile = {
        ...draft,
        id: `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      const next = [...profiles, newProf];
      setProfiles(next);
      saveProfiles(next);
      activateProfile(newProf);
    },
    [profiles, entitlements.maxProfiles, openFreeAccountModal, activateProfile, showToast]
  );

  const handleUpdateProfile = useCallback(
    (profileId: string, patch: Partial<Omit<UserProfile, 'id' | 'createdAt'>>) => {
      setProfiles((prev) => {
        const next = prev.map((p) => (p.id === profileId ? { ...p, ...patch } : p));
        saveProfiles(next);
        return next;
      });
      showToast('Perfil atualizado.');
    },
    [showToast]
  );

  const handleDeleteProfile = useCallback(
    (profileId: string) => {
      if (profiles.length <= 1) return;
      deleteProfileStorage(profileId);
      const next = profiles.filter((p) => p.id !== profileId);
      setProfiles(next);
      saveProfiles(next);
      if (profileId === activeProfileId && next[0]) {
        activateProfile(next[0]);
      }
      showToast('Perfil e cache local excluídos.');
    },
    [profiles, activeProfileId, activateProfile, showToast]
  );

  const handleSaveProfileName = useCallback(
    (name: string) => {
      const clean = name.trim() || 'Perfil Principal';
      setProfiles((prev) => {
        const next = prev.map((p) => (p.id === activeProfileId ? { ...p, name: clean } : p));
        saveProfiles(next);
        return next;
      });
    },
    [activeProfileId]
  );

  const handleSelectSettingsTab = useCallback(
    (nextTab: SettingsTab) => {
      if (nextTab === settingsTab) return;
      playSfx('nav');
      const currIdx = SETTINGS_SUB_ITEMS.findIndex((i) => i.id === settingsTab);
      const nextIdx = SETTINGS_SUB_ITEMS.findIndex((i) => i.id === nextTab);
      setSettingsDir(nextIdx >= currIdx ? 'fwd' : 'back');
      setSettingsTab(nextTab);
    },
    [settingsTab]
  );

  const triggerKidsTransition = useCallback((mode: 'entering' | 'exiting', onMidpoint: () => void) => {
    kidsPortalTimersRef.current.forEach((id) => window.clearTimeout(id));
    kidsPortalTimersRef.current = [];
    playSfx(mode === 'entering' ? 'kidsEnter' : 'kidsExit');
    setKidsPortal(mode);
    const t1 = window.setTimeout(() => {
      onMidpoint();
    }, mode === 'entering' ? 1150 : 780);
    const t2 = window.setTimeout(() => {
      setKidsPortal(null);
      kidsPortalTimersRef.current = [];
    }, mode === 'entering' ? 2800 : 1800);
    kidsPortalTimersRef.current = [t1, t2];
  }, []);

  const navigateTo = useCallback(
    (next: NavSection) => {
      if (kidsLocked && next !== 'kids') return;
      setMobileDrawerOpen(false);
      if (next === nav) return;

      // Enforce non-billing access matrix (Guest / Limited vs Free 5-Day Trial Account)
      if (next === 'multiview' && !entitlements.canMultiview) {
        openFreeAccountModal(
          'Multi-Tela está liberada criando sua conta gratuita (5 dias completos, sem cartão).'
        );
        return;
      }
      if (next === 'kids' && entitlements.kidsAccess === 'locked') {
        openFreeAccountModal(
          'Crie sua conta gratuita (5 dias completos, sem cartão) para liberar o VISTUNO KIDS.'
        );
        return;
      }

      // Dedicated joyful portal animation when entering or leaving VISTUNO KIDS
      if (next === 'kids' && nav !== 'kids') {
        triggerKidsTransition('entering', () => {
          setNavHistory((prev) => [...prev.slice(-15), nav]);
          setNav('kids');
        });
        return;
      }
      if (nav === 'kids' && next !== 'kids') {
        triggerKidsTransition('exiting', () => {
          setNavHistory((prev) => [...prev.slice(-15), nav]);
          setNav(next);
        });
        return;
      }

      const currIdx = ALL_NAV_ORDER.indexOf(nav);
      const nextIdx = ALL_NAV_ORDER.indexOf(next);
      const dir: 'fwd' | 'back' = nextIdx >= currIdx ? 'fwd' : 'back';

      if (
        next === 'settings' &&
        parentalConfig.enabled &&
        parentalConfig.protectSettings &&
        parentalPin &&
        !parentalUnlocked
      ) {
        requestParentalUnlock('Digite o PIN para abrir Configurações', () => {
          setNavDir(dir);
          setNavHistory((prev) => [...prev.slice(-15), nav]);
          setNav('settings');
        });
        return;
      }

      setNavDir(dir);
      setNavHistory((prev) => [...prev.slice(-15), nav]);
      playSfx('nav');
      setNav(next);
      try {
        window.history.pushState({ nav: next }, '');
      } catch {
        // ignore
      }
    },
    [
      nav,
      kidsLocked,
      entitlements.canMultiview,
      entitlements.kidsAccess,
      openFreeAccountModal,
      parentalConfig,
      parentalPin,
      parentalUnlocked,
      requestParentalUnlock,
      triggerKidsTransition,
    ]
  );

  const handleGoBack = useCallback(() => {
    playSfx('back');
    if (pinRequest) {
      setPinRequest(null);
      return;
    }
    if (showProfileGate && profileGateDismissable) {
      setShowProfileGate(false);
      return;
    }
    if (fullscreenTarget) {
      setFullscreenTarget(null);
      return;
    }
    if (showAddModal || editingPlaylist) {
      setShowAddModal(false);
      setEditingPlaylist(null);
      return;
    }
    if (mobileDrawerOpen) {
      setMobileDrawerOpen(false);
      return;
    }
    if (kidsLocked || (nav === 'kids' && Boolean(parentalPin))) return;
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavDir('back');
      setNavHistory((h) => h.slice(0, -1));
      setNav(prev);
      return;
    }
    if (nav !== 'home') {
      setNavDir('back');
      setNav('home');
    }
  }, [
    pinRequest,
    showProfileGate,
    profileGateDismissable,
    fullscreenTarget,
    showAddModal,
    editingPlaylist,
    mobileDrawerOpen,
    kidsLocked,
    parentalPin,
    navHistory,
    nav,
  ]);

  useEffect(() => {
    const onPopState = () => handleGoBack();
    const onTvBack = (ev: Event) => {
      if (ev.defaultPrevented) return;
      if (fullscreenTarget) return;
      handleGoBack();
    };
    const onOpenContextMenu = (ev: Event) => {
      const detail = (ev as CustomEvent<TvContextMenuPayload>).detail;
      if (detail) setContextMenuPayload(detail);
    };
    const onHoldProgress = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          active: boolean;
          durationMs: number;
          rect?: { top: number; left: number; right: number; bottom: number; width: number; height: number };
        }>
      ).detail;
      if (detail) setHoldProgress(detail);
    };
    const onRemoteAction = (ev: Event) => {
      if (fullscreenTarget || kidsLocked || nav === 'kids') return;
      const detail = (ev as CustomEvent<{ action: RemoteActionId }>).detail;
      if (!detail) return;
      if (detail.action === 'home') {
        ev.preventDefault();
        navigateTo('home');
      } else if (detail.action === 'search') {
        ev.preventDefault();
        navigateTo('search');
      } else if (detail.action === 'favorites') {
        ev.preventDefault();
        navigateTo('mylist');
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('vistuno:tv-back', onTvBack);
    window.addEventListener('vistuno:open-context-menu', onOpenContextMenu);
    window.addEventListener('vistuno:hold-progress', onHoldProgress);
    window.addEventListener('vistuno:remote-action', onRemoteAction);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('vistuno:tv-back', onTvBack);
      window.removeEventListener('vistuno:open-context-menu', onOpenContextMenu);
      window.removeEventListener('vistuno:hold-progress', onHoldProgress);
      window.removeEventListener('vistuno:remote-action', onRemoteAction);
    };
  }, [handleGoBack, fullscreenTarget, kidsLocked, nav, navigateTo]);

  // Initialize global 10-foot Android TV / Google TV D-Pad spatial navigation
  useEffect(() => {
    return initTvSpatialNavigation();
  }, []);

  useEffect(() => {
    const validTheme: AccentId =
      accent === 'custom' || SKELETON_THEMES.some((t) => t.id === accent) ? accent : 'vistuno';
    applyThemeToDocument(validTheme, customPalette);
    saveAccent(validTheme, activeProfileId);
    saveCustomPalette(customPalette, activeProfileId);
  }, [accent, customPalette, activeProfileId]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--page-trans-duration',
      `${userPrefs.pageTransitionDurationMs || 550}ms`
    );
  }, [userPrefs.pageTransitionDurationMs]);

  // Sync per-profile UI SFX settings & attach global tactile navigation audio listeners
  useEffect(() => {
    configureSfx(userPrefs.sfxEnabled, userPrefs.sfxVolume, userPrefs.sfxProfile);
  }, [userPrefs.sfxEnabled, userPrefs.sfxVolume, userPrefs.sfxProfile]);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.matches('[data-focusable="true"], [data-focusable]')) {
        playSfx('focus');
      }
    };
    const onClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('button, [role="switch"], [role="checkbox"]');
      if (!target) return;
      if (target.getAttribute('data-sfx') === 'none') return;
      const role = target.getAttribute('role');
      if (role === 'switch' || role === 'checkbox') {
        const wasChecked = target.getAttribute('aria-checked') === 'true';
        playSfx(wasChecked ? 'toggleOff' : 'toggleOn');
        return;
      }
      if (target.hasAttribute('data-focusable')) {
        playSfx('select');
      }
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('click', onClick, true);
    };
  }, []);

  // Single active [data-focused="true"] contract + Keyboard / D-Pad navigation per DESIGN.md
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput || fullscreenTarget || showAddModal || pinRequest || kidsLocked) return;

      if (e.key === '/') {
        e.preventDefault();
        navigateTo('search');
      } else if (e.key === 'Escape' && mobileDrawerOpen) {
        setMobileDrawerOpen(false);
      } else if ((e.key === 'r' || e.key === 'R') && previousChannel) {
        e.preventDefault();
        handleSelectChannel(previousChannel);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreenTarget, showAddModal, pinRequest, kidsLocked, mobileDrawerOpen, previousChannel, navigateTo]);

  const favoritesSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const historyIdsSet = useMemo(() => new Set(history.map((h) => h.id)), [history]);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || playlists[0] || null,
    [playlists, activePlaylistId]
  );

  // Globally filtered catalog respecting Parental Control
  const filteredCatalog = useMemo(() => {
    if (!catalog) return null;
    return applyParentalFilter(catalog, parentalConfig, parentalUnlocked);
  }, [catalog, parentalConfig, parentalUnlocked]);

  useEffect(() => {
    let cancelled = false;
    if (!activePlaylist) {
      setCatalog(null);
      return;
    }

    const load = async () => {
      setLoadingCatalog(true);
      try {
        if (activePlaylist.type === 'demo') {
          const demoCat = await buildDemoCatalogWithOpenBrazilTv();
          if (!cancelled) {
            setCatalog(demoCat);
            setSelectedChannel(demoCat.liveChannels[0] || null);
          }
          return;
        }

        const cached = await loadCatalogCache(activePlaylist.id);
        if (cached && !cancelled) {
          setCatalog(cached);
          setSelectedChannel(cached.liveChannels[0] || null);
          return;
        }

        await syncPlaylistSource(activePlaylist);
      } catch {
        // handled silently on startup
      } finally {
        if (!cancelled) setLoadingCatalog(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlaylist?.id]);

  const recordHistory = useCallback(
    (entry: Omit<WatchHistoryEntry, 'watchedAt'>) => {
      setHistory((prev) => {
        const next: WatchHistoryEntry[] = [
          { ...entry, watchedAt: Date.now() },
          ...prev.filter((item) => item.id !== entry.id),
        ].slice(0, 60);
        saveHistory(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
  );

  const updateHistoryProgress = useCallback(
    (id: string, progressSec: number, durationSec: number) => {
      if (progressSec < 3 || durationSec < 10) return;
      setHistory((prev) => {
        const idx = prev.findIndex((h) => h.id === id);
        if (idx === -1) return prev;
        const updated = [...prev];
        updated[idx] = { ...updated[idx], progressSec, durationSec };
        saveHistory(updated, activeProfileId);
        return updated;
      });
    },
    [activeProfileId]
  );

  const recordKidsHistory = useCallback(
    (entry: Omit<WatchHistoryEntry, 'watchedAt'>) => {
      setKidsHistory((prev) => {
        const next: WatchHistoryEntry[] = [
          { ...entry, watchedAt: Date.now() },
          ...prev.filter((item) => item.id !== entry.id),
        ].slice(0, 60);
        saveHistory(next, kidsMemoryId);
        return next;
      });
    },
    [kidsMemoryId]
  );

  const updateKidsHistoryProgress = useCallback(
    (id: string, progressSec: number, durationSec: number) => {
      if (progressSec < 3 || durationSec < 10) return;
      setKidsHistory((prev) => {
        const idx = prev.findIndex((h) => h.id === id);
        if (idx === -1) return prev;
        const updated = [...prev];
        updated[idx] = { ...updated[idx], progressSec, durationSec };
        saveHistory(updated, kidsMemoryId);
        return updated;
      });
    },
    [kidsMemoryId]
  );

  const toggleKidsFavorite = useCallback(
    (id: string) => {
      setKidsFavoriteIds((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
        saveFavorites(next, kidsMemoryId);
        return next;
      });
    },
    [kidsMemoryId]
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      setFavoriteIds((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
        saveFavorites(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
  );

  const persistPlaylists = (nextList: PlaylistSource[], nextActiveId: string | null) => {
    setPlaylists(nextList);
    savePlaylists(nextList);
    setActivePlaylistId(nextActiveId);
    saveActivePlaylistId(nextActiveId);
  };

  const syncPlaylistSource = async (pl: PlaylistSource) => {
    setSyncingId(pl.id);
    try {
      let nextCatalog: PlaylistCatalog;
      let accountInfo = pl.accountInfo;

      if (pl.type === 'demo') {
        nextCatalog = await buildDemoCatalogWithOpenBrazilTv();
      } else if (pl.type === 'xtream' && pl.xtream) {
        const res = await fetchXtreamCatalog(pl.id, pl.xtream);
        nextCatalog = res.catalog;
        accountInfo = res.accountInfo;
      } else if (pl.type === 'm3u' && pl.m3u) {
        nextCatalog = await fetchM3uCatalog(pl.id, pl.m3u);
      } else {
        throw new Error('Configuração da playlist inválida.');
      }

      await saveCatalogCache(nextCatalog);
      setCatalog(nextCatalog);
      setSelectedChannel(nextCatalog.liveChannels[0] || null);

      setPlaylists((prev) => {
        const updated = prev.map((item) =>
          item.id === pl.id
            ? {
                ...item,
                lastSyncedAt: Date.now(),
                accountInfo,
                stats: {
                  live: nextCatalog.liveChannels.length,
                  movies: nextCatalog.vodItems.length,
                  series: nextCatalog.seriesItems.length,
                },
              }
            : item
        );
        savePlaylists(updated);
        return updated;
      });
      showToast(`Lista "${pl.name}" sincronizada.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar lista.');
      throw err;
    } finally {
      setSyncingId(null);
    }
  };

  const handleAddXtream = async (name: string, config: XtreamConfig) => {
    const id = `xt_${Date.now()}`;
    const { catalog: newCat, accountInfo } = await fetchXtreamCatalog(id, config);
    const source: PlaylistSource = {
      id,
      name,
      type: 'xtream',
      addedAt: Date.now(),
      lastSyncedAt: Date.now(),
      xtream: config,
      accountInfo,
      stats: {
        live: newCat.liveChannels.length,
        movies: newCat.vodItems.length,
        series: newCat.seriesItems.length,
      },
    };
    await saveCatalogCache(newCat);
    persistPlaylists([source, ...playlists], id);
    setCatalog(newCat);
    setSelectedChannel(newCat.liveChannels[0] || null);
    setNav('home');
    showToast(`Lista "${name}" conectada.`);
  };

  const handleAddM3u = async (name: string, config: M3uConfig) => {
    const id = `m3u_${Date.now()}`;
    const newCat = await fetchM3uCatalog(id, config);
    const storedConfig: M3uConfig = {
      url: config.url,
      epgUrl: config.epgUrl,
      proxyUrl: config.proxyUrl,
      fileName: config.fileName,
    };
    const source: PlaylistSource = {
      id,
      name,
      type: 'm3u',
      addedAt: Date.now(),
      lastSyncedAt: Date.now(),
      m3u: storedConfig,
      stats: {
        live: newCat.liveChannels.length,
        movies: newCat.vodItems.length,
        series: newCat.seriesItems.length,
      },
    };
    await saveCatalogCache(newCat);
    persistPlaylists([source, ...playlists], id);
    setCatalog(newCat);
    setSelectedChannel(newCat.liveChannels[0] || null);
    setNav('home');
    showToast(`Lista M3U "${name}" importada.`);
  };

  const handleUpdatePlaylist = async (
    id: string,
    name: string,
    updates: { xtream?: XtreamConfig; m3u?: M3uConfig }
  ) => {
    const existing = playlists.find((p) => p.id === id);
    if (!existing) throw new Error('Playlist não encontrada.');

    if (existing.type === 'xtream' && updates.xtream) {
      const prev = existing.xtream;
      const next = updates.xtream;
      const connChanged =
        !prev ||
        prev.serverUrl !== next.serverUrl ||
        prev.username !== next.username ||
        prev.password !== next.password ||
        (prev.proxyUrl || '') !== (next.proxyUrl || '') ||
        (prev.streamFormat || 'm3u8') !== (next.streamFormat || 'm3u8');

      if (!connChanged) {
        const nextList = playlists.map((p) => (p.id === id ? { ...p, name } : p));
        setPlaylists(nextList);
        savePlaylists(nextList);
        showToast(`Nome da lista atualizado para "${name}".`);
        return;
      }

      const { catalog: newCat, accountInfo } = await fetchXtreamCatalog(id, next);
      await saveCatalogCache(newCat);
      const nextList = playlists.map((p) =>
        p.id === id
          ? {
              ...p,
              name,
              xtream: next,
              lastSyncedAt: Date.now(),
              accountInfo,
              stats: {
                live: newCat.liveChannels.length,
                movies: newCat.vodItems.length,
                series: newCat.seriesItems.length,
              },
            }
          : p
      );
      setPlaylists(nextList);
      savePlaylists(nextList);
      if (activePlaylist?.id === id) {
        setCatalog(newCat);
        setSelectedChannel(newCat.liveChannels[0] || null);
      }
      showToast(`Lista "${name}" atualizada e sincronizada.`);
      return;
    }

    if (existing.type === 'm3u' && updates.m3u) {
      const prev = existing.m3u;
      const next = updates.m3u;
      const connChanged =
        Boolean(next.rawContent || next.rawEpgContent) ||
        !prev ||
        (prev.url || '') !== (next.url || '') ||
        (prev.epgUrl || '') !== (next.epgUrl || '') ||
        (prev.proxyUrl || '') !== (next.proxyUrl || '');

      if (!connChanged) {
        const nextList = playlists.map((p) => (p.id === id ? { ...p, name } : p));
        setPlaylists(nextList);
        savePlaylists(nextList);
        showToast(`Nome da lista atualizado para "${name}".`);
        return;
      }

      const newCat = await fetchM3uCatalog(id, next);
      await saveCatalogCache(newCat);
      const storedConfig: M3uConfig = {
        url: next.url,
        epgUrl: next.epgUrl,
        proxyUrl: next.proxyUrl,
        fileName: next.fileName,
      };
      const nextList = playlists.map((p) =>
        p.id === id
          ? {
              ...p,
              name,
              m3u: storedConfig,
              lastSyncedAt: Date.now(),
              stats: {
                live: newCat.liveChannels.length,
                movies: newCat.vodItems.length,
                series: newCat.seriesItems.length,
              },
            }
          : p
      );
      setPlaylists(nextList);
      savePlaylists(nextList);
      if (activePlaylist?.id === id) {
        setCatalog(newCat);
        setSelectedChannel(newCat.liveChannels[0] || null);
      }
      showToast(`Lista M3U "${name}" atualizada.`);
      return;
    }

    const nextList = playlists.map((p) => (p.id === id ? { ...p, name } : p));
    setPlaylists(nextList);
    savePlaylists(nextList);
    showToast(`Lista "${name}" atualizada.`);
  };

  const handleLoadDemo = async () => {
    const demoCat = await buildDemoCatalogWithOpenBrazilTv();
    const existing = playlists.find((p) => p.id === DEMO_PLAYLIST_ID);
    const baseSource = existing || createDemoPlaylistSource();
    const source: PlaylistSource = {
      ...baseSource,
      name: 'Demonstração (TV Aberta BR + Streams Livres)',
      lastSyncedAt: Date.now(),
      stats: {
        live: demoCat.liveChannels.length,
        movies: demoCat.vodItems.length,
        series: demoCat.seriesItems.length,
      },
    };
    const nextList = existing
      ? playlists.map((p) => (p.id === DEMO_PLAYLIST_ID ? source : p))
      : [source, ...playlists];
    await saveCatalogCache(demoCat);
    persistPlaylists(nextList, DEMO_PLAYLIST_ID);
    setCatalog(demoCat);
    setSelectedChannel(demoCat.liveChannels[0] || null);
    setNav('home');
    showToast(`Catálogo demonstração carregado (${demoCat.liveChannels.length} canais ao vivo).`);
  };

  const handleDeletePlaylist = async (id: string) => {
    await deleteCatalogCache(id);
    const remaining = playlists.filter((p) => p.id !== id);
    const nextActive = activePlaylistId === id ? remaining[0]?.id || null : activePlaylistId;
    persistPlaylists(remaining, nextActive);
    if (!nextActive) {
      setCatalog(null);
      setSelectedChannel(null);
    }
    showToast('Playlist removida.');
  };

  const handleSelectChannel = (ch: LiveChannel) => {
    if (selectedChannel && selectedChannel.id !== ch.id) {
      setPreviousChannel(selectedChannel);
    }
    setSelectedChannel(ch);
    recordHistory({
      id: ch.id,
      mediaType: 'live',
      playlistId: ch.playlistId,
      title: ch.name,
      subtitle: ch.categoryName,
      poster: ch.logo,
      streamUrl: ch.streamUrl,
      fallbackUrl: ch.fallbackUrl,
    });
  };

  const launchPlaybackTarget = (target: PlaybackTarget) => {
    if (userPrefs.playerEngine === 'external') {
      const directUrl = unwrapProxiedUrl(target.streamUrl);
      window.open(directUrl, '_blank', 'noopener,noreferrer');
      showToast(`Abrindo "${target.title}" no reprodutor externo...`);
      return;
    }
    setFullscreenTarget(target);
  };

  const handleOpenLiveFullscreen = (ch: LiveChannel, variants?: GroupedLiveVariant[]) => {
    handleSelectChannel(ch);
    if (variants) setFullscreenVariants(variants);
    launchPlaybackTarget({
      id: ch.id,
      mediaType: 'live',
      playlistId: ch.playlistId,
      title: ch.name,
      subtitle: ch.categoryName,
      poster: ch.logo,
      streamUrl: ch.streamUrl,
      fallbackUrl: ch.fallbackUrl,
      channel: ch,
    });
  };

  const handlePlayMovie = (movie: VodItem, variantLabel?: string, restart = false) => {
    const saved = restart ? undefined : history.find((h) => h.id === movie.id);
    recordHistory({
      id: movie.id,
      mediaType: 'movie',
      playlistId: movie.playlistId,
      title: movie.name,
      subtitle: variantLabel || movie.categoryName,
      poster: movie.poster,
      streamUrl: movie.streamUrl,
      progressSec: restart ? 0 : saved?.progressSec,
      durationSec: saved?.durationSec,
    });
    launchPlaybackTarget({
      id: movie.id,
      mediaType: 'movie',
      playlistId: movie.playlistId,
      title: movie.name,
      subtitle: variantLabel ? `${movie.categoryName} · ${variantLabel}` : movie.categoryName,
      poster: movie.poster,
      streamUrl: movie.streamUrl,
      initialTimeSec: restart ? 0 : saved?.progressSec || 0,
    });
  };

  const handlePlayEpisode = (seriesItem: SeriesItem, ep: SeriesEpisode) => {
    const saved = history.find((h) => h.id === ep.id);
    const title = `${seriesItem.name} • T${ep.season}:E${String(ep.episodeNum).padStart(2, '0')}`;
    recordHistory({
      id: ep.id,
      mediaType: 'series',
      playlistId: seriesItem.playlistId,
      title,
      subtitle: ep.title,
      poster: ep.thumbnail || seriesItem.poster,
      streamUrl: ep.streamUrl,
      progressSec: saved?.progressSec,
      durationSec: saved?.durationSec,
    });
    launchPlaybackTarget({
      id: ep.id,
      mediaType: 'series',
      playlistId: seriesItem.playlistId,
      title,
      subtitle: ep.title,
      poster: ep.thumbnail || seriesItem.poster,
      streamUrl: ep.streamUrl,
      initialTimeSec: saved?.progressSec || 0,
    });
  };

  // Kids-isolated playback handlers (100% separate memory — NEVER pollutes adult profile history!)
  const handleKidsPlayChannel = (ch: LiveChannel) => {
    recordKidsHistory({
      id: ch.id,
      mediaType: 'live',
      playlistId: ch.playlistId,
      title: ch.name,
      subtitle: ch.categoryName,
      poster: ch.logo,
      streamUrl: ch.streamUrl,
      fallbackUrl: ch.fallbackUrl,
    });
    setFullscreenTarget({
      id: ch.id,
      mediaType: 'live',
      playlistId: ch.playlistId,
      title: ch.name,
      subtitle: ch.categoryName,
      poster: ch.logo,
      streamUrl: ch.streamUrl,
      fallbackUrl: ch.fallbackUrl,
      channel: ch,
    });
  };

  const handleKidsPlayMovie = (movie: VodItem, variantLabel?: string) => {
    const saved = kidsHistory.find((h) => h.id === movie.id);
    recordKidsHistory({
      id: movie.id,
      mediaType: 'movie',
      playlistId: movie.playlistId,
      title: movie.name,
      subtitle: variantLabel || movie.categoryName,
      poster: movie.poster,
      streamUrl: movie.streamUrl,
      progressSec: saved?.progressSec,
      durationSec: saved?.durationSec,
    });
    setFullscreenTarget({
      id: movie.id,
      mediaType: 'movie',
      playlistId: movie.playlistId,
      title: movie.name,
      subtitle: variantLabel ? `${movie.categoryName} · ${variantLabel}` : movie.categoryName,
      poster: movie.poster,
      streamUrl: movie.streamUrl,
      initialTimeSec: saved?.progressSec || 0,
    });
  };

  const handleKidsPlayEpisode = (seriesItem: SeriesItem, ep: SeriesEpisode) => {
    const saved = kidsHistory.find((h) => h.id === ep.id);
    const title = `${seriesItem.name} • T${ep.season}:E${String(ep.episodeNum).padStart(2, '0')}`;
    recordKidsHistory({
      id: ep.id,
      mediaType: 'series',
      playlistId: seriesItem.playlistId,
      title,
      subtitle: ep.title,
      poster: ep.thumbnail || seriesItem.poster,
      streamUrl: ep.streamUrl,
      progressSec: saved?.progressSec,
      durationSec: saved?.durationSec,
    });
    setFullscreenTarget({
      id: ep.id,
      mediaType: 'series',
      playlistId: seriesItem.playlistId,
      title,
      subtitle: ep.title,
      poster: ep.thumbnail || seriesItem.poster,
      streamUrl: ep.streamUrl,
      initialTimeSec: saved?.progressSec || 0,
    });
  };

  const handleAddToMultiview = (ch: LiveChannel) => {
    setMultiviewSlots((prev) => {
      const emptyIdx = prev.findIndex((s) => !s.channel);
      if (emptyIdx >= 0) {
        const next = [...prev];
        next[emptyIdx] = { ...next[emptyIdx], channel: ch };
        return next;
      }
      if (prev.length < 4) {
        const nextId = Math.max(0, ...prev.map((s) => s.slotId)) + 1;
        return [...prev, { slotId: nextId, channel: ch }];
      }
      const next = [...prev];
      next[next.length - 1] = { ...next[next.length - 1], channel: ch };
      return next;
    });
    navigateTo('multiview');
    showToast(`"${ch.name}" adicionado ao Multi-Tela.`);
  };

  const epgInFlightRef = useRef<string | null>(null);

  // Automatic 24-hour EPG Cache & Renewal Engine for ALL channels
  const ensureFreshEpg = useCallback(
    async (pl: PlaylistSource, currentCat: PlaylistCatalog, force = false) => {
      if (pl.type === 'demo') return;
      const EPG_TTL_MS = 24 * 60 * 60 * 1000;
      const now = Date.now();
      const hasPrograms = Object.keys(currentCat.epgByChannel || {}).length > 0;
      const isFresh = Boolean(currentCat.epgSyncedAt && now - currentCat.epgSyncedAt < EPG_TTL_MS);

      if (!force && hasPrograms && isFresh) return;
      if (epgInFlightRef.current === pl.id) return;

      epgInFlightRef.current = pl.id;
      try {
        let fetchedEpg: Record<string, import('./types/media').EpgProgram[]> = {};

        if (pl.type === 'xtream' && pl.xtream) {
          fetchedEpg = await fetchXtreamFullXmltvEpg(pl.xtream);

          // Fallback: if server blocks/limits xmltv.php, prefetch short EPG for the first 30 live channels in batches
          if (Object.keys(fetchedEpg).length === 0 && currentCat.liveChannels.length > 0) {
            const sample = currentCat.liveChannels.slice(0, 30);
            const batchSize = 5;
            for (let i = 0; i < sample.length; i += batchSize) {
              const chunk = sample.slice(i, i + batchSize);
              const results = await Promise.all(
                chunk.map(async (ch) => ({
                  ch,
                  progs: await fetchXtreamShortEpg(pl.xtream!, ch.id),
                }))
              );
              for (const { ch, progs } of results) {
                if (progs.length > 0) {
                  const key = ch.epgChannelId || ch.id;
                  fetchedEpg[key] = progs;
                  fetchedEpg[ch.id] = progs;
                }
              }
            }
          }
        } else if (pl.type === 'm3u' && pl.m3u?.epgUrl) {
          const targetUrl = applyProxy(pl.m3u.epgUrl, pl.m3u.proxyUrl);
          const res = await fetch(targetUrl);
          if (res.ok) {
            const xml = await res.text();
            fetchedEpg = parseXmltvContent(xml);
          }
        }

        const stampedAt = Date.now();
        setCatalog((prev) => {
          if (!prev || prev.playlistId !== pl.id) return prev;
          const mergedEpg =
            Object.keys(fetchedEpg).length > 0
              ? { ...prev.epgByChannel, ...fetchedEpg }
              : prev.epgByChannel;
          const updated: PlaylistCatalog = {
            ...prev,
            epgByChannel: mergedEpg,
            epgSyncedAt: stampedAt,
          };
          void saveCatalogCache(updated);
          return updated;
        });
      } catch {
        // Silent background EPG failure; keep cached EPG intact
      } finally {
        if (epgInFlightRef.current === pl.id) {
          epgInFlightRef.current = null;
        }
      }
    },
    []
  );

  // Schedule automatic 24h EPG refresh whenever activePlaylist + catalog are ready
  useEffect(() => {
    if (!activePlaylist || !catalog || catalog.playlistId !== activePlaylist.id) return;
    if (activePlaylist.type === 'demo') return;

    const EPG_TTL_MS = 24 * 60 * 60 * 1000;
    const age = catalog.epgSyncedAt ? Date.now() - catalog.epgSyncedAt : EPG_TTL_MS;
    const hasPrograms = Object.keys(catalog.epgByChannel || {}).length > 0;

    if (!hasPrograms || age >= EPG_TTL_MS) {
      void ensureFreshEpg(activePlaylist, catalog, false);
      return;
    }

    const remainingMs = Math.max(60_000, Math.min(EPG_TTL_MS - age, 24 * 60 * 60 * 1000));
    const timer = window.setTimeout(() => {
      void ensureFreshEpg(activePlaylist, catalog, true);
    }, remainingMs);

    return () => window.clearTimeout(timer);
  }, [activePlaylist, catalog?.playlistId, catalog?.epgSyncedAt, ensureFreshEpg]);

  const handleRequestShortEpg = async (ch: LiveChannel) => {
    if (!activePlaylist || activePlaylist.type !== 'xtream' || !activePlaylist.xtream) return;
    const programs = await fetchXtreamShortEpg(activePlaylist.xtream, ch.id);
    if (programs.length > 0) {
      setCatalog((prev) => {
        if (!prev) return prev;
        const next: PlaylistCatalog = {
          ...prev,
          epgByChannel: {
            ...prev.epgByChannel,
            [ch.epgChannelId || ch.id]: programs,
            [ch.id]: programs,
          },
        };
        void saveCatalogCache(next);
        return next;
      });
    }
  };

  const handleLoadSeriesSeasons = async (seriesItem: SeriesItem): Promise<Record<number, SeriesEpisode[]>> => {
    if (seriesItem.seasons && Object.keys(seriesItem.seasons).length > 0) {
      return seriesItem.seasons;
    }
    if (activePlaylist?.type === 'xtream' && activePlaylist.xtream) {
      return fetchXtreamSeriesEpisodes(activePlaylist.xtream, seriesItem.id);
    }
    return {};
  };

  const handleSetupOrChangePin = () => {
    if (parentalPin) {
      setPinRequest({
        mode: 'verify',
        title: 'Confirmar PIN atual',
        subtitle: 'Digite o PIN atual antes de definir um novo.',
        onSuccess: () => {
          setPinRequest({
            mode: 'setup',
            title: 'Novo PIN Parental',
            subtitle: 'Escolha o novo código de 4 dígitos.',
            onSuccess: (nextPin) => {
              handleSaveParentalPin(nextPin);
              setPinRequest(null);
            },
          });
        },
      });
    } else {
      setPinRequest({
        mode: 'setup',
        onSuccess: (nextPin) => {
          handleSaveParentalPin(nextPin);
          setPinRequest(null);
        },
      });
    }
  };

  const handleClearPinGuarded = () => {
    if (!parentalPin) return;
    setPinRequest({
      mode: 'verify',
      title: 'Remover PIN Parental',
      subtitle: 'Digite o PIN atual para confirmar a remoção.',
      onSuccess: () => {
        handleSaveParentalPin('');
        setPinRequest(null);
      },
    });
  };

  const [seriesReturnToHome, setSeriesReturnToHome] = useState(false);

  const handleOpenSeriesCard = useCallback(
    (seriesItem: SeriesItem) => {
      setSeriesReturnToHome(nav === 'home');
      setPendingOpenSeries(seriesItem);
      navigateTo('series');
    },
    [nav, navigateTo]
  );

  const handleOpenMovieGroupCard = useCallback(
    (movieGroup: GroupedVod) => {
      setPendingOpenMovie(movieGroup);
      navigateTo('movies');
    },
    [navigateTo]
  );

  const handleOpenSingleMovieCard = useCallback(
    (movie: VodItem) => {
      const grouped = filteredCatalog
        ? groupVodItems(filteredCatalog.vodItems, groupDuplicates)
        : [];
      const found =
        grouped.find((g) => g.variants.some((v) => v.item.id === movie.id)) ||
        groupVodItems([movie], false)[0];
      if (found) {
        setPendingOpenMovie(found);
        navigateTo('movies');
      }
    },
    [filteredCatalog, groupDuplicates, navigateTo]
  );

  const canGoBack = nav !== 'home';

  if (playlists.length === 0) {
    return (
      <PlaylistModal
        isWelcome={true}
        onAddXtream={handleAddXtream}
        onAddM3u={handleAddM3u}
        onLoadDemo={handleLoadDemo}
      />
    );
  }

  const activeKidsPortalBg = (() => {
    const id = loadKidsBackdropId();
    return KIDS_BACKDROPS.find((b) => b.id === id) || KIDS_BACKDROPS[0];
  })();

  const kidsPortalOverlay = kidsPortal ? (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 pointer-events-none overflow-hidden ${
        kidsPortal === 'entering' ? 'vistuno-kids-portal-in' : 'vistuno-kids-portal-out'
      }`}
      style={{
        backgroundColor: kidsPortal === 'entering' ? '#0b1230' : 'var(--bg-canvas)',
        backgroundImage: kidsPortal === 'entering' ? activeKidsPortalBg.fallbackGradient : undefined,
      }}
    >
      {kidsPortal === 'entering' ? (
        <>
          {/* Illustrated Kids World softly glowing behind the portal */}
          <img
            src={resolveKidsAssetUrl(activeKidsPortalBg.imagePath)}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 62% at 50% 50%, rgba(11,18,48,0.42) 0%, rgba(11,18,48,0.82) 72%, rgba(8,13,36,0.96) 100%)',
            }}
          />

          {/* Center Logo + Grounded Cast Pedestal (all 6 buddies standing together as a cohesive Pixar cast!) */}
          <div className="relative z-10 flex flex-col items-center gap-5 text-center vistuno-kids-portal-logo-in max-w-4xl w-full">
            <div className="vistuno-kids-bob">
              <VistunoKidsLogo size="lg" />
            </div>

            {/* Cohesive Grounded Character Cast on a Luminous World Stage */}
            <div className="relative flex items-end justify-center pt-2 px-2 w-full" aria-hidden="true">
              {/* Soft glowing stage aura beneath the cast's feet so they look lit by the scene */}
              <div
                className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[92%] sm:w-[78%] h-14 rounded-full blur-2xl opacity-75"
                style={{ background: activeKidsPortalBg.barGradient }}
              />
              <div
                className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-[84%] sm:w-[68%] h-[2px] rounded-full opacity-75"
                style={{ background: activeKidsPortalBg.barGradient }}
              />

              <div className="relative z-10 flex items-end justify-center -space-x-2 sm:-space-x-1 md:space-x-1 pb-2">
                <img
                  src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.characters.owl)}
                  alt=""
                  style={{ animationDelay: '90ms' }}
                  className="vistuno-kids-portal-char hidden sm:block w-16 md:w-20 lg:w-24 h-auto drop-shadow-[0_14px_22px_rgba(0,0,0,0.55)]"
                />
                <img
                  src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.characters.bunny)}
                  alt=""
                  style={{ animationDelay: '150ms' }}
                  className="vistuno-kids-portal-char w-16 sm:w-20 md:w-24 lg:w-26 h-auto drop-shadow-[0_14px_22px_rgba(0,0,0,0.55)]"
                />
                <img
                  src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.characters.fox)}
                  alt=""
                  style={{ animationDelay: '210ms' }}
                  className="vistuno-kids-portal-char w-20 sm:w-24 md:w-28 lg:w-32 h-auto drop-shadow-[0_16px_26px_rgba(0,0,0,0.62)]"
                />
                <img
                  src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.characters.dragon)}
                  alt=""
                  style={{ animationDelay: '260ms' }}
                  className="vistuno-kids-portal-char w-20 sm:w-24 md:w-28 lg:w-32 h-auto drop-shadow-[0_16px_26px_rgba(0,0,0,0.62)]"
                />
                <img
                  src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.characters.doveLamb)}
                  alt=""
                  style={{ animationDelay: '310ms' }}
                  className="vistuno-kids-portal-char w-18 sm:w-22 md:w-26 lg:w-28 h-auto drop-shadow-[0_14px_22px_rgba(0,0,0,0.55)]"
                />
                <img
                  src={resolveKidsAssetUrl(KIDS_CUSTOM_ASSETS.characters.astroBear)}
                  alt=""
                  style={{ animationDelay: '360ms' }}
                  className="vistuno-kids-portal-char hidden sm:block w-16 md:w-20 lg:w-24 h-auto drop-shadow-[0_14px_22px_rgba(0,0,0,0.55)]"
                />
              </div>
            </div>

            <p className="font-display text-sm sm:text-base font-bold tracking-wide text-white/95 drop-shadow">
              Abrindo {activeKidsPortalBg.label}...
            </p>
            <div className="w-52 h-1.5 rounded-full bg-white/15 overflow-hidden shadow-inner">
              <div
                className="w-full h-full rounded-full vistuno-kids-portal-bar-in"
                style={{ background: activeKidsPortalBg.barGradient }}
              />
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-4 text-center vistuno-kids-portal-logo-out">
          <VistunoLogo size="lg" />
          <p className="text-xs sm:text-sm font-semibold text-muted tracking-wide">Voltando ao VISTUNO...</p>
          <div className="w-36 h-1 rounded-full bg-white/10 overflow-hidden">
            <div className="w-full h-full rounded-full bg-accent vistuno-kids-portal-bar-out" />
          </div>
        </div>
      )}
    </div>
  ) : null;

  // STANDALONE FULLSCREEN VISTUNO KIDS APP (Rendered in unified root tree so kidsPortalOverlay NEVER remounts/glitches!)
  const isStandaloneKids = Boolean((nav === 'kids' || kidsLocked) && catalog && filteredCatalog);
  const kidsFavSet = isStandaloneKids ? new Set(kidsFavoriteIds) : null;
  const isTopNav = userPrefs.navLayout === 'top';

  return (
    <>
      {isStandaloneKids && catalog && filteredCatalog && kidsFavSet ? (
        <div className="fixed inset-0 w-full h-full overflow-hidden flex flex-col bg-[#0e1535]">
          <KidsView
            channels={filteredCatalog.liveChannels}
            movies={filteredCatalog.vodItems}
            series={filteredCatalog.seriesItems}
            kidsHistory={kidsHistory}
            groupDuplicates={groupDuplicates}
            parentalPin={parentalPin}
            kidsLocked={kidsLocked}
            isKidsProfile={Boolean(activeProfile?.isKids)}
            onSaveParentalPin={handleSaveParentalPin}
            onSetKidsLocked={handleSetKidsLocked}
            onExitKids={() => {
              triggerKidsTransition('exiting', () => {
                setNav('home');
              });
            }}
            onSwitchProfile={() => {
              triggerKidsTransition('exiting', () => {
                setNav('home');
                setProfileGateDismissable(false);
                setShowProfileGate(true);
              });
            }}
            onPlayChannel={handleKidsPlayChannel}
            onPlayMovie={handleKidsPlayMovie}
            onLoadSeasons={handleLoadSeriesSeasons}
            onPlayEpisode={handleKidsPlayEpisode}
            onPlayHistoryEntry={(entry) =>
              setFullscreenTarget({
                id: entry.id,
                mediaType: entry.mediaType,
                playlistId: entry.playlistId,
                title: entry.title,
                subtitle: entry.subtitle,
                poster: entry.poster,
                streamUrl: entry.streamUrl,
                fallbackUrl: entry.fallbackUrl,
                initialTimeSec: entry.progressSec || 0,
              })
            }
          />

          {fullscreenTarget && (
            <FullscreenPlayerModal
              target={fullscreenTarget}
              liveChannels={[]}
              channelVariants={[]}
              previousChannel={null}
              isFavorite={kidsFavSet.has(fullscreenTarget.id)}
              onToggleFavorite={() => toggleKidsFavorite(fullscreenTarget.id)}
              onProgress={(sec, dur) => updateKidsHistoryProgress(fullscreenTarget.id, sec, dur)}
              onClose={() => setFullscreenTarget(null)}
            />
          )}

          {toast && (
            <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-[12px] bg-[#141c44] border border-white/12 text-xs font-semibold text-white shadow-2xl">
              {toast}
            </div>
          )}
        </div>
      ) : (
        <div
          className={`fixed inset-0 w-full h-full overflow-hidden flex flex-col ${
            isTopNav ? '' : 'md:flex-row'
          } bg-canvas text-ink`}
        >
      {/* MOBILE TOP BAR (< md) — Ultra-clean, compact, zero clutter */}
      <header className="md:hidden shrink-0 pt-safe bg-surface border-b border-white/10 z-30">
        <div className="h-12 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {canGoBack ? (
              <button
                type="button"
                onClick={handleGoBack}
                aria-label="Voltar"
                className="w-8 h-8 rounded-[8px] bg-elevated border border-white/10 text-ink flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ArrowLeft size={16} weight="bold" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Abrir menu"
              className="w-8 h-8 rounded-[8px] text-ink hover:bg-white/5 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <List size={20} weight="bold" />
            </button>

            <div className="min-w-0 pl-0.5">
              {nav === 'home' ? (
                <VistunoLogo size="sm" />
              ) : (
                <p className="font-display text-[14px] font-bold text-ink truncate">{ALL_NAV_LABELS[nav]}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {userPrefs.showClock && (
              <ClockWidget showDate={false} locale={appLocale} compact />
            )}
            <button
              type="button"
              onClick={() => navigateTo('search')}
              aria-label="Buscar"
              className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer shrink-0 ${
                nav === 'search' ? 'bg-accent text-accent-fg' : 'text-ink hover:bg-white/5'
              }`}
            >
              <MagnifyingGlass size={19} weight="regular" />
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileGateDismissable(true);
                setShowProfileGate(true);
              }}
              aria-label={`Trocar perfil (${profileName})`}
              title={`Perfil: ${profileName}`}
              className="rounded-[7px] cursor-pointer shrink-0"
            >
              <ProfileAvatar
                avatarId={activeProfile?.avatarId}
                customImageUrl={activeProfile?.customAvatarDataUrl}
                name={profileName}
                size="xs"
              />
            </button>
          </div>
        </div>
      </header>

      {/* DESKTOP / SMART TV UNIFIED FLOATING DOCK — Auto-shrinks to icons when inactive & expands smoothly on focus/hover */}
      {isTopNav ? (
        <div data-tv-zone="nav" className="hidden md:flex shrink-0 w-full px-4 pt-3 pb-1 z-20 justify-center">
          <header
            data-expanded={nav === 'settings' ? 'true' : undefined}
            className="tv-top-dock mx-auto w-fit max-w-[calc(100vw-2rem)] rounded-[22px] overflow-hidden select-none"
          >
            {/* Primary Top Row */}
            <div className="tv-top-row h-12 px-2.5 flex items-center justify-center">
              <button
                type="button"
                data-focusable="true"
                onClick={() => navigateTo('home')}
                title="VISTUNO — Início"
                className="tv-compact-focus tv-top-item h-9 rounded-[12px] hover:bg-white/5 inline-flex items-center transition cursor-pointer shrink-0"
              >
                <VistunoLogo size="sm" showWordmark={false} />
                <span className="tv-top-label font-display text-sm font-extrabold tracking-[0.08em] text-ink">
                  VISTUNO
                </span>
              </button>

              <nav
                className="flex items-center gap-1 overflow-x-auto no-scrollbar"
                aria-label="Navegação principal"
              >
                {RAIL_PRIMARY_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = nav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-focusable="true"
                      data-tv-active={active ? 'true' : undefined}
                      onClick={() => navigateTo(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      className={`tv-compact-focus tv-top-item relative h-9 rounded-[11px] inline-flex items-center text-xs font-semibold cursor-pointer shrink-0 ${
                        active
                          ? 'text-ink bg-white/[0.07]'
                          : 'text-muted/85 hover:text-ink hover:bg-white/[0.05]'
                      }`}
                    >
                      <Icon size={18} weight={active ? 'fill' : 'regular'} className={`shrink-0 ${active ? 'text-accent' : ''}`} />
                      <span className="tv-top-label">{item.shortLabel}</span>
                      {active && (
                        <span className="absolute bottom-0.5 left-2.5 right-2.5 h-[2.5px] rounded-full bg-accent" />
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-1 shrink-0">
                {parentalConfig.enabled && parentalPin && (
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => {
                      if (parentalUnlocked) {
                        setParentalUnlocked(false);
                        showToast('Controle Parental trancado.');
                      } else {
                        requestParentalUnlock('Desbloquear sessão parental', () => {});
                      }
                    }}
                    title={parentalUnlocked ? 'Sessão parental liberada (clique para trancar)' : 'Controle Parental ativo'}
                    aria-label="Status do Controle Parental"
                    className={`tv-compact-focus w-9 h-9 rounded-[11px] flex items-center justify-center transition cursor-pointer ${
                      parentalUnlocked
                        ? 'text-accent bg-elevated'
                        : 'text-muted hover:text-ink hover:bg-white/[0.05]'
                    }`}
                  >
                    {parentalUnlocked ? <LockOpen size={18} weight="regular" /> : <LockSimple size={18} weight="regular" />}
                  </button>
                )}

                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => {
                    setProfileGateDismissable(true);
                    setShowProfileGate(true);
                  }}
                  title={`Perfil: ${profileName} • Trocar ou editar perfil`}
                  aria-label="Trocar perfil"
                  className="tv-compact-focus w-9 h-9 rounded-[11px] hover:bg-white/[0.05] flex items-center justify-center transition cursor-pointer"
                >
                  <ProfileAvatar
                    avatarId={activeProfile?.avatarId}
                    customImageUrl={activeProfile?.customAvatarDataUrl}
                    name={profileName}
                    size="xs"
                  />
                </button>

                <button
                  type="button"
                  data-focusable="true"
                  data-tv-active={nav === 'settings' ? 'true' : undefined}
                  onClick={() => navigateTo('settings')}
                  title="Configurações"
                  aria-label="Configurações"
                  className={`tv-compact-focus relative w-9 h-9 rounded-[11px] flex items-center justify-center transition cursor-pointer ${
                    nav === 'settings'
                      ? 'bg-elevated text-accent ring-1 ring-accent/35'
                      : 'text-muted hover:text-ink hover:bg-white/[0.05]'
                  }`}
                >
                  <Gear size={19} weight={nav === 'settings' ? 'fill' : 'regular'} />
                </button>
              </div>
            </div>

            {/* Integrated Settings Sub-Menu — Unfolds smoothly FROM INSIDE the main top bar */}
            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                nav === 'settings'
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden">
                <div className="h-11 px-3.5 border-t border-white/[0.08] bg-canvas/30 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {SETTINGS_SUB_ITEMS.map((sub) => {
                      const SubIcon = sub.icon;
                      const active = settingsTab === sub.id;
                      const showDot = sub.id === 'parental' && parentalConfig.enabled;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleSelectSettingsTab(sub.id)}
                          className={`relative h-8 px-3 rounded-[10px] inline-flex items-center gap-2 text-xs font-semibold transition cursor-pointer shrink-0 ${
                            active
                              ? 'bg-elevated text-ink'
                              : 'text-muted hover:text-ink hover:bg-white/[0.05]'
                          }`}
                        >
                          <SubIcon size={15} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />
                          <span className="whitespace-nowrap">{sub.label}</span>
                          {showDot && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                parentalUnlocked ? 'bg-live' : 'bg-accent'
                              }`}
                            />
                          )}
                          {active && (
                            <span className="absolute bottom-0.5 left-3 right-3 h-[2px] rounded-full bg-accent" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="shrink-0 h-7 inline-flex items-center gap-1.5 px-3 rounded-[9px] bg-accent text-accent-fg text-[11px] font-bold hover:brightness-105 transition cursor-pointer"
                  >
                    <Plus size={13} weight="bold" />
                    Nova Lista
                  </button>
                </div>
              </div>
            </div>
          </header>
        </div>
      ) : (
        <aside
          data-tv-zone="nav"
          data-expanded={nav === 'settings' ? 'true' : undefined}
          className="tv-side-shell hidden md:flex shrink-0 my-3 ml-2 rounded-[20px] overflow-hidden z-20 select-none"
        >
          {/* Primary Google TV Expanding Side Navigation Rail (borderless icons when idle, elevated floating drawer on focus/hover!) */}
          <div className="tv-side-rail shrink-0 flex flex-col justify-between py-5 px-2">
            <button
              type="button"
              data-focusable="true"
              onClick={() => navigateTo('home')}
              title="VISTUNO — Início"
              className="tv-compact-focus w-full h-11 px-3 rounded-[12px] hover:bg-white/5 flex items-center justify-center gap-2.5 transition-colors cursor-pointer overflow-hidden"
            >
              <VistunoLogo size="md" showWordmark={false} />
              <span className="tv-rail-label font-display text-[17px] font-bold tracking-[0.06em] text-ink">
                VISTUNO
              </span>
            </button>

            <nav className="flex flex-col gap-1.5 w-full" aria-label="Navegação principal">
              {RAIL_PRIMARY_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    data-tv-active={active ? 'true' : undefined}
                    onClick={() => navigateTo(item.id)}
                    title={item.label}
                    aria-label={item.label}
                    className={`tv-compact-focus w-full h-11 px-3 rounded-[12px] flex items-center gap-3.5 transition-colors cursor-pointer overflow-hidden ${
                      active
                        ? 'text-ink bg-white/[0.07]'
                        : 'text-muted/85 hover:text-ink hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon
                      size={21}
                      weight={active ? 'fill' : 'regular'}
                      className={`shrink-0 ${active ? 'text-accent' : ''}`}
                    />
                    <span className="tv-rail-label text-[14px] font-semibold">
                      {navStrings[item.id] || item.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="flex flex-col gap-1.5 w-full">
              {parentalConfig.enabled && parentalPin && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => {
                    if (parentalUnlocked) {
                      setParentalUnlocked(false);
                      showToast('Controle Parental trancado.');
                    } else {
                      requestParentalUnlock('Desbloquear sessão parental', () => {});
                    }
                  }}
                  title={parentalUnlocked ? 'Sessão parental liberada (clique para trancar)' : 'Controle Parental ativo'}
                  aria-label="Status do Controle Parental"
                  className={`tv-compact-focus w-full h-11 px-3 rounded-[12px] flex items-center gap-3.5 transition-colors cursor-pointer overflow-hidden ${
                    parentalUnlocked
                      ? 'text-accent bg-elevated'
                      : 'text-muted hover:text-ink hover:bg-white/[0.05]'
                  }`}
                >
                  {parentalUnlocked ? (
                    <LockOpen size={20} weight="regular" className="shrink-0" />
                  ) : (
                    <LockSimple size={20} weight="regular" className="shrink-0" />
                  )}
                  <span className="tv-rail-label text-[13px] font-semibold">
                    {parentalUnlocked ? 'Parental aberto' : 'Parental ativo'}
                  </span>
                </button>
              )}

              <button
                type="button"
                data-focusable="true"
                onClick={() => {
                  setProfileGateDismissable(true);
                  setShowProfileGate(true);
                }}
                title={`Perfil: ${profileName} • Trocar ou editar perfil`}
                aria-label="Trocar perfil"
                className="tv-compact-focus w-full h-11 px-2.5 rounded-[12px] text-muted hover:text-ink hover:bg-white/[0.05] flex items-center gap-3 transition-colors cursor-pointer overflow-hidden"
              >
                <ProfileAvatar
                  avatarId={activeProfile?.avatarId}
                  customImageUrl={activeProfile?.customAvatarDataUrl}
                  name={profileName}
                  size="xs"
                />
                <span className="tv-rail-label text-[14px] font-semibold text-ink">{profileName}</span>
              </button>

              <button
                type="button"
                data-focusable="true"
                data-tv-active={nav === 'settings' ? 'true' : undefined}
                onClick={() => navigateTo('settings')}
                title="Configurações"
                aria-label="Configurações"
                className={`tv-compact-focus w-full h-11 px-3 rounded-[12px] flex items-center gap-3.5 transition-colors cursor-pointer overflow-hidden ${
                  nav === 'settings'
                    ? 'bg-elevated text-ink ring-1 ring-accent/45'
                    : 'text-muted hover:text-ink hover:bg-white/[0.05]'
                }`}
              >
                <Gear
                  size={21}
                  weight={nav === 'settings' ? 'fill' : 'regular'}
                  className={`shrink-0 ${nav === 'settings' ? 'text-accent' : ''}`}
                />
                <span className="tv-rail-label text-[14px] font-semibold">{navStrings.settings}</span>
              </button>
            </div>
          </div>

          {/* Integrated Settings Sub-Menu — Unfolds smoothly FROM INSIDE the main vertical bar */}
          <div
            className={`grid transition-[grid-template-columns,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              nav === 'settings'
                ? 'grid-cols-[1fr] opacity-100'
                : 'grid-cols-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden h-full">
              <div className="w-[214px] h-full border-l border-white/[0.08] bg-canvas/25 flex flex-col justify-between py-5 px-2.5">
                <div className="flex flex-col min-h-0 flex-1">
                  <div className="px-2 pb-3.5 mb-2 border-b border-white/[0.08] flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-bold uppercase tracking-[0.08em] text-muted">
                      Configurações
                    </span>
                    <button
                      type="button"
                      onClick={handleGoBack}
                      title="Fechar Configurações"
                      className="w-6 h-6 rounded-[7px] text-muted hover:text-ink hover:bg-white/[0.06] flex items-center justify-center transition cursor-pointer"
                    >
                      <X size={13} weight="bold" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-1">
                    {SETTINGS_SUB_ITEMS.map((sub) => {
                      const SubIcon = sub.icon;
                      const active = settingsTab === sub.id;
                      const showDot = sub.id === 'parental' && parentalConfig.enabled;
                      return (
                        <div key={sub.id} className="relative w-full">
                          {active && (
                            <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-accent" />
                          )}
                          <button
                            type="button"
                            onClick={() => handleSelectSettingsTab(sub.id)}
                            className={`w-full h-9 px-2.5 rounded-[10px] flex items-center gap-2.5 text-left text-xs font-semibold transition cursor-pointer ${
                              active
                                ? 'bg-elevated text-ink'
                                : 'text-muted hover:text-ink hover:bg-white/[0.05]'
                            }`}
                          >
                            <SubIcon size={16} weight={active ? 'fill' : 'regular'} className={active ? 'text-accent' : ''} />
                            <span className="truncate flex-1">{sub.label}</span>
                            {showDot && (
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  parentalUnlocked ? 'bg-live' : 'bg-accent'
                                }`}
                              />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-[10px] bg-accent text-accent-fg text-xs font-bold hover:brightness-105 transition cursor-pointer"
                  >
                    <Plus size={14} weight="bold" />
                    Nova Lista
                  </button>
                </div>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* MINIMALIST LIVE CLOCK (Top-Right — Time always visible, Date optional or revealed on hover) */}
      {userPrefs.showClock && !fullscreenTarget && (
        <div className="hidden md:flex fixed top-3.5 right-5 z-20 pointer-events-auto">
          <ClockWidget showDate={userPrefs.showClockDate} locale={appLocale} />
        </div>
      )}

      {/* MAIN CONTENT VIEWPORT — Smooth selectable transition animation across all views */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 relative overflow-hidden bg-canvas">
        <div
          key={nav}
          className={`flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden ${
            userPrefs.pageTransition === 'zoom'
              ? 'vistuno-trans-zoom'
              : userPrefs.pageTransition === 'fade'
                ? 'vistuno-trans-fade'
                : navDir === 'back'
                  ? 'vistuno-trans-slide-back'
                  : 'vistuno-trans-slide-fwd'
          }`}
        >
        {loadingCatalog && !catalog ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted gap-3 p-6">
            <CircleNotch size={32} weight="bold" className="animate-spin text-accent" />
            <p className="text-sm font-medium text-ink">Carregando catálogo VISTUNO...</p>
          </div>
        ) : nav === 'home' && catalog && filteredCatalog ? (
          <HomeView
            activeProfileId={activeProfileId}
            activePlaylist={activePlaylist}
            vodCategories={filteredCatalog.vodCategories}
            channels={filteredCatalog.liveChannels}
            movies={filteredCatalog.vodItems}
            series={filteredCatalog.seriesItems}
            epgByChannel={catalog.epgByChannel}
            history={history}
            favorites={favoritesSet}
            groupDuplicates={groupDuplicates}
            homePrefs={userPrefs.home}
            metadataSettings={metadataSettings}
            parentalConfig={parentalConfig}
            parentalUnlocked={parentalUnlocked}
            onUpdateHomePrefs={(patch) =>
              updateUserPrefs({ ...userPrefs, home: { ...userPrefs.home, ...patch } })
            }
            onNavigate={navigateTo}
            onPlayChannel={handleOpenLiveFullscreen}
            onPlayMovie={handlePlayMovie}
            onOpenSeries={handleOpenSeriesCard}
            onPlayHistoryEntry={(entry) =>
              setFullscreenTarget({
                id: entry.id,
                mediaType: entry.mediaType,
                playlistId: entry.playlistId,
                title: entry.title,
                subtitle: entry.subtitle,
                poster: entry.poster,
                streamUrl: entry.streamUrl,
                fallbackUrl: entry.fallbackUrl,
                initialTimeSec: entry.progressSec || 0,
              })
            }
            onToggleFavorite={toggleFavorite}
          />
        ) : nav === 'live' && catalog && filteredCatalog ? (
          <LiveTvView
            playlists={playlists}
            activePlaylistId={activePlaylist?.id || ''}
            onSelectPlaylist={(id) => {
              setActivePlaylistId(id);
              saveActivePlaylistId(id);
            }}
            categories={filteredCatalog.liveCategories}
            channels={filteredCatalog.liveChannels}
            epgByChannel={catalog.epgByChannel}
            favorites={favoritesSet}
            historyIds={historyIdsSet}
            groupDuplicates={groupDuplicates}
            onToggleGroupDuplicates={() => {
              setGroupDuplicates((v) => {
                saveGroupDuplicates(!v);
                return !v;
              });
            }}
            prefs={userPrefs.live}
            playerEngine={userPrefs.playerEngine === 'shaka' ? 'shaka' : 'hls_mpegts'}
            bufferMode={userPrefs.playerBufferMode}
            onUpdatePrefs={(patch) =>
              updateUserPrefs({ ...userPrefs, live: { ...userPrefs.live, ...patch } })
            }
            parentalConfig={parentalConfig}
            parentalUnlocked={parentalUnlocked}
            onRequestParentalUnlock={requestParentalUnlock}
            selectedChannel={selectedChannel}
            previousChannel={previousChannel}
            onSelectChannel={handleSelectChannel}
            onOpenFullscreen={handleOpenLiveFullscreen}
            onToggleFavorite={toggleFavorite}
            onAddToMultiview={handleAddToMultiview}
            onRecallPrevious={() => previousChannel && handleSelectChannel(previousChannel)}
            onRequestShortEpg={handleRequestShortEpg}
          />
        ) : nav === 'movies' && filteredCatalog ? (
          <MoviesView
            activePlaylist={activePlaylist}
            metadataSettings={metadataSettings}
            history={history}
            categories={filteredCatalog.vodCategories}
            movies={filteredCatalog.vodItems}
            groupDuplicates={groupDuplicates}
            onToggleGroupDuplicates={() => {
              setGroupDuplicates((v) => {
                saveGroupDuplicates(!v);
                return !v;
              });
            }}
            prefs={userPrefs.movies}
            onUpdatePrefs={(patch) =>
              updateUserPrefs({ ...userPrefs, movies: { ...userPrefs.movies, ...patch } })
            }
            parentalConfig={parentalConfig}
            parentalUnlocked={parentalUnlocked}
            onRequestParentalUnlock={requestParentalUnlock}
            favorites={favoritesSet}
            onToggleFavorite={toggleFavorite}
            onPlayMovie={handlePlayMovie}
            initialMovie={pendingOpenMovie}
            onConsumedInitialMovie={() => setPendingOpenMovie(null)}
          />
        ) : nav === 'series' && filteredCatalog ? (
          <SeriesView
            history={history}
            categories={filteredCatalog.seriesCategories}
            series={filteredCatalog.seriesItems}
            prefs={userPrefs.series}
            onUpdatePrefs={(patch) =>
              updateUserPrefs({ ...userPrefs, series: { ...userPrefs.series, ...patch } })
            }
            parentalConfig={parentalConfig}
            parentalUnlocked={parentalUnlocked}
            onRequestParentalUnlock={requestParentalUnlock}
            favorites={favoritesSet}
            onToggleFavorite={toggleFavorite}
            onLoadSeasons={handleLoadSeriesSeasons}
            onPlayEpisode={handlePlayEpisode}
            initialSeries={pendingOpenSeries}
            onConsumedInitialSeries={() => setPendingOpenSeries(null)}
            onBackFromInitial={
              seriesReturnToHome
                ? () => {
                    setSeriesReturnToHome(false);
                    navigateTo('home');
                  }
                : undefined
            }
          />
        ) : nav === 'multiview' && filteredCatalog ? (
          <MultiviewScreen
            channels={filteredCatalog.liveChannels}
            slots={multiviewSlots}
            onUpdateSlot={(slotId, ch) =>
              setMultiviewSlots((prev) => prev.map((s) => (s.slotId === slotId ? { ...s, channel: ch } : s)))
            }
            onAddSlot={() =>
              setMultiviewSlots((prev) => {
                if (prev.length >= 4) return prev;
                const nextId = Math.max(0, ...prev.map((s) => s.slotId)) + 1;
                return [...prev, { slotId: nextId, channel: null }];
              })
            }
            onRemoveSlot={(slotId) =>
              setMultiviewSlots((prev) => (prev.length > 1 ? prev.filter((s) => s.slotId !== slotId) : prev))
            }
            onOpenFullscreen={handleOpenLiveFullscreen}
          />
        ) : nav === 'search' && filteredCatalog ? (
          <SearchView
            profileId={activeProfileId}
            channels={filteredCatalog.liveChannels}
            movies={filteredCatalog.vodItems}
            series={filteredCatalog.seriesItems}
            epgByChannel={catalog?.epgByChannel}
            groupDuplicates={groupDuplicates}
            onPlayChannel={handleOpenLiveFullscreen}
            onOpenMovie={handleOpenMovieGroupCard}
            onOpenSeries={handleOpenSeriesCard}
          />
        ) : nav === 'mylist' && filteredCatalog ? (
          <MyListView
            channels={filteredCatalog.liveChannels}
            movies={filteredCatalog.vodItems}
            series={filteredCatalog.seriesItems}
            favorites={favoritesSet}
            history={history}
            onPlayChannel={handleOpenLiveFullscreen}
            onOpenMovie={handleOpenSingleMovieCard}
            onOpenSeries={handleOpenSeriesCard}
            onPlayHistoryEntry={(entry) =>
              setFullscreenTarget({
                id: entry.id,
                mediaType: entry.mediaType,
                playlistId: entry.playlistId,
                title: entry.title,
                subtitle: entry.subtitle,
                poster: entry.poster,
                streamUrl: entry.streamUrl,
                fallbackUrl: entry.fallbackUrl,
                initialTimeSec: entry.progressSec || 0,
              })
            }
            onToggleFavorite={toggleFavorite}
            onClearHistory={() => {
              setHistory([]);
              saveHistory([], activeProfileId);
              showToast('Histórico limpo.');
            }}
          />
        ) : (
          <SettingsView
            activeTab={settingsTab}
            tabDirection={settingsDir}
            onSelectTab={handleSelectSettingsTab}
            appLocale={appLocale}
            onChangeAppLocale={handleChangeAppLocale}
            accountSnapshot={accountSnapshot}
            onAccountSnapshotChanged={setAccountSnapshot}
            onOpenAuthModal={() => openFreeAccountModal()}
            playlists={playlists}
            activePlaylistId={activePlaylist?.id || null}
            syncingId={syncingId}
            accent={accent}
            customPalette={customPalette}
            groupDuplicates={groupDuplicates}
            activeProfile={activeProfile}
            profilesCount={profiles.length}
            profileName={profileName}
            hasParentalPin={Boolean(parentalPin)}
            parentalConfig={parentalConfig}
            parentalUnlocked={parentalUnlocked}
            hiddenByParentalCount={filteredCatalog?.hiddenCount || 0}
            liveCategories={catalog?.liveCategories || []}
            vodCategories={catalog?.vodCategories || []}
            seriesCategories={catalog?.seriesCategories || []}
            userPrefs={userPrefs}
            metadataSettings={metadataSettings}
            onUpdateUserPrefs={updateUserPrefs}
            onUpdateMetadataSettings={updateMetadataSettings}
            onUpdateParentalConfig={updateParentalConfig}
            onSetupOrChangePin={handleSetupOrChangePin}
            onClearParentalPin={handleClearPinGuarded}
            onToggleParentalSessionLock={() => {
              if (parentalUnlocked) {
                setParentalUnlocked(false);
                showToast('Sessão parental trancada.');
              } else {
                requestParentalUnlock('Desbloquear sessão parental', () => {});
              }
            }}
            onChangeProfileName={handleSaveProfileName}
            onOpenProfileSwitcher={() => {
              setProfileGateDismissable(true);
              setShowProfileGate(true);
            }}
            onOpenKidsMode={() => navigateTo('kids')}
            onChangeAccent={(nextTheme) => {
              setAccent(nextTheme);
            }}
            onUpdateCustomPalette={(patch) => {
              const base = resolveActivePalette(accent, customPalette);
              setCustomPalette({ ...base, ...patch });
              setAccent('custom');
            }}
            onResetCustomPalette={() => {
              setCustomPalette(null);
              if (accent === 'custom') setAccent('vistuno');
              showToast('Tema personalizado removido.');
            }}
            onToggleGroupDuplicates={() => {
              setGroupDuplicates((v) => {
                saveGroupDuplicates(!v);
                return !v;
              });
            }}
            onSelectPlaylist={(id) => {
              setActivePlaylistId(id);
              saveActivePlaylistId(id);
              navigateTo('home');
            }}
            onEditPlaylist={(pl) => setEditingPlaylist(pl)}
            onRefreshPlaylist={syncPlaylistSource}
            onDeletePlaylist={handleDeletePlaylist}
            onOpenAddModal={() => {
              if (playlists.length >= entitlements.maxPlaylists) {
                openFreeAccountModal(
                  'No modo visitante/limitado você pode manter 1 lista ativa. Crie sua conta gratuita (5 dias) para listas ilimitadas.'
                );
                return;
              }
              setShowAddModal(true);
            }}
            onBack={handleGoBack}
          />
        )}
        </div>
      </main>

      {/* MOBILE SLIDE-OUT DRAWER (< md) */}
      {mobileDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/75 flex"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[82vw] h-full bg-surface border-r border-white/10 flex flex-col justify-between pt-safe pb-safe shadow-2xl"
          >
            <div className="flex flex-col min-h-0 flex-1">
              <div className="px-4 py-4 border-b border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <VistunoLogo size="sm" />
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Fechar menu"
                    className="w-9 h-9 rounded-[8px] bg-elevated text-ink flex items-center justify-center cursor-pointer"
                  >
                    <X size={18} weight="bold" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    setProfileGateDismissable(true);
                    setShowProfileGate(true);
                  }}
                  className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-[10px] bg-canvas border border-white/10 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProfileAvatar
                      avatarId={activeProfile?.avatarId}
                      customImageUrl={activeProfile?.customAvatarDataUrl}
                      name={profileName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink truncate">{profileName}</p>
                      <p className="text-[10px] text-muted">{profiles.length}/{MAX_PROFILES} perfis</p>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-[6px] bg-elevated text-[10px] font-semibold text-accent shrink-0">
                    Trocar
                  </span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {[...RAIL_PRIMARY_ITEMS, { id: 'settings' as NavSection, label: 'Configurações', shortLabel: 'Ajustes', icon: Gear }].map(
                  (item) => {
                    const Icon = item.icon;
                    const active = nav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[8px] text-sm font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-elevated text-ink border-l-2 border-accent'
                            : 'text-muted hover:text-ink hover:bg-white/5'
                        }`}
                      >
                        <Icon size={20} weight={active ? 'fill' : 'regular'} className="shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  setShowAddModal(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-[8px] bg-accent text-accent-fg text-sm font-bold cursor-pointer"
              >
                <Plus size={17} weight="bold" />
                <span>Nova Lista</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MOBILE BOTTOM NAVIGATION (< md) */}
      <nav className="md:hidden shrink-0 bg-surface border-t border-white/10 pb-safe z-30">
        <div className="grid grid-cols-5 px-1.5 pt-1.5 pb-1">
          {MOBILE_BOTTOM_NAV.map((id) => {
            const item = RAIL_PRIMARY_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = nav === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id)}
                className={`flex flex-col items-center justify-center gap-1 py-1 rounded-[8px] transition cursor-pointer ${
                  active ? 'text-accent' : 'text-muted'
                }`}
              >
                <Icon size={21} weight={active ? 'fill' : 'regular'} />
                <span className={`text-[10px] leading-none ${active ? 'font-bold text-ink' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Add / Edit Playlist Modal */}
      {(showAddModal || editingPlaylist) && (
        <PlaylistModal
          key={editingPlaylist ? `edit-${editingPlaylist.id}` : 'create-new'}
          editingPlaylist={editingPlaylist}
          onClose={() => {
            setShowAddModal(false);
            setEditingPlaylist(null);
          }}
          onAddXtream={handleAddXtream}
          onAddM3u={handleAddM3u}
          onUpdatePlaylist={handleUpdatePlaylist}
          onLoadDemo={handleLoadDemo}
        />
      )}

      {/* Netflix-style "Quem está assistindo?" Profile Switcher Overlay */}
      {showProfileGate && (
        <ProfileSelectorOverlay
          profiles={profiles}
          activeProfileId={activeProfileId}
          canDismiss={profileGateDismissable}
          onSelectProfile={handleSelectProfileFromGate}
          onCreateProfile={handleCreateProfile}
          onUpdateProfile={handleUpdateProfile}
          onDeleteProfile={handleDeleteProfile}
          onOpenAddPlaylist={() => {
            setShowProfileGate(false);
            setShowAddModal(true);
          }}
          onClose={() => setShowProfileGate(false)}
        />
      )}

      {/* Global Parental Control / Profile PIN Prompt */}
      {pinRequest && (
        <ParentalPinModal
          mode={pinRequest.mode}
          title={pinRequest.title}
          subtitle={pinRequest.subtitle}
          expectedPin={pinRequest.expectedPin ?? parentalPin}
          onSuccess={pinRequest.onSuccess}
          onCancel={() => setPinRequest(null)}
        />
      )}

      {/* Fullscreen Cinema / Live Player Overlay */}
      {fullscreenTarget && (
        <FullscreenPlayerModal
          target={fullscreenTarget}
          liveChannels={filteredCatalog?.liveChannels}
          channelVariants={fullscreenTarget.mediaType === 'live' ? fullscreenVariants : []}
          previousChannel={previousChannel}
          bufferMode={userPrefs.playerBufferMode}
          onChangeBufferMode={(playerBufferMode) =>
            updateUserPrefs({ ...userPrefs, playerBufferMode })
          }
          playerEngine={userPrefs.playerEngine}
          onChangePlayerEngine={(playerEngine) =>
            updateUserPrefs({ ...userPrefs, playerEngine })
          }
          isFavorite={favoritesSet.has(fullscreenTarget.id)}
          onToggleFavorite={() => toggleFavorite(fullscreenTarget.id)}
          onSwitchChannel={(ch) => handleOpenLiveFullscreen(ch)}
          onRecallPrevious={() => previousChannel && handleOpenLiveFullscreen(previousChannel)}
          onProgress={(sec, dur) => updateHistoryProgress(fullscreenTarget.id, sec, dur)}
          onClose={() => setFullscreenTarget(null)}
        />
      )}

      {/* Universal Press-and-Hold / Context Menu Quick Actions Sheet */}
      {contextMenuPayload && (
        <TvContextMenuModal
          payload={contextMenuPayload}
          isFavorite={favoritesSet.has(contextMenuPayload.id)}
          isInHistory={Boolean(
            contextMenuPayload.historyId ||
              history.some((h) => h.id === contextMenuPayload.id)
          )}
          onPlay={() => {
            if (contextMenuPayload.kind === 'live' && contextMenuPayload.liveChannel) {
              handleOpenLiveFullscreen(contextMenuPayload.liveChannel);
            } else if (contextMenuPayload.kind === 'series' && contextMenuPayload.seriesItem) {
              setPendingOpenSeries(contextMenuPayload.seriesItem);
              navigateTo('series');
            } else if (contextMenuPayload.kind === 'movie' && contextMenuPayload.movieGroup) {
              const first = contextMenuPayload.movieGroup.variants[0];
              if (first) handlePlayMovie(first.item, first.label);
            } else {
              const entry = history.find((h) => h.id === contextMenuPayload.id);
              if (entry) {
                setFullscreenTarget({
                  id: entry.id,
                  mediaType: entry.mediaType,
                  playlistId: entry.playlistId,
                  title: entry.title,
                  subtitle: entry.subtitle,
                  poster: entry.poster,
                  streamUrl: entry.streamUrl,
                  fallbackUrl: entry.fallbackUrl,
                  initialTimeSec: entry.progressSec || 0,
                });
              } else if (contextMenuPayload.onOpenDetails) {
                contextMenuPayload.onOpenDetails();
              }
            }
          }}
          onOpenDetails={contextMenuPayload.onOpenDetails}
          onToggleFavorite={() => {
            toggleFavorite(contextMenuPayload.id);
            showToast(
              favoritesSet.has(contextMenuPayload.id)
                ? 'Removido dos Favoritos.'
                : 'Adicionado aos Favoritos!'
            );
          }}
          onAddToMultiview={
            contextMenuPayload.kind === 'live' && contextMenuPayload.liveChannel
              ? () => handleAddToMultiview(contextMenuPayload.liveChannel!)
              : undefined
          }
          onRemoveFromHistory={() => {
            const targetHistId = contextMenuPayload.historyId || contextMenuPayload.id;
            setHistory((prev) => {
              const next = prev.filter((h) => h.id !== targetHistId);
              saveHistory(next, activeProfileId);
              return next;
            });
            showToast('Removido de Continuar Assistindo.');
          }}
          onClose={() => setContextMenuPayload(null)}
        />
      )}

      {/* Compact Press-and-Hold OK / Enter Bar Anchored Directly on the Held Card */}
      {holdProgress.active && (
        <div
          aria-live="polite"
          style={
            holdProgress.rect
              ? {
                  left: `${Math.max(12, Math.min(window.innerWidth - 180, holdProgress.rect.left + holdProgress.rect.width / 2 - 84))}px`,
                  top: `${Math.max(12, Math.min(window.innerHeight - 48, holdProgress.rect.bottom - 30))}px`,
                }
              : undefined
          }
          className={`fixed z-[90] pointer-events-none w-[168px] px-2.5 py-1.5 rounded-full bg-canvas/95 backdrop-blur-md border border-accent/60 shadow-[0_10px_28px_rgba(0,0,0,0.75)] flex flex-col gap-1 ${
            holdProgress.rect ? '' : 'bottom-20 md:bottom-8 left-1/2 -translate-x-1/2'
          }`}
        >
          <span className="text-[10px] font-bold text-ink text-center leading-none">
            Segurando OK...
          </span>
          <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
            <div
              key={`hold-${holdProgress.durationMs}-${holdProgress.rect?.left || 0}`}
              className="h-full rounded-full bg-accent vistuno-hold-bar-fill"
              style={{ animationDuration: `${holdProgress.durationMs}ms` }}
            />
          </div>
        </div>
      )}

      {/* Clean Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-6 z-50 px-4 py-2.5 rounded-[8px] bg-surface border border-white/15 text-xs font-semibold text-ink shadow-2xl whitespace-nowrap max-w-[90vw] truncate">
          {toast}
        </div>
      )}
    </div>
      )}

      {/* Mandatory Terms of Use & Optional Free Account (5-Day Trial / 2FA) Modal */}
      {onboardingModal && (
        <ComplianceOnboardingModal
          locale={appLocale}
          onChangeLocale={handleChangeAppLocale}
          initialStep={onboardingModal}
          canDismiss={onboardingDismissable}
          onComplete={(snap) => {
            if (snap) setAccountSnapshot(snap);
            setOnboardingModal(null);
            setOnboardingDismissable(false);
          }}
          onDismiss={() => {
            setOnboardingModal(null);
            setOnboardingDismissable(false);
          }}
        />
      )}

      {/* Persistent Root-Level Kids Portal Overlay — NEVER remounts during nav switch (100% glitch-free!) */}
      {kidsPortalOverlay}
    </>
  );
}
