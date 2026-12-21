import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createNodeSqliteD1Adapter } from '../../server/sqliteD1Adapter';
import { Project } from '../../src/types';
import { loginWithPassword, syncUsersDirectory } from './authStore';
import {
  addWorkspaceCustomYear,
  checkDuplicateWorkspaceProjectCode,
  createWorkspaceProject,
  deleteWorkspaceProject,
  deleteWorkspaceYear,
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

test('workspaceStore syncs backup history in D1, bumps workspace_rev on team sync, and isolates scoped imports', async () => {
  const db = createTestDb();
  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  assert.equal(managerLogin.ok, true);
  const token = managerLogin.data!.token;

  // Create a 2026 NPL project and a 2027 MTPP project
  await createWorkspaceProject(db, {
    bearerToken: token,
    project: makeSampleProject({
      id: 'npl-2026',
      kodeProject: 'NPL26-01',
      section: 'NPL',
      year: '2026',
      targetPenyelesaian: '2026-06-01',
      pic: 'JAFAR',
    }),
    seedProjects: [],
  });
  await createWorkspaceProject(db, {
    bearerToken: token,
    project: makeSampleProject({
      id: 'mtpp-2027',
      kodeProject: 'MTPP27-01',
      section: 'MTPP',
      year: '2027',
      targetPenyelesaian: '2027-06-01',
      pic: 'YUDI',
    }),
    seedProjects: [],
  });

  // Replace-import into MTPP 2026 must NOT touch NPL 2026 or MTPP 2027
  const imp = await importWorkspaceProjects(db, {
    bearerToken: token,
    section: 'MTPP',
    year: '2026',
    mode: 'replace',
    projects: [
      makeSampleProject({
        id: 'mtpp-2026-new',
        kodeProject: 'MTPP26-NEW',
        section: 'MTPP',
        year: '2026',
        targetPenyelesaian: '2026-09-01',
        pic: 'YUDI',
      }),
    ],
    seedProjects: [],
  });
  assert.equal(imp.ok, true);
  const allProjects = await listWorkspaceProjects(db, {
    bearerToken: token,
    year: 'All',
    seedProjects: [],
  });
  assert.equal(allProjects.ok, true);
  assert.deepEqual(
    allProjects.data!.projects.map((p) => p.id).sort(),
    ['mtpp-2026-new', 'mtpp-2027', 'npl-2026']
  );

  // Record backup history for 2026 & 2027 and verify it surfaces via getWorkspaceYearsMetadata (light & full)
  const rec26 = await recordWorkspaceBackupHistory(db, {
    bearerToken: token,
    year: '2026',
    seedProjects: [],
  });
  assert.equal(rec26.ok, true);
  assert.ok(rec26.data?.backupHistory['2026']);

  const rec27 = await recordWorkspaceBackupHistory(db, {
    bearerToken: token,
    year: '2027',
    seedProjects: [],
  });
  assert.equal(rec27.ok, true);
  assert.ok(rec27.data?.backupHistory['2027']);

  const lightMeta = await getWorkspaceYearsMetadata(db, {
    bearerToken: token,
    light: true,
    seedProjects: [],
  });
  assert.equal(lightMeta.ok, true);
  assert.ok(lightMeta.data?.metadata.backupHistory?.['2026']);
  assert.ok(lightMeta.data?.metadata.backupHistory?.['2027']);

  // Deleting 2027 clears 2027 from backupHistory while keeping 2026
  const del27 = await deleteWorkspaceYear(db, {
    bearerToken: token,
    year: '2027',
    seedProjects: [],
  });
  assert.equal(del27.ok, true);

  const fullMeta = await getWorkspaceYearsMetadata(db, {
    bearerToken: token,
    light: false,
    seedProjects: [],
  });
  assert.equal(fullMeta.ok, true);
  assert.ok(fullMeta.data?.metadata.backupHistory?.['2026']);
  assert.equal(fullMeta.data?.metadata.backupHistory?.['2027'], undefined);

  // Updating Team Directory via syncUsersDirectory must bump workspace_rev so other clients sync
  const revBefore = await getWorkspaceSyncRevision(db, {
    bearerToken: token,
  });
  assert.equal(revBefore.ok, true);

  const usersBefore = await db.prepare('SELECT id FROM users').all<{ id: string }>();
  assert.ok(usersBefore.results.length > 0);
  const currentUsers = await listWorkspaceProjects(db, {
    bearerToken: token,
    year: '2026',
    seedProjects: [],
  });
  assert.equal(currentUsers.ok, true);

  const dirBefore = await syncUsersDirectory(db, {
    bearerToken: token,
    users: [
      {
        id: 'dyah-tantri',
        fullName: 'Dyah Tantri Fridahni',
        picKey: 'DYAH',
        role: 'Manager R&D',
        section: 'All',
        title: 'Manager R&D',
        initials: 'DT',
        status: 'active',
        username: 'dyah',
      },
      {
        id: 'melia-trirachma',
        fullName: 'Melia Trirachma',
        picKey: 'MELIA',
        role: 'Section Head',
        section: 'MTPP',
        title: 'Section Head · MTPP Updated',
        initials: 'MT',
        status: 'active',
        username: 'melia',
      },
    ],
  });
  assert.equal(dirBefore.ok, true);
  assert.ok(dirBefore.data?.revision);
  assert.notEqual(dirBefore.data?.revision, revBefore.data?.revision);

  const revAfter = await getWorkspaceSyncRevision(db, {
    bearerToken: token,
  });
  assert.equal(revAfter.ok, true);
  assert.equal(revAfter.data?.revision, dirBefore.data?.revision);
  assert.equal(revAfter.data?.usersRev, dirBefore.data?.revision);
});

test('P1 Scoped Sync: mutating 2025 projects does not bump 2026 projectsRev, and saving 2026 KPI bumps kpisRev only', async () => {
  const db = createTestDb();
  const login = await loginWithPassword(db, {
    username: 'dyah',
    password: DEFAULT_PASS,
  });
  const token = login.data!.token;

  const base2026 = await getWorkspaceSyncRevision(db, { bearerToken: token, year: '2026' });
  assert.equal(base2026.ok, true);

  // Create a 2025 project -> workspace_rev changes, but 2026 projectsRev & kpisRev stay unchanged!
  const create2025 = await createWorkspaceProject(db, {
    bearerToken: token,
    project: {
      id: 'proj-2025-scoped',
      kodeProject: 'MTPP25-SC-01',
      namaProject: '2025 Archive Project',
      section: 'MTPP',
      kategori: 'Easy',
      requestBy: 'QA',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      year: '2025',
      targetPenyelesaian: '2025-11-10',
      progress: 100,
      status: 'Completed',
      delayDays: 0,
      notes: '',
      steps: Array(15).fill(true),
    },
  });
  assert.equal(create2025.ok, true);

  const after2025 = await getWorkspaceSyncRevision(db, { bearerToken: token, year: '2026' });
  assert.notEqual(after2025.data?.revision, base2026.data?.revision);
  assert.equal(after2025.data?.projectsRev, base2026.data?.projectsRev);
  assert.equal(after2025.data?.kpisRev, base2026.data?.kpisRev);

  // Save a 2026 KPI -> bumps 2026 kpisRev ONLY, leaving 2026 projectsRev & usersRev untouched!
  const saveKpi = await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: token,
    picKey: 'YUDI',
    year: '2026',
    month: 'Feb',
    section: 'MTPP',
    data: {
      kaizenEntries: [{ id: 'k1', desc: 'Kaizen Feb', impact: 'OK' }],
      slaEntries: [],
      docScore: 95,
      behavior: { resp: 90, pos: 90, exc: 90, compas: 90, team: 90 },
    },
  });
  assert.equal(saveKpi.ok, true);

  const afterKpi = await getWorkspaceSyncRevision(db, { bearerToken: token, year: '2026' });
  assert.notEqual(afterKpi.data?.kpisRev, after2025.data?.kpisRev);
  assert.equal(afterKpi.data?.projectsRev, after2025.data?.projectsRev);
  assert.equal(afterKpi.data?.usersRev, after2025.data?.usersRev);
});

