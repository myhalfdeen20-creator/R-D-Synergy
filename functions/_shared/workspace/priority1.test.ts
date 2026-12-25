import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createNodeSqliteD1Adapter } from '../../../server/sqliteD1Adapter';
import type { D1Database, D1PreparedStatement } from '../d1Types';
import { ensureSeeded, getAuthenticatedUser, loginWithPassword } from '../authStore';
import { ensureWorkspaceSeeded } from './core';
import { importWorkspaceIPP, listWorkspaceKPIs, saveWorkspaceEmployeeMonthKPI } from './kpis';
import { checkDuplicateWorkspaceProjectCode } from './projects';
import { importWorkspaceProjects } from './backupImport';
import type { Project } from '../../../src/types';

function createInstrumentedD1(sqlite: DatabaseSync) {
  const base = createNodeSqliteD1Adapter(sqlite);
  const queries: string[] = [];

  const wrapStatement = (sql: string, stmt: D1PreparedStatement): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return wrapStatement(sql, stmt.bind(...values));
    },
    first<T = Record<string, unknown>>(colName?: string) {
      queries.push(sql);
      return stmt.first<T>(colName);
    },
    run() {
      queries.push(sql);
      return stmt.run();
    },
    all<T = Record<string, unknown>>() {
      queries.push(sql);
      return stmt.all<T>();
    },
  });

  const db: D1Database = {
    prepare(query: string) {
      return wrapStatement(query, base.prepare(query));
    },
    exec(query: string) {
      queries.push(query);
      return base.exec(query);
    },
    batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]) {
      return base.batch<T>(statements);
    },
  };

  return { db, queries, clearQueries: () => { queries.length = 0; } };
}

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: 'p-default',
    kodeProject: 'RD-001',
    namaProject: 'Test Project',
    section: 'RTL',
    kategori: 'Medium',
    requestBy: 'Marketing',
    pic: 'GERRY',
    targetPenyelesaian: '2026-06-15',
    year: '2026',
    progress: 50,
    status: 'On-Going',
    delayDays: 0,
    notes: '',
    steps: new Array(14).fill(false),
    ...overrides,
  };
}

async function setupSeededDb() {
  const sqlite = new DatabaseSync(':memory:');
  const { db, queries, clearQueries } = createInstrumentedD1(sqlite);
  await ensureSeeded(db, 'testpass123');
  await ensureWorkspaceSeeded(db, { seedProjects: [] });
  const loginRes = await loginWithPassword(db, {
    username: 'dyah',
    password: 'testpass123',
    envDefaultPassword: 'testpass123',
  });
  assert.equal(loginRes.ok, true);
  assert.ok(loginRes.data?.token);
  return { sqlite, db, queries, clearQueries, managerToken: loginRes.data.token };
}

