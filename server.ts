import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from './functions/_shared/apiRouter.ts';
import { ensureSeeded } from './functions/_shared/authStore.ts';
import { CloudflareEnv } from './functions/_shared/d1Types.ts';
import { ensureWorkspaceSeeded } from './functions/_shared/workspaceStore.ts';
import { createNodeSqliteD1Adapter } from './server/sqliteD1Adapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function initLocalDatabase() {
  const dataDir = path.resolve(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'hokben_rnd.sqlite');
  const openDb = () => {
    const sqlite = new DatabaseSync(dbPath);
    sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const check = sqlite.prepare('PRAGMA quick_check(1)').get() as { quick_check?: string } | undefined;
    if (check?.quick_check && check.quick_check !== 'ok') {
      sqlite.close();
      throw new Error(`SQLite quick_check failed: ${check.quick_check}`);
    }
    return createNodeSqliteD1Adapter(sqlite);
  };

  try {
    return openDb();
  } catch (err) {
    console.warn('[server] Local SQLite database corrupted/mismatched WAL; archiving corrupt copy before rebuild:', err);
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    for (const suffix of ['', '-wal', '-shm']) {
      const src = `${dbPath}${suffix}`;
      try {
        if (fs.existsSync(src)) {
          fs.renameSync(src, `${dbPath}${suffix}.corrupt.${ts}.bak`);
        }
      } catch {
        try {
          fs.rmSync(src, { force: true });
        } catch {
          // Ignore cleanup errors
        }
      }
    }
    return openDb();
  }
}

function buildWebRequestFromExpress(req: express.Request): Request {
  const forwardedProto = (req.header('X-Forwarded-Proto') || '').split(',')[0].trim().toLowerCase();
  const protocol = forwardedProto === 'https' || req.secure ? 'https' : 'http';
  const host = (req.header('X-Forwarded-Host') || req.header('Host') || `localhost:${PORT}`)
    .split(',')[0]
    .trim();
  const fullUrl = `${protocol}://${host}${req.originalUrl}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    const lowerKey = key.toLowerCase();
    // Skip HTTP/2 pseudo-headers if any proxy forwards them
    if (lowerKey.startsWith(':')) continue;
    if (Array.isArray(value)) {
      headers.set(key, value.join(lowerKey === 'cookie' ? '; ' : ', '));
    } else {
      headers.set(key, value);
    }
  }
  if (!headers.has('x-forwarded-for') && req.socket?.remoteAddress) {
    headers.set('x-forwarded-for', req.socket.remoteAddress);
  }

  const method = req.method.toUpperCase();
  const init: RequestInit = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    if (Buffer.isBuffer(req.body) && req.body.length > 0) {
      init.body = new Uint8Array(req.body);
    } else if (typeof req.body === 'string' && req.body.length > 0) {
      init.body = req.body;
    }
  }

  return new Request(fullUrl, init);
}

async function sendWebResponseToExpress(webRes: Response, res: express.Response): Promise<void> {
  res.status(webRes.status);

  const setCookies =
    typeof webRes.headers.getSetCookie === 'function' ? webRes.headers.getSetCookie() : [];
  if (setCookies.length > 0) {
    res.setHeader('Set-Cookie', setCookies);
  }

  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });

  if (webRes.status === 204 || webRes.status === 304) {
    res.end();
    return;
  }

  const arrayBuffer = await webRes.arrayBuffer();
  res.send(Buffer.from(arrayBuffer));
}

async function startServer() {
  const db = initLocalDatabase();
  const envDefaultPassword = process.env.DEFAULT_USER_PASSWORD;
  await ensureSeeded(db, envDefaultPassword);
  await ensureWorkspaceSeeded(db);

  const runtimeEnv: CloudflareEnv = {
    DB: db,
    ALLOWED_ORIGIN: process.env.ALLOWED_ORIGIN,
    DEFAULT_USER_PASSWORD: envDefaultPassword,
    REQUIRE_STRONG_INITIAL_PASSWORD: process.env.REQUIRE_STRONG_INITIAL_PASSWORD,
  };

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    next();
  });

  // Single unified API bridge: delegates ALL /api/* routes to the exact same
  // Web-Standard router used by Cloudflare Workers (functions/_shared/apiRouter.ts).
  app.use('/api', express.raw({ type: '*/*', limit: '4mb' }));
  app.use('/api', async (req, res) => {
    try {
      const webReq = buildWebRequestFromExpress(req);
      const webRes = await handleApiRequest(webReq, runtimeEnv);
      await sendWebResponseToExpress(webRes, res);
    } catch (err) {
      console.error('[server] Unified API bridge error:', req.originalUrl, err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Terjadi kesalahan pada server. Silakan coba lagi.' });
      }
    }
  });

  // Handle oversized /api payloads (HTTP 413) cleanly
  app.use(
    '/api',
    (
      err: { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({ error: 'Ukuran payload melebihi batas maksimal 4 MB.' });
        return;
      }
      next(err);
    }
  );

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const disableHmrWs = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: disableHmrWs
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code
                    .replace(
                      'transport.connect(createHMRHandler(handleMessage));',
                      '/* HMR WebSocket disabled via DISABLE_HMR=true */'
                    )
                    .replace(
                      'throw new Error("send was called before connect");',
                      'return;'
                    );
                }
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        allowedHosts: ['.run.app'],
        ws: disableHmrWs ? false : undefined,
        hmr: disableHmrWs ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HokBen R&D Synergy server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
