import React, { useMemo, useState } from 'react';
import { Film, Heart, Layers, Play, Search, Star, X } from 'lucide-react';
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

  const openDetail = (g: GroupedVod) => {
    setDetailItem(g);
    setSelectedVariantIdx(0);
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* Left Categories */}
      <aside className="w-56 lg:w-64 shrink-0 bg-[#0d1320] border-r border-white/5 flex flex-col min-h-0">
        <div className="p-3 border-b border-white/5">
          <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider px-2">Filmes</p>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(60);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition ${
              selectedCat === '__all__' ? 'bg-white text-slate-950 font-semibold' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span>Todos os filmes</span>
            <span className="text-[11px] opacity-70">{movies.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition ${
              selectedCat === '__fav__' ? 'bg-white text-slate-950 font-semibold' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              Favoritos
            </span>
            <span className="text-[11px] opacity-70">{movies.filter((m) => favorites.has(m.id)).length}</span>
          </button>

          <div className="my-2 h-px bg-white/5" />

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
                  ? 'accent-bg text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
              }`}
            >
              <span className="truncate text-left">{cat.name}</span>
              <span className="text-[10px] opacity-70 ml-2 shrink-0">{cat.count}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Poster Grid */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Toolbar */}
        <div className="shrink-0 px-5 py-3.5 border-b border-white/5 bg-[#0e1422]/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-60 sm:w-72">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar filme por título ou ano..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0b0f17] border border-white/10 text-xs text-white placeholder-slate-500"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3 py-2 rounded-xl bg-[#0b0f17] border border-white/10 text-xs text-slate-200 cursor-pointer"
            >
              <option value="default">Ordem da lista</option>
              <option value="az">A → Z</option>
              <option value="rating">Melhor nota</option>
              <option value="year">Mais recentes (ano)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleGroupDuplicates}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
              groupDuplicates
                ? 'accent-soft-bg accent-border text-white'
                : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
            }`}
            title="Agrupa versões [4K], [FHD] e [L] do mesmo filme em um único card"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Agrupar versões [4K]/[L]</span>
            {groupDuplicates && savedCardsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px]">
                -{savedCardsCount} repetidos
              </span>
            )}
          </button>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {groupedMovies.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 text-center">
              <Film className="w-10 h-10 mb-3 opacity-35" />
              <p className="text-sm font-medium text-slate-300">Nenhum filme disponível nesta seleção</p>
              <p className="text-xs mt-1">Listas apenas de TV ao vivo não contêm catálogo VOD.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                {groupedMovies.slice(0, visibleLimit).map((g) => {
                  const firstVariant = g.variants[0].item;
                  const isFav = g.variants.some((v) => favorites.has(v.item.id));
                  return (
                    <button
                      key={g.groupKey}
                      type="button"
                      onClick={() => openDetail(g)}
                      className="group text-left rounded-xl overflow-hidden bg-[#111827] border border-white/5 hover:border-white/25 transition-all hover:-translate-y-0.5 focus-visible:scale-[1.02] cursor-pointer flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full bg-[#161e2e] overflow-hidden">
                        {g.poster ? (
                          <img
                            src={g.poster}
                            alt={g.cleanTitle}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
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

                        {/* Rating pill */}
                        {g.rating && parseFloat(g.rating) > 0 && (
                          <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md accent-bg text-white text-[10px] font-bold shadow">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            {parseFloat(g.rating).toFixed(1)}
                          </span>
                        )}

                        {/* Multi-version badge */}
                        {g.variants.length > 1 && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/80 border border-white/15 text-[10px] font-semibold text-sky-300 backdrop-blur-sm">
                            {g.variants.length} versões
                          </span>
                        )}

                        {isFav && (
                          <span className="absolute bottom-2 right-2 p-1 rounded-full bg-black/75">
                            <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                          </span>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                          <span className="w-11 h-11 rounded-full accent-bg text-white flex items-center justify-center shadow-lg">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </span>
                        </div>
                      </div>

                      <div className="p-2.5 flex-1 flex flex-col justify-between">
                        <p className="text-xs font-medium text-slate-100 line-clamp-2 leading-snug">
                          {g.cleanTitle}
                        </p>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>{g.year || firstVariant.categoryName}</span>
                          {g.variants.length === 1 && g.variants[0].tags.length > 0 && (
                            <span className="text-slate-400">{g.variants[0].tags[0]}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {groupedMovies.length > visibleLimit && (
                <div className="mt-6 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 60)}
                    className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Carregar mais filmes ({groupedMovies.length - visibleLimit} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Movie Detail & Version Picker Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#111827] border border-white/10 rounded-2xl overflow-hidden shadow-2xl flex flex-col sm:flex-row"
          >
            <div className="sm:w-56 aspect-[2/3] sm:aspect-auto bg-[#161e2e] shrink-0 relative">
              {detailItem.poster ? (
                <img src={detailItem.poster} alt={detailItem.cleanTitle} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500">
                  <Film className="w-12 h-12 opacity-40" />
                </div>
              )}
            </div>

            <div className="flex-1 p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-white leading-tight">{detailItem.cleanTitle}</h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      {detailItem.year && <span>{detailItem.year}</span>}
                      <span>•</span>
                      <span>{detailItem.categoryName}</span>
                      {detailItem.rating && parseFloat(detailItem.rating) > 0 && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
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
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="mt-4 text-xs text-slate-300 leading-relaxed">
                  {detailItem.plot || 'Selecione a versão desejada abaixo e clique em Assistir para abrir o player.'}
                </p>

                {/* Version Selector */}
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
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                          selectedVariantIdx === idx
                            ? 'accent-bg border-transparent text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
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
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl accent-bg text-white text-sm font-semibold hover:brightness-110 transition cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition cursor-pointer"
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
