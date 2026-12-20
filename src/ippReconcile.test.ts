import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attachKPISnapshotToMonths,
  applySelectiveHubSync,
  buildProjectedProjectsForSyncMode,
  getActiveKPISnapshotInfo,
  reconcileIPPProjectsWithHub,
  resolveEffectiveKPIProjects,
  stripKPISnapshotFromMonths,
} from './ippReconcile';
import { EmployeeSupportData, MonthData, Project, SLA_STEPS } from './types';
import { MONTHS, getSupportMonthKey } from './utils';

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-1',
    kodeProject: overrides.kodeProject || 'MTPP26-001',
    namaProject: overrides.namaProject || 'Sample Project',
    section: overrides.section || 'MTPP',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'PROD',
    pic: overrides.pic || 'YUDI',
    picKeys: overrides.picKeys || ['YUDI'],
    year: overrides.year || '2026',
    targetPenyelesaian: overrides.targetPenyelesaian || '2026-01-25',
    initialTargetDate: overrides.initialTargetDate || overrides.targetPenyelesaian || '2026-01-25',
    ippMonth: overrides.ippMonth,
    status: overrides.status || 'Completed',
    progress: overrides.progress ?? 100,
    delayDays: overrides.delayDays ?? 0,
    notes: overrides.notes || '',
    steps: overrides.steps || SLA_STEPS.map(() => true),
    targetDates: overrides.targetDates || { 0: '2026-01-05', 13: '2026-01-25' },
    initialTargetDates: overrides.initialTargetDates || { 0: '2026-01-05', 13: '2026-01-25' },
    actualDates: overrides.actualDates || { 0: '2026-01-05', 13: '2026-01-24' },
    ...overrides,
  };
}

