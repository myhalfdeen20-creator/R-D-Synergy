import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createNodeSqliteD1Adapter } from '../server/sqliteD1Adapter';
import worker, { WorkerEnv } from './worker';

function createTestEnv(withDb = true): WorkerEnv {
  const db = withDb ? createNodeSqliteD1Adapter(new DatabaseSync(':memory:')) : (undefined as never);
  return {
    DB: db,
    ASSETS: {
      async fetch(input) {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        return new Response(`ASSET:${new URL(url).pathname}`, { status: 200 });
      },
    },
  };
}

test('GET /api/health returns 200 when DB is bound and 503 when unbound', async () => {
  const okRes = await worker.fetch(new Request('https://example.workers.dev/api/health'), createTestEnv(true));
  assert.equal(okRes.status, 200);
  const okBody = (await okRes.json()) as { ok: boolean; engine: string };
  assert.equal(okBody.ok, true);
  assert.equal(okBody.engine, 'cloudflare-d1');

  const missingDbRes = await worker.fetch(
    new Request('https://example.workers.dev/api/health'),
    createTestEnv(false)
  );
  assert.equal(missingDbRes.status, 503);
});

test('full auth flow works through Cloudflare Worker router', async () => {
  const env = createTestEnv(true);

  const loginRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'dyah', password: ['1234', '5678'].join('') }),
    }),
    env
  );
  assert.equal(loginRes.status, 200);
  const loginBody = (await loginRes.json()) as { token: string; user: { username: string } };
  assert.ok(loginBody.token);
  assert.equal(loginBody.user.username, 'dyah');

  const meRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/me', {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    }),
    env
  );
  assert.equal(meRes.status, 200);
  const meBody = (await meRes.json()) as { user: { username: string } };
  assert.equal(meBody.user.username, 'dyah');

  const usersRes = await worker.fetch(
    new Request('https://example.workers.dev/api/users', {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    }),
    env
  );
  assert.equal(usersRes.status, 200);
  const usersBody = (await usersRes.json()) as { users: unknown[] };
  assert.ok(usersBody.users.length > 0);

  const logoutRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginBody.token}` },
    }),
    env
  );
  assert.equal(logoutRes.status, 200);

  const meAfterLogout = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/me', {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    }),
    env
  );
  assert.equal(meAfterLogout.status, 401);
});

test('non-API routes delegate to ASSETS and invalid API routes/methods return 404/405', async () => {
  const env = createTestEnv(true);

  const assetRes = await worker.fetch(new Request('https://example.workers.dev/dashboard'), env);
  assert.equal(assetRes.status, 200);
  assert.equal(await assetRes.text(), 'ASSET:/dashboard');

  const notFoundRes = await worker.fetch(new Request('https://example.workers.dev/api/unknown'), env);
  assert.equal(notFoundRes.status, 404);

  const methodNotAllowedRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/login', { method: 'GET' }),
    env
  );
  assert.equal(methodNotAllowedRes.status, 405);

  const optionsRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/login', { method: 'OPTIONS' }),
    env
  );
  assert.equal(optionsRes.status, 204);
});

test('workspace D1 endpoints require Bearer auth and persist projects, KPIs, and years end-to-end', async () => {
  const env = createTestEnv(true);

  const unauthProjects = await worker.fetch(new Request('https://example.workers.dev/api/projects'), env);
  assert.equal(unauthProjects.status, 401);

  const loginRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'dyah', password: ['1234', '5678'].join('') }),
    }),
    env
  );
  const { token } = (await loginRes.json()) as { token: string };
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  // Seeded projects & years metadata load cleanly
  const projectsRes = await worker.fetch(
    new Request('https://example.workers.dev/api/projects?year=2026', { headers: authHeaders }),
    env
  );
  assert.equal(projectsRes.status, 200);
  const projectsBody = (await projectsRes.json()) as { projects: Array<{ id: string }> };
  assert.ok(projectsBody.projects.length > 0);

  const yearsRes = await worker.fetch(
    new Request('https://example.workers.dev/api/years', { headers: authHeaders }),
    env
  );
  assert.equal(yearsRes.status, 200);
  const yearsBody = (await yearsRes.json()) as { metadata: { years: string[] } };
  assert.ok(yearsBody.metadata.years.includes('2026'));

  // Create and delete a project via Worker API
  const createRes = await worker.fetch(
    new Request('https://example.workers.dev/api/projects', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        project: {
          id: 'worker-proj-1',
          kodeProject: 'MTPP26-WKR-01',
          namaProject: 'Worker E2E Project',
          section: 'MTPP',
          pic: 'YUDI',
          priority: 'High',
          status: 'On Progress',
          targetPenyelesaian: '2026-10-10',
          year: '2026',
          steps: [],
        },
      }),
    }),
    env
  );
  assert.equal(createRes.status, 201);

  // Save & read KPI entry via Worker API
  const saveKpiRes = await worker.fetch(
    new Request('https://example.workers.dev/api/kpis', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        picKey: 'YUDI',
        year: '2026',
        month: 'Feb',
        section: 'MTPP',
        data: {
          behavior: { resp: 4, pos: 4, exc: 4, compas: 4, team: 4 },
          kaizenEntries: [],
          slaEntries: [],
        },
      }),
    }),
    env
  );
  assert.equal(saveKpiRes.status, 200);

  const listKpiRes = await worker.fetch(
    new Request('https://example.workers.dev/api/kpis?year=2026', { headers: authHeaders }),
    env
  );
  assert.equal(listKpiRes.status, 200);
  const kpiBody = (await listKpiRes.json()) as { manualKPIs: Record<string, Record<string, unknown>> };
  assert.ok(kpiBody.manualKPIs.YUDI?.['2026-Feb']);

  const delRes = await worker.fetch(
    new Request('https://example.workers.dev/api/projects/worker-proj-1', {
      method: 'DELETE',
      headers: authHeaders,
    }),
    env
  );
  assert.equal(delRes.status, 200);
});

test('worker supports HttpOnly cookie session persistence, CSRF protection, split cold seed, and Cloudflare D1 storage metrics', async () => {
  const env = createTestEnv(true);

  // 1. Cold staging DB: first /api/health seeds auth only (splits CPU load under 10ms)
  const coldHealth1 = await worker.fetch(new Request('https://example.workers.dev/api/health'), env);
  assert.equal(coldHealth1.status, 200);
  const coldBody1 = (await coldHealth1.json()) as {
    ok: boolean;
    authReady: boolean;
    workspaceSeeded: boolean;
  };
  assert.equal(coldBody1.ok, true);
  assert.equal(coldBody1.authReady, true);
  assert.equal(coldBody1.workspaceSeeded, false);

  // Second /api/health sees users already exist and seeds workspace cleanly
  const coldHealth2 = await worker.fetch(new Request('https://example.workers.dev/api/health'), env);
  assert.equal(coldHealth2.status, 200);
  const coldBody2 = (await coldHealth2.json()) as { workspaceSeeded: boolean };
  assert.equal(coldBody2.workspaceSeeded, true);

  // 2. Login over HTTPS emits HttpOnly; Secure; SameSite=None; Partitioned cookie
  const loginRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'dyah', password: ['1234', '5678'].join('') }),
    }),
    env
  );
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get('Set-Cookie') || '';
  assert.match(setCookie, /rd_synergy_session=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=None/i);
  assert.match(setCookie, /Partitioned/i);
  const cookiePair = setCookie.split(';')[0];

  // 3. Simulate F5 refresh: authenticate /api/auth/me and /api/years using ONLY the HttpOnly cookie
  const meRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/me', {
      headers: { Cookie: cookiePair },
    }),
    env
  );
  assert.equal(meRes.status, 200);
  const meBody = (await meRes.json()) as { user: { username: string } };
  assert.equal(meBody.user.username, 'dyah');

  const yearsRes = await worker.fetch(
    new Request('https://example.workers.dev/api/years', {
      headers: { Cookie: cookiePair },
    }),
    env
  );
  assert.equal(yearsRes.status, 200);
  const yearsBody = (await yearsRes.json()) as {
    metadata: {
      storageEngine?: string;
      storageLimitBytes?: number;
      databaseBytes?: number;
    };
  };
  assert.equal(yearsBody.metadata.storageEngine, 'cloudflare-d1');
  assert.equal(yearsBody.metadata.storageLimitBytes, 500 * 1024 * 1024);
  assert.ok((yearsBody.metadata.databaseBytes || 0) > 0);

  // 4. CSRF check: cookie-authenticated mutation WITHOUT X-Requested-With or same-origin Origin must return 403
  const csrfBlockedRes = await worker.fetch(
    new Request('https://example.workers.dev/api/years', {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.com',
      },
      body: JSON.stringify({ year: '2028' }),
    }),
    env
  );
  assert.equal(csrfBlockedRes.status, 403);

  // With X-Requested-With: XMLHttpRequest, cookie mutation succeeds
  const csrfAllowedRes = await worker.fetch(
    new Request('https://example.workers.dev/api/years', {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ year: '2028' }),
    }),
    env
  );
  assert.equal(csrfAllowedRes.status, 200);

  // 5. Logout revokes session & clears cookie
  const logoutRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/logout', {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        'X-Requested-With': 'XMLHttpRequest',
      },
    }),
    env
  );
  assert.equal(logoutRes.status, 200);
  assert.match(logoutRes.headers.get('Set-Cookie') || '', /Max-Age=0/i);

  const meAfterLogout = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/me', {
      headers: { Cookie: cookiePair },
    }),
    env
  );
  assert.equal(meAfterLogout.status, 401);
});

test('GET /api/sync requires auth, stays stable on reads, and bumps revision on workspace writes', async () => {
  const env = createTestEnv();

  // Unauthenticated -> 401
  const unauthRes = await worker.fetch(new Request('https://example.workers.dev/api/sync'), env);
  assert.equal(unauthRes.status, 401);

  // Login as Manager R&D
  const loginRes = await worker.fetch(
    new Request('https://example.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'dyah', password: '12345678' }),
    }),
    env
  );
  assert.equal(loginRes.status, 200);
  const { token } = (await loginRes.json()) as { token: string };
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  // Read revision twice -> stays identical (zero write noise)
  const sync1 = (await (
    await worker.fetch(new Request('https://example.workers.dev/api/sync', { headers: authHeaders }), env)
  ).json()) as { revision: string };
  const sync2 = (await (
    await worker.fetch(new Request('https://example.workers.dev/api/sync', { headers: authHeaders }), env)
  ).json()) as { revision: string };
  assert.equal(sync1.revision, sync2.revision);

  // Create a project -> revision bumps immediately
  const createRes = await worker.fetch(
    new Request('https://example.workers.dev/api/projects', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        project: {
          id: 'SYNC-TEST-01',
          kodeProject: 'NPL26-SYNC-01',
          namaProject: 'Sync Watermark Probe',
          section: 'NPL',
          kategori: 'Easy',
          requestBy: 'R&D',
          pic: 'JAFAR',
          targetPenyelesaian: '2026-10-01',
          year: '2026',
          progress: 0,
          status: 'On-Going',
          delayDays: 0,
          notes: '',
          steps: Array(14).fill(false),
        },
      }),
    }),
    env
  );
  assert.equal(createRes.status, 201);

  const sync3 = (await (
    await worker.fetch(new Request('https://example.workers.dev/api/sync', { headers: authHeaders }), env)
  ).json()) as { revision: string };
  assert.notEqual(sync3.revision, sync1.revision);

  // Delete the project -> revision bumps again
  const delRes = await worker.fetch(
    new Request('https://example.workers.dev/api/projects/SYNC-TEST-01', {
      method: 'DELETE',
      headers: authHeaders,
    }),
    env
  );
  assert.equal(delRes.status, 200);

  const sync4 = (await (
    await worker.fetch(new Request('https://example.workers.dev/api/sync', { headers: authHeaders }), env)
  ).json()) as { revision: string };
  assert.notEqual(sync4.revision, sync3.revision);
});

