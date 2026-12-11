import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  changeUserPassword,
  ensureSeeded,
  getAuthenticatedUser,
  listUsersDirectory,
  loginWithPassword,
  resetUserPasswordByManager,
  revokeSession,
  syncUsersDirectory,
} from './functions/_shared/authStore.ts';
import { createNodeSqliteD1Adapter } from './server/sqliteD1Adapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function initLocalDatabase() {
  const dataDir = path.resolve(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'hokben_rnd.sqlite');
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return createNodeSqliteD1Adapter(sqlite);
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.header('Authorization') || '';
  const match = header.match(/^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/i);
  return match ? match[1] : null;
}

function extractClientIp(req: express.Request): string {
  const forwarded = req.header('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return (req.socket?.remoteAddress || 'local').slice(0, 64);
}

function applySecurityHeaders(req: express.Request, res: express.Response, next: express.NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const origin = req.header('Origin');
  if (origin && process.env.ALLOWED_ORIGIN) {
    const allowed = process.env.ALLOWED_ORIGIN.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    }
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

async function startServer() {
  const db = initLocalDatabase();
  const envDefaultPassword = process.env.DEFAULT_USER_PASSWORD;
  await ensureSeeded(db, envDefaultPassword);

  const app = express();
  app.disable('x-powered-by');
  app.use('/api', applySecurityHeaders, express.json({ limit: '256kb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await ensureSeeded(db, envDefaultPassword);
      res.json({ ok: true, engine: 'sqlite-d1-compat' });
    } catch {
      res.status(503).json({ ok: false, error: 'Database tidak tersedia.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await loginWithPassword(db, {
        username: body.username,
        password: body.password,
        clientIp: extractClientIp(req),
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error || 'Username atau kata sandi salah.' });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi akun.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const session = await getAuthenticatedUser(db, extractBearerToken(req), envDefaultPassword);
      if (!session) {
        res.status(401).json({ error: 'Sesi login tidak valid.' });
        return;
      }
      res.status(200).json({ user: session.user });
    } catch {
      res.status(500).json({ error: 'Gagal memeriksa sesi pengguna.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      await revokeSession(db, extractBearerToken(req));
      res.status(200).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Gagal mengakhiri sesi.' });
    }
  });

  app.post('/api/auth/change-password', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await changeUserPassword(db, {
        bearerToken: extractBearerToken(req),
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error || 'Gagal mengganti kata sandi.' });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memperbarui kata sandi.' });
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await resetUserPasswordByManager(db, {
        bearerToken: extractBearerToken(req),
        targetUserId: body.userId,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error || 'Gagal mereset kata sandi.' });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat mereset kata sandi.' });
    }
  });

  app.get('/api/users', async (req, res) => {
    try {
      const result = await listUsersDirectory(db, extractBearerToken(req), envDefaultPassword);
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error || 'Gagal memuat daftar akun.' });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat membaca direktori tim.' });
    }
  });

  app.put('/api/users', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await syncUsersDirectory(db, {
        bearerToken: extractBearerToken(req),
        users: body.users,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error || 'Gagal menyimpan direktori akun.' });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan direktori tim.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HokBen R&D Synergy server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
