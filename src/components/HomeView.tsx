import React, { useEffect, useMemo, useState } from 'react';
import {
  Broadcast,
  CaretLeft,
  CaretRight,
  ClockCounterClockwise,
  Crown,
  FilmSlate,
  Fire,
  Heart,
  Info,
  MonitorPlay,
  Play,
  Plus,
  ShieldCheck,
  Smiley,
  Sparkle,
  Star,
  Television,
  X,
} from '@phosphor-icons/react';
import type {
  CategoryItem,
  EpgProgram,
  GroupedVod,
  LiveChannel,
  NavSection,
  SeriesItem,
  VodItem,
  WatchHistoryEntry,
} from '../types/media';
import { groupLiveChannels, groupVodItems } from '../utils/dedupe';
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
  onNavigate: (section: NavSection) => void;
  onPlayChannel: (ch: LiveChannel) => void;
  onPlayMovie: (movie: VodItem, variantLabel?: string) => void;
  onPlayHistoryEntry: (entry: WatchHistoryEntry) => void;
  onToggleFavorite: (id: string) => void;
}

const HERO_INTERVAL_MS = 7000;

const HUB_GRADIENTS = [
  'from-[#13293d] via-[#1b3a5c] to-[#0f172a]',
  'from-[#24133d] via-[#3b1c63] to-[#111526]',
  'from-[#0d2e2b] via-[#124a44] to-[#0c1522]',
  'from-[#361523] via-[#541d35] to-[#12111d]',
  'from-[#182342] via-[#273c75] to-[#0e1526]',
  'from-[#2d2110] via-[#4a3416] to-[#14131a]',
];

