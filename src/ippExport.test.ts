import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { mockProjects } from './data';
import { USER_ACCOUNTS, getUserByPicKey } from './auth/users';
import {
  buildIPPWorkbook,
  buildComplianceStagesForProject,
  computeMonthlyCostTrialTotals,
  resolveIppSummarySheetName,
  resolveProjectReportDocuments,
  resolveQuarterlyDocAudit,
  selectIppProjects,
} from './ippExport';
import { EmployeeSupportData, Project, SLA_STEPS } from './types';
import { getCompletedKpiProjectsForMonth, getEffectiveProjectStatus } from './utils';

function formulaOf(cell: ExcelJS.Cell): string {
  const v = cell.value as { formula?: string } | null;
  return v && typeof v === 'object' && 'formula' in v && typeof v.formula === 'string'
    ? v.formula
    : '';
}

function resultOf(cell: ExcelJS.Cell): unknown {
  const v = cell.value as { result?: unknown } | null;
  if (v && typeof v === 'object' && 'result' in v) return v.result;
  return v;
}

test('resolveIppSummarySheetName adapts sheet name to employee Jabatan safely (<=31 chars, no invalid chars)', () => {
  const yudi = getUserByPicKey('YUDI', USER_ACCOUNTS)!;
  assert.equal(resolveIppSummarySheetName(yudi, 'YUDI'), 'Sr Staff');

  const melia = getUserByPicKey('MELIA', USER_ACCOUNTS)!;
  assert.equal(resolveIppSummarySheetName(melia, 'MELIA'), 'Machine & Tools SH');

  const radit = getUserByPicKey('RADIT', USER_ACCOUNTS)!;
  assert.equal(resolveIppSummarySheetName(radit, 'RADIT'), 'Admin R&D - ADM');

  const badTitle = { title: 'PIC / Staff [R&D]: Super * Long? Title That Exceeds Limit', role: 'PIC / Staff' as const, picKey: 'TEST' };
  const resolved = resolveIppSummarySheetName(badTitle, 'TEST');
  assert.ok(resolved.length <= 31);
  assert.equal(/[\\/?*[\]:]/.test(resolved), false);
});

test('selectIppProjects pulls Completed + Hold/Cancel projects for YUDI in 2026 grouped by targetPenyelesaian month (1:1 with in-app KPI)', () => {
  const selected = selectIppProjects(mockProjects, 'YUDI', '2026', 11);
  const expectedClosed = getCompletedKpiProjectsForMonth(mockProjects, 'YUDI', '2026').filter(
    (p) => Number((p.targetPenyelesaian || '').slice(5, 7)) <= 11
  );
  assert.equal(selected.length, expectedClosed.length);
  assert.ok(selected.length > 0);
  for (const item of selected) {
    const eff = getEffectiveProjectStatus(item.project);
    assert.ok(eff === 'Completed' || eff === 'Hold/Cancel');
    assert.ok(item.completionMonth >= 1 && item.completionMonth <= 11);
  }
  // Sorted monotonically by targetPenyelesaian month
  for (let i = 1; i < selected.length; i++) {
    assert.ok(selected[i].completionMonth >= selected[i - 1].completionMonth);
  }

  // Respects upToMonth cutoff (e.g. upToMonth = 3 -> only Jan, Feb, Mar)
  const q1Only = selectIppProjects(mockProjects, 'YUDI', '2026', 3);
  assert.ok(q1Only.length > 0 && q1Only.length < selected.length);
  assert.ok(q1Only.every((p) => p.completionMonth <= 3));
});

test('resolveQuarterlyDocAudit maps monthly docScore into 4 quarters (Q1..Q4)', () => {
  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Jan': { kaizenEntries: [], slaEntries: [], docScore: 100 },
      '2026-Feb': { kaizenEntries: [], slaEntries: [], docScore: 80 },
      '2026-Apr': { kaizenEntries: [], slaEntries: [], docScore: 100 },
    },
  };
  const quarters = resolveQuarterlyDocAudit(manualKPIs, 'YUDI', '2026', 11);
  assert.equal(quarters.length, 4);
  assert.equal(quarters[0].period, 'JAN - MAR');
  assert.equal(quarters[0].actual, 0.9); // avg(100, 80) / 100
  assert.equal(quarters[1].period, 'APR - JUNI');
  assert.equal(quarters[1].actual, 1);
  assert.equal(quarters[2].actual, null); // Q3 unfilled
  assert.equal(quarters[3].actual, null); // Q4 unfilled
});

