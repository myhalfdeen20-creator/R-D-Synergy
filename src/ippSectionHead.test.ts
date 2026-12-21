import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { buildSectionHeadIPPWorkbook } from './ippSectionHeadExport';
import { detectIPPWorkbookFormat, parseSectionHeadIPPWorkbook } from './ippSectionHeadImport';
import { USER_ACCOUNTS } from './auth/users';
import { EmployeeSupportData, MonthData, Project } from './types';
import { normalizeProject } from './utils';

function makeEmptyMonth(patch?: Partial<MonthData>): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
    ...patch,
  };
}

function makeTestProj(
  id: string,
  kodeProject: string,
  namaProject: string,
  pic: string,
  isoDate: string
): Project {
  return normalizeProject({
    id,
    kodeProject,
    namaProject,
    section: 'MTPP',
    year: '2026',
    kategori: 'Medium',
    requestBy: 'Internal',
    pic,
    picKeys: pic.split(',').map((s) => s.trim().toUpperCase()),
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    notes: '',
    targetPenyelesaian: isoDate,
    actualPenyelesaian: isoDate,
    ippMonth: isoDate.slice(0, 7),
    steps: Array(15).fill(true),
    targetDates: Array(15).fill(isoDate),
    actualDates: Array(15).fill(isoDate),
    resultSummary: 'Sesuai standar',
  } as Project);
}

