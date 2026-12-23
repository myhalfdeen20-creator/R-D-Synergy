import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { mockProjects } from './data';
import { buildTimelineWorkbook } from './exportUtils';
import {
  applyExcelImport,
  buildSimpleTemplateWorkbook,
  buildTemplateWorkbook,
  parseExcelWorkbook,
  parseFlexibleDate,
  stripCommentAuthor,
} from './excelImport';
import {
  calculateDashboardStats,
  calculateEmployeeKPI,
  filterProjectsByYear,
  getAvailableYears,
  normalizeProject,
} from './utils';
import { createLocalDataStore, StorageBackend } from './services/dataStore';
import { EmployeeSupportData, Project, SLA_STEPS } from './types';
import { buildImpStaffMonthlyKPI } from './impStaffKpi';
import { buildSectionHeadMonthlyKPI } from './sectionHeadKpi';
import { USER_ACCOUNTS } from './auth/users';

function createMemoryStorage(): StorageBackend {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('MTPP 2026 dataset has exact 142 projects matching all confirmed user choices', () => {
  assert.equal(mockProjects.length, 142);

  // 1. Option B: all codes start with MTPP26- (none left with IMP26-)
  for (const p of mockProjects) {
    assert.equal(p.section, 'MTPP');
    assert.ok(p.kodeProject.startsWith('MTPP26-'), `Expected MTPP26- prefix, got ${p.kodeProject}`);
    assert.equal(p.kodeProject.includes('IMP26-'), false, `Unexpected IMP26- in ${p.kodeProject}`);
  }

  // 2. Option A: PACK-01 to PACK-10 kept as 1 project
  const packMain = mockProjects.filter((p) => p.projectGroup === 'PACK');
  assert.equal(packMain.length, 1);
  assert.equal(packMain[0].kodeProject, 'MTPP26-PACK-01 to MTPP26-PACK-10');

  // 3. Option B: MTADD-56, -57, -62, -63 forced to Hold/Cancel
  for (const code of ['MTPP26-MTADD-56', 'MTPP26-MTADD-57', 'MTPP26-MTADD-62', 'MTPP26-MTADD-63']) {
    const found = mockProjects.find((p) => p.kodeProject === code);
    assert.ok(found, `Missing ${code}`);
    assert.equal(found!.status, 'Hold/Cancel');
  }

  // Exact counts: 37 MAIN + 105 ADDITIONAL; 112 Completed, 10 On-Going, 2 Overdue (active extended), 18 Hold/Cancel
  assert.equal(mockProjects.filter((p) => p.sheetGroup === 'MAIN').length, 37);
  assert.equal(mockProjects.filter((p) => p.sheetGroup === 'ADDITIONAL').length, 105);
  assert.equal(mockProjects.filter((p) => p.status === 'Completed').length, 112);
  assert.equal(mockProjects.filter((p) => p.status === 'On-Going').length, 10);
  assert.equal(mockProjects.filter((p) => p.status === 'Overdue').length, 2);
  assert.equal(mockProjects.filter((p) => p.status === 'Hold/Cancel').length, 18);

  const dashStatsMidYear = calculateDashboardStats(
    mockProjects,
    new Date('2026-07-01T00:00:00Z')
  );
  assert.equal(dashStatsMidYear.overdueProjects, 2);
  assert.equal(dashStatsMidYear.overduePercentage, '1.4');
  assert.equal(dashStatsMidYear.totalDelay, 592);
  assert.equal(dashStatsMidYear.closedDelay, 425);
  assert.equal(dashStatsMidYear.activeDelay, 167);

  // On 2026-12-03, the 8 On-Going projects with Jul/Nov 2026 targets are promoted to Overdue consistently
  const dashStatsDec = calculateDashboardStats(
    mockProjects,
    new Date('2026-12-03T00:00:00Z')
  );
  assert.equal(dashStatsDec.overdueProjects, 10);
  assert.equal(dashStatsDec.ongoingProjects, 2);

  // 4. Option A: Completed stages have actualDates populated (both Table D comments & target fallback)
  const mtp07 = mockProjects.find((p) => p.kodeProject === 'MTPP26-MTP-07')!;
  const mtp07Actuals = mtp07.actualDates as Record<number, string>;
  assert.equal(mtp07Actuals[1], '2026-06-08'); // from Table D comment "actual : 8 Jun 26"
  assert.equal(mtp07Actuals[7], '2026-06-29'); // from Table D comment "actual 29 Jun 26"
  assert.ok(mtp07Actuals[0], 'S1 actualDate filled from target date');

  // 5. Option B: 8 obvious 2025->2026 year typos fixed; PACKADD-13/14 S5 2026-02-06 preserved
  assert.equal(mockProjects.find((p) => p.kodeProject === 'MTPP26-MTP-01')!.targetDates?.[6], '2026-01-28');
  assert.equal(mockProjects.find((p) => p.kodeProject === 'MTPP26-MTP-05')!.targetDates?.[8], '2026-05-22');
  assert.equal(mockProjects.find((p) => p.kodeProject === 'MTPP26-MTP-34')!.targetDates?.[2], '2026-08-25');
  assert.equal(mockProjects.find((p) => p.kodeProject === 'MTPP26-PACKADD-13')!.targetDates?.[4], '2026-02-06');

  // 6 Hold projects without target date still appear inside Year 2026 filter
  const year2026 = filterProjectsByYear(mockProjects, '2026');
  assert.equal(year2026.length, 142);
  const mtp09 = mockProjects.find((p) => p.kodeProject === 'MTPP26-MTP-09')!;
  assert.equal(mtp09.targetPenyelesaian, '');
  assert.equal(mtp09.targetNote, 'Planning 2027');
  assert.deepEqual(getAvailableYears(mockProjects), ['2026']);

  // KPI sanity check for YUDI, NAUFAL, MELIA
  for (const emp of ['YUDI', 'NAUFAL', 'MELIA']) {
    const kpi = calculateEmployeeKPI(mockProjects, emp, undefined, undefined, '2026');
    assert.ok(Number.isFinite(kpi.totalScore) && kpi.totalScore > 0, `KPI finite & positive for ${emp}`);
  }
});

test('buildTimelineWorkbook produces standardized 4-sheet workbook for MTPP and round-trips through parseExcelWorkbook', async () => {
  const wb = buildTimelineWorkbook(mockProjects, '2026', 'MTPP');

  assert.equal(wb.worksheets.length, 4);
  const mainSheet = wb.getWorksheet('MAIN PROJECT 2026');
  const addSheet = wb.getWorksheet('ADDITIONAL PROJECT');
  const slaSheet = wb.getWorksheet('SLA');
  const rekapSheet = wb.getWorksheet('REKAP CLOSED PROJECT');
  assert.ok(mainSheet, 'MAIN PROJECT 2026 sheet exists');
  assert.ok(addSheet, 'ADDITIONAL PROJECT sheet exists');
  assert.ok(slaSheet, 'SLA sheet exists');
  assert.ok(rekapSheet, 'REKAP CLOSED PROJECT sheet exists');

  // Standardized tab colors
  assert.equal(mainSheet!.properties.tabColor?.argb, 'FFFF0000');
  assert.equal(addSheet!.properties.tabColor?.argb, 'FF002060');
  assert.equal(slaSheet!.properties.tabColor?.argb, 'FF00B050');
  assert.equal(rekapSheet!.properties.tabColor?.argb, 'FF1F4E79');

  // Freeze pane I12 (xSplit=8, ySplit=11)
  assert.equal((mainSheet!.views[0] as any).xSplit, 8);
  assert.equal((mainSheet!.views[0] as any).ySplit, 11);

  // Merged PT1/PT2 header N9:O9
  assert.equal(mainSheet!.getCell('N9').value, '6');
  assert.ok(String(mainSheet!.getCell('N10').value).includes('PT1'));
  assert.ok(String(mainSheet!.getCell('O10').value).includes('PT2'));

  // Write to buffer and parse back via parseExcelWorkbook
  const rawBuffer = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(rawBuffer as ArrayBuffer, {
    targetSection: 'MTPP',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.detectedFormat, 'timeline_sla');
    assert.equal(parsed.summary.total, 142);
    assert.equal(parsed.summary.mainCount, 37);
    assert.equal(parsed.summary.additionalCount, 105);
    assert.equal(parsed.summary.completedCount, 112);
    assert.equal(parsed.summary.onGoingCount, 10);
    assert.equal(parsed.summary.overdueCount, 2);
    assert.equal(parsed.summary.holdCount, 18);
    assert.equal(parsed.summary.extendRowCount, 11);

    const mtadd39 = parsed.projects.find((p) => p.kodeProject === 'MTPP26-MTADD-39');
    assert.ok(mtadd39);
    assert.equal(mtadd39!.extendHistory?.length, 4);
    assert.equal(mtadd39!.delayDays, 122);
    assert.equal(mtadd39!.status, 'Overdue');

    const packadd33 = parsed.projects.find((p) => p.kodeProject === 'MTPP26-PACKADD-33');
    assert.ok(packadd33);
    assert.equal(packadd33!.delayDays, 45);
    assert.equal(packadd33!.status, 'Overdue');

    const mtp09 = parsed.projects.find((p) => p.kodeProject === 'MTPP26-MTP-09');
    assert.ok(mtp09);
    assert.equal(mtp09!.targetNote, 'Planning 2027');
    assert.equal(mtp09!.year, '2026');
  }
});

test('parseExcelWorkbook normalizes IMP26- prefix, fixes year typos, and detects Hold notes', async () => {
  const wb = buildTemplateWorkbook('LAB', '2026');
  const mainSheet = wb.getWorksheet('MAIN PROJECT 2026')!;
  // Modify sample row to simulate IMP26- code, 2025 year typo on S4, and "Hold on" note
  mainSheet.getCell('D12').value = 'IMP26-LAB-01';
  mainSheet.getCell('I12').value = new Date(Date.UTC(2026, 2, 1)); // S1 = 2026-03-01
  mainSheet.getCell('L12').value = new Date(Date.UTC(2025, 3, 15)); // S4 typo = 2025-04-15 -> should fix to 2026-04-15
  mainSheet.getCell('AF12').value = '1. Sample ready\nHold on, menunggu alat baru';

  const buf = await wb.xlsx.writeBuffer();
  const res = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'LAB',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.projects.length, 2);
    const labMain = res.projects.find((p) => p.sheetGroup === 'MAIN')!;
    assert.equal(labMain.kodeProject, 'LAB26-LAB-01');
    assert.equal(labMain.section, 'LAB');
    assert.equal(labMain.status, 'Hold/Cancel');
    assert.equal(labMain.targetDates?.[3], '2026-04-15');
    assert.equal(res.fixedTypos.length, 1);
    assert.equal(res.fixedTypos[0].from, '2025-04-15');
    assert.equal(res.fixedTypos[0].to, '2026-04-15');
  }
});

