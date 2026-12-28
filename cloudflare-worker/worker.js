/**
 * StreamGrid CORS & HLS Proxy Worker (Cloudflare Workers)
 * - Streams video/binary/JSON bodies without buffering unbounded payloads
 * - Rewrites HLS (.m3u8) manifest segment & sub-playlist URLs cleanly
 * - Restricts browser origins to authorized StreamGrid hosts
 * - Blocks SSRF targets (private/loopback/internal IP ranges)
 */

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/edipofelipeoliveira-cyber\.github\.io$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i,
];

const MAX_MANIFEST_BYTES = 2 * 1024 * 1024; // 2 MB cap for text manifest rewriting

function isAllowedOrigin(origin) {
  if (!origin) return true; // Direct <video> media fetches or health probes
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function buildCorsHeaders(origin) {
  const headers = new Headers();
  headers.set('Access-Control-Allow-Origin', origin || '*');
  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Range, Content-Type, Accept, Origin');
  headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
  headers.set('Vary', 'Origin');
  return headers;
}

function isBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:')
  ) {
    return true;
  }

  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

function isHlsManifest(urlStr, contentType) {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('mpegurl') || ct.includes('m3u')) return true;
  try {
    const p = new URL(urlStr).pathname.toLowerCase();
    return p.endsWith('.m3u8');
  } catch {
    return false;
  }
}

function rewriteHlsManifest(manifestText, baseUrl, workerOrigin) {
  const wrap = (rawRef) => {
    try {
      const resolved = new URL(rawRef.trim(), baseUrl).toString();
      return `${workerOrigin}/?url=${encodeURIComponent(resolved)}`;
    } catch {
      return rawRef;
    }
  };

  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." attributes inside #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, etc.
        return line.replace(/URI="([^"]+)"/gi, (_match, uri) => `URI="${wrap(uri)}"`);
      }
      return wrap(trimmed);
    })
    .join('\n');
}

export default {
  async fetch(request) {
    const reqUrl = new URL(request.url);
    const origin = request.headers.get('Origin');

    if (!isAllowedOrigin(origin)) {
      console.error(JSON.stringify({ message: 'origin rejected', origin, path: reqUrl.pathname }));
      return Response.json({ error: 'Origin not allowed' }, { status: 403 });
    }

    const cors = buildCorsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (reqUrl.pathname === '/health') {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ ok: true, service: 'streamgrid-proxy', version: '1.0.0' }),
        { status: 200, headers: cors }
      );
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: cors,
      });
    }

    const targetParam = reqUrl.searchParams.get('url');
    if (!targetParam) {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ error: 'Missing ?url= query parameter' }),
        { status: 400, headers: cors }
      );
    }

    let targetUrl;
    try {
      targetUrl = new URL(targetParam);
    } catch {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ error: 'Invalid target URL' }),
        { status: 400, headers: cors }
      );
    }

    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ error: 'Only http and https URLs are supported' }),
        { status: 400, headers: cors }
      );
    }

    if (isBlockedHost(targetUrl.hostname)) {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ error: 'Target host is not permitted' }),
        { status: 403, headers: cors }
      );
    }

    try {
      const upstreamHeaders = new Headers();
      upstreamHeaders.set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) StreamGrid/1.0');
      upstreamHeaders.set('Accept', request.headers.get('Accept') || '*/*');
      const rangeHeader = request.headers.get('Range');
      if (rangeHeader) {
        upstreamHeaders.set('Range', rangeHeader);
      }

      const upstream = await fetch(targetUrl.toString(), {
        method: request.method,
        headers: upstreamHeaders,
        redirect: 'follow',
      });

      const finalUrl = upstream.url || targetUrl.toString();
      const contentType = upstream.headers.get('Content-Type') || 'application/octet-stream';
      const contentLength = Number(upstream.headers.get('Content-Length') || '0');

      // Rewrite small HLS manifests (.m3u8) so segment & variant URLs also traverse HTTPS+CORS
      if (
        request.method === 'GET' &&
        upstream.ok &&
        isHlsManifest(finalUrl, contentType) &&
        contentLength <= MAX_MANIFEST_BYTES
      ) {
        const text = await upstream.text();
        if (text.includes('#EXTM3U')) {
          const rewritten = rewriteHlsManifest(text, finalUrl, reqUrl.origin);
          cors.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          cors.set('Cache-Control', 'no-store');
          return new Response(rewritten, { status: upstream.status, headers: cors });
        }
        cors.set('Content-Type', contentType);
        return new Response(text, { status: upstream.status, headers: cors });
      }

      // Stream all other payloads (video, TS, MP4, JSON API, XMLTV, logos) directly without buffering
      const outHeaders = buildCorsHeaders(origin);
      const passthroughHeaders = [
        'Content-Type',
        'Content-Length',
        'Content-Range',
        'Accept-Ranges',
        'Cache-Control',
        'ETag',
        'Last-Modified',
      ];
      for (const h of passthroughHeaders) {
        const val = upstream.headers.get(h);
        if (val) outHeaders.set(h, val);
      }

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: outHeaders,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upstream fetch failed';
      console.error(JSON.stringify({ message: 'proxy upstream error', host: targetUrl.hostname, error: message }));
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(
        JSON.stringify({ error: 'Upstream connection failed', detail: message }),
        { status: 502, headers: cors }
      );
    }
  },
};
