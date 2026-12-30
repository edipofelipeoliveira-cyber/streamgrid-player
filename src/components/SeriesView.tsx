import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkSimple,
  CaretLeft,
  CircleNotch,
  ClockCounterClockwise,
  Heart,
  LockSimple,
  MonitorPlay,
  Play,
  Star,
} from '@phosphor-icons/react';
import type {
  CategoryItem,
  ParentalConfig,
  SeriesEpisode,
  SeriesItem,
  SeriesPreferences,
  WatchHistoryEntry,
} from '../types/media';
import { isCategoryRestricted, isItemRestricted } from '../utils/parental';
import { groupSeriesItems } from '../utils/dedupe';
import { getLongPressCardProps } from '../utils/tvContextMenu';
import { upgradeKnownImageUrl } from '../services/metadataEnricher';

interface SeriesViewProps {
  history?: WatchHistoryEntry[];
  categories: CategoryItem[];
  series: SeriesItem[];
  groupDuplicates?: boolean;
  prefs: SeriesPreferences;
  onUpdatePrefs: (patch: Partial<SeriesPreferences>) => void;
  parentalConfig: ParentalConfig;
  parentalUnlocked: boolean;
  onRequestParentalUnlock: (reason: string, onUnlocked: () => void) => void;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onLoadSeasons: (seriesItem: SeriesItem) => Promise<Record<number, SeriesEpisode[]>>;
  onPlayEpisode: (seriesItem: SeriesItem, ep: SeriesEpisode) => void;
  initialSeries?: SeriesItem | null;
  onConsumedInitialSeries?: () => void;
  onBackFromInitial?: () => void;
}

/**
 * 10-Foot Smart TV Cinema Showcase — Series
 * Left zone (`categories`): Clean category sidebar with solid active highlight.
 * Right zone (`content`): Live Cinema Preview Stage on top + clean poster grid below.
 * Clicking/OK opens a Fullscreen Cinema Series Detail & Episode Picker.
 */
