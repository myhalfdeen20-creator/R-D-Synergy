import test from 'node:test';
import assert from 'node:assert/strict';
import { Project, EmployeeSupportData, SLA_STEPS } from '../types';
import { USER_ACCOUNTS } from '../auth/users';
import { isProjectPastTargetDate } from '../utils';
import {
  classifySheetGroup,
  filterProjectsByScopeAndPeriod,
  getDaysUntilDate,
  getPeriodMonthBounds,
  buildActionWatchlist,
  buildActiveBellAlerts,
  buildExecutiveSummaryInsight,
  buildKPITrendSeries,
  buildTeamWorkloadMatrix,
  buildSectionHealthScorecard,
  buildStageBottleneckAnalysis,
  buildPortfolioMixAndRequesters,
  buildKPIGovernanceAudit,
  getCurrentActiveStage,
} from './dashboardAnalytics';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: overrides.id || 'P-1',
    kodeProject: overrides.kodeProject || 'MTPP26-MTP-01',
    namaProject: overrides.namaProject || 'Test Project',
    section: overrides.section || 'MTPP',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'CORPORATE PROJECT',
    pic: overrides.pic || 'NAUFAL',
    targetPenyelesaian: overrides.targetPenyelesaian ?? '2026-04-15',
    year: overrides.year || '2026',
    progress: overrides.progress ?? 50,
    status: overrides.status || 'On-Going',
    delayDays: overrides.delayDays ?? 0,
    notes: overrides.notes || '',
    steps: overrides.steps || Array(SLA_STEPS.length).fill(false),
    ...overrides,
  };
}

test('classifySheetGroup respects explicit sheetGroup and infers ADDITIONAL from code/group', () => {
  assert.equal(classifySheetGroup(makeProject({ sheetGroup: 'MAIN' })), 'MAIN');
  assert.equal(classifySheetGroup(makeProject({ sheetGroup: 'ADDITIONAL' })), 'ADDITIONAL');
  assert.equal(
    classifySheetGroup(makeProject({ sheetGroup: undefined, kodeProject: 'MTPP26-MTADD-02' })),
    'ADDITIONAL'
  );
  assert.equal(
    classifySheetGroup(makeProject({ sheetGroup: undefined, projectGroup: 'NUTFACTS' })),
    'ADDITIONAL'
  );
  assert.equal(
    classifySheetGroup(makeProject({ sheetGroup: undefined, kodeProject: 'NPL26-01' })),
    'MAIN'
  );
});

test('filterProjectsByScopeAndPeriod filters correctly by scope and quarter/month', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const projects = [
    makeProject({ id: '1', sheetGroup: 'MAIN', targetPenyelesaian: '2026-02-10' }),
    makeProject({ id: '2', sheetGroup: 'ADDITIONAL', targetPenyelesaian: '2026-04-20' }),
    makeProject({ id: '3', sheetGroup: 'MAIN', targetPenyelesaian: '2026-08-15' }),
  ];

  assert.equal(filterProjectsByScopeAndPeriod(projects, 'MAIN', 'FULL_YEAR', refDate).length, 2);
  assert.equal(filterProjectsByScopeAndPeriod(projects, 'ADDITIONAL', 'FULL_YEAR', refDate).length, 1);
  assert.deepEqual(
    filterProjectsByScopeAndPeriod(projects, 'ALL', 'Q1', refDate).map((p) => p.id),
    ['1']
  );
  assert.deepEqual(
    filterProjectsByScopeAndPeriod(projects, 'ALL', 'Q2', refDate).map((p) => p.id),
    ['2']
  );
  assert.deepEqual(
    filterProjectsByScopeAndPeriod(projects, 'ALL', 'CURRENT_MONTH', refDate).map((p) => p.id),
    ['2']
  );
});