test('importWorkspaceIPP enforces RBAC, protects Behavior scores for PIC/Staff, and atomically persists projects + kpi_yearly', async () => {
  const db = createTestDb();
  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const yudiLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });
  const managerToken = managerLogin.data!.token;
  const yudiToken = yudiLogin.data!.token;

  // Manager sets an existing Behavior score for Yudi in Jan
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: managerToken,
    picKey: 'YUDI',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: {
      kaizenEntries: [],
      slaEntries: [],
      docScore: 0,
      behavior: { resp: 85, pos: 85, exc: 85, compas: 85, team: 85 },
    },
  });

  // 1. PIC / Staff (Yudi) is blocked from importing another PIC's IPP
  const forbiddenOtherPic = await importWorkspaceIPP(db, {
    bearerToken: yudiToken,
    picKey: 'NAUFAL',
    year: '2026',
    section: 'MTPP',
    projects: [],
    months: {},
  });
  assert.equal(forbiddenOtherPic.ok, false);
  assert.equal(forbiddenOtherPic.status, 403);

  // 2. PIC / Staff (Yudi) imports own IPP trying to alter Behavior -> server preserves existing Behavior (85)!
  //    Also verify default mode is KPI-only (0 writes to projects table!)
  const yudiSelfImport = await importWorkspaceIPP(db, {
    bearerToken: yudiToken,
    picKey: 'YUDI',
    year: '2026',
    section: 'MTPP',
    projectSyncMode: 'sync-selected',
    projects: [
      makeSampleProject({
        id: 'ipp-2026-mtpp-yudi-01-01',
        kodeProject: 'MTPP26-IPP-01-01',
        namaProject: 'Yudi IPP Project 1',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        status: 'Completed',
        progress: 100,
        targetPenyelesaian: '2026-01-20',
      }),
    ],
    months: {
      Jan: {
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen Jan', impact: 'Good' }],
        slaEntries: [{ id: 's1', desc: 'SLA Jan' }],
        docScore: 100,
        behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 }, // Attempted escalation
        costTrials: [],
      },
      Oct: {
        kaizenEntries: [{ id: 'k10', desc: 'Kaizen Oct', impact: '' }],
        slaEntries: [],
        docScore: 0,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
        costTrials: [],
      },
    },
    preserveExistingBehavior: false,
    sourceFileName: 'IPP_YUDI_2026.xlsx',
  });
  assert.equal(yudiSelfImport.ok, true);
  assert.equal(yudiSelfImport.data?.summary.behaviorPreserved, true);
  assert.equal(yudiSelfImport.data?.doc.months['Jan'].behavior?.resp, 85); // Preserved!
  assert.equal(yudiSelfImport.data?.doc.months['Jan'].docScore, 100);
  assert.equal(yudiSelfImport.data?.doc.months['Oct'].docScore, 0);

  // 3. Manager imports Yudi's final IPP with preserveExistingBehavior=false -> Behavior resets cleanly to 0 per IPP final
  const managerImport = await importWorkspaceIPP(db, {
    bearerToken: managerToken,
    picKey: 'YUDI',
    year: '2026',
    section: 'MTPP',
    projectSyncMode: 'sync-selected',
    projects: [
      makeSampleProject({
        id: 'ipp-2026-mtpp-yudi-01-01',
        kodeProject: 'MTPP26-IPP-01-01',
        namaProject: 'Yudi IPP Project 1',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        status: 'Completed',
        progress: 100,
        targetPenyelesaian: '2026-01-20',
      }),
    ],
    months: {
      Jan: {
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen Jan', impact: 'Good' }],
        slaEntries: [{ id: 's1', desc: 'SLA Jan' }],
        docScore: 100,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
        costTrials: [],
      },
    },
    preserveExistingBehavior: false,
  });
  assert.equal(managerImport.ok, true);
  assert.equal(managerImport.data?.doc.months['Jan'].behavior?.resp, 0);
  assert.equal(managerImport.data?.summary.projectsUpdated, 1);

  const logs = await listWorkspaceActivityLogs(db, { bearerToken: managerToken, limit: 10 });
  assert.equal(logs.ok, true);
  assert.ok(logs.data?.logs.some((l) => l.actionType === 'ipp_import'));
});

