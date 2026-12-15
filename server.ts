import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, 'dist');
const INDEX_HTML = path.join(DIST_DIR, 'index.html');

function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  return inline ? inline.slice(prefix.length) : undefined;
}

const isProduction =
  process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const PORT = Number(readCliArg('--port') || process.env.PORT || 3000);
const HOST = readCliArg('--host') || process.env.HOST || '0.0.0.0';

async function startWebServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  // Strict minimal request size limit: this server NEVER accepts user media uploads
  // or executes video/audio processing. 100% of heavy compute runs in the user's browser.
  app.use(express.json({ limit: '16kb' }));

  // Lightweight security & privacy headers (iframe-safe for preview & embeds)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Lightweight health endpoint for cloud load balancers / VPS / Docker monitors
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      processingMode: 'client-side-only',
      serverMediaProcessing: false,
    });
  });

  // Block any unexpected API write/upload calls so the server stays 100% static & zero-load
  app.all('/api/*', (_req, res) => {
    res.status(404).json({
      error: 'Not found. All media processing runs locally in the browser.',
    });
  });

  let viteServer: { close: () => Promise<void> } | null = null;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    if (!fs.existsSync(INDEX_HTML)) {
      throw new Error('Build output missing at dist/index.html. Run "npm run build" first.');
    }

    // Immutable long-term cache for Vite content-hashed assets (near-zero repeat server load)
    app.use(
      '/assets',
      express.static(path.join(DIST_DIR, 'assets'), {
        immutable: true,
        maxAge: '1y',
        etag: true,
        fallthrough: false,
      })
    );

    // Other static files inside dist/ (icons, manifest, copied src/assets)
    app.use(
      express.static(DIST_DIR, {
        index: false,
        maxAge: '1h',
        etag: true,
      })
    );

    // SPA fallback strictly confined to dist/index.html
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(INDEX_HTML);
    });
  }

  const server = http.createServer(app);
  server.listen(PORT, HOST, () => {
    const modeLabel = isProduction ? 'production static web server' : 'dev server';
    console.log(
      `Photo Audio Spectrum Visualizer (${modeLabel}) running at http://${HOST}:${PORT}`
    );
  });

  const shutdown = async () => {
    server.close();
    if (viteServer) {
      await viteServer.close().catch(() => {});
    }
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

startWebServer().catch((err) => {
  console.error('Failed to start web server:', err);
  process.exit(1);
});