test('resolveProjectReportDocuments supports multi-document 3B entries and documentRevisions fallback', () => {
  const baseProj: Project = {
    id: 'p1',
    kodeProject: 'MTPP26-TEST-1',
    namaProject: 'Test Project',
    section: 'MTPP',
    kategori: 'Medium',
    requestBy: 'Internal',
    pic: 'YUDI',
    targetPenyelesaian: '2026-02-15',
    progress: 100,
    status: 'Completed',
    delayDays: 0,
    notes: '',
    steps: Array(SLA_STEPS.length).fill(true),
  };

  // Waiting data when neither reportDocuments nor documentRevisions set
  assert.deepEqual(resolveProjectReportDocuments(baseProj), [{ name: 'LHP', revisions: null }]);

  // Legacy fallback using documentRevisions
  assert.deepEqual(resolveProjectReportDocuments({ ...baseProj, documentRevisions: 1 }), [
    { name: 'LHP', revisions: 1 },
  ]);

  // Multi-document explicit entries
  assert.deepEqual(
    resolveProjectReportDocuments({
      ...baseProj,
      reportDocuments: [
        { id: 'd1', name: 'LHP', revisions: 0 },
        { id: 'd2', name: 'IK', revisions: 2 },
      ],
    }),
    [
      { name: 'LHP', revisions: 0 },
      { name: 'IK', revisions: 2 },
    ]
  );
});

test('buildComplianceStagesForProject excludes S9/S11/S12/S14 and splits PT1/PT2 when pt2TargetDate is present', () => {
  const proj: Project = {
    id: 'pt2-test',
    kodeProject: 'MTPP26-MTP-99',
    namaProject: 'Trial Mesin Baru',
    section: 'MTPP',
    kategori: 'Heavy',
    requestBy: 'PLANT',
    pic: 'YUDI',
    targetPenyelesaian: '2026-03-20',
    initialTargetDate: '2026-03-20',
    progress: 100,
    status: 'Completed',
    delayDays: 0,
    notes: '',
    steps: Array(SLA_STEPS.length).fill(true),
    targetDates: {
      0: '2026-02-01',
      1: '2026-02-05',
      5: '2026-02-20',
      8: '2026-03-01', // S9 excluded
      9: '2026-03-10',
      10: '2026-03-12', // S11 excluded
      11: '2026-03-15', // S12 excluded
      12: '2026-03-20',
      13: '2026-03-25', // S14 excluded
    },
    actualDates: {
      0: '2026-02-01',
      1: '2026-02-05',
      5: '2026-02-20',
      9: '2026-03-10',
      12: '2026-03-20',
    },
    pt2TargetDate: '2026-02-25',
  };

  const [resolved] = selectIppProjects([proj], 'YUDI', '2026', 12);
  const stages = buildComplianceStagesForProject(resolved);
  const labels = stages.map((s) => s.label);
  assert.deepEqual(labels, [
    'a. Briefing PRF & Timeline',
    'b. Review PRF, Process & Planning',
    'c. PT 1',
    'd. PT 2',
    'e. Surat Informasi/LHP/Resume Internal',
    'f. Serah Terima Dok LHP ke req',
  ]);
});