test('Section Head D1 sync: protects staff/joint projects on importScope=section-head, enforces SH Behavior RBAC, and seeds Melia profile', async () => {
  const db = createTestDb();
  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const meliaLogin = await loginWithPassword(db, { username: 'melia', password: DEFAULT_PASS });
  const yudiLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });

  assert.equal(meliaLogin.ok, true);
  assert.equal(meliaLogin.data!.user.fullName, 'Melia Trirachma Ningtyas');
  assert.equal(meliaLogin.data!.user.nik, '2150136');
  assert.equal(meliaLogin.data!.user.title, 'Machine & Tools SH');

  const managerToken = managerLogin.data!.token;
  const meliaToken = meliaLogin.data!.token;
  const yudiToken = yudiLogin.data!.token;

  // Seed existing Yudi, Naufal, and Joint MTPP projects in D1
  await createWorkspaceProject(db, {
    bearerToken: managerToken,
    project: makeSampleProject({
      id: 'p-staff-yudi',
      kodeProject: 'MTPP26-YUDI-01',
      namaProject: 'Pan Hard Anodized Yudi',
      section: 'MTPP',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      status: 'Completed',
      progress: 100,
      targetPenyelesaian: '2026-01-18',
    }),
  });
  await createWorkspaceProject(db, {
    bearerToken: managerToken,
    project: makeSampleProject({
      id: 'p-joint-mtpp',
      kodeProject: 'MTPP26-JOINT-01',
      namaProject: 'Support Project Quality',
      section: 'MTPP',
      pic: 'YUDI, NAUFAL, MELIA',
      picKeys: ['YUDI', 'NAUFAL', 'MELIA'],
      status: 'Completed',
      progress: 100,
      targetPenyelesaian: '2026-02-27',
    }),
  });

  // Manager sets Melia's Behavior score to 90 in Jan
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: managerToken,
    picKey: 'MELIA',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: {
      kaizenEntries: [],
      slaEntries: [],
      docScore: 0,
      behavior: { resp: 90, pos: 90, exc: 90, compas: 90, team: 90 },
    },
  });

  // 1. PIC / Staff (Yudi) is blocked (403) from calling importScope: 'section-head'
  const staffBlocked = await importWorkspaceIPP(db, {
    bearerToken: yudiToken,
    picKey: 'MELIA',
    year: '2026',
    section: 'MTPP',
    importScope: 'section-head',
    projects: [],
    months: {},
  });
  assert.equal(staffBlocked.ok, false);
  assert.equal(staffBlocked.status, 403);

  // 2. Section Head (Melia) cannot self-edit her own Behavior via saveWorkspaceEmployeeMonthKPI
  const shSelfSave = await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: meliaToken,
    picKey: 'MELIA',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: {
      kaizenEntries: [],
      slaEntries: [],
      docScore: 0,
      behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 },
      sectionHead: {
        projectCostItems: [
          { id: 'c1', pic: 'YUDI', projectName: 'Sedotan Konyaku', budget: 500000, actualCost: 450000 },
        ],
      },
    },
  });
  assert.equal(shSelfSave.ok, true);
  assert.equal(shSelfSave.data?.doc.months['Jan'].behavior?.resp, 90);
  assert.equal(shSelfSave.data?.doc.months['Jan'].sectionHead?.projectCostItems?.length, 1);

  // 3. Melia imports SH IPP: even if caller passes a staff project or tries to overwrite Behavior,
  //    server ignores non-sole-PIC projects, keeps Yudi & Joint projects untouched, and preserves Behavior=90!
  const shImport = await importWorkspaceIPP(db, {
    bearerToken: meliaToken,
    picKey: 'MELIA',
    year: '2026',
    section: 'MTPP',
    importScope: 'section-head',
    projectSyncMode: 'sync-selected',
    projects: [
      makeSampleProject({
        id: 'p-melia-sole-1',
        kodeProject: 'MTPP26-MELIA-01',
        namaProject: 'Perhitungan Nutrition Facts Beverage',
        section: 'MTPP',
        pic: 'MELIA',
        picKeys: ['MELIA'],
        status: 'Completed',
        progress: 100,
        targetPenyelesaian: '2026-03-25',
      }),
      makeSampleProject({
        id: 'p-staff-yudi-tamper',
        kodeProject: 'MTPP26-YUDI-01',
        namaProject: 'SHOULD BE IGNORED BY SH IMPORT',
        section: 'MTPP',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        status: 'Completed',
        progress: 100,
        targetPenyelesaian: '2026-01-18',
      }),
    ],
    months: {
      Jan: {
        kaizenEntries: [],
        slaEntries: [],
        docScore: 0,
        behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 },
        costTrials: [],
        sectionHead: {
          projectCostItems: [
            { id: 'pc-1', pic: 'YUDI', projectName: 'Trial Sedotan', budget: 500000, actualCost: 475000 },
          ],
          reportingSkillEntries: [
            { id: 'rs-1', title: 'Exec Summary Jan-Jun', pic: 'MELIA', periodLabel: 'Jan', revisions: 0, sistematikaOk: true },
          ],
          alignmentEntries: [
            { id: 'al-1', label: 'IPP SH', pic: 'MELIA', targetDay: '5', actualDay: '5' },
          ],
        },
      },
      Oct: {
        kaizenEntries: [],
        slaEntries: [],
        docScore: 0,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
        costTrials: [],
        sectionHead: {
          docScoreOverride: 100,
        },
      },
    },
    preserveExistingBehavior: false,
    sourceFileName: 'IPP_2150136_MELIA_2026.xlsx',
  });

  assert.equal(shImport.ok, true);
  assert.equal(shImport.data?.summary.importScope, 'section-head');
  assert.equal(shImport.data?.summary.behaviorPreserved, true);
  assert.equal(shImport.data?.summary.projectsAdded, 1);
  assert.equal(shImport.data?.summary.shProjectCostCount, 1);
  assert.equal(shImport.data?.summary.shReportingSkillCount, 1);
  assert.equal(shImport.data?.summary.shAlignmentCount, 1);
  assert.equal(shImport.data?.doc.months['Jan'].behavior?.resp, 90);
  assert.equal(shImport.data?.doc.months['Oct'].sectionHead?.docScoreOverride, 100);

  // Verify Yudi's project and Joint project in D1 are 100% untouched (NOT modified, NOT excluded!)
  const afterProjects = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
    year: '2026',
  });
  assert.equal(afterProjects.ok, true);
  const yudiProj = afterProjects.data!.projects.find((p) => p.id === 'p-staff-yudi');
  const jointProj = afterProjects.data!.projects.find((p) => p.id === 'p-joint-mtpp');
  const meliaProj = afterProjects.data!.projects.find((p) => p.namaProject === 'Perhitungan Nutrition Facts Beverage');
  assert.ok(yudiProj, 'Yudi project must still exist');
  assert.equal(yudiProj.namaProject, 'Pan Hard Anodized Yudi');
  assert.equal(yudiProj.ippExcludedPics?.length || 0, 0);
  assert.ok(jointProj, 'Joint project must still exist');
  assert.equal(jointProj.ippExcludedPics?.length || 0, 0);
  assert.ok(meliaProj, 'Melia sole-PIC project must be added');

  const logs = await listWorkspaceActivityLogs(db, { bearerToken: managerToken, limit: 10 });
  assert.ok(logs.data?.logs.some((l) => l.actionType === 'ipp_sh_import'));
});

