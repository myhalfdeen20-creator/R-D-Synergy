import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKPIDocId,
  createLocalDataStore,
  kpiDocsToRecord,
  recordToKPIDocs,
  StorageBackend,
} from './dataStore';
import { Project, SLA_STEPS } from '../types';
import { getUserById } from '../auth/users';
import { buildYearlyBackup } from '../utils';

function createMemoryStorage(initial: Record<string, string> = {}): StorageBackend {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeSeedProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'P-1',
    kodeProject: 'MTPP26-01',
    namaProject: 'Retort Trial',
    section: 'MTPP',
    kategori: 'Medium',
    requestBy: 'CORP',
    pic: 'YUDI, NAUFAL',
    targetPenyelesaian: '2026-06-30',
    progress: 50,
    status: 'On-Going',
    delayDays: 0,
    notes: '',
    steps: Array(SLA_STEPS.length).fill(false),
    actualDates: {},
    ...overrides,
  };
}

test('dataStore migrates legacy v2 array projects and flat KPIs into v3 indexed documents', async () => {
  const legacyProjects = [
    makeSeedProject({ id: 'LEGACY-1', pic: 'yudi; naufal', targetPenyelesaian: '2026-05-15' }),
  ];
  const legacyKPIs = {
    YUDI: {
      '2026-Jan': { kaizenEntries: [{ id: 'k1', desc: 'SOP baru', impact: 'Cepat' }], slaEntries: [], docScore: 90 },
      '2026-Feb': { kaizenEntries: [], slaEntries: [], docScore: 85 },
    },
  };

  const storage = createMemoryStorage({
    rd_synergy_projects_v2: JSON.stringify(legacyProjects),
    rd_synergy_manual_kpis_v2: JSON.stringify(legacyKPIs),
  });

  const store = createLocalDataStore(storage, []);
  const projects = await store.listProjects({ year: '2026' });
  assert.equal(projects.length, 1);
  assert.equal(projects[0].year, '2026');
  assert.deepEqual(projects[0].picKeys, ['YUDI', 'NAUFAL']);

  // Both Jan & Feb 2026 for YUDI are consolidated into 1 EmployeeYearKPIDoc
  const docs = await store.listKPIDocs({ year: '2026' });
  assert.equal(docs.length, 1);
  assert.equal(docs[0].id, buildKPIDocId('YUDI', '2026'));
  assert.equal(docs[0].months.Jan.docScore, 90);
  assert.equal(docs[0].months.Feb.docScore, 85);
});

test('dataStore listProjects enforces year and RBAC user scoping', async () => {
  const seeds: Project[] = [
    makeSeedProject({ id: 'MTPP-26', section: 'MTPP', pic: 'YUDI', targetPenyelesaian: '2026-04-01' }),
    makeSeedProject({ id: 'MTPP-27', section: 'MTPP', pic: 'NAUFAL', targetPenyelesaian: '2027-04-01' }),
    makeSeedProject({ id: 'NPL-26', section: 'NPL', pic: 'JAFAR', targetPenyelesaian: '2026-04-01' }),
  ];

  const store = createLocalDataStore(createMemoryStorage(), seeds);
  const manager = getUserById('dyah-tantri')!;
  const mtppHead = getUserById('melia-trirachma')!;
  const yudi = getUserById('yudi')!;

  const manager2026 = await store.listProjects({ year: '2026', user: manager });
  assert.deepEqual(manager2026.map((p) => p.id).sort(), ['MTPP-26', 'NPL-26']);

  const head2026 = await store.listProjects({ year: '2026', user: mtppHead });
  assert.deepEqual(head2026.map((p) => p.id), ['MTPP-26']);

  const yudiAll = await store.listProjects({ year: 'All', user: yudi });
  assert.deepEqual(yudiAll.map((p) => p.id), ['MTPP-26']);
});