test('buildIPPWorkbook generates exact 5-sheet IPP workbook with live formulas, Behavior Review, 3B/3C, Cost Trial summary, and valid xlsx buffer', async () => {
  const yudi = getUserByPicKey('YUDI', USER_ACCOUNTS)!;

  // Enrich 2 real YUDI projects with benefitResult, sensoricResult, and multi-document 3B
  const enrichedProjects = mockProjects.map((p) => {
    if (p.kodeProject === 'MTPP26-MTADD-01') {
      return {
        ...p,
        benefitResult: 'Need Improvement', // IPP rule: all non-empty text -> index 1
        sensoricResult: '-', // N/A -> index 1
        reportDocuments: [
          { id: 'doc1', name: 'LHP', revisions: 0 },
          { id: 'doc2', name: 'IK', revisions: 1 },
        ],
      };
    }
    return p;
  });

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Jan': {
        kaizenEntries: [{ id: 'k1', desc: 'List Keterangan Tambahan pada Form PRF', impact: 'Memperjelas alur koordinasi' }],
        slaEntries: [{ id: 's1', desc: 'Trial kemasan tambahan permintaan Purchasing' }],
        docScore: 100,
        behavior: { resp: 90, pos: 95, exc: 90, compas: 85, team: 100 },
        costTrials: [
          {
            id: 'ct1',
            projectCode: 'MTPP26-MTADD-01',
            projectName: 'Trial Bahan Baku Jan',
            materials: [
              { id: 'm1', name: 'Beef Teriyaki', qty: '1', unit: 'pack', unitPrice: 45000, totalPrice: 45000 },
              { id: 'm2', name: 'Konyaku Strawberi', qty: '4', unit: 'pcs', unitPrice: 13296, totalPrice: 53184 },
            ],
          },
        ],
      },
      '2026-Apr': {
        kaizenEntries: [],
        slaEntries: [],
        docScore: 100,
        behavior: { resp: 100, pos: 95, exc: 90, compas: 95, team: 100 },
      },
    },
  };

  const wb = buildIPPWorkbook({
    projects: enrichedProjects,
    manualKPIs,
    picKey: 'YUDI',
    year: '2026',
    upToMonth: 11,
    employee: yudi,
  });

  // 1. Exact 5 visible sheets in exact tab order (first tab adapts to Yudi's Jabatan -> "Sr Staff")
  assert.deepEqual(
    wb.worksheets.filter((ws) => ws.state !== 'veryHidden').map((ws) => ws.name),
    [
      'Sr Staff',
      '1. Quality of MTRI',
      '2. Productivity & Imp. Level',
      '3. Maintaining MTRI System Std.',
      'Cost Trial',
    ]
  );

  const s0 = wb.getWorksheet('Sr Staff')!;
  const s1 = wb.getWorksheet('1. Quality of MTRI')!;
  const s2 = wb.getWorksheet('2. Productivity & Imp. Level')!;
  const s3 = wb.getWorksheet('3. Maintaining MTRI System Std.')!;
  const sCost = wb.getWorksheet('Cost Trial')!;

  // 2. Identity & weight check on Sr Staff
  assert.equal(s0.getCell('A1').value, 'PT. EKA BOGAINTI');
  assert.equal(s0.getCell('B3').value, 'ACHIEVEMENT PERFORMANCE');
  assert.equal(s0.getCell('E5').value, ': YUDI TRI WICAKSONO');
  assert.equal(s0.getCell('E6').value, ': Machine, Tools, Plant, Packaging Sr Staff');
  assert.equal(s0.getCell('E7').value, ': 2140670');
  assert.equal(formulaOf(s0.getCell('G7')), 'SUM(G12:G25)');
  assert.equal(resultOf(s0.getCell('G7')), 1);

  // 3. Cross-sheet formulas with empty-guard on Sr Staff (Jan = cols I,J,K; Dec = cols X,Y,Z on row 38..56)
  assert.match(formulaOf(s0.getCell('I13')), /^IF\('1\. Quality of MTRI'!L\d+="","",'1\. Quality of MTRI'!L\d+\)$/);
  assert.equal(formulaOf(s0.getCell('J13')), 'IF(I13="","",I13/$H$13)');
  assert.equal(formulaOf(s0.getCell('K13')), 'IF(J13="","",J13*$G$13*$D$11*100)');

  // 4. Behavior Review populated in Jan (rows 26..30) and empty in Feb (cols L,M,N)
  assert.equal(s0.getCell('I26').value, 0.9);
  assert.equal(formulaOf(s0.getCell('K26')), 'IF(J26="","",J26*$G$26*$D$26*100)');
  assert.equal(resultOf(s0.getCell('K26')), 3.6); // 90% * 20% * 20% * 100
  assert.equal(s0.getCell('L26').value, null); // Feb unfilled -> stays blank

  // 5. Month 12 (Dec) is completely blank because upToMonth = 11
  assert.equal(s0.getCell('X38').value, null);
  assert.equal(s0.getCell('Z56').value, '');

  // 6. TOTAL rows sum Goals + Behavior with guard formula
  assert.equal(formulaOf(s0.getCell('K31')), 'IF(COUNT(K13:K30)=0,"",SUM(K13:K30))');
  assert.equal(formulaOf(s0.getCell('W56')), 'IF(COUNT(W38:W55)=0,"",SUM(W38:W55))');

  // 7. 3C quarterly linking fixed: Jan..Mar link to Q1 row, Apr..Jun link to Q2 row (different row numbers!)
  const jan3C = formulaOf(s0.getCell('I25'));
  const feb3C = formulaOf(s0.getCell('L25'));
  const apr3C = formulaOf(s0.getCell('R25'));
  assert.equal(jan3C, feb3C);
  assert.notEqual(jan3C, apr3C);
  assert.equal(resultOf(s0.getCell('I25')), 1);
  assert.equal(resultOf(s0.getCell('R25')), 1);

  // 8. Sheet 2 (2A Productivity): Jan..Nov rows (rows 7..17), target 3, binary formula synced 1:1 with official IPP
  assert.equal(s2.getCell('F7').value, 3);
  assert.equal(formulaOf(s2.getCell('H7')), 'IF(G7="","",G7/F7)');
  assert.equal(formulaOf(s2.getCell('I7')), 'IF(G7="","",IF(G7>=F7,1,0))');
  assert.equal(formulaOf(s2.getCell('L17')), 'IF(J17="","",AVERAGE(J$7:J17))');
  // 2B Kaizen Jan populated with actual=1, Feb waiting -> blank
  assert.ok(s2.rowCount > 25);

  // 9. Sheet 3 (3B corrected J & L headers: J = Achievement per bulan, L = Act Performance)
  let found3BHeader = false;
  s3.eachRow((row) => {
    if (row.getCell(2).value === 'No' && row.getCell(7).value === 'Ach') {
      if (row.getCell(10).value === 'Achievement per bulan' && row.getCell(12).value === 'Act Performance') {
        found3BHeader = true;
      }
    }
  });
  assert.equal(found3BHeader, true, '3B header must have corrected J/L titles');

  // 10. Sheet 1 has 1A..1D sections and IPP rule on 1B/1C (all non-empty text -> index 1)
  assert.equal(s1.getCell('B5').value, 'A. TIMELINE ACCURACY');
  let foundSyncedBenefitIndex = false;
  let foundDashSensoricIndex = false;
  s1.eachRow((row) => {
    const valActual = row.getCell(7).value;
    const valIndex = row.getCell(9).value;
    if (valActual === 'Need Improvement' && valIndex === 1) {
      foundSyncedBenefitIndex = true;
    }
    if (valActual === '-' && valIndex === 1) {
      foundDashSensoricIndex = true;
    }
  });
  assert.equal(foundSyncedBenefitIndex, true, '1B non-empty Need Improvement must export index 1 per IPP rule');
  assert.equal(foundDashSensoricIndex, true, '1C dash N/A must export index 1');

  // 11. Cost Trial summary table I13:J24 (11 months -> I14:J24) links to month totals with correct Jan sum (98,184)
  assert.equal(sCost.getCell('I13').value, 'Project');
  assert.equal(sCost.getCell('J13').value, 'Detail');
  assert.equal(sCost.getCell('I14').value, 'Januari');
  assert.match(formulaOf(sCost.getCell('J14')), /^F\d+$/);
  assert.equal(resultOf(sCost.getCell('J14')), 98184);
  assert.equal(sCost.getCell('I24').value, 'November');

  const costTotals = computeMonthlyCostTrialTotals(enrichedProjects, manualKPIs, 'YUDI', '2026', 11);
  assert.equal(costTotals[0].total, 98184);

  // 12. Ensure workbook serializes cleanly to valid XLSX buffer and round-trips via ExcelJS
  const buf = await wb.xlsx.writeBuffer();
  assert.ok(buf.byteLength > 10000);
  const reloaded = new ExcelJS.Workbook();
  await reloaded.xlsx.load(buf);
  const visibleSheets = reloaded.worksheets.filter((ws) => ws.state !== 'veryHidden');
  assert.equal(visibleSheets.length, 5);
  const metaSheet = reloaded.getWorksheet('_SYNERGY_META');
  assert.ok(metaSheet, 'Exported workbook must embed veryHidden _SYNERGY_META sheet for round-trip linking');
  assert.equal(metaSheet.state, 'veryHidden');
});

