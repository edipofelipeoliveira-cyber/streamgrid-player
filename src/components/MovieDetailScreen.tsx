import React, { useEffect, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowSquareOut,
  BookmarkSimple,
  FilmSlate,
  Play,
  Star,
} from '@phosphor-icons/react';
import type {
  EnrichedMetadataRecord,
  GroupedVod,
  MetadataSettings,
  PlaylistSource,
  VodItem,
  WatchHistoryEntry,
} from '../types/media';
import {
  getCachedMetadata,
  resolveEnrichedMetadata,
  upgradeKnownImageUrl,
} from '../services/metadataEnricher';
import { launchExternalPlayerUrl } from '../services/nativePlayer';

interface MovieDetailScreenProps {
  movieGroup: GroupedVod;
  activePlaylist?: PlaylistSource | null;
  metadataSettings?: MetadataSettings;
  historyEntry?: WatchHistoryEntry | null;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onPlay: (movie: VodItem, variantLabel?: string, restart?: boolean) => void;
  onClose: () => void;
}

/**
 * 10-Foot Fullscreen Cinema Movie Detail View (Android TV / Google TV / Apple TV+ pattern)
 * Replaces cramped web dialog boxes with a full-bleed theatrical stage + D-Pad action bar
 * where circular icon actions reveal their label cleanly underneath when focused.
 */
