import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CaretLeft,
  ClockCounterClockwise,
  FilmSlate,
  Heart,
  LockSimple,
  Star,
} from '@phosphor-icons/react';
import type {
  CategoryItem,
  EnrichedMetadataRecord,
  GroupedVod,
  MetadataSettings,
  MoviesPreferences,
  ParentalConfig,
  PlaylistSource,
  VodItem,
  WatchHistoryEntry,
} from '../types/media';
import { groupVodItems } from '../utils/dedupe';
import { isCategoryRestricted, isItemRestricted } from '../utils/parental';
import {
  getCachedMetadata,
  resolveEnrichedMetadata,
  upgradeKnownImageUrl,
} from '../services/metadataEnricher';
import { MovieDetailScreen } from './MovieDetailScreen';
import { getLongPressCardProps } from '../utils/tvContextMenu';

interface MoviesViewProps {
  activePlaylist?: PlaylistSource | null;
  metadataSettings?: MetadataSettings;
  history?: WatchHistoryEntry[];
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
  onPlayMovie: (movie: VodItem, variantLabel?: string, restart?: boolean) => void;
  initialMovie?: GroupedVod | null;
  onConsumedInitialMovie?: () => void;
}

/**
 * 10-Foot Smart TV Cinema Showcase — Movies
 * Left zone (`categories`): Clean TiviMate-inspired category column with solid active pill & counts.
 * Right zone (`content`):
 *   - Top Stage: Live Cinema Preview that updates in real time as the TV remote moves across posters
 *     (backdrop, title, rating, year, duration, cast, director & synopsis — no need to open a modal just to read!).
 *   - Bottom Stage: Clean poster grid (5 columns on TV) opening the Fullscreen Cinema Detail Screen on OK.
 */
