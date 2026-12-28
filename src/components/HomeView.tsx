import React, { useMemo, useState } from 'react';
import {
  Baby,
  ChevronRight,
  Film,
  Heart,
  Info,
  Play,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  Star,
  Tv,
  X,
} from 'lucide-react';
import type {
  EpgProgram,
  GroupedVod,
  LiveChannel,
  NavSection,
  SeriesItem,
  VodItem,
  WatchHistoryEntry,
} from '../types/media';
import { groupLiveChannels, groupVodItems } from '../utils/dedupe';

interface HomeViewProps {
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

export const HomeView: React.FC<HomeViewProps> = ({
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
  const [detailMovie, setDetailMovie] = useState<GroupedVod | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  const groupedMovies = useMemo(() => groupVodItems(movies, groupDuplicates), [movies, groupDuplicates]);
  const groupedChannels = useMemo(() => groupLiveChannels(channels, groupDuplicates), [channels, groupDuplicates]);

  // Pick up to 5 rich hero slides (prefer items with posters & higher rating)
  const heroSlides = useMemo(() => {
    const withPoster = groupedMovies.filter((m) => Boolean(m.poster));
    const sorted = [...withPoster].sort((a, b) => parseFloat(b.rating || '0') - parseFloat(a.rating || '0'));
    return (sorted.length > 0 ? sorted : groupedMovies).slice(0, 5);
  }, [groupedMovies]);

  const activeHero = heroSlides[heroIdx % Math.max(1, heroSlides.length)] || null;
  const activeHeroPrimary = activeHero?.variants[0]?.item || null;
  const heroIsFav = Boolean(activeHero?.variants.some((v) => favorites.has(v.item.id)));

  // Trending / Em Alta Agora row
  const trendingMovies = useMemo(() => {
    const sorted = [...groupedMovies].sort((a, b) => parseFloat(b.rating || '0') - parseFloat(a.rating || '0'));
    return sorted.slice(0, 14);
  }, [groupedMovies]);

  // Featured Live TV channels
  const featuredChannels = useMemo(() => groupedChannels.slice(0, 10), [groupedChannels]);

  const now = Date.now();
  const getLiveProgramTitle = (ch: LiveChannel): string => {
    const list = epgByChannel[ch.epgChannelId || ''] || epgByChannel[ch.id] || [];
    const current = list.find((p) => p.start <= now && p.end >= now) || list[0];
    return current?.title || ch.categoryName;
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden">
      {/* FULL-BLEED CINEMATIC HERO BANNER (VISTUNO Smart TV / Web Signature) */}
      <section className="relative w-full min-h-[300px] sm:min-h-[380px] lg:min-h-[430px] flex items-end overflow-hidden border-b border-white/[0.06]">
        {activeHero?.poster ? (
          <img
            src={activeHero.poster}
            alt={activeHero.cleanTitle}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55 scale-[1.03]"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#16243d] via-[#101827] to-[#0b111d]" />
        )}

        {/* Midnight Navy cinematic vignettes */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b111d] via-[#0b111d]/78 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b111d] via-[#0b111d]/35 to-transparent" />

        <div className="relative z-10 w-full px-4 sm:px-7 lg:px-9 py-6 sm:py-9 flex flex-col justify-end max-w-3xl">
          {activeHero ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8996A8] mb-2">
                <span className="accent-text">VISTUNO DESTAQUE</span>
                <span>•</span>
                <span>{activeHero.categoryName}</span>
                {activeHero.variants.length > 1 && (
                  <>
                    <span>•</span>
                    <span className="text-[#F4F7FB]">{activeHero.variants.length} VERSÕES</span>
                  </>
                )}
                {activeHero.year && (
                  <>
                    <span>•</span>
                    <span className="tabular-nums">{activeHero.year}</span>
                  </>
                )}
                {activeHero.rating && parseFloat(activeHero.rating) > 0 && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-amber-400 tabular-nums">
                      <Star className="w-3 h-3 fill-current" />
                      {parseFloat(activeHero.rating).toFixed(1)}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#F4F7FB] uppercase tracking-tight leading-[1.08] drop-shadow">
                {activeHero.cleanTitle}
              </h1>

              <p className="mt-2.5 text-xs sm:text-sm text-[#cbd5e1] line-clamp-2 sm:line-clamp-3 max-w-xl leading-relaxed">
                {activeHero.plot ||
                  'Disponível no seu catálogo conectado no VISTUNO com agrupamento inteligente de qualidade e reprodução instantânea.'}
              </p>

              {/* Signature VISTUNO CTA Row (Exact visual hierarchy from brand mockup) */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => activeHeroPrimary && onPlayMovie(activeHeroPrimary, activeHero.variants[0].label)}
                  className="inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl accent-bg accent-shadow text-xs sm:text-sm font-extrabold tracking-wide uppercase hover:brightness-110 active:scale-95 transition cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Assistir Agora
                </button>

                <button
                  type="button"
                  onClick={() => activeHeroPrimary && onToggleFavorite(activeHeroPrimary.id)}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs sm:text-sm font-bold text-[#F4F7FB] uppercase tracking-wide active:scale-95 transition cursor-pointer"
                >
                  {heroIsFav ? (
                    <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  {heroIsFav ? 'Na Minha Lista' : 'Minha Lista'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDetailMovie(activeHero);
                    setSelectedVariantIdx(0);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <Info className="w-4 h-4" />
                  Mais Informações
                </button>
              </div>
            </>
          ) : (
            <div>
              <span className="text-xs font-bold uppercase tracking-widest accent-text">VISTUNO PLAY</span>
              <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-white">
                O entretenimento que move você.
              </h1>
              <p className="mt-2 text-sm text-[#8996A8] max-w-lg">
                Explore canais ao vivo, filmes, séries e o espaço infantil seguro em uma interface limpa e sem anúncios.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-xl accent-bg accent-shadow text-xs sm:text-sm font-extrabold uppercase cursor-pointer"
              >
                <Tv className="w-4 h-4" />
                Ir para TV ao Vivo
              </button>
            </div>
          )}

          {/* Hero Carousel Indicator Dots */}
          {heroSlides.length > 1 && (
            <div className="mt-5 flex items-center gap-2">
              {heroSlides.map((slide, idx) => (
                <button
                  key={slide.groupKey}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  aria-label={`Destaque ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === heroIdx % heroSlides.length ? 'w-7 accent-bg' : 'w-2 bg-white/25 hover:bg-white/45'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* HORIZONTAL STREAMING RAILS */}
      <div className="px-4 sm:px-7 lg:px-9 py-6 space-y-8 pb-10">
        {/* RAIL 1: CONTINUAR ASSISTINDO (16:9 Widescreen Cards with Turquoise Progress) */}
        {history.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.08em] text-[#F4F7FB]">
                Continuar Assistindo
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('mylist')}
                className="inline-flex items-center gap-1 text-xs font-semibold accent-text hover:underline cursor-pointer"
              >
                Ver tudo <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x">
              {history.slice(0, 10).map((entry) => {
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
                          <Tv className="w-8 h-8 accent-text opacity-50" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0b111d] via-[#0b111d]/30 to-transparent" />

                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-10 h-10 rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center group-hover:scale-110 transition">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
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
            </div>
          </section>
        )}

        {/* RAIL 2: EM ALTA AGORA */}
        {trendingMovies.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.08em] text-[#F4F7FB]">
                Em Alta Agora
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('movies')}
                className="inline-flex items-center gap-1 text-xs font-semibold accent-text hover:underline cursor-pointer"
              >
                Ver filmes ({groupedMovies.length}) <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x">
              {trendingMovies.map((g) => (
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
                        <Film className="w-7 h-7 opacity-40" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b111d] via-transparent to-transparent" />

                    {g.variants.length > 1 && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md accent-bg text-[9px] font-extrabold uppercase">
                        {g.variants.length} versões
                      </span>
                    )}
                    {g.rating && parseFloat(g.rating) > 0 && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/75 text-amber-400 text-[10px] font-bold tabular-nums">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        {parseFloat(g.rating).toFixed(1)}
                      </span>
                    )}

                    <div className="absolute bottom-2 inset-x-2.5">
                      <p className="text-xs font-extrabold text-white uppercase truncate">{g.cleanTitle}</p>
                      <p className="text-[10px] text-[#8996A8] truncate">{g.categoryName}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* RAIL 3: TV AO VIVO • EM DESTAQUE (Exact card style from VISTUNO TV mockup) */}
        {featuredChannels.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.08em] text-[#F4F7FB]">
                TV ao Vivo • Em Destaque
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="inline-flex items-center gap-1 text-xs font-semibold accent-text hover:underline cursor-pointer"
              >
                Abrir guia TV ({groupedChannels.length}) <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x">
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
                          <Radio className="w-4 h-4 accent-text" />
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
            </div>
          </section>
        )}

        {/* RAIL 4: SÉRIES EM DESTAQUE + BANNER VISTUNO KIDS */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Dedicated VISTUNO KIDS Portal Card */}
          <div className="lg:col-span-2 rounded-3xl p-5 sm:p-6 border border-[#25DCC3]/30 kids-universe-bg relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
            <div className="space-y-2 max-w-lg">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-extrabold text-[#25DCC3] uppercase tracking-wider">
                <Baby className="w-3.5 h-3.5" />
                VISTUNO KIDS · ESPAÇO SEPARADO
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                Modo Infantil com Controle Parental por PIN
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Um ambiente exclusivo só com desenhos, animações e canais infantis da sua lista. Trave a tela com PIN de 4 dígitos para as crianças navegarem com total segurança.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('kids')}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl accent-bg accent-shadow text-xs sm:text-sm font-extrabold uppercase tracking-wide active:scale-95 transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Entrar no Infantil
            </button>
          </div>

          {/* Series Quick Portal */}
          <div className="rounded-3xl p-5 sm:p-6 surface-panel border flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#477CF5]">
                <Sparkles className="w-3.5 h-3.5" />
                Catálogo de Séries
              </div>
              <h3 className="mt-1.5 font-display text-lg font-extrabold text-white">
                {series.length} Séries Disponíveis
              </h3>
              <p className="mt-1 text-xs text-[#8996A8]">
                Temporadas e episódios organizados com retomada rápida.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('series')}
              className="w-full py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-white transition cursor-pointer"
            >
              Explorar Séries
            </button>
          </div>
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
                  <Film className="w-12 h-12 opacity-40" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setDetailMovie(null)}
                className="sm:hidden absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white"
              >
                <X className="w-4 h-4" />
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
                    <X className="w-5 h-5" />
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
                  <Play className="w-4 h-4 fill-current" />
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
