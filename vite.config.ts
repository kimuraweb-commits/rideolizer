import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const PALYA_SVG_ROOT = path.resolve(__dirname, 'palya-svg');

function palyaSvgManifest() {
  const items: { id: string; file: string }[] = [];
  if (!fs.existsSync(PALYA_SVG_ROOT)) return items;
  for (const section of fs.readdirSync(PALYA_SVG_ROOT)) {
    const dir = path.join(PALYA_SVG_ROOT, section);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.svg')) continue;
      items.push({ id: name.slice(0, -4), file: `${section}/${name}` });
    }
  }
  items.sort((a, b) => a.id.localeCompare(b.id));
  return items;
}

function servePalyaSvg(): Plugin {
  const sendFile = (res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b?: string | Buffer) => void }, file: string, type: string) => {
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.end(fs.readFileSync(file));
  };
  return {
    name: 'serve-palya-svg',
    configureServer(server) {
      server.middlewares.use('/palya-svg', (req, res, next) => {
        const raw = decodeURIComponent((req.url || '/').split('?')[0]);
        if (raw === '/manifest.json' || raw === 'manifest.json') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(palyaSvgManifest()));
          return;
        }
        const rel = raw.replace(/^\/+/, '');
        const file = path.resolve(PALYA_SVG_ROOT, rel);
        if (!file.startsWith(PALYA_SVG_ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          next();
          return;
        }
        sendFile(res, file, file.endsWith('.svg') ? 'image/svg+xml; charset=utf-8' : 'application/octet-stream');
      });
    },
    closeBundle() {
      const dest = path.resolve(__dirname, 'dist', 'palya-svg');
      fs.rmSync(dest, { recursive: true, force: true });
      fs.cpSync(PALYA_SVG_ROOT, dest, { recursive: true });
      fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(palyaSvgManifest()));
    },
  };
}

function saveCourseLayout(): Plugin {
  const file = path.resolve(__dirname, 'public', 'course-layout.json');
  return {
    name: 'save-course-layout',
    configureServer(server) {
      server.middlewares.use('/course-layout', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        req.on('end', () => {
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
            fs.writeFileSync(file, `${JSON.stringify(parsed, null, 2)}\n`);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true }));
          } catch {
            res.statusCode = 400;
            res.end('A pályaméret fájl nem menthető.');
          }
        });
      });
    },
  };
}

export default defineConfig(() => {
    return {
      server: {
        port: 5174,
        host: '0.0.0.0',
        proxy: {
          '/api': {
            target: 'http://localhost:3002',
            changeOrigin: true,
            secure: false,
            ws: true,
            configure: (proxy, _options) => {
              proxy.on('error', (err, _req, res) => {
                console.error('Proxy error:', err.message);
                const resObj = res as { headersSent?: boolean; status?: (code: number) => { json: (o: object) => void } } | undefined;
                if (resObj && typeof resObj.status === 'function' && !resObj.headersSent) {
                  resObj.status(500).json({ error: 'API server connection failed' });
                }
              });
              proxy.on('proxyReq', (proxyReq, req, _res) => {
                console.log(`[Proxy] ${req.method} ${req.url} -> http://localhost:3002${req.url}`);
              });
            },
          },
        },
      },
      plugins: [react(), servePalyaSvg(), saveCourseLayout()],
      define: {
        'global': 'globalThis',
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
          'buffer': 'buffer',
        }
      },
      optimizeDeps: {
        include: ['buffer', 'three'],
      },
      build: {
        commonjsOptions: {
          transformMixedEsModules: true,
        },
      },
    };
});
