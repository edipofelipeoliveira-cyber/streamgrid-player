import type React from 'react';
import type { GroupedVod, LiveChannel, SeriesItem } from '../types/media';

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
}

const payloadByElement = new WeakMap<HTMLElement, TvContextMenuPayload>();
let listenerInitialized = false;

export function dispatchTvContextMenu(payload: TvContextMenuPayload): void {
  window.dispatchEvent(new CustomEvent<TvContextMenuPayload>('vistuno:open-context-menu', { detail: payload }));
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
      dispatchTvContextMenu(payload);
    }
  });
}

/**
 * Attaches zero-overhead Press-and-Hold (OK / Enter), Context Menu key (M / Menu),
 * and PC Right-Click support to any Movie, Series, Live Channel, or History card.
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
      dispatchTvContextMenu(payload);
    },
  };
}