test('applyExcelImport merge preserves KPI quality fields & other sections; replace scopes strictly to section+year', () => {
  const existing: Project[] = [
    normalizeProject({
      id: 'OLD-ID-1',
      kodeProject: 'LAB26-01',
      namaProject: 'Old Lab Name',
      section: 'LAB',
      kategori: 'Medium',
      requestBy: 'QA',
      pic: 'MUTIA',
      targetPenyelesaian: '2026-05-01',
      progress: 50,
      status: 'On-Going',
      delayDays: 0,
      notes: '',
      steps: Array(SLA_STEPS.length).fill(false),
      benefitResult: 'Accepted',
      sensoricResult: 'Accepted',
      documentRevisions: 1,
    }),
    normalizeProject({
      id: 'ADM26-01',
      kodeProject: 'ADM26-01',
      namaProject: 'Admin Project',
      section: 'ADM',
      kategori: 'Easy',
      requestBy: 'R&D',
      pic: 'RADIT',
      targetPenyelesaian: '2026-06-01',
      progress: 100,
      status: 'Completed',
      delayDays: 0,
      notes: '',
      steps: Array(SLA_STEPS.length).fill(true),
    }),
  ];

  const incoming: Project[] = [
    normalizeProject({
      id: 'LAB26-01',
      kodeProject: 'LAB26-01',
      namaProject: 'Updated Lab Name',
      section: 'LAB',
      kategori: 'Heavy',
      requestBy: 'QA',
      pic: 'MUTIA, NANDA',
      targetPenyelesaian: '2026-05-15',
      progress: 100,
      status: 'Completed',
      delayDays: 0,
      notes: 'Done',
      steps: Array(SLA_STEPS.length).fill(true),
    }),
    normalizeProject({
      id: 'LAB26-02',
      kodeProject: 'LAB26-02',
      namaProject: 'New Lab Project',
      section: 'LAB',
      kategori: 'Easy',
      requestBy: 'QA',
      pic: 'NANDA',
      targetPenyelesaian: '2026-07-01',
      progress: 0,
      status: 'On-Going',
      delayDays: 0,
      notes: '',
      steps: Array(SLA_STEPS.length).fill(false),
    }),
  ];

  const merged = applyExcelImport(existing, incoming, { mode: 'merge', section: 'LAB', year: '2026' });
  assert.equal(merged.updated, 1);
  assert.equal(merged.added, 1);
  assert.equal(merged.projects.length, 3);
  const updatedLab = merged.projects.find((p) => p.kodeProject === 'LAB26-01')!;
  assert.equal(updatedLab.namaProject, 'Updated Lab Name');
  assert.equal(updatedLab.benefitResult, 'Accepted'); // preserved
  assert.equal(updatedLab.documentRevisions, 1); // preserved

  const replaced = applyExcelImport(existing, [incoming[1]], { mode: 'replace', section: 'LAB', year: '2026' });
  assert.equal(replaced.projects.length, 2);
  assert.ok(replaced.projects.some((p) => p.kodeProject === 'ADM26-01'), 'ADM section untouched');
  assert.ok(replaced.projects.some((p) => p.kodeProject === 'LAB26-02'));
  assert.equal(replaced.projects.some((p) => p.kodeProject === 'LAB26-01'), false);
});

