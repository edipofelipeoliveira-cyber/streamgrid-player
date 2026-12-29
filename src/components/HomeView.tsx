import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CaretLeft,
  CaretRight,
  FilmSlate,
  Gear,
  Heart,
  Info,
  LockSimple,
  MonitorPlay,
  Play,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Smiley,
  SquaresFour,
  Star,
  Television,
  Trash,
  X,
} from '@phosphor-icons/react';
import type {
  CategoryItem,
  EnrichedMetadataRecord,
  EpgProgram,
  GroupedVod,
  HomePreferences,
  HomeSectionId,
  LiveChannel,
  MetadataSettings,
  NavSection,
  ParentalConfig,
  PlaylistSource,
  SeriesItem,
  VodItem,
  WatchHistoryEntry,
} from '../types/media';
import { groupLiveChannels, groupVodItems } from '../utils/dedupe';
import { isItemRestricted } from '../utils/parental';
import {
  getCachedMetadata,
  removeCachedMetadata,
  resolveEnrichedMetadata,
  upgradeKnownImageUrl,
} from '../services/metadataEnricher';
import { ScrollRail } from './ScrollRail';
import { Top10Rank } from './Top10Rank';
import { VistunoKidsLogo } from './VistunoKidsLogo';

interface HomeViewProps {
  activePlaylist: PlaylistSource | null;
  vodCategories: CategoryItem[];
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  epgByChannel: Record<string, EpgProgram[]>;
  history: WatchHistoryEntry[];
  favorites: Set<string>;
  groupDuplicates: boolean;
  homePrefs: HomePreferences;
  metadataSettings: MetadataSettings;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  onUpdateHomePrefs: (patch: Partial<HomePreferences>) => void;
  onNavigate: (section: NavSection) => void;
  onPlayChannel: (ch: LiveChannel) => void;
  onPlayMovie: (movie: VodItem, variantLabel?: string) => void;
  onOpenSeries: (seriesItem: SeriesItem) => void;
  onPlayHistoryEntry: (entry: WatchHistoryEntry) => void;
  onToggleFavorite: (id: string) => void;
}

interface HeroItem {
  id: string;
  itemId: string;
  kind: 'movie' | 'series';
  title: string;
  rawTitle: string;
  categoryId: string;
  categoryName: string;
  year?: string;
  rating?: string;
  plot?: string;
  poster?: string;
  backdrop?: string;
  tags: string[];
  movieGroup?: GroupedVod;
  seriesItem?: SeriesItem;
  score: number;
}

const SECTION_META: Record<HomeSectionId, { label: string; toggleKey: keyof HomePreferences }> = {
  continueWatching: { label: 'Continuar assistindo', toggleKey: 'showContinueWatching' },
  quickSpaces: { label: 'Seus espaços', toggleKey: 'showQuickSpaces' },
  favoriteChannels: { label: 'Canais favoritos', toggleKey: 'showFavoriteChannels' },
  featuredRow: { label: 'Destaques VISTUNO', toggleKey: 'showFeaturedRow' },
  liveRail: { label: 'TV ao vivo agora', toggleKey: 'showLiveRail' },
  top10: { label: 'Top 10 no VISTUNO', toggleKey: 'showTop10' },
  recentlyAdded: { label: 'Recém adicionados', toggleKey: 'showRecentlyAdded' },
  seriesRail: { label: 'Séries para maratonar', toggleKey: 'showSeriesRail' },
  collections: { label: 'Explorar por categoria', toggleKey: 'showCollections' },
  kidsCard: { label: 'Infantil & Controle Parental', toggleKey: 'showKidsCard' },
};

