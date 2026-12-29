import React, { useEffect, useMemo, useState } from 'react';
import {
  FilmSlate,
  Heart,
  ListBullets,
  LockSimple,
  MagnifyingGlass,
  Play,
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

  useEffect(() => {
    const onTvBack = (ev: Event) => {
      if (detailItem) {
        ev.preventDefault();
        setDetailItem(null);
      }
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
  }, [detailItem]);

  // Automatic responsive grid: always compact 3-col on mobile (< md), standard comfortable on 16:9 desktop/TV
  const gridColsClass =
    'grid-cols-3 sm:grid-cols-4 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5 sm:gap-4 md:gap-5';

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-canvas">
      {/* DESKTOP LEFT CATEGORIES (>= md) */}
      <aside className="hidden md:flex w-56 lg:w-60 shrink-0 bg-surface border-r border-white/[0.07] flex-col min-h-0">
        <div className="px-4 py-4 border-b border-white/[0.07]">
          <h1 className="font-display text-[16px] font-bold text-ink">Filmes</h1>
          <p className="text-[11px] text-muted font-mono-meta mt-0.5">{movies.length} itens na lista</p>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('__all__');
              setVisibleLimit(60);
            }}
            className={`tv-compact-focus w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-[13px] font-medium cursor-pointer transition-colors ${
              selectedCat === '__all__'
                ? 'bg-elevated text-ink font-semibold ring-1 ring-accent/45'
                : 'text-muted hover:text-ink hover:bg-white/5'
            }`}
          >
            <span>Todos os filmes</span>
            <span className="text-[11px] tabular-nums opacity-70">{movies.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`tv-compact-focus w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-[13px] font-medium cursor-pointer transition-colors ${
              selectedCat === '__fav__'
                ? 'bg-elevated text-ink font-semibold ring-1 ring-accent/45'
                : 'text-muted hover:text-ink hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <Heart size={14} weight="fill" className="text-live" />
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
                className={`tv-compact-focus w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-[13px] cursor-pointer transition-colors ${
                  selectedCat === cat.id
                    ? 'bg-elevated text-ink font-semibold ring-1 ring-accent/45'
                    : 'text-muted hover:text-ink hover:bg-white/5'
                }`}
              >
                <span className="truncate text-left flex items-center gap-1.5 min-w-0">
                  {locked && <LockSimple size={13} weight="fill" className="text-live shrink-0" />}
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
        {/* MOBILE CATEGORY TABS (< md) — Clean single row, zero redundant search/filter clutter */}
        <div className="md:hidden shrink-0 px-3 py-2 bg-surface border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCat('__all__')}
            className={`shrink-0 px-3 py-1 rounded-[7px] text-xs font-semibold cursor-pointer ${
              selectedCat === '__all__' ? 'bg-accent text-accent-fg' : 'bg-elevated text-muted'
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-[7px] text-xs font-semibold cursor-pointer ${
              selectedCat === '__fav__' ? 'bg-accent text-accent-fg' : 'bg-elevated text-muted'
            }`}
          >
            <Heart size={11} weight="fill" className="text-live" />
            Favoritos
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
                className={`shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-[7px] text-xs font-medium cursor-pointer ${
                  selectedCat === cat.id ? 'bg-accent text-accent-fg font-semibold' : 'bg-elevated text-muted'
                }`}
              >
                {locked && <LockSimple size={11} weight="fill" />}
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* DESKTOP / TV TOOLBAR (>= md only — mobile stays ultra-clean!) */}
        <div className="hidden md:flex shrink-0 px-7 py-3 border-b border-white/10 bg-canvas items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <div className="relative flex-1 max-w-xs">
              <MagnifyingGlass size={16} weight="regular" className="text-muted absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar filme..."
                className="w-full pl-9 pr-3 py-2 rounded-[8px] bg-surface border border-white/10 text-[13px] text-ink placeholder-muted"
              />
            </div>

            <select
              value={prefs.defaultSort}
              onChange={(e) => onUpdatePrefs({ defaultSort: e.target.value as MoviesPreferences['defaultSort'] })}
              className="px-3 py-2 rounded-[8px] bg-surface border border-white/10 text-[13px] text-ink cursor-pointer shrink-0"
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
                  ? 'bg-elevated border-accent text-ink'
                  : 'bg-surface border-white/10 text-muted hover:text-ink'
              }`}
              title="Agrupa versões [4K], [FHD] e [L] do mesmo filme"
            >
              <Stack size={15} weight="regular" />
              <span>Agrupar versões</span>
              {groupDuplicates && savedCardsCount > 0 && (
                <span className="text-[11px] text-accent tabular-nums">-{savedCardsCount}</span>
              )}
            </button>

            <div className="flex items-center rounded-[8px] bg-surface border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'grid' })}
                aria-label="Visualização em grade"
                className={`p-1.5 rounded-[6px] cursor-pointer transition ${
                  prefs.viewMode === 'grid' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <SquaresFour size={16} weight="regular" />
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'list' })}
                aria-label="Visualização em lista"
                className={`p-1.5 rounded-[6px] cursor-pointer transition ${
                  prefs.viewMode === 'list' ? 'bg-elevated text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <ListBullets size={16} weight="regular" />
              </button>
            </div>
          </div>
        </div>

        {/* SCROLLABLE CATALOG */}
        <div className="flex-1 overflow-y-auto px-3 md:px-7 py-3.5 md:py-5">
          {groupedMovies.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted text-center">
              <FilmSlate size={36} weight="regular" className="mb-3 opacity-40" />
              <p className="text-sm font-medium text-ink">Nenhum filme disponível nesta seleção</p>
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
                    className="w-full flex items-center gap-4 p-3 rounded-[10px] bg-surface hover:bg-elevated border border-white/10 text-left cursor-pointer"
                  >
                    <div className="w-12 h-16 rounded-[6px] bg-elevated overflow-hidden shrink-0">
                      {g.poster && !locked ? (
                        <img src={g.poster} alt={g.cleanTitle} loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted">
                          {locked ? <LockSimple size={18} weight="fill" /> : <FilmSlate size={18} weight="regular" />}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-ink truncate">{g.cleanTitle}</p>
                      <p className="text-[12px] text-muted mt-0.5 tabular-nums truncate">
                        {g.year ? `${g.year} • ` : ''}
                        {g.categoryName}
                        {g.variants.length > 1 ? ` • ${g.variants.length} versões` : ''}
                      </p>
                    </div>
                    {g.rating && parseFloat(g.rating) > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink tabular-nums shrink-0">
                        <Star size={12} weight="fill" className="text-amber-400" />
                        {parseFloat(g.rating).toFixed(1)}
                      </span>
                    )}
                    <span className="w-9 h-9 rounded-[8px] bg-elevated text-accent flex items-center justify-center shrink-0">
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
                    className="group text-left rounded-[12px] cursor-pointer flex flex-col"
                  >
                    <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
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
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-muted bg-elevated">
                          <FilmSlate size={26} weight="regular" className="opacity-50 mb-2" />
                          <span className="text-[12px] line-clamp-3">{g.cleanTitle}</span>
                        </div>
                      )}

                      {locked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/40 text-ink">
                          <LockSimple size={24} weight="fill" className="text-live" />
                          <span className="text-[11px] font-semibold">PIN</span>
                        </div>
                      )}

                      {!locked && g.variants.length > 1 && (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/15 text-[10px] font-semibold text-accent tabular-nums">
                          {g.variants.length}x
                        </span>
                      )}

                      {!locked && g.rating && parseFloat(g.rating) > 0 && (
                        <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/15 text-ink text-[10px] font-semibold tabular-nums">
                          <Star size={9} weight="fill" className="text-amber-400" />
                          {parseFloat(g.rating).toFixed(1)}
                        </span>
                      )}
                    </div>

                    <div className="pt-1.5 sm:pt-2.5 px-0.5">
                      <p className="text-[12px] sm:text-[14px] font-semibold text-ink truncate leading-snug">
                        {g.cleanTitle}
                      </p>
                      <p className="text-[10px] sm:text-[12px] text-muted truncate mt-0.5 tabular-nums">
                        {g.year ? `${g.year}` : g.categoryName}
                        {g.variants.length > 1 ? ` • ${g.variants.length}v` : ''}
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
                className="px-5 py-2.5 rounded-[8px] bg-surface hover:bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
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
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            data-tv-scope="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="vistuno-modal-in vistuno-dock-surface w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto bg-surface border border-white/[0.09] rounded-t-[20px] sm:rounded-[18px] flex flex-col sm:flex-row pb-safe sm:pb-0"
          >
            <div className="sm:w-56 bg-canvas shrink-0 relative overflow-hidden flex items-center justify-center sm:block py-4 sm:py-0">
              {detailItem.poster ? (
                <>
                  {/* Blurred atmospheric backdrop on mobile so full 2:3 poster fits 100% uncropped */}
                  <img
                    src={detailItem.poster}
                    alt=""
                    aria-hidden="true"
                    className="sm:hidden absolute inset-0 w-full h-full object-cover opacity-30 blur-2xl scale-110 pointer-events-none"
                  />
                  <div className="sm:hidden absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-surface pointer-events-none" />
                  <img
                    src={detailItem.poster}
                    alt={detailItem.cleanTitle}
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
                onClick={() => setDetailItem(null)}
                className="sm:hidden absolute top-3 right-3 z-20 p-2 rounded-full bg-black/75 text-white cursor-pointer"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between min-w-0">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-ink leading-tight">
                      {detailItem.cleanTitle}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-muted tabular-nums">
                      {detailItem.year && <span>{detailItem.year}</span>}
                      {detailItem.year && <span>•</span>}
                      <span>{detailItem.categoryName}</span>
                      {detailItem.rating && parseFloat(detailItem.rating) > 0 && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-ink font-semibold">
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
                    className="hidden sm:block p-1.5 rounded-[8px] text-muted hover:text-ink hover:bg-white/10 cursor-pointer"
                  >
                    <X size={18} weight="bold" />
                  </button>
                </div>

                {detailItem.plot && (
                  <p className="mt-3.5 text-[14px] text-ink/85 leading-relaxed">{detailItem.plot}</p>
                )}

                <div className="mt-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted mb-2">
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
                            ? 'bg-accent text-accent-fg border-transparent font-bold'
                            : 'bg-elevated border-white/10 text-ink'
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
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-accent text-accent-fg text-sm font-bold cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-elevated border border-white/10 text-xs font-semibold text-ink cursor-pointer"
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