test('Section Head 1-sheet SH Export builds exact structure with formulas and round-trips cleanly through Import while protecting staff projects', async () => {
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;

  const projects: Project[] = [
    makeTestProj('p-yudi-1', 'MTPP-001', 'PAN HARD ANODIZED MAXIM', 'YUDI', '2026-01-18'),
    makeTestProj('p-naufal-1', 'MTPP-002', 'ALTERNATIF SENDOK MAKAN', 'NAUFAL', '2026-01-20'),
    makeTestProj(
      'p-melia-sole',
      'MTPP-003',
      'PERHITUNGAN NUTRITION FACTS ALL MENU BEVERAGE',
      'MELIA',
      '2026-03-25'
    ),
    makeTestProj(
      'p-joint',
      'MTPP-004',
      'SUPPORT PROJECT QUALITY',
      'YUDI, NAUFAL, MELIA',
      '2026-02-27'
    ),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Jan': makeEmptyMonth({
        kaizenEntries: [{ id: 'ky1', desc: 'Kaizen Yudi 1', impact: 'Efisien' }],
        slaEntries: [{ id: 'sy1', desc: 'SLA Yudi 1' }],
        docScore: 100,
      }),
    },
    MELIA: {
      '2026-Jan': makeEmptyMonth({
        sectionHead: {
          disciplinaryEntries: [
            { picKey: 'YUDI', lateCount: 0, absentCount: 0 },
            { picKey: 'NAUFAL', lateCount: 0, absentCount: 0 },
            { picKey: 'MELIA', lateCount: 0, absentCount: 0 },
          ],
          projectCostItems: [
            { id: 'pc1', pic: 'YUDI', projectName: 'ALTERNATIF SEDOTAN KONYAKU', budget: 500000, actualCost: 475000 },
          ],
          reportingSkillEntries: [
            { id: 'rs1', title: 'Executive Summary Jan-Jun', pic: 'MELIA', periodLabel: 'Jan', revisions: 0, sistematikaOk: true },
          ],
          alignmentEntries: [
            { id: 'al1', label: 'IPP Sr.Staff', pic: 'MELIA', periodLabel: 'Jan', targetDay: '5', actualDay: '5' },
          ],
        },
      }),
      '2026-Oct': makeEmptyMonth({
        sectionHead: {
          docScoreOverride: 100,
        },
      }),
    },
  };

  const { workbook, filename } = await buildSectionHeadIPPWorkbook({
    projects,
    manualKPIs,
    shUser: melia,
    year: '2026',
    upToMonth: 10,
    teamUsers: USER_ACCOUNTS,
    managerName: 'Dyah Ayu Paramitha',
  });

  // Verify 1 visible worksheet named SH + hidden _SYNERGY_META + official filename
  const visibleSheets = workbook.worksheets.filter((s) => s.state !== 'veryHidden');
  assert.equal(visibleSheets.length, 1);
  assert.equal(visibleSheets[0].name, 'SH');
  const metaSheet = workbook.getWorksheet('_SYNERGY_META');
  assert.ok(metaSheet && metaSheet.state === 'veryHidden');
  assert.match(filename, /IPP_2150136_-_MELIA_TRIRACHMA_NINGTYAS_-_PR_-_SECT_HEAD_-_JAN-OKT_2026\.xlsx/);

  const ws = visibleSheets[0];
  // Verify header metadata & Pengesahan
  assert.equal(ws.getCell('F5').value, ': Melia Trirachma Ningtyas');
  assert.equal(ws.getCell('F6').value, ': Machine & Tools SH');
  assert.equal(ws.getCell('F7').value, ': 2150136');
  assert.equal(ws.getCell('C67').value, 'Melia Trirachma Ningtyas');
  assert.equal(ws.getCell('I67').value, 'Dyah Ayu Paramitha');

  // Verify live Excel formulas exist in Scorecard total cells (K33 = Jan H1 total, T59 = Oct H2 total)
  const k33 = ws.getCell('K33').value as { formula?: string };
  assert.ok(k33 && typeof k33 === 'object' && typeof k33.formula === 'string' && k33.formula.includes('SUM'), 'K33 must have SUM formula');
  const t59 = ws.getCell('T59').value as { formula?: string };
  assert.ok(t59 && typeof t59 === 'object' && typeof t59.formula === 'string' && t59.formula.includes('SUM'), 'T59 must have SUM formula');

  // Add a hidden sheet and a [Slot Project Naufal - Juli] placeholder row to verify importer ignores both!
  const hiddenSheet = workbook.addWorksheet('Template_Hidden', { state: 'hidden' });
  hiddenSheet.getCell('A1').value = 'SHOULD BE IGNORED';

  // Insert a placeholder row right inside H2 timeline table data rows (after header row in col AQ=43)
  let h2HeaderRow = 12;
  for (let r = 1; r <= 30; r++) {
    if (String(ws.getCell(r, 44).value || '').toUpperCase().includes('INDIKATOR')) {
      h2HeaderRow = r;
      break;
    }
  }
  const slotRow = h2HeaderRow + 1;
  ws.getCell(slotRow, 43).value = 99;
  ws.getCell(slotRow, 44).value = '[Slot Project Naufal - Juli]';
  ws.getCell(slotRow, 45).value = 'NAUFAL';
  ws.getCell(slotRow, 46).value = 15;
  ws.getCell(slotRow, 47).value = 'Jul';

  const buffer = await workbook.xlsx.writeBuffer();
  const format = await detectIPPWorkbookFormat(buffer as ArrayBuffer);
  assert.equal(format, 'section-head');

  const parsed = await parseSectionHeadIPPWorkbook(buffer as ArrayBuffer, {
    fileName: filename,
    fallbackPicKey: 'MELIA',
    fallbackSection: 'MTPP',
    fallbackYear: '2026',
    teamUsers: USER_ACCOUNTS,
  });

  // Identity round-trip
  assert.equal(parsed.metadata.detectedPicKey, 'MELIA');
  assert.equal(parsed.metadata.detectedNik, '2150136');
  assert.equal(parsed.metadata.sheetName, 'SH');
  assert.deepEqual(parsed.metadata.skippedHiddenSheets, ['Template_Hidden']);

  // CRITICAL STAFF PROTECTION: ONLY Melia's sole-PIC project is returned in shOwnProjects!
  // Yudi's, Naufal's, and Joint projects must be counted in skippedStaffProjectsCount, NOT in shOwnProjects!
  assert.equal(parsed.shOwnProjects.length, 1);
  assert.equal(parsed.shOwnProjects[0].id, 'p-melia-sole');
  assert.equal(parsed.shOwnProjects[0].kodeProject, 'MTPP-003');
  assert.equal(parsed.shOwnProjects[0].namaProject, 'PERHITUNGAN NUTRITION FACTS ALL MENU BEVERAGE');
  assert.deepEqual(parsed.shOwnProjects[0].picKeys, ['MELIA']);
  assert.ok(parsed.skippedStaffProjectsCount >= 3, 'Yudi, Naufal, and Joint projects must be protected');
  assert.ok(parsed.skippedSlotRowsCount >= 1, '[Slot Project Naufal] must be skipped');

  // SH Support Data round-trip
  assert.ok(parsed.projectCostCount >= 1);
  assert.ok(parsed.reportingSkillCount >= 1);
  assert.ok(parsed.alignmentCount >= 1);
  assert.equal(parsed.months['Oct'].sectionHead?.docScoreOverride, 100);
});

test('detectIPPWorkbookFormat distinguishes standard 5-sheet staff workbook from 1-sheet SH workbook', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sr. Staff');
  ws.getCell('F5').value = ': Yudi Tri Wicaksono';
  ws.getCell('F12').value = 'Timeline accuracy';
  const buf = await wb.xlsx.writeBuffer();
  const format = await detectIPPWorkbookFormat(buf as ArrayBuffer);
  assert.equal(format, 'staff');
});

