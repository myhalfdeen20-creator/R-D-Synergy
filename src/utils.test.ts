import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeProject,
  normalizeActualDates,
  recalculateProjectMetrics,
  resolveProjectStatusForActiveDelay,
  getEffectiveProjectStatus,
  calculateDashboardStats,
  getQualitativeResultScore,
  getProjectKPI,
  calculateEmployeeKPI,
  buildCumulativeMonthlyKPI,
  calculateOverallSLACompliance,
  extractPICs,
  getMasterPICs,
  getSupportMonthKey,
  getMonthSupportData,
  getAvailableYears,
  buildYearlyBackup,
  parseYearlyBackup,
  applyYearlyBackup,
  applyExcelImport,
  calculateStorageEstimate,
  filterManualKPIsForEmployees,
  formatBytes,
  deleteYearData,
  getActiveStepCounts,
  getExtendDelayDays,
  applyTargetDateChange,
  getCompletedKpiProjectsForMonth,
  getWibTodayISO,
  isProjectPastTargetDate,
} from './utils';
import {
  buildActionWatchlist,
  buildExecutiveSummaryInsight,
  buildKPIGovernanceAudit,
  buildKPITrendSeries,
  buildLightweightTeamLoadSummary,
  buildTeamWorkloadMatrix,
} from './utils/dashboardAnalytics';
import {
  FIRESTORE_BATCH_LIMIT,
  chunkForBatch,
  createLocalDataStore,
} from './services/dataStore';
import { applyProjectHandover } from './auth/users';
import { buildTimelineWorkbook } from './exportUtils';
import { Project, SLA_STEPS, UserAccount } from './types';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'TEST-01',
    kodeProject: 'NPL26-01',
    namaProject: 'Test Project',
    section: 'NPL',
    kategori: 'Medium',
    requestBy: 'Marketing',
    pic: 'YUDI',
    targetPenyelesaian: '2026-02-20',
    progress: 100,
    status: 'Completed',
    delayDays: 0,
    notes: '',
    steps: Array(SLA_STEPS.length).fill(true),
    actualDates: { 13: '2026-02-18' },
    ...overrides,
  };
}

test('normalizeProject clamps >100 progress and converts array actualDates to Record', () => {
  const raw = makeProject({
    progress: 100.5,
    actualDates: ['2026-01-01', '', '2026-01-05'],
  });
  const normalized = normalizeProject(raw);
  assert.equal(normalized.progress, 100);
  assert.equal(Array.isArray(normalized.actualDates), false);
  assert.deepEqual(normalized.actualDates, { 0: '2026-01-01', 2: '2026-01-05' });
});

test('getQualitativeResultScore follows IPP rule: any non-empty text scores 100, empty or bare Other: scores 0', () => {
  assert.equal(getQualitativeResultScore('Accepted'), 100);
  assert.equal(getQualitativeResultScore('Not significant different'), 100);
  assert.equal(getQualitativeResultScore('Need Improvement'), 100);
  assert.equal(getQualitativeResultScore('-'), 100);
  assert.equal(getQualitativeResultScore('Other: '), 0);
  assert.equal(getQualitativeResultScore('Other: Custom Valid'), 100);
  assert.equal(getQualitativeResultScore(''), 0);
});

test('recalculateProjectMetrics updates delayDays and status when target date changes', () => {
  const proj = makeProject({
    targetPenyelesaian: '2026-02-10',
    steps: [true, false, ...Array(12).fill(false)],
    actualDates: { 0: '2026-02-15' },
    status: 'On-Going',
  });
  const recalculated = recalculateProjectMetrics(proj);
  assert.equal(recalculated.progress, 7);
  assert.ok(recalculated.delayDays > 0);
  assert.equal(recalculated.status, 'Overdue');
});

test('Hold/Cancel preserves actual stages, sets overall progress to 100%, restores on Recalculate, and counts in Productivity by targetPenyelesaian month', () => {
  const activeProj = makeProject({
    id: 'HC-1',
    targetPenyelesaian: '2026-01-20',
    status: 'On-Going',
    pic: 'MELIA',
    steps: [true, true, true, ...Array(11).fill(false)],
    actualDates: { 0: '2025-12-01', 1: '2025-12-05', 2: '2025-12-08' },
    progress: 21,
  });

  const heldProj = recalculateProjectMetrics(activeProj, 'Hold/Cancel');
  assert.equal(heldProj.status, 'Hold/Cancel');
  assert.equal(heldProj.progress, 100);
  assert.equal(heldProj.steps.filter(Boolean).length, 3);

  const restoredProj = recalculateProjectMetrics(heldProj, 'Recalculate');
  assert.equal(restoredProj.status, 'On-Going');
  assert.equal(restoredProj.progress, 21);
  assert.equal(restoredProj.steps.filter(Boolean).length, 3);

  const projects: Project[] = [
    makeProject({
      id: '1',
      targetPenyelesaian: '2026-01-15',
      actualDates: { 13: '2026-02-02' }, // actual date is Feb, but targetPenyelesaian is Jan -> grouped in Jan!
      status: 'Completed',
      pic: 'MELIA',
    }),
    heldProj,
    makeProject({
      id: '3',
      targetPenyelesaian: '2025-01-20',
      actualDates: { 13: '2025-01-19' },
      status: 'Completed',
      pic: 'MELIA',
    }),
  ];

  const kpi = calculateEmployeeKPI(projects, 'MELIA', undefined, 'Jan', '2026');
  const closedInMonth = getCompletedKpiProjectsForMonth(projects, 'MELIA', '2026', 'Jan');
  // Unified rule: Completed + Hold/Cancel grouped by targetPenyelesaian month (2025 excluded)
  assert.equal(closedInMonth.length, 2);
  assert.equal(kpi.prod.act, 2);
  // IPP 2A binary rule IF(G>=F, 1, 0): <3 closed projects scores 0%
  assert.equal(Math.round(kpi.prod.ach), 0);
});

