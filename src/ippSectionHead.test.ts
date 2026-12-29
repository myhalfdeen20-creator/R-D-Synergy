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

test('Melia SH Excel formatting: header/Pengesahan merges, centered Scorecard values, merged detail titles & vertical group cells', async () => {
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;

  const projects: Project[] = [
    makeTestProj('p-jan-a', 'MTPP-101', 'PAN HARD ANODIZED MAXIM', 'YUDI', '2026-01-12'),
    makeTestProj('p-jan-b', 'MTPP-102', 'ALTERNATIF SENDOK MAKAN', 'NAUFAL', '2026-01-20'),
    makeTestProj('p-jul-a', 'MTPP-103', 'PROJECT JULI MELIA', 'MELIA', '2026-07-18'),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Jan': makeEmptyMonth({
        kaizenEntries: [
          { id: 'kz1', desc: 'Kaizen Efisiensi Mesin Packing', impact: 'Hemat waktu' },
          { id: 'kz2', desc: 'Kaizen Standar QC Kemasan', impact: 'Turun defect' },
        ],
        slaEntries: [
          { id: 'sl1', desc: 'SLA Permintaan Operasional 1' },
          { id: 'sl2', desc: 'SLA Permintaan Operasional 2' },
        ],
        docScore: 100,
      }),
    },
    MELIA: {
      '2026-Jan': makeEmptyMonth({
        sectionHead: {
          projectCostItems: [
            { id: 'pc-a', pic: 'YUDI', projectName: 'Trial Bahan A', budget: 1000000, actualCost: 900000 },
            { id: 'pc-b', pic: 'NAUFAL', projectName: 'Trial Bahan B', budget: 2000000, actualCost: 1850000 },
          ],
          disciplinaryEntries: [
            { picKey: 'YUDI', lateCount: 0, absentCount: 0 },
            { picKey: 'NAUFAL', lateCount: 0, absentCount: 0 },
            { picKey: 'MELIA', lateCount: 0, absentCount: 0 },
          ],
          reportingSkillEntries: [
            { id: 'rs-a', title: 'Executive Summary H1', pic: 'MELIA', periodLabel: 'Jan', revisions: 0, sistematikaOk: true },
          ],
          alignmentEntries: [
            { id: 'al-a', label: 'IPP Sr.Staff', pic: 'MELIA', periodLabel: 'Jan', targetDay: '5', actualDay: '5' },
            { id: 'al-b', label: 'IPP SH', pic: 'MELIA', periodLabel: 'Jan', targetDay: '5', actualDay: '5' },
          ],
        },
      }),
    },
  };

  const { workbook } = await buildSectionHeadIPPWorkbook({
    projects,
    manualKPIs,
    shUser: melia,
    year: '2026',
    upToMonth: 10,
    teamUsers: USER_ACCOUNTS,
    managerName: 'Dyah Ayu Paramitha',
  });

  const ws = workbook.getWorksheet('SH')!;
  const merges = new Set<string>((ws.model.merges || []) as string[]);

  // 1. Header & Pengesahan merges and center alignment
  assert.ok(merges.has('B1:F1'), 'Company header B1:F1 must be merged');
  assert.ok(merges.has('B3:Z3'), 'Main title B3:Z3 must be merged');
  assert.equal(ws.getCell('B3').alignment?.horizontal, 'center');
  assert.equal(ws.getCell('B3').alignment?.vertical, 'middle');
  assert.ok((ws.getRow(3).height || 0) >= 24, 'Title row 3 must preserve height >= 24');
  assert.ok(merges.has('B5:E5') && merges.has('F5:L5'), 'Identity row 5 must be merged cleanly');
  assert.ok(merges.has('C62:F62') && merges.has('C67:F67'), 'Pengesahan left signature block must be merged');
  assert.ok(merges.has('I62:N62') && merges.has('I67:N67'), 'Pengesahan right signature block must be merged');
  assert.equal(ws.getCell('C67').alignment?.horizontal, 'center');
  assert.equal(ws.getCell('I67').alignment?.horizontal, 'center');

  // 2. Left Scorecard alignment & TOTAL row merges
  assert.ok(merges.has('E33:H33'), 'H1 TOTAL label E33:H33 must be merged');
  assert.ok(merges.has('E59:H59'), 'H2 TOTAL label E59:H59 must be merged');
  assert.equal(ws.getCell('I13').alignment?.horizontal, 'center', 'Scorecard Actual cell must be centered');
  assert.equal(ws.getCell('J13').alignment?.horizontal, 'center', 'Scorecard % Ach cell must be centered');
  assert.equal(ws.getCell('K13').alignment?.horizontal, 'center', 'Scorecard Value cell must be centered');
  assert.equal(ws.getCell('K33').alignment?.horizontal, 'center', 'Scorecard TOTAL Value cell must be centered');
  assert.equal(ws.getCell('F13').alignment?.wrapText, true, 'Scorecard Performance Parameter must wrap text');

  // 3. Right detail band section title merge across 11 columns (AD..AN = 30..40)
  assert.ok(merges.has('AD3:AN3'), 'H1 DEFINISI PARAMETER title must merge across AD3:AN3');
  assert.ok(merges.has('AQ3:BA3'), 'H2 DEFINISI PARAMETER title must merge across AQ3:BA3');

  // 4. Locate H1 1A Timeline Jan rows (2 projects) & verify vertical merges on Ach/bln (AL) & Act Perf (AM) + center align
  let timelineHeaderRow = 0;
  for (let r = 1; r <= 30; r++) {
    if (String(ws.getCell(r, 30).value || '').toUpperCase() === 'NO' && String(ws.getCell(r, 31).value || '').toUpperCase() === 'INDIKATOR') {
      timelineHeaderRow = r;
      break;
    }
  }
  assert.ok(timelineHeaderRow > 0, 'H1 1A Timeline header must exist');
  const janRow1 = timelineHeaderRow + 1;
  const janRow2 = timelineHeaderRow + 2;
  assert.ok(merges.has(`AL${janRow1}:AL${janRow2}`), `1A Jan Achievement per bulan AL${janRow1}:AL${janRow2} must be vertically merged`);
  assert.ok(merges.has(`AM${janRow1}:AM${janRow2}`), `1A Jan Act Performance AM${janRow1}:AM${janRow2} must be vertically merged`);
  assert.equal(ws.getCell(janRow1, 30).alignment?.horizontal, 'center', '1A No must be centered');
  assert.equal(ws.getCell(janRow1, 31).alignment?.horizontal, 'left', '1A Indikator must be left-aligned');
  assert.equal(ws.getCell(janRow1, 32).alignment?.horizontal, 'center', '1A PIC must be centered');
  assert.equal(ws.getCell(janRow1, 38).alignment?.horizontal, 'center', '1A Ach/bln must be centered');

  // 5. Verify 1B Project Cost currency right alignment & vertical merge
  let costHeaderRow = 0;
  for (let r = 1; r <= ws.rowCount; r++) {
    if (String(ws.getCell(r, 30).value || '').toUpperCase() === 'NO' && String(ws.getCell(r, 33).value || '').toLowerCase().includes('besaran biaya')) {
      costHeaderRow = r;
      break;
    }
  }
  assert.ok(costHeaderRow > 0, 'H1 1B Project Cost header must exist');
  assert.equal(ws.getCell(costHeaderRow + 1, 33).alignment?.horizontal, 'right', '1B Budget Rp must be right-aligned');
  assert.equal(ws.getCell(costHeaderRow + 1, 35).alignment?.horizontal, 'right', '1B Actual Rp must be right-aligned');
  assert.ok(merges.has(`AL${costHeaderRow + 1}:AL${costHeaderRow + 2}`), '1B Jan Ach/bln must be vertically merged');
  assert.ok(merges.has(`AN${costHeaderRow + 1}:AN${costHeaderRow + 2}`), '1B Jan Act Perf must be vertically merged');

  // 6. Verify BP-2 Reporting Skill 2-row merge & Sistematika 7 poin wrapText + tall row height
  let sistematikaRow = 0;
  for (let r = 1; r <= ws.rowCount; r++) {
    if (String(ws.getCell(r, 34).value || '').includes('1. Background')) {
      sistematikaRow = r;
      break;
    }
  }
  assert.ok(sistematikaRow > 0, 'BP-2 Sistematika 7 poin row must exist');
  assert.equal(ws.getCell(sistematikaRow, 34).alignment?.wrapText, true, 'Sistematika cell must enable wrapText');
  assert.ok((ws.getRow(sistematikaRow).height || 0) >= 112, 'Sistematika row must have height >= 112');
  assert.ok(merges.has(`AD${sistematikaRow - 1}:AD${sistematikaRow}`), 'BP-2 No must merge vertically across its 2 rows');
  assert.ok(merges.has(`AE${sistematikaRow - 1}:AE${sistematikaRow}`), 'BP-2 Indikator must merge vertically across its 2 rows');
  assert.ok(merges.has(`AL${sistematikaRow - 1}:AL${sistematikaRow}`), 'BP-2 Ach/bln must merge vertically across its 2 rows');

  // 7. Verify 2A Disciplinary & Absenteeism vertical merge on INDIKATOR & Act Performance
  let discRow = 0;
  for (let r = 1; r <= ws.rowCount; r++) {
    if (String(ws.getCell(r, 31).value || '') === 'DISCIPLINARY') {
      discRow = r;
      break;
    }
  }
  assert.ok(discRow > 0, '2A DISCIPLINARY block must exist');
  assert.ok(merges.has(`AE${discRow}:AE${discRow + 2}`), '2A DISCIPLINARY label must merge vertically across 3 staff');
  assert.ok(merges.has(`AM${discRow}:AM${discRow + 5}`), '2A Act Performance must merge across DISCIPLINARY + ABSENTEEISM (6 rows)');

  // 8. Verify BP-3 Penyelarasan vertical merge across 2 Jan entries
  let alignRow = 0;
  for (let r = 1; r <= ws.rowCount; r++) {
    if (String(ws.getCell(r, 31).value || '') === 'IPP Sr.Staff') {
      alignRow = r;
      break;
    }
  }
  assert.ok(alignRow > 0, 'BP-3 Penyelarasan Jan row must exist');
  assert.ok(merges.has(`AD${alignRow}:AD${alignRow + 1}`), 'BP-3 No must merge vertically across Jan rows');
  assert.ok(merges.has(`AL${alignRow}:AL${alignRow + 1}`), 'BP-3 Ach/bln must merge vertically across Jan rows');
  assert.ok(merges.has(`AN${alignRow}:AN${alignRow + 1}`), 'BP-3 Act Performance must merge vertically across Jan rows');
});

