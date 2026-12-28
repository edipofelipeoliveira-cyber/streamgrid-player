import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Clapperboard,
  Columns2,
  Film,
  Loader2,
  Palette,
  Plus,
  Search,
  Settings,
  Tv,
} from 'lucide-react';
import {
  SKELETON_THEMES,
  type AccentId,
  type GroupedLiveVariant,
  type LiveChannel,
  type M3uConfig,
  type MultiviewSlot,
  type NavSection,
  type PlaybackTarget,
  type PlaylistCatalog,
  type PlaylistSource,
  type SeriesEpisode,
  type SeriesItem,
  type VodItem,
  type WatchHistoryEntry,
  type XtreamConfig,
} from './types/media';
import {
  deleteCatalogCache,
  loadAccent,
  loadActivePlaylistId,
  loadCatalogCache,
  loadFavorites,
  loadGroupDuplicates,
  loadHistory,
  loadPlaylists,
  saveAccent,
  saveActivePlaylistId,
  saveCatalogCache,
  saveFavorites,
  saveGroupDuplicates,
  saveHistory,
  savePlaylists,
} from './services/storage';
import { buildDemoCatalog, createDemoPlaylistSource, DEMO_PLAYLIST_ID } from './services/demoCatalog';
import { fetchM3uCatalog } from './services/m3uParser';
import { fetchXtreamCatalog, fetchXtreamSeriesEpisodes, fetchXtreamShortEpg } from './services/xtreamClient';
import { PlaylistModal } from './components/PlaylistModal';
import { LiveTvView } from './components/LiveTvView';
import { MoviesView } from './components/MoviesView';
import { SeriesView } from './components/SeriesView';
import { MultiviewScreen } from './components/MultiviewScreen';
import { SearchView } from './components/SearchView';
import { MyListView } from './components/MyListView';
import { SettingsView } from './components/SettingsView';
import { FullscreenPlayerModal } from './components/FullscreenPlayerModal';

const NAV_ITEMS: { id: NavSection; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'search', label: 'Buscar', shortLabel: 'Buscar', icon: Search },
  { id: 'live', label: 'TV ao Vivo', shortLabel: 'TV', icon: Tv },
  { id: 'movies', label: 'Filmes', shortLabel: 'Filmes', icon: Film },
  { id: 'series', label: 'Séries', shortLabel: 'Séries', icon: Clapperboard },
  { id: 'multiview', label: 'Multi-Tela', shortLabel: 'Multi', icon: Columns2 },
  { id: 'mylist', label: 'Minha Lista', shortLabel: 'Lista', icon: Bookmark },
  { id: 'settings', label: 'Ajustes', shortLabel: 'Ajustes', icon: Settings },
];

const MOBILE_BOTTOM_NAV: NavSection[] = ['live', 'movies', 'series', 'multiview', 'mylist'];