test('IPP parity: <=2 revisions pass 3B, empty Q4 doc stays 0, and partial Dec scores only populated indicators (8.00)', () => {
  const janProjects: Project[] = [1, 2, 3].map((n) =>
    makeProject({
      id: `y-jan-${n}`,
      pic: 'YUDI',
      targetPenyelesaian: '2026-01-20',
      initialTargetDate: '2026-01-20',
      ippMonth: '2026-01',
      ippSpeedStdDays: 10,
      ippSpeedActualDays: 8,
      status: 'Completed',
      benefitResult: 'Sesuai',
      sensoricResult: '-',
      reportDocuments: [{ id: `doc-${n}`, name: 'LHP', revisions: 2 }], // 2 revisions = 100% per IF(G<=2,1,0)
      steps: Object.assign(Array(14).fill(false), { 0: true, 13: true }),
      skippedSteps: { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 7: true, 8: true, 9: true, 10: true, 11: true, 12: true },
      targetDates: { 0: '2026-01-05', 13: '2026-01-20' },
      initialTargetDates: { 0: '2026-01-05', 13: '2026-01-20' },
      actualDates: { 0: '2026-01-05', 13: '2026-01-19' },
    })
  );

  const manualKPIs = {
    YUDI: {
      [getSupportMonthKey('2026', 'Jan')]: {
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen Jan', impact: '' }],
        slaEntries: [{ id: 's1', desc: 'SLA Jan' }],
        docScore: 100,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
      },
      [getSupportMonthKey('2026', 'Oct')]: {
        kaizenEntries: [{ id: 'k10', desc: 'Kaizen Oct', impact: '' }],
        slaEntries: [{ id: 's10', desc: 'SLA Oct' }],
        docScore: 0, // Q4 empty — must NOT carry forward Jan's 100%
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
      },
      [getSupportMonthKey('2026', 'Dec')]: {
        kaizenEntries: [{ id: 'k12', desc: 'Kaizen Dec', impact: '' }],
        slaEntries: [
          { id: 's12a', desc: 'SLA Dec 1' },
          { id: 's12b', desc: 'SLA Dec 2' },
        ],
        docScore: 0,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
      },
    },
  };

  const cum = buildCumulativeMonthlyKPI(janProjects, 'YUDI', manualKPIs, '2026');
  assert.equal(cum.Jan.basic.ach, '100%');
  assert.equal(cum.Jan.totalScoreExact, 80);
  // Oct has no completed projects and docScore=0 -> only imp (4.0) + sla (4.0) = 8.00
  assert.equal(cum.Oct.doc.val, '0,0');
  assert.equal(cum.Dec.totalScoreExact, 8);
  assert.equal(cum.Dec.imp.val, '4,0');
  assert.equal(cum.Dec.sla.val, '4,0');
  assert.equal(cum.Dec.timeline.val, '0,0');
});

test('calculateEmployeeKPI incorporates Behavior Review (20%) to allow full 100 score', () => {
  const projects: Project[] = [
    makeProject({
      id: '1',
      pic: 'NAUFAL',
      targetPenyelesaian: '2026-03-30',
      status: 'Completed',
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      documentRevisions: 0,
      actualDates: Object.fromEntries(
        Array.from({ length: 14 }, (_, i) => [i, i === 13 ? '2026-03-25' : '2026-01-01'])
      ),
    }),
    makeProject({
      id: '2',
      pic: 'NAUFAL',
      targetPenyelesaian: '2026-03-30',
      status: 'Completed',
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      documentRevisions: 0,
      actualDates: Object.fromEntries(
        Array.from({ length: 14 }, (_, i) => [i, i === 13 ? '2026-03-25' : '2026-01-01'])
      ),
    }),
    makeProject({
      id: '3',
      pic: 'NAUFAL',
      targetPenyelesaian: '2026-03-30',
      status: 'Completed',
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      documentRevisions: 0,
      actualDates: Object.fromEntries(
        Array.from({ length: 14 }, (_, i) => [i, i === 13 ? '2026-03-25' : '2026-01-01'])
      ),
    }),
  ];

  const monthData = {
    kaizenEntries: [{ id: 'k1', desc: 'Kaizen', impact: 'High' }],
    slaEntries: [{ id: 's1', desc: 'Extra SLA' }],
    docScore: 100,
    behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 },
  };

  const kpi = calculateEmployeeKPI(projects, 'NAUFAL', monthData, 'Mar', '2026');
  assert.equal(Math.round(kpi.totalScore), 100);
});

test('buildCumulativeMonthlyKPI computes accurate monthly totals instead of repeating static score', () => {
  const projects: Project[] = [
    makeProject({ id: '1', pic: 'MELIA', targetPenyelesaian: '2026-02-15', status: 'Completed' }),
  ];
  const manualKPIs = {
    MELIA: {
      [getSupportMonthKey('2026', 'Jan')]: {
        kaizenEntries: [],
        slaEntries: [],
        docScore: 0,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
      },
    },
  };

  const cumulative = buildCumulativeMonthlyKPI(projects, 'MELIA', manualKPIs, '2026');
  assert.equal(cumulative['Jan'].totalScore, '0,0');
  assert.ok(cumulative['Feb'].totalScoreNum > 0);
  assert.notEqual(cumulative['Jan'].totalScore, cumulative['Feb'].totalScore);
});

test('extractPICs normalizes casing and separators, and calculateOverallSLACompliance excludes Hold/Cancel', () => {
  assert.deepEqual(extractPICs('Yudi, naufal; Melia'), ['YUDI', 'NAUFAL', 'MELIA']);
  const compliance = calculateOverallSLACompliance([
    makeProject({ id: '1', status: 'Completed', delayDays: 0 }),
    makeProject({ id: '2', status: 'Overdue', delayDays: 5 }),
    makeProject({ id: '3', status: 'Hold/Cancel', delayDays: 10 }),
  ]);
  assert.equal(compliance, 50);
});

test('getProjectKPI memoizes per immutable Project object reference and recomputes on updates', () => {
  const proj = makeProject({
    id: 'CACHE-1',
    benefitResult: 'Accepted',
    sensoricResult: '',
    documentRevisions: 0,
  });
  const first = getProjectKPI(proj);
  const second = getProjectKPI(proj);
  assert.strictEqual(first, second);
  assert.equal(first.benefit, 100);
  assert.equal(first.sensoric, 0);

  const updated = { ...proj, sensoricResult: 'Need Improvement' };
  const third = getProjectKPI(updated);
  assert.notStrictEqual(first, third);
  assert.equal(third.sensoric, 100);
});

test('getAvailableYears merges project years, custom years, and manualKPI years cleanly', () => {
  const projects = [makeProject({ id: 'P1', targetPenyelesaian: '2026-05-10' })];
  const kpis = {
    MELIA: {
      '2029-Jan': { kaizenEntries: [], slaEntries: [], docScore: 80 },
    },
  };
  const years = getAvailableYears(projects, ['2028', 'invalid'], kpis);
  assert.deepEqual(years, ['2026', '2028', '2029']);
});

test('buildYearlyBackup isolates only target year projects and KPI entries, and parseYearlyBackup validates payload', () => {
  const projects = [
    makeProject({ id: 'P26', kodeProject: 'NPL26-01', targetPenyelesaian: '2026-04-10' }),
    makeProject({ id: 'P28', kodeProject: 'NPL28-01', targetPenyelesaian: '2028-04-10' }),
  ];
  const kpis = {
    MELIA: {
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 90 },
      '2028-Feb': { kaizenEntries: [], slaEntries: [], docScore: 70 },
    },
  };

  const backup2028 = buildYearlyBackup('2028', projects, kpis);
  assert.equal(backup2028.year, '2028');
  assert.equal(backup2028.summary.projectCount, 1);
  assert.equal(backup2028.projects[0].id, 'P28');
  assert.equal(backup2028.summary.kpiMonthEntryCount, 1);
  assert.ok(backup2028.manualKPIs.MELIA['2028-Feb']);
  assert.equal(backup2028.manualKPIs.MELIA['2026-Jan'], undefined);

  const parsed = parseYearlyBackup(JSON.stringify(backup2028));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.projects.length, 1);
    assert.equal(parsed.data.summary.kpiMonthEntryCount, 1);
  }

  const bad = parseYearlyBackup('{"year":"abc","projects":[]}');
  assert.equal(bad.ok, false);
});