test('dataStore one-time MTPP 2026 migration upgrades old MTPP data while preserving LAB section & KPI quality fields', async () => {
  const storage = createMemoryStorage();
  const legacySeed: Record<string, Project> = {
    'MTPP26-MTADD-01': normalizeProject({
      id: 'MTPP26-MTADD-01',
      kodeProject: 'MTPP26-MTADD-01',
      namaProject: 'Legacy Name',
      section: 'MTPP',
      kategori: 'Medium',
      requestBy: 'Management',
      pic: 'YUDI',
      targetPenyelesaian: '2026-01-15',
      progress: 100,
      status: 'Completed',
      delayDays: 0,
      notes: '',
      steps: Array(SLA_STEPS.length).fill(true),
      benefitResult: 'Accepted',
    }),
    'LAB26-01': normalizeProject({
      id: 'LAB26-01',
      kodeProject: 'LAB26-01',
      namaProject: 'Preserved Lab Project',
      section: 'LAB',
      kategori: 'Easy',
      requestBy: 'QA',
      pic: 'MUTIA',
      targetPenyelesaian: '2026-08-01',
      progress: 40,
      status: 'On-Going',
      delayDays: 0,
      notes: '',
      steps: Array(SLA_STEPS.length).fill(false),
    }),
  };
  storage.setItem('rd_synergy_projects_v3', JSON.stringify(legacySeed));

  const store = createLocalDataStore(storage, mockProjects);
  const all = await store.listProjects({ year: '2026' });
  assert.equal(all.length, 143); // 142 upgraded MTPP + 1 preserved LAB
  assert.ok(all.some((p) => p.kodeProject === 'LAB26-01'));
  const upgraded01 = all.find((p) => p.kodeProject === 'MTPP26-MTADD-01')!;
  assert.equal(upgraded01.requestBy, 'ERIK - PROC'); // upgraded from MD
  assert.equal(upgraded01.benefitResult, 'Accepted'); // preserved from existing browser data
});

test('parseFlexibleDate parses Indonesian/English comment dates accurately and rejects multi-entry shelf-life text', () => {
  assert.equal(parseFlexibleDate('actual : 8 Jun 26'), '2026-06-08');
  assert.equal(parseFlexibleDate('Actual 10 Agustus 26'), '2026-08-10');
  assert.equal(parseFlexibleDate('21 Okt 26'), '2026-10-21');
  assert.equal(parseFlexibleDate('21 Apr  26'), '2026-04-21');
  assert.equal(parseFlexibleDate('2026-11-30'), '2026-11-30');
  assert.equal(
    parseFlexibleDate(
      '1. Shelflife B+1 : 24 Feb 26 — 2. Shelfife B+2 : 26 Mar 26 — 3. Shelflife B+6 : 24 July 26'
    ),
    ''
  );
  assert.equal(stripCommentAuthor('melia.ningtyas:\nactual : 8 Jun 26'), 'actual : 8 Jun 26');
  assert.equal(stripCommentAuthor('actual : 8 Jun 26'), 'actual : 8 Jun 26');
  assert.equal(stripCommentAuthor('melia.ningtyas:\n20 Feb 26'), '20 Feb 26');
});

