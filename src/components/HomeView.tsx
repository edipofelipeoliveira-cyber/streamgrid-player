import React, { useEffect, useMemo, useState } from 'react';
import {
  CaretLeft,
  CaretRight,
  FilmSlate,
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
  X,
} from '@phosphor-icons/react';
import type {
  CategoryItem,
  EpgProgram,
  GroupedVod,
  HomePreferences,
  LiveChannel,
  NavSection,
  ParentalConfig,
  SeriesItem,
  VodItem,
  WatchHistoryEntry,
} from '../types/media';
import { groupLiveChannels, groupVodItems } from '../utils/dedupe';
import { isItemRestricted } from '../utils/parental';
import { ScrollRail } from './ScrollRail';

interface HomeViewProps {
  vodCategories: CategoryItem[];
  channels: LiveChannel[];
  movies: VodItem[];
  series: SeriesItem[];
  epgByChannel: Record<string, EpgProgram[]>;
  history: WatchHistoryEntry[];
  favorites: Set<string>;
  groupDuplicates: boolean;
  homePrefs: HomePreferences;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  onUpdateHomePrefs: (patch: Partial<HomePreferences>) => void;
  onNavigate: (section: NavSection) => void;
  onPlayChannel: (ch: LiveChannel) => void;
  onPlayMovie: (movie: VodItem, variantLabel?: string) => void;
  onPlayHistoryEntry: (entry: WatchHistoryEntry) => void;
  onToggleFavorite: (id: string) => void;
}