test('applyYearlyBackup replace mode only replaces target year and preserves all other years', () => {
  const existingProjects = [
    makeProject({ id: 'P26-1', targetPenyelesaian: '2026-03-01' }),
    makeProject({ id: 'P28-OLD', targetPenyelesaian: '2028-02-01' }),
  ];
  const existingKPIs = {
    MELIA: {
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 95 },
      '2028-Jan': { kaizenEntries: [], slaEntries: [], docScore: 50 },
    },
  };

  const incoming = buildYearlyBackup(
    '2028',
    [makeProject({ id: 'P28-NEW', kodeProject: 'NPL28-99', targetPenyelesaian: '2028-07-15' })],
    {
      MELIA: {
        '2028-Mar': { kaizenEntries: [], slaEntries: [], docScore: 88 },
      },
    }
  );

  const replaced = applyYearlyBackup(existingProjects, existingKPIs, incoming, 'replace');
  assert.deepEqual(
    replaced.projects.map((p) => p.id).sort(),
    ['P26-1', 'P28-NEW']
  );
  assert.equal(replaced.manualKPIs.MELIA['2026-Jan']?.docScore, 95);
  assert.equal(replaced.manualKPIs.MELIA['2028-Jan'], undefined);
  assert.equal(replaced.manualKPIs.MELIA['2028-Mar']?.docScore, 88);

  const merged = applyYearlyBackup(existingProjects, existingKPIs, incoming, 'merge');
  assert.deepEqual(
    merged.projects.map((p) => p.id).sort(),
    ['P26-1', 'P28-NEW', 'P28-OLD']
  );
  assert.equal(merged.manualKPIs.MELIA['2028-Jan']?.docScore, 50);
  assert.equal(merged.manualKPIs.MELIA['2028-Mar']?.docScore, 88);
});

test('calculateStorageEstimate computes Cloudflare D1 overhead, row counts, status thresholds, and formatBytes', () => {
  const projects = [
    makeProject({ id: 'S1', targetPenyelesaian: '2026-01-10' }),
    makeProject({ id: 'S2', targetPenyelesaian: '2026-02-10' }),
  ];
  const kpis = {
    MELIA: {
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 80 },
    },
  };
  const est = calculateStorageEstimate(projects, kpis);
  assert.equal(est.projectDocuments, 2);
  assert.equal(est.kpiDocuments, 1);
  assert.equal(est.totalDocuments, 3);
  assert.equal(est.limitBytes, 500 * 1024 * 1024);
  assert.equal(est.estimatedFirestoreBytes, Math.round(est.rawBytes * 1.25));
  assert.equal(est.status, 'safe');
  assert.ok(est.rawBytes > 200);

  // Verify warning / critical thresholds with small synthetic limit
  const warn = calculateStorageEstimate(projects, kpis, Math.round(est.estimatedFirestoreBytes / 0.75));
  assert.equal(warn.status, 'warning');
  const crit = calculateStorageEstimate(projects, kpis, Math.round(est.estimatedFirestoreBytes / 0.95));
  assert.equal(crit.status, 'critical');

  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(1024 * 1024 * 2.5), '2.50 MB');
});

test('deleteYearData removes only target year projects and KPI entries while preserving other years', () => {
  const projects = [
    makeProject({ id: 'P25', targetPenyelesaian: '2025-11-20' }),
    makeProject({ id: 'P26', targetPenyelesaian: '2026-03-10' }),
  ];
  const kpis = {
    MELIA: {
      '2025-Nov': { kaizenEntries: [], slaEntries: [], docScore: 70 },
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 90 },
    },
  };

  const res = deleteYearData(projects, kpis, '2025');
  assert.equal(res.removedProjects, 1);
  assert.equal(res.removedKPIEntries, 1);
  assert.deepEqual(res.projects.map((p) => p.id), ['P26']);
  assert.equal(res.manualKPIs.MELIA['2025-Nov'], undefined);
  assert.equal(res.manualKPIs.MELIA['2026-Jan']?.docScore, 90);
});

test('normalizeActualDates rejects non-ISO free-text notes and normalizeProject indexes year and picKeys', () => {
  const cleaned = normalizeActualDates([
    '2026-01-20',
    '1. Shelflife B+1 : 24 Feb 26',
    '2026-02-15T10:00:00Z',
    'invalid-date',
  ]);
  assert.deepEqual(cleaned, { 0: '2026-01-20', 2: '2026-02-15' });

  const normalized = normalizeProject(
    makeProject({ pic: 'yudi, naufal', targetPenyelesaian: '2026-07-31' })
  );
  assert.equal(normalized.year, '2026');
  assert.deepEqual(normalized.picKeys, ['YUDI', 'NAUFAL']);
});

test('recalculateProjectMetrics syncs steps when forcing Completed or On-Going status', () => {
  const ongoing = makeProject({
    status: 'On-Going',
    progress: 14,
    steps: [true, true, ...Array(12).fill(false)],
    skippedSteps: { 13: true },
  });
  const forcedDone = recalculateProjectMetrics(ongoing, 'Completed');
  assert.equal(forcedDone.status, 'Completed');
  assert.equal(forcedDone.progress, 100);
  // All non-skipped steps should be true, skipped step remains false
  assert.equal(forcedDone.steps[12], true);
  assert.equal(forcedDone.steps[13], false);

  const forcedBack = recalculateProjectMetrics(forcedDone, 'On-Going');
  assert.equal(forcedBack.status, 'On-Going');
  assert.ok(forcedBack.progress < 100);
});

test('getProjectKPI does not award 100% Timeline Accuracy to incomplete On-Going projects, and handles legacy Completed projects cleanly', () => {
  const incompleteEarly = makeProject({
    status: 'On-Going',
    progress: 7,
    targetPenyelesaian: '2026-10-31',
    steps: [true, ...Array(13).fill(false)],
    actualDates: { 0: '2026-01-15' },
  });
  const kpiIncomplete = getProjectKPI(incompleteEarly);
  assert.equal(kpiIncomplete.timeline, 0);

  const legacyCompleted = makeProject({
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    steps: Array(14).fill(true),
    actualDates: {},
  });
  const kpiLegacy = getProjectKPI(legacyCompleted);
  assert.equal(kpiLegacy.timeline, 100);
  assert.equal(kpiLegacy.comp, 100);
});

