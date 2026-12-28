import { Capacitor } from '@capacitor/core';

export const CLOUDFLARE_WORKER_PROXY =
  'https://streamgrid-proxy.streamgrid-edipo.workers.dev/?url={url}';

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getDefaultProxyUrl(): string {
  // Inside Android / Android TV APK: connect directly via native HTTP (zero CORS / zero Cloudflare 530!)
  if (isNativeAndroidApp()) {
    return '';
  }
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return `${window.location.origin}/local-proxy?url={url}`;
    }
  }
  return CLOUDFLARE_WORKER_PROXY;
}

export const DEFAULT_CLOUDFLARE_PROXY = getDefaultProxyUrl();

export function unwrapProxiedUrl(url: string): string {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    const inner = parsed.searchParams.get('url');
    if (inner && /^https?:\/\//i.test(inner)) {
      return inner;
    }
  } catch {
    // ignore
  }
  return url;
}

export function shouldProxyMediaUrl(url: string | undefined, proxyUrl?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (isNativeAndroidApp() || !proxyUrl?.trim()) return trimmed;
  if (trimmed.includes('/local-proxy?url=') || trimmed.includes('streamgrid-proxy.streamgrid-edipo.workers.dev')) {
    return trimmed;
  }
  if (trimmed.startsWith('http://')) {
    const p = proxyUrl.trim();
    if (p.includes('{url}')) return p.replace('{url}', encodeURIComponent(trimmed));
    const sep = p.endsWith('/') || p.endsWith('=') || p.endsWith('?') ? '' : '/';
    return `${p}${sep}${encodeURIComponent(trimmed)}`;
  }
  return trimmed;
}