test('buildActionWatchlist classifies overdue, dueSoon, extended, and unassigned/no-target items and computes schedule creep', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const stepsFirstTwoDone = Array(SLA_STEPS.length).fill(false);
  stepsFirstTwoDone[0] = true;
  stepsFirstTwoDone[1] = true;

  const projects = [
    // Overdue active
    makeProject({
      id: 'overdue-1',
      status: 'Overdue',
      delayDays: 12,
      targetPenyelesaian: '2026-04-01',
      steps: stepsFirstTwoDone,
    }),
    // Due soon (5 days away) + extended
    makeProject({
      id: 'duesoon-ext',
      status: 'On-Going',
      targetPenyelesaian: '2026-04-15',
      initialTargetDate: '2026-04-01',
      extendHistory: [{ rev: 'Rev 1', delayDays: 14 }],
    }),
    // Missing target date & TBD PIC
    makeProject({
      id: 'no-target',
      status: 'On-Going',
      pic: 'TBD',
      targetPenyelesaian: '',
      targetNote: 'Planning 2027',
    }),
    // Completed project (excluded from watchlist, but counts in schedule creep)
    makeProject({
      id: 'closed-ext',
      status: 'Completed',
      progress: 100,
      targetPenyelesaian: '2026-03-20',
      initialTargetDate: '2026-03-10',
      extendHistory: [{ rev: 'Rev 1', delayDays: 10 }],
    }),
  ];

  const result = buildActionWatchlist(projects, refDate, 14);
  assert.equal(result.counts.all, 3);
  assert.equal(result.counts.overdue, 1);
  assert.equal(result.counts.dueSoon, 1);
  assert.equal(result.counts.extended, 1);
  assert.equal(result.counts.unassignedOrNoTarget, 1);
  // Overdue must be sorted first
  assert.equal(result.items[0].project.id, 'overdue-1');
  assert.equal(result.items[0].activeStage.stageNumber, 3);
  assert.equal(result.scheduleCreep.extendedProjectsCount, 2);
  assert.equal(result.scheduleCreep.totalExtendEvents, 2);
  assert.equal(result.scheduleCreep.shiftedProjectsCount, 2);
  assert.equal(result.scheduleCreep.avgShiftDays, 12);
});

test('buildKPITrendSeries truncates future months and supports monthly vs cumulative mode', () => {
  const refDate = new Date('2026-04-10T00:00:00Z'); // April => index 3
  const projects = [
    makeProject({
      id: 'jan-done',
      pic: 'NAUFAL',
      status: 'Completed',
      progress: 100,
      targetPenyelesaian: '2026-01-20',
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      steps: Array(SLA_STEPS.length).fill(true),
    }),
    makeProject({
      id: 'feb-delayed',
      pic: 'NAUFAL',
      status: 'Completed',
      progress: 100,
      delayDays: 5,
      targetPenyelesaian: '2026-02-20',
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      steps: Array(SLA_STEPS.length).fill(true),
    }),
  ];
  const manualKPIs: Record<string, EmployeeSupportData> = {
    NAUFAL: {
      '2026-Jan': {
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen A', impact: 'High' }],
        slaEntries: [{ id: 's1', desc: 'SLA A' }],
        docScore: 100,
        behavior: { resp: 100, pos: 100, exc: 100, compas: 100, team: 100 },
      },
      '2026-Feb': {
        kaizenEntries: [],
        slaEntries: [],
        docScore: 50,
        behavior: { resp: 60, pos: 60, exc: 60, compas: 60, team: 60 },
      },
    },
  };

  const cum = buildKPITrendSeries(projects, manualKPIs, '2026', ['NAUFAL'], 'cumulative', refDate);
  const mon = buildKPITrendSeries(projects, manualKPIs, '2026', ['NAUFAL'], 'monthly', refDate);

  assert.equal(cum.cutoffMonthIndex, 3);
  assert.equal(cum.points[3].isFuture, false);
  assert.equal(cum.points[4].isFuture, true);
  assert.equal(cum.points[4].score, null);
  // January score should be higher than February monthly score; cumulative February averages Jan + Feb
  assert.ok((mon.points[0].score || 0) > (mon.points[1].score || 0));
  assert.ok((cum.points[1].score || 0) > (mon.points[1].score || 0));
  // Completely empty March stays 0 without carrying forward stale prior-month indicators
  assert.equal(mon.points[2].score, 0);
  assert.equal(cum.points[2].score, 0);
});

test('buildTeamWorkloadMatrix calculates weighted load by complexity and sorts highest load first', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const projects = [
    makeProject({ id: '1', pic: 'NAUFAL', kategori: 'Heavy', status: 'On-Going' }),
    makeProject({ id: '2', pic: 'NAUFAL', kategori: 'Heavy', status: 'Overdue', delayDays: 5 }),
    makeProject({ id: '3', pic: 'NAUFAL', kategori: 'Medium', status: 'On-Going' }),
    makeProject({ id: '4', pic: 'NAUFAL', kategori: 'Medium', status: 'On-Going' }),
    makeProject({ id: '5', pic: 'YUDI', kategori: 'Easy', status: 'On-Going' }),
    makeProject({ id: '6', pic: 'YUDI', kategori: 'Heavy', status: 'Completed', progress: 100 }),
  ];

  const rows = buildTeamWorkloadMatrix(projects, {}, '2026', USER_ACCOUNTS, refDate);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].picKey, 'NAUFAL');
  assert.equal(rows[0].weightedActiveLoad, 3 + 3 + 2 + 2); // 10 => Tinggi
  assert.equal(rows[0].loadLevel, 'Tinggi');
  assert.equal(rows[0].overdueCount, 1);

  assert.equal(rows[1].picKey, 'YUDI');
  assert.equal(rows[1].weightedActiveLoad, 1); // Only 1 active Easy; Completed Heavy excluded from active load
  assert.equal(rows[1].completedCount, 1);
  assert.equal(rows[1].loadLevel, 'Ringan');
});