test('all 142 projects round-trip losslessly across every field and match Section 10 layout spec', async () => {
  const wb = buildTimelineWorkbook(mockProjects, '2026', 'MTPP');
  const mainSheet = wb.getWorksheet('MAIN PROJECT 2026')!;
  const addSheet = wb.getWorksheet('ADDITIONAL PROJECT')!;

  // Section 10.1 & 10.5 header row heights and full verbatim header texts
  assert.equal(mainSheet.getRow(9).height, 40);
  assert.equal(mainSheet.getRow(10).height, 143);
  assert.equal(addSheet.getRow(9).height, 77);
  assert.equal(addSheet.getRow(10).height, 80);
  assert.ok(String(mainSheet.getCell('N10').value).includes('Production Trial dilakukan jika diperlukan'));

  // Section 10.13 exact row heights (MTP-06 = row 17 -> 409 pt, PACKADD-33 = row 117 -> 193 pt)
  assert.equal(mainSheet.getRow(17).height, 409);
  assert.equal(addSheet.getRow(117).height, 193);
  assert.equal(addSheet.getRow(118).height, 193);

  // Section 10.11 newline restoration from ' — ' on project name
  assert.ok(String(addSheet.getCell('E15').value).includes('\nPrevious project tim PPR'));

  // Standardized NPL Rencana vs Extend row formulas & colors
  // MTADD-04: row 15 (Rencana) has guarded AB formula (0); row 16 (Extend-1) has guarded AB formula (30) & blank B..D/AG
  assert.equal(
    (addSheet.getCell('AB15').value as any).formula,
    'IF(AND(ISNUMBER(AA15),ISNUMBER(Z15)),MAX(0,AA15-Z15),"")'
  );
  assert.equal((addSheet.getCell('AB15').value as any).result ?? 0, 0);
  assert.equal(
    (addSheet.getCell('AB16').value as any).formula,
    'IF(AND(ISNUMBER(AA16),ISNUMBER(Z15)),MAX(0,AA16-Z15),"")'
  );
  assert.equal((addSheet.getCell('AB16').value as any).result, 30);
  assert.equal(addSheet.getCell('B16').value, null);
  assert.equal(addSheet.getCell('D16').value, null);
  assert.equal(addSheet.getCell('AG16').value, '');
  assert.equal((addSheet.getCell('E16').fill as any)?.fgColor?.argb, 'FFFFFF00');
  assert.equal((addSheet.getCell('AG16').fill as any)?.fgColor?.argb, 'FFFFFF00');

  // MTADD-39 (Overdue, rows 53–57): completed stages I..N have #FBE5D6; incomplete stages P/S/V & Extend rows have NO orange fill; Z57 is NOT merged (NPL standard)
  assert.equal((addSheet.getCell('I53').fill as any)?.fgColor?.argb, 'FFFBE5D6');
  assert.equal((addSheet.getCell('N53').fill as any)?.fgColor?.argb, 'FFFBE5D6');
  assert.equal((addSheet.getCell('P53').fill as any)?.fgColor?.argb, undefined);
  assert.equal((addSheet.getCell('S53').fill as any)?.fgColor?.argb, undefined);
  assert.equal((addSheet.getCell('X53').fill as any)?.fgColor?.argb, undefined);
  assert.equal((addSheet.getCell('S57').fill as any)?.fgColor?.argb, undefined);
  assert.equal(addSheet.getCell('Z57').isMerged, false);
  assert.equal(
    (addSheet.getCell('AB53').value as any).formula,
    'IF(AND(ISNUMBER(AA53),ISNUMBER(Z53)),MAX(0,AA53-Z53),"")'
  );
  assert.equal((addSheet.getCell('AB53').value as any).result ?? 0, 0);
  assert.equal(
    (addSheet.getCell('AB57').value as any).formula,
    'IF(AND(ISNUMBER(AA57),ISNUMBER(Z53)),MAX(0,AA57-Z53),"")'
  );
  assert.equal((addSheet.getCell('AB57').value as any).result, 122);

  // Column AG Status Project value & dropdown Data Validation
  assert.equal(addSheet.getCell('AG10').value || addSheet.getCell('AG9').value, 'STATUS PROJECT');
  assert.equal(addSheet.getCell('AG53').value, 'ON GOING');
  assert.deepEqual(addSheet.getCell('AG53').dataValidation?.formulae, ['"CLOSED,ON GOING,CANCEL/HOLD"']);

  // Section 10.10 comments live on Extend-1 row (row 28) without hardcoded user-specific prefix
  assert.equal(addSheet.getCell('S27').note, undefined);
  assert.equal(String(addSheet.getCell('S28').note), '20 Apr 26');
  assert.equal(String(addSheet.getCell('V28').note), '21 Apr  26');

  // Section 10.7 cross-project AF merges: MTADD-45/46 (AF63:AF64), PACKADD-24/25 (AF108:AF109), PACKADD-28/29 (AF112:AF113)
  assert.equal(addSheet.getCell('AF64').isMerged, true);
  assert.equal(addSheet.getCell('AF64').master.address, 'AF63');
  assert.equal(addSheet.getCell('AF109').isMerged, true);
  assert.equal(addSheet.getCell('AF109').master.address, 'AF108');
  assert.equal(addSheet.getCell('AF113').isMerged, true);
  assert.equal(addSheet.getCell('AF113').master.address, 'AF112');

  // Item 3: Row 7 yellow highlight across B7:E7 on both sheets
  for (const col of ['B', 'C', 'D', 'E']) {
    assert.equal((mainSheet.getCell(`${col}7`).fill as any)?.fgColor?.argb, 'FFFFFF00');
    assert.equal((addSheet.getCell(`${col}7`).fill as any)?.fgColor?.argb, 'FFFFFF00');
  }

  // Item 2: Pre-extend dates on Rencana row vs revised dates on Extend row (MTADD-04 rows 15–16, PACKADD-33 rows 117–118)
  const isoOf = (val: unknown) => (val instanceof Date ? val.toISOString().slice(0, 10) : String(val || ''));
  assert.equal(isoOf(addSheet.getCell('M15').value), '2026-02-13'); // MTADD-04 Rencana S5
  assert.equal(isoOf(addSheet.getCell('M16').value), '2026-04-07'); // MTADD-04 Extend-1 S5
  assert.equal(isoOf(addSheet.getCell('V15').value), '2026-03-31'); // MTADD-04 Rencana S13
  assert.equal(isoOf(addSheet.getCell('V16').value), '2026-04-30'); // MTADD-04 Extend-1 S13
  assert.equal(isoOf(addSheet.getCell('L117').value), '2026-09-25'); // PACKADD-33 Rencana S4
  assert.equal(isoOf(addSheet.getCell('L118').value), '2026-11-13'); // PACKADD-33 Extend-1 S4
  assert.equal(isoOf(addSheet.getCell('V117').value), '2026-10-16'); // PACKADD-33 Rencana S13
  assert.equal(isoOf(addSheet.getCell('V118').value), '2026-11-30'); // PACKADD-33 Extend-1 S13

  // Item 4: Dynamic Recap Block 1 helper cells & COUNTIFS referencing $AG$
  const mainProjects = mockProjects.filter((p) => p.sheetGroup === 'MAIN');
  const addProjects = mockProjects.filter((p) => p.sheetGroup === 'ADDITIONAL');
  const mainActiveClosed = mainProjects.filter((p) => p.status !== 'Hold/Cancel').length;
  const addActiveClosed = addProjects.filter((p) => p.status !== 'Hold/Cancel').length;
  assert.equal((mainSheet.getCell('C51').value as any).result, 37);
  assert.equal(mainSheet.getCell('E53').value, 'PENCAPAIAN PER');
  assert.equal((mainSheet.getCell('F55').fill as any)?.fgColor?.argb, 'FFCCFFCC');
  assert.ok(String((mainSheet.getCell('F55').value as any).formula).includes('COUNTIFS'));
  assert.ok(String((mainSheet.getCell('F55').value as any).formula).includes('$AG$12:'));
  assert.equal((mainSheet.getCell('H62').value as any).formula, 'F54+F58');
  assert.equal((mainSheet.getCell('H62').value as any).result, mainActiveClosed);

  assert.equal((addSheet.getCell('C132').value as any).result, 105);
  assert.equal(addSheet.getCell('E131').value, 'PENCAPAIAN PER');
  assert.equal((addSheet.getCell('F133').fill as any)?.fgColor?.argb, undefined);
  assert.equal((addSheet.getCell('H140').value as any).formula, 'F141-F140');
  assert.equal((addSheet.getCell('H140').value as any).result, addActiveClosed);

  // Item 1: Recap Block 2 unified NPL category/status fills & medium outer border on both sheets
  assert.equal((addSheet.getCell('E144').fill as any)?.fgColor?.argb, undefined);
  assert.equal(addSheet.getCell('E144').border?.top?.style, 'medium');
  assert.equal(addSheet.getCell('E144').border?.left?.style, 'medium');
  assert.equal(addSheet.getCell('I144').border?.right?.style, 'medium');
  assert.equal((addSheet.getCell('E145').fill as any)?.fgColor?.argb, 'FF21EC12');
  assert.equal((addSheet.getCell('E146').fill as any)?.fgColor?.argb, 'FFFF0000');
  assert.equal((addSheet.getCell('E147').fill as any)?.fgColor?.argb, 'FF002060');
  assert.equal(addSheet.getCell('E147').font?.color?.argb, 'FFFFFFFF');
  assert.equal((addSheet.getCell('E148').fill as any)?.fgColor?.argb, 'FFF24FBD');
  assert.equal(addSheet.getCell('E148').font?.color?.argb, 'FFFFFFFF');
  assert.equal((addSheet.getCell('E153').fill as any)?.fgColor?.argb, 'FF7F7F7F');
  assert.equal(addSheet.getCell('E153').font?.color?.argb, 'FFFFFFFF');
  assert.equal(addSheet.getCell('I154').border?.bottom?.style, 'medium');
  assert.equal(addSheet.getCell('I154').border?.right?.style, 'medium');

  assert.equal((mainSheet.getCell('E66').fill as any)?.fgColor?.argb, 'FF21EC12');
  assert.equal((mainSheet.getCell('E68').fill as any)?.fgColor?.argb, 'FF002060');
  assert.equal(mainSheet.getCell('E68').font?.color?.argb, 'FFFFFFFF');
  assert.equal((mainSheet.getCell('E69').fill as any)?.fgColor?.argb, 'FFF24FBD');
  assert.equal(mainSheet.getCell('E69').font?.color?.argb, 'FFFFFFFF');
  assert.equal(mainSheet.getCell('E65').border?.top?.style, 'medium');
  assert.equal(mainSheet.getCell('I75').border?.bottom?.style, 'medium');

  // Round-trip all 142 projects and assert ZERO diffs across all 21 data fields (including initialTargetDates)
  const buf = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'MTPP',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const byCode = new Map(parsed.projects.map((p) => [p.kodeProject, p]));
  assert.equal(parsed.projects.length, mockProjects.length);

  for (const orig of mockProjects) {
    const p = byCode.get(orig.kodeProject);
    assert.ok(p, `Missing ${orig.kodeProject} after round-trip`);
    assert.equal(p!.namaProject, orig.namaProject, `${orig.kodeProject} namaProject`);
    assert.equal(p!.sheetGroup, orig.sheetGroup, `${orig.kodeProject} sheetGroup`);
    assert.equal(p!.projectGroup, orig.projectGroup, `${orig.kodeProject} projectGroup`);
    assert.equal(p!.kategori, orig.kategori, `${orig.kodeProject} kategori`);
    assert.equal(p!.requestBy, orig.requestBy, `${orig.kodeProject} requestBy`);
    assert.equal(p!.pic, orig.pic, `${orig.kodeProject} pic`);
    assert.equal(p!.status, orig.status, `${orig.kodeProject} status`);
    assert.equal(p!.targetPenyelesaian, orig.targetPenyelesaian, `${orig.kodeProject} targetPenyelesaian`);
    assert.equal(p!.initialTargetDate || '', orig.initialTargetDate || '', `${orig.kodeProject} initialTargetDate`);
    assert.equal(p!.targetNote || '', orig.targetNote || '', `${orig.kodeProject} targetNote`);
    assert.equal(p!.delayDays, orig.delayDays, `${orig.kodeProject} delayDays`);
    assert.equal(p!.progress, orig.progress, `${orig.kodeProject} progress`);
    assert.equal(p!.notes, orig.notes, `${orig.kodeProject} notes`);
    assert.deepEqual(p!.steps, orig.steps, `${orig.kodeProject} steps`);
    assert.deepEqual(p!.targetDates || {}, orig.targetDates || {}, `${orig.kodeProject} targetDates`);
    assert.deepEqual(
      p!.initialTargetDates || {},
      orig.initialTargetDates || {},
      `${orig.kodeProject} initialTargetDates`
    );
    assert.equal(p!.pt2TargetDate || '', orig.pt2TargetDate || '', `${orig.kodeProject} pt2TargetDate`);
    assert.deepEqual(p!.skippedSteps || {}, orig.skippedSteps || {}, `${orig.kodeProject} skippedSteps`);
    assert.deepEqual(p!.stageComments || {}, orig.stageComments || {}, `${orig.kodeProject} stageComments`);
    assert.deepEqual(p!.actualDates || {}, orig.actualDates || {}, `${orig.kodeProject} actualDates`);
    assert.deepEqual(p!.extendHistory || [], orig.extendHistory || [], `${orig.kodeProject} extendHistory`);
  }
});