test('dataStore granular CRUD creates, updates, deletes single projects and packs KPI months into 1 yearly doc', async () => {
  const store = createLocalDataStore(createMemoryStorage(), []);

  const created = await store.createProject(
    makeSeedProject({ id: 'NEW-1', kodeProject: 'IMP26-01', section: 'IMP', pic: 'AIDA', targetPenyelesaian: '2026-08-10' })
  );
  assert.equal(created.year, '2026');
  assert.deepEqual(created.picKeys, ['AIDA']);
  assert.ok(created.updatedAt);

  const updated = await store.updateProject({
    ...created,
    targetPenyelesaian: '2027-01-15',
    pic: 'AIDA, RUBI',
  });
  assert.equal(updated.year, '2027');
  assert.deepEqual(updated.picKeys, ['AIDA', 'RUBI']);
  assert.equal((await store.listProjects({ year: '2026' })).length, 0);
  assert.equal((await store.listProjects({ year: '2027' })).length, 1);

  // Save 2 months for same PIC/year -> stays 1 doc
  await store.saveEmployeeMonthKPI('AIDA', '2026', 'Jan', {
    kaizenEntries: [{ id: 'k1', desc: 'Kaizen Jan', impact: '5%' }],
    slaEntries: [],
    docScore: 88,
  });
  await store.saveEmployeeMonthKPI('AIDA', '2026', 'Feb', {
    kaizenEntries: [],
    slaEntries: [{ id: 's1', desc: 'SLA Feb' }],
    docScore: 92,
  });

  const kpiDocs = await store.listKPIDocs({ year: '2026', employeeKeys: ['AIDA'] });
  assert.equal(kpiDocs.length, 1);
  assert.equal(kpiDocs[0].id, 'AIDA__2026');
  assert.equal(kpiDocs[0].months.Jan.docScore, 88);
  assert.equal(kpiDocs[0].months.Feb.docScore, 92);

  const flatRecord = kpiDocsToRecord(kpiDocs);
  assert.equal(flatRecord.AIDA['2026-Jan'].docScore, 88);
  assert.equal(flatRecord.AIDA['2026-Feb'].docScore, 92);
  assert.equal(Object.keys(recordToKPIDocs(flatRecord)).length, 1);

  await store.deleteProject('NEW-1');
  assert.equal((await store.listProjects({ year: 'All' })).length, 0);
});

test('dataStore deleteYear and restoreYearlyBackup isolate target year cleanly', async () => {
  const seeds: Project[] = [
    makeSeedProject({ id: 'P26', targetPenyelesaian: '2026-03-10' }),
    makeSeedProject({ id: 'P27', targetPenyelesaian: '2027-03-10' }),
  ];
  const store = createLocalDataStore(createMemoryStorage(), seeds);
  await store.saveEmployeeMonthKPI('YUDI', '2026', 'Jan', { kaizenEntries: [], slaEntries: [], docScore: 90 });
  await store.saveEmployeeMonthKPI('YUDI', '2027', 'Jan', { kaizenEntries: [], slaEntries: [], docScore: 70 });

  const del = await store.deleteYear('2027');
  assert.equal(del.removedProjects, 1);
  assert.equal(del.removedKPIEntries, 1);
  assert.equal((await store.listProjects({ year: '2027' })).length, 0);
  assert.equal((await store.listProjects({ year: '2026' })).length, 1);

  const backup2027 = buildYearlyBackup(
    '2027',
    [makeSeedProject({ id: 'P27-RESTORED', targetPenyelesaian: '2027-09-01' })],
    { YUDI: { '2027-Mar': { kaizenEntries: [], slaEntries: [], docScore: 95 } } }
  );

  await store.restoreYearlyBackup(backup2027, 'replace');
  const after2027 = await store.listProjects({ year: '2027' });
  const after2026 = await store.listProjects({ year: '2026' });
  assert.deepEqual(after2027.map((p) => p.id), ['P27-RESTORED']);
  assert.deepEqual(after2026.map((p) => p.id), ['P26']);

  const kpis2027 = await store.listKPIs({ year: '2027' });
  assert.equal(kpis2027.YUDI['2027-Mar'].docScore, 95);
});