test('reconcileIPPProjectsWithHub detects all 4 discrepancy types, fuzzy link candidates, and stale ipp-* ghosts', () => {
  const hubProjects: Project[] = [
    // 1. Exact synced project
    makeProject({
      id: 'hub-synced',
      kodeProject: 'MTPP26-01',
      namaProject: 'Trial Wajan Teriyaki',
      ippMonth: '2026-01',
      targetPenyelesaian: '2026-01-20',
      actualDates: { 0: '2026-01-05', 13: '2026-01-19' },
    }),
    // 2. Field mismatch (status On-Going in Hub vs Completed in IPP + different month)
    makeProject({
      id: 'hub-mismatch',
      kodeProject: 'MTPP26-02',
      namaProject: 'Alternatif Sumpit Existing',
      status: 'On-Going',
      progress: 70,
      ippMonth: '2026-06',
      targetPenyelesaian: '2026-06-15',
      actualDates: { 0: '2026-05-01' },
    }),
    // 3. Slightly different title in Hub -> should appear as fuzzy candidate for only-in-ipp!
    makeProject({
      id: 'hub-fuzzy',
      kodeProject: 'MTPP26-03',
      namaProject: 'Improvement Menu Teriyaki Pakai Minyak Wijen',
      ippMonth: '2026-05',
      targetPenyelesaian: '2026-05-20',
      actualDates: { 0: '2026-05-02', 13: '2026-05-18' },
    }),
    // 4. Stale sole-PIC ipp-* ghost from old import -> canDeleteFromHub = true
    makeProject({
      id: 'ipp-2026-mtpp-yudi-01-99',
      kodeProject: 'MTPP26-IPP-01-99',
      namaProject: 'Support Project Quality Ghost',
      ippMonth: '2026-01',
    }),
    // 5. Regular shared project in Hub not in IPP -> only-in-hub, canDeleteFromHub = false
    makeProject({
      id: 'hub-shared',
      kodeProject: 'MTPP26-05',
      namaProject: 'Joint Project With Melia',
      pic: 'MELIA, YUDI',
      picKeys: ['MELIA', 'YUDI'],
      ippMonth: '2026-03',
    }),
  ];

  const ippProjects: Project[] = [
    makeProject({
      id: 'ipp-1',
      namaProject: 'Trial Wajan Teriyaki',
      ippMonth: '2026-01',
      targetPenyelesaian: '2026-01-20',
      actualDates: { 0: '2026-01-05', 13: '2026-01-19' },
    }),
    makeProject({
      id: 'ipp-2',
      namaProject: 'Alternatif Sumpit Existing',
      status: 'Completed',
      progress: 100,
      ippMonth: '2026-05',
      targetPenyelesaian: '2026-05-25',
      actualDates: { 0: '2026-05-01', 13: '2026-05-24' },
    }),
    makeProject({
      id: 'ipp-3',
      namaProject: 'Improvement Menu Teriyaki Pakai Minyak Wijen 50ml',
      ippMonth: '2026-05',
      targetPenyelesaian: '2026-05-20',
      actualDates: { 0: '2026-05-02', 13: '2026-05-18' },
    }),
  ];

  const report = reconcileIPPProjectsWithHub(hubProjects, ippProjects, {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
    importScope: 'staff',
  });

  assert.equal(report.syncedCount, 1);
  assert.equal(report.mismatchCount, 1);
  assert.equal(report.onlyInIppCount, 1);
  assert.equal(report.onlyInHubCount, 3); // hub-fuzzy, stale ghost, hub-shared
  assert.equal(report.hasDiscrepancies, true);

  const mismatchItem = report.items.find((i) => i.status === 'field-mismatch')!;
  assert.ok(mismatchItem.diffs.some((d) => d.field === 'status'));
  assert.ok(mismatchItem.diffs.some((d) => d.field === 'month'));

  const onlyIppItem = report.items.find((i) => i.status === 'only-in-ipp')!;
  assert.ok(onlyIppItem.fuzzyCandidates.length >= 1);
  assert.equal(onlyIppItem.fuzzyCandidates[0].hubProjectId, 'hub-fuzzy');
  assert.ok(onlyIppItem.fuzzyCandidates[0].similarityPct >= 75);

  const staleItem = report.items.find((i) => i.hubProject?.id === 'ipp-2026-mtpp-yudi-01-99')!;
  assert.equal(staleItem.isStaleIppGhost, true);
  assert.equal(staleItem.canDeleteFromHub, true);

  const sharedItem = report.items.find((i) => i.hubProject?.id === 'hub-shared')!;
  assert.equal(sharedItem.canDeleteFromHub, false);
});

