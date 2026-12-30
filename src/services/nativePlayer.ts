import { unwrapProxiedUrl } from '../config/proxy';

interface VistunoNativeBridge {
  isAvailable?: () => boolean;
  play?: (
    url: string,
    title: string,
    subtitle: string,
    isLive: boolean,
    startMs: number,
    bufferSec: number
  ) => boolean;
  playVlc?: (
    url: string,
    title: string,
    subtitle: string,
    isLive: boolean,
    startMs: number,
    bufferSec: number
  ) => boolean;
  openExternal?: (url: string, title: string) => boolean;
}

declare global {
  interface Window {
    VistunoNative?: VistunoNativeBridge;
  }
}

export interface NativePlayerCloseDetail {
  positionSec: number;
  durationSec: number;
  error?: string;
}

export function isNativeAndroidTvPlayerAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      window.VistunoNative &&
        typeof window.VistunoNative.play === 'function' &&
        window.VistunoNative.isAvailable?.()
    );
  } catch {
    return false;
  }
}

export function launchNativeExoPlayer(params: {
  streamUrl: string;
  fallbackUrl?: string;
  title: string;
  subtitle?: string;
  isLive: boolean;
  initialTimeSec?: number;
  bufferSec?: number;
}): boolean {
  if (!isNativeAndroidTvPlayerAvailable()) return false;
  const directUrl = unwrapProxiedUrl(params.streamUrl || params.fallbackUrl || '');
  if (!directUrl) return false;
  try {
    const startMs =
      !params.isLive && params.initialTimeSec && params.initialTimeSec > 3
        ? Math.floor(params.initialTimeSec * 1000)
        : 0;
    const bufferSec = Math.max(6, Math.min(120, Math.round(params.bufferSec || 30)));
    return Boolean(
      window.VistunoNative?.play?.(
        directUrl,
        params.title || 'VISTUNO',
        params.subtitle || '',
        params.isLive,
        startMs,
        bufferSec
      )
    );
  } catch {
    return false;
  }
}

export function launchNativeVlcPlayer(params: {
  streamUrl: string;
  fallbackUrl?: string;
  title: string;
  subtitle?: string;
  isLive: boolean;
  initialTimeSec?: number;
  bufferSec?: number;
}): boolean {
  if (!isNativeAndroidTvPlayerAvailable() || typeof window.VistunoNative?.playVlc !== 'function') {
    return false;
  }
  const directUrl = unwrapProxiedUrl(params.streamUrl || params.fallbackUrl || '');
  if (!directUrl) return false;
  try {
    const startMs =
      !params.isLive && params.initialTimeSec && params.initialTimeSec > 3
        ? Math.floor(params.initialTimeSec * 1000)
        : 0;
    const bufferSec = Math.max(6, Math.min(120, Math.round(params.bufferSec || 30)));
    return Boolean(
      window.VistunoNative.playVlc(
        directUrl,
        params.title || 'VISTUNO',
        params.subtitle || '',
        params.isLive,
        startMs,
        bufferSec
      )
    );
  } catch {
    return false;
  }
}

export function launchExternalPlayerUrl(streamUrl: string, title?: string): boolean {
  const directUrl = unwrapProxiedUrl(streamUrl || '');
  if (!directUrl) return false;
  try {
    if (window.VistunoNative && typeof window.VistunoNative.openExternal === 'function') {
      const ok = window.VistunoNative.openExternal(directUrl, title || 'VISTUNO');
      if (ok) return true;
    }
  } catch {
    // fallback to browser open
  }
  window.open(directUrl, '_blank', 'noopener,noreferrer');
  return true;
}