test('importWorkspaceIPP preserves rtlStaff, rtlSectionHead, nplStaff and Kaizen/SLA fields', async () => {
  const { db, managerToken } = await setupSeededDb();

  const rtlStaffImport = await importWorkspaceIPP(db, {
    bearerToken: managerToken,
    picKey: 'GERRY',
    year: '2026',
    section: 'RTL',
    importScope: 'rtl-staff',
    projectSyncMode: 'kpi-only',
    projects: [
      makeProject({
        id: 'ipp-gerry-1',
        kodeProject: 'RTL-001',
        section: 'RTL',
        pic: 'GERRY',
        rtlMeta: { rtlStatus: 'ON GOING' },
      }),
    ],
    months: {
      Jan: {
        kaizenEntries: [
          { id: 'kz-1', desc: 'SOP faster', impact: 'Time saved', date: '2026-01-12' },
        ],
        slaEntries: [
          {
            id: 'sla-1',
            desc: 'Support store tasting',
            date: '2026-01-14',
            targetDays: 3,
            actualDays: 2,
            status: 'OK',
          },
        ],
        docScore: 95,
        behavior: { resp: 90, pos: 90, exc: 90, compas: 90, team: 90 },
        costTrials: [],
        rtlStaff: {
          zeroClosedProjectMonth: false,
          kaizenActualOverride: 2,
          kaizenNote: '2 improvement done',
          slaActivities: [
            {
              id: 'rsla-1',
              date: '2026-01-10',
              pic: 'gerry',
              activity: 'Sampling outlet',
              standard: 3,
              actual: 2,
              note: 'On time',
            },
          ],
          auditEntry: { quarter: 'Q1', auditedProject: 'Beef Bowl', actual: 98, note: 'Good' },
        },
      },
    },
  });

  assert.equal(rtlStaffImport.ok, true);
  assert.equal(rtlStaffImport.data?.summary.rtlOnGoingCount, 1);
  const janRtl = rtlStaffImport.data?.doc.months.Jan;
  assert.equal(janRtl?.kaizenEntries[0]?.date, '2026-01-12');
  assert.equal(janRtl?.slaEntries[0]?.date, '2026-01-14');
  assert.equal(janRtl?.slaEntries[0]?.targetDays, 3);
  assert.equal(janRtl?.slaEntries[0]?.actualDays, 2);
  assert.equal(janRtl?.slaEntries[0]?.status, 'OK');
  assert.equal(janRtl?.rtlStaff?.kaizenActualOverride, 2);
  assert.equal(janRtl?.rtlStaff?.slaActivities?.[0]?.pic, 'GERRY');
  assert.equal(janRtl?.rtlStaff?.auditEntry?.actual, 98);

  const rtlShImport = await importWorkspaceIPP(db, {
    bearerToken: managerToken,
    picKey: 'RIFKY',
    year: '2026',
    section: 'RTL',
    importScope: 'rtl-section-head',
    projectSyncMode: 'kpi-only',
    projects: [],
    months: {
      Feb: {
        kaizenEntries: [],
        slaEntries: [],
        docScore: 90,
        behavior: { resp: 88, pos: 88, exc: 88, compas: 88, team: 88 },
        costTrials: [],
        rtlSectionHead: {
          headcount: 1.5,
          culinaryEntry: { specTitle: 'Matcha Tart', standard: 1, actual: 1, note: 'Approved' },
          disciplinaryEntries: [
            { id: 'd1', employeeName: 'Gerry', lateCount: 0, absentCount: 0 },
          ],
          alignmentSubRows: [
            { id: 'a1', indicator: 'Cost review', standard: '20', achievement: '18', index: 1 },
          ],
        },
      },
    },
  });

  assert.equal(rtlShImport.ok, true);
  assert.equal(rtlShImport.data?.summary.rtlCulinaryCount, 1);
  assert.equal(rtlShImport.data?.doc.months.Feb?.rtlSectionHead?.culinaryEntry?.specTitle, 'Matcha Tart');
  assert.equal(rtlShImport.data?.doc.months.Feb?.rtlSectionHead?.alignmentSubRows?.[0]?.index, 1);

  const nplImport = await importWorkspaceIPP(db, {
    bearerToken: managerToken,
    picKey: 'YUDI',
    year: '2026',
    section: 'NPL',
    importScope: 'npl-staff',
    projectSyncMode: 'kpi-only',
    projects: [],
    months: {
      Mar: {
        kaizenEntries: [],
        slaEntries: [],
        docScore: 92,
        behavior: { resp: 91, pos: 91, exc: 91, compas: 91, team: 91 },
        costTrials: [],
        nplStaff: {
          workingDays: 22,
          recommendations: [{ id: 'r1', indicator: 'Reduce salt', note: 'Tested' }],
          launchEntries: [{ id: 'l1', menuName: 'Bento Deluxe', launchDate: '2026-03-20' }],
          docAudits: [
            { id: 'da1', period: 'Mar-Apr', auditName: 'Audit Q1', targetPct: 100, actualPct: 97 },
          ],
          costTrialForms: [
            {
              id: 'cf1',
              formType: 'main',
              projectName: 'Bento Deluxe',
              rows: [{ id: 'cr1', activity: 'Trial 1', date: '2026-03-05', cost: 250000 }],
            },
          ],
        },
      },
    },
  });

  assert.equal(nplImport.ok, true);
  assert.equal(nplImport.data?.summary.nplRecommendationCount, 1);
  assert.equal(nplImport.data?.summary.nplLaunchCount, 1);
  assert.equal(nplImport.data?.doc.months.Mar?.nplStaff?.launchEntries?.[0]?.menuName, 'Bento Deluxe');
  assert.equal(nplImport.data?.doc.months.Mar?.nplStaff?.docAudits?.[0]?.actualPct, 97);

  // Confirm round-trip persistence via listWorkspaceKPIs
  const fetched = await listWorkspaceKPIs(db, { bearerToken: managerToken, year: '2026' });
  assert.equal(fetched.ok, true);
  const gerryDoc = fetched.data?.docs.find((d) => d.picKey === 'GERRY');
  assert.equal(gerryDoc?.months.Jan?.rtlStaff?.kaizenActualOverride, 2);
  const yudiDoc = fetched.data?.docs.find((d) => d.picKey === 'YUDI');
  assert.equal(yudiDoc?.months.Mar?.nplStaff?.workingDays, 22);
});