test('dataStore non-destructively hydrates initialTargetDates onto already-migrated browser storage', async () => {
  const storage = createMemoryStorage();
  const mtadd04 = mockProjects.find((p) => p.kodeProject === 'MTPP26-MTADD-04')!;
  const { initialTargetDates: _stripped, ...withoutInit } = mtadd04;
  const existingMap: Record<string, Project> = {
    [mtadd04.id]: { ...withoutInit, notes: 'Custom user edit preserved' },
  };
  storage.setItem('rd_synergy_projects_v3', JSON.stringify(existingMap));
  storage.setItem('rd_synergy_mtpp_2026_v2_migrated', '1');

  const store = createLocalDataStore(storage, mockProjects);
  const loaded = await store.listProjects({ year: '2026' });
  const found = loaded.find((p) => p.kodeProject === 'MTPP26-MTADD-04')!;
  assert.equal(found.notes, 'Custom user edit preserved');
  assert.deepEqual(found.initialTargetDates, mtadd04.initialTargetDates);
});

test('parseFlexibleDate supports hyphenated, dotted, slashed, Indonesian, and day-month dates safely', () => {
  assert.equal(parseFlexibleDate('15-Jan-26'), '2026-01-15');
  assert.equal(parseFlexibleDate('08-Agu-2026'), '2026-08-08');
  assert.equal(parseFlexibleDate('15.02.2026'), '2026-02-15');
  assert.equal(parseFlexibleDate('2026/3/5'), '2026-03-05');
  assert.equal(parseFlexibleDate('01/25/2026'), '2026-01-25'); // US MM/DD/YYYY disambiguation
  assert.equal(parseFlexibleDate('Jan 15, 2026'), '2026-01-15');
  assert.equal(parseFlexibleDate('15-Jan', '2026'), '2026-01-15');
  assert.equal(parseFlexibleDate({ error: '#VALUE!' }), '');
  assert.equal(parseFlexibleDate('Actual: 12-Mei-26'), '2026-05-12');
});