test('importWorkspaceIPP defaults to safe kpi-only (0 Project Hub writes) and supports isolated kpi-snapshot without touching projects table', async () => {
  const db = createTestDb();
  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const managerToken = managerLogin.data!.token;

  const beforeProjects = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
    year: '2026',
  });
  const initialCount = beforeProjects.data!.projects.length;

  // 1. Default call (omitting projectSyncMode) -> MUST default to 'kpi-only' with 0 Hub writes
  const defaultRes = await importWorkspaceIPP(db, {
    bearerToken: managerToken,
    picKey: 'YUDI',
    year: '2026',
    section: 'MTPP',
    projects: [
      makeSampleProject({
        id: 'ipp-should-not-write-1',
        kodeProject: 'MTPP26-NO-WRITE-1',
        namaProject: 'Should Not Write To Hub',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        status: 'Completed',
        progress: 100,
        targetPenyelesaian: '2026-01-20',
      }),
    ],
    months: {
      Jan: {
        kaizenEntries: [{ id: 'k-safe', desc: 'Kaizen Safe', impact: '' }],
        slaEntries: [],
        docScore: 100,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
        costTrials: [],
      },
    },
    sourceFileName: 'IPP_YUDI_SAFE.xlsx',
  });

  assert.equal(defaultRes.ok, true);
  assert.equal(defaultRes.data?.summary.projectSyncMode, 'kpi-only');
  assert.equal(defaultRes.data?.summary.projectsAdded, 0);
  assert.equal(defaultRes.data?.summary.projectsUpdated, 0);

  const afterDefault = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
    year: '2026',
  });
  assert.equal(afterDefault.data!.projects.length, initialCount);
  assert.equal(
    afterDefault.data!.projects.some((p) => p.id === 'ipp-should-not-write-1'),
    false
  );

  // 2. kpi-snapshot mode -> still 0 Hub writes, but saves isolated snapshot inside kpi_yearly.months_json
  const snapRes = await importWorkspaceIPP(db, {
    bearerToken: managerToken,
    picKey: 'YUDI',
    year: '2026',
    section: 'MTPP',
    projectSyncMode: 'kpi-snapshot',
    projects: [
      makeSampleProject({
        id: 'ipp-snapshot-only-1',
        kodeProject: 'MTPP26-SNAP-1',
        namaProject: 'Snapshot Only Project',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        status: 'Completed',
        progress: 100,
        ippMonth: '2026-02',
        targetPenyelesaian: '2026-02-18',
      }),
    ],
    months: {
      Feb: {
        kaizenEntries: [{ id: 'k-snap', desc: 'Kaizen Snap', impact: '' }],
        slaEntries: [],
        docScore: 100,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
        costTrials: [],
      },
    },
    sourceFileName: 'IPP_YUDI_SNAP.xlsx',
  });

  assert.equal(snapRes.ok, true);
  assert.equal(snapRes.data?.summary.projectSyncMode, 'kpi-snapshot');
  assert.equal(snapRes.data?.summary.projectsAdded, 0);
  assert.equal(snapRes.data?.summary.snapshotProjectCount, 1);
  assert.equal(snapRes.data?.doc.months['Jan'].kpiSnapshotMeta?.totalProjects, 1);
  assert.equal(snapRes.data?.doc.months['Feb'].kpiSnapshotProjects?.length, 1);

  const afterSnap = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
    year: '2026',
  });
  assert.equal(afterSnap.data!.projects.length, initialCount);
  assert.equal(
    afterSnap.data!.projects.some((p) => p.id === 'ipp-snapshot-only-1'),
    false
  );
});

test('Priority 1: importWorkspaceProjects deletes absorbed legacy ipp-* ghost rows in D1 and preserves KPI review data', async () => {
  const db = createTestDb();
  const managerLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const managerToken = managerLogin.data!.token;

  const ghostSeed = makeSampleProject({
    id: 'ipp-2026-yudi-99',
    kodeProject: 'MTPP-2026-IPP-YUDI-99',
    namaProject: 'Trial Wajan Induksi 30 cm',
    section: 'MTPP',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    ippMonth: '2026-04',
    benefitResult: 'Efisiensi gas 15%',
    sensoricResult: 'Pass',
    status: 'Completed',
    progress: 100,
  });

  const firstImport = await importWorkspaceProjects(db, {
    bearerToken: managerToken,
    projects: [
      makeSampleProject({
        id: 'official-wajan-30',
        kodeProject: 'MTPP26-099',
        namaProject: 'Trial Wajan Induksi 30 cm',
        section: 'MTPP',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        year: '2026',
        benefitResult: '',
        sensoricResult: '',
        status: 'Completed',
        progress: 100,
      }),
    ],
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    seedProjects: [ghostSeed],
  });

  assert.equal(firstImport.ok, true);
  assert.equal(firstImport.data?.removedGhostCount, 1);
  const listed = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
    year: '2026',
  });
  assert.equal(listed.ok, true);
  assert.equal(
    listed.data!.projects.some((p) => p.id === 'ipp-2026-yudi-99'),
    false,
    'Absorbed synthetic ipp-* row must be deleted from D1'
  );
  const official = listed.data!.projects.find((p) => p.kodeProject === 'MTPP26-099');
  assert.ok(official, 'Official Hub project must exist in D1');
  assert.equal(official.benefitResult, 'Efisiensi gas 15%');
  assert.equal(official.sensoricResult, 'Pass');
  assert.equal(official.ippMonth, '2026-04');

  // Re-import an -AUTO- duplicate row linked via linkToExistingMap -> merges into official-wajan-30 without duplicating!
  const linkedRes = await importWorkspaceProjects(db, {
    bearerToken: managerToken,
    projects: [
      makeSampleProject({
        id: 'excel-auto-wajan',
        kodeProject: 'MTPP26-AUTO-01',
        namaProject: 'Trial Wajan Induksi 30cm',
        section: 'MTPP',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        year: '2026',
        benefitResult: '',
        sensoricResult: '',
        status: 'Completed',
        progress: 100,
      }),
    ],
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    linkToExistingMap: { 'excel-auto-wajan': official.id },
  });
  assert.equal(linkedRes.ok, true);
  assert.equal(linkedRes.data?.added, 0);
  assert.equal(linkedRes.data?.updated, 1);

  const afterLink = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
    year: '2026',
  });
  assert.equal(afterLink.data!.projects.length, 1);
  assert.equal(afterLink.data!.projects[0].kodeProject, 'MTPP26-099');
  assert.equal(afterLink.data!.projects[0].benefitResult, 'Efisiensi gas 15%');

  // Section Head must be blocked (403) from calling mode: 'replace' (Ganti Semua Project / Reset)
  const shLogin = await loginWithPassword(db, { username: 'rini', password: DEFAULT_PASS });
  assert.equal(shLogin.ok, true);
  const shReplaceAttempt = await importWorkspaceProjects(db, {
    bearerToken: shLogin.data!.token,
    mode: 'replace',
    section: 'NPL',
    year: '2026',
    projects: [
      makeSampleProject({
        id: 'proj-npl-test-1',
        kodeProject: 'NPL26-01',
        namaProject: 'Test Reset Block',
        section: 'NPL',
        pic: 'JAFAR',
        picKeys: ['JAFAR'],
        year: '2026',
        targetPenyelesaian: '2026-08-10',
        status: 'On-Going',
        progress: 20,
      }),
    ],
  });
  assert.equal(shReplaceAttempt.ok, false);
  assert.equal(shReplaceAttempt.status, 403);

  // Cross-year extended project (MTPP26-099 moving 2026 -> 2027) updates in-place in D1 without creating duplicate rows
  const crossYearRes = await importWorkspaceProjects(db, {
    bearerToken: managerToken,
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    projects: [
      makeSampleProject({
        id: 'proj-new-uuid-099',
        kodeProject: 'MTPP26-099',
        namaProject: 'Trial Wajan Induksi 30 cm',
        section: 'MTPP',
        pic: 'YUDI',
        picKeys: ['YUDI'],
        year: '2027',
        targetPenyelesaian: '2027-02-15',
        status: 'On-Going',
        progress: 75,
        benefitResult: '',
      }),
    ],
  });
  assert.equal(crossYearRes.ok, true);
  assert.equal(crossYearRes.data!.updated, 1);
  assert.equal(crossYearRes.data!.added, 0);

  const allAfterCrossYear = await listWorkspaceProjects(db, {
    bearerToken: managerToken,
  });
  const mtpp099Rows = allAfterCrossYear.data!.projects.filter((p) => p.kodeProject === 'MTPP26-099');
  assert.equal(mtpp099Rows.length, 1);
  assert.equal(mtpp099Rows[0].targetPenyelesaian, '2027-02-15');
  assert.equal(mtpp099Rows[0].benefitResult, 'Efisiensi gas 15%');
});