test('calculateEmployeeKPI ignores empty Kaizen and SLA descriptions and getMonthSupportData prevents cross-year leaks', () => {
  const emptyEntriesData = {
    kaizenEntries: [{ id: 'k1', desc: '   ', impact: '' }],
    slaEntries: [{ id: 's1', desc: '' }],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
  };
  const kpi = calculateEmployeeKPI([], 'YUDI', emptyEntriesData, 'Jan', '2026');
  assert.equal(kpi.imp.act, 0);
  assert.equal(kpi.imp.ach, 0);
  assert.equal(kpi.sla.act, 0);
  assert.equal(kpi.sla.ach, 0);

  const manualKPIs = {
    YUDI: {
      Jan: { kaizenEntries: [], slaEntries: [], docScore: 99 },
      '2025-Jan': { kaizenEntries: [], slaEntries: [], docScore: 80 },
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 95 },
    },
  };
  assert.equal(getMonthSupportData(manualKPIs, 'YUDI', '2026', 'Jan')?.docScore, 95);
  assert.equal(getMonthSupportData(manualKPIs, 'YUDI', '2027', 'Jan'), undefined);
});

test('calculateStorageEstimate counts 1 KPI document per employee per year and buildYearlyBackup preserves sectionScope', () => {
  const kpis = {
    YUDI: {
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 80 },
      '2026-Feb': { kaizenEntries: [], slaEntries: [], docScore: 85 },
      '2026-Mar': { kaizenEntries: [], slaEntries: [], docScore: 90 },
      '2027-Jan': { kaizenEntries: [], slaEntries: [], docScore: 88 },
    },
    JAFAR: {
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 75 },
    },
  };
  const est = calculateStorageEstimate([], kpis);
  // YUDI 2026 (1) + YUDI 2027 (1) + JAFAR 2026 (1) = 3 docs (NOT 5)
  assert.equal(est.kpiDocuments, 3);

  const scopedKPIs = filterManualKPIsForEmployees(kpis, ['YUDI']);
  assert.deepEqual(Object.keys(scopedKPIs), ['YUDI']);

  const backup = buildYearlyBackup('2026', [], scopedKPIs, 'MTPP');
  assert.equal(backup.sectionScope, 'MTPP');
});

test('Option 2: active On-Going projects with delayDays > 0 resolve to Overdue while Completed/Hold stay unchanged, and Dashboard stats split Closed vs Aktif delay', () => {
  assert.equal(resolveProjectStatusForActiveDelay('On-Going', 45), 'Overdue');
  assert.equal(resolveProjectStatusForActiveDelay('On-Going', 0), 'On-Going');
  assert.equal(resolveProjectStatusForActiveDelay('Completed', 49), 'Completed');
  assert.equal(resolveProjectStatusForActiveDelay('Hold/Cancel', 15), 'Hold/Cancel');
  assert.equal(resolveProjectStatusForActiveDelay('Overdue', 0), 'Overdue');

  const activeExtended = normalizeProject(
    makeProject({
      id: 'EXT-1',
      status: 'On-Going',
      progress: 67,
      delayDays: 122,
      initialTargetDate: '2026-07-31',
      targetPenyelesaian: '2026-11-30',
      steps: [true, true, false, ...Array(11).fill(false)],
      actualDates: {},
      extendHistory: [{ rev: 'Extend-1', targetDate: '2026-11-30', delayDays: 122 }],
    })
  );
  assert.equal(activeExtended.status, 'Overdue');

  // Recalculating metrics preserves extend delayDays and keeps status Overdue while incomplete
  const recalc = recalculateProjectMetrics(activeExtended);
  assert.equal(recalc.delayDays, 122);
  assert.equal(recalc.status, 'Overdue');

  const closedDelayed = makeProject({
    id: 'CL-1',
    status: 'Completed',
    delayDays: 49,
  });
  const onTimeActive = makeProject({
    id: 'OG-1',
    status: 'On-Going',
    targetPenyelesaian: '2026-12-30',
    progress: 50,
    delayDays: 0,
  });
  const held = makeProject({
    id: 'H-1',
    status: 'Hold/Cancel',
    delayDays: 0,
  });

  const referenceDate = new Date('2026-06-01T00:00:00Z');
  const stats = calculateDashboardStats(
    [activeExtended, closedDelayed, onTimeActive, held],
    referenceDate
  );
  assert.equal(stats.totalProjects, 4);
  assert.equal(stats.completedProjects, 1);
  assert.equal(stats.ongoingProjects, 1);
  assert.equal(stats.overdueProjects, 1);
  assert.equal(stats.holdCancelProjects, 1);
  assert.equal(stats.totalDelay, 171);
  assert.equal(stats.closedDelay, 49);
  assert.equal(stats.activeDelay, 122);
  assert.equal(stats.overduePercentage, '25.0');
});

test('Prioritas 0: active On-Going project past targetPenyelesaian (delayDays=0) resolves uniformly as Overdue across status, stats, SLA compliance, and watchlist', () => {
  const referenceDate = new Date('2026-08-01T00:00:00Z');
  const pastDueOngoing = makeProject({
    id: 'PAST-DUE-1',
    status: 'On-Going',
    targetPenyelesaian: '2026-07-01',
    progress: 40,
    delayDays: 0,
    steps: [true, true, ...Array(12).fill(false)],
    actualDates: {},
  });
  const healthyOngoing = makeProject({
    id: 'ON-TIME-1',
    status: 'On-Going',
    targetPenyelesaian: '2026-10-15',
    progress: 50,
    delayDays: 0,
    steps: [true, true, true, ...Array(11).fill(false)],
    actualDates: {},
  });

  assert.equal(getEffectiveProjectStatus(pastDueOngoing, referenceDate), 'Overdue');
  assert.equal(getEffectiveProjectStatus(healthyOngoing, referenceDate), 'On-Going');

  const stats = calculateDashboardStats([pastDueOngoing, healthyOngoing], referenceDate);
  assert.equal(stats.overdueProjects, 1);
  assert.equal(stats.ongoingProjects, 1);

  const slaCompliance = calculateOverallSLACompliance(
    [pastDueOngoing, healthyOngoing],
    referenceDate
  );
  assert.equal(slaCompliance, 50);

  const watchlist = buildActionWatchlist([pastDueOngoing, healthyOngoing], referenceDate);
  assert.equal(watchlist.counts.overdue, 1);
  assert.equal(watchlist.items[0].project.id, 'PAST-DUE-1');
  assert.equal(watchlist.items[0].primaryCategory, 'overdue');
});

