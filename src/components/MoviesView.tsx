import React, { useMemo, useState } from 'react';
import { Film, Heart, Info, Layers, Play, Search, Star, X } from 'lucide-react';
import type { CategoryItem, GroupedVod, VodItem } from '../types/media';
import { groupVodItems, smartMatch } from '../utils/dedupe';

interface MoviesViewProps {
  categories: CategoryItem[];
  movies: VodItem[];
  groupDuplicates: boolean;
  onToggleGroupDuplicates: () => void;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onPlayMovie: (movie: VodItem, variantLabel?: string) => void;
}

export const MoviesView: React.FC<MoviesViewProps> = ({
  categories,
  movies,
  groupDuplicates,
  onToggleGroupDuplicates,
  favorites,
  onToggleFavorite,
  onPlayMovie,
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('__all__');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'az' | 'rating' | 'year'>('default');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [detailItem, setDetailItem] = useState<GroupedVod | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  const groupedMovies = useMemo(() => {
    let base = movies;
    if (selectedCat === '__fav__') {
      base = base.filter((m) => favorites.has(m.id));
    } else if (selectedCat !== '__all__') {
      base = base.filter((m) => m.categoryId === selectedCat);
    }

    let grouped = groupVodItems(base, groupDuplicates);

    if (query.trim()) {
      grouped = grouped.filter((g) => smartMatch(`${g.cleanTitle} ${g.categoryName} ${g.year || ''}`, query));
    }

    if (sortBy === 'az') {
      grouped = [...grouped].sort((a, b) => a.cleanTitle.localeCompare(b.cleanTitle, 'pt-BR'));
    } else if (sortBy === 'rating') {
      grouped = [...grouped].sort((a, b) => parseFloat(b.rating || '0') - parseFloat(a.rating || '0'));
    } else if (sortBy === 'year') {
      grouped = [...grouped].sort((a, b) => parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10));
    }

    return grouped;
  }, [movies, selectedCat, favorites, groupDuplicates, query, sortBy]);

  const savedCardsCount = useMemo(() => {
    if (!groupDuplicates) return 0;
    const rawCount =
      selectedCat === '__all__'
        ? movies.length
        : selectedCat === '__fav__'
          ? movies.filter((m) => favorites.has(m.id)).length
          : movies.filter((m) => m.categoryId === selectedCat).length;
    return Math.max(0, rawCount - groupedMovies.length);
  }, [groupDuplicates, movies, selectedCat, favorites, groupedMovies.length]);

  const spotlight = useMemo(() => {
    if (query.trim() || selectedCat !== '__all__' || groupedMovies.length === 0) return null;
    return groupedMovies.find((m) => Boolean(m.poster)) || groupedMovies[0];
  }, [groupedMovies, query, selectedCat]);

  const favCount = useMemo(() => movies.filter((m) => favorites.has(m.id)).length, [movies, favorites]);

  const openDetail = (g: GroupedVod) => {
    setDetailItem(g);
    setSelectedVariantIdx(0);
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* DESKTOP LEFT CATEGORIES (>= md) */}
      <aside className="hidden md:flex w-56 lg:w-64 shrink-0 bg-surface-950/75 border-r border-surface-500/15 flex-col min-h-0">
        <div className="p-3.5 border-b border-white/[0.06]">
          <p className="font-display text-xs font-bold text-slate-300 uppercase tracking-wider px-2">Filmes</p>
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
            <span>Todos os filmes</span>
            <span className="text-[11px] tabular-nums opacity-70">{movies.length}</span>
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

      {/* MAIN CONTENT */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* MOBILE HORIZONTAL CATEGORY PILLS (< md) */}
        <div className="md:hidden shrink-0 px-3 pt-2.5 pb-1 bg-surface-950/85 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCat('__all__')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedCat === '__all__' ? 'bg-white text-slate-950' : 'bg-white/[0.06] text-slate-300'
            }`}
          >
            Todos ({movies.length})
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

        {/* TOOLBAR (Responsive) */}
        <div className="shrink-0 px-3.5 md:px-5 py-2.5 md:py-3.5 border-b border-surface-500/15 bg-surface-950/70 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar filme..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.05] border border-white/10 text-base sm:text-xs text-white placeholder-slate-500"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-2.5 py-2 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-slate-200 cursor-pointer shrink-0"
            >
              <option value="default" className="bg-[#0e1422]">Padrão</option>
              <option value="az" className="bg-[#0e1422]">A → Z</option>
              <option value="rating" className="bg-[#0e1422]">Nota</option>
              <option value="year" className="bg-[#0e1422]">Ano</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleGroupDuplicates}
            className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer shrink-0 ${
              groupDuplicates
                ? 'accent-soft-bg accent-border text-white'
                : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
            }`}
            title="Agrupa versões [4K], [FHD] e [L] do mesmo filme em um único card"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Agrupar [4K]/[L]</span>
            {groupDuplicates && savedCardsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] tabular-nums">
                -{savedCardsCount}
              </span>
            )}
          </button>
        </div>

        {/* SCROLLABLE CATALOG */}
        <div className="flex-1 overflow-y-auto p-3.5 md:p-5 space-y-5">
          {/* CINEMATIC HERO SPOTLIGHT (Apple TV / Infuse inspired) */}
          {spotlight && (
            <div className="relative rounded-2xl md:rounded-3xl overflow-hidden border border-surface-500/20 bg-surface-900 min-h-[190px] sm:min-h-[230px] flex items-end shadow-2xl">
              {spotlight.poster && (
                <img
                  src={spotlight.poster}
                  alt={spotlight.cleanTitle}
                  className="absolute inset-0 w-full h-full object-cover object-center opacity-55 scale-105 blur-[1px]"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#05070c] via-[#05070c]/65 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#05070c]/90 via-[#05070c]/35 to-transparent" />

              <div className="relative z-10 p-5 sm:p-6 max-w-xl">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="px-2.5 py-0.5 rounded-full accent-bg text-white text-[10px] font-bold uppercase tracking-wider">
                    Em Destaque
                  </span>
                  {spotlight.variants.length > 1 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md text-[10px] font-semibold text-white">
                      {spotlight.variants.length} versões agrupadas
                    </span>
                  )}
                  {spotlight.rating && parseFloat(spotlight.rating) > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-400">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {parseFloat(spotlight.rating).toFixed(1)}
                    </span>
                  )}
                </div>

                <h2 className="font-display text-xl sm:text-3xl font-extrabold text-white leading-tight">
                  {spotlight.cleanTitle}
                </h2>

                {spotlight.plot && (
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">
                    {spotlight.plot}
                  </p>
                )}

                <div className="mt-4 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onPlayMovie(spotlight.variants[0].item, spotlight.variants[0].label)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-slate-950 text-xs sm:text-sm font-bold hover:bg-slate-200 active:scale-95 transition cursor-pointer shadow-lg"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Assistir
                  </button>
                  <button
                    type="button"
                    onClick={() => openDetail(spotlight)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white text-xs sm:text-sm font-semibold active:scale-95 transition cursor-pointer"
                  >
                    <Info className="w-4 h-4" />
                    Versões & Detalhes
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* POSTER GRID */}
          {groupedMovies.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 text-center">
              <Film className="w-10 h-10 mb-3 opacity-35" />
              <p className="text-sm font-medium text-slate-300">Nenhum filme disponível nesta seleção</p>
              <p className="text-xs mt-1">Listas apenas de TV ao vivo não contêm catálogo VOD.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-4">
                {groupedMovies.slice(0, visibleLimit).map((g) => {
                  const firstVariant = g.variants[0].item;
                  const isFav = g.variants.some((v) => favorites.has(v.item.id));
                  return (
                    <button
                      key={g.groupKey}
                      type="button"
                      onClick={() => openDetail(g)}
                      className="poster-card group text-left rounded-2xl overflow-hidden bg-[#0e1422] border border-white/[0.07] cursor-pointer flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full bg-[#131b2c] overflow-hidden">
                        {g.poster ? (
                          <img
                            src={g.poster}
                            alt={g.cleanTitle}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-slate-500">
                            <Film className="w-8 h-8 opacity-40 mb-2" />
                            <span className="text-[11px] line-clamp-3">{g.cleanTitle}</span>
                          </div>
                        )}

                        {g.rating && parseFloat(g.rating) > 0 && (
                          <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 text-amber-400 text-[10px] font-bold tabular-nums">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            {parseFloat(g.rating).toFixed(1)}
                          </span>
                        )}

                        {g.variants.length > 1 && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg accent-bg text-[10px] font-bold text-white shadow">
                            {g.variants.length} versões
                          </span>
                        )}

                        {isFav && (
                          <span className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/75 backdrop-blur-md">
                            <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                          </span>
                        )}

                        <div className="hidden md:flex absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition items-center justify-center">
                          <span className="w-12 h-12 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-2xl">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </span>
                        </div>
                      </div>

                      <div className="p-2.5 flex-1 flex flex-col justify-between">
                        <p className="text-xs font-semibold text-slate-100 line-clamp-2 leading-snug">
                          {g.cleanTitle}
                        </p>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span className="tabular-nums">{g.year || firstVariant.categoryName}</span>
                          {g.variants.length === 1 && g.variants[0].tags.length > 0 && (
                            <span className="text-slate-400 font-medium">{g.variants[0].tags[0]}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {groupedMovies.length > visibleLimit && (
                <div className="pt-2 pb-4 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 60)}
                    className="px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Carregar mais filmes ({groupedMovies.length - visibleLimit} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* MOBILE BOTTOM-SHEET / DESKTOP CINEMA MODAL */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[90dvh] overflow-y-auto glass-surface rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col sm:flex-row pb-safe sm:pb-0"
          >
            {/* Mobile Drag Indicator */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            <div className="sm:w-56 h-48 sm:h-auto bg-[#131b2c] shrink-0 relative overflow-hidden">
              {detailItem.poster ? (
                <img src={detailItem.poster} alt={detailItem.cleanTitle} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500">
                  <Film className="w-12 h-12 opacity-40" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="sm:hidden absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                      {detailItem.cleanTitle}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      {detailItem.year && <span className="tabular-nums">{detailItem.year}</span>}
                      <span>•</span>
                      <span>{detailItem.categoryName}</span>
                      {detailItem.rating && parseFloat(detailItem.rating) > 0 && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-amber-400 font-semibold tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            {parseFloat(detailItem.rating).toFixed(1)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailItem(null)}
                    className="hidden sm:block p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="mt-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {detailItem.plot || 'Selecione a versão desejada abaixo e toque em Assistir para abrir o player.'}
                </p>

                <div className="mt-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    {detailItem.variants.length > 1
                      ? `Escolha a versão (${detailItem.variants.length} disponíveis)`
                      : 'Versão disponível'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detailItem.variants.map((v, idx) => (
                      <button
                        key={v.item.id}
                        type="button"
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          selectedVariantIdx === idx
                            ? 'accent-bg border-transparent text-white shadow'
                            : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/10'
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
                    const chosen = detailItem.variants[selectedVariantIdx] || detailItem.variants[0];
                    onPlayMovie(chosen.item, chosen.label);
                    setDetailItem(null);
                  }}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-slate-950 text-sm font-bold hover:bg-slate-200 active:scale-95 transition cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Assistir Agora
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const chosen = detailItem.variants[selectedVariantIdx] || detailItem.variants[0];
                    onToggleFavorite(chosen.item.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 transition cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      favorites.has((detailItem.variants[selectedVariantIdx] || detailItem.variants[0]).item.id)
                        ? 'fill-rose-500 text-rose-500'
                        : ''
                    }`}
                  />
                  Favoritar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