test('SH side-by-side H1 & H2 detail tables align top rows across all 12 tables with clean white gaps and preserved yellow headers', async () => {
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;

  // Heavy asymmetry in BOTH directions:
  // - 1A / 1C / BP-1A / BP-1B: H1 has 4 projects vs H2 has 1 project (H1 longer)
  // - 1B Project Cost: H1 has 1 item vs H2 has 6 items (H2 longer)
  // - 2C Kaizen: H1 has 3 items vs H2 has 1 item (H1 longer)
  // - 3. SLA: H1 has 7 items vs H2 has 2 items (matches user screenshot scenario: H1 pushes BUSINESS PROCESS down)
  // - BP-2 Reporting Skill: H1 has 1 entry vs H2 has 2 entries (H2 longer)
  // - BP-3 Penyelarasan: H1 has 1 entry vs H2 has 4 entries (H2 longer)
  const projects: Project[] = [
    makeTestProj('sym-h1-1', 'MTPP-S1', 'PROJECT H1 ONE', 'YUDI', '2026-01-10'),
    makeTestProj('sym-h1-2', 'MTPP-S2', 'PROJECT H1 TWO', 'NAUFAL', '2026-02-12'),
    makeTestProj('sym-h1-3', 'MTPP-S3', 'PROJECT H1 THREE', 'YUDI', '2026-03-14'),
    makeTestProj('sym-h1-4', 'MTPP-S4', 'PROJECT H1 FOUR', 'MELIA', '2026-05-18'),
    makeTestProj('sym-h2-1', 'MTPP-S5', 'PROJECT H2 ONE', 'YUDI', '2026-08-20'),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Jan': makeEmptyMonth({
        kaizenEntries: [
          { id: 'kz-h1-1', desc: 'Kaizen H1 #1', impact: 'A' },
          { id: 'kz-h1-2', desc: 'Kaizen H1 #2', impact: 'B' },
          { id: 'kz-h1-3', desc: 'Kaizen H1 #3', impact: 'C' },
        ],
        slaEntries: Array.from({ length: 7 }, (_, i) => ({
          id: `sla-h1-${i + 1}`,
          desc: `SLA H1 Request #${i + 1}`,
        })),
        docScore: 100,
      }),
      '2026-Aug': makeEmptyMonth({
        kaizenEntries: [{ id: 'kz-h2-1', desc: 'Kaizen H2 #1', impact: 'D' }],
        slaEntries: [
          { id: 'sla-h2-1', desc: 'SLA H2 Request #1' },
          { id: 'sla-h2-2', desc: 'SLA H2 Request #2' },
        ],
        docScore: 100,
      }),
    },
    MELIA: {
      '2026-Jan': makeEmptyMonth({
        sectionHead: {
          projectCostItems: [
            { id: 'c-h1-1', pic: 'YUDI', projectName: 'Cost H1 Only 1', budget: 1000000, actualCost: 900000 },
          ],
          reportingSkillEntries: [
            { id: 'rs-h1-1', title: 'Report H1 #1', pic: 'MELIA', periodLabel: 'Jan-Jun', revisions: 0, sistematikaOk: true },
          ],
          alignmentEntries: [
            { id: 'al-h1-1', label: 'IPP Sr.Staff H1', pic: 'MELIA', periodLabel: 'Jan', targetDay: '5', actualDay: '5' },
          ],
        },
      }),
      '2026-Aug': makeEmptyMonth({
        sectionHead: {
          projectCostItems: Array.from({ length: 6 }, (_, i) => ({
            id: `c-h2-${i + 1}`,
            pic: 'NAUFAL',
            projectName: `Cost H2 Item #${i + 1}`,
            budget: 500000,
            actualCost: 450000,
          })),
          reportingSkillEntries: [
            { id: 'rs-h2-1', title: 'Report H2 #1', pic: 'MELIA', periodLabel: 'Jul-Sep', revisions: 0, sistematikaOk: true },
            { id: 'rs-h2-2', title: 'Report H2 #2', pic: 'MELIA', periodLabel: 'Okt-Des', revisions: 1, sistematikaOk: true },
          ],
          alignmentEntries: Array.from({ length: 4 }, (_, i) => ({
            id: `al-h2-${i + 1}`,
            label: `IPP Alignment H2 #${i + 1}`,
            pic: 'MELIA',
            periodLabel: 'Ags',
            targetDay: '5',
            actualDay: '5',
          })),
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

  const ws = workbook.getWorksheet('SH')!;
  const H1_COL = 30; // AD
  const H2_COL = 43; // AQ

  const findHeaderRows = (baseCol: number): number[] => {
    const rows: number[] = [];
    for (let r = 1; r <= ws.rowCount; r++) {
      const c0 = String(ws.getCell(r, baseCol).value || '').trim().toUpperCase();
      const c1 = String(ws.getCell(r, baseCol + 1).value || '').trim().toUpperCase();
      const c2 = String(ws.getCell(r, baseCol + 2).value || '').trim().toUpperCase();
      if (c0 === 'NO' && c1 === 'INDIKATOR' && c2 === 'PIC') {
        rows.push(r);
      }
    }
    return rows;
  };

  const h1Headers = findHeaderRows(H1_COL);
  const h2Headers = findHeaderRows(H2_COL);

  assert.equal(h1Headers.length, 12, `H1 must have all 12 detail tables, got ${h1Headers.length}`);
  assert.equal(h2Headers.length, 12, `H2 must have all 12 detail tables, got ${h2Headers.length}`);
  assert.deepEqual(
    h1Headers,
    h2Headers,
    `All 12 H1 and H2 table header rows must match identically: H1=${JSON.stringify(h1Headers)} vs H2=${JSON.stringify(h2Headers)}`
  );

  // Verify Scorecard header stays Clean Blue (#8EB4E3), while all 12 H1 & H2 detail table headers
  // use crisp yellow (#FFFF00) and monthly pastel fills appear on cols No..Indeks only (leaving summary cols white)!
  const scorecardHdrFill = ws.getCell('B9').fill as ExcelJS.FillPattern | undefined;
  assert.equal(scorecardHdrFill?.fgColor?.argb, 'FF8EB4E3', 'Scorecard header must remain Clean Blue #8EB4E3');

  for (let i = 0; i < 12; i++) {
    const hr = h1Headers[i];
    const h1Title = String(ws.getCell(hr - 1, H1_COL).value || '').trim();
    const h2Title = String(ws.getCell(hr - 1, H2_COL).value || '').trim();
    assert.ok(h1Title.length > 0 && h1Title === h2Title, `Table #${i + 1} title row ${hr - 1} must match ("${h1Title}" vs "${h2Title}")`);

    const h1Fill = ws.getCell(hr, H1_COL).fill as ExcelJS.FillPattern | undefined;
    const h2Fill = ws.getCell(hr, H2_COL).fill as ExcelJS.FillPattern | undefined;
    assert.equal(h1Fill?.fgColor?.argb, 'FFFFFF00', `H1 table #${i + 1} detail header must be yellow #FFFF00`);
    assert.equal(h2Fill?.fgColor?.argb, 'FFFFFF00', `H2 table #${i + 1} detail header must be yellow #FFFF00`);
  }

  // Verify 1A Timeline first data row (Jan on H1, Aug on H2) gets monthly soft pastel on cols 0..7 and stays white on cols 8..10
  const tlDataRow = h1Headers[0] + 1;
  const h1JanDataFill = ws.getCell(tlDataRow, H1_COL).fill as ExcelJS.FillPattern | undefined;
  const h1JanIdxFill = ws.getCell(tlDataRow, H1_COL + 7).fill as ExcelJS.FillPattern | undefined;
  const h1JanSummaryFill = ws.getCell(tlDataRow, H1_COL + 8).fill as ExcelJS.FillPattern | undefined;
  const h2AugDataFill = ws.getCell(tlDataRow, H2_COL).fill as ExcelJS.FillPattern | undefined;
  assert.equal(h1JanDataFill?.fgColor?.argb, 'FFFDE9D9', 'H1 Jan detail data col No must use Jan soft pastel');
  assert.equal(h1JanIdxFill?.fgColor?.argb, 'FFFDE9D9', 'H1 Jan detail data col Indeks must use Jan soft pastel');
  assert.equal(h1JanSummaryFill?.fgColor?.argb, undefined, 'Summary col Achievement per bulan must remain clean white');
  assert.equal(h2AugDataFill?.fgColor?.argb, 'FFFFF9C4', 'H2 Aug detail data col No must use Aug soft pastel');

  // Verify BUSINESS PROCESS/INITIATIVES banner sits on the exact same row (hr - 2 of BP-1A, index 7)
  const bp1aHeaderRow = h1Headers[7];
  assert.equal(String(ws.getCell(bp1aHeaderRow - 2, H1_COL).value || '').trim(), 'BUSINESS PROCESS/INITIATIVES');
  assert.equal(String(ws.getCell(bp1aHeaderRow - 2, H2_COL).value || '').trim(), 'BUSINESS PROCESS/INITIATIVES');

  // Verify the shorter side (H2 3. SLA has 2 rows vs H1 7 rows) leaves clean white borderless gap rows below H2's row 2
  const slaHeaderRow = h1Headers[6];
  const h2SlaGapRow = slaHeaderRow + 3; // H2 has data on +1 and +2; +3..+7 is the clean gap while H1 still has SLA rows
  for (let offset = 0; offset <= 10; offset++) {
    const gapCell = ws.getCell(h2SlaGapRow, H2_COL + offset);
    assert.equal(gapCell.value ?? null, null, `H2 gap row ${h2SlaGapRow} col+${offset} must remain empty`);
    assert.equal(gapCell.border, undefined, `H2 gap row ${h2SlaGapRow} col+${offset} must have no border`);
  }

  // Verify Import round-trip still parses exact counts with zero phantom rows
  const buffer = await workbook.xlsx.writeBuffer();
  const parsed = await parseSectionHeadIPPWorkbook(buffer as ArrayBuffer, {
    fileName: filename,
    fallbackPicKey: 'MELIA',
    fallbackSection: 'MTPP',
    fallbackYear: '2026',
    teamUsers: USER_ACCOUNTS,
  });
  assert.equal(parsed.projectCostCount, 7, 'All 1 H1 + 6 H2 Project Cost items must round-trip');
  assert.equal(parsed.reportingSkillCount, 3, 'Exact 1 H1 + 2 H2 Reporting Skill entries must round-trip without phantom headings');
  assert.equal(parsed.alignmentCount, 5, 'All 1 H1 + 4 H2 Alignment entries must round-trip');
  assert.equal(parsed.shOwnProjects.length, 1, 'Melia sole-PIC project must round-trip');
});