test('Prioritas 0: getMasterPICs has no hardcoded fallback PICs and applyExcelImport merge mode scopes by section and year', () => {
  assert.deepEqual(getMasterPICs([]), []);
  assert.deepEqual(getMasterPICs([], ['yudi', 'aida']), ['AIDA', 'YUDI']);

  const existing = [
    makeProject({
      id: 'MTPP-01',
      kodeProject: 'PRJ-001',
      section: 'MTPP',
      targetPenyelesaian: '2026-05-10',
      namaProject: 'Original MTPP',
    }),
    makeProject({
      id: 'NPL-01',
      kodeProject: 'PRJ-001',
      section: 'NPL',
      targetPenyelesaian: '2026-05-10',
      namaProject: 'Original NPL',
    }),
  ];

  const incoming = [
    makeProject({
      id: 'IMP-NEW-1',
      kodeProject: 'PRJ-001',
      section: 'MTPP',
      targetPenyelesaian: '2026-05-20',
      namaProject: 'Updated MTPP',
    }),
  ];

  const res = applyExcelImport(existing, incoming, {
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
  });
  assert.equal(res.updated, 1);
  assert.equal(res.added, 0);
  assert.equal(res.projects.length, 2);
  assert.equal(res.projects.find((p) => p.section === 'MTPP')?.namaProject, 'Updated MTPP');
  assert.equal(res.projects.find((p) => p.section === 'NPL')?.namaProject, 'Original NPL');
});

test('P0: getExtendDelayDays calculates target shift in working days and getActiveStepCounts excludes skipped steps', () => {
  // 2026-01-02 (Fri) -> 2026-01-09 (Fri) = 5 working days (Sat 3 & Sun 4 excluded)
  const shifted = makeProject({
    initialTargetDate: '2026-01-02',
    targetPenyelesaian: '2026-01-09',
    extendHistory: [],
  });
  assert.equal(getExtendDelayDays(shifted), 5);

  const skippedProject = makeProject({
    steps: [true, true, false, false, ...Array(10).fill(false)],
    skippedSteps: { 2: true, 3: true },
  });
  assert.deepEqual(getActiveStepCounts(skippedProject), { active: 12, completed: 2 });
});

test('P0: Dashboard KPI analytics respect Q1/Q2 period bounds instead of always averaging full YTD', () => {
  const refDate = new Date('2026-08-15T00:00:00Z');
  const projects = [
    makeProject({
      id: 'P-Q1',
      pic: 'YUDI',
      targetPenyelesaian: '2026-02-15',
      status: 'Completed',
      progress: 100,
    }),
  ];
  const manualKPIs = {
    YUDI: {
      '2026-Jan': {
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen Q1', impact: 'Fast' }],
        slaEntries: [{ id: 's1', desc: 'SLA Q1' }],
        docScore: 100,
        behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 },
      },
      '2026-Feb': {
        kaizenEntries: [{ id: 'k2', desc: 'Kaizen Q1b', impact: 'Fast' }],
        slaEntries: [{ id: 's2', desc: 'SLA Q1b' }],
        docScore: 100,
        behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 },
      },
      '2026-Mar': {
        kaizenEntries: [{ id: 'k3', desc: 'Kaizen Q1c', impact: 'Fast' }],
        slaEntries: [{ id: 's3', desc: 'SLA Q1c' }],
        docScore: 100,
        behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 },
      },
    },
  };

  const q1Trend = buildKPITrendSeries(projects, manualKPIs, '2026', ['YUDI'], 'monthly', refDate, 'Q1');
  assert.equal(q1Trend.cutoffMonthIndex, 2);
  assert.equal(q1Trend.points.length, 3);
  assert.deepEqual(
    q1Trend.points.map((pt) => pt.monthIndex),
    [0, 1, 2]
  );
  assert.notEqual(q1Trend.points[0].score, null);

  const q2Trend = buildKPITrendSeries(projects, manualKPIs, '2026', ['YUDI'], 'monthly', refDate, 'Q2');
  assert.equal(q2Trend.cutoffMonthIndex, 5);
  assert.equal(q2Trend.points.length, 3);
  assert.deepEqual(
    q2Trend.points.map((pt) => pt.monthIndex),
    [3, 4, 5]
  );
  assert.notEqual(q2Trend.points[0].score, null);

  const q1Team = buildTeamWorkloadMatrix(projects, manualKPIs, '2026', [], refDate, 'Q1');
  const q2Team = buildTeamWorkloadMatrix(projects, manualKPIs, '2026', [], refDate, 'Q2');
  assert.ok(q1Team[0].kpiYtd > q2Team[0].kpiYtd);

  const q1Audit = buildKPIGovernanceAudit(projects, manualKPIs, '2026', ['YUDI'], [], refDate, 'Q1');
  assert.equal(q1Audit.referenceMonthName, 'Mar');
  assert.equal(q1Audit.missingSupportEmployees.length, 0);

  const q2Audit = buildKPIGovernanceAudit(projects, manualKPIs, '2026', ['YUDI'], [], refDate, 'Q2');
  assert.equal(q2Audit.referenceMonthName, 'Jun');
  assert.ok(q2Audit.missingSupportEmployees.some((g) => g.picKey === 'YUDI'));
});

test('P2: dataStore tracks incremental yearStats, all-years PIC counts, and syncs KPI doc section on team transfer', async () => {
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k) => mem.get(k) ?? null,
    key: (i) => Array.from(mem.keys())[i] ?? null,
    removeItem: (k) => {
      mem.delete(k);
    },
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };

  const p2025 = makeProject({
    id: 'P25-1',
    kodeProject: 'NPL25-01',
    section: 'NPL',
    pic: 'YUDI',
    targetPenyelesaian: '2025-11-10',
    status: 'On-Going',
    progress: 50,
  });
  const p2026 = makeProject({
    id: 'P26-1',
    kodeProject: 'NPL26-01',
    section: 'NPL',
    pic: 'YUDI',
    targetPenyelesaian: '2026-05-10',
    status: 'Completed',
    progress: 100,
  });

  const store = createLocalDataStore(mockStorage, [p2025, p2026]);
  const meta = await store.getYearsMetadata();
  assert.equal(meta.yearStats?.['2025']?.projectCount, 1);
  assert.equal(meta.yearStats?.['2026']?.projectCount, 1);

  const counts = await store.getAllProjectCountsByPic();
  assert.deepEqual(counts['YUDI'], { active: 1, closed: 1 });

  await store.saveEmployeeMonthKPI('YUDI', '2026', 'Jan', {
    kaizenEntries: [{ id: 'k1', desc: 'Improve', impact: 'High' }],
    slaEntries: [],
    docScore: 90,
    behavior: { resp: 90, pos: 90, exc: 90, compas: 90, team: 90 },
  });

  const updatedMeta = await store.getYearsMetadata();
  assert.equal(updatedMeta.yearStats?.['2026']?.kpiDocCount, 1);

  const transferredUsers: UserAccount[] = [
    {
      id: 'u-yudi',
      fullName: 'Yudi',
      picKey: 'YUDI',
      role: 'PIC / Staff',
      section: 'IMP',
      title: 'PIC · IMP',
      initials: 'YD',
      status: 'active',
    },
  ];
  await store.saveTeamDirectory(transferredUsers);
  const kpiDocs = await store.listKPIDocs({ year: '2026' });
  const yudiDoc = kpiDocs.find((d) => d.picKey === 'YUDI');
  assert.equal(yudiDoc?.section, 'IMP');
});