test('dataStore persists team directory and performs cross-year active project handover safely', async () => {
  const seeds: Project[] = [
    makeSeedProject({ id: 'Y26-ACT', pic: 'YUDI', status: 'On-Going', targetPenyelesaian: '2026-06-30' }),
    makeSeedProject({ id: 'Y27-OVR', pic: 'YUDI, NAUFAL', status: 'Overdue', targetPenyelesaian: '2027-02-15' }),
    makeSeedProject({ id: 'Y26-DONE', pic: 'YUDI', status: 'Completed', targetPenyelesaian: '2026-03-10' }),
  ];

  const storage = createMemoryStorage();
  const store = createLocalDataStore(storage, seeds);

  // Initial team directory loads all 18 seeded accounts with default active status
  const initialUsers = store.loadTeamDirectory();
  assert.equal(initialUsers.length, 18);
  assert.equal(initialUsers.every((u) => u.status === 'active'), true);

  // Save a new member into directory and verify persistence
  const nextUsers = [
    ...initialUsers,
    {
      id: 'budi-santoso',
      fullName: 'Budi Santoso',
      picKey: 'BUDI.S',
      role: 'PIC / Staff' as const,
      section: 'MTPP' as const,
      title: 'PIC MTPP',
      initials: 'BS',
      status: 'active' as const,
    },
  ];
  await store.saveTeamDirectory(nextUsers);
  const reloaded = store.loadTeamDirectory();
  assert.equal(reloaded.length, 19);
  assert.equal(reloaded.find((u) => u.id === 'budi-santoso')?.picKey, 'BUDI.S');

  // Legacy stored directory missing LAB & Admin R&D safely merges new seed accounts without wiping existing status
  const legacy15 = initialUsers
    .filter((u) => !['radit', 'mutia', 'nanda'].includes(u.id))
    .map((u) => (u.id === 'yudi' ? { ...u, status: 'inactive' as const } : u));
  const legacyStorage = createMemoryStorage({
    rd_synergy_team_directory_v1: JSON.stringify(legacy15),
  });
  const legacyStore = createLocalDataStore(legacyStorage, []);
  const migratedUsers = legacyStore.loadTeamDirectory();
  assert.equal(migratedUsers.length, 18);
  assert.equal(migratedUsers.find((u) => u.id === 'yudi')?.status, 'inactive');
  assert.equal(migratedUsers.find((u) => u.id === 'radit')?.role, 'Admin R&D');
  assert.equal(migratedUsers.find((u) => u.id === 'radit')?.section, 'ADM');
  assert.equal(migratedUsers.find((u) => u.id === 'mutia')?.section, 'LAB');
  assert.equal(migratedUsers.find((u) => u.id === 'nanda')?.section, 'LAB');

  // Legacy stored Radit with section 'All' migrates safely to section 'ADM' while preserving custom email
  const prevRaditAll = initialUsers.map((u) =>
    u.id === 'radit' ? { ...u, section: 'All' as const, title: 'Admin R&D', email: 'radit@rd.co.id' } : u
  );
  const raditAllStorage = createMemoryStorage({
    rd_synergy_team_directory_v1: JSON.stringify(prevRaditAll),
  });
  const raditAllStore = createLocalDataStore(raditAllStorage, []);
  const migratedRadit = raditAllStore.loadTeamDirectory().find((u) => u.id === 'radit');
  assert.equal(migratedRadit?.section, 'ADM');
  assert.equal(migratedRadit?.title, 'Admin R&D · ADM');
  assert.equal(migratedRadit?.email, 'radit@rd.co.id');

  // Handover active projects across 2026 & 2027 from YUDI -> BUDI.S
  const handover = await store.handoverActiveProjects('YUDI', 'BUDI.S', 'Resign');
  assert.equal(handover.updatedCount, 2);
  assert.equal(handover.skippedClosedCount, 1);

  const allAfter = await store.listProjects({ year: 'All' });
  const p26Act = allAfter.find((p) => p.id === 'Y26-ACT')!;
  const p27Ovr = allAfter.find((p) => p.id === 'Y27-OVR')!;
  const p26Done = allAfter.find((p) => p.id === 'Y26-DONE')!;

  assert.equal(p26Act.pic, 'BUDI.S');
  assert.match(p26Act.notes, /YUDI → BUDI\.S/);
  assert.equal(p27Ovr.pic, 'BUDI.S, NAUFAL');
  assert.equal(p26Done.pic, 'YUDI');
});