test('buildProjectedProjectsForSyncMode leaves Hub untouched in kpi-only, isolates in kpi-snapshot, and applies selective links/cleanups in sync-selected', () => {
  const hubProjects = [
    makeProject({ id: 'hub-1', namaProject: 'Existing Hub Only', ippMonth: '2026-01' }),
    makeProject({ id: 'ipp-stale-1', namaProject: 'Old Ghost Row', ippMonth: '2026-01' }),
    makeProject({ id: 'hub-fuzzy', namaProject: 'Teriyaki Sauce Trial', ippMonth: '2026-02' }),
  ];
  const ippProjects = [
    makeProject({ id: 'ipp-new-1', namaProject: 'Teriyaki Sauce Trial New', ippMonth: '2026-02' }),
  ];

  // 1. kpi-only returns exact Hub array unchanged
  const projKpiOnly = buildProjectedProjectsForSyncMode(hubProjects, ippProjects, 'kpi-only', {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
    importScope: 'staff',
  });
  assert.deepEqual(projKpiOnly.map((p) => p.id), ['hub-1', 'ipp-stale-1', 'hub-fuzzy']);

  // 2. kpi-snapshot replaces YUDI's 2026 projects with IPP list without mutating original array
  const projSnapshot = buildProjectedProjectsForSyncMode(hubProjects, ippProjects, 'kpi-snapshot', {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
    importScope: 'staff',
  });
  assert.deepEqual(projSnapshot.map((p) => p.id), ['ipp-new-1']);

  // 3. sync-selected links ipp-new-1 -> hub-fuzzy AND removes stale ghost AND excludes hub-1 non-destructively
  const syncRes = applySelectiveHubSync(hubProjects, ippProjects, {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
    hubLinkMap: { 'ipp-new-1': 'hub-fuzzy' },
    removeHubProjectIds: ['ipp-stale-1'],
    excludeHubProjectIds: ['hub-1'],
  });
  assert.equal(syncRes.updatedCount, 1);
  assert.equal(syncRes.addedCount, 0);
  assert.deepEqual(syncRes.removedStaleIds, ['ipp-stale-1']);
  assert.equal(syncRes.mergedAllProjects.some((p) => p.id === 'ipp-stale-1'), false);
  const linked = syncRes.mergedAllProjects.find((p) => p.id === 'hub-fuzzy')!;
  // Official Hub project name is preserved; differing IPP title is stored as ippAliasName for future auto-matching
  assert.equal(linked.namaProject, 'Teriyaki Sauce Trial');
  assert.equal(linked.ippAliasName, 'Teriyaki Sauce Trial New');
  const excluded = syncRes.mergedAllProjects.find((p) => p.id === 'hub-1')!;
  assert.deepEqual(excluded.ippExcludedPics, ['YUDI']);

  // Re-importing the exact same IPP variant title auto-matches hub-fuzzy via ippAliasName with zero duplicates!
  const recheckReport = reconcileIPPProjectsWithHub(syncRes.mergedAllProjects, ippProjects, {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
    importScope: 'staff',
  });
  assert.equal(recheckReport.onlyInIppCount, 0);
  assert.equal(recheckReport.syncedCount + recheckReport.mismatchCount, 1);
});

test('Priority 1: suggestedAutoLinkHubId triggers on high-confidence title variants and applySelectiveHubSync preserves 14-stage operational history & Hold/Cancel', () => {
  const hubProjects = [
    makeProject({
      id: 'hub-panci',
      kodeProject: 'MTPP26-064',
      namaProject: 'Alternatif Panci 26 cm',
      ippMonth: '2026-04',
      status: 'Hold/Cancel',
      steps: [true, true, true, true, false, false, false, false, false, false, false, false, false, false],
      targetDates: { 0: '2026-04-01', 1: '2026-04-04', 2: '2026-04-08', 3: '2026-04-12' },
      actualDates: { 0: '2026-04-01', 1: '2026-04-05', 2: '2026-04-08' },
      skippedSteps: {},
      stageComments: { 2: 'Menunggu approval vendor' },
      benefitResult: 'Cost saving 12%',
    }),
    makeProject({
      id: 'hub-saikoro',
      kodeProject: 'NPL26-011',
      namaProject: 'Saikoro Katsu',
      ippMonth: '2026-05',
    }),
  ];

  const ippProjects = [
    makeProject({
      id: 'ipp-panci-variant',
      kodeProject: 'MTPP-2026-IPP-YUDI-01',
      namaProject: 'Alt Panci 26cm',
      ippMonth: '2026-04',
      status: 'Completed',
      steps: [true, false, false, false, false, false, false, false, false, true, false, false, true, false],
      skippedSteps: { 1: true, 2: true, 3: true },
      benefitResult: '',
      sensoricResult: 'Pass',
    }),
    makeProject({
      id: 'ipp-saikoro-variant',
      kodeProject: 'MTPP-2026-IPP-YUDI-02',
      namaProject: 'NPL Saikoro Katsu',
      ippMonth: '2026-05',
    }),
    makeProject({
      id: 'ipp-brand-new',
      kodeProject: 'MTPP-2026-IPP-YUDI-03',
      namaProject: 'Pengembangan Saus Wasabi Mayo',
      ippMonth: '2026-06',
    }),
  ];

  const report = reconcileIPPProjectsWithHub(hubProjects, ippProjects, {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
    importScope: 'staff',
  });

  const panciItem = report.items.find((i) => i.ippProject?.id === 'ipp-panci-variant')!;
  const saikoroItem = report.items.find((i) => i.ippProject?.id === 'ipp-saikoro-variant')!;
  const newItem = report.items.find((i) => i.ippProject?.id === 'ipp-brand-new')!;

  assert.equal(panciItem.suggestedAutoLinkHubId, 'hub-panci');
  assert.equal(saikoroItem.suggestedAutoLinkHubId, 'hub-saikoro');
  assert.equal(newItem.suggestedAutoLinkHubId, undefined);

  // Syncing linked panciItem preserves official Hub name, Hold/Cancel status, 14-stage history, stageComments, and non-empty benefitResult
  const synced = applySelectiveHubSync(hubProjects, [ippProjects[0]], {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
    hubLinkMap: { 'ipp-panci-variant': 'hub-panci' },
  });
  const mergedPanci = synced.mergedAllProjects.find((p) => p.id === 'hub-panci')!;
  assert.equal(mergedPanci.namaProject, 'Alternatif Panci 26 cm');
  assert.equal(mergedPanci.ippAliasName, 'Alt Panci 26cm');
  assert.equal(mergedPanci.status, 'Hold/Cancel');
  assert.equal(mergedPanci.steps[1], true);
  assert.equal(mergedPanci.steps[2], true);
  assert.equal(mergedPanci.targetDates?.[1], '2026-04-04');
  assert.equal(mergedPanci.actualDates?.[1], '2026-04-05');
  assert.equal(mergedPanci.skippedSteps?.[1], undefined);
  assert.equal(mergedPanci.stageComments?.[2], 'Menunggu approval vendor');
  assert.equal(mergedPanci.benefitResult, 'Cost saving 12%');
  assert.equal(mergedPanci.sensoricResult, 'Pass');
});