export const SeriesView: React.FC<SeriesViewProps> = ({
  history = [],
  categories,
  series,
  groupDuplicates = true,
  prefs,
  onUpdatePrefs,
  parentalConfig,
  parentalUnlocked,
  onRequestParentalUnlock,
  favorites,
  onToggleFavorite,
  onLoadSeasons,
  onPlayEpisode,
  initialSeries,
  onConsumedInitialSeries,
  onBackFromInitial,
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('__all__');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [previewItem, setPreviewItem] = useState<SeriesItem | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState<boolean>(true);
  const categoriesRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const [activeSeries, setActiveSeries] = useState<SeriesItem | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState<number>(0);
  const [seasonsMap, setSeasonsMap] = useState<Record<number, SeriesEpisode[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);

  const focusFirstSeriesCard = () => {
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

  const selectCategoryAndExplore = (catId: string) => {
    setSelectedCat(catId);
    setVisibleLimit(60);
    setCategoriesOpen(false);
    focusFirstSeriesCard();
  };

  const seriesHistoryNames = useMemo(
    () =>
      new Set(
        history
          .filter((h) => h.mediaType === 'series')
          .map((h) => h.title.split('•')[0]?.trim().toLowerCase() || '')
      ),
    [history]
  );

  const formatCleanEpisodeTitle = (seriesName: string, rawTitle: string, epNum: number): string => {
    let clean = rawTitle.trim();
    const esc = seriesName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`^${esc}\\s*[-–:|·]*\\s*`, 'i'), '');
    clean = clean.replace(/^S\d{1,2}\s*E\d{1,3}\s*[-–:|·]*\s*/i, '');
    clean = clean.replace(/^T\d{1,2}\s*[:x]?\s*E\d{1,3}\s*[-–:|·]*\s*/i, '');
    return clean.trim() || `Episódio ${epNum}`;
  };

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

  const filteredSeries = useMemo(() => {
    let raw = series;
    if (selectedCat === '__fav__') {
      raw = raw.filter((s) => favorites.has(s.id));
    } else if (selectedCat === '__hist__') {
      raw = raw.filter((s) => seriesHistoryNames.has(s.name.trim().toLowerCase()));
    } else if (selectedCat !== '__all__') {
      raw = raw.filter((s) => s.categoryId === selectedCat);
    }
    let list = groupSeriesItems(raw, groupDuplicates);
    if (prefs.defaultSort === 'az') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    } else if (prefs.defaultSort === 'rating') {
      list = [...list].sort((a, b) => parseFloat(b.rating || '0') - parseFloat(a.rating || '0'));
    } else if (prefs.defaultSort === 'year') {
      list = [...list].sort((a, b) => parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10));
    }
    return list;
  }, [series, selectedCat, favorites, seriesHistoryNames, groupDuplicates, prefs.defaultSort]);

  const activePreview = useMemo(() => {
    if (previewItem && filteredSeries.some((s) => s.id === previewItem.id)) {
      return previewItem;
    }
    return filteredSeries[0] || null;
  }, [previewItem, filteredSeries]);

  const favCount = useMemo(() => series.filter((s) => favorites.has(s.id)).length, [series, favorites]);
  const histCount = useMemo(
    () => series.filter((s) => seriesHistoryNames.has(s.name.trim().toLowerCase())).length,
    [series, seriesHistoryNames]
  );

  const loadSeriesVariantSeasons = async (targetVariant: SeriesItem) => {
    if (targetVariant.seasons && Object.keys(targetVariant.seasons).length > 0) {
      setSeasonsMap(targetVariant.seasons);
      const firstSeason = Math.min(...Object.keys(targetVariant.seasons).map(Number));
      setSelectedSeason(firstSeason);
      return;
    }

    setLoadingEpisodes(true);
    setSeasonsMap({});
    try {
      const loaded = await onLoadSeasons(targetVariant);
      setSeasonsMap(loaded);
      const keys = Object.keys(loaded).map(Number);
      setSelectedSeason(keys.length > 0 ? Math.min(...keys) : 1);
    } catch {
      setSeasonsMap({});
    } finally {
      setLoadingEpisodes(false);
    }
  };

  const doOpenSeries = async (item: SeriesItem) => {
    setActiveSeries(item);
    setSelectedVariantIdx(0);
    const initialVariant = item.variants?.[0]?.item || item;
    await loadSeriesVariantSeasons(initialVariant);
  };

  const openSeries = (item: SeriesItem) => {
    const restricted =
      parentalConfig.enabled &&
      !parentalUnlocked &&
      isItemRestricted(item.name, item.categoryId, item.categoryName, parentalConfig);
    if (restricted) {
      onRequestParentalUnlock(`Desbloquear "${item.name}"`, () => {
        void doOpenSeries(item);
      });
      return;
    }
    void doOpenSeries(item);
  };

  useEffect(() => {
    if (initialSeries) {
      openSeries(initialSeries);
      onConsumedInitialSeries?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSeries?.id]);

  const closeActiveSeries = () => {
    setActiveSeries(null);
    if (onBackFromInitial) {
      onBackFromInitial();
    }
  };

  useEffect(() => {
    const onOpenCategories = (ev: Event) => {
      if (!activeSeries && !categoriesOpen) {
        ev.preventDefault();
        reopenCategories();
      }
    };
    const onTvBack = (ev: Event) => {
      if (activeSeries) {
        ev.preventDefault();
        closeActiveSeries();
      } else if (!categoriesOpen) {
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
  }, [activeSeries, categoriesOpen, onBackFromInitial]);

  const seasonNumbers = Object.keys(seasonsMap)
    .map(Number)
    .sort((a, b) => a - b);

  const activeCategoryLabel =
    selectedCat === '__all__'
      ? 'Todas as séries'
      : selectedCat === '__fav__'
        ? 'Minha lista'
        : selectedCat === '__hist__'
          ? 'Histórico'
          : categories.find((c) => c.id === selectedCat)?.name || 'Séries';

  const previewBackdrop = upgradeKnownImageUrl(activePreview?.backdrop || activePreview?.poster, 'w1280');
  const previewLocked =
    activePreview &&
    parentalConfig.enabled &&
    !parentalUnlocked &&
    isItemRestricted(activePreview.name, activePreview.categoryId, activePreview.categoryName, parentalConfig);

  const activeSeriesBackdrop = upgradeKnownImageUrl(activeSeries?.backdrop || activeSeries?.poster, 'w1280');
  const currentEpisodes = seasonsMap[selectedSeason] || [];

  // Map episode history progress for visual resume bars + smart "Continuar" CTA
  const episodeProgressMap = useMemo(() => {
    const map = new Map<string, { pct: number; watchedAt: number }>();
    for (const h of history) {
      if (h.mediaType !== 'series') continue;
      const pct =
        h.durationSec && h.progressSec
          ? Math.max(0, Math.min(100, Math.round((h.progressSec / h.durationSec) * 100)))
          : 0;
      map.set(h.id, { pct, watchedAt: h.watchedAt });
    }
    return map;
  }, [history]);

  const primaryEpisode = useMemo(() => {
    if (!activeSeries || currentEpisodes.length === 0) return null;
    // Prefer the most recently watched episode in this season if present
    let bestEp: SeriesEpisode | null = null;
    let bestTs = 0;
    for (const ep of currentEpisodes) {
      const rec = episodeProgressMap.get(`${activeSeries.id}:${ep.id}`);
      if (rec && rec.watchedAt > bestTs) {
        bestTs = rec.watchedAt;
        bestEp = ep;
      }
    }
    return bestEp || currentEpisodes[0];
  }, [activeSeries, currentEpisodes, episodeProgressMap]);

  // 10-FOOT INTEGRATED CINEMA SERIES DETAIL (stays inside `data-tv-zone="content"` so Side/Top Nav stays directly reachable!)
  if (activeSeries) {
    const isFav = favorites.has(activeSeries.id);
    const primaryProg = primaryEpisode ? episodeProgressMap.get(`${activeSeries.id}:${primaryEpisode.id}`) : undefined;
    const isResumePrimary = Boolean(primaryProg && primaryProg.pct > 3 && primaryProg.pct < 95);

    return (
      <div
        data-tv-zone="content"
        className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto bg-canvas text-ink vistuno-trans-fade"
      >
        {/* Luminous Feathered Series Hero Header */}
        <div className="relative shrink-0 overflow-hidden border-b border-white/[0.06]">
          {activeSeriesBackdrop && (
            <img
              src={activeSeriesBackdrop}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-[68%_22%] brightness-[1.12] contrast-[1.04] saturate-[1.06] pointer-events-none"
              style={{
                maskImage: 'linear-gradient(90deg, transparent 0%, black 22%, black 88%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 22%, black 88%, transparent 100%)',
              }}
            />
          )}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.86) 28%, rgb(var(--bg-canvas-rgb) / 0.34) 58%, rgb(var(--bg-canvas-rgb) / 0.14) 84%, var(--bg-canvas) 100%)',
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(0deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.65) 18%, transparent 55%, rgb(var(--bg-canvas-rgb) / 0.45) 100%)',
            }}
          />

          <div className="relative z-10 px-6 sm:px-10 lg:px-12 pt-5 pb-6 space-y-4">
            {/* Top Utility Row */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                data-focusable="true"
                onClick={closeActiveSeries}
                className="tv-compact-focus inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-surface/95 hover:bg-elevated border border-white/12 text-xs font-semibold text-ink transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} weight="bold" />
                <span>{onBackFromInitial ? 'Voltar ao Início' : 'Voltar às séries'}</span>
              </button>

              <button
                type="button"
                data-focusable="true"
                onClick={() => onToggleFavorite(activeSeries.id)}
                className={`tv-compact-focus inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                  isFav
                    ? 'bg-accent/20 border-accent text-accent'
                    : 'bg-surface/95 hover:bg-elevated border-white/12 text-ink'
                }`}
              >
                <BookmarkSimple size={15} weight={isFav ? 'fill' : 'regular'} />
                <span>{isFav ? 'Na Minha Lista' : 'Minha Lista'}</span>
              </button>
            </div>

            {/* Series Identity & Synopsis */}
            <div className="max-w-2xl space-y-2.5">
              <h1
                className="font-display font-bold text-ink tracking-[-0.03em] leading-[1.06] drop-shadow-[0_3px_18px_rgba(0,0,0,0.85)]"
                style={{ fontSize: 'clamp(1.65rem, 3.2vw, 2.75rem)' }}
              >
                {activeSeries.name}
              </h1>

              <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-medium text-muted">
                {activeSeries.rating && parseFloat(activeSeries.rating) > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-elevated/90 border border-white/12 text-ink text-xs font-bold font-mono-meta">
                    <Star size={11} weight="fill" className="text-amber-400" />
                    {parseFloat(activeSeries.rating).toFixed(1)}
                  </span>
                )}
                {activeSeries.year && <span className="font-mono-meta text-ink/90">{activeSeries.year}</span>}
                <span className="text-ink/85">{activeSeries.genre || activeSeries.categoryName}</span>
                {seasonNumbers.length > 0 && (
                  <span className="font-mono-meta text-muted">
                    • {seasonNumbers.length} {seasonNumbers.length === 1 ? 'temporada' : 'temporadas'}
                  </span>
                )}
              </div>

              {activeSeries.plot && (
                <p className="text-sm text-ink/85 leading-relaxed line-clamp-3 max-w-2xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
                  {activeSeries.plot}
                </p>
              )}
            </div>

            {/* Optional Version Switcher when Dublado / Legendado / 4K variants are grouped */}
            {activeSeries.variants && activeSeries.variants.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted mr-1">
                  Versão:
                </span>
                {activeSeries.variants.map((v, vIdx) => {
                  const isVarActive = vIdx === selectedVariantIdx;
                  return (
                    <button
                      key={v.item.id}
                      type="button"
                      data-focusable="true"
                      onClick={() => {
                        if (vIdx === selectedVariantIdx) return;
                        setSelectedVariantIdx(vIdx);
                        void loadSeriesVariantSeasons(v.item);
                      }}
                      className={`tv-pill-focus px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        isVarActive
                          ? 'bg-accent/20 border-accent text-accent font-bold'
                          : 'bg-surface/90 border-white/10 text-muted hover:text-ink'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Primary CTA + Season Selector Bar */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {primaryEpisode && (
                <button
                  type="button"
                  data-focusable="true"
                  data-tv-autofocus="true"
                  onClick={() => onPlayEpisode(activeSeries, primaryEpisode)}
                  className="vistuno-btn-primary inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full bg-accent text-accent-fg text-sm font-bold shadow-[0_10px_28px_rgba(0,0,0,0.42)] hover:brightness-105 cursor-pointer"
                >
                  <Play size={16} weight="fill" />
                  <span>
                    {isResumePrimary ? 'Continuar' : 'Assistir'} T{primaryEpisode.season} • E
                    {String(primaryEpisode.episodeNum).padStart(2, '0')}
                  </span>
                </button>
              )}

              {seasonNumbers.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5 px-1">
                  {seasonNumbers.map((sn) => {
                    const epCount = (seasonsMap[sn] || []).length;
                    const active = selectedSeason === sn;
                    return (
                      <button
                        key={sn}
                        type="button"
                        data-focusable="true"
                        onClick={() => setSelectedSeason(sn)}
                        className={`tv-pill-focus shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-[13px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-accent text-accent-fg font-bold'
                            : 'bg-surface/80 hover:bg-elevated border border-white/10 text-muted hover:text-ink'
                        }`}
                      >
                        <span>Temporada {sn}</span>
                        {epCount > 0 && (
                          <span className="text-[11px] font-mono-meta opacity-70">{epCount}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Cinema Episodes Selector (generous inner padding + inset TV focus — ZERO clipping on E01!) */}
        <div className="px-6 sm:px-10 lg:px-12 pt-5 pb-12">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base sm:text-lg font-bold text-ink">
              Episódios — Temporada {selectedSeason}
            </h2>
            {!loadingEpisodes && currentEpisodes.length > 0 && (
              <span className="text-xs font-mono-meta text-muted">
                {currentEpisodes.length} {currentEpisodes.length === 1 ? 'episódio' : 'episódios'}
              </span>
            )}
          </div>

          {loadingEpisodes ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted">
              <CircleNotch size={30} weight="bold" className="animate-spin text-accent" />
              <span className="text-sm font-medium text-ink">Carregando episódios...</span>
            </div>
          ) : currentEpisodes.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted">
              Nenhum episódio disponível para esta temporada.
            </p>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 max-w-7xl">
              {currentEpisodes.map((ep) => {
                const prog = episodeProgressMap.get(`${activeSeries.id}:${ep.id}`);
                const pct = prog?.pct || 0;
                const cleanTitle = formatCleanEpisodeTitle(activeSeries.name, ep.title, ep.episodeNum);
                return (
                  <button
                    key={ep.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => onPlayEpisode(activeSeries, ep)}
                    className="tv-episode-card group flex items-center gap-4 p-3.5 rounded-[14px] bg-surface hover:bg-elevated border border-white/[0.08] text-left cursor-pointer transition-all duration-200"
                  >
                    <div className="w-36 sm:w-44 aspect-video rounded-[10px] bg-canvas overflow-hidden shrink-0 relative flex items-center justify-center ring-1 ring-white/[0.08]">
                      {ep.thumbnail || activeSeries.poster ? (
                        <img
                          src={ep.thumbnail || activeSeries.poster}
                          alt={cleanTitle}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <Play size={22} weight="fill" className="text-accent" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />
                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-[6px] bg-black/85 text-white text-[10px] font-bold font-mono-meta">
                        E{String(ep.episodeNum).padStart(2, '0')}
                      </span>
                      <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                        <span className="w-10 h-10 rounded-full bg-accent text-accent-fg flex items-center justify-center shadow-lg">
                          <Play size={16} weight="fill" className="ml-0.5" />
                        </span>
                      </span>
                      {pct > 2 && (
                        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                          <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 text-[11px] font-mono-meta text-muted">
                        <span className="text-accent font-semibold">
                          EPISÓDIO {String(ep.episodeNum).padStart(2, '0')}
                        </span>
                        {ep.duration && <span>• {ep.duration}</span>}
                        {pct > 3 && pct < 95 && <span className="text-ink/75">• {pct}%</span>}
                      </div>
                      <p className="text-sm sm:text-[15px] font-semibold text-ink line-clamp-1 group-hover:text-accent transition-colors">
                        {cleanTitle}
                      </p>
                      {ep.plot && (
                        <p className="text-xs text-muted line-clamp-2 leading-relaxed">{ep.plot}</p>
                      )}
                    </div>

                    <span className="hidden sm:flex w-10 h-10 rounded-full bg-accent/12 text-accent group-hover:bg-accent group-hover:text-accent-fg items-center justify-center shrink-0 transition-colors">
                      <Play size={16} weight="fill" className="ml-0.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-canvas">
      {/* LEFT 10-FOOT TV CATEGORIES ZONE — Auto-collapses when exploring series, reopens on Back or Left! */}
      <aside
        ref={categoriesRef}
        data-tv-zone={categoriesOpen ? 'categories' : undefined}
        aria-hidden={!categoriesOpen}
        className={`flex shrink-0 bg-canvas flex-col min-h-0 overflow-hidden transition-[width,opacity,padding] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          categoriesOpen
            ? 'w-56 opacity-100 border-r border-white/[0.06] py-3.5 px-2.5'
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
            <span className="truncate">Todas as séries</span>
            <span className={`text-xs font-mono-meta ${selectedCat === '__all__' ? 'text-accent' : 'opacity-65'}`}>{series.length}</span>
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

      {/* RIGHT CONTENT ZONE: Live Cinema Preview + Clean 10-Foot Grid */}
      <div data-tv-zone="content" className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* TOP LIVE CINEMA PREVIEW STAGE (100% TV-calibrated rem height!) */}
        {activePreview && (
          <section className="flex shrink-0 relative h-[14.5rem] bg-canvas overflow-hidden border-b border-white/[0.06] flex-col justify-between">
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
                  {filteredSeries.length}
                </span>
                <div
                  className="inline-flex items-center gap-1"
                  aria-label="Tamanho das séries"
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
                {activePreview.name}
              </h2>

              <div className="flex flex-wrap items-center gap-2.5 text-[13px] font-medium text-muted">
                {activePreview.rating && parseFloat(activePreview.rating) > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-elevated border border-white/10 text-ink text-xs font-bold font-mono-meta">
                    <Star size={11} weight="fill" className="text-amber-400" />
                    {parseFloat(activePreview.rating).toFixed(1)}
                  </span>
                )}
                {activePreview.year && <span className="font-mono-meta text-ink/90">{activePreview.year}</span>}
                <span className="text-ink/85">{activePreview.genre || activePreview.categoryName}</span>
              </div>

              {!previewLocked && activePreview.cast && (
                <p className="text-xs text-muted/95 truncate">
                  <span className="text-ink/80 font-semibold">Elenco: </span>
                  {activePreview.cast}
                </p>
              )}

              {!previewLocked && activePreview.plot && (
                <p className="text-[13.5px] leading-[1.48] text-ink/85 line-clamp-2 max-w-xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                  {activePreview.plot}
                </p>
              )}
            </div>
          </section>
        )}

        {/* SCROLLABLE 10-FOOT SERIES GRID */}
        <div
          ref={gridRef}
          onFocusCapture={() => {
            if (categoriesOpen) setCategoriesOpen(false);
          }}
          className="flex-1 overflow-y-auto px-6 py-4"
        >
          {filteredSeries.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted text-center">
              <MonitorPlay size={38} weight="regular" className="mb-3 opacity-40" />
              <p className="text-sm font-semibold text-ink">Nenhuma série disponível nesta seleção</p>
            </div>
          ) : (
            <div
              className={`grid pb-10 ${
                prefs.density === 'large'
                  ? 'grid-cols-5 gap-4'
                  : prefs.density === 'comfortable'
                    ? 'grid-cols-6 gap-3.5'
                    : 'grid-cols-7 xl:grid-cols-8 gap-3'
              }`}
            >
              {filteredSeries.slice(0, visibleLimit).map((item, idx) => {
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(item.name, item.categoryId, item.categoryName, parentalConfig);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    data-tv-autofocus={idx === 0 ? 'true' : undefined}
                    {...(!locked
                      ? getLongPressCardProps({
                          kind: 'series',
                          id: item.id,
                          title: item.name,
                          subtitle: item.genre || item.categoryName,
                          year: item.year,
                          rating: item.rating,
                          poster: item.poster,
                          seriesItem: item,
                        })
                      : {})}
                    onFocus={() => setPreviewItem(item)}
                    onMouseEnter={() => setPreviewItem(item)}
                    onClick={() => openSeries(item)}
                    className="group text-left rounded-[12px] cursor-pointer flex flex-col"
                  >
                    <div className="vistuno-poster-frame aspect-[2/3] w-full rounded-[12px] bg-surface">
                      {item.poster ? (
                        <img
                          src={item.poster}
                          alt={item.name}
                          loading="lazy"
                          className={`w-full h-full object-cover ${locked ? 'blur-lg opacity-35' : ''}`}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-muted bg-elevated">
                          <MonitorPlay size={26} weight="regular" className="opacity-50 mb-2" />
                          <span className="text-[12px] line-clamp-3">{item.name}</span>
                        </div>
                      )}
                      {locked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-ink">
                          <LockSimple size={24} weight="fill" className="text-live" />
                          <span className="text-[11px] font-bold">PIN</span>
                        </div>
                      )}
                      {!locked && item.variants && item.variants.length > 1 && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[5px] bg-canvas/90 border border-white/12 text-[10px] font-bold text-accent font-mono-meta">
                          {item.variants.length}x
                        </span>
                      )}
                      {!locked && item.rating && parseFloat(item.rating) > 0 && (
                        <span className="absolute bottom-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-canvas/85 border border-white/12 text-ink text-[10px] font-bold font-mono-meta">
                          {parseFloat(item.rating).toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p className="pt-2 px-0.5 text-[12px] md:text-[13px] font-semibold text-ink truncate leading-snug group-hover:text-accent transition-colors">
                      {item.name}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {filteredSeries.length > visibleLimit && (
            <div className="mt-2 pb-10 text-center">
              <button
                type="button"
                data-focusable="true"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="px-6 py-2.5 rounded-full bg-surface hover:bg-elevated border border-white/[0.1] text-xs font-medium text-ink transition cursor-pointer"
              >
                Carregar mais séries ({filteredSeries.length - visibleLimit} restantes)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
