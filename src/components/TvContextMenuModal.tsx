import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Heart,
  Info,
  Play,
  SquaresFour,
  Trash,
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
 * Compact Card-Anchored Quick-Actions Popover (Floating UI / Stremio / TiviMate pattern)
 * Spawns right next to the focused/clicked card (auto-flipping left/right/up/down to stay inside viewport)
 * without opening a heavy centered modal or obscuring the surrounding screen.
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
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({
    left: 24,
    top: 24,
    ready: false,
  });

  useEffect(() => {
    const onTvBack = (ev: Event) => {
      ev.preventDefault();
      onClose();
    };
    const onKeyClose = (e: KeyboardEvent) => {
      // Pressing Left/Right inside the vertical popover dismisses cleanly like Apple TV / Android TV
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('vistuno:tv-back', onTvBack);
    window.addEventListener('keydown', onKeyClose, true);
    return () => {
      window.removeEventListener('vistuno:tv-back', onTvBack);
      window.removeEventListener('keydown', onKeyClose, true);
    };
  }, [onClose]);

  useLayoutEffect(() => {
    const menuEl = popoverRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuW = menuEl?.offsetWidth || 228;
    const menuH = menuEl?.offsetHeight || 210;
    const pad = 12;
    const gap = 10;

    const r = payload.anchorRect;
    let left: number;
    let top: number;

    if (!r) {
      left = Math.round((vw - menuW) / 2);
      top = Math.round((vh - menuH) / 2);
    } else if (r.width === 0 && r.height === 0) {
      // Pointer right-click: place directly at cursor with viewport flip
      left = r.left + 6 + menuW <= vw - pad ? r.left + 6 : r.left - menuW - 6;
      top = r.top + 6 + menuH <= vh - pad ? r.top + 6 : r.top - menuH - 6;
    } else {
      // Focused TV/PC card: prefer right side of card, auto-flip to left side if near right edge
      const fitsRight = r.right + gap + menuW <= vw - pad;
      const fitsLeft = r.left - gap - menuW >= pad;
      if (fitsRight) {
        left = r.right + gap;
      } else if (fitsLeft) {
        left = r.left - gap - menuW;
      } else {
        // Overlay cleanly near card center if card is ultra-wide
        left = r.left + (r.width - menuW) / 2;
      }
      // Align top cleanly with card top, clamped inside viewport
      top = r.top + 4;
    }

    left = Math.max(pad, Math.min(vw - menuW - pad, Math.round(left)));
    top = Math.max(pad, Math.min(vh - menuH - pad, Math.round(top)));
    setPos({ left, top, ready: true });
  }, [payload]);

  const handleOpenTrailer = () => {
    const q = encodeURIComponent(
      `${payload.title} ${payload.year || ''} trailer oficial dublado`.trim()
    );
    window.open(`https://www.youtube.com/results?search_query=${q}`, '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[88] bg-black/25"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={popoverRef}
        data-tv-scope="modal"
        role="menu"
        aria-modal="true"
        aria-label={`Ações rápidas de ${payload.title}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${pos.left}px`,
          top: `${pos.top}px`,
          opacity: pos.ready ? 1 : 0,
        }}
        className="vistuno-popover-in fixed w-[228px] rounded-[14px] bg-surface/96 backdrop-blur-xl border border-white/16 shadow-[0_18px_46px_rgba(0,0,0,0.72)] overflow-hidden text-ink p-1.5"
      >
        {/* Ultra-compact 1-line title header so user knows the exact card */}
        <div className="px-2.5 py-1.5 mb-1 border-b border-white/[0.08]">
          <p className="text-[11.5px] font-bold text-ink truncate leading-tight">{payload.title}</p>
          {payload.epgNowTitle && (
            <p className="text-[10px] text-accent truncate mt-0.5">{payload.epgNowTitle}</p>
          )}
        </div>

        {/* Crisp compact vertical quick-action rows */}
        <div className="flex flex-col gap-0.5">
          <button
            type="button"
            role="menuitem"
            data-focusable="true"
            data-tv-autofocus="true"
            onClick={() => {
              onClose();
              onPlay();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-semibold text-ink hover:bg-accent hover:text-accent-fg focus-visible:bg-accent focus-visible:text-accent-fg cursor-pointer text-left transition-colors"
          >
            <Play size={15} weight="fill" className="shrink-0" />
            <span className="truncate">
              {payload.kind === 'series' ? 'Episódios' : 'Assistir'}
            </span>
          </button>

          {payload.kind === 'movie' && onOpenDetails && (
            <button
              type="button"
              role="menuitem"
              data-focusable="true"
              onClick={() => {
                onClose();
                onOpenDetails();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-semibold text-ink hover:bg-white/10 cursor-pointer text-left transition-colors"
            >
              <Info size={15} weight="duotone" className="text-accent shrink-0" />
              <span className="truncate">Detalhes</span>
            </button>
          )}

          {payload.kind === 'live' && onAddToMultiview && (
            <button
              type="button"
              role="menuitem"
              data-focusable="true"
              onClick={() => {
                onClose();
                onAddToMultiview();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-semibold text-ink hover:bg-white/10 cursor-pointer text-left transition-colors"
            >
              <SquaresFour size={15} weight="duotone" className="text-accent shrink-0" />
              <span className="truncate">Multi-Tela</span>
            </button>
          )}

          {payload.kind !== 'live' && (
            <button
              type="button"
              role="menuitem"
              data-focusable="true"
              onClick={handleOpenTrailer}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-semibold text-ink hover:bg-white/10 cursor-pointer text-left transition-colors"
            >
              <YoutubeLogo size={15} weight="fill" className="text-rose-400 shrink-0" />
              <span className="truncate">Ver trailer</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            data-focusable="true"
            onClick={() => {
              onToggleFavorite();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-semibold text-ink hover:bg-white/10 cursor-pointer text-left transition-colors"
          >
            <Heart
              size={15}
              weight={isFavorite ? 'fill' : 'regular'}
              className={isFavorite ? 'text-rose-400 shrink-0' : 'text-accent shrink-0'}
            />
            <span className="truncate">{isFavorite ? 'Remover favorito' : 'Favoritar'}</span>
          </button>

          {isInHistory && onRemoveFromHistory && (
            <>
              <div className="my-1 border-t border-white/[0.08]" />
              <button
                type="button"
                role="menuitem"
                data-focusable="true"
                onClick={() => {
                  onRemoveFromHistory();
                  onClose();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer text-left transition-colors"
              >
                <Trash size={15} weight="duotone" className="shrink-0" />
                <span className="truncate">Remover da lista</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
