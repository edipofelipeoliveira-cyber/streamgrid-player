import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { Readable } from 'node:stream';

/**
 * Local Node.js dev proxy (/local-proxy?url=...)
 * Unlike Cloudflare Workers, local Node.js can follow raw IP HTTP redirects & custom ports with zero CORS/Mixed Content blocks.
 */
function localMediaProxyPlugin(): Plugin {
  return {
    name: 'streamgrid-local-media-proxy',
    configureServer(server) {
      server.middlewares.use('/local-proxy', async (req, res) => {
        try {
          const reqUrl = new URL(req.url || '/', 'http://localhost');
          const target = reqUrl.searchParams.get('url');
          if (!target || !/^https?:\/\//i.test(target)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing valid ?url=' }));
            return;
          }

          const headers: Record<string, string> = {
            'User-Agent': 'VLC/3.0.20 LibVLC/3.0.20',
            Accept: (req.headers.accept as string) || '*/*',
          };
          if (req.headers.range) headers.Range = req.headers.range as string;

          const upstream = await fetch(target, {
            method: req.method || 'GET',
            headers,
            redirect: 'follow',
          });

          const finalUrl = upstream.url || target;
          const ct = upstream.headers.get('content-type') || 'application/octet-stream';

          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');

          if (
            upstream.ok &&
            (ct.toLowerCase().includes('mpegurl') || finalUrl.toLowerCase().includes('.m3u8'))
          ) {
            const text = await upstream.text();
            if (text.includes('#EXTM3U')) {
              const hostOrigin = `http://${req.headers.host || 'localhost:5173'}`;
              const wrap = (ref: string) => {
                try {
                  return `${hostOrigin}/local-proxy?url=${encodeURIComponent(new URL(ref.trim(), finalUrl).toString())}`;
                } catch {
                  return ref;
                }
              };
              const rewritten = text
                .split(/\r?\n/)
                .map((line) => {
                  const t = line.trim();
                  if (!t) return line;
                  if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/gi, (_m, u) => `URI="${wrap(u)}"`);
                  return wrap(t);
                })
                .join('\n');
              res.statusCode = upstream.status;
              res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
              res.end(rewritten);
              return;
            }
          }

          res.statusCode = upstream.status;
          for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
            const val = upstream.headers.get(h);
            if (val) res.setHeader(h, val);
          }

          if (upstream.body) {
            Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]).pipe(res);
          } else {
            res.end();
          }
        } catch (err) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Local proxy error' }));
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), localMediaProxyPlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    cssTarget: 'chrome90',
    rollupOptions: {
      output: {
        manualChunks: {
          hls: ['hls.js'],
          mpegts: ['mpegts.js'],
          vendor: ['react', 'react-dom', 'lucide-react'],
        },
      },
    },
  },
});