test('P0 KPI & IPP parity: Hold/Cancel counts in Productivity only, multi-doc 3B syncs, 3A has no fake actual=plan, and cumulative skips empty months', async () => {
  const { calculateEmployeeKPI, buildCumulativeMonthlyKPI, getProjectKPI } = await import('./utils');
  const { SLA_STEPS } = await import('./types');

  const completedProj: Project = {
    id: 'p-comp-1',
    kodeProject: 'MTPP26-C01',
    namaProject: 'Completed Multi-Doc',
    section: 'MTPP',
    kategori: 'Easy',
    requestBy: 'QA',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    notes: '',
    targetPenyelesaian: '2026-01-20',
    benefitResult: 'Sesuai',
    sensoricResult: 'Pass',
    documentRevisions: 0,
    reportDocuments: [
      { id: 'd1', name: 'Report A', revisions: 2 }, // <=2 revisions passes (100%)
      { id: 'd2', name: 'Report B', revisions: 3 }, // >=3 revisions fails (0%)
    ],
    steps: SLA_STEPS.map((_, i) => i < 2), // Only S1 and S2 completed
    targetDates: { 0: '2026-01-05', 1: '2026-01-10', 2: '2026-01-15' },
    actualDates: { 0: '2026-01-05', 1: '2026-01-12' }, // S2 is 2 days late; S3 has no actual
  };

  const holdProj: Project = {
    id: 'p-hold-1',
    kodeProject: 'MTPP26-H01',
    namaProject: 'Cancelled Project',
    section: 'MTPP',
    kategori: 'Easy',
    requestBy: 'QA',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    status: 'Hold/Cancel',
    progress: 100,
    delayDays: 40, // Would drag down Timeline/Quality if erroneously included!
    notes: 'Cancelled by requester',
    targetPenyelesaian: '2026-01-25',
    benefitResult: '',
    sensoricResult: '',
    steps: Array(SLA_STEPS.length).fill(false),
  };

  // Multi-doc 3B Basic Principle in app matches IPP IF(G<=2,1,0): average of (rev=2 => 100%, rev=3 => 0%) = 50%
  const pKpi = getProjectKPI(completedProj);
  assert.equal(pKpi.basic, 50);
  // 3A Sistem Compliance: only S1 (on-time) and S2 (late) evaluated => 1/2 = 50% (no fake auto-100% for S3..S15!)
  assert.equal(pKpi.comp, 50);

  // Employee KPI for Jan: Productivity counts BOTH completed + hold/cancel (2 < 3 => binary 0%),
  // while Quality (1A–1D) & System Standard (3A–3B) evaluate ONLY completedProj!
  const janKpi = calculateEmployeeKPI([completedProj, holdProj], 'YUDI', undefined, 'Jan', '2026');
  assert.equal(janKpi.prod.act, 2);
  assert.equal(Math.round(janKpi.prod.ach), 0);
  assert.equal(janKpi.timeline.ach, 100);
  assert.equal(janKpi.benefit.ach, 100);
  assert.equal(janKpi.sensoric.ach, 100);
  assert.equal(janKpi.basic.ach, 50);
  assert.equal(janKpi.comp.ach, 50);

  // Cumulative KPI across Jan..Feb (Feb has 0 projects and 0 support data):
  // Empty Feb stays 0 (does not falsely carry forward Jan into unfilled months)
  const cum = buildCumulativeMonthlyKPI([completedProj, holdProj], 'YUDI', {}, '2026', ['Jan', 'Feb']);
  assert.equal(cum.Jan.timeline.ach, '100%');
  assert.equal(cum.Jan.basic.ach, '50%');
  assert.equal(cum.Jan.comp.ach, '50%');
  assert.equal(cum.Feb.totalScoreExact, 0);

  // Verify IPP Excel Sheet 1 excludes Hold/Cancel project from 1A Timeline rows while Sheet 2 counts it in 2A Productivity
  const yudiUser = USER_ACCOUNTS.find((u) => u.picKey === 'YUDI')!;
  const wb = buildIPPWorkbook({
    picKey: 'YUDI',
    employee: yudiUser,
    year: '2026',
    upToMonth: 11,
    projects: [completedProj, holdProj],
    manualKPIs: {},
  });
  const s1 = wb.getWorksheet('1. Quality of MTRI')!;
  const s2 = wb.getWorksheet('2. Productivity & Imp. Level')!;
  assert.equal(s2.getCell('G7').value, 2); // Jan productivity counts Completed + Hold/Cancel
  let foundHoldInQuality = false;
  s1.eachRow((row) => {
    if (String(row.getCell(3).value || '').includes('Cancelled Project')) {
      foundHoldInQuality = true;
    }
  });
  assert.equal(foundHoldInQuality, false, 'Hold/Cancel project must NOT appear in Sheet 1 Quality tables');
});

