import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createNodeSqliteD1Adapter } from '../../server/sqliteD1Adapter';
import { Project } from '../../src/types';
import { loginWithPassword } from './authStore';
import {
  addWorkspaceCustomYear,
  checkDuplicateWorkspaceProjectCode,
  createWorkspaceProject,
  deleteWorkspaceProject,
  deleteWorkspaceYear,
  getWorkspacePicProjectCounts,
  getWorkspaceYearsMetadata,
  handoverWorkspaceActiveProjects,
  importWorkspaceProjects,
  listWorkspaceActivityLogs,
  listWorkspaceKPIs,
  listWorkspaceProjects,
  restoreWorkspaceYearlyBackup,
  saveWorkspaceEmployeeMonthKPI,
  updateWorkspaceProject,
} from './workspaceStore';

const DEFAULT_PASS = ['1234', '5678'].join('');

function createTestDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  return createNodeSqliteD1Adapter(sqlite);
}

function makeSampleProject(overrides: Partial<Project> = {}): Project {
  return {
    id: overrides.id || 'proj-1',
    kodeProject: overrides.kodeProject || 'MTPP26-TEST-01',
    namaProject: overrides.namaProject || 'Test Packaging Automation',
    section: overrides.section || 'MTPP',
    pic: overrides.pic || 'YUDI',
    priority: 'High',
    status: 'On Progress',
    targetPenyelesaian: overrides.targetPenyelesaian || '2026-08-15',
    year: overrides.year || '2026',
    steps: Array.from({ length: 12 }, (_, idx) => ({
      stepIndex: idx,
      status: idx < 3 ? 'Done' : 'Pending',
    })),
    ...overrides,
  } as Project;
}

test('workspaceStore enforces RBAC scoping for projects and CRUD mutations', async () => {
  const db = createTestDb();
  const seeds = [
    makeSampleProject({ id: 'p-mtpp-yudi', kodeProject: 'MTPP26-01', section: 'MTPP', pic: 'YUDI' }),
    makeSampleProject({ id: 'p-mtpp-naufal', kodeProject: 'MTPP26-02', section: 'MTPP', pic: 'NAUFAL' }),
    makeSampleProject({ id: 'p-npl-rini', kodeProject: 'NPL26-01', section: 'NPL', pic: 'RINI' }),
  ];

  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const yudiLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });
  const riniLogin = await loginWithPassword(db, { username: 'rini', password: DEFAULT_PASS });

  // Unauthenticated caller is rejected with 401
  const unauth = await listWorkspaceProjects(db, { bearerToken: null, seedProjects: seeds });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.status, 401);

  // Manager sees all 3 projects
  const mgrList = await listWorkspaceProjects(db, {
    bearerToken: managerLogin.data!.token,
    year: '2026',
    seedProjects: seeds,
  });
  assert.equal(mgrList.ok, true);
  assert.equal(mgrList.data!.projects.length, 3);

  // PIC / Staff (Yudi) sees ONLY his own MTPP project
  const yudiList = await listWorkspaceProjects(db, {
    bearerToken: yudiLogin.data!.token,
    year: '2026',
    seedProjects: seeds,
  });
  assert.equal(yudiList.ok, true);
  assert.deepEqual(
    yudiList.data!.projects.map((p) => p.id),
    ['p-mtpp-yudi']
  );

  // Section Head (Rini - NPL) sees ONLY NPL projects
  const riniList = await listWorkspaceProjects(db, {
    bearerToken: riniLogin.data!.token,
    year: '2026',
    seedProjects: seeds,
  });
  assert.equal(riniList.ok, true);
  assert.deepEqual(
    riniList.data!.projects.map((p) => p.id),
    ['p-npl-rini']
  );

  // Yudi cannot update Naufal's project (403)
  const forbiddenUpdate = await updateWorkspaceProject(db, {
    bearerToken: yudiLogin.data!.token,
    projectId: 'p-mtpp-naufal',
    project: makeSampleProject({ id: 'p-mtpp-naufal', namaProject: 'Tampered', pic: 'YUDI' }),
    seedProjects: seeds,
  });
  assert.equal(forbiddenUpdate.ok, false);
  assert.equal(forbiddenUpdate.status, 403);

  // Yudi cannot delete projects (403)
  const forbiddenDelete = await deleteWorkspaceProject(db, {
    bearerToken: yudiLogin.data!.token,
    projectId: 'p-mtpp-yudi',
    seedProjects: seeds,
  });
  assert.equal(forbiddenDelete.ok, false);
  assert.equal(forbiddenDelete.status, 403);

  // Yudi can create & update his own project in MTPP
  const created = await createWorkspaceProject(db, {
    bearerToken: yudiLogin.data!.token,
    project: makeSampleProject({ id: 'p-yudi-new', kodeProject: 'MTPP26-NEW', pic: 'YUDI' }),
    seedProjects: seeds,
  });
  assert.equal(created.ok, true);
  assert.equal(created.status, 201);

  // Duplicate code check detects MTPP26-NEW
  const dup = await checkDuplicateWorkspaceProjectCode(db, {
    bearerToken: yudiLogin.data!.token,
    kodeProject: 'mtpp26-new',
    section: 'MTPP',
    year: '2026',
    seedProjects: seeds,
  });
  assert.equal(dup.data?.duplicate, true);

  // PIC counts reflect Yudi's 2 active projects
  const yudiCounts = await getWorkspacePicProjectCounts(db, {
    bearerToken: managerLogin.data!.token,
    picKey: 'YUDI',
    seedProjects: seeds,
  });
  assert.deepEqual(yudiCounts.data?.counts, { active: 2, closed: 0 });

  // Manager can delete the newly created project
  const deleted = await deleteWorkspaceProject(db, {
    bearerToken: managerLogin.data!.token,
    projectId: 'p-yudi-new',
    seedProjects: seeds,
  });
  assert.equal(deleted.ok, true);
});