test('saveWorkspaceEmployeeMonthKPI bounds malformed rtlStaff/nplStaff payloads cleanly', async () => {
  const { db, managerToken } = await setupSeededDb();
  const saveRes = await saveWorkspaceEmployeeMonthKPI(db, {
    bearerToken: managerToken,
    picKey: 'GERRY',
    year: '2026',
    month: 'Apr',
    section: 'RTL',
    data: {
      kaizenEntries: [{ id: 'k1', desc: 'x', impact: 'y', date: '2026-04-01' }],
      slaEntries: [{ id: 's1', desc: 'z', targetDays: 99999, actualDays: -5, status: 'OK' }],
      docScore: 100,
      behavior: { resp: 85, pos: 85, exc: 85, compas: 85, team: 85 },
      rtlStaff: {
        kaizenActualOverride: 9999,
        auditEntry: { quarter: 'INVALID', auditedProject: 'bad', actual: 50 },
      },
      nplStaff: {
        workingDays: 99,
        docAudits: [
          { id: 'd1', period: 'BAD_PERIOD', auditName: 'Test', targetPct: 150, actualPct: -10 },
        ],
      },
    },
  });

  assert.equal(saveRes.ok, true);
  const apr = saveRes.data?.doc.months.Apr;
  assert.equal(apr?.slaEntries[0]?.targetDays, 3650);
  assert.equal(apr?.slaEntries[0]?.actualDays, 0);
  assert.equal(apr?.rtlStaff?.kaizenActualOverride, 500);
  assert.equal(apr?.rtlStaff?.auditEntry, undefined);
  assert.equal(apr?.nplStaff?.workingDays, 31);
  assert.equal(apr?.nplStaff?.docAudits?.[0]?.period, 'Jan-Feb');
  assert.equal(apr?.nplStaff?.docAudits?.[0]?.targetPct, 100);
  assert.equal(apr?.nplStaff?.docAudits?.[0]?.actualPct, 0);
});

