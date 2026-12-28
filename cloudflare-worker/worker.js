/**
 * StreamGrid CORS & HLS Proxy Worker (Cloudflare Workers)
 * - Streams video/binary/JSON bodies without buffering unbounded payloads
 * - Handles multi-hop redirects safely, detecting Cloudflare's raw-IP (Error 1003 / HTTP 530) limitation
 * - Rewrites HLS (.m3u8) manifest segment & sub-playlist URLs cleanly
 * - Restricts browser origins to authorized StreamGrid hosts & blocks SSRF targets
 */

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/edipofelipeoliveira-cyber\.github\.io$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i,
];

const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function buildCorsHeaders(origin) {
  const headers = new Headers();
  headers.set('Access-Control-Allow-Origin', origin || '*');
  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Range, Content-Type, Accept, Origin');
  headers.set(
    'Access-Control-Expose-Headers',
    'Content-Length, Content-Range, Accept-Ranges, Content-Type, X-StreamGrid-Direct-Url, X-StreamGrid-Error'
  );
  headers.set('Vary', 'Origin');
  return headers;
}

function isRawIpHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  if (host.includes(':')) return true; // IPv6 literal
  return false;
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

function inferContentType(urlStr, rawContentType) {
  const ct = (rawContentType || '').toLowerCase();
  if (ct && !ct.includes('octet-stream')) return rawContentType;
  try {
    const p = new URL(urlStr).pathname.toLowerCase();
    if (p.endsWith('.m3u8')) return 'application/vnd.apple.mpegurl; charset=utf-8';
    if (p.endsWith('.ts')) return 'video/mp2t';
    if (p.endsWith('.mp4') || p.endsWith('.m4v')) return 'video/mp4';
    if (p.endsWith('.mkv')) return 'video/x-matroska';
    if (p.endsWith('.webm')) return 'video/webm';
  } catch {
    // ignore
  }
  return rawContentType || 'application/octet-stream';
}

function isHlsManifest(urlStr, contentType) {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('mpegurl') || ct.includes('m3u')) return true;
  try {
    return new URL(urlStr).pathname.toLowerCase().endsWith('.m3u8');
  } catch {
    return false;
  }
}

function rewriteHlsManifest(manifestText, baseUrl, workerOrigin) {
  const wrap = (rawRef) => {
    try {
      const resolved = new URL(rawRef.trim(), baseUrl).toString();
      // If a segment points to a raw HTTPS IP, let client hit it directly; otherwise keep proxied
      const parsed = new URL(resolved);
      if (isRawIpHost(parsed.hostname) && parsed.protocol === 'https:') {
        return resolved;
      }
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
        JSON.stringify({ ok: true, service: 'streamgrid-proxy', version: '1.0.1' }),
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
      return new Response(JSON.stringify({ error: 'Missing ?url= query parameter' }), {
        status: 400,
        headers: cors,
      });
    }

    let currentUrl;
    try {
      currentUrl = new URL(targetParam);
    } catch {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ error: 'Invalid target URL' }), { status: 400, headers: cors });
    }

    if (currentUrl.protocol !== 'http:' && currentUrl.protocol !== 'https:') {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ error: 'Only http and https URLs are supported' }), {
        status: 400,
        headers: cors,
      });
    }

    if (isBlockedHost(currentUrl.hostname)) {
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ error: 'Target host is not permitted' }), { status: 403, headers: cors });
    }

    try {
      const upstreamHeaders = new Headers();
      upstreamHeaders.set('User-Agent', 'VLC/3.0.20 LibVLC/3.0.20');
      upstreamHeaders.set('Accept', request.headers.get('Accept') || '*/*');
      const rangeHeader = request.headers.get('Range');
      if (rangeHeader) {
        upstreamHeaders.set('Range', rangeHeader);
      }

      let upstream = null;
      let hops = 0;

      while (hops <= MAX_REDIRECTS) {
        if (isBlockedHost(currentUrl.hostname)) {
          cors.set('Content-Type', 'application/json; charset=utf-8');
          return new Response(JSON.stringify({ error: 'Redirect target host not permitted' }), {
            status: 403,
            headers: cors,
          });
        }

        // Cloudflare Workers cannot fetch raw IP addresses (Error 1003) or hostnames with "_" (RFC 1123 / 1016).
        const hasUnderscoreHost = currentUrl.hostname.includes('_');
        if (isRawIpHost(currentUrl.hostname) || hasUnderscoreHost) {
          if (currentUrl.protocol === 'https:') {
            cors.set('Location', currentUrl.toString());
            cors.set('X-StreamGrid-Direct-Url', currentUrl.toString());
            return new Response(null, { status: 302, headers: cors });
          }
          const errCode = hasUnderscoreHost ? 'underscore_hostname_unsupported' : 'direct_ip_http_unsupported';
          cors.set('Content-Type', 'application/json; charset=utf-8');
          cors.set('X-StreamGrid-Error', errCode);
          cors.set('X-StreamGrid-Direct-Url', currentUrl.toString());
          return new Response(
            JSON.stringify({
              error: errCode,
              message: hasUnderscoreHost
                ? 'O servidor de mídia redirecionou para um subdomínio HTTP com "_" (underscore), rejeitado pelo Cloudflare Workers (RFC 1123).'
                : 'O servidor de mídia redirecionou o vídeo para um endereço IP HTTP direto, que o Cloudflare Workers bloqueia (Error 1003).',
              directUrl: currentUrl.toString(),
            }),
            { status: 502, headers: cors }
          );
        }

        upstream = await fetch(currentUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          redirect: 'manual',
        });

        if ([301, 302, 303, 307, 308].includes(upstream.status)) {
          const loc = upstream.headers.get('Location');
          if (!loc) break;
          currentUrl = new URL(loc, currentUrl);
          hops++;
          continue;
        }

        break;
      }

      if (!upstream) {
        cors.set('Content-Type', 'application/json; charset=utf-8');
        return new Response(JSON.stringify({ error: 'No upstream response' }), { status: 502, headers: cors });
      }

      if (upstream.status === 530) {
        cors.set('Content-Type', 'application/json; charset=utf-8');
        cors.set('X-StreamGrid-Error', 'cloudflare_origin_530');
        cors.set('X-StreamGrid-Direct-Url', currentUrl.toString());
        return new Response(
          JSON.stringify({
            error: 'cloudflare_origin_530',
            message: 'A Cloudflare bloqueou a origem do stream (HTTP 530 / IP direto ou porta restrita).',
            directUrl: currentUrl.toString(),
          }),
          { status: 502, headers: cors }
        );
      }

      const finalUrl = currentUrl.toString();
      const contentType = inferContentType(finalUrl, upstream.headers.get('Content-Type'));
      const contentLength = Number(upstream.headers.get('Content-Length') || '0');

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

      const outHeaders = buildCorsHeaders(origin);
      outHeaders.set('Content-Type', contentType);
      outHeaders.set('X-StreamGrid-Direct-Url', finalUrl);
      const passthroughHeaders = [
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
      console.error(JSON.stringify({ message: 'proxy upstream error', host: currentUrl.hostname, error: message }));
      cors.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ error: 'Upstream connection failed', detail: message }), {
        status: 502,
        headers: cors,
      });
    }
  },
};