export const MoviesView: React.FC<MoviesViewProps> = ({
  activePlaylist = null,
  metadataSettings,
  history = [],
  categories,
  movies,
  groupDuplicates,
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
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [detailItem, setDetailItem] = useState<GroupedVod | null>(null);
  const [previewItem, setPreviewItem] = useState<GroupedVod | null>(null);
  const [previewMeta, setPreviewMeta] = useState<EnrichedMetadataRecord | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState<boolean>(true);
  const categoriesRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const focusFirstMovieCard = () => {
    window.requestAnimationFrame(() => {
      const firstCard = gridRef.current?.querySelector<HTMLElement>('button[data-focusable="true"]');
      if (firstCard) {
        firstCard.focus({ preventScroll: true });
      }
    });
  };

  const reopenCategories = () => {
    setCategoriesOpen(true);
    window.requestAnimationFrame(() => {
      const target =
        categoriesRef.current?.querySelector<HTMLElement>('[data-tv-active="true"]') ||
        categoriesRef.current?.querySelector<HTMLElement>('button[data-focusable="true"]');
      if (target) {
        target.focus({ preventScroll: true });
      }
    });
  };

  // Reopen Categories sidebar when pressing Left at the left edge of the poster grid OR pressing Back!
  useEffect(() => {
    const onOpenCategories = (ev: Event) => {
      if (!detailItem && !categoriesOpen) {
        ev.preventDefault();
        reopenCategories();
      }
    };
    const onTvBack = (ev: Event) => {
      if (!detailItem && !categoriesOpen) {
        ev.preventDefault();
        reopenCategories();
      }
    };
    window.addEventListener('vistuno:open-categories', onOpenCategories);
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => {
      window.removeEventListener('vistuno:open-categories', onOpenCategories);
      window.removeEventListener('vistuno:tv-back', onTvBack);
    };
  }, [detailItem, categoriesOpen]);

  const selectCategoryAndExplore = (catId: string) => {
    setSelectedCat(catId);
    setVisibleLimit(60);
    setCategoriesOpen(false);
    focusFirstMovieCard();
  };

  const movieHistoryIds = useMemo(
    () => new Set(history.filter((h) => h.mediaType === 'movie').map((h) => h.id)),
    [history]
  );

  const handleSelectCategory = (catId: string, catName: string) => {
    const restricted =
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isCategoryRestricted(catId, catName, parentalConfig);
    if (restricted) {
      onRequestParentalUnlock(`Desbloquear categoria "${catName}"`, () => {
        selectCategoryAndExplore(catId);
      });
      return;
    }
    selectCategoryAndExplore(catId);
  };

  const groupedMovies = useMemo(() => {
    let base = movies;
    if (selectedCat === '__fav__') {
      base = base.filter((m) => favorites.has(m.id));
    } else if (selectedCat === '__hist__') {
      base = base.filter((m) => movieHistoryIds.has(m.id));
    } else if (selectedCat !== '__all__') {
      base = base.filter((m) => m.categoryId === selectedCat);
    }

    let grouped = groupVodItems(base, groupDuplicates);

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
  }, [movies, selectedCat, favorites, movieHistoryIds, groupDuplicates, prefs.defaultSort]);

  const activePreview = useMemo(() => {
    if (previewItem && groupedMovies.some((g) => g.groupKey === previewItem.groupKey)) {
      return previewItem;
    }
    return groupedMovies[0] || null;
  }, [previewItem, groupedMovies]);

  // Debounced live metadata fetch for the currently focused movie on TV (cast, director, duration, synopsis)
  useEffect(() => {
    if (!activePreview) {
      setPreviewMeta(null);
      return;
    }
    const cached = getCachedMetadata(activePreview.groupKey);
    setPreviewMeta(cached);

    if (!activePlaylist || !metadataSettings || cached?.plot) return;
    let cancelled = false;
    const primary = activePreview.variants[0]?.item;
    if (!primary) return;

    const timer = window.setTimeout(() => {
      resolveEnrichedMetadata({
        itemKey: activePreview.groupKey,
        itemId: primary.id,
        kind: 'movie',
        rawTitle: primary.name,
        year: activePreview.year,
        hasBackdrop: Boolean(activePreview.backdrop),
        hasPlot: Boolean(activePreview.plot),
        playlist: activePlaylist,
        settings: metadataSettings,
      })
        .then((rec) => {
          if (!cancelled && rec) setPreviewMeta(rec);
        })
        .catch(() => {});
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activePreview, activePlaylist, metadataSettings]);

  const favCount = useMemo(() => movies.filter((m) => favorites.has(m.id)).length, [movies, favorites]);
  const histCount = useMemo(() => movies.filter((m) => movieHistoryIds.has(m.id)).length, [movies, movieHistoryIds]);

  const openDetail = (g: GroupedVod) => {
    const restricted =
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isItemRestricted(g.cleanTitle, g.categoryId, g.categoryName, parentalConfig);
    if (restricted) {
      onRequestParentalUnlock(`Desbloquear "${g.cleanTitle}"`, () => {
        setDetailItem(g);
      });
      return;
    }
    setDetailItem(g);
  };

  useEffect(() => {
    if (initialMovie) {
      openDetail(initialMovie);
      onConsumedInitialMovie?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMovie?.groupKey]);

  const activeCategoryLabel =
    selectedCat === '__all__'
      ? 'Todos os filmes'
      : selectedCat === '__fav__'
        ? 'Minha lista'
        : selectedCat === '__hist__'
          ? 'Histórico'
          : categories.find((c) => c.id === selectedCat)?.name || 'Filmes';

  const previewBackdrop = upgradeKnownImageUrl(
    previewMeta?.backdrop || activePreview?.backdrop || previewMeta?.poster || activePreview?.poster,
    'w1280'
  );
  const previewLocked =
    activePreview &&
    parentalConfig.enabled &&
    !parentalUnlocked &&
    isItemRestricted(activePreview.cleanTitle, activePreview.categoryId, activePreview.categoryName, parentalConfig);

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-canvas">
      {/* LEFT 10-FOOT CATEGORIES ZONE — Auto-collapses smoothly when user explores movies, reopens on Back or Left! */}
      <aside
        ref={categoriesRef}
        data-tv-zone={categoriesOpen ? 'categories' : undefined}
        aria-hidden={!categoriesOpen}
        className={`hidden md:flex shrink-0 bg-canvas flex-col min-h-0 overflow-hidden transition-[width,opacity,padding] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          categoriesOpen
            ? 'w-60 lg:w-64 opacity-100 border-r border-white/[0.06] py-4 px-3'
            : 'w-0 opacity-0 border-r-0 p-0 pointer-events-none'
        }`}
      >
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-0.5 pr-1 min-w-[216px]">
          <button
            type="button"
            data-focusable="true"
            data-tv-active={selectedCat === '__fav__' ? 'true' : undefined}
            onClick={() => selectCategoryAndExplore('__fav__')}
            className={`tv-compact-focus w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-[13.5px] transition cursor-pointer ${
              selectedCat === '__fav__'
                ? 'bg-white/[0.06] text-ink font-semibold border-l-2 border-accent'
                : 'text-muted hover:text-ink hover:bg-white/[0.03]'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Heart size={14} weight="fill" className={selectedCat === '__fav__' ? 'text-accent' : 'text-live'} />
              <span>Minha lista</span>
            </span>
            <span className={`text-xs font-mono-meta ${selectedCat === '__fav__' ? 'text-accent' : 'opacity-65'}`}>{favCount}</span>
          </button>

          {histCount > 0 && (
            <button
              type="button"
              data-focusable="true"
              data-tv-active={selectedCat === '__hist__' ? 'true' : undefined}
              onClick={() => selectCategoryAndExplore('__hist__')}
              className={`tv-compact-focus w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-[13.5px] transition cursor-pointer ${
                selectedCat === '__hist__'
                  ? 'bg-white/[0.06] text-ink font-semibold border-l-2 border-accent'
                  : 'text-muted hover:text-ink hover:bg-white/[0.03]'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <ClockCounterClockwise size={14} weight="regular" className={selectedCat === '__hist__' ? 'text-accent' : ''} />
                <span>Histórico</span>
              </span>
              <span className={`text-xs font-mono-meta ${selectedCat === '__hist__' ? 'text-accent' : 'opacity-65'}`}>{histCount}</span>
            </button>
          )}

          <button
            type="button"
            data-focusable="true"
            data-tv-active={selectedCat === '__all__' ? 'true' : undefined}
            onClick={() => selectCategoryAndExplore('__all__')}
            className={`tv-compact-focus w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-[13.5px] transition cursor-pointer ${
              selectedCat === '__all__'
                ? 'bg-white/[0.06] text-ink font-semibold border-l-2 border-accent'
                : 'text-muted hover:text-ink hover:bg-white/[0.03]'
            }`}
          >
            <span className="truncate">Todos os filmes</span>
            <span className={`text-xs font-mono-meta ${selectedCat === '__all__' ? 'text-accent' : 'opacity-65'}`}>{movies.length}</span>
          </button>

          <div className="my-2.5 h-px bg-white/[0.07]" />

          {categories.map((cat) => {
            const locked =
              parentalConfig.enabled &&
              !parentalUnlocked &&
              isCategoryRestricted(cat.id, cat.name, parentalConfig);
            const active = selectedCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-focusable="true"
                data-tv-active={active ? 'true' : undefined}
                onClick={() => handleSelectCategory(cat.id, cat.name)}
                className={`tv-compact-focus w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-[13.5px] transition cursor-pointer ${
                  active
                    ? 'bg-white/[0.06] text-ink font-semibold border-l-2 border-accent'
                    : 'text-muted hover:text-ink hover:bg-white/[0.03]'
                }`}
              >
                <span className="truncate text-left flex items-center gap-2 min-w-0">
                  {locked && (
                    <LockSimple
                      size={12}
                      weight="fill"
                      className="text-live shrink-0"
                    />
                  )}
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className={`text-xs font-mono-meta ml-2 shrink-0 ${active ? 'text-accent' : 'opacity-65'}`}>{cat.count}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* RIGHT CONTENT ZONE: Live Cinema Preview + Clean 10-Foot Poster Grid */}
      <div data-tv-zone="content" className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* MOBILE CATEGORY PILLS (< md) */}
        <div className="md:hidden shrink-0 px-3 py-2 bg-canvas border-b border-white/[0.08] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCat('__all__')}
            className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
              selectedCat === '__all__' ? 'bg-accent text-accent-fg border-transparent font-semibold' : 'bg-surface border-white/[0.08] text-muted'
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => setSelectedCat('__fav__')}
            className={`shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
              selectedCat === '__fav__' ? 'bg-accent text-accent-fg border-transparent font-semibold' : 'bg-surface border-white/[0.08] text-muted'
            }`}
          >
            <Heart size={11} weight="fill" className={selectedCat === '__fav__' ? 'text-accent-fg' : 'text-live'} />
            Minha lista
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id, cat.name)}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                selectedCat === cat.id ? 'bg-accent text-accent-fg border-transparent font-semibold' : 'bg-surface border-white/[0.08] text-muted'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* TOP LIVE CINEMA PREVIEW STAGE (TV / Desktop >= md — richer, brighter + always-visible Category & Density bar!) */}
        {activePreview && (
          <section className="hidden md:flex shrink-0 relative h-[248px] lg:h-[282px] bg-canvas overflow-hidden border-b border-white/[0.06] flex-col justify-between">
            {previewBackdrop && !previewLocked && (
              <img
                src={previewBackdrop}
                alt=""
                aria-hidden="true"
                className="absolute right-0 top-0 h-full w-[68%] object-cover object-[55%_22%] opacity-90 brightness-[1.12] contrast-[1.04] saturate-[1.06]"
                style={{
                  maskImage: 'linear-gradient(90deg, transparent 0%, black 24%, black 92%, transparent 100%)',
                  WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 24%, black 92%, transparent 100%)',
                }}
              />
            )}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(90deg, var(--bg-canvas) 0%, var(--bg-canvas) 32%, rgb(var(--bg-canvas-rgb) / 0.62) 56%, rgb(var(--bg-canvas-rgb) / 0.14) 84%, var(--bg-canvas) 100%)',
              }}
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(0deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.45) 18%, transparent 50%)',
              }}
            />

            {/* Pinned Minimalist Top Strip: Category Indicator + Inline P/M/G Size Switcher */}
            <div className="relative z-10 flex items-center justify-between gap-3 px-6 lg:px-8 pt-3">
              <button
                type="button"
                data-tv-skip="true"
                onClick={() => (categoriesOpen ? setCategoriesOpen(false) : reopenCategories())}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-transparent hover:bg-white/[0.07] text-[11px] font-medium text-ink/60 hover:text-ink cursor-pointer transition-colors"
                title={categoriesOpen ? 'Recolher categorias' : 'Abrir categorias (← ou Voltar)'}
              >
                <CaretLeft
                  size={12}
                  weight="bold"
                  className={`text-accent/90 transition-transform duration-300 ${categoriesOpen ? 'rotate-180' : ''}`}
                />
                <span>{categoriesOpen ? activeCategoryLabel : `Categorias · ${activeCategoryLabel}`}</span>
              </button>

              <div className="flex items-center gap-3">
                <span className="text-[11px] text-muted/75 font-mono-meta">
                  {groupedMovies.length}
                </span>
                <div
                  className="inline-flex items-center gap-1"
                  aria-label="Tamanho dos filmes"
                >
                  {(
                    [
                      { id: 'compact', label: 'P', title: '8 por fileira (Compacto)' },
                      { id: 'comfortable', label: 'M', title: '6 por fileira (Médio)' },
                      { id: 'large', label: 'G', title: '5 por fileira (Grande)' },
                    ] as const
                  ).map((opt) => {
                    const active = prefs.density === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-focusable="true"
                        onClick={() => onUpdatePrefs({ density: opt.id })}
                        title={opt.title}
                        className={`tv-pill-focus w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center cursor-pointer transition-colors ${
                          active
                            ? 'text-accent bg-white/[0.08]'
                            : 'text-ink/40 hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-col justify-end px-6 lg:px-8 pb-5 max-w-2xl space-y-2">
              <h2 className="font-display text-2xl lg:text-[32px] font-bold text-ink leading-tight tracking-[-0.025em] line-clamp-1 drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
                {activePreview.cleanTitle}
              </h2>

              <div className="flex flex-wrap items-center gap-2.5 text-[13px] font-medium text-muted">
                {(previewMeta?.rating || activePreview.rating) &&
                  parseFloat(previewMeta?.rating || activePreview.rating || '0') > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-elevated border border-white/10 text-ink text-xs font-bold font-mono-meta">
                      <Star size={11} weight="fill" className="text-amber-400" />
                      {parseFloat(previewMeta?.rating || activePreview.rating || '0').toFixed(1)}
                    </span>
                  )}
                {(previewMeta?.year || activePreview.year) && (
                  <span className="font-mono-meta text-ink/90">{previewMeta?.year || activePreview.year}</span>
                )}
                {previewMeta?.duration && (
                  <span className="font-mono-meta text-ink/85">{previewMeta.duration}</span>
                )}
                <span className="text-ink/85">{previewMeta?.genre || activePreview.categoryName}</span>
                {activePreview.variants.length > 1 && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-accent/15 text-accent text-[11px] font-bold font-mono-meta">
                    {activePreview.variants.length} versões
                  </span>
                )}
              </div>

              {!previewLocked && (previewMeta?.cast || previewMeta?.director) && (
                <div className="text-xs text-muted/95 space-y-0.5">
                  {previewMeta?.cast && (
                    <p className="truncate">
                      <span className="text-ink/80 font-semibold">Elenco: </span>
                      {previewMeta.cast}
                    </p>
                  )}
                  {previewMeta?.director && (
                    <p className="truncate">
                      <span className="text-ink/80 font-semibold">Direção: </span>
                      {previewMeta.director}
                    </p>
                  )}
                </div>
              )}

              {!previewLocked && (previewMeta?.plot || activePreview.plot) && (
                <p className="text-[13.5px] leading-[1.48] text-ink/85 line-clamp-2 max-w-xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                  {previewMeta?.plot || activePreview.plot}
                </p>
              )}
            </div>
          </section>
        )}

        {/* SCROLLABLE 10-FOOT POSTER GRID */}
        <div
          ref={gridRef}
          onFocusCapture={() => {
            if (categoriesOpen) setCategoriesOpen(false);
          }}
          className="flex-1 overflow-y-auto px-4 md:px-6 lg:px-8 py-4"
        >
          <div className="md:hidden flex items-center justify-between gap-3 mb-3">
            <h1 className="font-display text-base font-bold text-ink truncate">{activeCategoryLabel}</h1>
            <span className="text-xs text-muted font-mono-meta shrink-0">{groupedMovies.length} títulos</span>
          </div>

          {groupedMovies.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted text-center">
              <FilmSlate size={38} weight="regular" className="mb-3 opacity-40" />
              <p className="text-sm font-semibold text-ink">Nenhum filme disponível nesta seleção</p>
            </div>
          ) : (
            <div
              className={`grid pb-10 ${
                prefs.density === 'large'
                  ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4'
                  : prefs.density === 'comfortable'
                    ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5'
                    : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-8 gap-3'
              }`}
            >
              {groupedMovies.slice(0, visibleLimit).map((g, idx) => {
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(g.cleanTitle, g.categoryId, g.categoryName, parentalConfig);
                return (
                  <button
                    key={g.groupKey}
                    type="button"
                    data-focusable="true"
                    data-tv-autofocus={idx === 0 ? 'true' : undefined}
                    {...(!locked
                      ? getLongPressCardProps({
                          kind: 'movie',
                          id: g.variants[0]?.item.id || g.groupKey,
                          title: g.cleanTitle,
                          subtitle: g.categoryName,
                          year: g.year,
                          rating: g.rating,
                          poster: g.poster,
                          movieGroup: g,
                          onOpenDetails: () => openDetail(g),
                        })
                      : {})}
                    onFocus={() => setPreviewItem(g)}
                    onMouseEnter={() => setPreviewItem(g)}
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
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-ink">
                          <LockSimple size={24} weight="fill" className="text-live" />
                          <span className="text-[11px] font-bold">PIN</span>
                        </div>
                      )}

                      {!locked && g.variants.length > 1 && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/12 text-[10px] font-bold text-accent font-mono-meta">
                          {g.variants.length}x
                        </span>
                      )}

                      {!locked && g.rating && parseFloat(g.rating) > 0 && (
                        <span className="absolute bottom-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/12 text-ink text-[10px] font-bold font-mono-meta">
                          {parseFloat(g.rating).toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p className="pt-2 px-0.5 text-[12px] md:text-[13px] font-semibold text-ink truncate leading-snug group-hover:text-accent transition-colors">
                      {g.cleanTitle}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {groupedMovies.length > visibleLimit && (
            <div className="mt-2 pb-10 text-center">
              <button
                type="button"
                data-focusable="true"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="px-6 py-2.5 rounded-full bg-surface hover:bg-elevated border border-white/[0.1] text-xs font-medium text-ink transition cursor-pointer"
              >
                Carregar mais filmes ({groupedMovies.length - visibleLimit} restantes)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 10-FOOT FULLSCREEN CINEMA DETAIL SCREEN */}
      {detailItem && (
        <MovieDetailScreen
          movieGroup={detailItem}
          activePlaylist={activePlaylist}
          metadataSettings={metadataSettings}
          historyEntry={history.find((h) => detailItem.variants.some((v) => v.item.id === h.id)) || null}
          isFavorite={detailItem.variants.some((v) => favorites.has(v.item.id))}
          onToggleFavorite={onToggleFavorite}
          onPlay={(movie, label, restart) => {
            onPlayMovie(movie, label, restart);
            setDetailItem(null);
          }}
          onClose={() => setDetailItem(null)}
        />
      )}
    </div>
  );
};
