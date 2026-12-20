import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  changeUserPassword,
  ensureSeeded,
  getAuthenticatedUser,
  listUsersDirectory,
  loginWithPassword,
  resetUserPasswordByManager,
  revokeSession,
  syncUsersDirectory,
} from './authStore';
import { createNodeSqliteD1Adapter } from '../../server/sqliteD1Adapter';

const DEFAULT_PASS = '12345678';

function createTestDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  return {
    sqlite,
    db: createNodeSqliteD1Adapter(sqlite),
  };
}

test('seeds all 18 HokBen R&D users with 1-word usernames and salted PBKDF2 hashes', async () => {
  const { db, sqlite } = createTestDb();
  await ensureSeeded(db);

  const rows = sqlite
    .prepare('SELECT id, username, full_name, password_hash, password_salt FROM users')
    .all() as Array<{
    id: string;
    username: string;
    full_name: string;
    password_hash: string;
    password_salt: string;
  }>;

  assert.equal(rows.length, 18);
  const dyah = rows.find((r) => r.id === 'dyah-tantri');
  assert.ok(dyah);
  assert.equal(dyah.username, 'dyah');
  assert.notEqual(dyah.password_hash, DEFAULT_PASS);
  assert.ok(dyah.password_hash.length > 20);
  assert.ok(dyah.password_salt.length > 10);

  const rifky = rows.find((r) => r.id === 'rifky-dwi-ananda');
  assert.equal(rifky?.username, 'rifky');

  const melia = rows.find((r) => r.id === 'melia-trirachma');
  assert.equal(melia?.username, 'melia');
});

test('case-insensitive login succeeds, issues verifiable Bearer session, and revokes on logout', async () => {
  const { db } = createTestDb();

  const loginRes = await loginWithPassword(db, {
    username: '  DYAH  ',
    password: DEFAULT_PASS,
    clientIp: '127.0.0.1',
  });
  assert.equal(loginRes.ok, true);
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.data?.token);
  assert.equal(loginRes.data?.user.username, 'dyah');
  assert.equal(loginRes.data?.user.role, 'Manager R&D');
  assert.equal(loginRes.data?.user.mustChangePassword, true);
  assert.equal('password_hash' in (loginRes.data?.user as unknown as Record<string, unknown>), false);

  const verified = await getAuthenticatedUser(db, loginRes.data!.token);
  assert.equal(verified?.user.id, 'dyah-tantri');

  await revokeSession(db, loginRes.data!.token);
  const afterLogout = await getAuthenticatedUser(db, loginRes.data!.token);
  assert.equal(afterLogout, null);
});

test('rejects wrong password with generic message and enforces rate limiting after repeated failures', async () => {
  const { db } = createTestDb();

  for (let i = 0; i < 8; i += 1) {
    const failed = await loginWithPassword(db, {
      username: 'yudi',
      password: 'wrong-password',
      clientIp: '10.0.0.5',
    });
    assert.equal(failed.ok, false);
    assert.equal(failed.status, 401);
    assert.equal(failed.error, 'Username atau kata sandi salah.');
  }

  const locked = await loginWithPassword(db, {
    username: 'yudi',
    password: DEFAULT_PASS,
    clientIp: '10.0.0.5',
  });
  assert.equal(locked.ok, false);
  assert.equal(locked.status, 429);
  assert.match(locked.error || '', /Terlalu banyak percobaan/i);
});

test('changeUserPassword updates hash, clears mustChangePassword, and invalidates old password', async () => {
  const { db } = createTestDb();

  const loginRes = await loginWithPassword(db, {
    username: 'yudi',
    password: DEFAULT_PASS,
    clientIp: '127.0.0.1',
  });
  const token = loginRes.data!.token;

  const wrongCurrent = await changeUserPassword(db, {
    bearerToken: token,
    currentPassword: 'not-the-password',
    newPassword: 'HokBen2026Secure',
  });
  assert.equal(wrongCurrent.ok, false);
  assert.equal(wrongCurrent.status, 401);

  const changed = await changeUserPassword(db, {
    bearerToken: token,
    currentPassword: DEFAULT_PASS,
    newPassword: 'HokBen2026Secure',
  });
  assert.equal(changed.ok, true);
  assert.equal(changed.data?.user.mustChangePassword, false);

  const oldPassLogin = await loginWithPassword(db, {
    username: 'yudi',
    password: DEFAULT_PASS,
    clientIp: '127.0.0.2',
  });
  assert.equal(oldPassLogin.ok, false);

  const newPassLogin = await loginWithPassword(db, {
    username: 'yudi',
    password: 'HokBen2026Secure',
    clientIp: '127.0.0.2',
  });
  assert.equal(newPassLogin.ok, true);
  assert.equal(newPassLogin.data?.user.mustChangePassword, false);
});

