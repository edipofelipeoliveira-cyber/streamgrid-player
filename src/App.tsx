import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkSimple,
  CircleNotch,
  FilmSlate,
  Gear,
  House,
  List,
  LockOpen,
  LockSimple,
  MagnifyingGlass,
  MonitorPlay,
  Plus,
  Smiley,
  SquaresFour,
  Television,
  UserCircle,
  X,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import {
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
  type VodItem,
  type WatchHistoryEntry,
  type XtreamConfig,
} from './types/media';
import {
  deleteCatalogCache,
  loadAccent,
  loadActivePlaylistId,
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
  loadProfileName,
  loadUserPreferences,
  saveAccent,
  saveActivePlaylistId,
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
  saveProfileName,
  saveUserPreferences,
} from './services/storage';
import { buildDemoCatalog, createDemoPlaylistSource, DEMO_PLAYLIST_ID } from './services/demoCatalog';
import { fetchM3uCatalog } from './services/m3uParser';
import { fetchXtreamCatalog, fetchXtreamSeriesEpisodes, fetchXtreamShortEpg } from './services/xtreamClient';
import { applyParentalFilter } from './utils/parental';
import { applyThemeToDocument } from './utils/themeEngine';
import { groupVodItems } from './utils/dedupe';
import { VistunoLogo } from './components/VistunoLogo';
import { PlaylistModal } from './components/PlaylistModal';
import { ParentalPinModal } from './components/ParentalPinModal';
import { HomeView } from './components/HomeView';
import { LiveTvView } from './components/LiveTvView';
import { MoviesView } from './components/MoviesView';
import { SeriesView } from './components/SeriesView';
import { KidsView } from './components/KidsView';
import { MultiviewScreen } from './components/MultiviewScreen';
import { SearchView } from './components/SearchView';
import { MyListView } from './components/MyListView';
import { SettingsView } from './components/SettingsView';
import { FullscreenPlayerModal } from './components/FullscreenPlayerModal';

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

const MOBILE_BOTTOM_NAV: NavSection[] = ['home', 'live', 'movies', 'series', 'kids'];

interface PendingPinRequest {
  mode: 'verify' | 'setup';
  title?: string;
  subtitle?: string;
  onSuccess: (pin: string) => void;
}