test('Prioritas 0: getWorkspaceBootstrap returns 1-request RBAC-scoped startup payload and restricts defaultPasswordConfigured to Manager R&D', async () => {
  const db = createTestDb();
  const seeds = [
    makeSampleProject({ id: 'boot-mtpp-yudi', kodeProject: 'MTPP26-B1', section: 'MTPP', pic: 'YUDI', year: '2026' }),
    makeSampleProject({ id: 'boot-mtpp-naufal', kodeProject: 'MTPP26-B2', section: 'MTPP', pic: 'NAUFAL', year: '2026' }),
    makeSampleProject({ id: 'boot-npl-jafar', kodeProject: 'NPL26-B1', section: 'NPL', pic: 'JAFAR', year: '2026' }),
  ];

  // Unauthenticated optional=true returns 200 authenticated:false; optional=false returns 401
  const unauthOpt = await getWorkspaceBootstrap(db, { bearerToken: null, optional: true, seedProjects: seeds });
  assert.equal(unauthOpt.ok, true);
  assert.equal(unauthOpt.status, 200);
  assert.equal(unauthOpt.data?.authenticated, false);
  assert.equal(unauthOpt.data?.user, null);

  const unauthStrict = await getWorkspaceBootstrap(db, { bearerToken: null, optional: false, seedProjects: seeds });
  assert.equal(unauthStrict.ok, false);
  assert.equal(unauthStrict.status, 401);

  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const shLogin = await loginWithPassword(db, { username: 'melia', password: DEFAULT_PASS });
  const staffLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });

  // Seed KPIs for YUDI (MTPP) and JAFAR (NPL)
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: mgrLogin.data!.token,
    picKey: 'YUDI',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: { kaizenEntries: [], slaEntries: [], docScore: 95 },
    seedProjects: seeds,
  });
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: mgrLogin.data!.token,
    picKey: 'JAFAR',
    year: '2026',
    month: 'Jan',
    section: 'NPL',
    data: { kaizenEntries: [], slaEntries: [], docScore: 88 },
    seedProjects: seeds,
  });

  // Manager R&D gets all projects, all KPIs, team directory, syncRevisions, and defaultPasswordConfigured flag
  const mgrBootUnset = await getWorkspaceBootstrap(db, {
    bearerToken: mgrLogin.data!.token,
    year: '2026',
    envDefaultPassword: '',
    seedProjects: seeds,
  });
  assert.equal(mgrBootUnset.ok, true);
  assert.equal(mgrBootUnset.data?.authenticated, true);
  assert.equal(mgrBootUnset.data?.resolvedYear, '2026');
  assert.equal(mgrBootUnset.data?.projects?.length, 3);
  assert.ok(mgrBootUnset.data?.manualKPIs?.YUDI?.['2026-Jan']);
  assert.ok(mgrBootUnset.data?.manualKPIs?.JAFAR?.['2026-Jan']);
  assert.ok((mgrBootUnset.data?.users?.length || 0) >= 18);
  assert.ok(mgrBootUnset.data?.syncRevisions?.revision);
  assert.equal(mgrBootUnset.data?.defaultPasswordConfigured, false);

  const mgrBootConfigured = await getWorkspaceBootstrap(db, {
    bearerToken: mgrLogin.data!.token,
    year: '2026',
    envDefaultPassword: 'ProdSecretPassword2026!',
    seedProjects: seeds,
  });
  assert.equal(mgrBootConfigured.ok, true);
  assert.equal(mgrBootConfigured.data?.defaultPasswordConfigured, true);

  // Section Head (Melia - MTPP) gets ONLY MTPP projects & MTPP KPIs, and never receives defaultPasswordConfigured
  const shBoot = await getWorkspaceBootstrap(db, {
    bearerToken: shLogin.data!.token,
    year: '2026',
    seedProjects: seeds,
  });
  assert.equal(shBoot.ok, true);
  assert.deepEqual(
    shBoot.data?.projects?.map((p) => p.id).sort(),
    ['boot-mtpp-naufal', 'boot-mtpp-yudi']
  );
  assert.ok(shBoot.data?.manualKPIs?.YUDI?.['2026-Jan']);
  assert.equal(shBoot.data?.manualKPIs?.JAFAR, undefined);
  assert.equal(shBoot.data?.defaultPasswordConfigured, undefined);

  // PIC / Staff (Yudi) gets ONLY own project & own KPI, and never receives defaultPasswordConfigured
  const staffBoot = await getWorkspaceBootstrap(db, {
    bearerToken: staffLogin.data!.token,
    year: '2026',
    seedProjects: seeds,
  });
  assert.equal(staffBoot.ok, true);
  assert.deepEqual(
    staffBoot.data?.projects?.map((p) => p.id),
    ['boot-mtpp-yudi']
  );
  assert.ok(staffBoot.data?.manualKPIs?.YUDI?.['2026-Jan']);
  assert.equal(staffBoot.data?.manualKPIs?.JAFAR, undefined);
  assert.equal(staffBoot.data?.defaultPasswordConfigured, undefined);
});

