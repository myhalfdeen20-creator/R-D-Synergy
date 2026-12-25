import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createNodeSqliteD1Adapter } from '../../../server/sqliteD1Adapter';
import {
  ensureSeeded,
  listUsersDirectory,
  loginWithPassword,
  projectUsersForViewer,
} from '../authStore';
import { ensureWorkspaceSeeded } from './core';
import { getWorkspaceBootstrap } from './admin';
import { importWorkspaceIPP, saveWorkspaceEmployeeMonthKPI } from './kpis';
import { compactProjectForKPISnapshot } from '../../../src/ippReconcile';
import type { Project } from '../../../src/types';

async function createSeededTestEnv() {
  const sqlite = new DatabaseSync(':memory:');
  const db = createNodeSqliteD1Adapter(sqlite);
  await ensureSeeded(db, 'testpass123');
  await ensureWorkspaceSeeded(db, { seedProjects: [] });

  // Populate email & whatsapp_number on a few accounts so redaction is visibly tested
  await db
    .prepare(
      `UPDATE users SET email = ?, whatsapp_number = ?, nik = COALESCE(nik, ?) WHERE id = 'dyah'`
    )
    .bind('dyah@hokben.co.id', '628111111111', '1000001')
    .run();
  await db
    .prepare(
      `UPDATE users SET email = ?, whatsapp_number = ?, nik = COALESCE(nik, ?) WHERE id = 'gerry'`
    )
    .bind('gerry@hokben.co.id', '628222222222', '2230995')
    .run();
  await db
    .prepare(
      `UPDATE users SET email = ?, whatsapp_number = ?, nik = COALESCE(nik, ?) WHERE id = 'jafar'`
    )
    .bind('jafar@hokben.co.id', '628333333333', '2140720')
    .run();

  const loginAs = async (username: string) => {
    const res = await loginWithPassword(db, {
      username,
      password: 'testpass123',
      envDefaultPassword: 'testpass123',
    });
    assert.equal(res.ok, true, `login failed for ${username}`);
    return res.data!.token;
  };

  return { sqlite, db, loginAs };
}

test('PII redaction hides colleague sensitive fields for PIC/Staff while preserving own profile', async () => {
  const { db, loginAs } = await createSeededTestEnv();
  const staffToken = await loginAs('gerry');

  const dirRes = await listUsersDirectory(db, staffToken, 'testpass123');
  assert.equal(dirRes.ok, true);
  const users = dirRes.data!.users;

  const self = users.find((u) => u.id === 'gerry');
  assert.ok(self);
  assert.equal(self.nik, '2230995');
  assert.equal(self.email, 'gerry@hokben.co.id');
  assert.equal(self.whatsappNumber, '628222222222');

  const colleague = users.find((u) => u.id === 'jafar');
  assert.ok(colleague);
  assert.equal(colleague.fullName, 'Jafar Efendi');
  assert.equal(colleague.picKey, 'JAFAR');
  assert.equal(colleague.nik, undefined);
  assert.equal(colleague.email, undefined);
  assert.equal(colleague.whatsappNumber, undefined);
  assert.equal(colleague.username, undefined);
  assert.equal(colleague.joinedAt, undefined);
  assert.equal(colleague.resignedAt, undefined);
  assert.equal(colleague.mustChangePassword, undefined);

  // Bootstrap endpoint applies identical redaction
  const bootRes = await getWorkspaceBootstrap(db, {
    bearerToken: staffToken,
    envDefaultPassword: 'testpass123',
    seedProjects: [],
  });
  assert.equal(bootRes.ok, true);
  const bootColleague = bootRes.data!.users!.find((u) => u.id === 'jafar');
  assert.equal(bootColleague?.nik, undefined);
  assert.equal(bootColleague?.whatsappNumber, undefined);
  assert.equal(bootColleague?.email, undefined);
});

test('Section Head sees NIK only for own section direct reports and never colleague WhatsApp/email', async () => {
  const { db, loginAs } = await createSeededTestEnv();
  const shToken = await loginAs('rifky'); // RTL Section Head

  const dirRes = await listUsersDirectory(db, shToken, 'testpass123');
  assert.equal(dirRes.ok, true);
  const users = dirRes.data!.users;

  // Same-section staff (Gerry in RTL): NIK preserved for IPP export, personal email/WA redacted
  const sameSection = users.find((u) => u.id === 'gerry');
  assert.ok(sameSection);
  assert.equal(sameSection.nik, '2230995');
  assert.equal(sameSection.email, undefined);
  assert.equal(sameSection.whatsappNumber, undefined);

  // Other-section staff (Jafar in NPL): NIK, email, WA all redacted
  const otherSection = users.find((u) => u.id === 'jafar');
  assert.ok(otherSection);
  assert.equal(otherSection.nik, undefined);
  assert.equal(otherSection.email, undefined);
  assert.equal(otherSection.whatsappNumber, undefined);
});