test('importWorkspaceIPP sync-selected pushes section filter to SQL and executes upsert before section-scoped delete', async () => {
  const { db, queries, clearQueries, managerToken } = await setupSeededDb();

  // Seed one stale RTL ipp-* project and one unrelated NPL project
  await db
    .prepare(
      `INSERT INTO projects (id, kode_project, year, section, pic, pic_keys_json, status, target_penyelesaian, data_json, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'ipp-rtl-stale',
      'RTL-OLD',
      '2026',
      'RTL',
      'GERRY',
      JSON.stringify(['GERRY']),
      'On-Going',
      '2026-02-01',
      JSON.stringify(makeProject({ id: 'ipp-rtl-stale', kodeProject: 'RTL-OLD', section: 'RTL', pic: 'GERRY' })),
      'seed',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z'
    )
    .run();

  await db
    .prepare(
      `INSERT INTO projects (id, kode_project, year, section, pic, pic_keys_json, status, target_penyelesaian, data_json, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      'ipp-npl-untouched',
      'NPL-999',
      '2026',
      'NPL',
      'YUDI',
      JSON.stringify(['YUDI']),
      'On-Going',
      '2026-02-01',
      JSON.stringify(makeProject({ id: 'ipp-npl-untouched', kodeProject: 'NPL-999', section: 'NPL', pic: 'YUDI' })),
      'seed',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z'
    )
    .run();

  clearQueries();
  const res = await importWorkspaceIPP(db, {
    bearerToken: managerToken,
    picKey: 'GERRY',
    year: '2026',
    section: 'RTL',
    importScope: 'rtl-staff',
    projectSyncMode: 'sync-selected',
    projects: [makeProject({ id: 'ipp-rtl-new', kodeProject: 'RTL-NEW', section: 'RTL', pic: 'GERRY' })],
    selectedHubSyncProjects: [
      makeProject({ id: 'ipp-rtl-new', kodeProject: 'RTL-NEW', section: 'RTL', pic: 'GERRY' }),
    ],
    // Attempt to delete both stale RTL and unrelated NPL project
    removeHubProjectIds: ['ipp-rtl-stale', 'ipp-npl-untouched'],
    months: { Jan: { kaizenEntries: [], slaEntries: [], docScore: 90, costTrials: [] } },
  });

  assert.equal(res.ok, true);
  // Confirm SQL pushed section = ? into fetchAllProjectsFromDb
  const fetchSql = queries.find((q) => q.includes('SELECT * FROM projects'));
  assert.ok(fetchSql && fetchSql.includes('year = ?') && fetchSql.includes('section = ?'));

  // Confirm upsert occurs BEFORE delete and delete includes AND section = ?
  const upsertIdx = queries.findIndex((q) => q.includes('INSERT INTO projects'));
  const deleteIdx = queries.findIndex((q) => q.includes('DELETE FROM projects'));
  assert.ok(upsertIdx >= 0);
  assert.ok(deleteIdx > upsertIdx);
  assert.ok(queries[deleteIdx].includes('AND section = ?'));

  // Unrelated NPL project must remain intact
  const nplRow = await db.prepare(`SELECT id FROM projects WHERE id = 'ipp-npl-untouched'`).first();
  assert.ok(nplRow);
});

test('importWorkspaceProjects pushes adjacent year IN clause into SQL', async () => {
  const { db, queries, clearQueries, managerToken } = await setupSeededDb();
  clearQueries();

  const res = await importWorkspaceProjects(db, {
    bearerToken: managerToken,
    section: 'RTL',
    year: '2026',
    mode: 'merge',
    projects: [makeProject({ id: 'imp-1', kodeProject: 'RTL-IMP-1', section: 'RTL', year: '2026' })],
  });

  assert.equal(res.ok, true);
  const selectSql = queries.find((q) => q.includes('SELECT * FROM projects'));
  assert.ok(selectSql);
  assert.ok(selectSql.includes('year IN (?, ?, ?, ?)'));
  assert.ok(selectSql.includes('section = ?'));
});

test('schema.sql includes idx_projects_year_code_nocase and SQLite planner uses it for duplicate check', async () => {
  const schemaPath = path.resolve(process.cwd(), 'cloudflare/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  assert.ok(schemaSql.includes('idx_projects_year_code_nocase'));

  const { sqlite, db } = await setupSeededDb();
  const plan = sqlite
    .prepare(
      `EXPLAIN QUERY PLAN SELECT id, section, pic, pic_keys_json, data_json
       FROM projects WHERE kode_project = ? COLLATE NOCASE AND year = ? LIMIT 25`
    )
    .all('RTL-001', '2026') as Array<{ detail: string }>;
  assert.ok(plan.some((p) => p.detail.includes('idx_projects_year_code_nocase')));

  // Cross-section check still behaves accurately for a Section Head
  const staffLogin = await loginWithPassword(db, {
    username: 'rifky',
    password: 'testpass123',
    envDefaultPassword: 'testpass123',
  });
  assert.equal(staffLogin.ok, true);
  const dup = await checkDuplicateWorkspaceProjectCode(db, {
    bearerToken: staffLogin.data!.token,
    kodeProject: 'NON-EXISTENT',
    section: 'RTL',
    year: '2026',
  });
  assert.equal(dup.ok, true);
  assert.equal(dup.data?.duplicate, false);
});

test('fresh isolate cold-start skips sqlite_master and PRAGMA table_info on already-seeded D1 DB', async () => {
  const sqlite = new DatabaseSync(':memory:');
  const setup = createInstrumentedD1(sqlite);
  await ensureSeeded(setup.db, 'testpass123');
  await ensureWorkspaceSeeded(setup.db, { seedProjects: [] });
  const loginRes = await loginWithPassword(setup.db, {
    username: 'dyah',
    password: 'testpass123',
    envDefaultPassword: 'testpass123',
  });
  assert.equal(loginRes.ok, true);
  const token = loginRes.data!.token;

  // Simulate a brand-new Worker isolate by wrapping the same SQLite DB in a new D1Database object
  const coldIsolate = createInstrumentedD1(sqlite);
  const userSession = await getAuthenticatedUser(coldIsolate.db, token, 'testpass123');
  assert.ok(userSession);
  await ensureWorkspaceSeeded(coldIsolate.db, { seedProjects: [] });

  assert.equal(
    coldIsolate.queries.some((q) => q.includes('sqlite_master')),
    false
  );
  assert.equal(
    coldIsolate.queries.some((q) => q.includes('PRAGMA table_info')),
    false
  );
  assert.equal(
    coldIsolate.queries.some((q) => q.includes('COUNT(*)')),
    false
  );
  // Expect strictly 2 queries total: 1 session+user JOIN + 1 app_meta seed flag PK lookup
  assert.equal(coldIsolate.queries.length, 2);
});