test('P0: buildTimelineWorkbook only prepends melia.ningtyas note prefix for MTPP section', () => {
  const nplProject = makeProject({
    id: 'NPL-NOTE-1',
    kodeProject: 'NPL26-99',
    section: 'NPL',
    notes: 'Catatan uji formulasi',
    steps: [true, ...Array(13).fill(false)],
    actualDates: { 0: '2026-02-10' },
  });
  const wb = buildTimelineWorkbook([nplProject], '2026', 'NPL');
  const firstSheet = wb.worksheets[0];
  assert.ok(firstSheet);
  const noteTexts: string[] = [];
  firstSheet.eachRow((row) => {
    row.eachCell((cell) => {
      if (typeof cell.note === 'string') {
        noteTexts.push(cell.note);
      } else if (cell.note && typeof cell.note === 'object' && 'texts' in cell.note) {
        noteTexts.push(cell.note.texts.map((t) => t.text).join(''));
      }
    });
  });
  assert.ok(noteTexts.every((txt) => !txt.includes('melia.ningtyas:')));
});

test('Audit Fix: applyTargetDateChange preserves initialTargetDate and initialTargetDates on inline edit', () => {
  const original = makeProject({
    id: 'T-INIT',
    status: 'On-Going',
    progress: 30,
    steps: [true, true, ...Array(12).fill(false)],
    targetPenyelesaian: '2026-05-01',
    initialTargetDate: undefined,
    actualDates: {},
  });
  const shifted = applyTargetDateChange(original, '2026-06-15');
  assert.equal(shifted.initialTargetDate, '2026-05-01');
  assert.equal(shifted.targetPenyelesaian, '2026-06-15');
  assert.ok(shifted.initialTargetDates && shifted.initialTargetDates[13] === '2026-05-01');

  // Second shift keeps original baseline intact
  const shiftedAgain = applyTargetDateChange(shifted, '2026-07-10');
  assert.equal(shiftedAgain.initialTargetDate, '2026-05-01');
  assert.equal(shiftedAgain.targetPenyelesaian, '2026-07-10');
});

test('Audit Fix: applyProjectHandover uses active (non-skipped) step counts in handover notes', () => {
  const proj = makeProject({
    id: 'HO-SKIP',
    status: 'On-Going',
    pic: 'YUDI',
    progress: 25,
    steps: [true, true, true, false, ...Array(10).fill(false)],
    skippedSteps: { 12: true, 13: true }, // 12 active steps, 3 done
    actualDates: {},
  });
  const res = applyProjectHandover([proj], 'YUDI', 'NAUFAL', 'Mutasi');
  assert.equal(res.updatedCount, 1);
  assert.equal(res.updatedProjects[0].pic, 'NAUFAL');
  assert.ok(res.updatedProjects[0].notes.includes('pada tahap 3/12'));
});

test('Audit Fix: chunkForBatch enforces Firestore batch safety limit and dataStore O(1) deltas + targeted queries work', async () => {
  const items = Array.from({ length: 1000 }, (_, i) => i);
  const chunks = chunkForBatch(items);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, FIRESTORE_BATCH_LIMIT);
  assert.equal(chunks[1].length, FIRESTORE_BATCH_LIMIT);
  assert.equal(chunks[2].length, 100);

  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k) => mem.get(k) ?? null,
    key: (i) => Array.from(mem.keys())[i] ?? null,
    removeItem: (k) => {
      mem.delete(k);
    },
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };

  const p1 = makeProject({
    id: 'D-1',
    kodeProject: 'NPL26-10',
    section: 'NPL',
    pic: 'YUDI',
    targetPenyelesaian: '2026-04-10',
    status: 'On-Going',
    progress: 40,
  });
  const store = createLocalDataStore(mockStorage, [p1]);

  // Duplicate check detects existing code in same section & year, ignores self via excludeId
  assert.equal(await store.hasDuplicateProjectCode('NPL26-10', 'NPL', '2026'), true);
  assert.equal(await store.hasDuplicateProjectCode('NPL26-10', 'NPL', '2026', 'D-1'), false);
  assert.equal(await store.hasDuplicateProjectCode('NPL26-10', 'IMP', '2026'), false);

  // Targeted single-PIC count
  assert.deepEqual(await store.getPicProjectCounts('YUDI'), { active: 1, closed: 0 });

  // Same-year update keeps yearStats count at 1 without full scan
  await store.updateProject({ ...p1, progress: 60 });
  assert.equal((await store.getYearsMetadata()).yearStats?.['2026']?.projectCount, 1);

  // Cross-year update decrements 2026 and increments 2027 atomically
  await store.updateProject({ ...p1, targetPenyelesaian: '2027-02-15', year: '2027' });
  const metaCross = await store.getYearsMetadata();
  assert.equal(metaCross.yearStats?.['2026']?.projectCount, 0);
  assert.equal(metaCross.yearStats?.['2027']?.projectCount, 1);

  // Delete decrements 2027 back to 0
  await store.deleteProject('D-1');
  assert.equal((await store.getYearsMetadata()).yearStats?.['2027']?.projectCount, 0);
});

test('Audit Fix: buildLightweightTeamLoadSummary feeds overloaded PIC into executive summary detail', () => {
  const heavyProjects = Array.from({ length: 4 }, (_, idx) =>
    makeProject({
      id: `HV-${idx}`,
      pic: 'YUDI',
      kategori: 'Heavy',
      status: 'On-Going',
      progress: 30,
      targetPenyelesaian: '2026-11-30',
      actualDates: {},
    })
  );
  const loadSummary = buildLightweightTeamLoadSummary(heavyProjects, [], new Date('2026-06-01T00:00:00Z'));
  assert.equal(loadSummary.length, 1);
  assert.equal(loadSummary[0].weightedActiveLoad, 12);
  assert.equal(loadSummary[0].loadLevel, 'Tinggi');

  const watchlist = buildActionWatchlist(heavyProjects, new Date('2026-06-01T00:00:00Z'));
  const insight = buildExecutiveSummaryInsight({
    totalProjects: 4,
    completedProjects: 0,
    onTimeSlaRate: 100,
    watchlist,
    teamWorkload: loadSummary,
    isManagerOrLead: true,
  });
  assert.ok(insight.detail.includes('Beban tertinggi: YUDI'));
});

