import React, { useMemo, useState } from 'react';
import { Clapperboard, Heart, Loader2, Play, Search, Star, X } from 'lucide-react';
import type { CategoryItem, SeriesEpisode, SeriesItem } from '../types/media';
import { smartMatch } from '../utils/dedupe';

interface SeriesViewProps {
  categories: CategoryItem[];
  series: SeriesItem[];
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onLoadSeasons: (seriesItem: SeriesItem) => Promise<Record<number, SeriesEpisode[]>>;
  onPlayEpisode: (seriesItem: SeriesItem, ep: SeriesEpisode) => void;
}

export const SeriesView: React.FC<SeriesViewProps> = ({
  categories,
  series,
  favorites,
  onToggleFavorite,
  onLoadSeasons,
  onPlayEpisode,
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('__all__');
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);

  const [activeSeries, setActiveSeries] = useState<SeriesItem | null>(null);
  const [seasonsMap, setSeasonsMap] = useState<Record<number, SeriesEpisode[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);

  const filteredSeries = useMemo(() => {
    let list = series;
    if (selectedCat === '__fav__') {
      list = list.filter((s) => favorites.has(s.id));
    } else if (selectedCat !== '__all__') {
      list = list.filter((s) => s.categoryId === selectedCat);
    }
    if (query.trim()) {
      list = list.filter((s) => smartMatch(`${s.name} ${s.categoryName} ${s.genre || ''}`, query));
    }
    return list;
  }, [series, selectedCat, favorites, query]);

  const favCount = useMemo(() => series.filter((s) => favorites.has(s.id)).length, [series, favorites]);

  const openSeries = async (item: SeriesItem) => {
    setActiveSeries(item);
    if (item.seasons && Object.keys(item.seasons).length > 0) {
      setSeasonsMap(item.seasons);
      const firstSeason = Math.min(...Object.keys(item.seasons).map(Number));
      setSelectedSeason(firstSeason);
      return;
    }

    setLoadingEpisodes(true);
    setSeasonsMap({});
    try {
      const loaded = await onLoadSeasons(item);
      setSeasonsMap(loaded);
      const keys = Object.keys(loaded).map(Number);
      setSelectedSeason(keys.length > 0 ? Math.min(...keys) : 1);
    } catch {
      setSeasonsMap({});
    } finally {
      setLoadingEpisodes(false);
    }
  };

  const seasonNumbers = Object.keys(seasonsMap)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* DESKTOP LEFT CATEGORIES (>= md) */}
      <aside className="hidden md:flex w-56 lg:w-64 shrink-0 bg-surface-950/75 border-r border-surface-500/15 flex-col min-h-0">
        <div className="p-3.5 border-b border-white/[0.06]">
          <p className="font-display text-xs font-bold text-slate-300 uppercase tracking-wider px-2">Séries</p>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(60);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition ${
              selectedCat === '__all__' ? 'bg-white text-slate-950 font-semibold shadow' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span>Todas as séries</span>
            <span className="text-[11px] tabular-nums opacity-70">{series.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition ${
              selectedCat === '__fav__' ? 'bg-white text-slate-950 font-semibold shadow' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              Favoritos
            </span>
            <span className="text-[11px] tabular-nums opacity-70">{favCount}</span>
          </button>

          <div className="my-2 h-px bg-white/[0.06]" />

          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCat(cat.id);
                setVisibleLimit(60);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                selectedCat === cat.id
                  ? 'accent-bg text-white font-semibold shadow-[0_4px_16px_-4px_var(--accent-glow)]'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
              }`}
            >
              <span className="truncate text-left">{cat.name}</span>
              <span className="text-[10px] tabular-nums opacity-70 ml-2 shrink-0">{cat.count}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* MAIN SERIES GRID */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* MOBILE HORIZONTAL PILLS (< md) */}
        <div className="md:hidden shrink-0 px-3 pt-2.5 pb-1 bg-surface-950/85 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCat('__all__')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedCat === '__all__' ? 'bg-white text-slate-950' : 'bg-white/[0.06] text-slate-300'
            }`}
          >
            Todas ({series.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedCat === '__fav__' ? 'bg-white text-slate-950' : 'bg-white/[0.06] text-slate-300'
            }`}
          >
            <Heart className="w-3 h-3 text-rose-400" />
            Favoritos ({favCount})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCat(cat.id);
                setVisibleLimit(60);
              }}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                selectedCat === cat.id ? 'accent-bg text-white font-semibold' : 'bg-white/[0.06] text-slate-300'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* SEARCH BAR */}
        <div className="shrink-0 px-3.5 md:px-5 py-2.5 md:py-3.5 border-b border-surface-500/15 bg-surface-950/70 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar série..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-xs text-white placeholder-slate-500"
            />
          </div>
          <span className="text-xs text-slate-400 tabular-nums shrink-0">{filteredSeries.length} títulos</span>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 md:p-5">
          {filteredSeries.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 text-center">
              <Clapperboard className="w-10 h-10 mb-3 opacity-35" />
              <p className="text-sm font-medium text-slate-300">Nenhuma série encontrada</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-4">
                {filteredSeries.slice(0, visibleLimit).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openSeries(item)}
                    className="poster-card group text-left rounded-2xl overflow-hidden bg-[#0e1422] border border-white/[0.07] cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[2/3] w-full bg-[#131b2c] overflow-hidden">
                      {item.poster ? (
                        <img
                          src={item.poster}
                          alt={item.name}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-slate-500">
                          <Clapperboard className="w-8 h-8 opacity-40 mb-2" />
                          <span className="text-[11px] line-clamp-3">{item.name}</span>
                        </div>
                      )}
                      {item.rating && parseFloat(item.rating) > 0 && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 text-amber-400 text-[10px] font-bold tabular-nums">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          {parseFloat(item.rating).toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-slate-100 line-clamp-2">{item.name}</p>
                      <p className="text-[10px] text-slate-500 mt-1 truncate tabular-nums">
                        {item.year || item.categoryName}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              {filteredSeries.length > visibleLimit && (
                <div className="mt-6 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 60)}
                    className="px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Carregar mais séries ({filteredSeries.length - visibleLimit} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* MOBILE BOTTOM-SHEET / DESKTOP SERIES EPISODES MODAL */}
      {activeSeries && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setActiveSeries(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl max-h-[90dvh] glass-surface rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col pb-safe sm:pb-0"
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            <div className="p-4 sm:p-5 border-b border-white/10 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 min-w-0">
                {activeSeries.poster && (
                  <img
                    src={activeSeries.poster}
                    alt={activeSeries.name}
                    className="w-14 h-20 sm:w-16 sm:h-24 rounded-xl object-cover shrink-0 border border-white/10"
                  />
                )}
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">{activeSeries.name}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {activeSeries.year && <span className="tabular-nums">{activeSeries.year}</span>}
                    <span>•</span>
                    <span>{activeSeries.genre || activeSeries.categoryName}</span>
                    {activeSeries.rating && parseFloat(activeSeries.rating) > 0 && (
                      <>
                        <span>•</span>
                        <span className="text-amber-400 font-semibold tabular-nums">
                          ★ {parseFloat(activeSeries.rating).toFixed(1)}
                        </span>
                      </>
                    )}
                  </div>
                  {activeSeries.plot && (
                    <p className="mt-2 text-xs text-slate-300 line-clamp-2 leading-relaxed">{activeSeries.plot}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(activeSeries.id)}
                  className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/10 text-slate-200 cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${favorites.has(activeSeries.id) ? 'fill-rose-500 text-rose-500' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSeries(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {seasonNumbers.length > 0 && (
              <div className="px-4 sm:px-5 py-2.5 border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar bg-black/20">
                {seasonNumbers.map((sn) => (
                  <button
                    key={sn}
                    type="button"
                    onClick={() => setSelectedSeason(sn)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
                      selectedSeason === sn ? 'accent-bg text-white shadow' : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Temporada {sn}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2">
              {loadingEpisodes ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
                  <Loader2 className="w-6 h-6 animate-spin accent-text" />
                  <span>Carregando episódios...</span>
                </div>
              ) : (seasonsMap[selectedSeason] || []).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Nenhum episódio disponível para esta temporada.
                </div>
              ) : (
                (seasonsMap[selectedSeason] || []).map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      onPlayEpisode(activeSeries, ep);
                      setActiveSeries(null);
                    }}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] active:scale-[0.99] border border-white/[0.06] text-left transition cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-white truncate">
                          E{String(ep.episodeNum).padStart(2, '0')} · {ep.title}
                        </p>
                        {ep.plot && <p className="text-[11px] sm:text-xs text-slate-400 line-clamp-1 mt-0.5">{ep.plot}</p>}
                      </div>
                    </div>
                    {ep.duration && (
                      <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">{ep.duration}</span>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