test('buildSectionHealthScorecard compares accessible sections accurately', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const projects = [
    makeProject({ id: '1', section: 'MTPP', status: 'Completed', progress: 100 }),
    makeProject({ id: '2', section: 'MTPP', status: 'Overdue', delayDays: 8 }),
    makeProject({ id: '3', section: 'NPL', status: 'On-Going', pic: 'JAFAR' }),
  ];

  const rows = buildSectionHealthScorecard(projects, {}, '2026', ['All'], refDate);
  assert.equal(rows.length, 6);
  const mtpp = rows.find((r) => r.section === 'MTPP')!;
  assert.equal(mtpp.totalProjects, 2);
  assert.equal(mtpp.completedCount, 1);
  assert.equal(mtpp.overdueCount, 1);
  assert.equal(mtpp.activeDelayDays, 8);
  assert.equal(mtpp.completionRate, 50);
  assert.equal(mtpp.onTimeSlaRate, 50);
});

test('buildStageBottleneckAnalysis tracks active waiting stages and historical working-day delays', () => {
  const steps = Array(SLA_STEPS.length).fill(false);
  steps[0] = true;
  steps[1] = true;

  const projects = [
    makeProject({
      id: '1',
      status: 'On-Going',
      steps,
      targetDates: { 1: '2026-03-02' }, // Monday
      actualDates: { 1: '2026-03-05' }, // Thursday => 3 working days late
    }),
    makeProject({
      id: '2',
      status: 'Completed',
      progress: 100,
      steps: Array(SLA_STEPS.length).fill(true),
      targetDates: { 1: '2026-03-09' },
      actualDates: { 1: '2026-03-10' }, // 1 working day late
    }),
  ];

  const rows = buildStageBottleneckAnalysis(projects);
  assert.equal(rows.length, SLA_STEPS.length);
  // Active project 1 is waiting on stage index 2 (Stage 3)
  assert.equal(rows[2].activeWaitingCount, 1);
  // Stage index 1 had 2 delayed occurrences totaling 4 working days (avg 2.0)
  assert.equal(rows[1].delayedOccurrences, 2);
  assert.equal(rows[1].totalDelayWorkingDays, 4);
  assert.equal(rows[1].avgDelayWorkingDays, 2);
  assert.equal(getCurrentActiveStage(projects[0]).stageNumber, 3);
});

test('buildPortfolioMixAndRequesters aggregates Main vs Additional and top requesters', () => {
  const projects = [
    makeProject({ id: '1', sheetGroup: 'MAIN', projectGroup: 'MTP', requestBy: 'YUSUF - PROC', status: 'Completed' }),
    makeProject({ id: '2', sheetGroup: 'ADDITIONAL', projectGroup: 'MTADD', requestBy: 'YUSUF - PROC', status: 'On-Going' }),
    makeProject({ id: '3', sheetGroup: 'ADDITIONAL', projectGroup: 'PACKADD', requestBy: 'INTERNAL', status: 'Completed' }),
  ];

  const mix = buildPortfolioMixAndRequesters(projects);
  assert.equal(mix.mainCount, 1);
  assert.equal(mix.additionalCount, 2);
  assert.equal(mix.topRequesters[0].requester, 'YUSUF - PROC');
  assert.equal(mix.topRequesters[0].total, 2);
  assert.equal(mix.topRequesters[0].active, 1);
  assert.equal(mix.topRequesters[0].completed, 1);
});

