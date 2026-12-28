export const DEFAULT_CLOUDFLARE_PROXY =
  'https://streamgrid-proxy.streamgrid-edipo.workers.dev/?url={url}';

export function shouldProxyMediaUrl(url: string | undefined, proxyUrl?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (!proxyUrl?.trim()) return trimmed;
  // Avoid double-wrapping already proxied URLs
  if (trimmed.includes('streamgrid-proxy.streamgrid-edipo.workers.dev')) return trimmed;
  if (trimmed.startsWith('http://')) {
    const p = proxyUrl.trim();
    if (p.includes('{url}')) return p.replace('{url}', encodeURIComponent(trimmed));
    const sep = p.endsWith('/') || p.endsWith('=') || p.endsWith('?') ? '' : '/';
    return `${p}${sep}${encodeURIComponent(trimmed)}`;
  }
  return trimmed;
}