test('Priority 1 round-trip: _SYNERGY_META recovers canonical id and kodeProject even after project title is edited in Excel', async () => {
  const { parseIPPWorkbook } = await import('./ippImport');
  const { SLA_STEPS } = await import('./types');
  const yudiUser = USER_ACCOUNTS.find((u) => u.picKey === 'YUDI')!;

  const hubProj: Project = {
    id: 'hub-mtpp-panci-26',
    kodeProject: 'MTPP26-088',
    namaProject: 'Alternatif Panci Stainless 26 cm',
    section: 'MTPP',
    kategori: 'Medium',
    requestBy: 'Purchasing',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    ippMonth: '2026-03',
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    notes: 'Official Hub note',
    targetPenyelesaian: '2026-03-20',
    initialTargetDate: '2026-03-20',
    benefitResult: 'Sesuai',
    sensoricResult: '-',
    documentRevisions: 1,
    reportDocuments: [{ id: 'doc-panci', name: 'LHP Panci', revisions: 1 }],
    steps: SLA_STEPS.map((_, i) => i === 0 || i === 13),
    targetDates: { 0: '2026-03-05', 13: '2026-03-20' },
    initialTargetDates: { 0: '2026-03-05', 13: '2026-03-20' },
    actualDates: { 0: '2026-03-05', 13: '2026-03-19' },
  };

  const wb = buildIPPWorkbook({
    picKey: 'YUDI',
    employee: yudiUser,
    year: '2026',
    upToMonth: 11,
    projects: [hubProj],
    manualKPIs: {},
  });

  // Simulate user editing the project name slightly in Excel Sheet 1 before re-importing
  const s1 = wb.getWorksheet('1. Quality of MTRI')!;
  let editedCount = 0;
  s1.eachRow((row) => {
    if (String(row.getCell(3).value || '').trim() === 'Alternatif Panci Stainless 26 cm') {
      row.getCell(3).value = 'Alt Panci 26cm';
      editedCount += 1;
    }
  });
  assert.ok(editedCount >= 1, 'Expected project title cell in Sheet 1');

  const buf = await wb.xlsx.writeBuffer();
  const parsed = await parseIPPWorkbook(buf as ArrayBuffer, {
    fileName: 'IPP_YUDI_2026.xlsx',
    fallbackPicKey: 'YUDI',
    fallbackSection: 'MTPP',
    fallbackYear: '2026',
    teamUsers: USER_ACCOUNTS,
  });

  assert.equal(parsed.projects.length, 1);
  assert.equal(parsed.projects[0].id, 'hub-mtpp-panci-26');
  assert.equal(parsed.projects[0].kodeProject, 'MTPP26-088');
  assert.equal(parsed.projects[0].namaProject, 'Alt Panci 26cm');
  assert.equal(
    parsed.metadata.ignoredHiddenSheets.includes('_SYNERGY_META'),
    false,
    '_SYNERGY_META must not produce a hidden-sheet warning'
  );
});