test('buildKPIGovernanceAudit detects completed projects missing benefit/sensoric and employees missing monthly support data', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const projects = [
    makeProject({
      id: 'done-missing',
      pic: 'NAUFAL',
      status: 'Completed',
      progress: 100,
      benefitResult: '',
      sensoricResult: '',
    }),
    makeProject({
      id: 'done-ok',
      pic: 'YUDI',
      status: 'Completed',
      progress: 100,
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
    }),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Apr': {
        kaizenEntries: [{ id: 'k1', desc: 'Improve packaging', impact: 'Save time' }],
        slaEntries: [{ id: 's1', desc: 'Audit' }],
        docScore: 95,
        behavior: { resp: 90, pos: 90, exc: 90, compas: 90, team: 90 },
      },
    },
  };

  const audit = buildKPIGovernanceAudit(
    projects,
    manualKPIs,
    '2026',
    ['NAUFAL', 'YUDI'],
    USER_ACCOUNTS,
    refDate
  );

  assert.equal(audit.referenceMonthName, 'Apr');
  assert.equal(audit.missingQualitativeProjects.length, 1);
  assert.equal(audit.missingQualitativeProjects[0].project.id, 'done-missing');
  assert.equal(audit.missingBenefitCount, 1);
  assert.equal(audit.missingSensoricCount, 1);
  assert.equal(audit.missingSupportEmployees.length, 1);
  assert.equal(audit.missingSupportEmployees[0].picKey, 'NAUFAL');
  assert.equal(audit.missingSupportEmployees[0].missingBehavior, true);
  assert.ok(audit.weakestComponents.length === 9);
});

test('buildActiveBellAlerts excludes completed delays and matches active watchlist 1:1', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const projects = [
    makeProject({
      id: 'completed-delayed',
      status: 'Completed',
      progress: 100,
      delayDays: 14,
      targetPenyelesaian: '2026-03-01',
    }),
    makeProject({
      id: 'active-overdue',
      status: 'Overdue',
      delayDays: 6,
      targetPenyelesaian: '2026-04-02',
    }),
    makeProject({
      id: 'active-past-target',
      status: 'On-Going',
      delayDays: 0,
      targetPenyelesaian: '2026-04-05',
    }),
    makeProject({
      id: 'active-due-soon',
      status: 'On-Going',
      delayDays: 0,
      targetPenyelesaian: '2026-04-18',
    }),
  ];

  const watchlist = buildActionWatchlist(projects, refDate);
  const alerts = buildActiveBellAlerts(projects, refDate);

  assert.equal(alerts.length, watchlist.counts.all);
  assert.equal(alerts.length, 3);
  assert.equal(alerts.some((a) => a.project.id === 'completed-delayed'), false);
  assert.equal(alerts[0].project.id, 'active-overdue');
  assert.equal(alerts[0].severity, 'critical');
  assert.match(alerts[0].reason, /Overdue · 6 hr delay/);
  assert.equal(alerts[1].project.id, 'active-past-target');
  assert.match(alerts[1].reason, /Lewat target · 5 hr/);
  assert.equal(alerts[2].project.id, 'active-due-soon');
  assert.equal(alerts[2].severity, 'warning');
  assert.match(alerts[2].reason, /Due dalam 8 hari/);
});

test('buildExecutiveSummaryInsight produces plain-language Indonesian summary for critical and healthy states', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const riskyProjects = [
    makeProject({ id: '1', pic: 'NAUFAL', kategori: 'Heavy', status: 'Overdue', delayDays: 4, targetPenyelesaian: '2026-04-01' }),
    makeProject({ id: '2', pic: 'NAUFAL', kategori: 'Heavy', status: 'On-Going', targetPenyelesaian: '2026-04-16' }),
    makeProject({ id: '3', pic: 'NAUFAL', kategori: 'Heavy', status: 'On-Going', targetPenyelesaian: '2026-07-01' }),
    makeProject({ id: '4', pic: 'NAUFAL', kategori: 'Medium', status: 'On-Going', targetPenyelesaian: '2026-08-01' }),
  ];

  const watchlist = buildActionWatchlist(riskyProjects, refDate);
  const workload = buildTeamWorkloadMatrix(riskyProjects, {}, '2026', USER_ACCOUNTS, refDate);
  const summary = buildExecutiveSummaryInsight({
    totalProjects: 4,
    completedProjects: 0,
    onTimeSlaRate: 75.0,
    watchlist,
    teamWorkload: workload,
    isManagerOrLead: true,
  });

  assert.equal(summary.tone, 'critical');
  assert.match(summary.headline, /1 project aktif melewati jadwal/);
  assert.match(summary.headline, /1 jatuh tempo ≤ 14 hari/);
  assert.match(summary.detail, /Beban tertinggi: Naufal/);
  assert.match(summary.detail, /On-Time SLA 75.0%/);

  const healthyProjects = [
    makeProject({ id: 'ok', status: 'Completed', progress: 100, targetPenyelesaian: '2026-03-01' }),
  ];
  const healthySummary = buildExecutiveSummaryInsight({
    totalProjects: 1,
    completedProjects: 1,
    onTimeSlaRate: 100,
    watchlist: buildActionWatchlist(healthyProjects, refDate),
    teamWorkload: [],
    isManagerOrLead: false,
  });
  assert.equal(healthySummary.tone, 'healthy');
  assert.match(healthySummary.headline, /sesuai jadwal/);
  assert.match(healthySummary.detail, /1 dari 1 project selesai/);
});