test('parseExcelWorkbook handles shifted columns, 1-row header, 14 stages without PT2, Excel light-green fill, Status text, missing code, and ignores REKAP sheet', async () => {
  const wb = new ExcelJS.Workbook();

  // Ignored Recap sheet should NOT pollute projects
  const recap = wb.addWorksheet('REKAP 2026');
  recap.addRow(['Kode', 'Nama Project', 'Status']);
  recap.addRow(['REKAP-01', 'Total Ringkasan', 'Completed']);

  // Realistic modified Timeline sheet for NPL (no Column A margin, no No. column, 1-row header, 14 stages without PT2)
  const sheet = wb.addWorksheet('TIMELINE NPL');
  sheet.addRow(['TIMELINE PROJECT SECTION NPL 2026']); // Title on row 1
  sheet.addRow([]); // Blank row 2
  sheet.addRow([
    'Kategori',
    'Kode Proyek',
    'Nama Proyek',
    'Requester',
    'PIC',
    'Target Selesai',
    'Status',
    'S1 - Brief PRF',
    'S2 - Review PRF',
    'S3 - Pemenuhan Bahan',
    'S4 - Trial Lab',
    'S7 - Evaluasi Produk',
    'S10 - LHP',
    'Progress (%)',
    'Delay',
    'Catatan',
  ]);

  // Row 4: Completed via Excel built-in "Good" light-green fill (#C6EFCE) without Status text
  const r4 = sheet.addRow([
    'Berat',
    'NPL26-01',
    'Menu Baru Ramen Spicy',
    'Marketing',
    'JAFAR / ESA',
    '30-Jun-26',
    '',
    '15-Jan-26',
    '25.01.2026',
    '2026/02/10',
    '08-Mar-26',
    '15-Mei-26',
    '30-Jun-26',
    '',
    0,
    'Selesai tepat waktu',
  ]);
  r4.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };

  // Row 5: On-Going with explicit Status text + Progress % (0.5 Excel percent) + formula error on Delay
  const r5 = sheet.addRow([
    'Mudah',
    'NPL26-02',
    'Saus Teriyaki Low Sodium',
    'R&D',
    'ESA',
    '15-Agu-26',
    'Berjalan',
    '01-Feb-26',
    '10-Feb-26',
    '01-Mar-26',
    '15-Apr-26',
    '',
    '15-Agu-26',
    0.4,
    { formula: '1/0', result: { error: '#DIV/0!' } },
    'Menunggu panelis',
  ]);
  assert.ok(r5);

  // Row 6: Missing Kode Proyek (should auto-generate NPL26-AUTO-01 with warning) + stage fill progress fallback
  const r6 = sheet.addRow([
    'Sedang',
    '',
    'Draft Dessert Matcha',
    'Marketing',
    'JAFAR',
    '',
    '',
    '05-Mar-26',
    '20-Mar-26',
    '15-Apr-26',
    '',
    '',
    '',
    '',
    0,
    'Tahap awal',
  ]);
  // Mark S1 and S2 completed via peach cell fill (#FBE5D6)
  r6.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFBE5D6' } };
  r6.getCell(9).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFBE5D6' } };

  // Row 7: Explicit Hold status text
  sheet.addRow([
    'Medium',
    'NPL26-03',
    'Bento Limited Edition',
    'Marketing',
    'ESA',
    '20-Sep-26',
    'Ditunda',
    '10-Apr-26',
    '',
    '',
    '',
    '',
    '',
    '',
    0,
    'Menunggu keputusan manajemen',
  ]);

  const buf = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'NPL',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.detectedFormat, 'timeline_sla');
  assert.equal(parsed.detectedStageCount, 6);
  assert.deepEqual(parsed.sheetNames, ['TIMELINE NPL']);
  assert.deepEqual(parsed.ignoredSheets, ['REKAP 2026']);
  assert.equal(parsed.projects.length, 4);

  const p1 = parsed.projects.find((p) => p.kodeProject === 'NPL26-01')!;
  assert.equal(p1.status, 'Completed');
  assert.equal(p1.kategori, 'Heavy');
  assert.equal(p1.pic, 'JAFAR, ESA');
  assert.equal(p1.targetPenyelesaian, '2026-06-30');
  assert.equal(p1.targetDates?.[0], '2026-01-15');
  assert.equal(p1.targetDates?.[1], '2026-01-25');
  assert.equal(p1.targetDates?.[2], '2026-02-10');
  assert.equal(p1.targetDates?.[6], '2026-05-15');
  assert.equal(p1.progress, 100);

  const p2 = parsed.projects.find((p) => p.kodeProject === 'NPL26-02')!;
  assert.equal(p2.status, 'On-Going');
  assert.equal(p2.kategori, 'Easy');
  assert.equal(p2.delayDays, 0);
  assert.equal(p2.progress, 40); // 2 of 5 active stages done from 40% progress

  const pAuto = parsed.projects.find((p) => p.kodeProject === 'NPL26-AUTO-01')!;
  assert.ok(pAuto, 'Missing code auto-generated');
  assert.equal(pAuto.namaProject, 'Draft Dessert Matcha');
  assert.equal(pAuto.targetPenyelesaian, '2026-04-15'); // derived from latest stage date
  assert.equal(pAuto.steps[0], true); // peach fill fallback
  assert.equal(pAuto.steps[1], true); // peach fill fallback
  assert.equal(pAuto.steps[2], false);
  assert.equal(pAuto.progress, 67); // 2/3 stages
  assert.ok(parsed.warnings.some((w) => w.includes('NPL26-AUTO-01')));

  const p3 = parsed.projects.find((p) => p.kodeProject === 'NPL26-03')!;
  assert.equal(p3.status, 'Hold/Cancel');
});

test('buildSimpleTemplateWorkbook creates a 1-row-header 14-stage workbook that round-trips accurately', async () => {
  const wb = buildSimpleTemplateWorkbook('NPL', '2026');
  const buf = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'NPL',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.detectedFormat, 'timeline_sla');
  assert.equal(parsed.detectedStageCount, 14);
  assert.equal(parsed.projects.length, 2);
  assert.equal(parsed.projects[0].kodeProject, 'NPL26-01');
  assert.equal(parsed.projects[0].pic, 'JAFAR');
  assert.equal(parsed.projects[0].status, 'On-Going');
  assert.equal(parsed.projects[0].progress, 50);
  assert.equal(Object.keys(parsed.projects[0].targetDates || {}).length, 6);
  assert.equal(parsed.projects[1].kodeProject, 'NPL26-02');
  assert.equal(parsed.projects[1].pic, 'ESA');
  assert.equal(parsed.projects[1].status, 'Completed');
  assert.equal(parsed.projects[1].progress, 100);
});

test('BOD Audit: parseExcelWorkbook skips duplicate -AUTO- rows matching an explicit code in the same section & year', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('NPL 2026');
  ws.addRow([
    'No',
    'Kode Project',
    'Nama Project',
    'Kategori',
    'Request By',
    'PIC',
    'Target Penyelesaian',
    'Progress',
    'Status',
    'Keterangan',
  ]);
  // Explicit-coded project
  ws.addRow([
    1,
    'NPL26-ADD047',
    'Nampan HokBen Baru',
    'Medium',
    'OPS',
    'JAFAR',
    '2026-08-20',
    '50%',
    'On-Going',
    'Sedang berjalan',
  ]);
  // Missing code row with identical project name -> generates NPL26-AUTO-01 -> must be deduplicated!
  ws.addRow([
    2,
    '',
    'Nampan   HokBen  Baru',
    'Medium',
    'OPS',
    'JAFAR',
    '2026-08-20',
    '50%',
    'On-Going',
    'Baris duplikat tanpa kode',
  ]);
  // Unique missing-code row at 100% progress -> kept & auto-closed to Completed
  ws.addRow([
    3,
    '',
    'Bento Tray Eco Friendly',
    'Easy',
    'OPS',
    'ESA',
    '2026-05-01',
    '100%',
    'Overdue',
    'Sudah selesai semua tahap',
  ]);

  const buf = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'NPL',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.projects.length, 2);
  assert.ok(parsed.projects.some((p) => p.kodeProject === 'NPL26-ADD047'));
  const keptAuto = parsed.projects.find((p) => p.namaProject.includes('Bento Tray'))!;
  assert.ok(keptAuto);
  assert.equal(keptAuto.status, 'Completed');
  assert.ok(parsed.warnings.some((w) => w.includes('duplikat') && w.includes('NPL26-ADD047')));
});