test('Unified IPP/KPI rule: Speed uses calendar-day duration and Sistem Compliance evaluates only the 10 designated stages (excluding S9/S11/S12/S14)', () => {
  const proj = makeProject({
    id: 'IPP-SPEED-COMP',
    status: 'Completed',
    delayDays: 0,
    initialTargetDate: '2026-02-20',
    targetPenyelesaian: '2026-02-20',
    steps: Array(SLA_STEPS.length).fill(true),
    initialTargetDates: {
      0: '2026-02-01', // S1 included -> on-time
      1: '2026-02-05', // S2 included -> on-time
      8: '2026-02-10', // S9 EXCLUDED (late on purpose!)
      10: '2026-02-12', // S11 EXCLUDED (late on purpose!)
      11: '2026-02-14', // S12 EXCLUDED (late on purpose!)
      12: '2026-02-19', // S13 included -> on-time
      13: '2026-02-20', // S14 EXCLUDED (late on purpose!)
    },
    actualDates: {
      0: '2026-02-01',
      1: '2026-02-05',
      8: '2026-02-25', // late on excluded S9
      10: '2026-02-25', // late on excluded S11
      11: '2026-02-25', // late on excluded S12
      12: '2026-02-19', // on-time
      13: '2026-02-25', // late completion -> actualDuration (24d) > stdDuration (19d)
    },
  });

  const kpi = getProjectKPI(proj);
  // Speed fails because actualDuration (24 calendar days) > stdDuration (19 calendar days) even though delayDays=0
  assert.equal(kpi.speed, 0);
  // Compliance stays 100% because all evaluated stages among the 10 designated indices (S1, S2, S13) were on-time; S9/S11/S12/S14 are excluded!
  assert.equal(kpi.comp, 100);

  // If completed on-time within stdDuration, Speed is 100%
  const onTimeProj = makeProject({
    ...proj,
    id: 'IPP-SPEED-OK',
    actualDates: {
      ...proj.actualDates,
      13: '2026-02-19',
    },
  });
  assert.equal(getProjectKPI(onTimeProj).speed, 100);
});

test('Quota Optimization: dataStore single-year meta update on deleteYear & importProjects preserves untouched years', async () => {
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k) => mem.get(k) ?? null,
    key: (i) => Array.from(mem.keys())[i] ?? null,
    removeItem: (k) => {
      mem.delete(k);
    },
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };

  const p2025 = makeProject({ id: 'Y25-1', kodeProject: 'NPL25-01', targetPenyelesaian: '2025-05-10' });
  const p2026 = makeProject({ id: 'Y26-1', kodeProject: 'NPL26-01', targetPenyelesaian: '2026-05-10' });
  const store = createLocalDataStore(mockStorage, [p2025, p2026]);

  // Import into 2027 updates only 2027 while keeping 2025 & 2026 stats intact
  await store.importProjects(
    [makeProject({ id: 'Y27-1', kodeProject: 'NPL27-01', section: 'NPL', targetPenyelesaian: '2027-06-01' })],
    { mode: 'merge', section: 'NPL', year: '2027' }
  );
  const afterImport = await store.getYearsMetadata();
  assert.equal(afterImport.yearStats?.['2025']?.projectCount, 1);
  assert.equal(afterImport.yearStats?.['2026']?.projectCount, 1);
  assert.equal(afterImport.yearStats?.['2027']?.projectCount, 1);

  // Deleting 2025 removes 2025 from yearStats without disturbing 2026 or 2027
  await store.deleteYear('2025');
  const afterDelete = await store.getYearsMetadata();
  assert.equal(afterDelete.yearStats?.['2025'], undefined);
  assert.equal(afterDelete.yearStats?.['2026']?.projectCount, 1);
  assert.equal(afterDelete.yearStats?.['2027']?.projectCount, 1);
  assert.deepEqual(afterDelete.years, ['2026', '2027']);
});

test('BOD Audit: projects at 100% progress auto-close to Completed across getEffectiveProjectStatus and normalizeProject, while preserving Hold/Cancel and partial active projects', () => {
  const refDate = new Date('2026-12-14T00:00:00Z');
  const stale100 = makeProject({
    id: 'AUTO-CLOSE-1',
    kodeProject: 'RTL26-AUTO-01',
    section: 'RTL',
    status: 'Overdue',
    progress: 100,
    delayDays: 223,
    targetPenyelesaian: '2026-05-01',
    steps: Array(SLA_STEPS.length).fill(true),
  });
  assert.equal(getEffectiveProjectStatus(stale100, refDate), 'Completed');
  assert.equal(normalizeProject(stale100).status, 'Completed');

  const flat100 = makeProject({
    id: 'AUTO-CLOSE-2',
    status: 'On-Going',
    progress: 100,
    steps: Array(SLA_STEPS.length).fill(false),
  });
  assert.equal(getEffectiveProjectStatus(flat100, refDate), 'Completed');
  assert.equal(normalizeProject(flat100).status, 'Completed');

  const held100 = makeProject({
    id: 'HELD-100',
    status: 'Hold/Cancel',
    progress: 100,
    steps: Array(SLA_STEPS.length).fill(true),
  });
  assert.equal(getEffectiveProjectStatus(held100, refDate), 'Hold/Cancel');
  assert.equal(normalizeProject(held100).status, 'Hold/Cancel');

  const partialActive = makeProject({
    id: 'PARTIAL-1',
    status: 'On-Going',
    progress: 75,
    targetPenyelesaian: '2026-12-30',
    steps: [true, true, false, ...Array(11).fill(false)],
  });
  assert.equal(getEffectiveProjectStatus(partialActive, refDate), 'On-Going');
});