test('BOD Audit: buildSectionHealthScorecard matches buildTeamWorkloadMatrix PIC count & avg KPI 1:1 and tracks overdueTargetDays', () => {
  const refDate = new Date('2026-04-10T00:00:00Z');
  const projects = [
    // RTL project collaborated by RIFKY (RTL) + YUDI (MTPP primary) -> YUDI must NOT be double-counted into RTL PIC count
    makeProject({
      id: 'rtl-1',
      section: 'RTL',
      pic: 'RIFKY, YUDI',
      status: 'Overdue',
      progress: 60,
      delayDays: 12,
      targetPenyelesaian: '2026-03-01', // 40 calendar days past refDate
      steps: SLA_STEPS.map((_, i) => i < 8),
    }),
    makeProject({
      id: 'mtpp-1',
      section: 'MTPP',
      pic: 'YUDI',
      status: 'Completed',
      progress: 100,
      delayDays: 0,
      targetPenyelesaian: '2026-03-15',
      steps: SLA_STEPS.map(() => true),
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
    }),
  ];

  const workload = buildTeamWorkloadMatrix(projects, {}, '2026', USER_ACCOUNTS, refDate);
  const scorecard = buildSectionHealthScorecard(
    projects,
    {},
    '2026',
    ['All'],
    refDate,
    'FULL_YEAR',
    USER_ACCOUNTS,
    workload
  );

  const totalScorecardPics = scorecard.reduce((sum, s) => sum + s.activePicCount, 0);
  assert.equal(totalScorecardPics, workload.length);

  const rtlRow = scorecard.find((s) => s.section === 'RTL')!;
  const rtlWorkloadPics = workload.filter((w) => w.section === 'RTL');
  assert.equal(rtlRow.activePicCount, rtlWorkloadPics.length);
  assert.equal(rtlRow.workingPicCount, 1);
  assert.equal(rtlRow.activeDelayDays, 12);
  assert.equal(rtlRow.overdueTargetDays, 40);
  const expectedRtlAvgKpi =
    rtlWorkloadPics.length > 0
      ? Number(
          (
            rtlWorkloadPics.reduce((s, r) => s + r.kpiYtd, 0) / rtlWorkloadPics.length
          ).toFixed(1)
        )
      : 0;
  assert.equal(rtlRow.avgKpiYtd, expectedRtlAvgKpi);
});

test('Prioritas 1: WIB timezone parity across UTC/WIB midnight boundary (00:30 WIB = 17:30Z previous day)', () => {
  // 2026-06-30T17:30:00Z is 2026-07-01 00:30 WIB (July 1 in Jakarta, June 30 in UTC)
  const wibMidnightBoundary = new Date('2026-06-30T17:30:00Z');

  // Target 2026-06-30 is already 1 day past due in WIB (consistent with isProjectPastTargetDate)
  assert.equal(getDaysUntilDate('2026-06-30', wibMidnightBoundary), -1);
  assert.equal(getDaysUntilDate('2026-07-01', wibMidnightBoundary), 0);
  assert.equal(
    isProjectPastTargetDate(
      { status: 'On-Going', targetPenyelesaian: '2026-06-30' },
      wibMidnightBoundary
    ),
    true
  );

  // CURRENT_MONTH resolves to July (index 6), NOT June (index 5)
  assert.deepEqual(getPeriodMonthBounds('CURRENT_MONTH', wibMidnightBoundary), {
    startMonth: 6,
    endMonth: 6,
  });

  // KPI trend cutoff resolves to July (index 6)
  const trend = buildKPITrendSeries([], {}, '2026', ['NAUFAL'], 'cumulative', wibMidnightBoundary);
  assert.equal(trend.cutoffMonthIndex, 6);
  assert.equal(trend.points[6].isFuture, false);
  assert.equal(trend.points[7].isFuture, true);
});