test('KPI snapshot helpers attach, resolve, and strip cleanly without touching other PICs', () => {
  const baseMonths: Record<string, MonthData> = {};
  MONTHS.forEach((m) => {
    baseMonths[m] = { kaizenEntries: [], slaEntries: [], docScore: 0 };
  });

  const snapProj = makeProject({ id: 'snap-yudi-1', namaProject: 'Snapshot Yudi', ippMonth: '2026-02' });
  const withSnap = attachKPISnapshotToMonths(baseMonths, [snapProj], {
    importedAt: '2026-12-18T00:00:00Z',
    sourceFileName: 'IPP_YUDI.xlsx',
    importScope: 'staff',
  });

  const manualKPIs: Record<string, EmployeeSupportData> = { YUDI: {} };
  MONTHS.forEach((m) => {
    manualKPIs.YUDI[getSupportMonthKey('2026', m)] = withSnap[m];
  });

  const info = getActiveKPISnapshotInfo(manualKPIs, 'YUDI', '2026');
  assert.equal(info.isActive, true);
  assert.equal(info.snapshotProjects.length, 1);
  assert.equal(info.meta?.sourceFileName, 'IPP_YUDI.xlsx');

  const hubProjects = [
    makeProject({ id: 'hub-yudi-old', pic: 'YUDI', picKeys: ['YUDI'], ippMonth: '2026-01' }),
    makeProject({ id: 'hub-naufal', pic: 'NAUFAL', picKeys: ['NAUFAL'], ippMonth: '2026-01' }),
  ];
  const resolved = resolveEffectiveKPIProjects(hubProjects, 'YUDI', manualKPIs, '2026');
  assert.equal(resolved.snapshotInfo.isActive, true);
  assert.deepEqual(
    resolved.projects.map((p) => p.id).sort(),
    ['hub-naufal', 'snap-yudi-1']
  );

  const stripped = stripKPISnapshotFromMonths(withSnap);
  const manualAfterStrip: Record<string, EmployeeSupportData> = { YUDI: {} };
  MONTHS.forEach((m) => {
    manualAfterStrip.YUDI[getSupportMonthKey('2026', m)] = stripped[m];
  });
  assert.equal(getActiveKPISnapshotInfo(manualAfterStrip, 'YUDI', '2026').isActive, false);
});