export const MovieDetailScreen: React.FC<MovieDetailScreenProps> = ({
  movieGroup,
  activePlaylist = null,
  metadataSettings,
  historyEntry = null,
  isFavorite,
  onToggleFavorite,
  onPlay,
  onClose,
}) => {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [focusedActionLabel, setFocusedActionLabel] = useState<string>('');
  const [artRatio, setArtRatio] = useState<number | null>(null);
  const [enriched, setEnriched] = useState<EnrichedMetadataRecord | null>(() =>
    getCachedMetadata(movieGroup.groupKey)
  );

  const primaryVariant = movieGroup.variants[selectedVariantIdx] || movieGroup.variants[0];
  const primaryItem = primaryVariant?.item;
  const hasResume = Boolean(historyEntry?.progressSec && historyEntry.progressSec > 15);

  useEffect(() => {
    setSelectedVariantIdx(0);
    setArtRatio(null);
    const cached = getCachedMetadata(movieGroup.groupKey);
    setEnriched(cached);

    if (!activePlaylist || !metadataSettings || !primaryItem) return;
    let cancelled = false;
    resolveEnrichedMetadata({
      itemKey: movieGroup.groupKey,
      itemId: primaryItem.id,
      kind: 'movie',
      rawTitle: primaryItem.name,
      year: movieGroup.year,
      hasBackdrop: Boolean(movieGroup.backdrop),
      hasPlot: Boolean(movieGroup.plot),
      playlist: activePlaylist,
      settings: metadataSettings,
    })
      .then((rec) => {
        if (!cancelled && rec) setEnriched(rec);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movieGroup.groupKey]);

  useEffect(() => {
    const onTvBack = (ev: Event) => {
      ev.preventDefault();
      onClose();
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
  }, [onClose]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('[data-movie-detail-autofocus="true"]');
      target?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [movieGroup.groupKey]);

  const rawArt = enriched?.backdrop || movieGroup.backdrop || enriched?.poster || movieGroup.poster;
  const heroArt = upgradeKnownImageUrl(rawArt, 'w1280') || rawArt;
  const isPortraitOnly = artRatio !== null && artRatio < 1.1;

  const year = enriched?.year || movieGroup.year;
  const duration = enriched?.duration || primaryItem?.duration;
  const genre = enriched?.genre || movieGroup.categoryName;
  const rating = enriched?.rating || movieGroup.rating;
  const plot = enriched?.plot || movieGroup.plot;
  const cast = enriched?.cast;
  const director = enriched?.director;

  const openExternal = () => {
    if (!primaryItem?.streamUrl) return;
    launchExternalPlayerUrl(primaryItem.streamUrl, movieGroup.cleanTitle);
  };

  return (
    <div
      data-tv-zone="content"
      aria-label={movieGroup.cleanTitle}
      className="absolute inset-0 z-30 bg-canvas text-ink overflow-hidden flex flex-col vistuno-trans-fade"
    >
      {/* Full-Bleed Cinema Backdrop */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {heroArt ? (
          <>
            <img
              src={heroArt}
              alt=""
              aria-hidden="true"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setArtRatio(img.naturalWidth / img.naturalHeight);
                }
              }}
              className={
                isPortraitOnly
                  ? 'w-full h-full object-cover object-center opacity-20 scale-105'
                  : 'w-full h-full object-cover object-[70%_25%] opacity-80 vistuno-hero-kenburns'
              }
            />
            {isPortraitOnly && (
              <div className="hidden md:flex absolute right-14 lg:right-24 top-1/2 -translate-y-1/2 z-[2]">
                <img
                  src={heroArt}
                  alt=""
                  aria-hidden="true"
                  className="max-h-[62vh] w-auto rounded-[16px] object-contain border border-white/15 shadow-[0_28px_70px_rgba(0,0,0,0.75)]"
                />
              </div>
            )}
          </>
        ) : (
          <div className="w-full h-full bg-surface flex items-center justify-end pr-24 opacity-20">
            <FilmSlate size={160} weight="duotone" />
          </div>
        )}

        {/* Theatrical Directional Scrims (adapts automatically to any active theme!) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.94) 36%, rgb(var(--bg-canvas-rgb) / 0.45) 66%, rgb(var(--bg-canvas-rgb) / 0.12) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(0deg, var(--bg-canvas) 0%, rgb(var(--bg-canvas-rgb) / 0.72) 22%, transparent 55%, rgb(var(--bg-canvas-rgb) / 0.35) 100%)',
          }}
        />
      </div>

      {/* Foreground 10-Foot Cinema Content */}
      <div className="relative z-10 flex-1 flex flex-col justify-between px-8 lg:px-14 pt-16 pb-8 overflow-y-auto">
        {/* Top Metadata & Editorial Synopsis Block */}
        <div className="max-w-2xl space-y-3 mt-1">
          <h1
            className="font-display font-bold text-ink tracking-[-0.03em] leading-[1.05]"
            style={{ fontSize: 'clamp(1.85rem, 4.1vw, 3.4rem)' }}
          >
            {movieGroup.cleanTitle}
          </h1>

          {/* Clean Metadata Row */}
          <div className="flex flex-wrap items-center gap-3 text-sm sm:text-[15px] font-medium text-muted">
            {rating && parseFloat(rating) > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-elevated border border-white/12 text-ink text-xs sm:text-[13px] font-bold font-mono-meta">
                <Star size={12} weight="fill" className="text-amber-400" />
                {parseFloat(rating).toFixed(1)}
              </span>
            )}
            {year && <span className="font-mono-meta text-ink/90">{year}</span>}
            {duration && <span className="font-mono-meta text-ink/80">{duration}</span>}
            {genre && <span className="text-ink/80">{genre}</span>}
          </div>

          {/* Cast & Director (loaded from Xtream VOD info / metadata when available) */}
          {(cast || director) && (
            <div className="space-y-1 text-xs sm:text-[14px] leading-snug pt-1">
              {cast && (
                <p className="text-ink/80 line-clamp-1">
                  <span className="text-muted font-semibold">Elenco: </span>
                  {cast}
                </p>
              )}
              {director && (
                <p className="text-ink/80 line-clamp-1">
                  <span className="text-muted font-semibold">Direção: </span>
                  {director}
                </p>
              )}
            </div>
          )}

          {/* Full Readable Synopsis */}
          {plot && (
            <p className="text-sm sm:text-[16px] leading-[1.6] text-ink/85 max-w-2xl line-clamp-5 pt-1">
              {plot}
            </p>
          )}

          {/* Version Picker (when [4K] / [FHD] / [L] grouped versions exist) */}
          {movieGroup.variants.length > 1 && (
            <div className="pt-2 space-y-2">
              <p className="text-xs font-semibold text-muted">Versões disponíveis</p>
              <div className="flex flex-wrap items-center gap-2">
                {movieGroup.variants.map((v, idx) => {
                  const active = idx === selectedVariantIdx;
                  return (
                    <button
                      key={v.item.id}
                      type="button"
                      data-focusable="true"
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={`tv-compact-focus px-4 py-2 rounded-[10px] text-xs sm:text-[13px] font-semibold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-elevated border-accent text-ink'
                          : 'bg-surface/75 border-white/10 text-muted hover:text-ink'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom 10-Foot Horizontal Action Bar (TiviMate / Apple TV+ circular icon actions + focus caption) */}
        <div className="pt-6 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3 sm:gap-3.5">
            {hasResume ? (
              <>
                <button
                  type="button"
                  data-focusable="true"
                  data-tv-autofocus="true"
                  data-movie-detail-autofocus="true"
                  onFocus={() => setFocusedActionLabel('')}
                  onClick={() => primaryItem && onPlay(primaryItem, primaryVariant?.label, false)}
                  className="vistuno-btn-primary inline-flex items-center gap-2.5 px-7 py-3 rounded-full bg-accent text-accent-fg font-display text-[15px] font-bold shadow-xl cursor-pointer"
                >
                  <Play size={17} weight="fill" />
                  Retomar
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  onFocus={() => setFocusedActionLabel('')}
                  onClick={() => primaryItem && onPlay(primaryItem, primaryVariant?.label, true)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.12] text-ink font-display text-[14px] font-semibold cursor-pointer transition-colors"
                >
                  <ArrowCounterClockwise size={17} weight="bold" />
                  Reproduzir do início
                </button>
              </>
            ) : (
              <button
                type="button"
                data-focusable="true"
                data-tv-autofocus="true"
                data-movie-detail-autofocus="true"
                onFocus={() => setFocusedActionLabel('')}
                onClick={() => primaryItem && onPlay(primaryItem, primaryVariant?.label, false)}
                className="vistuno-btn-primary inline-flex items-center gap-2.5 px-8 py-3 rounded-full bg-accent text-accent-fg font-display text-[15px] font-bold shadow-xl cursor-pointer"
              >
                <Play size={17} weight="fill" />
                Assistir
              </button>
            )}

            {/* Circular Icon Actions (reveal clean caption below when focused on TV!) */}
            <button
              type="button"
              data-focusable="true"
              onFocus={() => setFocusedActionLabel('Abrir em reprodutor externo')}
              onMouseEnter={() => setFocusedActionLabel('Abrir em reprodutor externo')}
              onBlur={() => setFocusedActionLabel('')}
              onClick={openExternal}
              aria-label="Abrir em reprodutor externo"
              title="Abrir em reprodutor externo"
              className="w-12 h-12 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.12] text-ink flex items-center justify-center cursor-pointer transition-colors"
            >
              <ArrowSquareOut size={20} weight="regular" />
            </button>

            {primaryItem && (
              <button
                type="button"
                data-focusable="true"
                onFocus={() =>
                  setFocusedActionLabel(isFavorite ? 'Remover da Minha lista' : 'Adicionar à Minha lista')
                }
                onMouseEnter={() =>
                  setFocusedActionLabel(isFavorite ? 'Remover da Minha lista' : 'Adicionar à Minha lista')
                }
                onBlur={() => setFocusedActionLabel('')}
                onClick={() => onToggleFavorite(primaryItem.id)}
                aria-label={isFavorite ? 'Remover da Minha lista' : 'Adicionar à Minha lista'}
                title={isFavorite ? 'Remover da Minha lista' : 'Adicionar à Minha lista'}
                className={`w-12 h-12 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                  isFavorite
                    ? 'bg-accent/20 border-accent text-accent'
                    : 'bg-white/[0.10] hover:bg-white/[0.18] border-white/[0.12] text-ink'
                }`}
              >
                <BookmarkSimple size={20} weight={isFavorite ? 'fill' : 'regular'} />
              </button>
            )}

            <button
              type="button"
              data-focusable="true"
              onFocus={() => setFocusedActionLabel('Voltar ao catálogo')}
              onMouseEnter={() => setFocusedActionLabel('Voltar ao catálogo')}
              onBlur={() => setFocusedActionLabel('')}
              onClick={onClose}
              aria-label="Voltar"
              title="Voltar"
              className="w-12 h-12 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.12] text-ink flex items-center justify-center cursor-pointer transition-colors"
            >
              <ArrowLeft size={20} weight="bold" />
            </button>
          </div>

          {/* Dynamic 10-foot caption under circular actions (just like TiviMate TV detail screen!) */}
          <div className="h-5 flex items-center justify-between gap-4 text-xs font-medium text-ink/80">
            <span>{focusedActionLabel || 'Use ← → para navegar nas opções ou Voltar para retornar'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