test('Prioritas 0: cross-year Excel import bumps projectsRev for BOTH source year (2026) and carry-over destination year (2027)', async () => {
  const db = createTestDb();
  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const token = mgrLogin.data!.token;

  const seed = makeSampleProject({
    id: 'carry-26-27',
    kodeProject: 'MTPP26-CARRY-01',
    namaProject: 'Carry-over Machine Trial',
    section: 'MTPP',
    pic: 'YUDI',
    year: '2026',
    targetPenyelesaian: '2026-12-20',
  });

  await createWorkspaceProject(db, { bearerToken: token, project: seed, seedProjects: [] });

  const rev2026Before = await getWorkspaceSyncRevision(db, { bearerToken: token, year: '2026' });
  const rev2027Before = await getWorkspaceSyncRevision(db, { bearerToken: token, year: '2027' });

  // Re-import in 2026 sheet with target extended into 2027
  const imp = await importWorkspaceProjects(db, {
    bearerToken: token,
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
    projects: [
      makeSampleProject({
        id: 'incoming-carry-uuid',
        kodeProject: 'MTPP26-CARRY-01',
        namaProject: 'Carry-over Machine Trial',
        section: 'MTPP',
        pic: 'YUDI',
        year: '2027',
        targetPenyelesaian: '2027-02-10',
      }),
    ],
  });
  assert.equal(imp.ok, true);

  const rev2026After = await getWorkspaceSyncRevision(db, { bearerToken: token, year: '2026' });
  const rev2027After = await getWorkspaceSyncRevision(db, { bearerToken: token, year: '2027' });

  assert.notEqual(rev2026After.data?.projectsRev, rev2026Before.data?.projectsRev);
  assert.notEqual(rev2027After.data?.projectsRev, rev2027Before.data?.projectsRev);
});

test('Prioritas 1: getWorkspaceYearsMetadata aggregates KPI doc/entry counts and byte sizes in SQL across years', async () => {
  const db = createTestDb();
  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const token = mgrLogin.data!.token;

  await createWorkspaceProject(db, {
    bearerToken: token,
    project: makeSampleProject({ id: 'sql-agg-p1', kodeProject: 'MTPP26-AGG-1', year: '2026' }),
    seedProjects: [],
  });
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: token,
    picKey: 'YUDI',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: { kaizenEntries: [{ id: 'k1', desc: 'Kaizen Jan', impact: 'High' }], slaEntries: [], docScore: 95 },
    seedProjects: [],
  });
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: token,
    picKey: 'YUDI',
    year: '2026',
    month: 'Feb',
    section: 'MTPP',
    data: { kaizenEntries: [], slaEntries: [], docScore: 90 },
    seedProjects: [],
  });
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: token,
    picKey: 'NAUFAL',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: { kaizenEntries: [], slaEntries: [], docScore: 85 },
    seedProjects: [],
  });
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: token,
    picKey: 'YUDI',
    year: '2027',
    month: 'Jan',
    section: 'MTPP',
    data: { kaizenEntries: [], slaEntries: [], docScore: 88 },
    seedProjects: [],
  });

  const meta = await getWorkspaceYearsMetadata(db, {
    bearerToken: token,
    light: false,
    seedProjects: [],
  });
  assert.equal(meta.ok, true);
  const stats2026 = meta.data?.metadata.yearStats?.['2026'];
  const stats2027 = meta.data?.metadata.yearStats?.['2027'];
  assert.ok(stats2026, '2026 yearStats must exist');
  assert.equal(stats2026.projectCount, 1);
  assert.equal(stats2026.kpiDocCount, 2);
  assert.equal(stats2026.kpiEntryCount, 3);
  assert.ok(stats2026.rawBytes > 0);
  assert.ok(stats2027, '2027 yearStats must exist');
  assert.equal(stats2027.projectCount, 0);
  assert.equal(stats2027.kpiDocCount, 1);
  assert.equal(stats2027.kpiEntryCount, 1);
  assert.ok(stats2027.rawBytes > 0);
});

test('Prioritas 1: getWorkspaceSyncRevision for year="All" tracks single-year project and KPI mutations', async () => {
  const db = createTestDb();
  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const token = mgrLogin.data!.token;

  await createWorkspaceProject(db, {
    bearerToken: token,
    project: makeSampleProject({ id: 'all-sync-1', kodeProject: 'MTPP26-ALL-1', year: '2026' }),
    seedProjects: [],
  });

  const revAllBefore = await getWorkspaceSyncRevision(db, { bearerToken: token, year: 'All' });
  assert.equal(revAllBefore.ok, true);

  // Single-year project mutation in 2026 must advance projectsRev for year='All'
  await createWorkspaceProject(db, {
    bearerToken: token,
    project: makeSampleProject({ id: 'all-sync-2', kodeProject: 'MTPP26-ALL-2', year: '2026' }),
    seedProjects: [],
  });
  const revAllAfterProj = await getWorkspaceSyncRevision(db, { bearerToken: token, year: 'All' });
  assert.equal(revAllAfterProj.ok, true);
  assert.notEqual(revAllAfterProj.data?.projectsRev, revAllBefore.data?.projectsRev);

  // Single-year KPI mutation in 2026 must advance kpisRev for year='All'
  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: token,
    picKey: 'YUDI',
    year: '2026',
    month: 'Mar',
    section: 'MTPP',
    data: { kaizenEntries: [], slaEntries: [], docScore: 92 },
    seedProjects: [],
  });
  const revAllAfterKpi = await getWorkspaceSyncRevision(db, { bearerToken: token, year: 'All' });
  assert.equal(revAllAfterKpi.ok, true);
  assert.notEqual(revAllAfterKpi.data?.kpisRev, revAllAfterProj.data?.kpisRev);
});

