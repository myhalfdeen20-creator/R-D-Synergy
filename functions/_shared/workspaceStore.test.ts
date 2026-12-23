import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createNodeSqliteD1Adapter } from '../../server/sqliteD1Adapter';
import { ensureSeeded, loginWithPassword } from './authStore';
import {
  checkDuplicateWorkspaceProjectCode,
  ensureWorkspaceSchema,
  ensureWorkspaceSeeded,
  getWorkspaceBootstrap,
  importWorkspaceIPP,
  importWorkspaceProjects,
  listWorkspaceProjects,
  recordWorkspaceBackupHistory,
  restoreWorkspaceYearlyBackup,
} from './workspaceStore';
import { Project, YearlyBackupPayload } from '../../src/types';

function createTestDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  return createNodeSqliteD1Adapter(sqlite);
}

function mkProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-test-1',
    section: overrides.section || 'MTPP',
    kodeProject: overrides.kodeProject || 'MTPP26-TEST-01',
    namaProject: overrides.namaProject || 'Test Project',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'Internal',
    pic: overrides.pic || 'YUDI',
    picKeys: overrides.picKeys || ['YUDI'],
    targetPenyelesaian: overrides.targetPenyelesaian || '2026-06-01',
    year: overrides.year || '2026',
    status: overrides.status || 'On-Going',
    progress: overrides.progress ?? 50,
    delayDays: overrides.delayDays ?? 0,
    notes: overrides.notes || '',
    steps: overrides.steps || Array(14).fill(false),
    ...overrides,
  };
}

async function loginAs(db: ReturnType<typeof createTestDb>, username: string): Promise<string> {
  const res = await loginWithPassword(db, {
    username,
    password: 'test-password-123',
    clientIp: '127.0.0.1',
    envDefaultPassword: 'test-password-123',
  });
  assert.equal(res.ok, true, `Login failed for ${username}: ${res.error}`);
  return res.data!.token;
}