test('workspaceStore enforces KPI RBAC and protects manager behavior scores from staff edits', async () => {
  const db = createTestDb();
  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const yudiLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });

  // Manager sets behavior score for Yudi
  const mgrSave = await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: managerLogin.data!.token,
    picKey: 'YUDI',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: {
      behavior: { resp: 4, pos: 5, exc: 4, compas: 5, team: 4 },
      kaizenEntries: [],
      slaEntries: [],
    },
    seedProjects: [],
  });
  assert.equal(mgrSave.ok, true);
  assert.equal(mgrSave.data?.doc.months.Jan.behavior.pos, 5);

  // Yudi cannot edit Naufal's KPI (403)
  const forbiddenKpi = await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: yudiLogin.data!.token,
    picKey: 'NAUFAL',
    year: '2026',
    month: 'Jan',
    data: {
      behavior: { resp: 5, pos: 5, exc: 5, compas: 5, team: 5 },
      kaizenEntries: [],
      slaEntries: [],
    },
    seedProjects: [],
  });
  assert.equal(forbiddenKpi.ok, false);
  assert.equal(forbiddenKpi.status, 403);

  // Yudi updates his own Jan KPI trying to tamper behavior score -> behavior is preserved from Manager
  const staffSave = await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: yudiLogin.data!.token,
    picKey: 'YUDI',
    year: '2026',
    month: 'Jan',
    data: {
      behavior: { resp: 5, pos: 5, exc: 5, compas: 5, team: 5 },
      kaizenEntries: [
        { id: 'k1', title: 'Kaizen Line A', impact: 'Hemat waktu', status: 'Implemented' },
      ],
      slaEntries: [],
    },
    seedProjects: [],
  });
  assert.equal(staffSave.ok, true);
  assert.equal(staffSave.data?.doc.months.Jan.kaizenEntries.length, 1);
  assert.deepEqual(staffSave.data?.doc.months.Jan.behavior, {
    resp: 4,
    pos: 5,
    exc: 4,
    compas: 5,
    team: 4,
  });

  const kpiList = await listWorkspaceKPIs(db, {
    bearerToken: yudiLogin.data!.token,
    year: '2026',
    seedProjects: [],
  });
  assert.equal(kpiList.ok, true);
  assert.ok(kpiList.data?.manualKPIs.YUDI?.['2026-Jan']);
});