test('Prioritas 1: team section transfer updates kpi_yearly.section in D1 and syncs Section Head visibility + kpisRev', async () => {
  const db = createTestDb();
  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const riniLogin = await loginWithPassword(db, { username: 'rini', password: DEFAULT_PASS }); // NPL Section Head
  const meliaLogin = await loginWithPassword(db, { username: 'melia', password: DEFAULT_PASS }); // MTPP Section Head
  const mgrToken = mgrLogin.data!.token;

  await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: mgrToken,
    picKey: 'YUDI',
    year: '2026',
    month: 'Jan',
    section: 'MTPP',
    data: { kaizenEntries: [], slaEntries: [], docScore: 94 },
    seedProjects: [],
  });

  // Before transfer: Melia (MTPP) sees Yudi's KPI; Rini (NPL) does NOT
  const meliaBefore = await listWorkspaceKPIs(db, { bearerToken: meliaLogin.data!.token, year: '2026' });
  const riniBefore = await listWorkspaceKPIs(db, { bearerToken: riniLogin.data!.token, year: '2026' });
  assert.ok(meliaBefore.data?.manualKPIs?.YUDI?.['2026-Jan']);
  assert.equal(riniBefore.data?.manualKPIs?.YUDI, undefined);

  const revBefore = await getWorkspaceSyncRevision(db, { bearerToken: mgrToken, year: '2026' });

  // Transfer YUDI from MTPP -> NPL via syncUsersDirectory
  const boot = await getWorkspaceBootstrap(db, { bearerToken: mgrToken, year: '2026', seedProjects: [] });
  const updatedUsers = (boot.data?.users || []).map((u) =>
    u.username === 'yudi' ? { ...u, section: 'NPL' as const, allowedSections: ['NPL' as const] } : u
  );
  const syncRes = await syncUsersDirectory(db, {
    bearerToken: mgrToken,
    users: updatedUsers,
  });
  assert.equal(syncRes.ok, true);

  // After transfer: kpisRev bumped, Rini (NPL) now sees Yudi's KPI, and Melia (MTPP) no longer does
  const revAfter = await getWorkspaceSyncRevision(db, { bearerToken: mgrToken, year: '2026' });
  assert.notEqual(revAfter.data?.kpisRev, revBefore.data?.kpisRev);

  const meliaAfter = await listWorkspaceKPIs(db, { bearerToken: meliaLogin.data!.token, year: '2026' });
  const riniAfter = await listWorkspaceKPIs(db, { bearerToken: riniLogin.data!.token, year: '2026' });
  assert.ok(riniAfter.data?.manualKPIs?.YUDI?.['2026-Jan']);
  assert.equal(meliaAfter.data?.manualKPIs?.YUDI, undefined);
});

test('Prioritas 2: lightweight getWorkspacePicProjectCounts preserves exact active/closed counts, 100%-progress auto-close, multi-PIC, and RBAC', async () => {
  const db = createTestDb();
  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const meliaLogin = await loginWithPassword(db, { username: 'melia', password: DEFAULT_PASS });
  const yudiLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });
  const mgrToken = mgrLogin.data!.token;

  await createWorkspaceProject(db, {
    bearerToken: mgrToken,
    project: makeSampleProject({
      id: 'cnt-1',
      kodeProject: 'MTPP26-CNT-1',
      section: 'MTPP',
      pic: 'YUDI, NAUFAL',
      picKeys: ['YUDI', 'NAUFAL'],
      status: 'On-Going',
      progress: 40,
      steps: Array(14).fill(false),
    }),
    seedProjects: [],
  });
  await createWorkspaceProject(db, {
    bearerToken: mgrToken,
    project: makeSampleProject({
      id: 'cnt-2',
      kodeProject: 'MTPP26-CNT-2',
      section: 'MTPP',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      status: 'Completed',
      progress: 100,
      steps: Array(14).fill(true),
    }),
    seedProjects: [],
  });
  await createWorkspaceProject(db, {
    bearerToken: mgrToken,
    project: makeSampleProject({
      id: 'cnt-3',
      kodeProject: 'MTPP26-CNT-3',
      section: 'MTPP',
      pic: 'NAUFAL',
      picKeys: ['NAUFAL'],
      status: 'Hold/Cancel',
      progress: 20,
      steps: Array(14).fill(false),
    }),
    seedProjects: [],
  });
  await createWorkspaceProject(db, {
    bearerToken: mgrToken,
    project: makeSampleProject({
      id: 'cnt-4',
      kodeProject: 'NPL26-CNT-1',
      section: 'NPL',
      pic: 'JAFAR',
      picKeys: ['JAFAR'],
      status: 'On-Going',
      progress: 50,
      steps: Array(14).fill(false),
    }),
    seedProjects: [],
  });

  // Manager sees all sections
  const mgrAll = await getWorkspacePicProjectCounts(db, { bearerToken: mgrToken });
  assert.equal(mgrAll.ok, true);
  const allMap = mgrAll.data!.counts as Record<string, { active: number; closed: number }>;
  assert.deepEqual(allMap.YUDI, { active: 1, closed: 1 });
  assert.deepEqual(allMap.NAUFAL, { active: 1, closed: 1 });
  assert.deepEqual(allMap.JAFAR, { active: 1, closed: 0 });

  // Single-PIC query matches all-PIC map 1:1
  const singleYudi = await getWorkspacePicProjectCounts(db, { bearerToken: mgrToken, picKey: 'YUDI' });
  assert.equal(singleYudi.ok, true);
  assert.deepEqual(singleYudi.data!.counts, { active: 1, closed: 1 });

  // Section Head (MTPP) sees MTPP PICs only, never NPL's JAFAR
  const meliaAll = await getWorkspacePicProjectCounts(db, { bearerToken: meliaLogin.data!.token });
  assert.equal(meliaAll.ok, true);
  const meliaMap = meliaAll.data!.counts as Record<string, { active: number; closed: number }>;
  assert.deepEqual(meliaMap.YUDI, { active: 1, closed: 1 });
  assert.equal(meliaMap.JAFAR, undefined);

  // PIC / Staff (YUDI) sees only projects assigned to YUDI (cannot see NAUFAL's solo Hold/Cancel project)
  const yudiAll = await getWorkspacePicProjectCounts(db, { bearerToken: yudiLogin.data!.token });
  assert.equal(yudiAll.ok, true);
  const yudiMap = yudiAll.data!.counts as Record<string, { active: number; closed: number }>;
  assert.deepEqual(yudiMap.YUDI, { active: 1, closed: 1 });
  assert.deepEqual(yudiMap.NAUFAL, { active: 1, closed: 0 }); // Shared project cnt-1 only
  assert.equal(yudiMap.JAFAR, undefined);
});

