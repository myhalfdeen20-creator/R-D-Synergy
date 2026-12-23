import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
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
import {
  addWorkspaceCustomYear,
  checkDuplicateWorkspaceProjectCode,
  createWorkspaceProject,
  deleteWorkspaceProject,
  deleteWorkspaceYear,
  ensureWorkspaceSeeded,
  getAdminSystemStatus,
  getWorkspaceBootstrap,
  getWorkspacePicProjectCounts,
  getWorkspaceSyncRevision,
  getWorkspaceYearsMetadata,
  handoverWorkspaceActiveProjects,
  importWorkspaceIPP,
  importWorkspaceProjects,
  listWorkspaceActivityLogs,
  listWorkspaceKPIs,
  listWorkspaceProjects,
  recordWaReminderAck,
  recordWorkspaceBackupHistory,
  restoreWorkspaceYearlyBackup,
  saveWorkspaceEmployeeMonthKPI,
  updateWorkspaceProject,
} from './functions/_shared/workspaceStore.ts';
import { createNodeSqliteD1Adapter } from './server/sqliteD1Adapter.ts';
import { Section } from './src/types.ts';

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

const SESSION_COOKIE_NAME = 'rd_synergy_session';
const TOKEN_PATTERN = /^[A-Za-z0-9._~+/-]+=*$/;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function parseExpressCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawVal);
    } catch {
      cookies[name] = rawVal;
    }
  }
  return cookies;
}

function extractAuthTokenWithSource(req: express.Request): {
  token: string | null;
  source: 'bearer' | 'cookie' | 'none';
} {
  const header = req.header('Authorization') || '';
  const match = header.match(/^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/i);
  if (match) {
    return { token: match[1], source: 'bearer' };
  }
  const cookies = parseExpressCookies(req.header('Cookie'));
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && TOKEN_PATTERN.test(cookieToken)) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: 'none' };
}

function extractBearerToken(req: express.Request): string | null {
  return extractAuthTokenWithSource(req).token;
}

function isExpressSecure(req: express.Request): boolean {
  const forwardedProto = (req.header('X-Forwarded-Proto') || '').toLowerCase();
  if (forwardedProto.split(',').some((p) => p.trim() === 'https')) {
    return true;
  }
  return Boolean(req.secure);
}

function buildExpressSessionCookie(
  req: express.Request,
  token: string,
  maxAgeSeconds = 12 * 60 * 60
): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  if (isExpressSecure(req)) {
    return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${safeMaxAge}; SameSite=None; Secure; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${safeMaxAge}; SameSite=Lax`;
}

function buildExpressClearSessionCookie(req: express.Request): string {
  if (isExpressSecure(req)) {
    return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`;
}

