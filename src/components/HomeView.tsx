import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowClockwise,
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
  Sparkle,
  Star,
  Television,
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
  resolveEnrichedMetadata,
  upgradeKnownImageUrl,
} from '../services/metadataEnricher';
import { buildSmartGenreRails } from '../utils/homeRecommender';
import { HERO_PROMO_SLIDES, resolvePromoImageUrl, type HeroPromoSlide } from '../config/heroPromos';
import { FEATURE_FLAGS } from '../config/featureFlags';
import { ScrollRail } from './ScrollRail';
import { Top10Rank } from './Top10Rank';
import { MovieDetailScreen } from './MovieDetailScreen';
import { getLongPressCardProps } from '../utils/tvContextMenu';

interface HomeViewProps {
  activeProfileId?: string;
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
  onPlayMovie: (movie: VodItem, variantLabel?: string, restart?: boolean) => void;
  onOpenSeries: (seriesItem: SeriesItem) => void;
  onPlayHistoryEntry: (entry: WatchHistoryEntry) => void;
  onToggleFavorite: (id: string) => void;
}

interface HeroItem {
  id: string;
  itemId: string;
  kind: 'movie' | 'series' | 'promo';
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
  promoSlide?: HeroPromoSlide;
  score: number;
}

// Preserves exact scroll position & focused card across Movie detail overlays and Series navigation returns
let savedHomeScrollTop = 0;
let savedHomeCardKey: string | null = null;