test('workspaceStore handles Excel import, custom years, handover, backup restore, and audit logs', async () => {
  const db = createTestDb();
  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const yudiLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });

  // Staff cannot import Excel (403)
  const deniedImport = await importWorkspaceProjects(db, {
    bearerToken: yudiLogin.data!.token,
    projects: [makeSampleProject({ id: 'imp-1', kodeProject: 'MTPP26-IMP-1', pic: 'YUDI' })],
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    seedProjects: [],
  });
  assert.equal(deniedImport.ok, false);
  assert.equal(deniedImport.status, 403);

  // Manager imports 2 projects
  const imp = await importWorkspaceProjects(db, {
    bearerToken: managerLogin.data!.token,
    projects: [
      makeSampleProject({ id: 'imp-1', kodeProject: 'MTPP26-IMP-1', pic: 'YUDI' }),
      makeSampleProject({ id: 'imp-2', kodeProject: 'MTPP26-IMP-2', pic: 'YUDI' }),
    ],
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    seedProjects: [],
  });
  assert.equal(imp.ok, true);
  assert.equal(imp.data?.added, 2);

  // Manager adds custom year 2027 & checks metadata
  const addYr = await addWorkspaceCustomYear(db, {
    bearerToken: managerLogin.data!.token,
    year: '2027',
    seedProjects: [],
  });
  assert.equal(addYr.ok, true);
  assert.ok(addYr.data?.customYears.includes('2027'));

  const meta = await getWorkspaceYearsMetadata(db, {
    bearerToken: managerLogin.data!.token,
    seedProjects: [],
  });
  assert.equal(meta.ok, true);
  assert.equal(meta.data?.metadata.yearStats?.['2026']?.projectCount, 2);

  // Manager hands over active projects from YUDI to NAUFAL
  const ho = await handoverWorkspaceActiveProjects(db, {
    bearerToken: managerLogin.data!.token,
    fromPicKey: 'YUDI',
    toPicKey: 'NAUFAL',
    reason: 'Rotasi tugas',
    seedProjects: [],
  });
  assert.equal(ho.ok, true);
  assert.equal(ho.data?.updatedCount, 2);

  // Manager restores a 2025 backup
  const restore = await restoreWorkspaceYearlyBackup(db, {
    bearerToken: managerLogin.data!.token,
    mode: 'merge',
    payload: {
      version: 1,
      exportedAt: new Date().toISOString(),
      year: '2025',
      projects: [
        makeSampleProject({
          id: 'p-2025-1',
          kodeProject: 'MTPP25-01',
          year: '2025',
          targetPenyelesaian: '2025-11-20',
          pic: 'NAUFAL',
        }),
      ],
      manualKPIs: {},
    },
    seedProjects: [],
  });
  assert.equal(restore.ok, true);

  // Delete year 2025 removes its project
  const delYr = await deleteWorkspaceYear(db, {
    bearerToken: managerLogin.data!.token,
    year: '2025',
    seedProjects: [],
  });
  assert.equal(delYr.ok, true);
  assert.equal(delYr.data?.removedProjects, 1);

  // Audit logs captured import, handover, restore, delete_year
  const logs = await listWorkspaceActivityLogs(db, {
    bearerToken: managerLogin.data!.token,
    seedProjects: [],
  });
  assert.equal(logs.ok, true);
  assert.equal(logs.data?.logs.length, 4);
});