test('Prioritas 0: meta/years reads available years in 1 read without scanning projects/KPIs and auto-syncs on mutations', async () => {
  const map = new Map<string, string>();
  const readCounts = new Map<string, number>();
  const trackedStorage: StorageBackend = {
    getItem: (key) => {
      readCounts.set(key, (readCounts.get(key) || 0) + 1);
      return map.get(key) ?? null;
    },
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };

  // Seed initial store so meta/years is populated
  const bootstrapStore = createLocalDataStore(trackedStorage, [
    makeSeedProject({ id: 'P26', targetPenyelesaian: '2026-05-10' }),
  ]);
  const initialYears = await bootstrapStore.listAvailableYears();
  assert.deepEqual(initialYears, ['2026']);

  // Simulate a fresh reload reading already-persisted storage
  readCounts.clear();
  const freshStore = createLocalDataStore(trackedStorage, []);
  const meta = await freshStore.getYearsMetadata();
  const yearsAgain = await freshStore.listAvailableYears();

  assert.deepEqual(meta.years, ['2026']);
  assert.deepEqual(yearsAgain, ['2026']);
  // Zero scans of projects or KPI collections!
  assert.equal(readCounts.get('rd_synergy_projects_v3') || 0, 0);
  assert.equal(readCounts.get('rd_synergy_kpi_yearly_v3') || 0, 0);
  // Single read of meta/years, second call served from RAM cache
  assert.equal(readCounts.get('rd_synergy_meta_years_v1'), 1);

  // Mutations keep meta/years automatically synced
  await freshStore.createProject(
    makeSeedProject({ id: 'P28', targetPenyelesaian: '2028-04-01' })
  );
  await freshStore.saveEmployeeMonthKPI('YUDI', '2029', 'Jan', {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 90,
  });
  await freshStore.addCustomYear('2030');
  assert.deepEqual(await freshStore.listAvailableYears(), ['2026', '2028', '2029', '2030']);

  await freshStore.deleteYear('2030');
  assert.deepEqual(await freshStore.listAvailableYears(), ['2026', '2028', '2029']);
});

test('Prioritas 0: KPI documents index section for section-scoped queries and loadTeamDirectoryAsync resolves directory', async () => {
  const store = createLocalDataStore(createMemoryStorage(), []);

  await store.saveEmployeeMonthKPI('YUDI', '2026', 'Jan', {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 91,
  });
  await store.saveEmployeeMonthKPI('JAFAR', '2026', 'Jan', {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 84,
  });

  const mtppDocs = await store.listKPIDocs({ year: '2026', section: 'MTPP' });
  assert.equal(mtppDocs.length, 1);
  assert.equal(mtppDocs[0].picKey, 'YUDI');
  assert.equal(mtppDocs[0].section, 'MTPP');

  const nplDocs = await store.listKPIDocs({ year: '2026', section: 'NPL' });
  assert.equal(nplDocs.length, 1);
  assert.equal(nplDocs[0].picKey, 'JAFAR');
  assert.equal(nplDocs[0].section, 'NPL');

  const asyncUsers = await store.loadTeamDirectoryAsync();
  assert.equal(asyncUsers.length, 18);
  assert.equal(asyncUsers.some((u) => u.picKey === 'YUDI'), true);
});

