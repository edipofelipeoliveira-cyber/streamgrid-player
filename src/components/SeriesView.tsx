import React, { useEffect, useMemo, useState } from 'react';
import {
  CircleNotch,
  Heart,
  ListBullets,
  LockSimple,
  MagnifyingGlass,
  MonitorPlay,
  Play,
  SlidersHorizontal,
  SquaresFour,
  Star,
  X,
} from '@phosphor-icons/react';
import type { CategoryItem, ParentalConfig, SeriesEpisode, SeriesItem, SeriesPreferences } from '../types/media';
import { smartMatch } from '../utils/dedupe';
import { isCategoryRestricted, isItemRestricted } from '../utils/parental';

interface SeriesViewProps {
  categories: CategoryItem[];
  series: SeriesItem[];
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
}

export const SeriesView: React.FC<SeriesViewProps> = ({
  categories,
  series,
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
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('__all__');
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [prefsOpen, setPrefsOpen] = useState(false);

  const [activeSeries, setActiveSeries] = useState<SeriesItem | null>(null);
  const [seasonsMap, setSeasonsMap] = useState<Record<number, SeriesEpisode[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [expandSeriesPlot, setExpandSeriesPlot] = useState(false);
  const [expandedEpisodeIds, setExpandedEpisodeIds] = useState<Record<string, boolean>>({});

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
        setSelectedCat(catId);
        setVisibleLimit(60);
      });
      return;
    }
    setSelectedCat(catId);
    setVisibleLimit(60);
  };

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
    if (prefs.defaultSort === 'az') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    } else if (prefs.defaultSort === 'rating') {
      list = [...list].sort((a, b) => parseFloat(b.rating || '0') - parseFloat(a.rating || '0'));
    } else if (prefs.defaultSort === 'year') {
      list = [...list].sort((a, b) => parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10));
    }
    return list;
  }, [series, selectedCat, favorites, query, prefs.defaultSort]);

  const favCount = useMemo(() => series.filter((s) => favorites.has(s.id)).length, [series, favorites]);

  const doOpenSeries = async (item: SeriesItem) => {
    setActiveSeries(item);
    setExpandSeriesPlot(false);
    setExpandedEpisodeIds({});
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

  const seasonNumbers = Object.keys(seasonsMap)
    .map(Number)
    .sort((a, b) => a - b);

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
          <h1 className="font-display text-[15px] font-semibold text-[#F4F7FB]">Séries</h1>
          <p className="text-[12px] text-[#8996A8] tabular-nums mt-0.5">{series.length} títulos</p>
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
            <span>Todas as séries</span>
            <span className="text-[11px] tabular-nums opacity-70">{series.length}</span>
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

      {/* MAIN SERIES WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* MOBILE CATEGORIES (< md) */}
        <div className="md:hidden shrink-0 px-3 pt-2.5 pb-2 bg-[#101827] border-b border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCat('__all__')}
            className={`shrink-0 px-3 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer ${
              selectedCat === '__all__' ? 'bg-[#25DCC3] text-[#080D16]' : 'bg-[#172235] text-[#8996A8]'
            }`}
          >
            Todas ({series.length})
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
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id, cat.name)}
              className={`shrink-0 px-3 py-1.5 rounded-[8px] text-xs font-medium cursor-pointer ${
                selectedCat === cat.id ? 'bg-[#25DCC3] text-[#080D16] font-semibold' : 'bg-[#172235] text-[#8996A8]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* TOOLBAR */}
        <div className="shrink-0 px-4 md:px-7 py-3 border-b border-white/10 bg-[#080D16] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <div className="relative flex-1 sm:max-w-xs">
              <MagnifyingGlass size={16} weight="regular" className="text-[#8996A8] absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar série..."
                className="w-full pl-9 pr-3 py-2 rounded-[8px] bg-[#101827] border border-white/10 text-sm sm:text-[13px] text-[#F4F7FB] placeholder-[#8996A8]"
              />
            </div>

            <select
              value={prefs.defaultSort}
              onChange={(e) => onUpdatePrefs({ defaultSort: e.target.value as SeriesPreferences['defaultSort'] })}
              className="px-3 py-2 rounded-[8px] bg-[#101827] border border-white/10 text-[13px] text-[#F4F7FB] cursor-pointer shrink-0"
              aria-label="Ordenar séries"
            >
              <option value="default">Ordem da lista</option>
              <option value="az">A → Z</option>
              <option value="rating">Melhor nota</option>
              <option value="year">Ano</option>
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-[8px] bg-[#101827] border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'grid' })}
                aria-label="Grade"
                className={`p-1.5 rounded-[6px] cursor-pointer transition ${
                  prefs.viewMode === 'grid' ? 'bg-[#172235] text-[#25DCC3]' : 'text-[#8996A8] hover:text-[#F4F7FB]'
                }`}
              >
                <SquaresFour size={16} weight="regular" />
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ viewMode: 'list' })}
                aria-label="Lista"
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

        {/* INLINE SERIES PREFERENCES */}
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
              <span>Mostrar selo de nota na capa</span>
            </label>

            <label className="inline-flex items-center gap-2 text-[#F4F7FB] cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.autoPlayNextEpisode}
                onChange={(e) => onUpdatePrefs({ autoPlayNextEpisode: e.target.checked })}
                className="w-3.5 h-3.5 accent-[#25DCC3]"
              />
              <span>Auto-play próximo episódio</span>
            </label>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 md:px-7 py-5">
          {filteredSeries.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-[#8996A8] text-center">
              <MonitorPlay size={36} weight="regular" className="mb-3 opacity-40" />
              <p className="text-sm font-medium text-[#F4F7FB]">Nenhuma série encontrada</p>
            </div>
          ) : prefs.viewMode === 'list' ? (
            <div className="space-y-2 max-w-4xl">
              {filteredSeries.slice(0, visibleLimit).map((item) => {
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(item.name, item.categoryId, item.categoryName, parentalConfig);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => openSeries(item)}
                    className="w-full flex items-center gap-4 p-3 rounded-[10px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-left cursor-pointer"
                  >
                    <div className="w-12 h-16 rounded-[6px] bg-[#172235] overflow-hidden shrink-0">
                      {item.poster && !locked ? (
                        <img src={item.poster} alt={item.name} loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#8996A8]">
                          {locked ? <LockSimple size={18} weight="fill" /> : <MonitorPlay size={18} weight="regular" />}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#F4F7FB] truncate">{item.name}</p>
                      <p className="text-[12px] text-[#8996A8] mt-0.5 tabular-nums truncate">
                        {item.year ? `${item.year} • ` : ''}
                        {item.genre || item.categoryName}
                      </p>
                    </div>
                    {item.rating && parseFloat(item.rating) > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4F7FB] tabular-nums shrink-0">
                        <Star size={12} weight="fill" className="text-amber-400" />
                        {parseFloat(item.rating).toFixed(1)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={`grid ${gridColsClass}`}>
              {filteredSeries.slice(0, visibleLimit).map((item) => {
                const locked =
                  parentalConfig.enabled &&
                  !parentalUnlocked &&
                  isItemRestricted(item.name, item.categoryId, item.categoryName, parentalConfig);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => openSeries(item)}
                    className="text-left rounded-[10px] cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[2/3] w-full rounded-[10px] bg-[#101827] overflow-hidden">
                      {item.poster ? (
                        <img
                          src={item.poster}
                          alt={item.name}
                          loading="lazy"
                          className={`w-full h-full object-cover ${locked ? 'blur-lg opacity-35' : ''}`}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-[#8996A8] bg-[#172235]">
                          <MonitorPlay size={26} weight="regular" className="opacity-50 mb-2" />
                          <span className="text-[12px] line-clamp-3">{item.name}</span>
                        </div>
                      )}
                      {locked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/40 text-[#F4F7FB]">
                          <LockSimple size={24} weight="fill" className="text-[#E5484D]" />
                          <span className="text-[11px] font-semibold">PIN</span>
                        </div>
                      )}
                      {!locked && prefs.showMetadataBadges && item.rating && parseFloat(item.rating) > 0 && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] bg-[#080D16]/85 border border-white/15 text-[#F4F7FB] text-[10px] font-semibold tabular-nums">
                          <Star size={10} weight="fill" className="text-amber-400" />
                          {parseFloat(item.rating).toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="pt-2.5 px-0.5">
                      <p className="text-[14px] font-semibold text-[#F4F7FB] truncate leading-snug">{item.name}</p>
                      <p className="text-[12px] text-[#8996A8] mt-0.5 truncate tabular-nums">
                        {item.year || item.categoryName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {filteredSeries.length > visibleLimit && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="px-5 py-2.5 rounded-[8px] bg-[#101827] hover:bg-[#172235] border border-white/10 text-xs font-semibold text-[#F4F7FB] cursor-pointer"
              >
                Carregar mais séries ({filteredSeries.length - visibleLimit} restantes)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* EPISODES PANEL (DESIGN.md #080D16 surface with tabular-nums) */}
      {activeSeries && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setActiveSeries(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl max-h-[88vh] bg-[#080D16] border border-white/10 rounded-t-[16px] sm:rounded-[12px] overflow-hidden shadow-2xl flex flex-col pb-safe sm:pb-0"
          >
            <div className="p-5 border-b border-white/10 bg-[#101827] flex items-start justify-between gap-3">
              <div className="flex items-start gap-4 min-w-0">
                {activeSeries.poster && (
                  <img
                    src={activeSeries.poster}
                    alt={activeSeries.name}
                    className="w-14 h-20 sm:w-16 sm:h-24 rounded-[8px] object-cover shrink-0 border border-white/10"
                  />
                )}
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#F4F7FB] truncate">
                    {activeSeries.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#8996A8] tabular-nums">
                    {activeSeries.year && <span>{activeSeries.year}</span>}
                    {activeSeries.year && <span>•</span>}
                    <span>{activeSeries.genre || activeSeries.categoryName}</span>
                    {activeSeries.rating && parseFloat(activeSeries.rating) > 0 && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-[#F4F7FB] font-semibold">
                          <Star size={12} weight="fill" className="text-amber-400" />
                          {parseFloat(activeSeries.rating).toFixed(1)}
                        </span>
                      </>
                    )}
                  </div>
                  {activeSeries.plot && (
                    <div className="mt-2.5">
                      <p
                        className={`text-[13px] text-[#cbd5e1] leading-relaxed ${
                          expandSeriesPlot ? '' : 'line-clamp-3'
                        }`}
                      >
                        {activeSeries.plot}
                      </p>
                      {activeSeries.plot.length > 180 && (
                        <button
                          type="button"
                          onClick={() => setExpandSeriesPlot((v) => !v)}
                          className="mt-1 text-[12px] font-semibold text-[#25DCC3] hover:underline cursor-pointer"
                        >
                          {expandSeriesPlot ? 'Ver menos' : 'Ler sinopse completa'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(activeSeries.id)}
                  className="p-2 rounded-[8px] bg-[#172235] border border-white/10 text-[#F4F7FB] cursor-pointer"
                >
                  <Heart
                    size={16}
                    weight={favorites.has(activeSeries.id) ? 'fill' : 'regular'}
                    className={favorites.has(activeSeries.id) ? 'text-[#E5484D]' : ''}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSeries(null)}
                  className="p-2 rounded-[8px] text-[#8996A8] hover:text-[#F4F7FB] hover:bg-white/10 cursor-pointer"
                >
                  <X size={18} weight="bold" />
                </button>
              </div>
            </div>

            {seasonNumbers.length > 0 && (
              <div className="px-5 py-3 border-b border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar bg-[#101827]/60">
                {seasonNumbers.map((sn) => (
                  <button
                    key={sn}
                    type="button"
                    onClick={() => setSelectedSeason(sn)}
                    className={`px-3.5 py-1.5 rounded-[8px] text-xs font-semibold whitespace-nowrap cursor-pointer tabular-nums transition ${
                      selectedSeason === sn
                        ? 'bg-[#25DCC3] text-[#080D16] font-bold'
                        : 'bg-[#172235] text-[#8996A8] hover:text-[#F4F7FB]'
                    }`}
                  >
                    Temporada {sn}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-2">
              {loadingEpisodes ? (
                <div className="py-12 flex flex-col items-center justify-center text-[#8996A8] text-xs gap-2">
                  <CircleNotch size={24} weight="bold" className="animate-spin text-[#25DCC3]" />
                  <span>Carregando episódios...</span>
                </div>
              ) : (seasonsMap[selectedSeason] || []).length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8996A8]">
                  Nenhum episódio disponível para esta temporada.
                </div>
              ) : (
                (seasonsMap[selectedSeason] || []).map((ep) => {
                  const cleanEpTitle = formatCleanEpisodeTitle(activeSeries.name, ep.title, ep.episodeNum);
                  const isExpanded = Boolean(expandedEpisodeIds[ep.id]);
                  const hasLongPlot = Boolean(ep.plot && ep.plot.length > 165);
                  return (
                    <div
                      key={ep.id}
                      className="w-full rounded-[10px] bg-[#101827] hover:bg-[#172235] border border-white/10 hover:border-[#25DCC3]/70 transition overflow-hidden"
                    >
                      <div className="flex items-start gap-3.5 p-3.5 sm:p-4">
                        <button
                          type="button"
                          onClick={() => {
                            onPlayEpisode(activeSeries, ep);
                            setActiveSeries(null);
                          }}
                          className="relative w-24 sm:w-32 aspect-video rounded-[8px] bg-[#172235] border border-white/10 overflow-hidden shrink-0 flex items-center justify-center group cursor-pointer"
                          aria-label={`Assistir T${ep.season}:E${ep.episodeNum}`}
                        >
                          {ep.thumbnail ? (
                            <img
                              src={ep.thumbnail}
                              alt={cleanEpTitle}
                              loading="lazy"
                              className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition"
                            />
                          ) : null}
                          <span className="absolute w-9 h-9 rounded-full bg-[#25DCC3] text-[#080D16] flex items-center justify-center shadow-lg">
                            <Play size={15} weight="fill" className="ml-0.5" />
                          </span>
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                onPlayEpisode(activeSeries, ep);
                                setActiveSeries(null);
                              }}
                              className="text-left min-w-0 flex-1 cursor-pointer group"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded-[5px] bg-[#172235] border border-white/10 text-[11px] font-semibold text-[#25DCC3] tabular-nums">
                                  T{ep.season}:E{String(ep.episodeNum).padStart(2, '0')}
                                </span>
                                <span className="text-[14px] sm:text-[15px] font-semibold text-[#F4F7FB] group-hover:text-[#25DCC3] transition">
                                  {cleanEpTitle}
                                </span>
                              </div>
                            </button>
                            {ep.duration && (
                              <span className="text-xs font-mono tabular-nums text-[#8996A8] shrink-0 pt-0.5">
                                {ep.duration}
                              </span>
                            )}
                          </div>

                          {ep.plot && (
                            <div className="mt-1.5">
                              <p
                                className={`text-[13px] text-[#9aa7b8] leading-relaxed ${
                                  isExpanded ? '' : 'line-clamp-3'
                                }`}
                              >
                                {ep.plot}
                              </p>
                              {hasLongPlot && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedEpisodeIds((prev) => ({ ...prev, [ep.id]: !prev[ep.id] }));
                                  }}
                                  className="mt-1 text-[11px] font-semibold text-[#25DCC3] hover:underline cursor-pointer"
                                >
                                  {isExpanded ? 'Recolher resumo' : 'Ver resumo completo'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