test('Manager R&D retains full employee directory for Team Management', async () => {
  const { db, loginAs } = await createSeededTestEnv();
  const mgrToken = await loginAs('dyah');
  const dirRes = await listUsersDirectory(db, mgrToken, 'testpass123');
  assert.equal(dirRes.ok, true);
  const gerry = dirRes.data!.users.find((u) => u.id === 'gerry');
  assert.equal(gerry?.nik, '2230995');
  assert.equal(gerry?.email, 'gerry@hokben.co.id');
  assert.equal(gerry?.whatsappNumber, '628222222222');
});

test('loginWithPassword globally prunes expired sessions of other users', async () => {
  const { db, loginAs } = await createSeededTestEnv();
  const expiredAt = Date.now() - 60_000;
  await db
    .prepare(
      `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`
    )
    .bind('stale-token-hash-jafar', 'jafar', expiredAt, '2025-01-01T00:00:00.000Z')
    .run();

  // Another user logs in -> triggers first global prune for this DB instance
  await loginAs('gerry');

  const stale = await db
    .prepare(`SELECT token_hash FROM sessions WHERE token_hash = 'stale-token-hash-jafar'`)
    .first();
  assert.equal(stale, null);
});

test('compactProjectForKPISnapshot strips bulky stageComments/notes while preserving KPI fields', () => {
  const bulky: Project = {
    id: 'p-1',
    kodeProject: 'MTPP-01',
    namaProject: 'Test Machine',
    section: 'MTPP',
    kategori: 'Heavy',
    requestBy: 'Ops',
    pic: 'YUDI',
    targetPenyelesaian: '2026-06-01',
    year: '2026',
    progress: 100,
    status: 'Completed',
    delayDays: 0,
    notes: 'A'.repeat(1000),
    steps: new Array(14).fill(true),
    stageComments: { 0: 'Huge comment '.repeat(200), 1: 'Another huge comment '.repeat(200) },
    ippSpeedStdDays: 30,
    ippSpeedActualDays: 25,
    updatedAt: '2026-06-01T00:00:00.000Z',
  };

  const compacted = compactProjectForKPISnapshot(bulky);
  assert.equal(compacted.stageComments, undefined);
  assert.equal(compacted.updatedAt, undefined);
  assert.ok(compacted.notes.length <= 200);
  assert.equal(compacted.ippSpeedStdDays, 30);
  assert.equal(compacted.ippSpeedActualDays, 25);
});

test('KPI row size guard rejects oversized months_json cleanly with HTTP 413', async () => {
  const { db, loginAs } = await createSeededTestEnv();
  const mgrToken = await loginAs('dyah');

  // Create huge month payload across 12 months that exceeds 850 KB
  const bigDesc = 'X'.repeat(1400);
  const bigContoh = 'Y'.repeat(1900);
  const bigTujuan = 'Z'.repeat(1900);
  const heavyMonth = {
    kaizenEntries: Array.from({ length: 20 }, (_, i) => ({
      id: `kz-${i}`,
      desc: bigDesc,
      impact: bigDesc,
      contoh: bigContoh,
      tujuan: bigTujuan,
    })),
    slaEntries: [],
    docScore: 95,
    costTrials: [],
  };
  const months: Record<string, typeof heavyMonth> = {};
  for (const m of ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']) {
    months[m] = heavyMonth;
  }

  const res = await importWorkspaceIPP(db, {
    bearerToken: mgrToken,
    picKey: 'GERRY',
    year: '2026',
    section: 'RTL',
    importScope: 'rtl-staff',
    projectSyncMode: 'kpi-only',
    projects: [],
    months,
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 413);
  assert.ok(res.error && res.error.includes('batas aman database'));

  // Sanity check small manual save still succeeds
  const smallRes = await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: mgrToken,
    picKey: 'GERRY',
    year: '2026',
    month: 'Jan',
    section: 'RTL',
    data: { kaizenEntries: [], slaEntries: [], docScore: 100, costTrials: [] },
  });
  assert.equal(smallRes.ok, true);
});

test('public/_headers exists with static security headers and vite.config.ts excludes heavy export chunks from precache', () => {
  const headersPath = path.resolve(process.cwd(), 'public/_headers');
  const headersContent = fs.readFileSync(headersPath, 'utf8');
  assert.ok(headersContent.includes('X-Content-Type-Options: nosniff'));
  assert.ok(headersContent.includes('Referrer-Policy: strict-origin-when-cross-origin'));
  assert.ok(headersContent.includes('Permissions-Policy:'));
  assert.ok(headersContent.includes('Content-Security-Policy:'));

  const viteConfig = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.ok(viteConfig.includes('globIgnores'));
  assert.ok(viteConfig.includes('**/vendor-excel-*.js'));
  assert.ok(viteConfig.includes('**/vendor-pdf-*.js'));
  assert.ok(viteConfig.includes('**/vendor-pptx-*.js'));
  assert.ok(typeof projectUsersForViewer === 'function');
});