export default function App() {
  const [playlists, setPlaylists] = useState<PlaylistSource[]>(() => loadPlaylists());
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(() => loadActivePlaylistId());
  const [catalog, setCatalog] = useState<PlaylistCatalog | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [nav, setNav] = useState<NavSection>('live');
  const [railExpanded, setRailExpanded] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const [accent, setAccent] = useState<AccentId>(() => loadAccent());
  const [groupDuplicates, setGroupDuplicates] = useState<boolean>(() => loadGroupDuplicates());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavorites());
  const [history, setHistory] = useState<WatchHistoryEntry[]>(() => loadHistory());

  const [selectedChannel, setSelectedChannel] = useState<LiveChannel | null>(null);
  const [previousChannel, setPreviousChannel] = useState<LiveChannel | null>(null);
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

  // Apply active Skeleton v5 Theme dynamically via data-theme
  useEffect(() => {
    const validTheme = SKELETON_THEMES.some((t) => t.id === accent) ? accent : 'cerberus';
    document.documentElement.setAttribute('data-theme', validTheme);
    saveAccent(validTheme);
  }, [accent]);

  const cycleTheme = useCallback(() => {
    setAccent((curr) => {
      const idx = SKELETON_THEMES.findIndex((t) => t.id === curr);
      const next = SKELETON_THEMES[(idx + 1) % SKELETON_THEMES.length];
      showToast(`Tema Skeleton: ${next.label}`);
      return next.id;
    });
  }, [showToast]);

  // Global keyboard shortcuts (Desktop / Android TV remote)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput || fullscreenTarget || showAddModal) return;

      if (e.key === '/') {
        e.preventDefault();
        setNav('search');
      } else if ((e.key === 'r' || e.key === 'R') && previousChannel) {
        e.preventDefault();
        handleSelectChannel(previousChannel);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreenTarget, showAddModal, previousChannel]);

  const favoritesSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const historyIdsSet = useMemo(() => new Set(history.map((h) => h.id)), [history]);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || playlists[0] || null,
    [playlists, activePlaylistId]
  );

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
        // Handled silently on startup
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
      showToast(`Lista "${pl.name}" sincronizada!`);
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
    setNav(newCat.liveChannels.length > 0 ? 'live' : 'movies');
    showToast(`Lista Xtream "${name}" conectada!`);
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
    setNav(newCat.liveChannels.length > 0 ? 'live' : 'movies');
    showToast(`Lista M3U "${name}" importada (${newCat.liveChannels.length + newCat.vodItems.length} itens)!`);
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
    setNav('live');
    showToast('Modo Demonstração carregado com streams públicos!');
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
    recordHistory({
      id: movie.id,
      mediaType: 'movie',
      playlistId: movie.playlistId,
      title: movie.name,
      subtitle: variantLabel || movie.categoryName,
      poster: movie.poster,
      streamUrl: movie.streamUrl,
    });
    setFullscreenTarget({
      id: movie.id,
      mediaType: 'movie',
      playlistId: movie.playlistId,
      title: movie.name,
      subtitle: variantLabel ? `${movie.categoryName} · ${variantLabel}` : movie.categoryName,
      poster: movie.poster,
      streamUrl: movie.streamUrl,
    });
  };

  const handlePlayEpisode = (seriesItem: SeriesItem, ep: SeriesEpisode) => {
    const title = `${seriesItem.name} — T${ep.season}E${String(ep.episodeNum).padStart(2, '0')}`;
    recordHistory({
      id: ep.id,
      mediaType: 'series',
      playlistId: seriesItem.playlistId,
      title,
      subtitle: ep.title,
      poster: ep.thumbnail || seriesItem.poster,
      streamUrl: ep.streamUrl,
    });
    setFullscreenTarget({
      id: ep.id,
      mediaType: 'series',
      playlistId: seriesItem.playlistId,
      title,
      subtitle: ep.title,
      poster: ep.thumbnail || seriesItem.poster,
      streamUrl: ep.streamUrl,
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
    setNav('multiview');
    showToast(`"${ch.name}" adicionado ao Multi-Tela`);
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

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col md:flex-row oled-ambient text-[#f2f4f8]">
      {/* MOBILE TOP BAR (< md): Sleek Liquid-Glass Header */}
      <header className="md:hidden shrink-0 pt-safe glass-bar border-b z-30">
        <div className="h-13 px-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl accent-bg flex items-center justify-center shrink-0 shadow-[0_0_20px_var(--accent-glow)]">
              <Tv className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold leading-none text-white tracking-tight">
                Stream<span className="accent-text">Grid</span>
              </p>
              <p className="text-[10px] text-slate-400 truncate max-w-[140px] mt-0.5">
                {activePlaylist?.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={cycleTheme}
              aria-label="Trocar Tema Skeleton"
              title="Trocar Tema Skeleton"
              className="w-9 h-9 rounded-xl preset-tonal-primary flex items-center justify-center transition active:scale-95 cursor-pointer"
            >
              <Palette className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setNav('search')}
              aria-label="Buscar"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition active:scale-95 cursor-pointer ${
                nav === 'search' ? 'preset-filled-primary-500' : 'bg-white/[0.06] text-surface-200'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              aria-label="Nova Lista"
              className="w-9 h-9 rounded-xl bg-white/[0.06] text-surface-200 flex items-center justify-center transition active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4 accent-text" />
            </button>
            <button
              type="button"
              onClick={() => setNav('settings')}
              aria-label="Ajustes"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition active:scale-95 cursor-pointer ${
                nav === 'settings' ? 'preset-filled-primary-500' : 'bg-white/[0.06] text-surface-200'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* DESKTOP / TV LEFT NAVIGATION RAIL (>= md) */}
      <nav
        onMouseEnter={() => setRailExpanded(true)}
        onMouseLeave={() => setRailExpanded(false)}
        className={`hidden md:flex shrink-0 glass-bar border-r flex-col justify-between py-4 transition-all duration-200 z-20 ${
          railExpanded ? 'w-56 px-3' : 'w-[72px] px-2.5'
        }`}
      >
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-xl accent-bg flex items-center justify-center shrink-0 shadow-[0_0_24px_var(--accent-glow)]">
              <Tv className="w-4 h-4 text-white" />
            </div>
            {railExpanded && (
              <div className="min-w-0">
                <span className="font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap block">
                  Stream<span className="accent-text">Grid</span>
                </span>
                <span className="text-[10px] text-slate-500 block leading-none">v1.0</span>
              </div>
            )}
          </div>

          {/* Primary Nav Items */}
          <div className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = nav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setNav(item.id)}
                  title={item.label}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'accent-bg text-white shadow-[0_6px_20px_-4px_var(--accent-glow)]'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {railExpanded && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Theme Switcher & Add Playlist Trigger */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={cycleTheme}
            title="Trocar Tema Skeleton v5"
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl preset-tonal-primary text-xs font-semibold transition cursor-pointer"
          >
            <Palette className="w-[18px] h-[18px] shrink-0" />
            {railExpanded && (
              <span className="truncate capitalize">
                Tema: {SKELETON_THEMES.find((t) => t.id === accent)?.label || accent}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            title="Adicionar Playlist"
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-surface-100 transition cursor-pointer"
          >
            <Plus className="w-[18px] h-[18px] accent-text shrink-0" />
            {railExpanded && <span className="truncate">Nova Lista</span>}
          </button>
        </div>
      </nav>

      {/* MAIN WORKSPACE */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 relative overflow-hidden">
        {loadingCatalog && !catalog ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-3 p-6">
            <Loader2 className="w-8 h-8 animate-spin accent-text" />
            <p className="text-sm font-medium text-slate-300">Carregando catálogo da playlist...</p>
          </div>
        ) : nav === 'live' && catalog ? (
          <LiveTvView
            playlists={playlists}
            activePlaylistId={activePlaylist?.id || ''}
            onSelectPlaylist={(id) => {
              setActivePlaylistId(id);
              saveActivePlaylistId(id);
            }}
            categories={catalog.liveCategories}
            channels={catalog.liveChannels}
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
            selectedChannel={selectedChannel}
            previousChannel={previousChannel}
            onSelectChannel={handleSelectChannel}
            onOpenFullscreen={handleOpenLiveFullscreen}
            onToggleFavorite={toggleFavorite}
            onAddToMultiview={handleAddToMultiview}
            onRecallPrevious={() => previousChannel && handleSelectChannel(previousChannel)}
            onRequestShortEpg={handleRequestShortEpg}
          />
        ) : nav === 'movies' && catalog ? (
          <MoviesView
            categories={catalog.vodCategories}
            movies={catalog.vodItems}
            groupDuplicates={groupDuplicates}
            onToggleGroupDuplicates={() => {
              setGroupDuplicates((v) => {
                saveGroupDuplicates(!v);
                return !v;
              });
            }}
            favorites={favoritesSet}
            onToggleFavorite={toggleFavorite}
            onPlayMovie={handlePlayMovie}
          />
        ) : nav === 'series' && catalog ? (
          <SeriesView
            categories={catalog.seriesCategories}
            series={catalog.seriesItems}
            favorites={favoritesSet}
            onToggleFavorite={toggleFavorite}
            onLoadSeasons={handleLoadSeriesSeasons}
            onPlayEpisode={handlePlayEpisode}
          />
        ) : nav === 'multiview' && catalog ? (
          <MultiviewScreen
            channels={catalog.liveChannels}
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
        ) : nav === 'search' && catalog ? (
          <SearchView
            channels={catalog.liveChannels}
            movies={catalog.vodItems}
            series={catalog.seriesItems}
            groupDuplicates={groupDuplicates}
            onPlayChannel={handleOpenLiveFullscreen}
            onPlayMovie={(m) => handlePlayMovie(m)}
            onOpenSeries={() => setNav('series')}
          />
        ) : nav === 'mylist' && catalog ? (
          <MyListView
            channels={catalog.liveChannels}
            movies={catalog.vodItems}
            series={catalog.seriesItems}
            favorites={favoritesSet}
            history={history}
            onPlayChannel={handleOpenLiveFullscreen}
            onPlayMovie={(m) => handlePlayMovie(m)}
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
            groupDuplicates={groupDuplicates}
            onChangeAccent={setAccent}
            onToggleGroupDuplicates={() => {
              setGroupDuplicates((v) => {
                saveGroupDuplicates(!v);
                return !v;
              });
            }}
            onSelectPlaylist={(id) => {
              setActivePlaylistId(id);
              saveActivePlaylistId(id);
              setNav('live');
            }}
            onRefreshPlaylist={syncPlaylistSource}
            onDeletePlaylist={handleDeletePlaylist}
            onOpenAddModal={() => setShowAddModal(true)}
          />
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR (< md): Apple TV / Streamyfin Floating Glass Pattern */}
      <nav className="md:hidden shrink-0 glass-bar border-t pb-safe z-30">
        <div className="grid grid-cols-5 px-2 pt-1.5">
          {MOBILE_BOTTOM_NAV.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = nav === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setNav(id)}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition active:scale-95 cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-10 h-7 rounded-full transition-all ${
                    active ? 'accent-bg text-white shadow-[0_0_16px_var(--accent-glow)]' : ''
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span className={`text-[10px] font-medium leading-none ${active ? 'text-white font-semibold' : ''}`}>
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

      {/* Fullscreen Cinema / Live Player Overlay */}
      {fullscreenTarget && (
        <FullscreenPlayerModal
          target={fullscreenTarget}
          liveChannels={catalog?.liveChannels}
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

      {/* Floating Glass Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-5 z-50 px-4 py-2.5 rounded-2xl glass-surface text-xs font-semibold text-white shadow-2xl whitespace-nowrap max-w-[90vw] truncate">
          {toast}
        </div>
      )}
    </div>
  );
}