test('workspaceStore fixes WA bootstrap bug, enforces cross-section duplicate visibility, hardens IPP Hub sync & backup RBAC, and supports safe atomic sync/reset', async () => {
  const db = createTestDb();
  await ensureSeeded(db, 'test-password-123');
  await ensureWorkspaceSchema(db);
  await ensureWorkspaceSeeded(db, { seedProjects: [] });

  // 1. WhatsApp number bug fix: write whatsapp_number and verify bootstrap returns it
  await db
    .prepare(`UPDATE users SET whatsapp_number = ? WHERE id = ?`)
    .bind('6281234567890', 'yudi')
    .run();

  const managerToken = await loginAs(db, 'dyah');
  const mtppHeadToken = await loginAs(db, 'melia');
  const yudiStaffToken = await loginAs(db, 'yudi');

  const bootstrap = await getWorkspaceBootstrap(db, {
    bearerToken: managerToken,
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(bootstrap.ok, true);
  const yudiInBootstrap = bootstrap.data!.users?.find((u) => u.id === 'yudi');
  assert.equal(yudiInBootstrap?.whatsappNumber, '6281234567890');

  // Seed projects across MTPP and IMP for duplicate & RBAC tests
  const importRes = await importWorkspaceProjects(db, {
    bearerToken: managerToken,
    mode: 'merge',
    section: 'IMP',
    year: '2026',
    projects: [
      mkProject({
        id: 'imp-private',
        section: 'IMP',
        kodeProject: 'SHARED-PRIV-01',
        namaProject: 'IMP Private Project',
        pic: 'RUBI',
        picKeys: ['RUBI'],
        requestBy: 'Supply Chain',
      }),
      mkProject({
        id: 'imp-collab-pic',
        section: 'IMP',
        kodeProject: 'SHARED-COL-01',
        namaProject: 'IMP + MTPP Collab Project',
        pic: 'RUBI / YUDI',
        picKeys: ['RUBI', 'YUDI'],
      }),
      mkProject({
        id: 'imp-req-mtpp',
        section: 'IMP',
        kodeProject: 'SHARED-REQ-01',
        namaProject: 'IMP Requested By MTPP',
        pic: 'RUBI',
        picKeys: ['RUBI'],
        requestBy: 'Section MTPP',
      }),
    ],
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(importRes.ok, true);

  // 2. Cross-section duplicate check visibility
  // Manager sees unrelated IMP project
  const mgrDupPriv = await checkDuplicateWorkspaceProjectCode(db, {
    bearerToken: managerToken,
    kodeProject: 'SHARED-PRIV-01',
    section: 'All',
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(mgrDupPriv.data?.duplicate, true);

  // MTPP Section Head MUST NOT see unrelated IMP project
  const mtppDupPriv = await checkDuplicateWorkspaceProjectCode(db, {
    bearerToken: mtppHeadToken,
    kodeProject: 'SHARED-PRIV-01',
    section: 'MTPP',
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(mtppDupPriv.data?.duplicate, false);

  // MTPP Section Head DOES detect cross-section duplicate when collaborating PIC belongs to MTPP
  const mtppDupCollab = await checkDuplicateWorkspaceProjectCode(db, {
    bearerToken: mtppHeadToken,
    kodeProject: 'SHARED-COL-01',
    section: 'MTPP',
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(mtppDupCollab.data?.duplicate, true);
  assert.equal(mtppDupCollab.data?.crossSectionRelated, true);

  // MTPP Section Head DOES detect cross-section duplicate when requestBy references MTPP
  const mtppDupReq = await checkDuplicateWorkspaceProjectCode(db, {
    bearerToken: mtppHeadToken,
    kodeProject: 'SHARED-REQ-01',
    section: 'MTPP',
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(mtppDupReq.data?.duplicate, true);
  assert.equal(mtppDupReq.data?.crossSectionRelated, true);

  // 3. Seed 2 MTPP projects, then test IPP Hub sync RBAC
  await importWorkspaceProjects(db, {
    bearerToken: mtppHeadToken,
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    projects: [
      mkProject({ id: 'mtpp-1', section: 'MTPP', kodeProject: 'MTPP26-01', pic: 'YUDI', picKeys: ['YUDI'] }),
      mkProject({ id: 'mtpp-2', section: 'MTPP', kodeProject: 'MTPP26-02', pic: 'YUDI', picKeys: ['YUDI'] }),
    ],
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });

  // Yudi (PIC/Staff) attempts cross-section hubLinkMap tampering AND hard-delete via removeHubProjectIds
  const ippRes = await importWorkspaceIPP(db, {
    bearerToken: yudiStaffToken,
    picKey: 'YUDI',
    year: '2026',
    section: 'MTPP',
    importScope: 'staff',
    projectSyncMode: 'sync-selected',
    projects: [
      mkProject({
        id: 'ipp-yudi-1',
        section: 'MTPP',
        kodeProject: 'MTPP26-01',
        namaProject: 'Updated From IPP',
        pic: 'YUDI',
        picKeys: ['YUDI'],
      }),
    ],
    months: { Jan: { docScore: 4, kaizenEntries: [], slaEntries: [] } },
    hubLinkMap: { 'ipp-yudi-1': 'imp-private' }, // cross-section target!
    removeHubProjectIds: ['mtpp-2', 'imp-private'], // staff cannot hard-delete!
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(ippRes.ok, true);
  assert.equal(ippRes.data?.summary.projectsRemovedStale, 0);

  // Verify imp-private and mtpp-2 were NOT overwritten or deleted
  const allAfterIpp = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  const impPrivAfter = allAfterIpp.data!.projects.find((p) => p.id === 'imp-private');
  const mtpp2After = allAfterIpp.data!.projects.find((p) => p.id === 'mtpp-2');
  assert.equal(impPrivAfter?.namaProject, 'IMP Private Project');
  assert.ok(mtpp2After, 'PIC / Staff must not be able to hard-delete Hub projects via IPP sync');

  // 4. Backup history RBAC: PIC / Staff gets 403, Manager succeeds
  const staffBackupRec = await recordWorkspaceBackupHistory(db, {
    bearerToken: yudiStaffToken,
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(staffBackupRec.ok, false);
  assert.equal(staffBackupRec.status, 403);

  const mgrBackupRec = await recordWorkspaceBackupHistory(db, {
    bearerToken: managerToken,
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(mgrBackupRec.ok, true);

  // 5. Excel Import Sync mode vs Reset mode on D1 adapter
  const syncExcelRes = await importWorkspaceProjects(db, {
    bearerToken: mtppHeadToken,
    mode: 'sync',
    section: 'MTPP',
    year: '2026',
    projects: [
      mkProject({ id: 'inc-m1', section: 'MTPP', kodeProject: 'MTPP26-01', namaProject: 'Synced M1', pic: 'YUDI', picKeys: ['YUDI'] }),
    ],
    deleteExistingIds: [], // choose NOT to delete mtpp-2
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(syncExcelRes.ok, true);
  assert.equal(syncExcelRes.data?.removedCount, 0);

  const afterSyncKeep = await listWorkspaceProjects(db, {
    bearerToken: mtppHeadToken,
    year: '2026',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.ok(afterSyncKeep.data!.projects.some((p) => p.id === 'mtpp-2'));

  // Now delete ONLY mtpp-2 in sync mode
  const syncExcelDel = await importWorkspaceProjects(db, {
    bearerToken: mtppHeadToken,
    mode: 'sync',
    section: 'MTPP',
    year: '2026',
    projects: [
      mkProject({ id: 'inc-m1', section: 'MTPP', kodeProject: 'MTPP26-01', namaProject: 'Synced M1', pic: 'YUDI', picKeys: ['YUDI'] }),
    ],
    deleteExistingIds: ['mtpp-2', 'imp-private'], // imp-private is out-of-scope so ignored
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(syncExcelDel.ok, true);
  assert.equal(syncExcelDel.data?.removedCount, 1);

  // 6. Backup Restore Sync mode vs Replace mode on D1 adapter
  const backupPayload: YearlyBackupPayload = {
    schemaVersion: 1,
    app: 'R&D Synergy 2.0',
    year: '2026',
    exportedAt: '2026-03-01T00:00:00.000Z',
    projects: [
      mkProject({
        id: 'backup-m1-new-id',
        section: 'MTPP',
        kodeProject: 'MTPP26-01',
        namaProject: 'Restored M1',
        pic: 'YUDI',
        picKeys: ['YUDI'],
      }),
    ],
    manualKPIs: {
      YUDI: { '2026-Jan': { docScore: 5, kaizenEntries: [], slaEntries: [] } },
    },
    summary: { projectCount: 1, kpiEmployeeCount: 1, kpiMonthEntryCount: 1 },
  };

  const restoreSync = await restoreWorkspaceYearlyBackup(db, {
    bearerToken: managerToken,
    payload: backupPayload,
    mode: 'sync',
    options: {
      deleteProjectIds: [],
      linkToExistingMap: { 'backup-m1-new-id': 'mtpp-1' },
    },
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(restoreSync.ok, true);
  // Existing IMP projects remain intact in sync mode when not checked for deletion!
  assert.ok(restoreSync.data!.projects.some((p) => p.id === 'imp-private'));
  assert.ok(restoreSync.data!.projects.some((p) => p.id === 'mtpp-1' && p.namaProject === 'Restored M1'));

  // Explicit Replace (Reset Total) mode replaces year 2026 with backup payload atomically
  const restoreReplace = await restoreWorkspaceYearlyBackup(db, {
    bearerToken: managerToken,
    payload: backupPayload,
    mode: 'replace',
    envDefaultPassword: 'test-password-123',
    seedProjects: [],
  });
  assert.equal(restoreReplace.ok, true);
  assert.equal(restoreReplace.data!.projects.length, 1);
  assert.equal(restoreReplace.data!.projects[0].kodeProject, 'MTPP26-01');
});