interface HeroItem {
  id: string;
  kind: 'movie' | 'series';
  title: string;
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

function scoreMovieHero(g: GroupedVod): number {
  let score = 0;
  if (g.backdrop) score += 45;
  else if (g.poster) score += 35;
  const yr = parseInt(g.year || '0', 10);
  if (yr >= 2026) score += 26;
  else if (yr === 2025) score += 18;
  else if (yr === 2024) score += 12;
  const rating = parseFloat(g.rating || '0');
  if (!Number.isNaN(rating) && rating > 0) score += Math.min(30, rating * 3);
  if (g.variants.length > 1) score += 12;
  if (g.variants.some((v) => v.tags.includes('4K'))) score += 10;
  if (g.plot) score += 8;
  return score;
}

function scoreSeriesHero(s: SeriesItem): number {
  let score = 0;
  if (s.backdrop) score += 45;
  else if (s.poster) score += 35;
  const yr = parseInt(s.year || '0', 10);
  if (yr >= 2026) score += 26;
  else if (yr === 2025) score += 18;
  else if (yr === 2024) score += 12;
  const rating = parseFloat(s.rating || '0');
  if (!Number.isNaN(rating) && rating > 0) score += Math.min(30, rating * 3);
  if (s.plot) score += 8;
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
  vodCategories,
  channels,
  movies,
  series,
  epgByChannel,
  history,
  favorites,
  groupDuplicates,
  homePrefs,
  parentalConfig,
  parentalUnlocked,
  onUpdateHomePrefs,
  onNavigate,
  onPlayChannel,
  onPlayMovie,
  onPlayHistoryEntry,
  onToggleFavorite,
}) => {
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('__for_you__');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [detailMovie, setDetailMovie] = useState<GroupedVod | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  const groupedMovies = useMemo(() => groupVodItems(movies, groupDuplicates), [movies, groupDuplicates]);
  const groupedChannels = useMemo(() => groupLiveChannels(channels, groupDuplicates), [channels, groupDuplicates]);

  // Filter out restricted items from Home hero/rails automatically when parental control is active & locked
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

  // Google TV style top filter tabs (clean text tabs, no cluttered pills)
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

  // Build Hero Slides respecting user's heroSource preference
  const heroSlides = useMemo<HeroItem[]>(() => {
    const movieCandidates: HeroItem[] = (tabMovies.length > 0 ? tabMovies : safeMovies).map((g) => {
      const tagSet = new Set<string>();
      for (const v of g.variants) for (const t of v.tags) tagSet.add(t);
      return {
        id: g.groupKey,
        kind: 'movie',
        title: g.cleanTitle,
        categoryId: g.categoryId,
        categoryName: g.categoryName,
        year: g.year,
        rating: g.rating,
        plot: g.plot,
        poster: g.poster,
        backdrop: g.backdrop,
        tags: Array.from(tagSet).slice(0, 2),
        movieGroup: g,
        score: scoreMovieHero(g),
      };
    });

    const seriesCandidates: HeroItem[] = safeSeries.map((s) => ({
      id: `ser_${s.id}`,
      kind: 'series',
      title: s.name,
      categoryId: s.categoryId,
      categoryName: s.genre || s.categoryName,
      year: s.year,
      rating: s.rating,
      plot: s.plot,
      poster: s.poster,
      backdrop: s.backdrop,
      tags: ['SÉRIE'],
      seriesItem: s,
      score: scoreSeriesHero(s),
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
  }, [tabMovies, safeMovies, safeSeries, homePrefs.heroSource]);

  useEffect(() => {
    setHeroIdx(0);
  }, [activeTab, homePrefs.heroSource]);

  // Auto-rotate hero respecting user interval (0 = manual/paused)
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

  const safeHeroIdx = heroSlides.length > 0 ? heroIdx % heroSlides.length : 0;
  const activeHero = heroSlides[safeHeroIdx] || null;
  const activeHeroPrimaryMovie = activeHero?.movieGroup?.variants[0]?.item || null;
  const activeHeroFavId = activeHeroPrimaryMovie?.id || activeHero?.seriesItem?.id || '';
  const heroIsFav = activeHeroFavId ? favorites.has(activeHeroFavId) : false;

  const featuredMovies = useMemo(() => {
    const pool = tabMovies.length > 0 ? tabMovies : safeMovies;
    return [...pool].sort((a, b) => scoreMovieHero(b) - scoreMovieHero(a)).slice(0, 16);
  }, [tabMovies, safeMovies]);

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

  const heroHasWideBackdrop = Boolean(activeHero?.backdrop);
  const heroArtUrl = activeHero?.backdrop || activeHero?.poster;

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#080D16]">
      {/* GOOGLE TV TOP CONTEXT BAR — Minimal, no clutter, blends into hero canvas */}
      <div className="px-5 sm:px-10 lg:px-14 pt-4 pb-2 flex items-center justify-between gap-4 relative z-20">
        <div className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar">
          {topTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative shrink-0 pb-1.5 text-[14px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-[#F4F7FB]' : 'text-[#8996A8] hover:text-[#F4F7FB]'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#25DCC3] rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setCustomizeOpen(true)}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-[12px] font-medium text-[#8996A8] hover:text-[#F4F7FB] transition cursor-pointer"
          title="Personalizar página inicial"
        >
          <SlidersHorizontal size={15} weight="regular" />
          <span className="hidden sm:inline">Personalizar</span>
        </button>
      </div>

      {/* HERO SHOWCASE — 3 User-Selectable Modes (Google TV Smart Framing, Full-Bleed Carousel, Compact) */}
      {homePrefs.heroStyle === 'compact' ? (
        /* COMPACT GOOGLE TV BANNER — Ideal for IPTV lists with low-res/missing artwork */
        <section
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          className="px-5 sm:px-10 lg:px-14 pt-2 pb-4"
        >
          {activeHero ? (
            <div className="relative rounded-[12px] overflow-hidden bg-[#101827] border border-white/10 p-5 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              {heroArtUrl && (
                <img
                  key={activeHero.id}
                  src={heroArtUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-20 blur-xl scale-110 pointer-events-none"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-[#080D16] via-[#101827]/90 to-[#101827]/70 pointer-events-none" />

              <div className="relative z-10 flex items-center gap-5 min-w-0 flex-1">
                {activeHero.poster && (
                  <img
                    src={activeHero.poster}
                    alt={activeHero.title}
                    className="hidden sm:block w-24 h-36 rounded-[8px] object-cover border border-white/10 shrink-0 shadow-xl"
                  />
                )}
                <div className="min-w-0 max-w-2xl">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8996A8]">
                    {activeHero.kind === 'series' ? 'VISTUNO • SÉRIE EM DESTAQUE' : 'VISTUNO • DESTAQUE'}
                  </p>
                  <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#F4F7FB] tracking-[-0.025em] leading-tight truncate">
                    {activeHero.title}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-[#8996A8] tabular-nums">
                    {activeHero.year && <span>{activeHero.year}</span>}
                    {activeHero.year && <span>•</span>}
                    <span>{activeHero.categoryName}</span>
                    {activeHero.rating && parseFloat(activeHero.rating) > 0 && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-[#F4F7FB]">
                          <Star size={13} weight="fill" className="text-amber-400" />
                          {parseFloat(activeHero.rating).toFixed(1)}
                        </span>
                      </>
                    )}
                    {activeHero.tags.map((t) => (
                      <span key={t} className="px-1.5 py-0.5 rounded-[4px] border border-white/15 text-[11px] text-[#F4F7FB]">
                        {t}
                      </span>
                    ))}
                  </div>
                  {activeHero.plot && (
                    <p className="mt-2 text-[14px] text-[#8996A8] line-clamp-2 leading-[1.48]">{activeHero.plot}</p>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => {
                        if (activeHero.kind === 'movie' && activeHeroPrimaryMovie) {
                          onPlayMovie(activeHeroPrimaryMovie, activeHero.movieGroup?.variants[0].label);
                        } else {
                          onNavigate('series');
                        }
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-[14px] font-bold hover:brightness-105 cursor-pointer"
                    >
                      <Play size={16} weight="fill" />
                      Assistir
                    </button>
                    {activeHeroFavId && (
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() => onToggleFavorite(activeHeroFavId)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#101827]/80 hover:bg-[#172235] border border-white/10 text-[14px] font-medium text-[#F4F7FB] cursor-pointer"
                      >
                        {heroIsFav ? <Heart size={16} weight="fill" className="text-[#E5484D]" /> : <Plus size={16} weight="bold" />}
                        {heroIsFav ? 'Na Lista' : 'Minha Lista'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {heroSlides.length > 1 && (
                <div className="relative z-10 flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => setHeroIdx((c) => (c - 1 + heroSlides.length) % heroSlides.length)}
                    className="w-8 h-8 rounded-[8px] bg-[#080D16]/70 border border-white/10 text-[#F4F7FB] flex items-center justify-center cursor-pointer"
                    aria-label="Anterior"
                  >
                    <CaretLeft size={15} weight="bold" />
                  </button>
                  <span className="text-[12px] text-[#8996A8] tabular-nums px-1">
                    {safeHeroIdx + 1}/{heroSlides.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHeroIdx((c) => (c + 1) % heroSlides.length)}
                    className="w-8 h-8 rounded-[8px] bg-[#080D16]/70 border border-white/10 text-[#F4F7FB] flex items-center justify-center cursor-pointer"
                    aria-label="Próximo"
                  >
                    <CaretRight size={15} weight="bold" />
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </section>
      ) : (
        /* GOOGLE TV / SMART TV FULL-BLEED HERO — Exact DESIGN.md directional #080D16 fades */
        <section
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          className="relative w-full min-h-[340px] sm:min-h-[430px] lg:min-h-[490px] flex items-end overflow-hidden group/hero"
        >
          {/* Smart backdrop layer: wide backdrop if present, otherwise atmospheric ambient + crisp framed key-art */}
          {heroArtUrl ? (
            <>
              <img
                key={`${activeHero?.id}-bg`}
                src={heroArtUrl}
                alt=""
                aria-hidden="true"
                className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
                  heroHasWideBackdrop || homePrefs.heroStyle === 'carousel'
                    ? 'opacity-70 object-[70%_25%]'
                    : 'opacity-30 blur-2xl scale-110'
                }`}
              />
              {!heroHasWideBackdrop && homePrefs.heroStyle === 'google_tv' && activeHero?.poster && (
                <div className="hidden md:flex absolute right-10 lg:right-16 top-1/2 -translate-y-1/2 z-[5] items-center pointer-events-none">
                  <img
                    key={`${activeHero.id}-poster`}
                    src={activeHero.poster}
                    alt={activeHero.title}
                    className="w-44 lg:w-56 aspect-[2/3] rounded-[10px] object-cover border border-white/10 shadow-[0_24px_48px_rgba(0,0,0,0.75)]"
                  />
                </div>
              )}
            </>
          ) : (
            <div className="absolute inset-0 bg-[#080D16]" />
          )}

          {/* Directional #080D16 Masks per DESIGN.md (Left -> Center & Bottom -> Top) */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, #080D16 0%, rgba(8,13,22,0.92) 38%, rgba(8,13,22,0.45) 68%, rgba(8,13,22,0.15) 100%)',
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(0deg, #080D16 0%, rgba(8,13,22,0.68) 28%, rgba(8,13,22,0.08) 65%, rgba(8,13,22,0.35) 100%)',
            }}
          />

          {/* Subtle Left / Right Carousel Arrows on hover */}
          {heroSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setHeroIdx((c) => (c - 1 + heroSlides.length) % heroSlides.length)}
                aria-label="Destaque anterior"
                className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-[8px] bg-[#101827]/85 hover:bg-[#172235] border border-white/10 text-[#F4F7FB] items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
              >
                <CaretLeft size={18} weight="bold" />
              </button>
              <button
                type="button"
                onClick={() => setHeroIdx((c) => (c + 1) % heroSlides.length)}
                aria-label="Próximo destaque"
                className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-[8px] bg-[#101827]/85 hover:bg-[#172235] border border-white/10 text-[#F4F7FB] items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
              >
                <CaretRight size={18} weight="bold" />
              </button>
            </>
          )}

          {/* Hero Content Block — Exact DESIGN.md typography scale */}
          <div className="relative z-10 w-full px-5 sm:px-10 lg:px-14 pb-8 sm:pb-10 pt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="max-w-xl lg:max-w-2xl">
              {activeHero ? (
                <>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#8996A8]">
                    {activeHero.kind === 'series' ? 'VISTUNO • SÉRIE EM DESTAQUE' : 'VISTUNO • DESTAQUE'}
                  </p>

                  <h1 className="mt-2 font-display text-3xl sm:text-5xl lg:text-[54px] font-bold text-[#F4F7FB] tracking-[-0.025em] leading-[1.08]">
                    {activeHero.title}
                  </h1>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px] font-medium text-[#8996A8] tabular-nums">
                    {activeHero.year && <span>{activeHero.year}</span>}
                    {activeHero.year && <span aria-hidden="true">•</span>}
                    <span>{activeHero.categoryName}</span>
                    {activeHero.tags.map((tag) => (
                      <React.Fragment key={tag}>
                        <span aria-hidden="true">•</span>
                        <span className="px-2 py-0.5 rounded-[5px] border border-white/15 bg-[#101827]/70 text-[12px] font-medium text-[#F4F7FB]">
                          {tag}
                        </span>
                      </React.Fragment>
                    ))}
                    {activeHero.rating && parseFloat(activeHero.rating) > 0 && (
                      <>
                        <span aria-hidden="true">•</span>
                        <span className="px-2 py-0.5 rounded-[5px] border border-white/15 bg-[#101827]/70 text-[12px] font-medium text-[#F4F7FB] inline-flex items-center gap-1">
                          <Star size={12} weight="fill" className="text-amber-400" />
                          {parseFloat(activeHero.rating).toFixed(1)}
                        </span>
                      </>
                    )}
                  </div>

                  <p className="mt-3 text-[15px] sm:text-[16px] leading-[1.48] text-[#cbd5e1] line-clamp-2 max-w-xl">
                    {activeHero.plot ||
                      'Curadoria automática da sua playlist com prioridade para lançamentos, melhor avaliação e versões agrupadas.'}
                  </p>

                  {/* Primary & Secondary CTAs per DESIGN.md (zero neon glow!) */}
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => {
                        if (activeHero.kind === 'movie' && activeHeroPrimaryMovie) {
                          onPlayMovie(activeHeroPrimaryMovie, activeHero.movieGroup?.variants[0].label);
                        } else {
                          onNavigate('series');
                        }
                      }}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-[15px] font-bold hover:brightness-105 cursor-pointer"
                    >
                      <Play size={17} weight="fill" />
                      Assistir
                    </button>

                    {activeHeroFavId && (
                      <button
                        type="button"
                        data-focusable="true"
                        onClick={() => onToggleFavorite(activeHeroFavId)}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-[8px] bg-[#101827]/80 hover:bg-[#172235] border border-white/10 text-[15px] font-medium text-[#F4F7FB] cursor-pointer"
                      >
                        {heroIsFav ? (
                          <Heart size={17} weight="fill" className="text-[#E5484D]" />
                        ) : (
                          <Plus size={17} weight="bold" />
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
                        className="inline-flex items-center gap-1.5 px-4 py-3 rounded-[8px] text-[14px] font-medium text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/5 transition cursor-pointer"
                      >
                        <Info size={17} weight="regular" />
                        Detalhes
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#8996A8]">VISTUNO</p>
                  <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold text-[#F4F7FB]">
                    Seu catálogo organizado em um só lugar.
                  </h1>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => onNavigate('live')}
                    className="mt-5 inline-flex items-center gap-2 px-6 py-3 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-[15px] font-bold cursor-pointer"
                  >
                    <Television size={18} weight="fill" />
                    Abrir TV ao Vivo
                  </button>
                </div>
              )}
            </div>

            {/* Subtle Bottom-Right Carousel Indicators */}
            {heroSlides.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0">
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
                              '--hero-duration': `${homePrefs.carouselIntervalSec || 7}s`,
                            } as React.CSSProperties
                          }
                          className={`block h-full w-full bg-[#25DCC3] rounded-full ${
                            heroPaused || homePrefs.carouselIntervalSec === 0 ? '' : 'hero-progress-fill'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* MAIN RAILS CONTAINER — Safe Area 48px-56px horizontal on TV/desktop, 28px-36px between rails */}
      <div className="px-5 sm:px-10 lg:px-14 pt-4 pb-14 space-y-9">
        {/* RAIL 1: CONTINUAR ASSISTINDO — Exact DESIGN.md 16:9 widescreen card (zero text on photo!) */}
        {homePrefs.showContinueWatching && history.length > 0 && (
          <ScrollRail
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
                  className="snap-start w-60 sm:w-72 shrink-0 text-left cursor-pointer rounded-[10px] group"
                >
                  <div className="aspect-video w-full rounded-[10px] bg-[#101827] relative overflow-hidden">
                    {entry.poster ? (
                      <img
                        src={entry.poster}
                        alt={entry.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#172235] text-[#8996A8]">
                        <Television size={30} weight="regular" />
                      </div>
                    )}

                    {/* Subtle play badge at bottom-left + 3px progress bar along bottom edge (matches reference image) */}
                    <span className="absolute bottom-3 left-3 w-7 h-7 rounded-full bg-[#25DCC3] text-[#080D16] flex items-center justify-center">
                      <Play size={13} weight="fill" className="ml-0.5" />
                    </span>

                    <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/20">
                      <div className="h-full bg-[#25DCC3]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {/* Clean typography BELOW thumbnail — never overlaid on image */}
                  <div className="pt-2.5 px-0.5">
                    <p className="text-[15px] font-semibold text-[#F4F7FB] truncate leading-snug">
                      {entry.title}
                    </p>
                    <p className="text-[13px] text-[#8996A8] truncate mt-0.5 tabular-nums">
                      {formatRemaining(entry)}
                    </p>
                  </div>
                </button>
              );
            })}
          </ScrollRail>
        )}

        {/* GOOGLE TV QUICK SPACES ROW ("Seus espaços") */}
        {homePrefs.showQuickSpaces && (
          <ScrollRail title="Seus espaços">
            {quickSpaces.map((sp) => (
              <button
                key={sp.id}
                type="button"
                data-focusable="true"
                onClick={() => onNavigate(sp.id)}
                className="snap-start w-44 sm:w-48 shrink-0 rounded-[10px] bg-[#101827] hover:bg-[#172235] border border-white/10 p-4 text-left flex items-center gap-3.5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB] flex items-center justify-center shrink-0">
                  {sp.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#F4F7FB] truncate">{sp.label}</p>
                  <p className="text-[12px] text-[#8996A8] truncate tabular-nums mt-0.5">{sp.count}</p>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* RAIL 2: DESTAQUES VISTUNO — Clean 2:3 vertical posters (zero text over artwork!) */}
        {homePrefs.showFeaturedRow && featuredMovies.length > 0 && (
          <ScrollRail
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
                className="snap-start w-36 sm:w-44 shrink-0 text-left cursor-pointer rounded-[10px]"
              >
                <div className="aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                  {g.poster ? (
                    <img
                      src={g.poster}
                      alt={g.cleanTitle}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-[#8996A8] bg-[#172235]">
                      <FilmSlate size={26} weight="regular" className="opacity-60 mb-2" />
                      <span className="text-[12px] line-clamp-3">{g.cleanTitle}</span>
                    </div>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[14px] font-semibold text-[#F4F7FB] truncate leading-snug">{g.cleanTitle}</p>
                  <p className="text-[12px] text-[#8996A8] truncate mt-0.5 tabular-nums">
                    {g.year ? `${g.year} • ` : ''}
                    {g.variants.length > 1 ? `${g.variants.length} versões` : g.categoryName}
                  </p>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* RAIL 3: TV AO VIVO AGORA */}
        {homePrefs.showLiveRail && featuredChannels.length > 0 && (
          <ScrollRail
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
                  className="snap-start w-60 sm:w-64 shrink-0 rounded-[10px] bg-[#101827] border border-white/10 p-4 text-left cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E5484D]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#E5484D]" />
                      AO VIVO
                    </span>
                    {g.variants.length > 1 && (
                      <span className="text-[11px] font-medium text-[#8996A8] tabular-nums">
                        {g.variants.length} sinais
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-[8px] bg-[#080D16] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                      {g.logo ? (
                        <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1.5" />
                      ) : (
                        <Television size={20} weight="regular" className="text-[#8996A8]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-[#F4F7FB] truncate">{g.cleanName}</p>
                      <p className="text-[12px] text-[#8996A8] truncate mt-0.5">{getLiveProgramTitle(primary)}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </ScrollRail>
        )}

        {/* RAIL 4: TOP 10 HOJE */}
        {homePrefs.showTop10 && top10Movies.length > 0 && (
          <ScrollRail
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
                className="snap-start shrink-0 flex items-end text-left cursor-pointer rounded-[10px] pr-1"
              >
                <span className="top10-digit text-[70px] sm:text-[84px] select-none -mr-3 z-10 pb-6 tabular-nums">
                  {idx + 1}
                </span>
                <div className="w-32 sm:w-36">
                  <div className="aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                    {g.poster ? (
                      <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#172235] text-[#8996A8]">
                        <FilmSlate size={24} weight="regular" />
                      </div>
                    )}
                  </div>
                  <p className="pt-2 text-[13px] font-semibold text-[#F4F7FB] truncate">{g.cleanTitle}</p>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* RAIL 5: RECÉM ADICIONADOS */}
        {homePrefs.showRecentlyAdded && recentlyAdded.length > 0 && (
          <ScrollRail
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
                className="snap-start w-36 sm:w-44 shrink-0 text-left cursor-pointer rounded-[10px]"
              >
                <div className="aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                  {g.poster ? (
                    <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#172235] text-[#8996A8]">
                      <FilmSlate size={26} weight="regular" />
                    </div>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[14px] font-semibold text-[#F4F7FB] truncate">{g.cleanTitle}</p>
                  <p className="text-[12px] text-[#8996A8] truncate mt-0.5 tabular-nums">
                    {g.year || g.categoryName}
                  </p>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* RAIL 6: SÉRIES */}
        {homePrefs.showSeriesRail && safeSeries.length > 0 && (
          <ScrollRail
            title="Séries para maratonar"
            actionLabel={`Todas (${safeSeries.length})`}
            onAction={() => onNavigate('series')}
          >
            {safeSeries.slice(0, 14).map((s) => (
              <button
                key={s.id}
                type="button"
                data-focusable="true"
                onClick={() => onNavigate('series')}
                className="snap-start w-36 sm:w-44 shrink-0 text-left cursor-pointer rounded-[10px]"
              >
                <div className="aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                  {s.poster ? (
                    <img src={s.poster} alt={s.name} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#172235] text-[#8996A8]">
                      <MonitorPlay size={26} weight="regular" />
                    </div>
                  )}
                </div>
                <div className="pt-2.5 px-0.5">
                  <p className="text-[14px] font-semibold text-[#F4F7FB] truncate">{s.name}</p>
                  <p className="text-[12px] text-[#8996A8] truncate mt-0.5 tabular-nums">
                    {s.year || s.categoryName}
                  </p>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* RAIL 7: EXPLORAR POR CATEGORIA (Flat editorial tiles — no AI gradients!) */}
        {homePrefs.showCollections && collectionHubs.length > 0 && (
          <ScrollRail title="Explorar por categoria">
            {collectionHubs.map((cat) => {
              const active = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-focusable="true"
                  onClick={() => setActiveTab(active ? '__for_you__' : cat.id)}
                  className={`snap-start w-44 sm:w-48 h-24 shrink-0 rounded-[10px] p-4 border text-left flex flex-col justify-between cursor-pointer transition ${
                    active
                      ? 'bg-[#172235] border-[#25DCC3]'
                      : 'bg-[#101827] hover:bg-[#172235] border-white/10'
                  }`}
                >
                  <span className="text-[12px] font-medium text-[#8996A8] tabular-nums">
                    {cat.count} títulos
                  </span>
                  <span className="text-[15px] font-semibold text-[#F4F7FB] line-clamp-2 leading-snug">
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </ScrollRail>
        )}

        {/* RESTRAINED VISTUNO KIDS & PARENTAL CONTROL CARD */}
        {homePrefs.showKidsCard && (
          <section className="rounded-[12px] bg-[#101827] border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#25DCC3]">
                <ShieldCheck size={15} weight="fill" />
                <span>VISTUNO KIDS & CONTROLE PARENTAL</span>
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#F4F7FB]">
                Ambiente infantil separado e bloqueio global por PIN
              </h3>
              <p className="text-[13px] text-[#8996A8] leading-relaxed">
                Ative o Modo Infantil isolado para crianças ou configure o Controle Parental geral para proteger canais, filmes e categorias +18.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                data-focusable="true"
                onClick={() => onNavigate('kids')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-[14px] font-bold cursor-pointer"
              >
                <Smiley size={17} weight="fill" />
                Modo Infantil
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB] text-[14px] font-medium cursor-pointer"
              >
                <LockSimple size={16} weight="regular" />
                Controle Parental
              </button>
            </div>
          </section>
        )}
      </div>

      {/* IN-VIEW HOME CUSTOMIZER DRAWER */}
      {customizeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex justify-end"
          onClick={() => setCustomizeOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-[#101827] border-l border-white/10 flex flex-col shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-[#F4F7FB]">Personalizar Início</h2>
                <p className="text-xs text-[#8996A8] mt-0.5">Ajuste o visual Google TV e os trilhos exibidos</p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="p-2 rounded-[8px] text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/10 cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Hero Style */}
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#8996A8] mb-2.5">
                  Estilo do destaque principal
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'google_tv' as const, label: 'Google TV' },
                    { id: 'carousel' as const, label: 'Full-Bleed' },
                    { id: 'compact' as const, label: 'Compacto' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateHomePrefs({ heroStyle: opt.id })}
                      className={`py-2.5 px-2 rounded-[8px] border text-xs font-semibold cursor-pointer transition ${
                        homePrefs.heroStyle === opt.id
                          ? 'bg-[#25DCC3] text-[#080D16] border-transparent font-bold'
                          : 'bg-[#172235] border-white/10 text-[#F4F7FB] hover:bg-[#1e2d45]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Carousel Interval */}
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#8996A8] mb-2.5">
                  Rotação do carrossel
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { val: 0 as const, label: 'Manual' },
                    { val: 5 as const, label: '5s' },
                    { val: 7 as const, label: '7s' },
                    { val: 12 as const, label: '12s' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => onUpdateHomePrefs({ carouselIntervalSec: opt.val })}
                      className={`py-2 rounded-[8px] border text-xs font-semibold tabular-nums cursor-pointer transition ${
                        homePrefs.carouselIntervalSec === opt.val
                          ? 'bg-[#25DCC3] text-[#080D16] border-transparent font-bold'
                          : 'bg-[#172235] border-white/10 text-[#F4F7FB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hero Source */}
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#8996A8] mb-2.5">
                  Conteúdo em destaque no topo
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'all' as const, label: 'Filmes e Séries' },
                    { id: 'movies' as const, label: 'Apenas Filmes' },
                    { id: 'series' as const, label: 'Apenas Séries' },
                    { id: 'recent' as const, label: 'Recém adicionados' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateHomePrefs({ heroSource: opt.id })}
                      className={`py-2.5 px-3 rounded-[8px] border text-xs font-semibold cursor-pointer transition ${
                        homePrefs.heroSource === opt.id
                          ? 'bg-[#25DCC3] text-[#080D16] border-transparent font-bold'
                          : 'bg-[#172235] border-white/10 text-[#F4F7FB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Visible Rails */}
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#8996A8] mb-2.5">
                  Seções visíveis na Página Inicial
                </p>
                <div className="space-y-2">
                  {[
                    { key: 'showContinueWatching' as const, label: 'Continuar assistindo' },
                    { key: 'showQuickSpaces' as const, label: 'Seus espaços (atalhos Google TV)' },
                    { key: 'showFeaturedRow' as const, label: 'Destaques VISTUNO' },
                    { key: 'showLiveRail' as const, label: 'TV ao vivo agora' },
                    { key: 'showTop10' as const, label: 'Top 10 no VISTUNO' },
                    { key: 'showRecentlyAdded' as const, label: 'Recém adicionados' },
                    { key: 'showSeriesRail' as const, label: 'Séries para maratonar' },
                    { key: 'showCollections' as const, label: 'Explorar por categoria' },
                    { key: 'showKidsCard' as const, label: 'Banner Infantil & Controle Parental' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-[8px] bg-[#172235] border border-white/10 cursor-pointer"
                    >
                      <span className="text-[13px] font-medium text-[#F4F7FB]">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={homePrefs[item.key]}
                        onChange={(e) => onUpdateHomePrefs({ [item.key]: e.target.checked })}
                        className="w-4 h-4 accent-[#25DCC3] cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MOVIE DETAIL MODAL */}
      {detailMovie && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetailMovie(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto bg-[#101827] border border-white/10 rounded-t-[16px] sm:rounded-[12px] shadow-2xl flex flex-col sm:flex-row pb-safe sm:pb-0"
          >
            <div className="sm:w-56 h-52 sm:h-auto bg-[#172235] shrink-0 relative overflow-hidden">
              {detailMovie.poster ? (
                <img src={detailMovie.poster} alt={detailMovie.cleanTitle} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                  <FilmSlate size={42} weight="regular" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setDetailMovie(null)}
                className="sm:hidden absolute top-3 right-3 p-2 rounded-full bg-black/75 text-white"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#F4F7FB]">
                      {detailMovie.cleanTitle}
                    </h2>
                    <p className="text-[13px] text-[#8996A8] mt-1 tabular-nums">
                      {detailMovie.year ? `${detailMovie.year} • ` : ''}
                      {detailMovie.categoryName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailMovie(null)}
                    className="hidden sm:block p-1.5 rounded-[8px] text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/10 cursor-pointer"
                  >
                    <X size={18} weight="bold" />
                  </button>
                </div>

                <p className="mt-3 text-[14px] text-[#cbd5e1] leading-relaxed">
                  {detailMovie.plot || 'Escolha a versão abaixo e clique em Assistir.'}
                </p>

                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8996A8] mb-2">
                    Versões disponíveis ({detailMovie.variants.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detailMovie.variants.map((v, idx) => (
                      <button
                        key={v.item.id}
                        type="button"
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold border transition cursor-pointer ${
                          selectedVariantIdx === idx
                            ? 'bg-[#25DCC3] text-[#080D16] border-transparent font-bold'
                            : 'bg-[#172235] border-white/10 text-[#F4F7FB]'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const chosen = detailMovie.variants[selectedVariantIdx] || detailMovie.variants[0];
                    onPlayMovie(chosen.item, chosen.label);
                    setDetailMovie(null);
                  }}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-sm font-bold cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-[#172235] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer"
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
                        ? 'text-[#E5484D]'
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