test('Manager R&D can add staff, deactivate accounts, and reset passwords while PIC/Staff gets 403', async () => {
  const { db } = createTestDb();

  const staffLogin = await loginWithPassword(db, {
    username: 'naufal',
    password: DEFAULT_PASS,
  });
  const managerLogin = await loginWithPassword(db, {
    username: 'dyah',
    password: DEFAULT_PASS,
  });

  // Staff cannot reset passwords
  const deniedReset = await resetUserPasswordByManager(db, {
    bearerToken: staffLogin.data!.token,
    targetUserId: 'yudi',
  });
  assert.equal(deniedReset.ok, false);
  assert.equal(deniedReset.status, 403);

  // Manager lists directory and adds a new employee with a multi-word name
  const listRes = await listUsersDirectory(db, managerLogin.data!.token);
  assert.equal(listRes.ok, true);
  const currentUsers = listRes.data!.users;

  const syncRes = await syncUsersDirectory(db, {
    bearerToken: managerLogin.data!.token,
    users: [
      ...currentUsers,
      {
        id: 'budi-santoso',
        fullName: 'Budi Santoso Wijaya',
        picKey: 'BUDI',
        role: 'PIC / Staff',
        section: 'MTPP',
        title: 'PIC 3 · MTPP',
        initials: 'BS',
        status: 'active',
      },
    ],
  });
  assert.equal(syncRes.ok, true);
  const budi = syncRes.data!.users.find((u) => u.id === 'budi-santoso');
  assert.equal(budi?.username, 'budi');

  // New user can log in immediately using 1-word username and default password
  const budiLogin = await loginWithPassword(db, {
    username: 'budi',
    password: DEFAULT_PASS,
  });
  assert.equal(budiLogin.ok, true);

  // Manager changes Budi's password via Budi then resets it back to default
  await changeUserPassword(db, {
    bearerToken: budiLogin.data!.token,
    currentPassword: DEFAULT_PASS,
    newPassword: 'BudiCustomPass99',
  });

  const resetRes = await resetUserPasswordByManager(db, {
    bearerToken: managerLogin.data!.token,
    targetUserId: 'budi-santoso',
  });
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.data?.username, 'budi');

  // Old session was revoked by password reset
  assert.equal(await getAuthenticatedUser(db, budiLogin.data!.token), null);

  // Can log in again with default password
  const budiAfterReset = await loginWithPassword(db, {
    username: 'budi',
    password: DEFAULT_PASS,
  });
  assert.equal(budiAfterReset.ok, true);
  assert.equal(budiAfterReset.data?.user.mustChangePassword, true);

  // Manager deactivates Budi -> session revoked & login blocked
  const deactivateRes = await syncUsersDirectory(db, {
    bearerToken: managerLogin.data!.token,
    users: syncRes.data!.users.map((u) =>
      u.id === 'budi-santoso' ? { ...u, status: 'inactive' as const } : u
    ),
  });
  assert.equal(deactivateRes.ok, true);
  assert.equal(await getAuthenticatedUser(db, budiAfterReset.data!.token), null);

  const inactiveLogin = await loginWithPassword(db, {
    username: 'budi',
    password: DEFAULT_PASS,
  });
  assert.equal(inactiveLogin.ok, false);
  assert.equal(inactiveLogin.status, 403);

  // Manager R&D cannot deactivate their own currently logged-in account (even if another manager existed)
  const selfDeactivateRes = await syncUsersDirectory(db, {
    bearerToken: managerLogin.data!.token,
    users: [
      ...syncRes.data!.users.map((u) =>
        u.id === 'dyah-tantri' ? { ...u, status: 'inactive' as const } : u
      ),
      {
        id: 'backup-manager',
        username: 'backupmgr',
        fullName: 'Backup Manager',
        picKey: 'BKMGR',
        role: 'Manager R&D',
        section: 'All',
        title: 'Manager R&D',
        initials: 'BM',
        status: 'active',
      },
    ],
  });
  assert.equal(selfDeactivateRes.ok, false);
  assert.equal(selfDeactivateRes.status, 400);
});

test('Yudi profile fullName seeds as Yudi Tri Wicaksono and idempotently upgrades legacy Yudi rows', async () => {
  const { db } = createTestDb();
  const yudiLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });
  assert.equal(yudiLogin.ok, true);
  assert.equal(yudiLogin.data?.user.fullName, 'Yudi Tri Wicaksono');
  assert.equal(yudiLogin.data?.user.nik, '2140670');

  // Simulate an existing Cloudflare D1 database that still had legacy full_name = 'Yudi'
  const { db: db2, sqlite: sqlite2 } = createTestDb();
  await ensureSeeded(db2);
  await db2.prepare(`UPDATE users SET full_name = 'Yudi' WHERE id = 'yudi'`).run();
  const beforeUpgrade = await db2
    .prepare(`SELECT full_name FROM users WHERE id = 'yudi'`)
    .first<{ full_name: string }>();
  assert.equal(beforeUpgrade?.full_name, 'Yudi');

  // New adapter wrapping the same SQLite simulates a fresh Cloudflare Worker cold start
  const db2FreshWrapper = createNodeSqliteD1Adapter(sqlite2);
  await ensureSeeded(db2FreshWrapper);
  const afterUpgrade = await db2FreshWrapper
    .prepare(`SELECT full_name FROM users WHERE id = 'yudi'`)
    .first<{ full_name: string }>();
  assert.equal(afterUpgrade?.full_name, 'Yudi Tri Wicaksono');
});

test('Prioritas 0: Worker cold-start ensureSeeded executes 0 UPDATE writes on already-aligned D1 database', async () => {
  const { db, sqlite } = createTestDb();
  await ensureSeeded(db);

  // Wrap a fresh D1 adapter around the already-seeded SQLite (simulates a Cloudflare Worker cold start)
  const freshAdapter = createNodeSqliteD1Adapter(sqlite);
  const executedSql: string[] = [];
  const instrumentedDb = {
    prepare(sql: string) {
      executedSql.push(sql.trim());
      return freshAdapter.prepare(sql);
    },
    batch: freshAdapter.batch ? freshAdapter.batch.bind(freshAdapter) : undefined,
    exec: freshAdapter.exec ? freshAdapter.exec.bind(freshAdapter) : undefined,
  } as typeof freshAdapter;

  await ensureSeeded(instrumentedDb);

  const writeQueries = executedSql.filter((sql) =>
    /^(UPDATE|INSERT|DELETE|CREATE|ALTER)\b/i.test(sql)
  );
  assert.deepEqual(
    writeQueries,
    [],
    `Expected 0 write statements on cold-start ensureSeeded, got: ${writeQueries.join(' | ')}`
  );
});