test('Modul A UAT: unkeyed empty-target extend-process row (NUTFACTS-03 pattern) logs extendHistory without overwriting Completed parent dates', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('ADDITIONAL PROJECT');
  // Standard MTPP layout: row 9 & 10 headers, row 11 = Completed parent, row 12 = child extend-process row with blank code & blank target
  ws.getRow(9).values = [
    undefined,
    'NO',
    'KATEGORI',
    'KODE PROJECT',
    'NAMA PROJECT',
    'REQUEST BY',
    'PIC',
    'TARGET PENYELESAIAN',
    'BRIEF PRF',
    'REVIEW PRF',
    'PEMENUHAN BAHAN',
    'LAB TRIAL',
    'BENCHTOP',
    'PROD TRIAL',
    'PT2',
    'EVALUASI',
    'SHELFLIFE',
    'BENCHTOP STORE',
    'LHP',
    'SURAT INFO',
    'KODE BARANG',
    'RANCANGAN MUTU PROD',
    'RANCANGAN MUTU STORE',
    'PROGRESS',
    'STATUS',
    'RENCANA',
    'ACTUAL',
    'DELAY',
    'NOTES',
  ];
  ws.getRow(10).values = ws.getRow(9).values;

  // Parent Completed row (row 11) — 5 active stages all on-time in Aug 2026
  const rParent = ws.getRow(11);
  rParent.values = [
    undefined,
    1,
    'Medium',
    'MTPP26-NUTFACTS-03',
    'Perhitungan Nutrition Facts Menu Baru',
    'MARKETING',
    'MELIA',
    new Date('2026-08-31T00:00:00.000Z'),
    new Date('2026-08-05T00:00:00.000Z'),
    new Date('2026-08-10T00:00:00.000Z'),
    new Date('2026-08-15T00:00:00.000Z'),
    new Date('2026-08-22T00:00:00.000Z'),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    new Date('2026-08-31T00:00:00.000Z'),
    undefined,
    undefined,
    undefined,
    undefined,
    1,
    'Rencana',
    new Date('2026-08-31T00:00:00.000Z'),
    new Date('2026-08-31T00:00:00.000Z'),
    0,
    'Selesai tepat waktu',
  ];
  // Green Completed fill on kodeProject cell (col D = 4)
  rParent.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B050' } };

  // Child Extend-1 row (row 12) — kodeProject = empty, namaProject = 'Extend proses', target dates = empty
  const rExtend = ws.getRow(12);
  rExtend.values = [
    undefined,
    undefined,
    undefined,
    '',
    'Extend proses',
    '',
    '',
    undefined, // H target empty
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    new Date('2026-10-08T00:00:00.000Z'), // stray extend-process date on LHP
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined, // Z target empty
    new Date('2026-10-08T00:00:00.000Z'), // AA stray actual
    38,
    'Revisi minor dokumen nutrisi',
  ];

  const buf = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'MTPP',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.projects.length, 1);
  const p = parsed.projects[0];
  assert.equal(p.kodeProject, 'MTPP26-NUTFACTS-03');
  assert.equal(p.status, 'Completed');
  assert.equal(p.targetPenyelesaian, '2026-08-31', 'Parent targetPenyelesaian must NOT be overwritten');
  assert.equal(p.actualDates?.[9], '2026-08-31', 'Parent Completed actualDates must NOT be overwritten by unkeyed empty-target extend row');
  assert.equal(p.delayDays, 0, 'Parent delayDays must remain 0');
  assert.ok((p.extendHistory?.length || 0) >= 1, 'Extend row must still be logged in extendHistory');
});

test('IMP standardized 5-tab export includes ADDITIONAL PANEL MI, SLA, and REKAP CLOSED PROJECT and round-trips with SLA auto-import', async () => {
  const impProjects: Project[] = [
    normalizeProject({
      id: 'IMP-1',
      kodeProject: 'IMP26-PPR-01',
      namaProject: 'Improvement Chicken Katsu',
      section: 'IMP',
      sheetGroup: 'MAIN',
      kategori: 'Heavy',
      requestBy: 'MARKETING',
      pic: 'RUBI',
      targetPenyelesaian: '2026-03-15',
      initialTargetDate: '2026-03-15',
      progress: 100,
      status: 'Completed',
      delayDays: 0,
      notes: '',
      steps: Array(14).fill(false).map((_, i) => i <= 2),
      skippedSteps: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, i > 2])),
      targetDates: { 0: '2026-01-10', 1: '2026-02-01', 2: '2026-03-15' },
      actualDates: { 0: '2026-01-10', 1: '2026-02-01', 2: '2026-03-14' },
      year: '2026',
    }),
    normalizeProject({
      id: 'IMP-2',
      kodeProject: 'IMP26-ADD-01',
      namaProject: 'Improvement Sauce Teriyaki',
      section: 'IMP',
      sheetGroup: 'ADDITIONAL',
      kategori: 'Medium',
      requestBy: 'QA',
      pic: 'AIDA',
      targetPenyelesaian: '2026-04-20',
      initialTargetDate: '2026-04-20',
      progress: 50,
      status: 'On-Going',
      delayDays: 0,
      notes: '',
      steps: Array(14).fill(false).map((_, i) => i === 0),
      skippedSteps: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, i > 1])),
      targetDates: { 0: '2026-03-01', 1: '2026-04-20' },
      actualDates: { 0: '2026-03-01' },
      year: '2026',
    }),
    normalizeProject({
      id: 'IMP-3',
      kodeProject: 'IMP26-PANEL-MI-01',
      namaProject: 'Panel Organoleptik Menu MI Bento',
      section: 'IMP',
      sheetGroup: 'ADDITIONAL_PANEL_MI',
      projectGroup: 'C. ADDITIONAL PANEL MENU INNOVATION (MI)',
      kategori: 'Easy',
      requestBy: 'MENU INNOVATION',
      pic: 'TIARA',
      targetPenyelesaian: '2026-02-28',
      initialTargetDate: '2026-02-28',
      progress: 100,
      status: 'Completed',
      delayDays: 0,
      notes: '',
      steps: Array(14).fill(false).map((_, i) => i <= 1),
      skippedSteps: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, i > 1])),
      targetDates: { 0: '2026-02-05', 1: '2026-02-28' },
      actualDates: { 0: '2026-02-05', 1: '2026-02-25' },
      year: '2026',
    }),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    TIARA: {
      '2026-Feb': {
        slaEntries: [
          {
            id: 'sla-t-1',
            date: '2026-02-12',
            desc: 'Panel Sensori Menu MI',
          },
        ],
        kaizenEntries: [],
        docScore: 0,
      },
    },
  };

  const sekarUser = USER_ACCOUNTS.find((u) => u.picKey === 'SEKAR');
  const wb = buildTimelineWorkbook(impProjects, '2026', 'IMP', {
    manualKPIs,
    teamUsers: USER_ACCOUNTS,
    currentUser: sekarUser,
  });

  assert.deepEqual(
    wb.worksheets.map((ws) => ws.name),
    ['MAIN PROJECT 2026', 'ADDITIONAL PROJECT', 'ADDITIONAL PANEL MI', 'SLA', 'REKAP CLOSED PROJECT']
  );

  const panelSheet = wb.getWorksheet('ADDITIONAL PANEL MI')!;
  assert.equal(panelSheet.properties.tabColor?.argb, 'FF7030A0');
  assert.equal(panelSheet.getCell('D12').value, 'IMP26-PANEL-MI-01');
  assert.equal(panelSheet.getCell('AG12').value, 'CLOSED');

  const rekapSheet = wb.getWorksheet('REKAP CLOSED PROJECT')!;
  const rekapFormulaTexts: string[] = [];
  rekapSheet.eachRow((row) => {
    row.eachCell((cell) => {
      const v = cell.value as any;
      if (v && typeof v === 'object' && typeof v.formula === 'string') {
        rekapFormulaTexts.push(v.formula);
      }
    });
  });
  assert.ok(
    rekapFormulaTexts.some((f) => f.includes('ADDITIONAL PANEL MI')),
    'REKAP CLOSED PROJECT must include cross-sheet formula referencing ADDITIONAL PANEL MI for IMP'
  );

  const buf = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'IMP',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });

  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.summary.total, 3);
  assert.equal(parsed.summary.mainCount, 1);
  assert.equal(parsed.summary.additionalCount, 1);
  assert.equal(parsed.summary.panelMiCount, 1);
  assert.equal(parsed.summary.slaCount, 1);
  assert.equal(parsed.slaEntries.length, 1);
  assert.equal(parsed.slaEntries[0].pic, 'TIARA');
  assert.equal(parsed.slaEntries[0].month, 'Feb');
  assert.equal(parsed.slaEntries[0].activity, 'Panel Sensori Menu MI');
  assert.ok(parsed.ignoredSheets.includes('REKAP CLOSED PROJECT'));

  const panelProj = parsed.projects.find((p) => p.kodeProject === 'IMP26-PANEL-MI-01');
  assert.ok(panelProj);
  assert.equal(panelProj!.sheetGroup, 'ADDITIONAL_PANEL_MI');
  assert.equal(panelProj!.status, 'Completed');
});