function scoreHeroCandidate(g: GroupedVod): number {
  let score = 0;
  if (g.poster) score += 40;
  const yr = parseInt(g.year || '0', 10);
  if (yr >= 2026) score += 26;
  else if (yr === 2025) score += 18;
  else if (yr === 2024) score += 12;

  const rating = parseFloat(g.rating || '0');
  if (!Number.isNaN(rating) && rating > 0) score += Math.min(30, rating * 3);

  if (g.variants.length > 1) score += 12;
  const has4k = g.variants.some((v) => v.tags.includes('4K'));
  if (has4k) score += 10;
  if (g.plot) score += 6;
  return score;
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
  onNavigate,
  onPlayChannel,
  onPlayMovie,
  onPlayHistoryEntry,
  onToggleFavorite,
}) => {
  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeMood, setActiveMood] = useState<string>('__all__');
  const [detailMovie, setDetailMovie] = useState<GroupedVod | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  const groupedMovies = useMemo(() => groupVodItems(movies, groupDuplicates), [movies, groupDuplicates]);
  const groupedChannels = useMemo(() => groupLiveChannels(channels, groupDuplicates), [channels, groupDuplicates]);

  // Mood / Quick Filter Chips (Prime Video & Max top discovery bar)
  const moodPills = useMemo(() => {
    const base: { id: string; label: string }[] = [
      { id: '__all__', label: 'Para Você' },
      { id: '__4k__', label: '4K UHD' },
      { id: '__recent__', label: 'Recém Adicionados' },
    ];
    for (const c of vodCategories.slice(0, 7)) {
      base.push({ id: c.id, label: c.name });
    }
    return base;
  }, [vodCategories]);

  // Filtered pool based on active Mood chip
  const moodFilteredMovies = useMemo(() => {
    if (activeMood === '__all__') return groupedMovies;
    if (activeMood === '__4k__') {
      return groupedMovies.filter((g) => g.variants.some((v) => v.tags.includes('4K')));
    }
    if (activeMood === '__recent__') {
      return [...groupedMovies].sort((a, b) => {
        const addB = Number(b.variants[0]?.item.added || 0);
        const addA = Number(a.variants[0]?.item.added || 0);
        if (addB !== addA) return addB - addA;
        return parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10);
      });
    }
    return groupedMovies.filter((g) => g.categoryId === activeMood);
  }, [groupedMovies, activeMood]);

  // Smart Hero Carousel (7 diverse top-scored titles — Prime Video / Max curation)
  const heroSlides = useMemo(() => {
    const pool = moodFilteredMovies.length > 0 ? moodFilteredMovies : groupedMovies;
    const ranked = [...pool].sort((a, b) => scoreHeroCandidate(b) - scoreHeroCandidate(a));
    const chosen: GroupedVod[] = [];
    const catCount = new Map<string, number>();

    for (const item of ranked) {
      if (chosen.length >= 7) break;
      const count = catCount.get(item.categoryId) || 0;
      if (count >= 2 && ranked.length > 10) continue;
      chosen.push(item);
      catCount.set(item.categoryId, count + 1);
    }
    return chosen.length > 0 ? chosen : ranked.slice(0, 7);
  }, [moodFilteredMovies, groupedMovies]);

  // Reset hero index when mood changes
  useEffect(() => {
    setHeroIdx(0);
  }, [activeMood]);

  // Auto-advance Hero Carousel every 7 seconds (pauses on hover/modal)
  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused || detailMovie) return;
    const timer = window.setInterval(() => {
      setHeroIdx((curr) => (curr + 1) % heroSlides.length);
    }, HERO_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, heroPaused, detailMovie]);

  const safeHeroIdx = heroSlides.length > 0 ? heroIdx % heroSlides.length : 0;
  const activeHero = heroSlides[safeHeroIdx] || null;
  const activeHeroPrimary = activeHero?.variants[0]?.item || null;
  const heroIsFav = Boolean(activeHero?.variants.some((v) => favorites.has(v.item.id)));
  const heroTags = useMemo(() => {
    if (!activeHero) return [];
    const set = new Set<string>();
    for (const v of activeHero.variants) {
      for (const t of v.tags) set.add(t);
    }
    return Array.from(set).slice(0, 3);
  }, [activeHero]);

  // Netflix-style Top 10 Ranked Rail
  const top10Movies = useMemo(() => {
    const pool = moodFilteredMovies.length >= 5 ? moodFilteredMovies : groupedMovies;
    return [...pool].sort((a, b) => scoreHeroCandidate(b) - scoreHeroCandidate(a)).slice(0, 10);
  }, [moodFilteredMovies, groupedMovies]);

  // Prime Video / Netflix Freshness Rail (Recém Adicionados)
  const recentlyAdded = useMemo(() => {
    const pool = moodFilteredMovies.length > 0 ? moodFilteredMovies : groupedMovies;
    return [...pool]
      .sort((a, b) => {
        const addB = Number(b.variants[0]?.item.added || 0);
        const addA = Number(a.variants[0]?.item.added || 0);
        if (addB !== addA) return addB - addA;
        return parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10);
      })
      .slice(0, 16);
  }, [moodFilteredMovies, groupedMovies]);

  // Max / Disney+ / Prime Channels Style Collection Hubs (auto-generated from playlist categories)
  const collectionHubs = useMemo(() => {
    return [...vodCategories].sort((a, b) => b.count - a.count).slice(0, 8);
  }, [vodCategories]);

  // Featured Live TV channels
  const featuredChannels = useMemo(() => groupedChannels.slice(0, 12), [groupedChannels]);

  const now = Date.now();
  const getLiveProgramTitle = (ch: LiveChannel): string => {
    const list = epgByChannel[ch.epgChannelId || ''] || epgByChannel[ch.id] || [];
    const current = list.find((p) => p.start <= now && p.end >= now) || list[0];
    return current?.title || ch.categoryName;
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden">
      {/* AUTO-ROTATING CINEMATIC HERO CAROUSEL (Prime Video + Max + Disney+ Grade) */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative w-full min-h-[320px] sm:min-h-[400px] lg:min-h-[450px] flex items-end overflow-hidden border-b border-white/[0.06] group/hero"
      >
        {activeHero?.poster ? (
          <img
            key={activeHero.groupKey}
            src={activeHero.poster}
            alt={activeHero.cleanTitle}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55 scale-[1.03] transition-opacity duration-500"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#16243d] via-[#101827] to-[#0b111d]" />
        )}

        {/* Cinematic Midnight Navy directional scrims */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b111d] via-[#0b111d]/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b111d] via-[#0b111d]/40 to-transparent" />

        {/* Left / Right Hero Carousel Arrows */}
        {heroSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setHeroIdx((c) => (c - 1 + heroSlides.length) % heroSlides.length)}
              aria-label="Destaque anterior"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/85 border border-white/15 text-white items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
            >
              <CaretLeft size={20} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => setHeroIdx((c) => (c + 1) % heroSlides.length)}
              aria-label="Próximo destaque"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/85 border border-white/15 text-white items-center justify-center opacity-0 group-hover/hero:opacity-100 transition cursor-pointer"
            >
              <CaretRight size={20} weight="bold" />
            </button>
          </>
        )}

        <div className="relative z-10 w-full px-4 sm:px-8 lg:px-10 py-6 sm:py-9 flex flex-col justify-end max-w-3xl">
          {activeHero ? (
            <>
              {/* Max / Prime style technical metadata badges */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8996A8] mb-2.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md accent-soft-bg accent-text">
                  <Crown size={12} weight="fill" />
                  Destaque #{safeHeroIdx + 1}
                </span>
                <span>{activeHero.categoryName}</span>
                {activeHero.year && (
                  <>
                    <span>•</span>
                    <span className="tabular-nums text-slate-200">{activeHero.year}</span>
                  </>
                )}
                {activeHero.rating && parseFloat(activeHero.rating) > 0 && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-amber-400 tabular-nums">
                      <Star size={13} weight="fill" />
                      {parseFloat(activeHero.rating).toFixed(1)}
                    </span>
                  </>
                )}
                {heroTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-1.5 py-0.5 rounded border border-white/20 bg-black/35 text-[10px] font-extrabold text-slate-100"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#F4F7FB] uppercase tracking-tight leading-[1.06] drop-shadow">
                {activeHero.cleanTitle}
              </h1>

              <p className="mt-2.5 text-xs sm:text-sm text-[#cbd5e1] line-clamp-2 sm:line-clamp-3 max-w-xl leading-relaxed">
                {activeHero.plot ||
                  'Selecionado pelo ranking inteligente VISTUNO (lançamentos recentes, melhor nota e versões em alta definição agrupadas).'}
              </p>

              {/* Action Row */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => activeHeroPrimary && onPlayMovie(activeHeroPrimary, activeHero.variants[0].label)}
                  className="inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl accent-bg accent-shadow text-xs sm:text-sm font-extrabold tracking-wide uppercase hover:brightness-110 active:scale-95 transition cursor-pointer"
                >
                  <Play size={18} weight="fill" />
                  Assistir Agora
                </button>

                <button
                  type="button"
                  onClick={() => activeHeroPrimary && onToggleFavorite(activeHeroPrimary.id)}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] border border-white/15 text-xs sm:text-sm font-bold text-[#F4F7FB] uppercase tracking-wide active:scale-95 transition cursor-pointer"
                >
                  {heroIsFav ? (
                    <Heart size={18} weight="fill" className="text-rose-500" />
                  ) : (
                    <Plus size={18} weight="bold" />
                  )}
                  {heroIsFav ? 'Na Lista' : 'Minha Lista'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDetailMovie(activeHero);
                    setSelectedVariantIdx(0);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
                >
                  <Info size={18} weight="duotone" />
                  Detalhes
                </button>
              </div>
            </>
          ) : (
            <div>
              <span className="text-xs font-bold uppercase tracking-widest accent-text">VISTUNO PLAY</span>
              <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-white">
                O entretenimento que move você.
              </h1>
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-xl accent-bg accent-shadow text-xs sm:text-sm font-extrabold uppercase cursor-pointer"
              >
                <Television size={18} weight="fill" />
                Ir para TV ao Vivo
              </button>
            </div>
          )}

          {/* Animated Progress Carousel Dots (Prime Video / Apple TV+ style) */}
          {heroSlides.length > 1 && (
            <div className="mt-6 flex items-center gap-2">
              {heroSlides.map((slide, idx) => {
                const isActive = idx === safeHeroIdx;
                return (
                  <button
                    key={slide.groupKey}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    aria-label={`Destaque ${idx + 1}: ${slide.cleanTitle}`}
                    className={`relative h-1.5 rounded-full overflow-hidden transition-all cursor-pointer ${
                      isActive ? 'w-12 bg-white/25' : 'w-2.5 bg-white/25 hover:bg-white/50'
                    }`}
                  >
                    {isActive && (
                      <span
                        key={`${safeHeroIdx}-${heroPaused ? 'p' : 'r'}`}
                        className={`block h-full w-full accent-bg rounded-full ${
                          heroPaused ? '' : 'hero-progress-fill'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
              <span className="ml-2 text-[10px] font-bold text-[#8996A8] tabular-nums">
                {safeHeroIdx + 1}/{heroSlides.length}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* PRIME VIDEO / MAX QUICK GENRE & MOOD CHIPS */}
      <div className="px-4 sm:px-8 lg:px-10 pt-4 pb-1 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {moodPills.map((pill) => {
          const active = activeMood === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setActiveMood(pill.id)}
              className={`shrink-0 px-4 py-2 rounded-full text-xs font-extrabold transition active:scale-95 cursor-pointer ${
                active
                  ? 'accent-bg accent-shadow'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* CURATED STREAMING RAILS */}
      <div className="px-4 sm:px-8 lg:px-10 py-6 space-y-9 pb-12">
        {/* RAIL 1: CONTINUAR ASSISTINDO (Prime Video / Netflix Top Priority) */}
        {history.length > 0 && (
          <ScrollRail
            title="Continuar Assistindo"
            icon={<ClockCounterClockwise size={18} weight="duotone" className="accent-text" />}
            actionLabel="Histórico"
            onAction={() => onNavigate('mylist')}
          >
            {history.slice(0, 12).map((entry) => {
              const pct =
                entry.durationSec && entry.progressSec
                  ? Math.max(8, Math.min(100, Math.round((entry.progressSec / entry.durationSec) * 100)))
                  : 35;
              return (
                <button
                  key={`${entry.id}-${entry.watchedAt}`}
                  type="button"
                  onClick={() => onPlayHistoryEntry(entry)}
                  className="poster-card snap-start w-56 sm:w-64 shrink-0 rounded-2xl overflow-hidden text-left cursor-pointer group relative"
                >
                  <div className="aspect-video w-full bg-[#162135] relative overflow-hidden">
                    {entry.poster ? (
                      <img
                        src={entry.poster}
                        alt={entry.title}
                        loading="lazy"
                        className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#192842] to-[#101827]">
                        <Television size={32} weight="duotone" className="accent-text opacity-60" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b111d] via-[#0b111d]/30 to-transparent" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-black/60 border border-white/25 text-white flex items-center justify-center group-hover:scale-110 transition">
                        <Play size={18} weight="fill" className="ml-0.5" />
                      </span>
                    </div>
                    <div className="absolute bottom-2.5 inset-x-3">
                      <p className="text-xs font-extrabold text-white uppercase truncate">{entry.title}</p>
                      <p className="text-[10px] text-[#8996A8] truncate mt-0.5">
                        {entry.subtitle || (entry.mediaType === 'live' ? 'TV ao Vivo' : 'Em andamento')}
                      </p>
                      <div className="mt-2 w-full h-1 rounded-full bg-white/15 overflow-hidden">
                        <div className="h-full accent-bg rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </ScrollRail>
        )}

        {/* RAIL 2: TOP 10 HOJE NO VISTUNO (Netflix Numbered Ranking Pattern!) */}
        {top10Movies.length > 0 && (
          <ScrollRail
            title="Top 10 Hoje no Vistuno"
            subtitle="Melhores notas, lançamentos recentes e títulos em 4K"
            icon={<Fire size={18} weight="fill" className="text-amber-400" />}
            actionLabel="Explorar Filmes"
            onAction={() => onNavigate('movies')}
          >
            {top10Movies.map((g, idx) => (
              <button
                key={g.groupKey}
                type="button"
                onClick={() => {
                  setDetailMovie(g);
                  setSelectedVariantIdx(0);
                }}
                className="snap-start shrink-0 flex items-end group cursor-pointer text-left pr-1"
              >
                <span className="top10-digit text-[74px] sm:text-[92px] select-none -mr-3.5 z-10 pb-2 tabular-nums">
                  {idx + 1}
                </span>
                <div className="poster-card w-32 sm:w-36 rounded-2xl overflow-hidden relative">
                  <div className="aspect-[2/3] w-full bg-[#162135] relative overflow-hidden">
                    {g.poster ? (
                      <img
                        src={g.poster}
                        alt={g.cleanTitle}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                        <FilmSlate size={28} weight="duotone" />
                      </div>
                    )}
                    {g.variants.length > 1 && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md accent-bg text-[9px] font-extrabold">
                        {g.variants.length}x
                      </span>
                    )}
                    {g.rating && parseFloat(g.rating) > 0 && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/80 text-amber-400 text-[10px] font-bold tabular-nums">
                        <Star size={10} weight="fill" />
                        {parseFloat(g.rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="p-2">
                    <p className="text-[11px] font-extrabold text-white truncate">{g.cleanTitle}</p>
                    <p className="text-[10px] text-[#8996A8] truncate">{g.year || g.categoryName}</p>
                  </div>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* RAIL 3: HUBS & COLEÇÕES (Max / Disney+ / Prime Video Brand Tiles) */}
        {collectionHubs.length > 0 && (
          <ScrollRail
            title="Hubs & Coleções"
            subtitle="Acesso direto às principais categorias da sua lista"
            icon={<Sparkle size={18} weight="duotone" className="accent-text" />}
          >
            {collectionHubs.map((cat, idx) => {
              const active = activeMood === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveMood(active ? '__all__' : cat.id)}
                  className={`snap-start w-44 sm:w-48 h-24 shrink-0 rounded-2xl p-4 bg-gradient-to-br ${
                    HUB_GRADIENTS[idx % HUB_GRADIENTS.length]
                  } border transition-all text-left flex flex-col justify-between cursor-pointer active:scale-95 ${
                    active
                      ? 'accent-border accent-shadow scale-[1.02]'
                      : 'border-white/10 hover:border-[#25DCC3]/60'
                  }`}
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#25DCC3]">
                    {cat.count} títulos
                  </span>
                  <span className="font-display text-sm font-extrabold text-white line-clamp-2 leading-tight">
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </ScrollRail>
        )}

        {/* RAIL 4: RECÉM ADICIONADOS (Prime Video / Netflix Freshness Rail) */}
        {recentlyAdded.length > 0 && (
          <ScrollRail
            title={activeMood === '__all__' ? 'Recém Adicionados' : 'Seleção da Categoria'}
            icon={<FilmSlate size={18} weight="duotone" className="accent-text" />}
            actionLabel={`Ver todos (${groupedMovies.length})`}
            onAction={() => onNavigate('movies')}
          >
            {recentlyAdded.map((g) => (
              <button
                key={g.groupKey}
                type="button"
                onClick={() => {
                  setDetailMovie(g);
                  setSelectedVariantIdx(0);
                }}
                className="poster-card snap-start w-44 sm:w-52 shrink-0 rounded-2xl overflow-hidden text-left cursor-pointer group"
              >
                <div className="aspect-[16/10] w-full bg-[#162135] relative overflow-hidden">
                  {g.poster ? (
                    <img
                      src={g.poster}
                      alt={g.cleanTitle}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                      <FilmSlate size={28} weight="duotone" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0b111d] via-transparent to-transparent" />
                  {g.variants.length > 1 && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md accent-bg text-[9px] font-extrabold uppercase">
                      {g.variants.length} versões
                    </span>
                  )}
                  <div className="absolute bottom-2 inset-x-2.5">
                    <p className="text-xs font-extrabold text-white uppercase truncate">{g.cleanTitle}</p>
                    <p className="text-[10px] text-[#8996A8] truncate">
                      {g.year ? `${g.year} · ` : ''}
                      {g.categoryName}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* RAIL 5: TV AO VIVO • EM DESTAQUE */}
        {featuredChannels.length > 0 && (
          <ScrollRail
            title="TV ao Vivo • Em Destaque"
            icon={<Broadcast size={18} weight="duotone" className="text-rose-400" />}
            actionLabel={`Abrir guia (${groupedChannels.length})`}
            onAction={() => onNavigate('live')}
          >
            {featuredChannels.map((g) => {
              const primary = g.variants[0].channel;
              return (
                <button
                  key={g.groupKey}
                  type="button"
                  onClick={() => onPlayChannel(primary)}
                  className="poster-card snap-start w-56 sm:w-64 shrink-0 rounded-2xl p-3.5 text-left cursor-pointer group flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-600/20 border border-rose-500/40 text-rose-400 text-[10px] font-extrabold uppercase tracking-wider">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                      AO VIVO
                    </span>
                    {g.variants.length > 1 && (
                      <span className="px-1.5 py-0.5 rounded accent-soft-bg accent-text text-[10px] font-bold">
                        {g.variants.length} sinais
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                      {g.logo ? (
                        <img src={g.logo} alt={g.cleanName} className="w-full h-full object-contain p-1" />
                      ) : (
                        <Television size={18} weight="duotone" className="accent-text" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#8996A8] truncate">
                        {g.cleanName}
                      </p>
                      <p className="text-xs font-bold text-white truncate mt-0.5">
                        {getLiveProgramTitle(primary)}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </ScrollRail>
        )}

        {/* RAIL 6: SÉRIES PARA MARATONAR */}
        {series.length > 0 && (
          <ScrollRail
            title="Séries para Maratonar"
            icon={<MonitorPlay size={18} weight="duotone" className="text-[#477CF5]" />}
            actionLabel={`Ver todas (${series.length})`}
            onAction={() => onNavigate('series')}
          >
            {series.slice(0, 14).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onNavigate('series')}
                className="poster-card snap-start w-32 sm:w-36 shrink-0 rounded-2xl overflow-hidden text-left cursor-pointer group"
              >
                <div className="aspect-[2/3] w-full bg-[#162135] relative overflow-hidden">
                  {s.poster ? (
                    <img
                      src={s.poster}
                      alt={s.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                      <MonitorPlay size={28} weight="duotone" />
                    </div>
                  )}
                  {s.rating && parseFloat(s.rating) > 0 && (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/80 text-amber-400 text-[10px] font-bold">
                      <Star size={10} weight="fill" />
                      {parseFloat(s.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="p-2">
                  <p className="text-[11px] font-extrabold text-white truncate">{s.name}</p>
                  <p className="text-[10px] text-[#8996A8] truncate">{s.year || s.categoryName}</p>
                </div>
              </button>
            ))}
          </ScrollRail>
        )}

        {/* DEDICATED VISTUNO KIDS BANNER */}
        <section className="rounded-3xl p-5 sm:p-6 border border-[#25DCC3]/30 kids-universe-bg flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-extrabold text-[#25DCC3] uppercase tracking-wider">
              <Smiley size={15} weight="fill" />
              VISTUNO KIDS · CONTROLE PARENTAL
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              Espaço Infantil Seguro com Trava por PIN
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Um ambiente separado só com desenhos, animações e canais infantis. Ative o PIN de 4 dígitos para isolar o app completamente para as crianças.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('kids')}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl accent-bg accent-shadow text-xs sm:text-sm font-extrabold uppercase tracking-wide active:scale-95 transition cursor-pointer"
          >
            <ShieldCheck size={18} weight="fill" />
            Entrar no Infantil
          </button>
        </section>
      </div>

      {/* Movie Detail Modal from Home */}
      {detailMovie && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetailMovie(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto glass-surface rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col sm:flex-row pb-safe sm:pb-0"
          >
            <div className="sm:w-56 h-48 sm:h-auto bg-[#162135] shrink-0 relative overflow-hidden">
              {detailMovie.poster ? (
                <img src={detailMovie.poster} alt={detailMovie.cleanTitle} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                  <FilmSlate size={42} weight="duotone" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setDetailMovie(null)}
                className="sm:hidden absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                      {detailMovie.cleanTitle}
                    </h2>
                    <p className="text-xs text-[#8996A8] mt-1">
                      {detailMovie.year ? `${detailMovie.year} • ` : ''}
                      {detailMovie.categoryName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailMovie(null)}
                    className="hidden sm:block p-1.5 rounded-lg text-[#8996A8] hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X size={20} weight="bold" />
                  </button>
                </div>

                <p className="mt-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {detailMovie.plot || 'Escolha a versão abaixo e clique em Assistir Agora.'}
                </p>

                <div className="mt-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8996A8] mb-2">
                    Versões disponíveis ({detailMovie.variants.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detailMovie.variants.map((v, idx) => (
                      <button
                        key={v.item.id}
                        type="button"
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          selectedVariantIdx === idx
                            ? 'accent-bg border-transparent'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const chosen = detailMovie.variants[selectedVariantIdx] || detailMovie.variants[0];
                    onPlayMovie(chosen.item, chosen.label);
                    setDetailMovie(null);
                  }}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl accent-bg accent-shadow text-sm font-extrabold uppercase cursor-pointer"
                >
                  <Play size={18} weight="fill" />
                  Assistir Agora
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