const SECTION_META: Record<HomeSectionId, { label: string; toggleKey: keyof HomePreferences }> = {
  top10: { label: 'Top 10 Destaques VISTUNO', toggleKey: 'showTop10' },
  liveRail: { label: 'TV ao vivo agora', toggleKey: 'showLiveRail' },
  recentlyAdded: { label: 'Filmes recém-adicionados', toggleKey: 'showRecentlyAdded' },
  seriesRail: { label: 'Séries recém-adicionadas', toggleKey: 'showSeriesRail' },
  collections: { label: 'Explorar por estilo (IA 24h por perfil)', toggleKey: 'showCollections' },
  continueWatching: { label: 'Continuar assistindo', toggleKey: 'showContinueWatching' },
  favoriteChannels: { label: 'Canais favoritos', toggleKey: 'showFavoriteChannels' },
  quickSpaces: { label: 'Seus espaços', toggleKey: 'showQuickSpaces' },
  featuredRow: { label: 'Destaques VISTUNO', toggleKey: 'showFeaturedRow' },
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
  activeProfileId = 'profile_main',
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
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [refreshPulse, setRefreshPulse] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroDir, setHeroDir] = useState<'next' | 'prev'>('next');
  const [prevHeroLayer, setPrevHeroLayer] = useState<{
    id: string;
    artUrl?: string;
    isPortrait: boolean;
    promoGradient?: string;
  } | null>(null);
  const prevHeroTimerRef = useRef<number | null>(null);
  const heroPagerRef = useRef<HTMLDivElement | null>(null);
  const lastHeroArtRef = useRef<{
    id: string;
    artUrl?: string;
    isPortrait: boolean;
    promoGradient?: string;
  } | null>(null);
  const [heroPaused, setHeroPaused] = useState(false);

  const effectiveSeed = dayKey + refreshNonce * 131;

  const handleRefreshRecommendations = () => {
    setRefreshNonce((n) => n + 1);
    setHeroIdx(0);
    setRefreshPulse(true);
    window.setTimeout(() => setRefreshPulse(false), 900);
  };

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
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [detailMovie, setDetailMovie] = useState<GroupedVod | null>(null);
  const [enrichedMap, setEnrichedMap] = useState<Record<string, EnrichedMetadataRecord>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const rememberHomeAnchor = (cardKey?: string) => {
    if (scrollContainerRef.current) {
      savedHomeScrollTop = scrollContainerRef.current.scrollTop;
    }
    if (cardKey) {
      savedHomeCardKey = cardKey;
    }
  };

  const restoreHomeAnchor = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (savedHomeScrollTop > 0) {
      container.scrollTop = savedHomeScrollTop;
    }
    if (savedHomeCardKey) {
      const targetKey = savedHomeCardKey;
      window.requestAnimationFrame(() => {
        if (scrollContainerRef.current && savedHomeScrollTop > 0) {
          scrollContainerRef.current.scrollTop = savedHomeScrollTop;
        }
        const el = scrollContainerRef.current?.querySelector<HTMLElement>(
          `[data-home-card-key="${CSS.escape(targetKey)}"]`
        );
        if (el) {
          el.focus({ preventScroll: true });
        }
      });
    }
  };

  // Restore exact Home scroll & card when returning from a Series opened on Home
  useEffect(() => {
    if (savedHomeScrollTop > 0 || savedHomeCardKey) {
      restoreHomeAnchor();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openMovieFromHome = (g: GroupedVod, cardKey: string) => {
    rememberHomeAnchor(cardKey);
    setDetailMovie(g);
  };

  const closeMovieDetailToHome = () => {
    setDetailMovie(null);
    window.requestAnimationFrame(() => restoreHomeAnchor());
  };

  const openSeriesFromHome = (s: SeriesItem, cardKey: string) => {
    rememberHomeAnchor(cardKey);
    onOpenSeries(s);
  };

  // TV hardware Back closes Home overlays (movie details or sections drawer) before navigating back
  useEffect(() => {
    const onTvBack = (ev: Event) => {
      if (detailMovie) {
        ev.preventDefault();
        closeMovieDetailToHome();
      } else if (customizeOpen) {
        ev.preventDefault();
        setCustomizeOpen(false);
      }
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const heroSlides = useMemo<HeroItem[]>(() => {
    const movieCandidates: HeroItem[] = safeMovies.map((g) => {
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
        score: scoreMovieHero(g, effectiveSeed),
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
      score: scoreSeriesHero(s, effectiveSeed),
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
    const activePromos = HERO_PROMO_SLIDES.filter((p) => p.enabled);
    const maxMediaSlots = Math.max(8, 12 - activePromos.length);
    for (const item of pool) {
      if (chosen.length >= maxMediaSlots) break;
      const c = catCount.get(item.categoryId) || 0;
      if (c >= 2 && pool.length > 16) continue;
      chosen.push(item);
      catCount.set(item.categoryId, c + 1);
    }
    const baseSlides = chosen.length > 0 ? chosen : pool.slice(0, maxMediaSlots);
    const mergedSlides = [...baseSlides];

    // Insert pre-configured Hero Promo / Announcement banners (e.g. VISTUNO KIDS) at their target slot
    for (const promo of activePromos) {
      const promoItem: HeroItem = {
        id: promo.id,
        itemId: promo.id,
        kind: 'promo',
        title: promo.title,
        rawTitle: promo.title,
        categoryId: '__promo__',
        categoryName: promo.badge,
        plot: promo.subtitle,
        backdrop: resolvePromoImageUrl(promo.imageFile),
        tags: [promo.badge],
        promoSlide: promo,
        score: 999,
      };
      const idx = Math.min(promo.positionIndex, mergedSlides.length);
      mergedSlides.splice(idx, 0, promoItem);
    }

    return mergedSlides.slice(0, 12);
  }, [safeMovies, safeSeries, homePrefs.heroSource, effectiveSeed]);

  useEffect(() => {
    setHeroIdx(0);
  }, [homePrefs.heroSource, activeProfileId]);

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
        if (slide.kind === 'promo') continue;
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

  const goToHeroSlide = useCallback(
    (nextIndex: number, explicitDir?: 'next' | 'prev') => {
      if (heroSlides.length <= 1) return;
      const total = heroSlides.length;
      const normalized = ((nextIndex % total) + total) % total;
      if (normalized === safeHeroIdx) return;
      const dir =
        explicitDir ||
        (normalized > safeHeroIdx || (safeHeroIdx === total - 1 && normalized === 0) ? 'next' : 'prev');
      setHeroDir(dir);
      setHeroIdx(normalized);
    },
    [heroSlides.length, safeHeroIdx]
  );

  useEffect(() => {
    const pagerEl = heroPagerRef.current;
    if (!pagerEl) return;
    const onHeroStep = (ev: Event) => {
      const dir = (ev as CustomEvent<{ dir?: 'next' | 'prev' }>).detail?.dir;
      if (dir === 'next') {
        goToHeroSlide(safeHeroIdx + 1, 'next');
      } else if (dir === 'prev') {
        goToHeroSlide(safeHeroIdx - 1, 'prev');
      }
    };
    pagerEl.addEventListener('vistuno:hero-step', onHeroStep);
    return () => pagerEl.removeEventListener('vistuno:hero-step', onHeroStep);
  }, [goToHeroSlide, safeHeroIdx]);

  // Auto-rotate carousel at configured interval (default 15s, pauses on hover/modal)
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
      setHeroDir('next');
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

  // Keep previous Hero backdrop visible underneath during 680ms crossfade (ZERO flash/cut!)
  useEffect(() => {
    if (!activeHero) return;
    const prev = lastHeroArtRef.current;
    if (prev && prev.id !== activeHero.id) {
      setPrevHeroLayer(prev);
      if (prevHeroTimerRef.current) window.clearTimeout(prevHeroTimerRef.current);
      prevHeroTimerRef.current = window.setTimeout(() => {
        setPrevHeroLayer(null);
      }, 700);
    }
    lastHeroArtRef.current = {
      id: activeHero.id,
      artUrl: heroArtUrl,
      isPortrait: isHeroPortraitArt,
      promoGradient: activeHero.promoSlide?.fallbackGradient,
    };
  }, [activeHero?.id, heroArtUrl, isHeroPortraitArt, activeHero?.promoSlide?.fallbackGradient]);

  useEffect(() => {
    return () => {
      if (prevHeroTimerRef.current) window.clearTimeout(prevHeroTimerRef.current);
    };
  }, []);

  // Preload adjacent Hero slide artwork in browser cache so next/prev crossfade is instant
  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const nextSlide = heroSlides[(safeHeroIdx + 1) % heroSlides.length];
    const prevSlide = heroSlides[(safeHeroIdx - 1 + heroSlides.length) % heroSlides.length];
    [nextSlide, prevSlide].forEach((slide) => {
      const rec = enrichedMap[slide.id];
      const raw = rec?.backdrop || slide.backdrop || rec?.poster || slide.poster;
      const upgraded = upgradeKnownImageUrl(raw, 'w1280') || raw;
      if (upgraded) {
        const img = new Image();
        img.src = upgraded;
      }
    });
  }, [safeHeroIdx, heroSlides, enrichedMap]);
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
    return [...safeMovies].sort((a, b) => scoreMovieHero(b, effectiveSeed) - scoreMovieHero(a, effectiveSeed)).slice(0, 16);
  }, [safeMovies, effectiveSeed]);

  const top10Movies = useMemo(() => featuredMovies.slice(0, 10), [featuredMovies]);

  const recentlyAdded = useMemo(() => {
    return [...safeMovies]
      .sort((a, b) => {
        const addB = Number(b.variants[0]?.item.added || 0);
        const addA = Number(a.variants[0]?.item.added || 0);
        if (addB !== addA) return addB - addA;
        return parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10);
      })
      .slice(0, 16);
  }, [safeMovies]);

  const recentSeries = useMemo(() => {
    return [...safeSeries]
      .sort((a, b) => {
        const yrB = parseInt(b.year || '0', 10);
        const yrA = parseInt(a.year || '0', 10);
        if (yrB !== yrA) return yrB - yrA;
        return parseFloat(b.rating || '0') - parseFloat(a.rating || '0');
      })
      .slice(0, 16);
  }, [safeSeries]);

  const smartGenreRails = useMemo(
    () =>
      buildSmartGenreRails({
        movies: safeMovies,
        series: safeSeries,
        history,
        favorites,
        liveEnrichedMap: enrichedMap,
        parentalConfig,
        parentalUnlocked,
        dayKey: effectiveSeed,
        profileId: activeProfileId,
        maxRails: 8,
        itemsPerRail: 14,
      }),
    [safeMovies, safeSeries, history, favorites, enrichedMap, parentalConfig, parentalUnlocked, effectiveSeed, activeProfileId]
  );

  // Keep vodCategories prop referenced cleanly for interface compatibility
  void vodCategories;

  const featuredChannels = useMemo(() => {
    const MOVIE_CHANNEL_RX =
      /\b(telecine|tc\s|hbo|megapix|cinemax|paramount|universal|warner|tnt|space|axn|star\s*channel|syfy|amc|filmes|cinema|movie|pipoca|cult|action|fun|touch|premium)\b/i;
    const movieChannels = safeChannels.filter((g) =>
      MOVIE_CHANNEL_RX.test(`${g.cleanName} ${g.categoryName}`)
    );
    const others = safeChannels.filter(
      (g) => !MOVIE_CHANNEL_RX.test(`${g.cleanName} ${g.categoryName}`)
    );
    return [...movieChannels, ...others].slice(0, 14);
  }, [safeChannels]);

  const now = Date.now();
  const getLiveProgramTitle = (ch: LiveChannel): string => {
    const list = epgByChannel[ch.epgChannelId || ''] || epgByChannel[ch.id] || [];
    const current = list.find((p) => p.start <= now && p.end >= now) || list[0];
    return current?.title || ch.categoryName;
  };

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
                  {...getLongPressCardProps({
                    kind: entry.mediaType,
                    id: entry.id,
                    title: entry.title,
                    subtitle: entry.subtitle,
                    poster: entry.poster,
                    historyId: entry.id,
                  })}
                  onClick={() => onPlayHistoryEntry(entry)}
                  className="snap-start w-56 shrink-0 text-left cursor-pointer rounded-[10px] group"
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
        // Removed per streamlined TV Home design
        return null;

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
                  {...getLongPressCardProps({
                    kind: 'live',
                    id: primary.id,
                    title: g.cleanName,
                    subtitle: g.categoryName,
                    poster: g.logo,
                    epgNowTitle: getLiveProgramTitle(primary),
                    liveChannel: primary,
                  })}
                  onClick={() => onPlayChannel(primary)}
                  className="snap-start w-56 shrink-0 rounded-[10px] bg-surface border border-white/10 p-3.5 text-left cursor-pointer flex items-center gap-3"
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
        // Unified into Top 10 Destaques VISTUNO to avoid duplicate highlight rails
        return null;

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
                  {...getLongPressCardProps({
                    kind: 'live',
                    id: primary.id,
                    title: g.cleanName,
                    subtitle: g.categoryName,
                    poster: g.logo,
                    epgNowTitle: getLiveProgramTitle(primary),
                    liveChannel: primary,
                  })}
                  onClick={() => onPlayChannel(primary)}
                  className="vistuno-card-surface group snap-start w-56 shrink-0 rounded-[14px] bg-surface hover:bg-elevated border border-white/[0.07] p-3.5 text-left cursor-pointer flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-live font-mono-meta">
                      <span className="w-1.5 h-1.5 rounded-full bg-live" />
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
            title="Top 10 Destaques VISTUNO"
            actionLabel="Explorar filmes"
            onAction={() => onNavigate('movies')}
          >
            {top10Movies.map((g, idx) => (
              <button
                key={`top10-${g.groupKey}`}
                type="button"
                data-focusable="true"
                data-home-card-key={`top10-${g.groupKey}`}
                {...getLongPressCardProps({
                  kind: 'movie',
                  id: g.variants[0]?.item.id || g.groupKey,
                  title: g.cleanTitle,
                  subtitle: g.categoryName,
                  year: g.year,
                  rating: g.rating,
                  poster: g.poster,
                  movieGroup: g,
                  onOpenDetails: () => openMovieFromHome(g, `top10-${g.groupKey}`),
                })}
                onClick={() => openMovieFromHome(g, `top10-${g.groupKey}`)}
                className="group snap-start shrink-0 flex items-end text-left cursor-pointer rounded-[12px] pr-1"
              >
                <div className="-mr-4 sm:-mr-5 z-10 pb-5 pointer-events-none">
                  <Top10Rank rank={idx + 1} />
                </div>
                <div className="w-32">
                  <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
                    {g.poster ? (
                      <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-elevated text-muted">
                        <FilmSlate size={24} weight="regular" />
                      </div>
                    )}
                    {g.variants.length > 1 && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-[10px] font-semibold text-accent font-mono-meta">
                        {g.variants.length}x
                      </span>
                    )}
                    {g.rating && parseFloat(g.rating) > 0 && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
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
            title="Filmes recém-adicionados"
            actionLabel={`Todos (${safeMovies.length})`}
            onAction={() => onNavigate('movies')}
          >
            {recentlyAdded.map((g) => (
              <button
                key={`recent-${g.groupKey}`}
                type="button"
                data-focusable="true"
                data-home-card-key={`recent-${g.groupKey}`}
                {...getLongPressCardProps({
                  kind: 'movie',
                  id: g.variants[0]?.item.id || g.groupKey,
                  title: g.cleanTitle,
                  subtitle: g.categoryName,
                  year: g.year,
                  rating: g.rating,
                  poster: g.poster,
                  movieGroup: g,
                  onOpenDetails: () => openMovieFromHome(g, `recent-${g.groupKey}`),
                })}
                onClick={() => openMovieFromHome(g, `recent-${g.groupKey}`)}
                className="group snap-start w-36 shrink-0 text-left cursor-pointer rounded-[12px]"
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
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-[10px] font-semibold text-accent font-mono-meta">
                      {g.variants.length}x
                    </span>
                  )}
                  {g.rating && parseFloat(g.rating) > 0 && (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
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
        if (!homePrefs.showSeriesRail || recentSeries.length === 0) return null;
        return (
          <ScrollRail
            key={sectionId}
            title="Séries recém-adicionadas"
            actionLabel={`Todas (${safeSeries.length})`}
            onAction={() => onNavigate('series')}
          >
            {recentSeries.map((s) => (
              <button
                key={s.id}
                type="button"
                data-focusable="true"
                data-home-card-key={`series-${s.id}`}
                {...getLongPressCardProps({
                  kind: 'series',
                  id: s.id,
                  title: s.name,
                  subtitle: s.genre || s.categoryName,
                  year: s.year,
                  rating: s.rating,
                  poster: s.poster,
                  seriesItem: s,
                })}
                onClick={() => openSeriesFromHome(s, `series-${s.id}`)}
                className="group snap-start w-36 shrink-0 text-left cursor-pointer rounded-[12px]"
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
                    <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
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
        if (!homePrefs.showCollections || smartGenreRails.length === 0) return null;
        return (
          <div key={sectionId} className="space-y-8">
            {smartGenreRails.map((rail) => (
              <ScrollRail
                key={`smart-genre-${rail.id}`}
                title={rail.title}
                hideControls={true}
              >
                {rail.items.map((item) => {
                  const cardKey = `${rail.id}-${item.id}`;
                  return (
                  <button
                    key={cardKey}
                    type="button"
                    data-focusable="true"
                    data-home-card-key={cardKey}
                    {...getLongPressCardProps({
                      kind: item.kind,
                      id:
                        item.kind === 'movie'
                          ? item.movieGroup?.variants[0]?.item.id || item.id
                          : item.seriesItem?.id || item.id,
                      title: item.title,
                      subtitle: item.subtitle,
                      rating: item.rating,
                      poster: item.poster,
                      movieGroup: item.movieGroup,
                      seriesItem: item.seriesItem,
                      onOpenDetails:
                        item.kind === 'movie' && item.movieGroup
                          ? () => openMovieFromHome(item.movieGroup!, cardKey)
                          : undefined,
                    })}
                    onClick={() => {
                      if (item.kind === 'movie' && item.movieGroup) {
                        openMovieFromHome(item.movieGroup, cardKey);
                      } else if (item.seriesItem) {
                        openSeriesFromHome(item.seriesItem, cardKey);
                      }
                    }}
                    className="group snap-start w-36 shrink-0 text-left cursor-pointer rounded-[12px]"
                  >
                    <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
                      {item.poster ? (
                        <img
                          src={item.poster}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-elevated text-muted">
                          {item.kind === 'series' ? (
                            <MonitorPlay size={24} weight="regular" className="opacity-60 mb-1.5" />
                          ) : (
                            <FilmSlate size={24} weight="regular" className="opacity-60 mb-1.5" />
                          )}
                          <span className="text-[11px] line-clamp-3">{item.title}</span>
                        </div>
                      )}
                      {item.kind === 'series' ? (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-[9px] font-bold uppercase tracking-wider text-ink font-mono-meta">
                          Série
                        </span>
                      ) : item.variantsCount && item.variantsCount > 1 ? (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-[10px] font-semibold text-accent font-mono-meta">
                          {item.variantsCount}x
                        </span>
                      ) : null}
                      {item.rating && parseFloat(item.rating) > 0 && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[6px] bg-canvas/90 border border-white/12 text-ink text-[10px] font-semibold font-mono-meta">
                          <Star size={9} weight="fill" className="text-amber-400" />
                          {parseFloat(item.rating).toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="pt-2.5 px-0.5">
                      <p className="text-[12px] sm:text-[14px] font-semibold text-ink truncate leading-snug group-hover:text-accent transition-colors">
                        {item.title}
                      </p>
                      <p className="text-[11px] sm:text-[12px] text-muted truncate mt-0.5 font-mono-meta">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                  );
                })}
              </ScrollRail>
            ))}
          </div>
        );

      case 'kidsCard':
        // Detached via FEATURE_FLAGS.kids (source preserved in repository)
        if (!FEATURE_FLAGS.kids || !homePrefs.showKidsCard) return null;
        return null;

      default:
        return null;
    }
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden bg-canvas">
      <div
        ref={scrollContainerRef}
        data-tv-zone={detailMovie ? undefined : 'content'}
        aria-hidden={detailMovie ? 'true' : undefined}
        style={detailMovie ? { visibility: 'hidden' } : undefined}
        className="flex-1 overflow-y-auto overflow-x-hidden bg-canvas"
      >
      {/* FULL-BLEED CINEMATIC HERO EDGE-TO-EDGE — Calibrated 4K Smart TV proportions + Crossfade */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative w-full h-[48vh] min-h-[250px] max-h-[410px] flex items-end overflow-hidden group/hero"
      >
        {/* Previous slide under-layer held smoothly during crossfade (eliminates blank frame/cut!) */}
        {prevHeroLayer && (
          <div className="absolute inset-0 z-0 pointer-events-none">
            {prevHeroLayer.promoGradient && (
              <div className="absolute inset-0" style={{ background: prevHeroLayer.promoGradient }} />
            )}
            {prevHeroLayer.artUrl && (
              <img
                src={prevHeroLayer.artUrl}
                alt=""
                aria-hidden="true"
                className={
                  prevHeroLayer.isPortrait
                    ? 'absolute inset-0 w-full h-full object-cover object-center opacity-25 scale-105'
                    : 'absolute inset-0 w-full h-full object-cover object-[66%_22%] opacity-100 brightness-[1.12] contrast-[1.03] saturate-[1.06]'
                }
                style={
                  !prevHeroLayer.isPortrait
                    ? {
                        maskImage:
                          'linear-gradient(90deg, transparent 0%, black 16%, black 88%, transparent 100%)',
                        WebkitMaskImage:
                          'linear-gradient(90deg, transparent 0%, black 16%, black 88%, transparent 100%)',
                      }
                    : undefined
                }
              />
            )}
          </div>
        )}
        {/* Ultra-minimalist "Seções" ghost button in top-right of Hero */}
        <button
          type="button"
          data-focusable="true"
          onClick={() => setCustomizeOpen(true)}
          className="tv-pill-focus absolute top-4 right-5 sm:right-10 lg:right-14 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-transparent hover:bg-white/[0.08] text-[11px] font-medium text-ink/55 hover:text-ink transition-colors cursor-pointer"
          title="Escolher e reordenar seções da página inicial"
        >
          <SlidersHorizontal size={13} weight="regular" className="text-accent/85" />
          <span className="hidden sm:inline">Seções</span>
        </button>
        {activeHero?.kind === 'promo' && activeHero.promoSlide ? (
          <>
            {/* Always render fallback gradient underneath so there is zero flash while image loads */}
            <div
              className="absolute inset-0"
              style={{ background: activeHero.promoSlide.fallbackGradient }}
            />
            {heroArtUrl && !heroImgFailed && (
              <img
                key={`promo-${activeHero.id}-${heroArtUrl}`}
                src={heroArtUrl}
                alt={activeHero.title}
                onError={() => setHeroImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover object-right lg:object-center opacity-100 brightness-[1.06] contrast-[1.03]"
              />
            )}
          </>
        ) : heroArtUrl && !heroImgFailed ? (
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
                  ? 'absolute inset-0 z-[1] w-full h-full object-cover object-center opacity-25 scale-105 brightness-[1.08] vistuno-hero-bg-in'
                  : 'absolute inset-0 z-[1] w-full h-full object-cover object-[66%_22%] opacity-100 brightness-[1.12] contrast-[1.03] saturate-[1.06] vistuno-hero-bg-in'
              }
              style={
                !isHeroPortraitArt
                  ? {
                      maskImage:
                        'linear-gradient(90deg, transparent 0%, black 16%, black 88%, transparent 100%)',
                      WebkitMaskImage:
                        'linear-gradient(90deg, transparent 0%, black 16%, black 88%, transparent 100%)',
                    }
                  : undefined
              }
            />

            {/* When source only supplies a vertical 2:3 poster, blend it seamlessly on the right with feathered masks — ZERO hard borders */}
            {isHeroPortraitArt && (
              <div
                className="hidden sm:block absolute right-0 top-0 bottom-0 w-[62%] lg:w-[56%] z-[4] pointer-events-none overflow-hidden"
                style={{
                  maskImage:
                    'linear-gradient(90deg, transparent 0%, black 26%, black 84%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(90deg, transparent 0%, black 26%, black 84%, transparent 100%)',
                }}
              >
                <img
                  src={heroArtUrl}
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-cover object-[50%_18%] brightness-[1.12] contrast-[1.04] saturate-[1.08]"
                  style={{
                    maskImage:
                      'linear-gradient(180deg, transparent 0%, black 12%, black 82%, transparent 100%)',
                    WebkitMaskImage:
                      'linear-gradient(180deg, transparent 0%, black 12%, black 82%, transparent 100%)',
                  }}
                />
              </div>
            )}
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-surface via-canvas to-canvas" />
        )}

        {/* Luminous Cinema Edge Feathering — softer right edge on promo banners so full 16:9 illustrations shine clearly */}
        <div
          className="absolute inset-0 z-[5] pointer-events-none"
          style={{
            background:
              activeHero?.kind === 'promo'
                ? 'linear-gradient(90deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.72) 22%, rgb(var(--bg-canvas-rgb) / 0.16) 44%, transparent 58%, transparent 94%, rgb(var(--bg-canvas-rgb) / 0.55) 100%)'
                : 'linear-gradient(90deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.78) 24%, rgb(var(--bg-canvas-rgb) / 0.22) 48%, transparent 66%, transparent 86%, rgb(var(--bg-canvas-rgb) / 0.72) 96%, var(--bg-canvas) 100%)',
          }}
        />
        <div
          className="absolute inset-0 z-[5] pointer-events-none"
          style={{
            background:
              'linear-gradient(0deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.56) 15%, transparent 40%, transparent 86%, rgb(var(--bg-canvas-rgb) / 0.45) 100%)',
          }}
        />

        {heroSlides.length > 1 && (
          <>
            <button
              type="button"
              data-tv-skip="true"
              onClick={() => goToHeroSlide(safeHeroIdx - 1, 'prev')}
              aria-label="Destaque anterior"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
            >
              <CaretLeft size={18} weight="bold" />
            </button>
            <button
              type="button"
              data-tv-skip="true"
              onClick={() => goToHeroSlide(safeHeroIdx + 1, 'next')}
              aria-label="Próximo destaque"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-[8px] bg-surface/85 hover:bg-elevated border border-white/10 text-ink items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
            >
              <CaretRight size={18} weight="bold" />
            </button>
          </>
        )}

        <div className="relative z-10 w-full px-6 sm:px-10 lg:px-14 pb-6 sm:pb-8 pt-5 flex flex-row items-end justify-between gap-6">
          <div
            key={activeHero?.id || 'empty'}
            className={`max-w-xl lg:max-w-2xl ${
              heroDir === 'prev' ? 'vistuno-hero-dir-prev' : 'vistuno-hero-dir-next'
            }`}
          >
            {activeHero?.kind === 'promo' && activeHero.promoSlide ? (
              <>
                <span className="vistuno-hero-item vistuno-hero-item-1 inline-flex items-center px-2.5 py-0.5 rounded-full bg-accent/20 border border-accent/40 text-accent text-[11px] font-bold uppercase tracking-wider mb-3">
                  {activeHero.promoSlide.badge}
                </span>

                <h1
                  className="vistuno-hero-item vistuno-hero-item-2 font-display font-bold text-ink tracking-[-0.03em] leading-[1.06] drop-shadow-[0_3px_18px_rgba(0,0,0,0.85)]"
                  style={{ fontSize: 'clamp(1.75rem, 3.8vw, 3.25rem)' }}
                >
                  {activeHero.promoSlide.title}
                </h1>

                <p className="vistuno-hero-item vistuno-hero-item-3 mt-3 text-[14px] sm:text-[16px] leading-[1.52] text-ink/90 line-clamp-2 max-w-xl drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                  {activeHero.promoSlide.subtitle}
                </p>

                <div className="vistuno-hero-item vistuno-hero-item-4 mt-5 sm:mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-focusable="true"
                    data-tv-autofocus="true"
                    onClick={() => {
                      const act = activeHero.promoSlide!.primaryAction;
                      if (typeof act === 'string') {
                        onNavigate(act);
                      } else if (act.externalUrl) {
                        window.open(act.externalUrl, '_blank', 'noopener,noreferrer');
                      }
                    }}
                    className="vistuno-btn-primary inline-flex items-center gap-2 px-6 sm:px-7 py-3 rounded-[10px] bg-accent text-accent-fg text-[14px] sm:text-[15px] font-bold shadow-[0_10px_28px_rgba(0,0,0,0.35)] hover:brightness-105 cursor-pointer"
                  >
                    {activeHero.promoSlide.isKidsPromo ? (
                      <Smiley size={18} weight="fill" />
                    ) : (
                      <Play size={16} weight="fill" />
                    )}
                    {activeHero.promoSlide.primaryCtaLabel}
                  </button>

                  {activeHero.promoSlide.secondaryCtaLabel && activeHero.promoSlide.secondaryAction && (
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => onNavigate(activeHero.promoSlide!.secondaryAction!)}
                      className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-[10px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[13px] sm:text-[15px] font-semibold text-ink transition cursor-pointer"
                    >
                      <LockSimple size={15} weight="regular" />
                      {activeHero.promoSlide.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </>
            ) : activeHero ? (
              <>
                <h1
                  className="vistuno-hero-item vistuno-hero-item-1 font-display font-bold text-ink tracking-[-0.03em] leading-[1.04] drop-shadow-[0_3px_16px_rgba(0,0,0,0.85)]"
                  style={{ fontSize: 'clamp(1.6rem, 3.4vw, 2.85rem)' }}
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
                  <p className="vistuno-hero-item vistuno-hero-item-3 mt-3 text-[14px] sm:text-[16px] leading-[1.52] text-ink/90 line-clamp-2 max-w-xl drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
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
                      className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-[10px] bg-surface/90 hover:bg-elevated border border-white/[0.14] text-[13px] sm:text-[15px] font-semibold text-ink transition cursor-pointer"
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
              {heroExternalCredit && (
                <span className="text-[10px] font-mono-meta text-muted/75">{heroExternalCredit}</span>
              )}
              {/* Sleek Apple TV+ Infinite-Loop Hero Pager — single focusable capsule, ←/→ loops forever without jumping down, ZERO giant oval ring! */}
              <div
                ref={heroPagerRef}
                role="tablist"
                tabIndex={0}
                data-focusable="true"
                data-tv-hero-pager="true"
                aria-label="Destaques da Hero — use esquerda e direita para trocar em loop"
                onFocus={() => setHeroPaused(true)}
                onBlur={() => setHeroPaused(false)}
                onClick={() => {
                  const cta = document.querySelector<HTMLElement>('[data-tv-autofocus="true"]');
                  cta?.focus({ preventScroll: true });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/45 border border-white/[0.1] transition-colors duration-200 cursor-pointer"
              >
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === safeHeroIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      tabIndex={-1}
                      data-tv-skip="true"
                      aria-selected={isActive}
                      onClick={(e) => {
                        e.stopPropagation();
                        goToHeroSlide(idx);
                      }}
                      aria-label={`Destaque ${idx + 1}: ${slide.title}`}
                      title={slide.title}
                      className="tv-hero-dot relative py-0.5 flex items-center cursor-pointer"
                    >
                      <span
                        className={`tv-hero-dot-bar block h-[3.5px] rounded-full overflow-hidden transition-[width,background-color] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isActive ? 'w-10 bg-white/30' : 'w-2.5 bg-white/25 hover:bg-white/50'
                        }`}
                      >
                        {isActive && (
                          <span
                            key={`${safeHeroIdx}-${heroPaused ? 'p' : 'r'}-${homePrefs.carouselIntervalSec}`}
                            style={
                              {
                                '--hero-duration': `${homePrefs.carouselIntervalSec || 15}s`,
                              } as React.CSSProperties
                            }
                            className={`block h-full w-full bg-accent rounded-full ${
                              heroPaused || homePrefs.carouselIntervalSec === 0 ? '' : 'hero-progress-fill'
                            }`}
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* DYNAMICALLY ORDERED RAILS — Tight 4K TV editorial spacing rhythm */}
      <div className="px-6 sm:px-10 pt-5 pb-12 space-y-8">
        {homePrefs.sectionOrder.map((secId) => renderSection(secId))}

        {/* Manual Recommendations Refresh Footer (in addition to automatic 24h cycle) */}
        <div className="pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <p className="text-sm font-semibold text-ink">
              Quer ver outras sugestões de filmes e séries?
            </p>
            <p className="text-xs text-muted mt-0.5">
              Suas faixas renovam automaticamente a cada 24h, ou toque ao lado para gerar uma nova seleção agora.
            </p>
          </div>
          <button
            type="button"
            data-focusable="true"
            onClick={handleRefreshRecommendations}
            className="tv-pill-focus inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-surface hover:bg-elevated border border-white/12 text-xs sm:text-sm font-semibold text-ink transition cursor-pointer shrink-0"
          >
            <ArrowClockwise
              size={16}
              weight="bold"
              className={`text-accent ${refreshPulse ? 'animate-spin' : ''}`}
            />
            <span>{refreshPulse ? 'Recomendações renovadas!' : 'Atualizar recomendações'}</span>
          </button>
        </div>
      </div>

      {/* TV-FIRST FLOATING HOME CUSTOMIZER DRAWER — Animated, Rounded, Switches + Reorder */}
      {customizeOpen && (() => {
        const activeOrder = homePrefs.sectionOrder.filter(
          (id) => id !== 'featuredRow' && id !== 'quickSpaces'
        );
        const visibleCount = activeOrder.filter((id) => {
          const m = SECTION_META[id];
          return m && Boolean(homePrefs[m.toggleKey]);
        }).length;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 flex justify-end p-3 sm:p-4"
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
                    {visibleCount} de {activeOrder.length} seções visíveis • Use ↑ ↓ para reordenar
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
                {activeOrder
                  .filter((secId) => (secId === 'kidsCard' ? FEATURE_FLAGS.kids : true))
                  .map((secId, idx) => {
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

      </div>

      {/* 10-FOOT FULLSCREEN CINEMA MOVIE DETAIL SCREEN (integrated content zone so ↑/← reaches Nav Dock directly!) */}
      {detailMovie && (
        <MovieDetailScreen
          movieGroup={detailMovie}
          activePlaylist={activePlaylist}
          metadataSettings={metadataSettings}
          historyEntry={history.find((h) => detailMovie.variants.some((v) => v.item.id === h.id)) || null}
          isFavorite={detailMovie.variants.some((v) => favorites.has(v.item.id))}
          onToggleFavorite={onToggleFavorite}
          onPlay={(movie, label, restart) => {
            onPlayMovie(movie, label, restart);
            setDetailMovie(null);
          }}
          onClose={closeMovieDetailToHome}
        />
      )}
    </div>
  );
};