test('Official standardized template has 4 tabs for NPL and 5 tabs for IMP and round-trips cleanly', async () => {
  const nplWb = buildTemplateWorkbook('NPL', '2026');
  assert.deepEqual(
    nplWb.worksheets.map((ws) => ws.name),
    ['MAIN PROJECT 2026', 'ADDITIONAL PROJECT', 'SLA', 'REKAP CLOSED PROJECT']
  );

  const impWb = buildTemplateWorkbook('IMP', '2026');
  assert.deepEqual(
    impWb.worksheets.map((ws) => ws.name),
    ['MAIN PROJECT 2026', 'ADDITIONAL PROJECT', 'ADDITIONAL PANEL MI', 'SLA', 'REKAP CLOSED PROJECT']
  );

  const buf = await impWb.xlsx.writeBuffer();
  const parsed = await parseExcelWorkbook(buf as ArrayBuffer, {
    targetSection: 'IMP',
    defaultYear: '2026',
    normalizeCodePrefix: true,
    treatHoldNotesAsHold: true,
    fillCompletedActualDates: true,
    fixObviousYearTypos: true,
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.summary.mainCount, 1);
  assert.equal(parsed.summary.additionalCount, 1);
  assert.equal(parsed.summary.panelMiCount, 1);
  assert.ok(parsed.slaEntries.length >= 1, 'Official template SLA sample row is extracted automatically');
  assert.ok(parsed.ignoredSheets.includes('REKAP CLOSED PROJECT'));
});

test('SLA & REKAP export strictly follows active section and logged-in user role (PIC isolation)', () => {
  const tiaraUser = USER_ACCOUNTS.find((u) => u.picKey === 'TIARA')!;
  const mixedProjects: Project[] = [
    normalizeProject({
      id: 'P-TIARA',
      kodeProject: 'IMP26-PANEL-MI-09',
      namaProject: 'Panel MI Tiara',
      section: 'IMP',
      sheetGroup: 'ADDITIONAL_PANEL_MI',
      kategori: 'Easy',
      requestBy: 'MI',
      pic: 'TIARA',
      targetPenyelesaian: '2026-03-10',
      progress: 100,
      status: 'Completed',
      delayDays: 0,
      notes: '',
      steps: Array(14).fill(false).map((_, i) => i === 0),
      skippedSteps: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, i > 0])),
      targetDates: { 0: '2026-03-10' },
      actualDates: { 0: '2026-03-09' },
      year: '2026',
    }),
  ];
  const manualKPIs: Record<string, EmployeeSupportData> = {
    TIARA: {
      '2026-Mar': {
        slaEntries: [
          { id: 't1', date: '2026-03-05', desc: 'Panel MI Tiara' },
        ],
        kaizenEntries: [],
        docScore: 0,
      },
    },
    RUBI: {
      '2026-Mar': {
        slaEntries: [
          { id: 'r1', date: '2026-03-06', desc: 'Trial Rubi' },
        ],
        kaizenEntries: [],
        docScore: 0,
      },
    },
  };

  const wb = buildTimelineWorkbook(mixedProjects, '2026', 'IMP', {
    manualKPIs,
    teamUsers: USER_ACCOUNTS,
    currentUser: tiaraUser,
  });

  const slaSheet = wb.getWorksheet('SLA')!;
  const slaDump: string[] = [];
  slaSheet.eachRow((row) => {
    row.eachCell((cell) => {
      if (typeof cell.value === 'string') slaDump.push(cell.value);
    });
  });
  assert.ok(slaDump.some((t) => t.includes('Panel MI Tiara')), 'Own SLA entry must appear for PIC');
  assert.equal(slaDump.some((t) => t.includes('Trial Rubi')), false, 'Other PIC SLA entry must NOT appear for Staff PIC');
});

test('IMP Additional Panel MI projects are counted in ALL IMP KPIs (Tiara Staff & Sekar Section Head)', () => {
  const panelMiClosed: Project = normalizeProject({
    id: 'IMP-MI-KPI-1',
    kodeProject: 'IMP26-PANEL-MI-05',
    namaProject: 'Panel Organoleptik Menu MI Q1',
    section: 'IMP',
    sheetGroup: 'ADDITIONAL_PANEL_MI',
    kategori: 'Easy',
    requestBy: 'MENU INNOVATION',
    pic: 'TIARA',
    targetPenyelesaian: '2026-02-20',
    initialTargetDate: '2026-02-20',
    progress: 100,
    status: 'Completed',
    delayDays: 0,
    notes: '',
    steps: Array(14).fill(false).map((_, i) => i === 0 || i === 13),
    skippedSteps: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, i !== 0 && i !== 13])),
    targetDates: { 0: '2026-02-01', 13: '2026-02-20' },
    actualDates: { 0: '2026-02-01', 13: '2026-02-18' },
    year: '2026',
  });

  const tiaraMonthly = buildImpStaffMonthlyKPI([panelMiClosed], 'TIARA', {}, '2026');
  const tiaraFeb = tiaraMonthly['Feb'];
  assert.equal(tiaraFeb.closedProjectCount, 1, 'Tiara IMP Staff KPI must count Additional Panel MI closed project');
  assert.equal(tiaraFeb.metrics.productivity.monthlyPct, 100);
  assert.equal(tiaraFeb.metrics.compliance.monthlyPct, 100);

  const sekarUser = USER_ACCOUNTS.find((u) => u.picKey === 'SEKAR')!;
  const sekarMonthly = buildSectionHeadMonthlyKPI([panelMiClosed], sekarUser, {}, '2026', USER_ACCOUNTS);
  const sekarFeb = sekarMonthly['Feb'];
  assert.equal(sekarFeb.detail.closedProjectsCount, 1, 'Sekar IMP Section Head KPI must count Additional Panel MI closed project');
  assert.equal(sekarFeb.metrics.timeline.active, true, 'Sekar timeline KPI must include Additional Panel MI closed project');
  assert.equal(sekarFeb.metrics.productivity.active, true, 'Sekar productivity KPI must include Additional Panel MI closed project');
});



