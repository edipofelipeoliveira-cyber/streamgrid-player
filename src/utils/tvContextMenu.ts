import type React from 'react';
import type { GroupedVod, LiveChannel, SeriesItem } from '../types/media';

export interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface TvContextMenuPayload {
  kind: 'movie' | 'series' | 'live';
  id: string;
  title: string;
  subtitle?: string;
  year?: string;
  rating?: string;
  poster?: string;
  epgNowTitle?: string;
  epgNextTitle?: string;
  movieGroup?: GroupedVod;
  seriesItem?: SeriesItem;
  liveChannel?: LiveChannel;
  historyId?: string;
  onOpenDetails?: () => void;
  /** Exact viewport rect of the card or click point that spawned the anchored popover */
  anchorRect?: AnchorRect;
}

const payloadByElement = new WeakMap<HTMLElement, TvContextMenuPayload>();
let listenerInitialized = false;

function snapshotRect(el: HTMLElement): AnchorRect {
  const r = el.getBoundingClientRect();
  return {
    top: r.top,
    left: r.left,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

export function dispatchTvContextMenu(payload: TvContextMenuPayload): void {
  window.dispatchEvent(
    new CustomEvent<TvContextMenuPayload>('vistuno:open-context-menu', { detail: payload })
  );
}

function ensureLongPressBridge(): void {
  if (listenerInitialized || typeof window === 'undefined') return;
  listenerInitialized = true;
  document.addEventListener('vistuno:tv-longpress', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const holder = target.closest<HTMLElement>('[data-tv-longpress="true"]');
    if (!holder) return;
    const payload = payloadByElement.get(holder);
    if (payload) {
      dispatchTvContextMenu({
        ...payload,
        anchorRect: snapshotRect(holder),
      });
    }
  });
}

/**
 * Attaches zero-overhead Press-and-Hold (OK / Enter), Context Menu key (M / Menu),
 * and PC Right-Click anchored popover support to any Movie, Series, Live Channel, or History card.
 */
export function getLongPressCardProps(payload: TvContextMenuPayload) {
  ensureLongPressBridge();
  return {
    'data-tv-longpress': 'true' as const,
    ref: (el: HTMLElement | null) => {
      if (el) payloadByElement.set(el, payload);
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dispatchTvContextMenu({
        ...payload,
        anchorRect: {
          top: e.clientY,
          left: e.clientX,
          right: e.clientX,
          bottom: e.clientY,
          width: 0,
          height: 0,
        },
      });
    },
  };
}
