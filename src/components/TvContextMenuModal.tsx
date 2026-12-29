import React, { useEffect } from 'react';
import {
  FilmSlate,
  Heart,
  Info,
  MonitorPlay,
  Play,
  SquaresFour,
  Star,
  Television,
  Trash,
  X,
  YoutubeLogo,
} from '@phosphor-icons/react';
import type { TvContextMenuPayload } from '../utils/tvContextMenu';

interface TvContextMenuModalProps {
  payload: TvContextMenuPayload;
  isFavorite: boolean;
  isInHistory: boolean;
  onPlay: () => void;
  onOpenDetails?: () => void;
  onToggleFavorite: () => void;
  onAddToMultiview?: () => void;
  onRemoveFromHistory?: () => void;
  onClose: () => void;
}

/**
 * 10-Foot Smart TV Quick-Actions Context Menu
 * Triggered by Press-and-Hold OK / Enter, Menu/Info button, Tecla M, or Right-Click on any card.
 */
export const TvContextMenuModal: React.FC<TvContextMenuModalProps> = ({
  payload,
  isFavorite,
  isInHistory,
  onPlay,
  onOpenDetails,
  onToggleFavorite,
  onAddToMultiview,
  onRemoveFromHistory,
  onClose,
}) => {
  useEffect(() => {
    const onTvBack = (ev: Event) => {
      ev.preventDefault();
      onClose();
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    return () => window.removeEventListener('vistuno:tv-back', onTvBack);
  }, [onClose]);

  const handleOpenTrailer = () => {
    const q = encodeURIComponent(
      `${payload.title} ${payload.year || ''} trailer oficial dublado`.trim()
    );
    window.open(`https://www.youtube.com/results?search_query=${q}`, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const kindLabel =
    payload.kind === 'movie' ? 'Filme' : payload.kind === 'series' ? 'Série' : 'Canal ao Vivo';

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/78 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        data-tv-scope="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Opções de ${payload.title}`}
        onClick={(e) => e.stopPropagation()}
        className="vistuno-modal-in w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-surface border border-white/14 shadow-[0_28px_80px_rgba(0,0,0,0.82)] overflow-hidden text-ink pb-safe sm:pb-0"
      >
        {/* Header with Media Preview */}
        <div className="p-5 border-b border-white/10 flex items-center gap-4">
          <div
            className={`shrink-0 rounded-[12px] bg-elevated border border-white/10 overflow-hidden flex items-center justify-center ${
              payload.kind === 'live' ? 'w-16 h-12 p-1.5' : 'w-14 h-20'
            }`}
          >
            {payload.poster ? (
              <img
                src={payload.poster}
                alt={payload.title}
                className={`w-full h-full ${payload.kind === 'live' ? 'object-contain' : 'object-cover'}`}
              />
            ) : payload.kind === 'live' ? (
              <Television size={24} weight="duotone" className="text-accent" />
            ) : payload.kind === 'series' ? (
              <MonitorPlay size={24} weight="duotone" className="text-accent" />
            ) : (
              <FilmSlate size={24} weight="duotone" className="text-accent" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-muted font-mono-meta">
              <span className="px-2 py-0.5 rounded-[6px] bg-accent/15 text-accent uppercase tracking-wider text-[10px] font-bold">
                {kindLabel}
              </span>
              {payload.year && <span>{payload.year}</span>}
              {payload.rating && parseFloat(payload.rating) > 0 && (
                <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
                  <Star size={11} weight="fill" />
                  {parseFloat(payload.rating).toFixed(1)}
                </span>
              )}
            </div>

            <h3 className="font-display text-base sm:text-lg font-bold text-ink truncate mt-1">
              {payload.title}
            </h3>

            {payload.epgNowTitle ? (
              <p className="text-xs text-accent truncate mt-0.5">Agora: {payload.epgNowTitle}</p>
            ) : payload.subtitle ? (
              <p className="text-xs text-muted truncate mt-0.5">{payload.subtitle}</p>
            ) : null}
            {payload.epgNextTitle && (
              <p className="text-[11px] text-muted truncate">A seguir: {payload.epgNextTitle}</p>
            )}
          </div>

          <button
            type="button"
            data-focusable="true"
            onClick={onClose}
            aria-label="Fechar opções"
            className="w-9 h-9 rounded-[10px] bg-elevated hover:bg-white/10 text-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* Action List */}
        <div className="p-3.5 space-y-2">
          <button
            type="button"
            data-focusable="true"
            data-tv-autofocus="true"
            onClick={() => {
              onClose();
              onPlay();
            }}
            className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-[14px] bg-accent text-accent-fg font-display text-sm font-bold shadow-md hover:brightness-105 cursor-pointer text-left"
          >
            <Play size={18} weight="fill" />
            <span>
              {payload.kind === 'series'
                ? 'Abrir temporadas e episódios'
                : payload.kind === 'live'
                  ? 'Assistir canal agora'
                  : 'Assistir agora'}
            </span>
          </button>

          {payload.kind === 'movie' && onOpenDetails && (
            <button
              type="button"
              data-focusable="true"
              onClick={() => {
                onClose();
                onOpenDetails();
              }}
              className="w-full flex items-center gap-3.5 px-4 py-3 rounded-[14px] bg-elevated/85 hover:bg-elevated border border-white/[0.07] text-sm font-semibold text-ink cursor-pointer text-left"
            >
              <Info size={18} weight="duotone" className="text-accent" />
              <span>Ver detalhes, sinopse e versões</span>
            </button>
          )}

          {payload.kind === 'live' && onAddToMultiview && (
            <button
              type="button"
              data-focusable="true"
              onClick={() => {
                onClose();
                onAddToMultiview();
              }}
              className="w-full flex items-center gap-3.5 px-4 py-3 rounded-[14px] bg-elevated/85 hover:bg-elevated border border-white/[0.07] text-sm font-semibold text-ink cursor-pointer text-left"
            >
              <SquaresFour size={18} weight="duotone" className="text-accent" />
              <span>Abrir na Multi-Tela (até 4 canais)</span>
            </button>
          )}

          {payload.kind !== 'live' && (
            <button
              type="button"
              data-focusable="true"
              onClick={handleOpenTrailer}
              className="w-full flex items-center gap-3.5 px-4 py-3 rounded-[14px] bg-elevated/85 hover:bg-elevated border border-white/[0.07] text-sm font-semibold text-ink cursor-pointer text-left"
            >
              <YoutubeLogo size={18} weight="fill" className="text-rose-400" />
              <span>Buscar trailer oficial (YouTube)</span>
            </button>
          )}

          <button
            type="button"
            data-focusable="true"
            onClick={() => {
              onToggleFavorite();
              onClose();
            }}
            className="w-full flex items-center gap-3.5 px-4 py-3 rounded-[14px] bg-elevated/85 hover:bg-elevated border border-white/[0.07] text-sm font-semibold text-ink cursor-pointer text-left"
          >
            <Heart
              size={18}
              weight={isFavorite ? 'fill' : 'regular'}
              className={isFavorite ? 'text-rose-400' : 'text-accent'}
            />
            <span>{isFavorite ? 'Remover dos Favoritos' : 'Adicionar aos Favoritos'}</span>
          </button>

          {isInHistory && onRemoveFromHistory && (
            <button
              type="button"
              data-focusable="true"
              onClick={() => {
                onRemoveFromHistory();
                onClose();
              }}
              className="w-full flex items-center gap-3.5 px-4 py-3 rounded-[14px] bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/20 text-sm font-semibold text-rose-200 cursor-pointer text-left"
            >
              <Trash size={18} weight="duotone" className="text-rose-300" />
              <span>Remover de Continuar Assistindo</span>
            </button>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-white/[0.07] bg-black/20 flex items-center justify-between text-[11px] text-muted">
          <span>Dica: Segure OK / Enter ou aperte M em qualquer card</span>
          <span className="font-mono-meta">Voltar fecha</span>
        </div>
      </div>
    </div>
  );
};