test('Priority 1: applyExcelImport preserves KPI/IPP evaluation fields on merge and absorbs legacy synthetic ipp-* duplicate rows', () => {
  const existingOfficial = makeProject({
    id: 'hub-mtpp-01',
    kodeProject: 'MTPP26-01',
    namaProject: 'Trial Blender Heavy Duty',
    section: 'MTPP',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    ippMonth: '2026-02',
    ippAliasName: 'Trial Blender HD',
    ippSpeedStdDays: 14,
    ippSpeedActualDays: 11,
    ippComplianceStageIndices: [1, 0, 1],
    ippCompliancePt2Index: 1,
    ippExcludedPics: ['NAUFAL'],
    benefitResult: 'Saving Rp 25jt/tahun',
    sensoricResult: '-',
    documentRevisions: 1,
    reportDocuments: [{ id: 'doc-1', name: 'LHP Blender', revisions: 1 }],
    status: 'On-Going',
    progress: 50,
  });

  const legacyIppGhost = makeProject({
    id: 'ipp-2026-yudi-02',
    kodeProject: 'MTPP-2026-IPP-YUDI-02',
    namaProject: 'Alternatif Panci 26 cm',
    section: 'MTPP',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    ippMonth: '2026-03',
    ippSpeedStdDays: 10,
    ippSpeedActualDays: 9,
    benefitResult: 'Tersedia data',
    sensoricResult: 'Pass',
    documentRevisions: 0,
    reportDocuments: [{ id: 'doc-ghost', name: 'LHP Panci', revisions: 0 }],
    status: 'Completed',
    progress: 100,
  });

  const incomingHubExcel = [
    // Re-import of existingOfficial with updated progress but blank KPI fields (typical Project Hub Excel)
    makeProject({
      id: 'excel-row-1',
      kodeProject: 'MTPP26-01',
      namaProject: 'Trial Blender Heavy Duty',
      section: 'MTPP',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      year: '2026',
      status: 'Completed',
      progress: 100,
      benefitResult: '',
      sensoricResult: '',
      reportDocuments: [],
    }),
    // New official Hub row whose normalized title + PIC match legacyIppGhost -> should absorb ghost KPI & delete ghost!
    makeProject({
      id: 'excel-row-2',
      kodeProject: 'MTPP26-064',
      namaProject: 'Alternatif Panci 26 cm',
      section: 'MTPP',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      year: '2026',
      status: 'Completed',
      progress: 100,
      benefitResult: '',
      sensoricResult: '',
      reportDocuments: [],
    }),
  ];

  const res = applyExcelImport([existingOfficial, legacyIppGhost], incomingHubExcel, {
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
  });
  assert.equal(res.updated, 2);
  assert.equal(res.added, 0);
  assert.deepEqual(res.removedGhostIds, ['ipp-2026-yudi-02']);
  assert.equal(res.projects.length, 2, 'Legacy ipp-* ghost must be absorbed without leaving duplicates');

  const mergedBlender = res.projects.find((p) => p.kodeProject === 'MTPP26-01')!;
  assert.equal(mergedBlender.status, 'Completed');
  assert.equal(mergedBlender.ippMonth, '2026-02');
  assert.equal(mergedBlender.ippAliasName, 'Trial Blender HD');
  assert.equal(mergedBlender.ippSpeedStdDays, 14);
  assert.equal(mergedBlender.ippSpeedActualDays, 11);
  assert.deepEqual(mergedBlender.ippComplianceStageIndices, [1, 0, 1]);
  assert.equal(mergedBlender.ippCompliancePt2Index, 1);
  assert.deepEqual(mergedBlender.ippExcludedPics, ['NAUFAL']);
  assert.equal(mergedBlender.benefitResult, 'Saving Rp 25jt/tahun');
  assert.equal(mergedBlender.sensoricResult, '-');
  assert.equal(mergedBlender.reportDocuments?.length, 1);

  const absorbedPanci = res.projects.find((p) => p.kodeProject === 'MTPP26-064')!;
  assert.equal(absorbedPanci.ippMonth, '2026-03');
  assert.equal(absorbedPanci.ippSpeedStdDays, 10);
  assert.equal(absorbedPanci.benefitResult, 'Tersedia data');
  assert.equal(absorbedPanci.sensoricResult, 'Pass');
  assert.equal(absorbedPanci.reportDocuments?.length, 1);
});

test('Priority 2: applyExcelImport merges linked -AUTO- duplicate rows in-place without losing official code/KPI, and preserves KPI fields even in Replace mode', () => {
  const existingOfficial = makeProject({
    id: 'hub-nampan',
    kodeProject: 'NPL26-ADD047',
    namaProject: 'Nampan HokBen Melamine',
    section: 'NPL',
    pic: 'JAFAR',
    picKeys: ['JAFAR'],
    year: '2026',
    ippMonth: '2026-05',
    benefitResult: 'Cost reduction 8%',
    sensoricResult: 'Accepted',
    reportDocuments: [{ id: 'doc-nampan', name: 'LHP Nampan', revisions: 1 }],
    status: 'On-Going',
    progress: 60,
  });

  const incomingAutoDup = makeProject({
    id: 'excel-auto-01',
    kodeProject: 'NPL26-AUTO-01',
    namaProject: 'Nampan HokBen',
    section: 'NPL',
    pic: 'JAFAR',
    picKeys: ['JAFAR'],
    year: '2026',
    status: 'Completed',
    progress: 100,
    benefitResult: '',
    sensoricResult: '',
    reportDocuments: [],
  });

  // 1. Merge with linkToExistingMap merges AUTO row into official hub-nampan in-place, preserving official code & name + KPI!
  const mergeRes = applyExcelImport([existingOfficial], [incomingAutoDup], {
    mode: 'merge',
    section: 'NPL',
    year: '2026',
    linkToExistingMap: { 'excel-auto-01': 'hub-nampan' },
  });
  assert.equal(mergeRes.projects.length, 1);
  assert.equal(mergeRes.updated, 1);
  assert.equal(mergeRes.added, 0);
  const merged = mergeRes.projects[0];
  assert.equal(merged.id, 'hub-nampan');
  assert.equal(merged.kodeProject, 'NPL26-ADD047');
  assert.equal(merged.namaProject, 'Nampan HokBen Melamine');
  assert.equal(merged.ippAliasName, 'Nampan HokBen');
  assert.equal(merged.status, 'Completed');
  assert.equal(merged.benefitResult, 'Cost reduction 8%');
  assert.equal(merged.sensoricResult, 'Accepted');
  assert.equal(merged.reportDocuments?.length, 1);

  // 2. Replace mode still preserves KPI review fields for matching projects instead of wiping them!
  const replaceRes = applyExcelImport(
    [existingOfficial],
    [
      makeProject({
        id: 'replace-row-1',
        kodeProject: 'NPL26-ADD047',
        namaProject: 'Nampan HokBen Melamine',
        section: 'NPL',
        pic: 'JAFAR',
        picKeys: ['JAFAR'],
        year: '2026',
        status: 'Completed',
        progress: 100,
        benefitResult: '',
        sensoricResult: '',
        reportDocuments: [],
      }),
    ],
    { mode: 'replace', section: 'NPL', year: '2026' }
  );
  assert.equal(replaceRes.projects.length, 1);
  assert.equal(replaceRes.projects[0].benefitResult, 'Cost reduction 8%');
  assert.equal(replaceRes.projects[0].sensoricResult, 'Accepted');
  assert.equal(replaceRes.projects[0].ippMonth, '2026-05');
  assert.equal(replaceRes.projects[0].reportDocuments?.length, 1);
});

test('Prioritas 0: getWibTodayISO and isProjectPastTargetDate evaluate calendar dates in WIB (UTC+7) rather than UTC', () => {
  // 2026-06-14T16:59:59Z is 2026-06-14 23:59:59 WIB -> still on target date (NOT overdue)
  const beforeWibMidnight = new Date('2026-06-14T16:59:59Z');
  assert.equal(getWibTodayISO(beforeWibMidnight), '2026-06-14');
  assert.equal(
    isProjectPastTargetDate({ status: 'On-Going', targetPenyelesaian: '2026-06-14' }, beforeWibMidnight),
    false
  );

  // 2026-06-14T17:00:01Z is 2026-06-15 00:00:01 WIB (even though UTC is still June 14!) -> OVERDUE
  const afterWibMidnight = new Date('2026-06-14T17:00:01Z');
  assert.equal(getWibTodayISO(afterWibMidnight), '2026-06-15');
  assert.equal(
    isProjectPastTargetDate({ status: 'On-Going', targetPenyelesaian: '2026-06-14' }, afterWibMidnight),
    true
  );
  assert.equal(
    isProjectPastTargetDate({ status: 'On-Going', targetPenyelesaian: '2026-06-15' }, afterWibMidnight),
    false
  );
  assert.equal(
    isProjectPastTargetDate({ status: 'Completed', targetPenyelesaian: '2026-06-14' }, afterWibMidnight),
    false
  );
});