test('Modul B, D, E UAT: 18 H1 + 23 H2 Project Cost rows export dynamically with live formulas, Date cells, Q4->Q3 Doc fallback, zero formula errors, and full Import round-trip', async () => {
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;

  const projects: Project[] = [
    makeTestProj('p-jan-1', 'MTPP26-01', 'Proyek Jan Yudi', 'YUDI', '2026-01-18'),
    makeTestProj('p-jul-1', 'MTPP26-02', 'Proyek Jul Naufal', 'NAUFAL', '2026-07-22'),
    makeTestProj('p-sep-1', 'MTPP26-03', 'Proyek Sep Melia', 'MELIA', '2026-09-15'),
    // Hold/Cancel project must NOT appear in 1A Timeline or _SYNERGY_META
    normalizeProject({
      ...makeTestProj('p-hold-1', 'MTPP26-MTP-16', 'Proyek Hold Harus Diabaikan', 'YUDI', '2026-01-25'),
      status: 'Hold/Cancel',
    }),
  ];

  // Exact counts from spec: H1 = 18 items (Jan 5, Feb 3, Mar 1, Apr 2, Mei 2, Jun 5),
  // H2 = 23 items (Jul 4, Ags 3, Sep 4, Okt 5, Nov 6, Des 1) -> Total = 41 items!
  const costCountsByMonth: Record<string, number> = {
    Jan: 5,
    Feb: 3,
    Mar: 1,
    Apr: 2,
    May: 2,
    Jun: 5,
    Jul: 4,
    Aug: 3,
    Sep: 4,
    Oct: 5,
    Nov: 6,
    Dec: 1,
  };

  const meliaMonths: EmployeeSupportData = {};
  for (const [mKey, count] of Object.entries(costCountsByMonth)) {
    meliaMonths[`2026-${mKey}`] = makeEmptyMonth({
      sectionHead: {
        projectCostItems: Array.from({ length: count }, (_, idx) => ({
          id: `pc-${mKey}-${idx + 1}`,
          pic: idx % 2 === 0 ? 'YUDI' : 'NAUFAL',
          // Intentionally include an item starting with "Standar..." to verify parser never breaks prematurely!
          projectName: idx === 0 && mKey === 'Feb' ? `Standarisasi Kemasan ${mKey}` : `Biaya Trial ${mKey} #${idx + 1}`,
          budget: 1500000,
          actualCost: 1250000,
        })),
        disciplinaryEntries: [
          { picKey: 'YUDI', lateCount: 0, absentCount: 0 },
          { picKey: 'NAUFAL', lateCount: 0, absentCount: 0 },
          { picKey: 'MELIA', lateCount: 0, absentCount: 0 },
        ],
        reportingSkillEntries:
          mKey === 'Jan' || mKey === 'Jul'
            ? [{ id: `rep-${mKey}`, title: `Exec Summary ${mKey}`, pic: 'MELIA', periodLabel: mKey, revisions: 0, sistematikaOk: true }]
            : [],
        alignmentEntries:
          mKey === 'Dec'
            ? [{ id: 'al-dec', label: 'IPP SH', pic: 'MELIA', periodLabel: 'Des', targetDay: '5', actualDay: '' }]
            : [{ id: `al-${mKey}`, label: 'IPP SH', pic: 'MELIA', periodLabel: mKey, targetDay: '5', actualDay: '5' }],
      },
    });
  }

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Mar': makeEmptyMonth({ docScore: 100 }),
      '2026-Jun': makeEmptyMonth({ docScore: 100 }),
      '2026-Sep': makeEmptyMonth({ docScore: 95 }),
      // Q4 (Oct-Dec) intentionally empty -> must fallback to Q3 (95%) via =IF(Q4="",Q3,Q4)
    },
    MELIA: meliaMonths,
  };

  const { workbook, filename } = await buildSectionHeadIPPWorkbook({
    projects,
    manualKPIs,
    shUser: melia,
    year: '2026',
    upToMonth: 12,
    teamUsers: USER_ACCOUNTS,
    managerName: 'Dyah Ayu Paramitha',
  });

  const ws = workbook.getWorksheet('SH')!;
  assert.ok(ws, 'SH worksheet must exist');

  // 1. Verify _SYNERGY_META matches exact Completed count (3, excluding Hold/Cancel)
  const metaWs = workbook.getWorksheet('_SYNERGY_META')!;
  let metaRowCount = 0;
  for (let r = 2; r <= metaWs.rowCount; r++) {
    if (String(metaWs.getCell(r, 1).value || '').trim()) metaRowCount += 1;
  }
  assert.equal(metaRowCount, 3, '_SYNERGY_META must contain only the 3 Completed projects (excluding Hold/Cancel)');

  // 2. Scan formulas & errors across Scorecard (I:Z) and Detail area (AD:BA)
  let detailFormulaCount = 0;
  let scorecardFormulaCount = 0;
  let hasCountIfProductivity = false;
  let hasQ4FallbackFormula = false;
  let realDateCellCount = 0;
  const formulaErrors: string[] = [];

  for (let r = 1; r <= ws.rowCount; r++) {
    for (let c = 1; c <= 55; c++) {
      const val = ws.getCell(r, c).value;
      if (val instanceof Date && c >= 30) {
        realDateCellCount += 1;
      }
      if (val && typeof val === 'object' && 'formula' in val) {
        const f = String((val as { formula?: string }).formula || '');
        const res = (val as { result?: unknown }).result;
        if (typeof res === 'object' && res && 'error' in (res as Record<string, unknown>)) {
          formulaErrors.push(`${ws.getCell(r, c).address}: ${JSON.stringify(res)}`);
        }
        if (c >= 9 && c <= 26) {
          scorecardFormulaCount += 1;
          if (f.includes('IF(') && f.includes('=""') && r >= 40 && r <= 60) {
            hasQ4FallbackFormula = true;
          }
        }
        if (c >= 30 && c <= 53) {
          detailFormulaCount += 1;
          if (f.includes('COUNTIF(')) {
            hasCountIfProductivity = true;
          }
        }
      }
    }
  }

  assert.equal(formulaErrors.length, 0, `Zero formula errors allowed, got: ${formulaErrors.join(', ')}`);
  assert.ok(scorecardFormulaCount >= 200, `Expected >=200 live formulas in Left Scorecard, got ${scorecardFormulaCount}`);
  assert.ok(detailFormulaCount >= 200, `Expected >=200 live formulas in AD:BA detail tables, got ${detailFormulaCount}`);
  assert.equal(hasCountIfProductivity, true, '2B. Productivity must use dynamic COUNTIF formula referencing 1A. Timeline');
  assert.equal(hasQ4FallbackFormula, true, 'H2 Q4 Documentation must have =IF(Q4="",Q3,Q4) fallback formula');
  assert.ok(realDateCellCount >= 6, `1A Timeline & BP-1A Compliance must export real Excel Date objects (found ${realDateCellCount})`);

  // 3. Also mutate one Project Cost row to Indonesian string "Rp 1.500.000" and blank carried-forward month to test importer hardening!
  let costHeaderRow = 0;
  for (let r = 1; r <= ws.rowCount; r++) {
    if (String(ws.getCell(r, 30).value || '').toUpperCase() === 'NO' && String(ws.getCell(r, 33).value || '').toLowerCase().includes('besaran biaya')) {
      costHeaderRow = r;
      break;
    }
  }
  assert.ok(costHeaderRow > 0, 'H1 Project Cost table header must be found dynamically');
  ws.getCell(costHeaderRow + 2, 33).value = 'Rp 1.500.000';
  ws.getCell(costHeaderRow + 2, 34).value = ''; // blank carried-forward month label
  ws.getCell(costHeaderRow + 2, 35).value = 'Rp 1.250.000';

  const buffer = await workbook.xlsx.writeBuffer();
  const parsed = await parseSectionHeadIPPWorkbook(buffer as ArrayBuffer, {
    fileName: filename,
    fallbackPicKey: 'MELIA',
    fallbackSection: 'MTPP',
    fallbackYear: '2026',
    teamUsers: USER_ACCOUNTS,
  });

  // All 18 H1 + 23 H2 = 41 Project Cost items must round-trip with ZERO truncation!
  assert.equal(parsed.projectCostCount, 41, `All 41 Project Cost items (18 H1 + 23 H2) must parse cleanly, got ${parsed.projectCostCount}`);
  assert.equal(parsed.months['Jan'].sectionHead?.projectCostItems?.[1]?.budget, 1500000);
  assert.equal(parsed.months['Jan'].sectionHead?.projectCostItems?.[1]?.actualCost, 1250000);
  assert.equal(parsed.months['Feb'].sectionHead?.projectCostItems?.[0]?.projectName, 'Standarisasi Kemasan Feb');
  assert.equal(parsed.months['Oct'].sectionHead?.docScoreOverride, 95, 'Q4 Oct must inherit Q3 95% via fallback');
});