function verifyExpressCookieCsrf(req: express.Request): boolean {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) return true;
  const { source } = extractAuthTokenWithSource(req);
  if (source !== 'cookie') return true;
  if ((req.header('X-Requested-With') || '').trim() === 'XMLHttpRequest') {
    return true;
  }
  const origin = (req.header('Origin') || '').trim();
  if (!origin) return false;
  if (process.env.ALLOWED_ORIGIN) {
    const allowed = process.env.ALLOWED_ORIGIN.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.includes(origin)) return true;
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (req.header('X-Forwarded-Host') || req.header('Host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(originHost && expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function extractClientIp(req: express.Request): string {
  const forwarded = req.header('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return (req.socket?.remoteAddress || 'local').slice(0, 64);
}

function applySecurityHeaders(req: express.Request, res: express.Response, next: express.NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.header('Origin');
  if (origin && process.env.ALLOWED_ORIGIN) {
    const allowed = process.env.ALLOWED_ORIGIN.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.path !== '/auth/login' && !verifyExpressCookieCsrf(req)) {
    res.status(403).json({ error: 'Permintaan ditolak demi keamanan sesi.' });
    return;
  }

  next();
}

async function startServer() {
  const db = initLocalDatabase();
  const envDefaultPassword = process.env.DEFAULT_USER_PASSWORD;
  await ensureSeeded(db, envDefaultPassword);
  await ensureWorkspaceSeeded(db);

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use('/api', applySecurityHeaders, express.json({ limit: '4mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      const probe = await db.prepare('SELECT 1 AS ok').first<{ ok: number }>();
      if (!probe || probe.ok !== 1) {
        res.status(503).json({ ok: false, error: 'Database tidak tersedia.' });
        return;
      }
      res.json({ ok: true, engine: 'sqlite-d1-compat', authReady: true, workspaceSeeded: true });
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
      const maxAgeSeconds = Math.max(
        60,
        Math.floor((result.data.expiresAt - Date.now()) / 1000)
      );
      res.setHeader('Set-Cookie', buildExpressSessionCookie(req, result.data.token, maxAgeSeconds));
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi akun.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const isOptional = req.query.optional === '1';
      const { token, source } = extractAuthTokenWithSource(req);
      const session = await getAuthenticatedUser(db, token, envDefaultPassword);
      if (!session) {
        if (source === 'cookie') {
          res.setHeader('Set-Cookie', buildExpressClearSessionCookie(req));
        }
        if (isOptional) {
          res.status(200).json({ authenticated: false, user: null });
          return;
        }
        res.status(401).json({ error: 'Sesi login tidak valid.' });
        return;
      }
      res.status(200).json({ authenticated: true, user: session.user });
    } catch {
      res.status(500).json({ error: 'Gagal memeriksa sesi pengguna.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      await revokeSession(db, extractBearerToken(req));
      res.setHeader('Set-Cookie', buildExpressClearSessionCookie(req));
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

  // --- Workspace Data Routes (Projects, KPI & Support, Years, Import, Backup, Handover) ---

  app.get('/api/projects', async (req, res) => {
    try {
      const bearerToken = extractBearerToken(req);
      if (req.query.checkDuplicate === '1') {
        const result = await checkDuplicateWorkspaceProjectCode(db, {
          bearerToken,
          kodeProject: String(req.query.kode || ''),
          section: String(req.query.section || 'All') as Section,
          year: String(req.query.year || ''),
          excludeId: req.query.excludeId ? String(req.query.excludeId) : undefined,
          envDefaultPassword,
        });
        if (!result.ok || !result.data) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        res.status(200).json(result.data);
        return;
      }

      if (req.query.picCounts === '1') {
        const result = await getWorkspacePicProjectCounts(db, {
          bearerToken,
          picKey: req.query.picKey ? String(req.query.picKey) : undefined,
          envDefaultPassword,
        });
        if (!result.ok || !result.data) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        res.status(200).json(result.data);
        return;
      }

      const result = await listWorkspaceProjects(db, {
        bearerToken,
        year: req.query.year ? String(req.query.year) : undefined,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memuat daftar proyek.' });
    }
  });

  app.post('/api/projects', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await createWorkspaceProject(db, {
        bearerToken: extractBearerToken(req),
        project: body.project ?? body,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(result.status).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat membuat proyek.' });
    }
  });

  app.post('/api/projects/import', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await importWorkspaceProjects(db, {
        bearerToken: extractBearerToken(req),
        projects: body.projects,
        mode: body.mode,
        section: body.section,
        year: body.year,
        linkToExistingMap: body.linkToExistingMap,
        deleteExistingIds: body.deleteExistingIds,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat mengimpor proyek.' });
    }
  });

  app.post('/api/projects/handover', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await handoverWorkspaceActiveProjects(db, {
        bearerToken: extractBearerToken(req),
        fromPicKey: body.fromPicKey,
        toPicKey: body.toPicKey,
        reason: body.reason,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat handover proyek.' });
    }
  });

  app.put('/api/projects/:id', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await updateWorkspaceProject(db, {
        bearerToken: extractBearerToken(req),
        projectId: req.params.id,
        project: body.project ?? body,
        expectedUpdatedAt:
          typeof body.expectedUpdatedAt === 'string' ? body.expectedUpdatedAt : undefined,
        forceOverwrite: Boolean(body.forceOverwrite),
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({
          error: result.error,
          ...(result.conflictCode ? { code: result.conflictCode } : {}),
          ...(result.serverProject ? { serverProject: result.serverProject } : {}),
        });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memperbarui proyek.' });
    }
  });

  app.delete('/api/projects/:id', async (req, res) => {
    try {
      const result = await deleteWorkspaceProject(db, {
        bearerToken: extractBearerToken(req),
        projectId: req.params.id,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat menghapus proyek.' });
    }
  });

  app.get('/api/kpis', async (req, res) => {
    try {
      const rawEmpKeys = req.query.employeeKeys ? String(req.query.employeeKeys) : '';
      const employeeKeys = rawEmpKeys
        ? rawEmpKeys
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean)
        : undefined;
      const result = await listWorkspaceKPIs(db, {
        bearerToken: extractBearerToken(req),
        year: req.query.year ? String(req.query.year) : undefined,
        section: req.query.section ? (String(req.query.section) as Section) : undefined,
        employeeKeys,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memuat data KPI.' });
    }
  });

  app.put('/api/kpis', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await saveWorkspaceEmployeeMonthKPI(db, {
        bearerToken: extractBearerToken(req),
        picKey: body.picKey,
        year: body.year,
        month: body.month,
        data: body.data,
        section: body.section,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan data KPI.' });
    }
  });

  app.post('/api/kpis/import-ipp', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await importWorkspaceIPP(db, {
        bearerToken: extractBearerToken(req),
        picKey: body.picKey,
        year: body.year,
        section: body.section,
        projects: body.projects,
        months: body.months,
        preserveExistingBehavior: body.preserveExistingBehavior,
        sourceFileName: body.sourceFileName,
        importScope: body.importScope,
        projectSyncMode: body.projectSyncMode,
        selectedHubSyncProjects: body.selectedHubSyncProjects,
        hubLinkMap: body.hubLinkMap,
        removeHubProjectIds: body.removeHubProjectIds,
        excludeHubProjectIds: body.excludeHubProjectIds,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat mengimpor data IPP.' });
    }
  });

  app.get('/api/years', async (req, res) => {
    try {
      const result = await getWorkspaceYearsMetadata(db, {
        bearerToken: extractBearerToken(req),
        light: req.query.light === '1',
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memuat metadata tahun.' });
    }
  });

  app.post('/api/years', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await addWorkspaceCustomYear(db, {
        bearerToken: extractBearerToken(req),
        year: body.year,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat menambah tahun.' });
    }
  });

  app.delete('/api/years/:year', async (req, res) => {
    try {
      const result = await deleteWorkspaceYear(db, {
        bearerToken: extractBearerToken(req),
        year: req.params.year,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat menghapus data tahun.' });
    }
  });

  app.post('/api/backup/restore', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await restoreWorkspaceYearlyBackup(db, {
        bearerToken: extractBearerToken(req),
        payload: body.payload,
        mode: body.mode,
        options: body.options,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memulihkan backup.' });
    }
  });

  app.post('/api/backup/record', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await recordWorkspaceBackupHistory(db, {
        bearerToken: extractBearerToken(req),
        year: body.year,
        availableYears: body.availableYears,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat mencatat riwayat backup.' });
    }
  });

  app.get('/api/bootstrap', async (req, res) => {
    try {
      const isOptional = req.query.optional === '1';
      const { token, source } = extractAuthTokenWithSource(req);
      const result = await getWorkspaceBootstrap(db, {
        bearerToken: token,
        year: typeof req.query.year === 'string' ? req.query.year : undefined,
        optional: isOptional,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        if (result.status === 401 && source === 'cookie') {
          res.setHeader('Set-Cookie', buildExpressClearSessionCookie(req));
        }
        res.status(result.status).json({ error: result.error });
        return;
      }
      if (!result.data.authenticated && source === 'cookie') {
        res.setHeader('Set-Cookie', buildExpressClearSessionCookie(req));
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memuat data awal aplikasi.' });
    }
  });

  app.get('/api/sync', async (req, res) => {
    try {
      const result = await getWorkspaceSyncRevision(db, {
        bearerToken: extractBearerToken(req),
        year: typeof req.query.year === 'string' ? req.query.year : undefined,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memeriksa sinkronisasi.' });
    }
  });

  app.get('/api/activity', async (req, res) => {
    try {
      const limit = Number(req.query.limit || '30');
      const result = await listWorkspaceActivityLogs(db, {
        bearerToken: extractBearerToken(req),
        limit: Number.isFinite(limit) ? limit : 30,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memuat log aktivitas.' });
    }
  });

  app.get('/api/system/status', async (req, res) => {
    try {
      const result = await getAdminSystemStatus(db, {
        bearerToken: extractBearerToken(req),
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memeriksa status sistem.' });
    }
  });

  app.post('/api/system/wa-reminder/ack', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await recordWaReminderAck(db, {
        bearerToken: extractBearerToken(req),
        weekKey: body.weekKey,
        note: body.note,
        envDefaultPassword,
      });
      if (!result.ok || !result.data) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json(result.data);
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat mencatat pengiriman pengingat WA.' });
    }
  });

  app.all('/api/{*splat}', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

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
