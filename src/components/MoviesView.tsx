import React, { useEffect, useMemo, useState } from 'react';
import {
  FilmSlate,
  Heart,
  ListBullets,
  LockSimple,
  MagnifyingGlass,
  Play,
  SlidersHorizontal,
  SquaresFour,
  Stack,
  Star,
  X,
} from '@phosphor-icons/react';
import type { CategoryItem, GroupedVod, MoviesPreferences, ParentalConfig, VodItem } from '../types/media';
import { groupVodItems, smartMatch } from '../utils/dedupe';
import { isCategoryRestricted, isItemRestricted } from '../utils/parental';

interface MoviesViewProps {
  categories: CategoryItem[];
  movies: VodItem[];
  groupDuplicates: boolean;
  onToggleGroupDuplicates: () => void;
  prefs: MoviesPreferences;
  onUpdatePrefs: (patch: Partial<MoviesPreferences>) => void;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  onRequestParentalUnlock: (reason: string, onUnlocked: () => void) => void;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onPlayMovie: (movie: VodItem, variantLabel?: string) => void;
  initialMovie?: GroupedVod | null;
  onConsumedInitialMovie?: () => void;
}

export const MoviesView: React.FC<MoviesViewProps> = ({
  categories,
  movies,
  groupDuplicates,
  onToggleGroupDuplicates,
  prefs,
  onUpdatePrefs,
  parentalConfig,
  parentalUnlocked,
  onRequestParentalUnlock,
  favorites,
  onToggleFavorite,
  onPlayMovie,
  initialMovie,
  onConsumedInitialMovie,
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('__all__');
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<GroupedVod | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  const handleSelectCategory = (catId: string, catName: string) => {
    const restricted =
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isCategoryRestricted(catId, catName, parentalConfig);
    if (restricted) {
      onRequestParentalUnlock(`Desbloquear categoria "${catName}"`, () => {
        setSelectedCat(catId);
        setVisibleLimit(60);
      });
      return;
    }
    setSelectedCat(catId);
    setVisibleLimit(60);
  };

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

    if (prefs.defaultSort === 'az') {
      grouped = [...grouped].sort((a, b) => a.cleanTitle.localeCompare(b.cleanTitle, 'pt-BR'));
    } else if (prefs.defaultSort === 'rating') {
      grouped = [...grouped].sort((a, b) => parseFloat(b.rating || '0') - parseFloat(a.rating || '0'));
    } else if (prefs.defaultSort === 'year') {
      grouped = [...grouped].sort((a, b) => parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10));
    } else if (prefs.defaultSort === 'recent') {
      grouped = [...grouped].sort((a, b) => {
        const addB = Number(b.variants[0]?.item.added || 0);
        const addA = Number(a.variants[0]?.item.added || 0);
        if (addB !== addA) return addB - addA;
        return parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10);
      });
    }

    return grouped;
  }, [movies, selectedCat, favorites, groupDuplicates, query, prefs.defaultSort]);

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

  const favCount = useMemo(() => movies.filter((m) => favorites.has(m.id)).length, [movies, favorites]);

  const openDetail = (g: GroupedVod) => {
    const restricted =
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isItemRestricted(g.cleanTitle, g.categoryId, g.categoryName, parentalConfig);
    if (restricted) {
      onRequestParentalUnlock(`Desbloquear "${g.cleanTitle}"`, () => {
        setDetailItem(g);
        setSelectedVariantIdx(0);
      });
      return;
    }
    setDetailItem(g);
    setSelectedVariantIdx(0);
  };

  useEffect(() => {
    if (initialMovie) {
      openDetail(initialMovie);
      onConsumedInitialMovie?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMovie?.groupKey]);

  const gridColsClass =
    prefs.density === 'compact'
      ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3 sm:gap-4'
      : prefs.density === 'large'
        ? 'grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5'
        : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5';

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-[#080D16]">
      {/* DESKTOP LEFT CATEGORIES (>= md) */}
      <aside className="hidden md:flex w-56 lg:w-60 shrink-0 bg-[#101827] border-r border-white/10 flex-col min-h-0">
        <div className="px-4 py-4 border-b border-white/10">
          <h1 className="font-display text-[15px] font-semibold text-[#F4F7FB]">Filmes</h1>
          <p className="text-[12px] text-[#8996A8] tabular-nums mt-0.5">{movies.length} itens na lista</p>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(60);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-[13px] font-medium cursor-pointer transition ${
              selectedCat === '__all__'
                ? 'bg-[#172235] text-[#F4F7FB] font-semibold border-l-2 border-[#25DCC3]'
                : 'text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/5'
            }`}
          >
            <span>Todos os filmes</span>
            <span className="text-[11px] tabular-nums opacity-70">{movies.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-[13px] font-medium cursor-pointer transition ${
              selectedCat === '__fav__'
                ? 'bg-[#172235] text-[#F4F7FB] font-semibold border-l-2 border-[#25DCC3]'
                : 'text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <Heart size={14} weight="fill" className="text-[#E5484D]" />
              Favoritos
            </span>
            <span className="text-[11px] tabular-nums opacity-70">{favCount}</span>
          </button>

          <div className="my-2 h-px bg-white/10" />

          {categories.map((cat) => {
            const locked =
              parentalConfig.enabled &&
              !parentalUnlocked &&
              isCategoryRestricted(cat.id, cat.name, parentalConfig);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id, cat.name)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-[13px] cursor-pointer transition ${
                  selectedCat === cat.id
                    ? 'bg-[#172235] text-[#F4F7FB] font-semibold border-l-2 border-[#25DCC3]'
                    : 'text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/5'
                }`}
              >
                <span className="truncate text-left flex items-center gap-1.5 min-w-0">
                  {locked && <LockSimple size={13} weight="fill" className="text-[#E5484D] shrink-0" />}
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className="text-[11px] tabular-nums opacity-65 ml-2 shrink-0">{cat.count}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* MOBILE CATEGORY TABS (< md) */}
        <div className="md:hidden shrink-0 px-3 pt-2.5 pb-2 bg-[#101827] border-b border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCat('__all__')}
            className={`shrink-0 px-3 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer ${
              selectedCat === '__all__' ? 'bg-[#25DCC3] text-[#080D16]' : 'bg-[#172235] text-[#8996A8]'
            }`}
          >
            Todos ({movies.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer ${
              selectedCat === '__fav__' ? 'bg-[#25DCC3] text-[#080D16]' : 'bg-[#172235] text-[#8996A8]'
            }`}
          >
            <Heart size={12} weight="fill" className="text-[#E5484D]" />
            Favoritos ({favCount})
          </button>
          {categories.map((cat) => {
            const locked =
              parentalConfig.enabled &&
              !parentalUnlocked &&
              isCategoryRestricted(cat.id, cat.name, parentalConfig);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id, cat.name)}
                className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-medium cursor-pointer ${
                  selectedCat === cat.id ? 'bg-[#25DCC3] text-[#080D16] font-semibold' : 'bg-[#172235] text-[#8996A8]'
                }`}
              >
                {locked && <LockSimple size={11} weight="fill" />}
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* CLEAN TOOLBAR WITH VIEW SETTINGS */}
        <div className="shrink-0 px-4 md:px-7 py-3 border-b border-white/10 bg-[#080D16] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <div className="relative flex-1 sm:max-w-xs">
              <MagnifyingGlass size={16} weight="regular" className="text-[#8996A8] absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar filme..."
                className="w-full pl-9 pr-3 py-2 rounded-[8px] bg-[#101827] border border-white/10 text-sm sm:text-[13px] text-[#F4F7FB] placeholder-[#8996A8]"
              />
            </div>

            <select
              value={prefs.defaultSort}
              onChange={(e) => onUpdatePrefs({ defaultSort: e.target.value as MoviesPreferences['defaultSort'] })}
              className="px-3 py-2 rounded-[8px] bg-[#101827] border border-white/10 text-[13px] text-[#F4F7FB] cursor-pointer shrink-0"
              aria-label="Ordenar filmes"
            >
              <option value="default">Ordem da lista</option>
              <option value="recent">Recém adicionados</option>
              <option value="az">A → Z</option>
              <option value="rating">Melhor nota</option>
              <option value="year">Ano (mais novos)</option>
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleGroupDuplicates}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-xs font-medium border transition cursor-pointer ${
                groupDuplicates
                  ? 'bg-[#172235] border-[#25DCC3] text-[#F4F7FB]'
                  : 'bg-[#101827] border-white/10 text-[#8996A8] hover:text-[#F4F7FB]'
              }`}
              title="Agrupa versões [4K], [FHD] e [L] do mesmo filme"
            >
              <Stack size={15} weight="regular" />
              <span className="hidden sm:inline">Agrupar versões</span>
              {groupDuplicates && savedCardsCount > 0 && (
                <span className="text-[11px] text-[#25DCC3] tabular-nums">-{savedCardsCount}</span>
              )}
            </button>

            <div className="flex items-center rounded-[8px] bg-[#101827] border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'grid' })}
                aria-label="Visualização em grade"
                className={`p-1.5 rounded-[6px] cursor-pointer transition ${
                  prefs.viewMode === 'grid' ? 'bg-[#172235] text-[#25DCC3]' : 'text-[#8996A8] hover:text-[#F4F7FB]'
                }`}
              >
                <SquaresFour size={16} weight="regular" />
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'list' })}
                aria-label="Visualização em lista"
                className={`p-1.5 rounded-[6px] cursor-pointer transition ${
                  prefs.viewMode === 'list' ? 'bg-[#172235] text-[#25DCC3]' : 'text-[#8996A8] hover:text-[#F4F7FB]'
                }`}
              >
                <ListBullets size={16} weight="regular" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPrefsOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] border text-xs font-medium cursor-pointer transition ${
                prefsOpen
                  ? 'bg-[#25DCC3] text-[#080D16] border-transparent font-bold'
                  : 'bg-[#101827] border-white/10 text-[#8996A8] hover:text-[#F4F7FB]'
              }`}
            >
              <SlidersHorizontal size={15} weight="regular" />
              <span className="hidden sm:inline">Exibição</span>
            </button>
          </div>
        </div>

        {/* INLINE VIEW PREFERENCES BAR */}
        {prefsOpen && (
          <div className="shrink-0 px-4 md:px-7 py-3 bg-[#101827] border-b border-white/10 flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[#8996A8]">Densidade:</span>
              {(['compact', 'comfortable', 'large'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onUpdatePrefs({ density: d })}
                  className={`px-2.5 py-1 rounded-[6px] border cursor-pointer ${
                    prefs.density === d
                      ? 'bg-[#25DCC3] text-[#080D16] border-transparent font-bold'
                      : 'bg-[#172235] border-white/10 text-[#F4F7FB]'
                  }`}
                >
                  {d === 'compact' ? 'Compacta' : d === 'comfortable' ? 'Padrão' : 'Grande (TV)'}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-[#F4F7FB] cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.showMetadataBadges}
                onChange={(e) => onUpdatePrefs({ showMetadataBadges: e.target.checked })}
                className="w-3.5 h-3.5 accent-[#25DCC3]"
              />
              <span>Mostrar selos de nota e versões na capa</span>
            </label>
          </div>
        )}

        {/* SCROLLABLE CATALOG */}
        <div className="flex-1 overflow-y-auto px-4 md:px-7 py-5">
          {groupedMovies.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-[#8996A8] text-center">
              <FilmSlate size={36} weight="regular" className="mb-3 opacity-40" />
              <p className="text-sm font-medium text-[#F4F7FB]">Nenhum filme disponível nesta seleção</p>
              <p className="text-xs mt-1">Tente outra categoria ou limpe o campo de busca.</p>
            </div>
          ) : prefs.viewMode === 'list' ? (
            /* DETAILED LIST MODE */
            <div className="space-y-2 max-w-4xl">
              {groupedMovies.slice(0, visibleLimit).map((g) => {
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(g.cleanTitle, g.categoryId, g.categoryName, parentalConfig);
                return (
                  <button
                    key={g.groupKey}
                    type="button"
                    data-focusable="true"
                    onClick={() => openDetail(g)}
                    className="w-full flex items-center gap-4 p-3 rounded-[10px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-left cursor-pointer"
                  >
                    <div className="w-12 h-16 rounded-[6px] bg-[#172235] overflow-hidden shrink-0">
                      {g.poster && !locked ? (
                        <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                          {locked ? <LockSimple size={18} weight="fill" /> : <FilmSlate size={18} weight="regular" />}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#F4F7FB] truncate">{g.cleanTitle}</p>
                      <p className="text-[12px] text-[#8996A8] mt-0.5 tabular-nums truncate">
                        {g.year ? `${g.year} • ` : ''}
                        {g.categoryName}
                        {g.variants.length > 1 ? ` • ${g.variants.length} versões` : ''}
                      </p>
                    </div>
                    {g.rating && parseFloat(g.rating) > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4F7FB] tabular-nums shrink-0">
                        <Star size={12} weight="fill" className="text-amber-400" />
                        {parseFloat(g.rating).toFixed(1)}
                      </span>
                    )}
                    <span className="w-9 h-9 rounded-[8px] bg-[#172235] text-[#25DCC3] flex items-center justify-center shrink-0">
                      {locked ? <LockSimple size={16} weight="fill" /> : <Play size={16} weight="fill" />}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            /* CLEAN DESIGN.md POSTER GRID (Title & meta cleanly BELOW artwork) */
            <div className={`grid ${gridColsClass}`}>
              {groupedMovies.slice(0, visibleLimit).map((g) => {
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(g.cleanTitle, g.categoryId, g.categoryName, parentalConfig);
                return (
                  <button
                    key={g.groupKey}
                    type="button"
                    data-focusable="true"
                    onClick={() => openDetail(g)}
                    className="text-left rounded-[10px] cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                      {g.poster ? (
                        <img
                          src={g.poster}
                          alt={g.cleanTitle}
                          loading="lazy"
                          className={`w-full h-full object-cover ${locked ? 'blur-lg opacity-35' : ''}`}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-[#8996A8] bg-[#172235]">
                          <FilmSlate size={26} weight="regular" className="opacity-50 mb-2" />
                          <span className="text-[12px] line-clamp-3">{g.cleanTitle}</span>
                        </div>
                      )}

                      {locked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/40 text-[#F4F7FB]">
                          <LockSimple size={24} weight="fill" className="text-[#E5484D]" />
                          <span className="text-[11px] font-semibold">PIN</span>
                        </div>
                      )}

                      {!locked && prefs.showMetadataBadges && g.variants.length > 1 && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[5px] bg-[#080D16]/85 border border-white/15 text-[10px] font-semibold text-[#25DCC3] tabular-nums">
                          {g.variants.length}x
                        </span>
                      )}

                      {!locked && prefs.showMetadataBadges && g.rating && parseFloat(g.rating) > 0 && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-[#080D16]/85 border border-white/15 text-[#F4F7FB] text-[10px] font-semibold tabular-nums">
                          <Star size={10} weight="fill" className="text-amber-400" />
                          {parseFloat(g.rating).toFixed(1)}
                        </span>
                      )}
                    </div>

                    <div className="pt-2.5 px-0.5">
                      <p className="text-[14px] font-semibold text-[#F4F7FB] truncate leading-snug">
                        {g.cleanTitle}
                      </p>
                      <p className="text-[12px] text-[#8996A8] truncate mt-0.5 tabular-nums">
                        {g.year ? `${g.year}` : g.categoryName}
                        {g.variants.length > 1 ? ` • ${g.variants.length} versões` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {groupedMovies.length > visibleLimit && (
            <div className="pt-6 pb-4 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="px-5 py-2.5 rounded-[8px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer"
              >
                Carregar mais filmes ({groupedMovies.length - visibleLimit} restantes)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* DETAIL MODAL */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto bg-[#101827] border border-white/10 rounded-t-[16px] sm:rounded-[12px] shadow-2xl flex flex-col sm:flex-row pb-safe sm:pb-0"
          >
            <div className="sm:w-56 h-48 sm:h-auto bg-[#172235] shrink-0 relative overflow-hidden">
              {detailItem.poster ? (
                <img src={detailItem.poster} alt={detailItem.cleanTitle} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                  <FilmSlate size={42} weight="regular" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="sm:hidden absolute top-3 right-3 p-2 rounded-full bg-black/75 text-white"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#F4F7FB] leading-tight">
                      {detailItem.cleanTitle}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-[#8996A8] tabular-nums">
                      {detailItem.year && <span>{detailItem.year}</span>}
                      {detailItem.year && <span>•</span>}
                      <span>{detailItem.categoryName}</span>
                      {detailItem.rating && parseFloat(detailItem.rating) > 0 && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-[#F4F7FB] font-semibold">
                            <Star size={13} weight="fill" className="text-amber-400" />
                            {parseFloat(detailItem.rating).toFixed(1)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailItem(null)}
                    className="hidden sm:block p-1.5 rounded-[8px] text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/10 cursor-pointer"
                  >
                    <X size={18} weight="bold" />
                  </button>
                </div>

                <p className="mt-3.5 text-[14px] text-[#cbd5e1] leading-relaxed">
                  {detailItem.plot || 'Selecione a versão desejada abaixo e clique em Assistir.'}
                </p>

                <div className="mt-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8996A8] mb-2">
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
                    const chosen = detailItem.variants[selectedVariantIdx] || detailItem.variants[0];
                    onPlayMovie(chosen.item, chosen.label);
                    setDetailItem(null);
                  }}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#25DCC3] text-[#080D16] text-sm font-bold cursor-pointer"
                >
                  <Play size={16} weight="fill" />
                  Assistir
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const chosen = detailItem.variants[selectedVariantIdx] || detailItem.variants[0];
                    onToggleFavorite(chosen.item.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-[#172235] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer"
                >
                  <Heart
                    size={16}
                    weight={
                      favorites.has((detailItem.variants[selectedVariantIdx] || detailItem.variants[0]).item.id)
                        ? 'fill'
                        : 'regular'
                    }
                    className={
                      favorites.has((detailItem.variants[selectedVariantIdx] || detailItem.variants[0]).item.id)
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
