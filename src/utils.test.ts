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
} from './utils';
import { buildActionWatchlist } from './utils/dashboardAnalytics';
import { Project, SLA_STEPS } from './types';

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

test('getQualitativeResultScore differentiates Accepted, Not significant different, Need Improvement, and empty Other', () => {
  assert.equal(getQualitativeResultScore('Accepted'), 100);
  assert.equal(getQualitativeResultScore('Not significant different'), 75);
  assert.equal(getQualitativeResultScore('Need Improvement'), 40);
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

test('Hold/Cancel preserves actual stages, sets overall progress to 100%, restores on Recalculate, and counts as Closed in KPI', () => {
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
    makeProject({ id: '1', targetPenyelesaian: '2026-01-15', status: 'Completed', pic: 'MELIA' }),
    heldProj,
    makeProject({ id: '3', targetPenyelesaian: '2025-01-20', status: 'Completed', pic: 'MELIA' }),
  ];

  const kpi = calculateEmployeeKPI(projects, 'MELIA', undefined, 'Jan', '2026');
  // 2 Closed projects in Jan 2026 (Completed + Hold/Cancel included in KPI; 2025 excluded)
  assert.equal(kpi.prod.act, 2);
  assert.equal(Math.round(kpi.prod.ach), 67);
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
      actualDates: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, '2026-01-01'])),
    }),
    makeProject({
      id: '2',
      pic: 'NAUFAL',
      targetPenyelesaian: '2026-03-30',
      status: 'Completed',
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      documentRevisions: 0,
      actualDates: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, '2026-01-01'])),
    }),
    makeProject({
      id: '3',
      pic: 'NAUFAL',
      targetPenyelesaian: '2026-03-30',
      status: 'Completed',
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      documentRevisions: 0,
      actualDates: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, '2026-01-01'])),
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
    sensoricResult: 'Need Improvement',
    documentRevisions: 0,
  });
  const first = getProjectKPI(proj);
  const second = getProjectKPI(proj);
  assert.strictEqual(first, second);
  assert.equal(first.benefit, 100);
  assert.equal(first.sensoric, 40);

  const updated = { ...proj, sensoricResult: 'Accepted' };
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

test('calculateStorageEstimate computes Firestore overhead, document counts, status thresholds, and formatBytes', () => {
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
  assert.equal(est.estimatedFirestoreBytes, est.rawBytes * 2);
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