function getCurrentDayKey(): number {
  const now = new Date();
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

/**
 * Deterministic daily hash (0..1) keyed by calendar day + item id so Home highlights
 * automatically rotate every 24 hours natively without changing mid-session.
 */
function dailyJitter(itemKey: string, dayKey: number): number {
  let h = dayKey ^ 0x9e3779b9;
  for (let i = 0; i < itemKey.length; i++) {
    h = Math.imul(h ^ itemKey.charCodeAt(i), 0x85ebca6b);
    h = (h ^ (h >>> 13)) >>> 0;
  }
  return (h % 1000) / 1000;
}

function scoreMovieHero(g: GroupedVod, dayKey: number): number {
  let score = 0;
  if (g.backdrop) score += 48;
  else if (g.poster) score += 34;
  const yr = parseInt(g.year || '0', 10);
  if (yr >= 2026) score += 24;
  else if (yr === 2025) score += 17;
  else if (yr === 2024) score += 11;
  const rating = parseFloat(g.rating || '0');
  if (!Number.isNaN(rating) && rating > 0) score += Math.min(28, rating * 2.8);
  if (g.variants.length > 1) score += 10;
  if (g.plot) score += 10;
  // Daily 24h native rotation factor among top qualified items
  score += dailyJitter(g.groupKey, dayKey) * 22;
  return score;
}

function scoreSeriesHero(s: SeriesItem, dayKey: number): number {
  let score = 0;
  if (s.backdrop) score += 48;
  else if (s.poster) score += 34;
  const yr = parseInt(s.year || '0', 10);
  if (yr >= 2026) score += 24;
  else if (yr === 2025) score += 17;
  else if (yr === 2024) score += 11;
  const rating = parseFloat(s.rating || '0');
  if (!Number.isNaN(rating) && rating > 0) score += Math.min(28, rating * 2.8);
  if (s.plot) score += 10;
  score += dailyJitter(`ser_${s.id}`, dayKey) * 22;
  return score;
}

function formatRemaining(entry: WatchHistoryEntry): string {
  if (entry.mediaType === 'live') return entry.subtitle || 'TV ao vivo';
  if (entry.durationSec && entry.progressSec && entry.durationSec > entry.progressSec) {
    const mins = Math.max(1, Math.round((entry.durationSec - entry.progressSec) / 60));
    return `${mins} min restantes`;
  }
  return entry.subtitle || 'Continuar';
}

export const HomeView: React.FC<HomeViewProps> = ({
  activePlaylist,
  vodCategories,
  channels,
  movies,
  series,
  epgByChannel,
  history,
  favorites,
  groupDuplicates,
  homePrefs,
  metadataSettings,
  parentalConfig,
  parentalUnlocked,
  onUpdateHomePrefs,
  onNavigate,
  onPlayChannel,
  onPlayMovie,
  onOpenSeries,
  onPlayHistoryEntry,
  onToggleFavorite,
}) => {
  const [dayKey, setDayKey] = useState<number>(() => getCurrentDayKey());
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  // Automatically rotate Home highlights every 24 hours without user action
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = getCurrentDayKey();
      setDayKey((curr) => (curr === next ? curr : next));
    }, 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [heroUseRawArt, setHeroUseRawArt] = useState(false);
  const [heroImgRatio, setHeroImgRatio] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<string>('__for_you__');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [detailMovie, setDetailMovie] = useState<GroupedVod | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [enrichedMap, setEnrichedMap] = useState<Record<string, EnrichedMetadataRecord>>({});

  // TV hardware Back closes Home overlays (movie details or sections drawer) before navigating back
  useEffect(() => {
    const onTvBack = (ev: Event) => {
      if (detailMovie) {
        ev.preventDefault();
        setDetailMovie(null);
      } else if (customizeOpen) {
        ev.preventDefault();
        setCustomizeOpen(false);
      }
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
  }, [detailMovie, customizeOpen]);

  const groupedMovies = useMemo(() => groupVodItems(movies, groupDuplicates), [movies, groupDuplicates]);
  const groupedChannels = useMemo(() => groupLiveChannels(channels, groupDuplicates), [channels, groupDuplicates]);

  const safeMovies = useMemo(() => {
    if (!parentalConfig.enabled || parentalUnlocked) return groupedMovies;
    return groupedMovies.filter(
      (g) => !isItemRestricted(g.cleanTitle, g.categoryId, g.categoryName, parentalConfig)
    );
  }, [groupedMovies, parentalConfig, parentalUnlocked]);

  const safeSeries = useMemo(() => {
    if (!parentalConfig.enabled || parentalUnlocked) return series;
    return series.filter((s) => !isItemRestricted(s.name, s.categoryId, s.categoryName, parentalConfig));
  }, [series, parentalConfig, parentalUnlocked]);

  const safeChannels = useMemo(() => {
    if (!parentalConfig.enabled || parentalUnlocked) return groupedChannels;
    return groupedChannels.filter(
      (g) => !isItemRestricted(g.cleanName, g.categoryId, g.categoryName, parentalConfig)
    );
  }, [groupedChannels, parentalConfig, parentalUnlocked]);

  const favoriteChannels = useMemo(
    () => safeChannels.filter((g) => g.variants.some((v) => favorites.has(v.channel.id))),
    [safeChannels, favorites]
  );

  const topTabs = useMemo(() => {
    const base: { id: string; label: string }[] = [{ id: '__for_you__', label: 'Para você' }];
    if (safeMovies.some((g) => g.variants.some((v) => v.tags.includes('4K')))) {
      base.push({ id: '__4k__', label: '4K UHD' });
    }
    base.push({ id: '__recent__', label: 'Recentes' });
    for (const c of vodCategories.slice(0, 6)) {
      if (parentalConfig.enabled && !parentalUnlocked && parentalConfig.blockedCategoryIds.includes(c.id)) {
        continue;
      }
      base.push({ id: c.id, label: c.name });
    }
    return base;
  }, [vodCategories, safeMovies, parentalConfig, parentalUnlocked]);

  const tabMovies = useMemo(() => {
    if (activeTab === '__for_you__') return safeMovies;
    if (activeTab === '__4k__') {
      return safeMovies.filter((g) => g.variants.some((v) => v.tags.includes('4K')));
    }
    if (activeTab === '__recent__') {
      return [...safeMovies].sort((a, b) => {
        const addB = Number(b.variants[0]?.item.added || 0);
        const addA = Number(a.variants[0]?.item.added || 0);
        if (addB !== addA) return addB - addA;
        return parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10);
      });
    }
    return safeMovies.filter((g) => g.categoryId === activeTab);
  }, [safeMovies, activeTab]);

  const heroSlides = useMemo<HeroItem[]>(() => {
    const movieCandidates: HeroItem[] = (tabMovies.length > 0 ? tabMovies : safeMovies).map((g) => {
      const tagSet = new Set<string>();
      for (const v of g.variants) for (const t of v.tags) tagSet.add(t);
      return {
        id: g.groupKey,
        itemId: g.variants[0]?.item.id || g.groupKey,
        kind: 'movie',
        title: g.cleanTitle,
        rawTitle: g.variants[0]?.item.name || g.cleanTitle,
        categoryId: g.categoryId,
        categoryName: g.categoryName,
        year: g.year,
        rating: g.rating,
        plot: g.plot,
        poster: g.poster,
        backdrop: g.backdrop,
        tags: Array.from(tagSet).slice(0, 2),
        movieGroup: g,
        score: scoreMovieHero(g, dayKey),
      };
    });

    const seriesCandidates: HeroItem[] = safeSeries.map((s) => ({
      id: `ser_${s.id}`,
      itemId: s.id,
      kind: 'series',
      title: s.name,
      rawTitle: s.name,
      categoryId: s.categoryId,
      categoryName: s.genre || s.categoryName,
      year: s.year,
      rating: s.rating,
      plot: s.plot,
      poster: s.poster,
      backdrop: s.backdrop,
      tags: ['SÉRIE'],
      seriesItem: s,
      score: scoreSeriesHero(s, dayKey),
    }));

    let pool: HeroItem[] = [];
    if (homePrefs.heroSource === 'movies') {
      pool = movieCandidates;
    } else if (homePrefs.heroSource === 'series') {
      pool = seriesCandidates.length > 0 ? seriesCandidates : movieCandidates;
    } else if (homePrefs.heroSource === 'recent') {
      pool = [...movieCandidates].sort((a, b) => {
        const addB = Number(b.movieGroup?.variants[0]?.item.added || 0);
        const addA = Number(a.movieGroup?.variants[0]?.item.added || 0);
        if (addB !== addA) return addB - addA;
        return b.score - a.score;
      });
    } else {
      pool = [...movieCandidates, ...seriesCandidates.slice(0, 20)].sort((a, b) => b.score - a.score);
    }

    if (homePrefs.heroSource !== 'recent') {
      pool.sort((a, b) => b.score - a.score);
    }

    const chosen: HeroItem[] = [];
    const catCount = new Map<string, number>();
    for (const item of pool) {
      if (chosen.length >= 7) break;
      const c = catCount.get(item.categoryId) || 0;
      if (c >= 2 && pool.length > 10) continue;
      chosen.push(item);
      catCount.set(item.categoryId, c + 1);
    }
    return chosen.length > 0 ? chosen : pool.slice(0, 7);
  }, [tabMovies, safeMovies, safeSeries, homePrefs.heroSource, dayKey]);

  useEffect(() => {
    setHeroIdx(0);
  }, [activeTab, homePrefs.heroSource]);

  const safeHeroIdx = heroSlides.length > 0 ? heroIdx % heroSlides.length : 0;
  const activeHero = heroSlides[safeHeroIdx] || null;

  const activeHeroEnrichedBackdrop = activeHero ? enrichedMap[activeHero.id]?.backdrop : undefined;

  useEffect(() => {
    setHeroImgFailed(false);
    setHeroUseRawArt(false);
    setHeroImgRatio(null);
  }, [activeHero?.id, activeHeroEnrichedBackdrop]);

  // Background sequential enrichment strictly for the 7 daily Home Hero Carousel items
  // Layer 1: source get_vod_info & get_series_info; Layer 2: opt-in TMDB personal key; Layer 3: free TVMaze CC BY-SA for series
  useEffect(() => {
    if (heroSlides.length === 0) return;
    let cancelled = false;

    const orderedSlides = activeHero
      ? [activeHero, ...heroSlides.filter((s) => s.id !== activeHero.id)]
      : heroSlides;

    (async () => {
      for (const slide of orderedSlides) {
        if (cancelled) break;
        const rec = await resolveEnrichedMetadata({
          itemKey: slide.id,
          itemId: slide.itemId,
          kind: slide.kind,
          rawTitle: slide.rawTitle,
          year: slide.year,
          hasBackdrop: Boolean(slide.backdrop),
          hasPlot: Boolean(slide.plot),
          heroOnly: true,
          playlist: activePlaylist,
          settings: metadataSettings,
        });
        if (rec && !cancelled) {
          setEnrichedMap((prev) => {
            const existing = prev[slide.id];
            if (existing && existing.fetchedAt === rec.fetchedAt && existing.backdrop === rec.backdrop) {
              return prev;
            }
            return { ...prev, [slide.id]: rec };
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [heroSlides, activeHero?.id, activePlaylist, metadataSettings]);

  // Enrich detail modal movie on open
  useEffect(() => {
    if (!detailMovie) return;
    const key = detailMovie.groupKey;
    const cached = getCachedMetadata(key);
    if (cached) {
      setEnrichedMap((prev) => ({ ...prev, [key]: cached }));
      return;
    }
    let cancelled = false;
    resolveEnrichedMetadata({
      itemKey: key,
      itemId: detailMovie.variants[0]?.item.id || key,
      kind: 'movie',
      rawTitle: detailMovie.variants[0]?.item.name || detailMovie.cleanTitle,
      year: detailMovie.year,
      hasBackdrop: Boolean(detailMovie.backdrop),
      hasPlot: Boolean(detailMovie.plot),
      playlist: activePlaylist,
      settings: metadataSettings,
    }).then((rec) => {
      if (rec && !cancelled) {
        setEnrichedMap((prev) => ({ ...prev, [key]: rec }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [detailMovie, activePlaylist, metadataSettings]);

  // Auto-rotate carousel at configured interval (default 12s, pauses on hover/modal)
  useEffect(() => {
    if (
      homePrefs.carouselIntervalSec === 0 ||
      heroSlides.length <= 1 ||
      heroPaused ||
      detailMovie ||
      customizeOpen
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroIdx((curr) => (curr + 1) % heroSlides.length);
    }, homePrefs.carouselIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, heroPaused, detailMovie, customizeOpen, homePrefs.carouselIntervalSec]);

  const activeHeroEnriched = activeHero ? enrichedMap[activeHero.id] : undefined;
  const activeHeroPrimaryMovie = activeHero?.movieGroup?.variants[0]?.item || null;
  const activeHeroFavId = activeHeroPrimaryMovie?.id || activeHero?.seriesItem?.id || '';
  const heroIsFav = activeHeroFavId ? favorites.has(activeHeroFavId) : false;

  const rawHeroArtUrl =
    activeHeroEnriched?.backdrop ||
    activeHero?.backdrop ||
    activeHeroEnriched?.poster ||
    activeHero?.poster;
  const upgradedHeroArtUrl = upgradeKnownImageUrl(rawHeroArtUrl, 'w1280');
  const heroArtUrl = heroUseRawArt ? rawHeroArtUrl : upgradedHeroArtUrl;
  const isHeroPortraitArt = heroImgRatio !== null && heroImgRatio < 1.2;
  const heroPlot = activeHeroEnriched?.plot || activeHero?.plot;
  const heroYear = activeHero?.year || activeHeroEnriched?.year;
  const heroRating = activeHeroEnriched?.rating || activeHero?.rating;
  const heroGenre = activeHeroEnriched?.genre || activeHero?.categoryName;
  const heroExternalCredit =
    activeHeroEnriched?.provider === 'tmdb_user_key'
      ? 'Arte: TMDB'
      : activeHeroEnriched?.provider === 'tvmaze_open'
        ? 'Arte: TVMaze (CC BY-SA)'
        : null;

  const featuredMovies = useMemo(() => {
    const pool = tabMovies.length > 0 ? tabMovies : safeMovies;
    return [...pool].sort((a, b) => scoreMovieHero(b, dayKey) - scoreMovieHero(a, dayKey)).slice(0, 16);
  }, [tabMovies, safeMovies, dayKey]);

  const top10Movies = useMemo(() => featuredMovies.slice(0, 10), [featuredMovies]);

  const recentlyAdded = useMemo(() => {
    const pool = tabMovies.length > 0 ? tabMovies : safeMovies;
    return [...pool]
      .sort((a, b) => {
        const addB = Number(b.variants[0]?.item.added || 0);
        const addA = Number(a.variants[0]?.item.added || 0);
        if (addB !== addA) return addB - addA;
        return parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10);
      })
      .slice(0, 16);
  }, [tabMovies, safeMovies]);

  const collectionHubs = useMemo(() => {
    return [...vodCategories]
      .filter((c) => !(parentalConfig.enabled && !parentalUnlocked && parentalConfig.blockedCategoryIds.includes(c.id)))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [vodCategories, parentalConfig, parentalUnlocked]);

  const featuredChannels = useMemo(() => safeChannels.slice(0, 12), [safeChannels]);

  const now = Date.now();
  const getLiveProgramTitle = (ch: LiveChannel): string => {
    const list = epgByChannel[ch.epgChannelId || ''] || epgByChannel[ch.id] || [];
    const current = list.find((p) => p.start <= now && p.end >= now) || list[0];
    return current?.title || ch.categoryName;
  };

  const quickSpaces: { id: NavSection; label: string; count: string; icon: React.ReactNode }[] = [
    { id: 'live', label: 'TV ao Vivo', count: `${safeChannels.length} canais`, icon: <Television size={20} weight="regular" /> },
    { id: 'movies', label: 'Filmes', count: `${safeMovies.length} títulos`, icon: <FilmSlate size={20} weight="regular" /> },
    { id: 'series', label: 'Séries', count: `${safeSeries.length} séries`, icon: <MonitorPlay size={20} weight="regular" /> },
    { id: 'kids', label: 'Infantil', count: 'Espaço seguro', icon: <Smiley size={20} weight="regular" /> },
    { id: 'multiview', label: 'Multi-Tela', count: 'Até 4 canais', icon: <SquaresFour size={20} weight="regular" /> },
    { id: 'mylist', label: 'Minha Lista', count: `${favorites.size} salvos`, icon: <Heart size={20} weight="regular" /> },
  ];

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= homePrefs.sectionOrder.length) return;
    const nextOrder = [...homePrefs.sectionOrder];
    [nextOrder[index], nextOrder[target]] = [nextOrder[target], nextOrder[index]];
    onUpdateHomePrefs({ sectionOrder: nextOrder });
  };

  const renderSection = (sectionId: HomeSectionId): React.ReactNode => {
    switch (sectionId) {
      case 'continueWatching':
        if (!homePrefs.showContinueWatching || history.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="Continuar assistindo"
            actionLabel="Ver histórico"
            onAction={() => onNavigate('mylist')}
          >
            {history.slice(0, 12).map((entry) => {
              const pct =
                entry.durationSec && entry.progressSec
                  ? Math.max(6, Math.min(100, Math.round((entry.progressSec / entry.durationSec) * 100)))
                  : 38;
              return (
                <button
                  key={`${entry.id}-${entry.watchedAt}`}
                  type="button"
                  data-focusable="true"
                  onClick={() => onPlayHistoryEntry(entry)}
                  className="snap-start w-48 sm:w-72 shrink-0 text-left cursor-pointer rounded-[10px] group"
                >
                  <div className="vistuno-poster-frame aspect-video w-full rounded-[12px] bg-surface relative overflow-hidden">
                    {entry.poster ? (
                      <img
                        src={entry.poster}
                        alt={entry.title}
                        loading="lazy"
                        className={
                          entry.mediaType === 'live'
                            ? 'w-full h-full object-contain p-4 bg-surface'
                            : 'w-full h-full object-cover'
                        }
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                        <Television size={28} weight="regular" />
                      </div>
                    )}
                    <span className="absolute bottom-2.5 left-2.5 w-7 h-7 rounded-full bg-accent text-accent-fg flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-110">
                      <Play size={12} weight="fill" className="ml-0.5" />
                    </span>
                    <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/15">
                      <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="pt-2.5 px-0.5">
                    <p className="text-[13px] sm:text-[15px] font-semibold text-ink truncate leading-snug group-hover:text-accent transition-colors">{entry.title}</p>
                    <p className="text-[11px] sm:text-[12px] text-muted truncate mt-0.5 font-mono-meta">{formatRemaining(entry)}</p>
                  </div>
                </button>
              );
            })}
          </ScrollRail>
        );

      case 'quickSpaces':
        if (!homePrefs.showQuickSpaces) return null;
        return (
          <ScrollRail key={sectionId} title="Seus espaços">
            {quickSpaces.map((sp) => (
              <button
                key={sp.id}
                type="button"
                data-focusable="true"
                onClick={() => onNavigate(sp.id)}
                className="vistuno-card-surface group snap-start w-40 sm:w-52 shrink-0 rounded-[14px] bg-surface hover:bg-elevated border border-white/[0.07] p-3.5 sm:p-4 text-left flex items-center gap-3 sm:gap-3.5 cursor-pointer"
              >
                <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] bg-elevated border border-white/[0.08] text-ink group-hover:text-accent group-hover:border-accent/40 flex items-center justify-center shrink-0 transition-colors">
                  {sp.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] sm:text-[14px] font-semibold text-ink truncate">{sp.label}</p>
                  <p className="text-[11px] text-muted truncate font-mono-meta mt-0.5">{sp.count}</p>
                </div>
              </button>
            ))}
          </ScrollRail>
        );

      case 'favoriteChannels':
        if (!homePrefs.showFavoriteChannels || favoriteChannels.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="Canais favoritos"
            actionLabel="Minha Lista"
            onAction={() => onNavigate('mylist')}
          >
            {favoriteChannels.slice(0, 12).map((g) => {
              const primary = g.variants[0].channel;
              return (
                <button
                  key={`favch-${g.groupKey}`}
                  type="button"
                  data-focusable="true"
                  onClick={() => onPlayChannel(primary)}
                  className="snap-start w-56 sm:w-64 shrink-0 rounded-[10px] bg-surface border border-white/10 p-4 text-left cursor-pointer flex items-center gap-3"
                >
                  <div className="w-11 h-11 rounded-[8px] bg-canvas border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                    {g.logo ? (
                      <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1.5" />
                    ) : (
                      <Television size={20} weight="regular" className="text-muted" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-ink truncate">{g.cleanName}</p>
                    <p className="text-[12px] text-muted truncate mt-0.5">{getLiveProgramTitle(primary)}</p>
                  </div>
                </button>
              );
            })}
          </ScrollRail>
        );

      case 'featuredRow':
        if (!homePrefs.showFeaturedRow || featuredMovies.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="Destaques VISTUNO"
            actionLabel="Explorar filmes"
            onAction={() => onNavigate('movies')}
          >
            {featuredMovies.map((g) => (
              <button
                key={g.groupKey}
                type="button"
                data-focusable="true"
                onClick={() => {
                  setDetailMovie(g);
                  setSelectedVariantIdx(0);
                }}
                className="group snap-start w-28 sm:w-44 shrink-0 text-left cursor-pointer rounded-[12px]"
              >
                <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
                  {g.poster ? (
                    <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-muted bg-elevated">
                      <FilmSlate size={24} weight="regular" className="opacity-60 mb-2" />
                      <span className="text-[11px] line-clamp-3">{g.cleanTitle}</span>
                    </div>
                  )}
                  {g.variants.length > 1 && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-canvas/85 backdrop-blur-sm border border-white/12 text-[10px] font-semibold text-accent font-mono-meta">
                      {g.variants.length}x
                    </span>
                  )}
                  {g.rating && parseFloat(g.rating) > 0 && (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/85 backdrop-blur-sm border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
                      <Star size={9} weight="fill" className="text-amber-400" />
                      {parseFloat(g.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[12px] sm:text-[14px] font-semibold text-ink truncate leading-snug group-hover:text-accent transition-colors">{g.cleanTitle}</p>
                  <p className="text-[11px] sm:text-[12px] text-muted truncate mt-0.5 font-mono-meta">
                    {g.year ? `${g.year} • ` : ''}
                    {g.variants.length > 1 ? `${g.variants.length} versões` : g.categoryName}
                  </p>
                </div>
              </button>
            ))}
          </ScrollRail>
        );

      case 'liveRail':
        if (!homePrefs.showLiveRail || featuredChannels.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="TV ao vivo agora"
            actionLabel={`Guia completo (${safeChannels.length})`}
            onAction={() => onNavigate('live')}
          >
            {featuredChannels.map((g) => {
              const primary = g.variants[0].channel;
              return (
                <button
                  key={g.groupKey}
                  type="button"
                  data-focusable="true"
                  onClick={() => onPlayChannel(primary)}
                  className="vistuno-card-surface group snap-start w-60 sm:w-64 shrink-0 rounded-[14px] bg-surface hover:bg-elevated border border-white/[0.07] p-4 text-left cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-live font-mono-meta">
                      <span className="w-1.5 h-1.5 rounded-full bg-live animate-pulse" />
                      AO VIVO
                    </span>
                    {g.variants.length > 1 && (
                      <span className="text-[11px] font-medium text-muted font-mono-meta">
                        {g.variants.length} sinais
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-[8px] bg-canvas border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                      {g.logo ? (
                        <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1.5" />
                      ) : (
                        <Television size={20} weight="regular" className="text-muted" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-ink truncate">{g.cleanName}</p>
                      <p className="text-[12px] text-muted truncate mt-0.5">{getLiveProgramTitle(primary)}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </ScrollRail>
        );

      case 'top10':
        if (!homePrefs.showTop10 || top10Movies.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="Top 10 no VISTUNO"
            actionLabel="Ver catálogo"
            onAction={() => onNavigate('movies')}
          >
            {top10Movies.map((g, idx) => (
              <button
                key={`top10-${g.groupKey}`}
                type="button"
                data-focusable="true"
                onClick={() => {
                  setDetailMovie(g);
                  setSelectedVariantIdx(0);
                }}
                className="group snap-start shrink-0 flex items-end text-left cursor-pointer rounded-[12px] pr-1"
              >
                <div className="-mr-4 sm:-mr-5 z-10 pb-5 pointer-events-none">
                  <Top10Rank rank={idx + 1} />
                </div>
                <div className="w-28 sm:w-36">
                  <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
                    {g.poster ? (
                      <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                        <FilmSlate size={24} weight="regular" />
                      </div>
                    )}
                    {g.variants.length > 1 && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-canvas/85 backdrop-blur-sm border border-white/12 text-[10px] font-semibold text-accent font-mono-meta">
                        {g.variants.length}x
                      </span>
                    )}
                    {g.rating && parseFloat(g.rating) > 0 && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/85 backdrop-blur-sm border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
                        <Star size={9} weight="fill" className="text-amber-400" />
                        {parseFloat(g.rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="pt-2.5 text-[12px] sm:text-[13px] font-semibold text-ink truncate group-hover:text-accent transition-colors">{g.cleanTitle}</p>
                </div>
              </button>
            ))}
          </ScrollRail>
        );

      case 'recentlyAdded':
        if (!homePrefs.showRecentlyAdded || recentlyAdded.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="Recém adicionados"
            actionLabel={`Todos (${safeMovies.length})`}
            onAction={() => onNavigate('movies')}
          >
            {recentlyAdded.map((g) => (
              <button
                key={`recent-${g.groupKey}`}
                type="button"
                data-focusable="true"
                onClick={() => {
                  setDetailMovie(g);
                  setSelectedVariantIdx(0);
                }}
                className="group snap-start w-28 sm:w-44 shrink-0 text-left cursor-pointer rounded-[12px]"
              >
                <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
                  {g.poster ? (
                    <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                      <FilmSlate size={24} weight="regular" />
                    </div>
                  )}
                  {g.variants.length > 1 && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-canvas/85 backdrop-blur-sm border border-white/12 text-[10px] font-semibold text-accent font-mono-meta">
                      {g.variants.length}x
                    </span>
                  )}
                  {g.rating && parseFloat(g.rating) > 0 && (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/85 backdrop-blur-sm border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
                      <Star size={9} weight="fill" className="text-amber-400" />
                      {parseFloat(g.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[12px] sm:text-[14px] font-semibold text-ink truncate group-hover:text-accent transition-colors">{g.cleanTitle}</p>
                  <p className="text-[11px] sm:text-[12px] text-muted truncate mt-0.5 font-mono-meta">{g.year || g.categoryName}</p>
                </div>
              </button>
            ))}
          </ScrollRail>
        );

      case 'seriesRail':
        if (!homePrefs.showSeriesRail || safeSeries.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="Séries para maratonar"
            actionLabel={`Todas (${safeSeries.length})`}
            onAction={() => onNavigate('series')}
          >
            {safeSeries.slice(0, 14).map((s) => (
              <button
                key={s.id}
                type="button"
                data-focusable="true"
                onClick={() => onOpenSeries(s)}
                className="group snap-start w-28 sm:w-44 shrink-0 text-left cursor-pointer rounded-[12px]"
              >
                <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
                  {s.poster ? (
                    <img src={s.poster} alt={s.name} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                      <MonitorPlay size={24} weight="regular" />
                    </div>
                  )}
                  {s.rating && parseFloat(s.rating) > 0 && (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/85 backdrop-blur-sm border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
                      <Star size={9} weight="fill" className="text-amber-400" />
                      {parseFloat(s.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[12px] sm:text-[14px] font-semibold text-ink truncate group-hover:text-accent transition-colors">{s.name}</p>
                  <p className="text-[11px] sm:text-[12px] text-muted truncate mt-0.5 font-mono-meta">{s.year || s.categoryName}</p>
                </div>
              </button>
            ))}
          </ScrollRail>
        );

      case 'collections':
        if (!homePrefs.showCollections || collectionHubs.length === 0) return null;
        return (
          <ScrollRail key={sectionId} title="Explorar por categoria">
            {collectionHubs.map((cat) => {
              const active = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-focusable="true"
                  onClick={() => setActiveTab(active ? '__for_you__' : cat.id)}
                  className={`vistuno-card-surface snap-start w-48 sm:w-56 h-24 shrink-0 rounded-[14px] p-4 border text-left flex flex-col justify-between cursor-pointer ${
                    active ? 'bg-elevated border-accent' : 'bg-surface hover:bg-elevated border-white/[0.07]'
                  }`}
                >
                  <span className="font-display text-[15px] font-semibold text-ink line-clamp-2 leading-snug">{cat.name}</span>
                  <span className="text-[12px] text-muted font-mono-meta">{cat.count} títulos</span>
                </button>
              );
            })}
          </ScrollRail>
        );

      case 'kidsCard':
        if (!homePrefs.showKidsCard) return null;
        return (
          <section
            key={sectionId}
            className="vistuno-card-surface rounded-[18px] bg-surface border border-white/[0.08] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
          >
            <div className="space-y-2 max-w-xl">
              <div className="flex items-center gap-3 flex-wrap">
                <VistunoKidsLogo size="sm" />
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-elevated border border-white/[0.08] text-[10px] font-semibold uppercase tracking-[0.12em] text-accent font-mono-meta">
                  <ShieldCheck size={13} weight="fill" />
                  Controle Parental
                </span>
              </div>
              <h3 className="font-display text-lg sm:text-2xl font-bold text-ink leading-tight">
                Ambiente infantil isolado e proteção global por PIN
              </h3>
              <p className="text-[13px] sm:text-[14px] text-muted leading-relaxed">
                Ative o Modo Infantil separado com histórico independente ou configure o Controle Parental geral para proteger canais, filmes e categorias +18.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                data-focusable="true"
                onClick={() => onNavigate('kids')}
                className="vistuno-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-accent text-accent-fg text-[14px] font-bold cursor-pointer"
              >
                <Smiley size={17} weight="fill" />
                Abrir Kids
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-elevated hover:bg-canvas border border-white/[0.09] text-ink text-[14px] font-semibold cursor-pointer transition"
              >
                <LockSimple size={16} weight="regular" />
                Controle Parental
              </button>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  const detailEnriched = detailMovie ? enrichedMap[detailMovie.groupKey] : undefined;

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-canvas">
      {/* TOP FILTER TABS + REFINED FLOATING "SEÇÕES" PILL */}
      <div className="px-5 sm:px-10 lg:px-14 pt-4 pb-2 flex items-center justify-between gap-3 relative z-20">
        <div className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar pr-8 tabs-fade-right min-w-0 flex-1">
          {topTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative shrink-0 pb-1.5 text-[13.5px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {tab.label}
                {active && <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-accent rounded-full" />}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-focusable="true"
          onClick={() => setCustomizeOpen(true)}
          className="shrink-0 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface/95 hover:bg-elevated border border-white/10 text-xs font-semibold text-ink transition cursor-pointer shadow-sm"
          title="Escolher e reordenar seções da página inicial"
        >
          <SlidersHorizontal size={14} weight="bold" className="text-accent" />
          <span className="hidden sm:inline">Seções</span>
        </button>
      </div>

      {/* PERMANENT FULL-BLEED CINEMATIC HERO (compact on mobile, grand on 16:9 TV/Desktop) */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative w-full min-h-[280px] sm:min-h-[440px] lg:min-h-[510px] flex items-end overflow-hidden group/hero"
      >
        {heroArtUrl && !heroImgFailed ? (
          <>
            <img
              key={`${activeHero?.id}-${heroArtUrl}`}
              src={heroArtUrl}
              alt=""
              aria-hidden="true"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setHeroImgRatio(img.naturalWidth / img.naturalHeight);
                }
              }}
              onError={() => {
                if (!heroUseRawArt && rawHeroArtUrl && rawHeroArtUrl !== upgradedHeroArtUrl) {
                  setHeroUseRawArt(true);
                } else {
                  setHeroImgFailed(true);
                }
              }}
              className={
                isHeroPortraitArt
                  ? 'absolute inset-0 w-full h-full object-cover object-center opacity-35 blur-2xl scale-110 transition-opacity duration-700'
                  : 'absolute inset-0 w-full h-full object-cover object-[68%_22%] opacity-90 vistuno-hero-kenburns'
              }
            />

            {/* When source only supplies a vertical 2:3 poster, display crisp uncropped key art on the right instead of zooming across faces */}
            {isHeroPortraitArt && (
              <div className="hidden sm:flex absolute right-10 lg:right-20 top-1/2 -translate-y-1/2 z-[5] pointer-events-none">
                <img
                  src={heroArtUrl}
                  alt=""
                  aria-hidden="true"
                  className="max-h-[320px] lg:max-h-[400px] w-auto rounded-[12px] object-contain shadow-2xl border border-white/15"
                />
              </div>
            )}
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-surface via-canvas to-canvas" />
        )}

        {/* Directional canvas masks using active theme --bg-canvas-rgb so Hero blends seamlessly into ANY chosen theme */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.88) 32%, rgb(var(--bg-canvas-rgb) / 0.34) 58%, rgb(var(--bg-canvas-rgb) / 0.06) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(0deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.58) 22%, rgb(var(--bg-canvas-rgb) / 0.04) 55%, rgb(var(--bg-canvas-rgb) / 0.22) 100%)',
          }}
        />

        {heroSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setHeroIdx((c) => (c - 1 + heroSlides.length) % heroSlides.length)}
              aria-label="Destaque anterior"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
            >
              <CaretLeft size={18} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => setHeroIdx((c) => (c + 1) % heroSlides.length)}
              aria-label="Próximo destaque"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
            >
              <CaretRight size={18} weight="bold" />
            </button>
          </>
        )}

        <div className="relative z-10 w-full px-4 sm:px-10 lg:px-14 pb-6 sm:pb-12 pt-5 sm:pt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6">
          <div key={activeHero?.id || 'empty'} className="max-w-xl lg:max-w-2xl">
            {activeHero ? (
              <>
                <h1
                  className="vistuno-hero-item vistuno-hero-item-1 font-display font-bold text-ink tracking-[-0.03em] leading-[1.03]"
                  style={{ fontSize: 'clamp(1.85rem, 4.3vw, 3.7rem)' }}
                >
                  {activeHero.title}
                </h1>

                {/* Clean 10-foot metadata row — no artificial eyebrow, no repetitive bullets */}
                <div className="vistuno-hero-item vistuno-hero-item-2 mt-3 flex flex-wrap items-center gap-2.5 text-[13px] sm:text-[14px] font-medium text-muted">
                  <span className="px-2.5 py-0.5 rounded-[6px] bg-elevated border border-white/[0.09] text-ink text-xs font-semibold">
                    {activeHero.kind === 'series' ? 'Série' : 'Filme'}
                  </span>
                  {heroYear && <span className="font-mono-meta text-ink/80">{heroYear}</span>}
                  {heroGenre && <span>{heroGenre}</span>}
                  {activeHeroEnriched?.duration && (
                    <span className="font-mono-meta">{activeHeroEnriched.duration}</span>
                  )}
                  {heroRating && parseFloat(heroRating) > 0 && (
                    <span className="px-2 py-0.5 rounded-[6px] border border-white/12 bg-surface/80 text-xs font-semibold text-ink font-mono-meta inline-flex items-center gap-1">
                      <Star size={11} weight="fill" className="text-amber-400" />
                      {parseFloat(heroRating).toFixed(1)}
                    </span>
                  )}
                </div>

                {/* Only render synopsis when genuinely provided by the source or enriched metadata */}
                {heroPlot && (
                  <p className="vistuno-hero-item vistuno-hero-item-3 mt-3 text-[14px] sm:text-[16px] leading-[1.52] text-ink/85 line-clamp-2 max-w-xl">
                    {heroPlot}
                  </p>
                )}

                <div className="vistuno-hero-item vistuno-hero-item-4 mt-5 sm:mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-focusable="true"
                    data-tv-autofocus="true"
                    onClick={() => {
                      if (activeHero.kind === 'movie' && activeHeroPrimaryMovie) {
                        onPlayMovie(activeHeroPrimaryMovie, activeHero.movieGroup?.variants[0].label);
                      } else if (activeHero.seriesItem) {
                        onOpenSeries(activeHero.seriesItem);
                      } else {
                        onNavigate('series');
                      }
                    }}
                    className="vistuno-btn-primary inline-flex items-center gap-2 px-6 sm:px-7 py-3 rounded-[10px] bg-accent text-accent-fg text-[14px] sm:text-[15px] font-bold shadow-[0_10px_28px_rgba(0,0,0,0.35)] hover:brightness-105 cursor-pointer"
                  >
                    <Play size={16} weight="fill" />
                    Assistir
                  </button>

                  {activeHeroFavId && (
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => onToggleFavorite(activeHeroFavId)}
                      className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-[10px] bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-md border border-white/[0.14] text-[13px] sm:text-[15px] font-semibold text-ink transition cursor-pointer"
                    >
                      {heroIsFav ? (
                        <Heart size={15} weight="fill" className="text-live" />
                      ) : (
                        <Plus size={15} weight="bold" />
                      )}
                      {heroIsFav ? 'Na Lista' : 'Minha Lista'}
                    </button>
                  )}

                  {activeHero.movieGroup && (
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => {
                        setDetailMovie(activeHero.movieGroup!);
                        setSelectedVariantIdx(0);
                      }}
                      className="hidden sm:inline-flex items-center gap-1.5 px-4 py-3 rounded-[10px] text-[14px] font-medium text-muted hover:text-ink hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      <Info size={17} weight="regular" />
                      Detalhes
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">VISTUNO</p>
                <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold text-ink">
                  Seu catálogo organizado em um só lugar.
                </h1>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => onNavigate('live')}
                  className="mt-5 inline-flex items-center gap-2 px-6 py-3 rounded-[8px] bg-accent text-accent-fg text-[15px] font-bold cursor-pointer"
                >
                  <Television size={18} weight="fill" />
                  Abrir TV ao Vivo
                </button>
              </div>
            )}
          </div>

          {heroSlides.length > 1 && (
            <div className="flex flex-col sm:items-end gap-2 shrink-0">
              <div className="flex items-center gap-2.5 text-[10px] font-mono-meta text-muted/85 tracking-wider">
                {heroExternalCredit && <span>{heroExternalCredit}</span>}
                <span>
                  {String(safeHeroIdx + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === safeHeroIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setHeroIdx(idx)}
                      aria-label={`Slide ${idx + 1}: ${slide.title}`}
                      className={`relative h-[3px] rounded-full overflow-hidden transition-all cursor-pointer ${
                        isActive ? 'w-10 bg-white/25' : 'w-3 bg-white/20 hover:bg-white/40'
                      }`}
                    >
                      {isActive && (
                        <span
                          key={`${safeHeroIdx}-${heroPaused ? 'p' : 'r'}-${homePrefs.carouselIntervalSec}`}
                          style={
                            {
                              '--hero-duration': `${homePrefs.carouselIntervalSec || 12}s`,
                            } as React.CSSProperties
                          }
                          className={`block h-full w-full bg-accent rounded-full ${
                            heroPaused || homePrefs.carouselIntervalSec === 0 ? '' : 'hero-progress-fill'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* DYNAMICALLY ORDERED RAILS — Generous editorial spacing rhythm */}
      <div className="px-5 sm:px-10 lg:px-14 pt-6 pb-16 space-y-10 sm:space-y-12">
        {homePrefs.sectionOrder.map((secId) => renderSection(secId))}
      </div>

      {/* TV-FIRST FLOATING HOME CUSTOMIZER DRAWER — Animated, Rounded, Switches + Reorder */}
      {customizeOpen && (() => {
        const visibleCount = homePrefs.sectionOrder.filter((id) => {
          const m = SECTION_META[id];
          return m && Boolean(homePrefs[m.toggleKey]);
        }).length;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end p-2.5 sm:p-4"
            onClick={() => setCustomizeOpen(false)}
          >
            <div
              data-tv-scope="modal"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full rounded-[22px] bg-surface/98 border border-white/10 flex flex-col shadow-2xl overflow-hidden vistuno-drawer-in"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal size={16} weight="bold" className="text-accent shrink-0" />
                    <h2 className="font-display text-base font-bold text-ink truncate">Personalizar Início</h2>
                  </div>
                  <p className="text-[11px] text-muted mt-0.5 tabular-nums">
                    {visibleCount} de {homePrefs.sectionOrder.length} seções visíveis • Use ↑ ↓ para reordenar
                  </p>
                </div>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setCustomizeOpen(false)}
                  aria-label="Fechar Personalizar Início"
                  className="w-9 h-9 rounded-[10px] bg-elevated hover:bg-elevated/80 text-ink flex items-center justify-center cursor-pointer shrink-0 transition"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
                {homePrefs.sectionOrder.map((secId, idx) => {
                  const meta = SECTION_META[secId];
                  if (!meta) return null;
                  const checked = Boolean(homePrefs[meta.toggleKey]);
                  return (
                    <div
                      key={secId}
                      className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[12px] border transition ${
                        checked
                          ? 'bg-elevated/80 border-white/10'
                          : 'bg-canvas/70 border-white/[0.06] opacity-70'
                      }`}
                    >
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        data-focusable="true"
                        onClick={() => onUpdateHomePrefs({ [meta.toggleKey]: !checked })}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <span className="text-[10px] font-mono font-bold text-muted w-5 text-center shrink-0 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${
                            checked ? 'bg-accent' : 'bg-surface border border-white/15'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform shadow ${
                              checked ? 'translate-x-4 bg-accent-fg' : 'translate-x-0 bg-muted'
                            }`}
                          />
                        </span>
                        <span
                          className={`text-[13px] font-semibold truncate ${
                            checked ? 'text-ink' : 'text-muted'
                          }`}
                        >
                          {meta.label}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-focusable="true"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          aria-label={`Mover ${meta.label} para cima`}
                          className="w-8 h-8 rounded-[8px] bg-surface hover:bg-canvas border border-white/10 text-ink disabled:opacity-25 flex items-center justify-center cursor-pointer transition"
                        >
                          <ArrowUp size={13} weight="bold" />
                        </button>
                        <button
                          type="button"
                          data-focusable="true"
                          disabled={idx === homePrefs.sectionOrder.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          aria-label={`Mover ${meta.label} para baixo`}
                          className="w-8 h-8 rounded-[8px] bg-surface hover:bg-canvas border border-white/10 text-ink disabled:opacity-25 flex items-center justify-center cursor-pointer transition"
                        >
                          <ArrowDown size={13} weight="bold" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 border-t border-white/10 bg-canvas/50">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => {
                    setCustomizeOpen(false);
                    onNavigate('settings');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[10px] bg-elevated hover:bg-elevated/80 border border-white/10 text-xs font-semibold text-ink cursor-pointer transition"
                >
                  <Gear size={15} weight="regular" className="text-accent" />
                  Velocidade do carrossel e artes HD em Configurações
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MOVIE DETAIL MODAL WITH REAL ENRICHED DETAILS & PROVENANCE */}
      {detailMovie && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetailMovie(null)}
        >
          <div
            data-tv-scope="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="vistuno-modal-in vistuno-dock-surface w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto bg-surface border border-white/[0.09] rounded-t-[20px] sm:rounded-[18px] flex flex-col sm:flex-row pb-safe sm:pb-0"
          >
            <div className="sm:w-56 bg-canvas shrink-0 relative overflow-hidden flex items-center justify-center sm:block py-4 sm:py-0">
              {detailMovie.poster || detailEnriched?.poster ? (
                <>
                  <img
                    src={detailMovie.poster || detailEnriched?.poster}
                    alt=""
                    aria-hidden="true"
                    className="sm:hidden absolute inset-0 w-full h-full object-cover opacity-30 blur-2xl scale-110 pointer-events-none"
                  />
                  <div className="sm:hidden absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-surface pointer-events-none" />
                  <img
                    src={detailMovie.poster || detailEnriched?.poster}
                    alt={detailMovie.cleanTitle}
                    className="relative z-10 max-h-60 sm:max-h-none w-auto sm:w-full h-auto sm:h-full object-contain sm:object-cover rounded-[8px] sm:rounded-none shadow-2xl sm:shadow-none border border-white/10 sm:border-0"
                  />
                </>
              ) : (
                <div className="w-full h-44 sm:h-full flex items-center justify-center text-muted">
                  <FilmSlate size={42} weight="regular" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setDetailMovie(null)}
                className="sm:hidden absolute top-3 right-3 z-20 p-2 rounded-full bg-black/75 text-white cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-ink">
                      {detailMovie.cleanTitle}
                    </h2>
                    <p className="text-[13px] text-muted mt-1 tabular-nums">
                      {(detailMovie.year || detailEnriched?.year) ? `${detailMovie.year || detailEnriched?.year} • ` : ''}
                      {detailEnriched?.genre || detailMovie.categoryName}
                      {detailEnriched?.duration ? ` • ${detailEnriched.duration}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailMovie(null)}
                    className="hidden sm:block p-1.5 rounded-[8px] text-muted hover:text-ink hover:bg-white/10 cursor-pointer"
                  >
                    <X size={18} weight="bold" />
                  </button>
                </div>

                {(detailMovie.plot || detailEnriched?.plot) && (
                  <p className="mt-3 text-[14px] text-ink/85 leading-relaxed">
                    {detailMovie.plot || detailEnriched?.plot}
                  </p>
                )}

                {detailEnriched?.cast && (
                  <p className="mt-2 text-[12px] text-muted line-clamp-2">
                    <strong className="text-ink font-medium">Elenco:</strong> {detailEnriched.cast}
                  </p>
                )}

                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted mb-2">
                    Versões disponíveis na sua fonte ({detailMovie.variants.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detailMovie.variants.map((v, idx) => (
                      <button
                        key={v.item.id}
                        type="button"
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold border transition cursor-pointer ${
                          selectedVariantIdx === idx
                            ? 'bg-accent text-accent-fg border-transparent font-bold'
                            : 'bg-elevated border-white/10 text-ink'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>

                {detailEnriched && (
                  <div className="mt-4 pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span className="truncate">
                      Origem dos detalhes: {detailEnriched.attribution} ({Math.round(detailEnriched.confidence * 100)}%)
                    </span>
                    {detailEnriched.provider === 'tmdb_user_key' && (
                      <button
                        type="button"
                        onClick={() => {
                          removeCachedMetadata(detailMovie.groupKey);
                          setEnrichedMap((prev) => {
                            const next = { ...prev };
                            delete next[detailMovie.groupKey];
                            return next;
                          });
                        }}
                        className="inline-flex items-center gap-1 text-live hover:underline shrink-0 cursor-pointer"
                        title="Desassociar metadado externo incorreto"
                      >
                        <Trash size={12} weight="regular" />
                        Desassociar
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-white/10 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const chosen = detailMovie.variants[selectedVariantIdx] || detailMovie.variants[0];
                    onPlayMovie(chosen.item, chosen.label);
                    setDetailMovie(null);
                  }}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-accent text-accent-fg text-sm font-bold cursor-pointer"
                >
                  <Play size={16} weight="fill" />
                  Assistir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const chosen = detailMovie.variants[selectedVariantIdx] || detailMovie.variants[0];
                    onToggleFavorite(chosen.item.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
                >
                  <Heart
                    size={16}
                    weight={
                      favorites.has((detailMovie.variants[selectedVariantIdx] || detailMovie.variants[0]).item.id)
                        ? 'fill'
                        : 'regular'
                    }
                    className={
                      favorites.has((detailMovie.variants[selectedVariantIdx] || detailMovie.variants[0]).item.id)
                        ? 'text-live'
                        : ''
                    }
                  />
                  Minha Lista
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
