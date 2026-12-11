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