export default function App() {
  const [playlists, setPlaylists] = useState<PlaylistSource[]>(() => loadPlaylists());
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(() => loadActivePlaylistId());
  const [catalog, setCatalog] = useState<PlaylistCatalog | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [kidsLocked, setKidsLockedState] = useState<boolean>(() => loadKidsLocked());
  const [parentalPin, setParentalPinState] = useState<string>(() => loadParentalPin());
  const [parentalConfig, setParentalConfigState] = useState<ParentalConfig>(() => loadParentalConfig());
  const [parentalUnlocked, setParentalUnlocked] = useState<boolean>(false);
  const [pinRequest, setPinRequest] = useState<PendingPinRequest | null>(null);

  const [profileName, setProfileNameState] = useState<string>(() => loadProfileName());
  const [userPrefs, setUserPrefsState] = useState<UserPreferences>(() => loadUserPreferences());
  const [metadataSettings, setMetadataSettingsState] = useState<MetadataSettings>(() => loadMetadataSettings());

  const [nav, setNav] = useState<NavSection>(() => (loadKidsLocked() ? 'kids' : 'home'));
  const [navHistory, setNavHistory] = useState<NavSection[]>([]);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const [accent, setAccent] = useState<AccentId>(() => loadAccent());
  const [customPalette, setCustomPalette] = useState<Partial<CustomThemePalette> | null>(() => loadCustomPalette());
  const [groupDuplicates, setGroupDuplicates] = useState<boolean>(() => loadGroupDuplicates());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavorites());
  const [history, setHistory] = useState<WatchHistoryEntry[]>(() => loadHistory());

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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const updateUserPrefs = useCallback((next: UserPreferences) => {
    setUserPrefsState(next);
    saveUserPreferences(next);
  }, []);

  const updateMetadataSettings = useCallback((patch: Partial<MetadataSettings>) => {
    setMetadataSettingsState((prev) => {
      const next = { ...prev, ...patch };
      saveMetadataSettings(next);
      return next;
    });
  }, []);

  const updateParentalConfig = useCallback((patch: Partial<ParentalConfig>) => {
    setParentalConfigState((prev) => {
      const next = { ...prev, ...patch };
      saveParentalConfig(next);
      return next;
    });
  }, []);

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
      saveKidsLocked(locked);
      if (locked) {
        setNav('kids');
        setNavHistory([]);
        setMobileDrawerOpen(false);
        showToast('Modo Infantil travado com PIN.');
      } else {
        showToast('Trava Infantil desativada.');
      }
    },
    [showToast]
  );

  const handleSaveProfileName = useCallback((name: string) => {
    const clean = name.trim() || 'Perfil Principal';
    setProfileNameState(clean);
    saveProfileName(clean);
  }, []);

  const navigateTo = useCallback(
    (next: NavSection) => {
      if (kidsLocked && next !== 'kids') return;
      setMobileDrawerOpen(false);
      if (next === nav) return;

      if (
        next === 'settings' &&
        parentalConfig.enabled &&
        parentalConfig.protectSettings &&
        parentalPin &&
        !parentalUnlocked
      ) {
        requestParentalUnlock('Digite o PIN para abrir Configurações', () => {
          setNavHistory((prev) => [...prev.slice(-15), nav]);
          setNav('settings');
        });
        return;
      }

      setNavHistory((prev) => [...prev.slice(-15), nav]);
      setNav(next);
      try {
        window.history.pushState({ nav: next }, '');
      } catch {
        // ignore
      }
    },
    [nav, kidsLocked, parentalConfig, parentalPin, parentalUnlocked, requestParentalUnlock]
  );

  const handleGoBack = useCallback(() => {
    if (pinRequest) {
      setPinRequest(null);
      return;
    }
    if (fullscreenTarget) {
      setFullscreenTarget(null);
      return;
    }
    if (showAddModal) {
      setShowAddModal(false);
      return;
    }
    if (mobileDrawerOpen) {
      setMobileDrawerOpen(false);
      return;
    }
    if (kidsLocked) return;
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavHistory((h) => h.slice(0, -1));
      setNav(prev);
      return;
    }
    if (nav !== 'home') {
      setNav('home');
    }
  }, [pinRequest, fullscreenTarget, showAddModal, mobileDrawerOpen, kidsLocked, navHistory, nav]);

  useEffect(() => {
    const onPopState = () => handleGoBack();
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleGoBack]);

  useEffect(() => {
    const validTheme = SKELETON_THEMES.some((t) => t.id === accent) ? accent : 'vistuno';
    applyThemeToDocument(validTheme, customPalette);
    saveAccent(validTheme);
    saveCustomPalette(customPalette);
  }, [accent, customPalette]);

  // Single active [data-focused="true"] contract + Keyboard / D-Pad navigation per DESIGN.md
  useEffect(() => {
    const clearFocused = () => {
      document.querySelectorAll('[data-focused="true"]').forEach((el) => {
        el.removeAttribute('data-focused');
      });
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      clearFocused();
      if (target && target.hasAttribute('data-focusable')) {
        target.setAttribute('data-focused', 'true');
      }
    };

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
      } else if (['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        const focusables = Array.from(document.querySelectorAll<HTMLElement>('[data-focusable="true"]')).filter(
          (el) => el.offsetParent !== null
        );
        if (focusables.length === 0) return;
        const activeEl = document.activeElement as HTMLElement | null;
        const idx = activeEl ? focusables.indexOf(activeEl) : -1;
        if (idx === -1) {
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            focusables[0].focus();
            focusables[0].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
          }
          return;
        }
        e.preventDefault();
        const currRect = activeEl!.getBoundingClientRect();
        const cx = currRect.left + currRect.width / 2;
        const cy = currRect.top + currRect.height / 2;

        let best: HTMLElement | null = null;
        let bestScore = Infinity;

        for (const cand of focusables) {
          if (cand === activeEl) continue;
          const r = cand.getBoundingClientRect();
          const tx = r.left + r.width / 2;
          const ty = r.top + r.height / 2;
          const dx = tx - cx;
          const dy = ty - cy;

          if (e.key === 'ArrowRight' && dx <= 10) continue;
          if (e.key === 'ArrowLeft' && dx >= -10) continue;
          if (e.key === 'ArrowDown' && dy <= 10) continue;
          if (e.key === 'ArrowUp' && dy >= -10) continue;

          const primary = e.key === 'ArrowRight' || e.key === 'ArrowLeft' ? Math.abs(dx) : Math.abs(dy);
          const secondary = e.key === 'ArrowRight' || e.key === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
          const score = primary + secondary * 2.4;
          if (score < bestScore) {
            bestScore = score;
            best = cand;
          }
        }

        if (best) {
          best.focus();
          best.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      }
    };

    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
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
          const demoCat = buildDemoCatalog();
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

  const recordHistory = useCallback((entry: Omit<WatchHistoryEntry, 'watchedAt'>) => {
    setHistory((prev) => {
      const next: WatchHistoryEntry[] = [
        { ...entry, watchedAt: Date.now() },
        ...prev.filter((item) => item.id !== entry.id),
      ].slice(0, 60);
      saveHistory(next);
      return next;
    });
  }, []);

  const updateHistoryProgress = useCallback((id: string, progressSec: number, durationSec: number) => {
    if (progressSec < 3 || durationSec < 10) return;
    setHistory((prev) => {
      const idx = prev.findIndex((h) => h.id === id);
      if (idx === -1) return prev;
      const updated = [...prev];
      updated[idx] = { ...updated[idx], progressSec, durationSec };
      saveHistory(updated);
      return updated;
    });
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
      saveFavorites(next);
      return next;
    });
  }, []);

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
        nextCatalog = buildDemoCatalog();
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

  const handleLoadDemo = async () => {
    const demoCat = buildDemoCatalog();
    const existing = playlists.find((p) => p.id === DEMO_PLAYLIST_ID);
    const source = existing || createDemoPlaylistSource();
    const nextList = existing ? playlists : [source, ...playlists];
    await saveCatalogCache(demoCat);
    persistPlaylists(nextList, DEMO_PLAYLIST_ID);
    setCatalog(demoCat);
    setSelectedChannel(demoCat.liveChannels[0] || null);
    setNav('home');
    showToast('Catálogo demonstração carregado.');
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

  const handleOpenLiveFullscreen = (ch: LiveChannel, variants?: GroupedLiveVariant[]) => {
    handleSelectChannel(ch);
    if (variants) setFullscreenVariants(variants);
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

  const handlePlayMovie = (movie: VodItem, variantLabel?: string) => {
    const saved = history.find((h) => h.id === movie.id);
    recordHistory({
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

  const handleRequestShortEpg = async (ch: LiveChannel) => {
    if (!activePlaylist || activePlaylist.type !== 'xtream' || !activePlaylist.xtream) return;
    const programs = await fetchXtreamShortEpg(activePlaylist.xtream, ch.id);
    if (programs.length > 0) {
      setCatalog((prev) =>
        prev
          ? {
              ...prev,
              epgByChannel: {
                ...prev.epgByChannel,
                [ch.epgChannelId || ch.id]: programs,
              },
            }
          : prev
      );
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

  const handleOpenSeriesCard = useCallback(
    (seriesItem: SeriesItem) => {
      setPendingOpenSeries(seriesItem);
      navigateTo('series');
    },
    [navigateTo]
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

  // ISOLATED KIDS LOCKED MODE
  if (kidsLocked && catalog) {
    return (
      <div className="fixed inset-0 w-full h-full overflow-hidden flex flex-col bg-canvas">
        <KidsView
          liveCategories={catalog.liveCategories}
          vodCategories={catalog.vodCategories}
          seriesCategories={catalog.seriesCategories}
          channels={catalog.liveChannels}
          movies={catalog.vodItems}
          series={catalog.seriesItems}
          groupDuplicates={groupDuplicates}
          parentalPin={parentalPin}
          kidsLocked={true}
          onSaveParentalPin={handleSaveParentalPin}
          onSetKidsLocked={handleSetKidsLocked}
          onExitKids={() => setNav('home')}
          onPlayChannel={handleOpenLiveFullscreen}
          onPlayMovie={handlePlayMovie}
          onOpenSeriesItem={() => {}}
        />

        {fullscreenTarget && (
          <FullscreenPlayerModal
            target={fullscreenTarget}
            liveChannels={[]}
            channelVariants={[]}
            previousChannel={null}
            isFavorite={favoritesSet.has(fullscreenTarget.id)}
            onToggleFavorite={() => toggleFavorite(fullscreenTarget.id)}
            onProgress={(sec, dur) => updateHistoryProgress(fullscreenTarget.id, sec, dur)}
            onClose={() => setFullscreenTarget(null)}
          />
        )}

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-[8px] bg-surface border border-white/10 text-xs font-semibold text-ink shadow-2xl">
            {toast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden flex flex-col md:flex-row bg-canvas text-ink">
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
        </div>
      </header>

      {/* DESKTOP / SMART TV COLLAPSED NARROW RAIL (76px–80px) — Exact DESIGN.md & Reference Mockup */}
      <aside className="hidden md:flex w-[80px] shrink-0 bg-surface border-r border-white/10 flex-col items-center justify-between py-6 z-20 select-none">
        {/* Top: Isolated V Symbol only */}
        <button
          type="button"
          onClick={() => navigateTo('home')}
          title="VISTUNO — Início"
          className="p-2 rounded-[10px] hover:bg-white/5 transition cursor-pointer"
        >
          <VistunoLogo size="md" showWordmark={false} />
        </button>

        {/* Center: Clean Monochrome Icons with 3.5px left #25DCC3 active indicator */}
        <nav className="flex flex-col items-center gap-2 w-full" aria-label="Navegação principal">
          {RAIL_PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <div key={item.id} className="relative w-full flex items-center justify-center">
                {active && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3.5px] h-7 rounded-r-full bg-accent" />
                )}
                <button
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  className={`w-11 h-11 rounded-[10px] flex items-center justify-center transition cursor-pointer ${
                    active
                      ? 'bg-elevated text-ink'
                      : 'text-muted hover:text-ink hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon size={22} weight={active ? 'fill' : 'regular'} />
                </button>
              </div>
            );
          })}
        </nav>

        {/* Bottom: Parental Session Status, Profile & Settings */}
        <div className="flex flex-col items-center gap-2 w-full">
          {parentalConfig.enabled && parentalPin && (
            <button
              type="button"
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
              className={`w-11 h-11 rounded-[10px] flex items-center justify-center transition cursor-pointer ${
                parentalUnlocked
                  ? 'text-accent bg-elevated'
                  : 'text-muted hover:text-ink hover:bg-white/[0.05]'
              }`}
            >
              {parentalUnlocked ? <LockOpen size={20} weight="regular" /> : <LockSimple size={20} weight="regular" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            title={`${profileName} • Adicionar playlist`}
            aria-label="Perfil e playlists"
            className="w-11 h-11 rounded-[10px] text-muted hover:text-ink hover:bg-white/[0.05] flex items-center justify-center transition cursor-pointer"
          >
            <UserCircle size={22} weight="regular" />
          </button>

          <div className="relative w-full flex items-center justify-center">
            {nav === 'settings' && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3.5px] h-7 rounded-r-full bg-accent" />
            )}
            <button
              type="button"
              onClick={() => navigateTo('settings')}
              title="Configurações"
              aria-label="Configurações"
              className={`w-11 h-11 rounded-[10px] flex items-center justify-center transition cursor-pointer ${
                nav === 'settings'
                  ? 'bg-elevated text-ink'
                  : 'text-muted hover:text-ink hover:bg-white/[0.05]'
              }`}
            >
              <Gear size={22} weight={nav === 'settings' ? 'fill' : 'regular'} />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT VIEWPORT */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 relative overflow-hidden bg-canvas">
        {loadingCatalog && !catalog ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted gap-3 p-6">
            <CircleNotch size={32} weight="bold" className="animate-spin text-accent" />
            <p className="text-sm font-medium text-ink">Carregando catálogo VISTUNO...</p>
          </div>
        ) : nav === 'home' && catalog && filteredCatalog ? (
          <HomeView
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
          />
        ) : nav === 'kids' && catalog ? (
          <KidsView
            liveCategories={catalog.liveCategories}
            vodCategories={catalog.vodCategories}
            seriesCategories={catalog.seriesCategories}
            channels={catalog.liveChannels}
            movies={catalog.vodItems}
            series={catalog.seriesItems}
            groupDuplicates={groupDuplicates}
            parentalPin={parentalPin}
            kidsLocked={false}
            onSaveParentalPin={handleSaveParentalPin}
            onSetKidsLocked={handleSetKidsLocked}
            onExitKids={() => navigateTo('home')}
            onPlayChannel={handleOpenLiveFullscreen}
            onPlayMovie={handlePlayMovie}
            onOpenSeriesItem={handleOpenSeriesCard}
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
              saveHistory([]);
              showToast('Histórico limpo.');
            }}
          />
        ) : (
          <SettingsView
            playlists={playlists}
            activePlaylistId={activePlaylist?.id || null}
            syncingId={syncingId}
            accent={accent}
            customPalette={customPalette}
            groupDuplicates={groupDuplicates}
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
            onOpenKidsMode={() => navigateTo('kids')}
            onChangeAccent={(nextTheme) => {
              setAccent(nextTheme);
              setCustomPalette(null);
            }}
            onUpdateCustomPalette={(patch) => {
              setCustomPalette((prev) => ({ ...(prev || {}), ...patch }));
            }}
            onResetCustomPalette={() => {
              setCustomPalette(null);
              showToast('Cores restauradas para o padrão do tema.');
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
            onRefreshPlaylist={syncPlaylistSource}
            onDeletePlaylist={handleDeletePlaylist}
            onOpenAddModal={() => setShowAddModal(true)}
            onBack={handleGoBack}
          />
        )}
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
              <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
                <VistunoLogo size="sm" subtitle={profileName} />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Fechar menu"
                  className="w-9 h-9 rounded-[8px] bg-elevated text-ink flex items-center justify-center cursor-pointer"
                >
                  <X size={18} weight="bold" />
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

      {/* Add Playlist Modal */}
      {showAddModal && (
        <PlaylistModal
          onClose={() => setShowAddModal(false)}
          onAddXtream={handleAddXtream}
          onAddM3u={handleAddM3u}
          onLoadDemo={handleLoadDemo}
        />
      )}

      {/* Global Parental Control PIN Prompt */}
      {pinRequest && (
        <ParentalPinModal
          mode={pinRequest.mode}
          title={pinRequest.title}
          subtitle={pinRequest.subtitle}
          expectedPin={parentalPin}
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
          isFavorite={favoritesSet.has(fullscreenTarget.id)}
          onToggleFavorite={() => toggleFavorite(fullscreenTarget.id)}
          onSwitchChannel={(ch) => handleOpenLiveFullscreen(ch)}
          onRecallPrevious={() => previousChannel && handleOpenLiveFullscreen(previousChannel)}
          onProgress={(sec, dur) => updateHistoryProgress(fullscreenTarget.id, sec, dur)}
          onClose={() => setFullscreenTarget(null)}
        />
      )}

      {/* Clean Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-6 z-50 px-4 py-2.5 rounded-[8px] bg-surface border border-white/15 text-xs font-semibold text-ink shadow-2xl whitespace-nowrap max-w-[90vw] truncate">
          {toast}
        </div>
      )}
    </div>
  );
}
