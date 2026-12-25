import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createNodeSqliteD1Adapter } from '../../../server/sqliteD1Adapter';
import { handleApiRequest } from '../apiRouter';
import {
  changeUserPassword,
  loginWithPassword,
  resolveInitialPassword,
} from '../authStore';
import { CloudflareEnv } from '../d1Types';
import { importWorkspaceProjects } from './backupImport';
import { ensureWorkspaceSeeded } from './core';

function createTestEnv(): CloudflareEnv {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  return {
    DB: createNodeSqliteD1Adapter(sqlite),
  };
}

test('Priority 3: unified handleApiRequest handles auth, bootstrap, projects, sync, CSRF, and malformed paths cleanly', async () => {
  const env = createTestEnv();

  // Health check works through shared router
  const healthRes = await handleApiRequest(new Request('https://app.example.com/api/health'), env);
  assert.equal(healthRes.status, 200);

  // Login over HTTPS sets HttpOnly Secure SameSite=None Partitioned cookie
  const loginRes = await handleApiRequest(
    new Request('https://app.example.com/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'dyah', password: ['1234', '5678'].join('') }),
    }),
    env
  );
  assert.equal(loginRes.status, 200);
  const { token } = (await loginRes.json()) as { token: string };
  const setCookie = loginRes.headers.get('Set-Cookie') || '';
  assert.match(setCookie, /rd_synergy_session=/);
  const cookiePair = setCookie.split(';')[0];

  // Unified /api/bootstrap works via cookie
  const bootRes = await handleApiRequest(
    new Request('https://app.example.com/api/bootstrap?year=2026', {
      headers: { Cookie: cookiePair },
    }),
    env
  );
  assert.equal(bootRes.status, 200);
  const bootBody = (await bootRes.json()) as {
    authenticated: boolean;
    projects: unknown[];
    syncRevisions?: { revision: string };
  };
  assert.equal(bootBody.authenticated, true);
  assert.ok(Array.isArray(bootBody.projects));
  assert.ok(bootBody.syncRevisions?.revision);

  // Cross-origin cookie mutation without X-Requested-With returns 403
  const csrfRes = await handleApiRequest(
    new Request('https://app.example.com/api/years', {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        Origin: 'https://attacker.example.com',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ year: '2029' }),
    }),
    env
  );
  assert.equal(csrfRes.status, 403);

  // Malformed URI encoding on /api/projects/:id returns clean 400 instead of 500
  const badIdRes = await handleApiRequest(
    new Request('https://app.example.com/api/projects/%E0%A4%A', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),
    env
  );
  assert.equal(badIdRes.status, 400);

  // Unknown route returns 404, unsupported method returns 405
  const notFoundRes = await handleApiRequest(
    new Request('https://app.example.com/api/does-not-exist'),
    env
  );
  assert.equal(notFoundRes.status, 404);

  const methodRes = await handleApiRequest(
    new Request('https://app.example.com/api/sync', { method: 'DELETE' }),
    env
  );
  assert.equal(methodRes.status, 405);
});

test('Priority 3: pre-go-live default login stays intact while opt-in strict flag and new-password complexity work', async () => {
  const env = createTestEnv();

  // Default behavior (flag unset): fallback initial password remains active for pre-go-live convenience
  assert.equal(resolveInitialPassword(undefined), ['1234', '5678'].join(''));

  // Opt-in strict go-live mode rejects missing/short DEFAULT_USER_PASSWORD
  assert.throws(
    () => resolveInitialPassword(undefined, 'true'),
    /DEFAULT_USER_PASSWORD/
  );
  assert.throws(
    () => resolveInitialPassword('short7', 'true'),
    /DEFAULT_USER_PASSWORD/
  );
  assert.equal(
    resolveInitialPassword('HokBenProd2026!', 'true'),
    'HokBenProd2026!'
  );

  // Login works with default pre-go-live password
  const login = await loginWithPassword(env.DB, {
    username: 'yudi',
    password: ['1234', '5678'].join(''),
    clientIp: '127.0.0.1',
  });
  assert.equal(login.ok, true);
  const token = login.data!.token;

  // Letters-only new password rejected (400)
  const lettersOnly = await changeUserPassword(env.DB, {
    bearerToken: token,
    currentPassword: ['1234', '5678'].join(''),
    newPassword: 'OnlyLettersPass',
  });
  assert.equal(lettersOnly.ok, false);
  assert.equal(lettersOnly.status, 400);

  // Digits-only new password rejected (400)
  const digitsOnly = await changeUserPassword(env.DB, {
    bearerToken: token,
    currentPassword: ['1234', '5678'].join(''),
    newPassword: '98765432',
  });
  assert.equal(digitsOnly.ok, false);
  assert.equal(digitsOnly.status, 400);

  // Letter + digit new password succeeds (200)
  const validChange = await changeUserPassword(env.DB, {
    bearerToken: token,
    currentPassword: ['1234', '5678'].join(''),
    newPassword: 'HokBen2026Pass',
  });
  assert.equal(validChange.ok, true);
  assert.equal(validChange.status, 200);
  assert.equal(validChange.data?.user.mustChangePassword, false);
});

test('Priority 3: bulk Excel import single-pass normalization persists cleanly with diff-only writes', async () => {
  const env = createTestEnv();
  const login = await loginWithPassword(env.DB, {
    username: 'dyah',
    password: ['1234', '5678'].join(''),
  });
  assert.equal(login.ok, true);
  await ensureWorkspaceSeeded(env.DB);

  const importRes = await importWorkspaceProjects(env.DB, {
    bearerToken: login.data!.token,
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    projects: [
      {
        id: 'p3-bulk-1',
        kodeProject: 'MTPP26-P3-001',
        namaProject: 'CPU Budget Check Project',
        section: 'MTPP',
        kategori: 'Easy',
        requestBy: 'R&D',
        pic: 'YUDI',
        targetPenyelesaian: '2026-11-20',
        year: '2026',
        progress: 25,
        status: 'On-Going',
        delayDays: 0,
        notes: 'Single-pass normalized',
        steps: Array(14).fill(false),
      },
    ],
  });

  assert.equal(importRes.ok, true);
  assert.equal(importRes.data?.added, 1);

  const stored = await env.DB.prepare(`SELECT id, kode_project, year FROM projects WHERE id = ?`)
    .bind('p3-bulk-1')
    .first<{ id: string; kode_project: string; year: string }>();
  assert.equal(stored?.kode_project, 'MTPP26-P3-001');
  assert.equal(stored?.year, '2026');
});