test('Tahap 2 Optimistic Locking: stale expectedUpdatedAt returns 409 VERSION_CONFLICT with serverProject, and forceOverwrite succeeds', async () => {
  const db = createTestDb();
  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const token = mgrLogin.data!.token;

  const created = await createWorkspaceProject(db, {
    bearerToken: token,
    project: makeSampleProject({
      id: 'opt-lock-1',
      kodeProject: 'MTPP26-LOCK-1',
      namaProject: 'Versi Awal',
      pic: 'YUDI',
      year: '2026',
    }),
    seedProjects: [],
  });
  assert.equal(created.ok, true);
  const v1UpdatedAt = created.data!.project.updatedAt!;
  assert.ok(v1UpdatedAt);

  // User A saves with matching expectedUpdatedAt -> succeeds and advances updatedAt
  await new Promise((r) => setTimeout(r, 15));
  const updateA = await updateWorkspaceProject(db, {
    bearerToken: token,
    projectId: 'opt-lock-1',
    project: { ...created.data!.project, namaProject: 'Versi A' },
    expectedUpdatedAt: v1UpdatedAt,
  });
  assert.equal(updateA.ok, true);
  assert.equal(updateA.status, 200);
  assert.equal(updateA.data?.project.namaProject, 'Versi A');
  assert.notEqual(updateA.data?.project.updatedAt, v1UpdatedAt);

  // User B saves with stale v1UpdatedAt -> rejected with 409 VERSION_CONFLICT + latest serverProject
  const updateB = await updateWorkspaceProject(db, {
    bearerToken: token,
    projectId: 'opt-lock-1',
    project: { ...created.data!.project, namaProject: 'Versi B Stale' },
    expectedUpdatedAt: v1UpdatedAt,
  });
  assert.equal(updateB.ok, false);
  assert.equal(updateB.status, 409);
  assert.equal(updateB.conflictCode, 'VERSION_CONFLICT');
  assert.equal(updateB.serverProject?.namaProject, 'Versi A');

  // User B explicitly confirms forceOverwrite -> succeeds
  const updateForce = await updateWorkspaceProject(db, {
    bearerToken: token,
    projectId: 'opt-lock-1',
    project: { ...created.data!.project, namaProject: 'Versi B Force' },
    expectedUpdatedAt: v1UpdatedAt,
    forceOverwrite: true,
  });
  assert.equal(updateForce.ok, true);
  assert.equal(updateForce.status, 200);
  assert.equal(updateForce.data?.project.namaProject, 'Versi B Force');
});

test('Tahap 3 RBAC: Admin R&D owns System/WA/Archive/Delete while Tim & Akun stays Manager-only and Manager gets Read-Only Audit Trail', async () => {
  const db = createTestDb();
  const mgrLogin = await loginWithPassword(db, { username: 'dyah', password: DEFAULT_PASS });
  const adminLogin = await loginWithPassword(db, { username: 'radit', password: DEFAULT_PASS });
  const staffLogin = await loginWithPassword(db, { username: 'yudi', password: DEFAULT_PASS });
  const mgrToken = mgrLogin.data!.token;
  const adminToken = adminLogin.data!.token;
  const staffToken = staffLogin.data!.token;

  // 1. Admin R&D CAN access /api/system/status and record weekly WA reminder ack
  const adminStatus = await getAdminSystemStatus(db, {
    bearerToken: adminToken,
    envDefaultPassword: 'SecureProdPass2026!',
  });
  assert.equal(adminStatus.ok, true);
  assert.equal(adminStatus.data?.status.defaultPasswordConfigured, true);
  assert.equal(adminStatus.data?.status.waReminderAck, null);

  const waAck = await recordWaReminderAck(db, {
    bearerToken: adminToken,
    weekKey: '2026-W25',
    note: 'Terkirim ke Grup R&D',
  });
  assert.equal(waAck.ok, true);
  assert.equal(waAck.data?.waReminderAck.weekKey, '2026-W25');

  const adminStatusAfter = await getAdminSystemStatus(db, { bearerToken: adminToken });
  assert.equal(adminStatusAfter.data?.status.waReminderAck?.weekKey, '2026-W25');

  // 2. Manager R&D & PIC/Staff are blocked (403) from Admin-only System/WA endpoints
  const mgrStatusDenied = await getAdminSystemStatus(db, { bearerToken: mgrToken });
  assert.equal(mgrStatusDenied.ok, false);
  assert.equal(mgrStatusDenied.status, 403);

  const mgrWaDenied = await recordWaReminderAck(db, {
    bearerToken: mgrToken,
    weekKey: '2026-W25',
  });
  assert.equal(mgrWaDenied.ok, false);
  assert.equal(mgrWaDenied.status, 403);

  const staffStatusDenied = await getAdminSystemStatus(db, { bearerToken: staffToken });
  assert.equal(staffStatusDenied.ok, false);
  assert.equal(staffStatusDenied.status, 403);

  // 3. Admin R&D CAN add custom year and delete individual projects (logged as project_delete)
  const adminAddYr = await addWorkspaceCustomYear(db, {
    bearerToken: adminToken,
    year: '2028',
    seedProjects: [],
  });
  assert.equal(adminAddYr.ok, true);

  const created = await createWorkspaceProject(db, {
    bearerToken: adminToken,
    project: makeSampleProject({
      id: 'admin-del-1',
      kodeProject: 'NPL26-DEL-1',
      section: 'NPL',
      pic: 'JAFAR',
      year: '2026',
    }),
    seedProjects: [],
  });
  assert.equal(created.ok, true);

  const adminDel = await deleteWorkspaceProject(db, {
    bearerToken: adminToken,
    projectId: 'admin-del-1',
  });
  assert.equal(adminDel.ok, true);

  // 4. Admin R&D STILL CANNOT manage Tim & Akun (403), while Manager R&D CAN save normalized whatsappNumber
  const bootMgr = await getWorkspaceBootstrap(db, { bearerToken: mgrToken, year: '2026', seedProjects: [] });
  const usersWithWa = (bootMgr.data?.users || []).map((u) =>
    u.username === 'yudi' ? { ...u, whatsappNumber: '0812-3456-7890' } : u
  );

  const adminSyncDenied = await syncUsersDirectory(db, {
    bearerToken: adminToken,
    users: usersWithWa,
  });
  assert.equal(adminSyncDenied.ok, false);
  assert.equal(adminSyncDenied.status, 403);

  const mgrSyncOk = await syncUsersDirectory(db, {
    bearerToken: mgrToken,
    users: usersWithWa,
  });
  assert.equal(mgrSyncOk.ok, true);
  const yudiSynced = mgrSyncOk.data?.users.find((u) => u.username === 'yudi');
  assert.equal(yudiSynced?.whatsappNumber, '6281234567890');

  // 5. Both Admin R&D and Manager R&D can view Audit Trail (including wa_reminder & project_delete)
  const mgrLogs = await listWorkspaceActivityLogs(db, { bearerToken: mgrToken, limit: 20 });
  assert.equal(mgrLogs.ok, true);
  assert.ok(mgrLogs.data?.logs.some((l) => l.actionType === 'wa_reminder'));
  assert.ok(mgrLogs.data?.logs.some((l) => l.actionType === 'project_delete'));

  const adminLogs = await listWorkspaceActivityLogs(db, { bearerToken: adminToken, limit: 20 });
  assert.equal(adminLogs.ok, true);
  assert.ok(adminLogs.data?.logs.length >= 2);
});










