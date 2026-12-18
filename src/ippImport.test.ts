import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { USER_ACCOUNTS } from './auth/users';
import { buildIPPWorkbook } from './ippExport';
import { mergeIPPProjectsWithExisting, parseIPPWorkbook } from './ippImport';
import { EmployeeSupportData, Project, SLA_STEPS } from './types';
import { MONTHS, buildCumulativeMonthlyKPI, getProjectKPI, getSupportMonthKey } from './utils';

async function buildRealisticYudiFixtureBuffer(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();

  // Hidden sheets that MUST be ignored
  const hidden1 = wb.addWorksheet('npl.01', { state: 'hidden' });
  hidden1.getCell('A1').value = 'Hidden Legacy Data';
  const hidden2 = wb.addWorksheet('SLA', { state: 'veryHidden' });
  hidden2.getCell('A1').value = 'Hidden SLA Template';

  // Visible Sheet 0: Sr Staff Scorecard (with hidden legacy columns AC:AO that MUST be ignored)
  const s0 = wb.addWorksheet('Sr Staff');
  s0.getCell('B5').value = 'NAME';
  s0.getCell('E5').value = ': YUDI TRI WICAKSONO';
  s0.getCell('B6').value = 'DEPARTMENT/POSITION';
  s0.getCell('E6').value = ': Machine, Tools, Plant, Packaging Sr Staff';
  s0.getCell('B7').value = 'NIK';
  s0.getCell('E7').value = ': 2140670';

  // Jan-Jun TOTAL row (row 31): Jan = 80.00, Feb = 69.00, Mei = 65.56 (calculated below)
  s0.getCell('B31').value = 'TOTAL';
  s0.getCell('K31').value = { formula: 'SUM(K13:K30)', result: 80.0 };
  s0.getCell('N31').value = { formula: 'SUM(N13:N30)', result: 75.5 };
  // Hidden legacy data in col AC (col 29) that MUST NOT interfere
  s0.getCell('AC5').value = ': NAUFAL LEGACY 2025';
  s0.getCell('AE31').value = 99.99;

  // Jul-Des TOTAL row (row 56): Okt = 72.00 (no Q4 doc), Des = 8.00 (only Kaizen + SLA)
  s0.getCell('B56').value = 'TOTAL';
  s0.getCell('T56').value = { formula: 'SUM(T38:T55)', result: 69.5 };
  s0.getCell('Z56').value = { formula: 'SUM(Z38:Z55)', result: 8.0 };

  // Visible Sheet 1: 1. Quality of MTRI
  const s1 = wb.addWorksheet('1. Quality of MTRI');
  // 1A TIMELINE ACCURACY
  s1.getCell('B5').value = 'A. TIMELINE ACCURACY';
  s1.getCell('B6').value = 'No';
  s1.getCell('C6').value = 'INDIKATOR';
  s1.getCell('D6').value = 'PIC';
  s1.getCell('E6').value = 'Std / Target';
  s1.getCell('F6').value = 'Bulan';
  s1.getCell('G6').value = 'Actual';
  s1.getCell('I6').value = 'Indeks';

  // Jan: 3 on-time projects
  const janNames = ['Project Alpha Jan', 'Project Beta Jan', 'Project Gamma Jan'];
  janNames.forEach((name, idx) => {
    const r = 7 + idx;
    s1.getCell(r, 2).value = idx + 1;
    s1.getCell(r, 3).value = name;
    s1.getCell(r, 4).value = 'Yudi';
    s1.getCell(r, 5).value = 25;
    s1.getCell(r, 6).value = idx === 0 ? 'Januari' : ''; // Merged month cell behavior
    s1.getCell(r, 7).value = 24;
    s1.getCell(r, 9).value = 1;
  });

  // Feb: 2 projects (one cross-month late Date 2026-03-13 -> 0%, one on-time -> 100%)
  // Because 2 < 3, Productivity binary index in Feb = 0!
  s1.getCell(10, 2).value = 4;
  s1.getCell(10, 3).value = 'Project Delta Feb';
  s1.getCell(10, 4).value = 'Yudi';
  s1.getCell(10, 5).value = 26;
  s1.getCell(10, 6).value = 'Februari';
  s1.getCell(10, 7).value = new Date(Date.UTC(2026, 2, 13)); // Cross-month 2026-03-13 (Late)
  s1.getCell(10, 9).value = 0;

  s1.getCell(11, 2).value = 5;
  s1.getCell(11, 3).value = 'Project Epsilon Feb';
  s1.getCell(11, 4).value = 'Yudi';
  s1.getCell(11, 5).value = 27;
  s1.getCell(11, 6).value = 'Februari';
  s1.getCell(11, 7).value = 25;
  s1.getCell(11, 9).value = 1;

  // 1B BENEFIT
  s1.getCell('B14').value = 'B. BENEFIT';
  s1.getCell('B15').value = 'No';
  s1.getCell('C15').value = 'INDIKATOR';
  [...janNames, 'Project Delta Feb', 'Project Epsilon Feb'].forEach((name, idx) => {
    const r = 16 + idx;
    s1.getCell(r, 2).value = idx + 1;
    s1.getCell(r, 3).value = name;
    s1.getCell(r, 4).value = 'Yudi';
    s1.getCell(r, 6).value = idx < 3 ? 'Januari' : 'Februari';
    s1.getCell(r, 7).value = 'Accepted / Sesuai Standar';
    s1.getCell(r, 9).value = 1;
  });

  // 1C SENSORY TEST LEVEL (includes "-" N/A which still scores 100%)
  s1.getCell('B23').value = 'C. SENSORY TEST LEVEL';
  s1.getCell('B24').value = 'No';
  s1.getCell('C24').value = 'INDIKATOR';
  [...janNames, 'Project Delta Feb', 'Project Epsilon Feb'].forEach((name, idx) => {
    const r = 25 + idx;
    s1.getCell(r, 2).value = idx + 1;
    s1.getCell(r, 3).value = name;
    s1.getCell(r, 4).value = 'Yudi';
    s1.getCell(r, 6).value = idx < 3 ? 'Januari' : 'Februari';
    s1.getCell(r, 7).value = idx === 1 ? '-' : 'Pass Sensoric';
    s1.getCell(r, 9).value = 1;
  });

  // 1D SPEED (includes 1900-era Excel Date quirk: 1900-02-08 = 39 days, 1900-01-05 = 5 days)
  s1.getCell('B32').value = 'D. SPEED';
  s1.getCell('B33').value = 'No';
  s1.getCell('C33').value = 'INDIKATOR';
  [...janNames, 'Project Delta Feb', 'Project Epsilon Feb'].forEach((name, idx) => {
    const r = 34 + idx;
    s1.getCell(r, 2).value = idx + 1;
    s1.getCell(r, 3).value = name;
    s1.getCell(r, 4).value = 'Yudi';
    s1.getCell(r, 5).value = idx === 0 ? new Date(Date.UTC(1900, 1, 7)) : 20; // ExcelJS serial 39 -> 1900-02-07 -> 39 days!
    s1.getCell(r, 6).value = idx < 3 ? 'Januari' : 'Februari';
    s1.getCell(r, 7).value = idx === 0 ? new Date(Date.UTC(1900, 0, 4)) : idx === 3 ? 28 : 15; // ExcelJS serial 5 -> 1900-01-04 -> 5 days vs 39 -> on time! Delta 28 > 20 -> late!
    s1.getCell(r, 9).value = idx === 3 ? 0 : 1;
  });

  // Visible Sheet 2: 2. Productivity & Imp. Level
  const s2 = wb.addWorksheet('2. Productivity & Imp. Level');
  s2.getCell('B5').value = 'A. PRODUCTIVITY LEVEL';
  s2.getCell('B6').value = 'No';
  s2.getCell('E7').value = 'Januari';
  s2.getCell('F7').value = 3;
  s2.getCell('G7').value = 3;
  s2.getCell('E8').value = 'Februari';
  s2.getCell('F8').value = 3;
  s2.getCell('G8').value = 2;

  s2.getCell('B12').value = 'B. IMPROVEMENT LEVEL';
  s2.getCell('B13').value = 'No';
  // Jan Kaizen with multiline title + impact
  s2.getCell('B14').value = 1;
  s2.getCell('C14').value = 'Modifikasi Nozzle Filling\nMengurangi waste minyak 12% per batch';
  s2.getCell('D14').value = 'Yudi';
  s2.getCell('E14').value = 'Januari';
  s2.getCell('G14').value = 1;
  // Feb Kaizen (2 entries in same month)
  s2.getCell('B15').value = 2;
  s2.getCell('C15').value = 'Optimasi Jig Sealer';
  s2.getCell('D15').value = 'Yudi';
  s2.getCell('E15').value = 'Februari';
  s2.getCell('G15').value = 1;
  s2.getCell('B16').value = 3;
  s2.getCell('C16').value = 'Standardisasi Form Kalibrasi';
  s2.getCell('D16').value = 'Yudi';
  s2.getCell('E16').value = 'Februari';
  s2.getCell('G16').value = 1;
  // Dec Kaizen (partial month!)
  s2.getCell('B17').value = 4;
  s2.getCell('C17').value = 'Kaizen Desember Packaging';
  s2.getCell('D17').value = 'Yudi';
  s2.getCell('E17').value = 'Desember';
  s2.getCell('G17').value = 1;

  s2.getCell('B20').value = 'C. SLA';
  s2.getCell('B21').value = 'No';
  s2.getCell('B22').value = 1;
  s2.getCell('C22').value = 'Support audit line produksi';
  s2.getCell('D22').value = 'Yudi';
  s2.getCell('E22').value = 'Januari';
  s2.getCell('B23').value = 2;
  s2.getCell('C23').value = 'Support kalibrasi timbangan';
  s2.getCell('D23').value = 'Yudi';
  s2.getCell('E23').value = 'Februari';
  s2.getCell('B24').value = 3;
  s2.getCell('C24').value = 'Review spesifikasi mesin baru';
  s2.getCell('D24').value = 'Yudi';
  s2.getCell('E24').value = 'Desember';
  s2.getCell('B25').value = 4;
  s2.getCell('C25').value = 'Pendampingan trial QA Desember';
  s2.getCell('D25').value = 'Yudi';
  s2.getCell('E25').value = 'Desember';

  // Visible Sheet 3: 3. Maintaining MTRI System Std.
  const s3 = wb.addWorksheet('3. Maintaining MTRI System Std.');
  s3.getCell('B4').value = 'A. SISTEM COMPLIANCE';
  s3.getCell('B5').value = 'No';
  // Project Alpha Jan with Dec 2025 previous-year stage, "Becnhtop Produksi" typo, and "25-30" range
  s3.getCell('B6').value = 1;
  s3.getCell('C6').value = 'Project Alpha Jan';
  s3.getCell('C7').value = 'a. Brief PRF';
  s3.getCell('E7').value = 'Desember'; // Dec 2025!
  s3.getCell('F7').value = 15;
  s3.getCell('G7').value = '12 dan 13';
  s3.getCell('I7').value = 1;
  s3.getCell('C8').value = 'b. Becnhtop Produksi'; // Official IPP typo!
  s3.getCell('E8').value = 'Januari';
  s3.getCell('F8').value = 26;
  s3.getCell('G8').value = '25-30'; // Range with index=1 -> day <= 26 (25)
  s3.getCell('I8').value = 1;
  s3.getCell('C9').value = 'c. Serah Terima Dok Mutu ke QA';
  s3.getCell('E9').value = 'Januari';
  s3.getCell('F9').value = 25;
  s3.getCell('G9').value = 24;
  s3.getCell('I9').value = 1;

  // Dark gray separator row between Jan and Feb
  for (let c = 2; c <= 12; c++) {
    s3.getCell(10, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF404040' } };
  }

  // Feb project Delta with 1 on-time stage and 1 late stage -> 50% compliance
  s3.getCell('B11').value = 1;
  s3.getCell('C11').value = 'Project Delta Feb';
  s3.getCell('C12').value = 'a. Brief PRF';
  s3.getCell('E12').value = 'Februari';
  s3.getCell('F12').value = 5;
  s3.getCell('G12').value = 5;
  s3.getCell('I12').value = 1;
  s3.getCell('C13').value = 'b. Evaluasi';
  s3.getCell('E13').value = 'Februari';
  s3.getCell('F13').value = 15;
  s3.getCell('G13').value = 20;
  s3.getCell('I13').value = 0;

  // 3B BASIC PRINCIPLE
  s3.getCell('B16').value = 'B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE';
  s3.getCell('B17').value = 'No';
  s3.getCell('B18').value = 1;
  s3.getCell('C18').value = 'Project Alpha Jan';
  s3.getCell('E19').value = 'Januari';
  s3.getCell('C19').value = 'LHP Trial Mesin';
  s3.getCell('G19').value = 2; // 2 revisions = 100% per IPP IF(G<=2, 1, 0)
  s3.getCell('B20').value = 1;
  s3.getCell('C20').value = 'Project Delta Feb';
  s3.getCell('E21').value = 'Februari';
  s3.getCell('C21').value = 'Rancangan Mutu';
  s3.getCell('G21').value = 3; // 3 revisions = 0%

  // 3C DOCUMENTATION & FILLING (Q1..Q3 = 1, Q4 OKT-DES empty!)
  s3.getCell('B24').value = 'C. DOCUMENTATION & FILLING';
  s3.getCell('B25').value = 'No';
  s3.getCell('B26').value = 1;
  s3.getCell('C26').value = 'Q1 Audit';
  s3.getCell('E26').value = 'JAN - MAR';
  s3.getCell('G26').value = 1;
  s3.getCell('B27').value = 2;
  s3.getCell('C27').value = 'Q2 Audit';
  s3.getCell('E27').value = 'APR - JUNI';
  s3.getCell('G27').value = 1;
  s3.getCell('B28').value = 3;
  s3.getCell('C28').value = 'Q3 Audit';
  s3.getCell('E28').value = 'JUL - SEP';
  s3.getCell('G28').value = 1;
  s3.getCell('B29').value = 4;
  s3.getCell('C29').value = 'Q4 Audit';
  s3.getCell('E29').value = 'OKT - DES';
  s3.getCell('G29').value = ''; // Empty!

  // Visible Sheet 4: Cost Trial (detailed rows + lump-sum remainder + empty Dec slot skipped)
  const sCost = wb.addWorksheet('Cost Trial');
  sCost.getCell('A2').value = 'COSTING LAB TRIAL DAN PROD TRIAL JANUARI 2026';
  sCost.getCell('A4').value = '1. Project Alpha Jan';
  sCost.getCell('A5').value = 'No.';
  sCost.getCell('B5').value = 'Bahan Baku';
  sCost.getCell('A6').value = 1;
  sCost.getCell('B6').value = 'Minyak Goreng';
  sCost.getCell('C6').value = 10;
  sCost.getCell('D6').value = 'Kg';
  sCost.getCell('E6').value = 18000;
  sCost.getCell('F6').value = 180000;
  sCost.getCell('A7').value = 'Total';
  sCost.getCell('F7').value = 180000;

  // Lump-sum project block (no material row prices, only manual lump-sum in Total!)
  sCost.getCell('A9').value = '2. Project Beta Jan (Lump-sum)';
  sCost.getCell('A10').value = 'No.';
  sCost.getCell('B10').value = 'Bahan Baku';
  sCost.getCell('A11').value = 'Total';
  sCost.getCell('F11').value = 500000;

  sCost.getCell('A13').value = 'TOTAL COST TRIAL JANUARI 2026';
  sCost.getCell('F13').value = 680000;

  // Empty December placeholder slot that MUST be skipped
  sCost.getCell('A15').value = 'COSTING LAB TRIAL DAN PROD TRIAL DESEMBER 2026';
  sCost.getCell('A17').value = '1. (Slot Project Desember 1)';
  sCost.getCell('A18').value = 'No.';
  sCost.getCell('B18').value = 'Bahan Baku';
  sCost.getCell('A19').value = 'Total';
  sCost.getCell('F19').value = 0;

  // Summary table I14:J25
  sCost.getCell('I14').value = 'Januari';
  sCost.getCell('J14').value = 680000;

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

test('parseIPPWorkbook handles all real-world IPP quirks (hidden sheets/cols, 1900 Speed dates, typos, ranges, lump-sum Cost Trial, empty Q4 doc, partial Dec)', async () => {
  const buf = await buildRealisticYudiFixtureBuffer();
  const parsed = await parseIPPWorkbook(buf, {
    fileName: 'IPP_YUDI_TRI_WICAKSONO_SR_STAFF_JAN-NOV_2026.xlsx',
    teamUsers: USER_ACCOUNTS,
  });

  // 1. Metadata & hidden sheet/column protection
  assert.equal(parsed.metadata.detectedName, 'YUDI TRI WICAKSONO');
  assert.equal(parsed.metadata.detectedNik, '2140670');
  assert.equal(parsed.metadata.detectedPicKey, 'YUDI');
  assert.equal(parsed.metadata.detectedYear, '2026');
  assert.deepEqual(parsed.metadata.ignoredHiddenSheets, ['npl.01', 'SLA']);
  assert.equal(parsed.metadata.ignoredHiddenColumns, true);
  assert.equal(parsed.scorecardTotals['Jan'], 80);
  assert.equal(parsed.scorecardTotals['Dec'], 8);

  // 2. Projects parsed (3 Jan + 2 Feb = 5)
  assert.equal(parsed.projects.length, 5);
  const alpha = parsed.projects.find((p) => p.namaProject === 'Project Alpha Jan')!;
  const beta = parsed.projects.find((p) => p.namaProject === 'Project Beta Jan')!;
  const delta = parsed.projects.find((p) => p.namaProject === 'Project Delta Feb')!;

  // 1D Speed 1900-Date quirk decoded cleanly: 1900-02-08 = 39 days, 1900-01-05 = 5 days
  assert.equal(alpha.ippSpeedStdDays, 39);
  assert.equal(alpha.ippSpeedActualDays, 5);
  assert.equal(getProjectKPI(alpha).speed, 100);
  // 1C "-" sensoric still scores 100%
  assert.equal(beta.sensoricResult, '-');
  assert.equal(getProjectKPI(beta).sensoric, 100);
  // 3A Dec 2025 previous-year stage, "Becnhtop Produksi" typo (stage 4), "25-30" range resolved on-time
  assert.equal((alpha.actualDates as Record<number, string>)[0], '2025-12-13');
  assert.equal((alpha.actualDates as Record<number, string>)[4], '2026-01-25');
  assert.equal((alpha.actualDates as Record<number, string>)[12], '2026-01-24');
  assert.equal(getProjectKPI(alpha).comp, 100);
  // 3B 2 revisions passes (100%), 3 revisions fails (0%)
  assert.equal(getProjectKPI(alpha).basic, 100);
  assert.equal(getProjectKPI(delta).basic, 0);
  // 1A cross-month actual 2026-03-13 is Late (0%), 1D 28 > 20 is Late (0%), 3A 1/2 = 50%
  assert.equal(delta.ippMonth, '2026-02');
  assert.equal(getProjectKPI(delta).timeline, 0);
  assert.equal(getProjectKPI(delta).speed, 0);
  assert.equal(getProjectKPI(delta).comp, 50);

  // 3. Support Data KPI: Kaizen, SLA, Doc (Q1-Q3 = 100, Q4 = 0), Cost Trial (680,000 lump-sum preserved, Dec placeholder skipped)
  assert.equal(parsed.kaizenTotal, 4);
  assert.equal(parsed.months['Jan'].kaizenEntries[0].desc, 'Modifikasi Nozzle Filling');
  assert.equal(parsed.months['Jan'].kaizenEntries[0].impact, 'Mengurangi waste minyak 12% per batch');
  assert.equal(parsed.months['Feb'].kaizenEntries.length, 2);
  assert.equal(parsed.months['Dec'].kaizenEntries.length, 1);
  assert.equal(parsed.slaTotal, 4);
  assert.equal(parsed.months['Dec'].slaEntries.length, 2);
  assert.equal(parsed.months['Jan'].docScore, 100);
  assert.equal(parsed.months['Sep'].docScore, 100);
  assert.equal(parsed.months['Oct'].docScore, 0);
  assert.equal(parsed.months['Nov'].docScore, 0);
  assert.equal(parsed.months['Dec'].docScore, 0);
  assert.equal(parsed.costTrialTotalParsed, 680000);
  assert.equal(parsed.months['Jan'].costTrials?.length, 2);
  assert.equal(parsed.months['Dec'].costTrials?.length, 0);

  // 4. Recalculated cumulative KPI matches IPP Scorecard 1:1
  const manualKPIs: Record<string, EmployeeSupportData> = { YUDI: {} };
  MONTHS.forEach((m) => {
    manualKPIs.YUDI[getSupportMonthKey('2026', m)] = parsed.months[m];
  });
  const cum = buildCumulativeMonthlyKPI(parsed.projects, 'YUDI', manualKPIs, '2026');
  assert.equal(cum.Jan.totalScoreExact, 80);
  assert.equal(cum.Dec.totalScoreExact, 8);
  assert.equal(cum.Oct.doc.val, '0,0');
});

test('buildIPPWorkbook -> parseIPPWorkbook round-trip preserves projects and 12-month support data', async () => {
  const yudi = USER_ACCOUNTS.find((u) => u.picKey === 'YUDI')!;
  const projects: Project[] = [1, 2, 3].map((n) => ({
    id: `rt-${n}`,
    kodeProject: `MTPP26-RT-0${n}`,
    namaProject: `Round Trip Machine ${n}`,
    section: 'MTPP',
    kategori: 'Medium',
    requestBy: 'PROD',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    targetPenyelesaian: '2026-01-20',
    initialTargetDate: '2026-01-20',
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    notes: '',
    benefitResult: 'Efisiensi 15%',
    sensoricResult: 'Pass',
    documentRevisions: 1,
    reportDocuments: [{ id: `d-${n}`, name: 'LHP Final', revisions: 1 }],
    steps: SLA_STEPS.map(() => true),
    targetDates: { 0: '2026-01-05', 13: '2026-01-20' },
    initialTargetDates: { 0: '2026-01-05', 13: '2026-01-20' },
    actualDates: { 0: '2026-01-05', 13: '2026-01-18' },
  }));

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      [getSupportMonthKey('2026', 'Jan')]: {
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen RT', impact: 'Hemat waktu' }],
        slaEntries: [{ id: 's1', desc: 'SLA RT' }],
        docScore: 100,
        behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
        costTrials: [
          {
            id: 'ct-1',
            projectName: 'Round Trip Machine 1',
            materials: [{ id: 'm1', name: 'Tepung', qty: '5', unit: 'Kg', unitPrice: 12000, totalPrice: 60000 }],
          },
        ],
      },
    },
  };

  const wb = buildIPPWorkbook({
    picKey: 'YUDI',
    employee: yudi,
    year: '2026',
    upToMonth: 1,
    projects,
    manualKPIs,
  });
  const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const parsed = await parseIPPWorkbook(buf, { fileName: 'IPP_YUDI_2026.xlsx', teamUsers: USER_ACCOUNTS });

  assert.equal(parsed.metadata.detectedPicKey, 'YUDI');
  assert.equal(parsed.projects.length, 3);
  assert.equal(parsed.kaizenTotal, 1);
  assert.equal(parsed.slaTotal, 1);
  assert.equal(parsed.months['Jan'].docScore, 100);
  assert.equal(parsed.costTrialTotalParsed, 60000);
});

test('mergeIPPProjectsWithExisting preserves On-Going and other PICs while isolating unmatched legacy closed projects', () => {
  const existing: Project[] = [
    {
      id: 'tracker-match-1',
      kodeProject: 'MTPP26-MTP-01',
      namaProject: 'Project Alpha Jan',
      section: 'MTPP',
      kategori: 'Heavy',
      requestBy: 'CORP',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      year: '2026',
      targetPenyelesaian: '2026-01-25',
      status: 'Completed',
      progress: 100,
      delayDays: 0,
      notes: 'Keep original notes',
      steps: SLA_STEPS.map(() => true),
    },
    {
      id: 'tracker-shared-legacy',
      kodeProject: 'MTPP26-MTP-19',
      namaProject: 'Shared Old Project With Melia',
      section: 'MTPP',
      kategori: 'Medium',
      requestBy: 'QA',
      pic: 'MELIA, YUDI',
      picKeys: ['MELIA', 'YUDI'],
      year: '2026',
      targetPenyelesaian: '2026-02-20',
      status: 'Completed',
      progress: 100,
      delayDays: 0,
      notes: '',
      steps: SLA_STEPS.map(() => true),
    },
    {
      id: 'tracker-ongoing',
      kodeProject: 'MTPP26-MTP-99',
      namaProject: 'Active Ongoing Project',
      section: 'MTPP',
      kategori: 'Easy',
      requestBy: 'PROD',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      year: '2026',
      targetPenyelesaian: '2026-12-20',
      status: 'On-Going',
      progress: 40,
      delayDays: 0,
      notes: '',
      steps: SLA_STEPS.map((_, i) => i < 4),
    },
  ];

  const incoming: Project[] = [
    {
      id: 'ipp-2026-mtpp-yudi-01-01',
      kodeProject: 'MTPP26-IPP-01-01',
      namaProject: 'Project Alpha Jan',
      section: 'MTPP',
      kategori: 'Medium',
      requestBy: 'R&D / IPP',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      year: '2026',
      ippMonth: '2026-01',
      targetPenyelesaian: '2026-01-25',
      status: 'Completed',
      progress: 100,
      delayDays: 0,
      notes: '',
      benefitResult: 'Updated from IPP',
      steps: SLA_STEPS.map(() => true),
    },
    {
      id: 'ipp-2026-mtpp-yudi-01-02',
      kodeProject: 'MTPP26-IPP-01-02',
      namaProject: 'Brand New IPP Project',
      section: 'MTPP',
      kategori: 'Medium',
      requestBy: 'R&D / IPP',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      year: '2026',
      ippMonth: '2026-01',
      targetPenyelesaian: '2026-01-28',
      status: 'Completed',
      progress: 100,
      delayDays: 0,
      notes: '',
      steps: SLA_STEPS.map(() => true),
    },
  ];

  const merged = mergeIPPProjectsWithExisting(existing, incoming, {
    picKey: 'YUDI',
    section: 'MTPP',
    year: '2026',
  });

  assert.equal(merged.updatedCount, 1);
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.excludedLegacyCount, 1);

  const matchedRow = merged.mergedAllProjects.find((p) => p.id === 'tracker-match-1')!;
  assert.equal(matchedRow.kodeProject, 'MTPP26-MTP-01');
  assert.equal(matchedRow.kategori, 'Heavy');
  assert.equal(matchedRow.benefitResult, 'Updated from IPP');

  // Shared legacy project stays intact for MELIA, excluded only for YUDI KPI
  const sharedRow = merged.mergedAllProjects.find((p) => p.id === 'tracker-shared-legacy')!;
  assert.deepEqual(sharedRow.ippExcludedPics, ['YUDI']);

  // On-Going project untouched!
  const ongoingRow = merged.mergedAllProjects.find((p) => p.id === 'tracker-ongoing')!;
  assert.equal(ongoingRow.status, 'On-Going');
  assert.equal(ongoingRow.ippExcludedPics, undefined);
});

test('MTPP Sr. Staff precision fixes: cross-sheet linking, d. Trial Produk + official 3A Indeks, empty Dec filtering, and decimal Cost Trial exact total', async () => {
  const wb = new ExcelJS.Workbook();
  const s0 = wb.addWorksheet('Sr Staff');
  s0.getCell('B5').value = 'NAME';
  s0.getCell('E5').value = ': YUDI TRI WICAKSONO';
  s0.getCell('B6').value = 'DEPARTMENT/POSITION';
  s0.getCell('E6').value = ': Machine, Tools, Plant, Packaging Sr Staff';
  s0.getCell('B7').value = 'NIK';
  s0.getCell('E7').value = ': 2140670';
  s0.getCell('B31').value = 'TOTAL';
  s0.getCell('K31').value = 80;
  s0.getCell('B56').value = 'TOTAL';
  s0.getCell('Z56').value = 8;

  const s1 = wb.addWorksheet('1. Quality of MTRI');
  s1.getCell('B5').value = 'A. TIMELINE ACCURACY';
  s1.getCell('B6').value = 'No';
  s1.getCell('C6').value = 'INDIKATOR';
  // 3 Jan completed projects (so Jan productivity = 100%)
  ['Alternatif Sumpit Existing PT Karunia', 'Improvement Menu Teriyaki Pakai Minyak Wijen', 'Trial Wajan Teriyaki'].forEach(
    (title, idx) => {
      const r = 7 + idx;
      s1.getCell(r, 2).value = idx + 1;
      s1.getCell(r, 3).value = title;
      s1.getCell(r, 4).value = 'Yudi';
      s1.getCell(r, 5).value = 25;
      s1.getCell(r, 6).value = idx === 0 ? 'Januari' : '';
      s1.getCell(r, 7).value = 24;
      s1.getCell(r, 9).value = 1;
    }
  );
  // Empty December slots & partial row (empty Actual AND empty Indeks) that MUST be ignored!
  s1.getCell(10, 2).value = 4;
  s1.getCell(10, 3).value = '(Slot Project Desember 1)';
  s1.getCell(10, 4).value = 'Yudi';
  s1.getCell(10, 6).value = 'Desember';
  s1.getCell(11, 2).value = 5;
  s1.getCell(11, 3).value = 'Proyek Desember Belum Selesai';
  s1.getCell(11, 4).value = 'Yudi';
  s1.getCell(11, 5).value = 28;
  s1.getCell(11, 6).value = 'Desember';
  s1.getCell(11, 7).value = ''; // Empty actual
  s1.getCell(11, 9).value = ''; // Empty indeks

  // 1B Benefit includes a slight spelling variant on #2 AND an extra non-1A ghost row ("Support Project Quality")
  s1.getCell('B14').value = 'B. BENEFIT';
  s1.getCell('B15').value = 'No';
  s1.getCell('C15').value = 'INDIKATOR';
  s1.getCell(16, 2).value = 1;
  s1.getCell(16, 3).value = 'Alternatif Sumpit Existing PT Karunia';
  s1.getCell(16, 6).value = 'Januari';
  s1.getCell(16, 7).value = 'Accepted';
  s1.getCell(16, 9).value = 1;
  s1.getCell(17, 2).value = 2;
  s1.getCell(17, 3).value = 'Improvement Menu Teriyaki Pakai Minyak Wijen 50ml'; // Variant title!
  s1.getCell(17, 6).value = 'Januari';
  s1.getCell(17, 7).value = 'Accepted Variant';
  s1.getCell(17, 9).value = 1;
  s1.getCell(18, 2).value = 3;
  s1.getCell(18, 3).value = 'Trial Wajan Teriyaki';
  s1.getCell(18, 6).value = 'Januari';
  s1.getCell(18, 7).value = 'Accepted';
  s1.getCell(18, 9).value = 1;
  s1.getCell(19, 2).value = 4;
  s1.getCell(19, 3).value = 'Support Project Quality'; // Ghost row not in 1A -> must NOT invent project!
  s1.getCell(19, 6).value = 'Januari';
  s1.getCell(19, 7).value = 'Support only';
  s1.getCell(19, 9).value = 1;

  // 1C Sensory
  s1.getCell('B22').value = 'C. SENSORY TEST LEVEL';
  s1.getCell('B23').value = 'No';
  s1.getCell('C23').value = 'INDIKATOR';
  ['Alternatif Sumpit Existing PT Karunia', 'Improvement Menu Teriyaki Pakai Minyak Wijen', 'Trial Wajan Teriyaki'].forEach(
    (title, idx) => {
      s1.getCell(24 + idx, 2).value = idx + 1;
      s1.getCell(24 + idx, 3).value = title;
      s1.getCell(24 + idx, 6).value = 'Januari';
      s1.getCell(24 + idx, 7).value = 'Pass';
      s1.getCell(24 + idx, 9).value = 1;
    }
  );

  // 1D Speed (actual Excel serial 39 & 5 with date format!)
  s1.getCell('B29').value = 'D. SPEED';
  s1.getCell('B30').value = 'No';
  s1.getCell('C30').value = 'INDIKATOR';
  ['Alternatif Sumpit Existing PT Karunia', 'Improvement Menu Teriyaki Pakai Minyak Wijen', 'Trial Wajan Teriyaki'].forEach(
    (title, idx) => {
      const r = 31 + idx;
      s1.getCell(r, 2).value = idx + 1;
      s1.getCell(r, 3).value = title;
      s1.getCell(r, 6).value = 'Januari';
      if (idx === 0) {
        s1.getCell(r, 5).value = 39;
        s1.getCell(r, 5).numFmt = 'yyyy-mm-dd';
        s1.getCell(r, 7).value = 5;
        s1.getCell(r, 7).numFmt = 'yyyy-mm-dd';
      } else {
        s1.getCell(r, 5).value = 20;
        s1.getCell(r, 7).value = 15;
      }
      s1.getCell(r, 9).value = 1;
    }
  );

  // Sheet 2: Kaizen & SLA in Jan and Dec
  const s2 = wb.addWorksheet('2. Productivity & Imp. Level');
  s2.getCell('B5').value = 'B. IMPROVEMENT LEVEL';
  s2.getCell('B6').value = 'No';
  s2.getCell('B7').value = 1;
  s2.getCell('C7').value = 'Kaizen Jan';
  s2.getCell('E7').value = 'Januari';
  s2.getCell('B8').value = 2;
  s2.getCell('C8').value = 'Kaizen Dec';
  s2.getCell('E8').value = 'Desember';
  s2.getCell('B11').value = 'C. SLA';
  s2.getCell('B12').value = 'No';
  s2.getCell('B13').value = 1;
  s2.getCell('C13').value = 'SLA Jan';
  s2.getCell('E13').value = 'Januari';
  s2.getCell('B14').value = 2;
  s2.getCell('C14').value = 'SLA Dec';
  s2.getCell('E14').value = 'Desember';

  // Sheet 3: 3A includes "d. Trial Produk" AND a stage whose actual > target BUT Excel official Indeks = 1!
  const s3 = wb.addWorksheet('3. Maintaining MTRI System Std.');
  s3.getCell('B4').value = 'A. SISTEM COMPLIANCE';
  s3.getCell('B5').value = 'No';
  s3.getCell('B6').value = 1;
  s3.getCell('C6').value = 'Alternatif Sumpit Existing PT Karunia';
  s3.getCell('C7').value = 'd. Trial Produk';
  s3.getCell('E7').value = 'Januari';
  s3.getCell('F7').value = 10;
  s3.getCell('G7').value = 18; // Actual day 18 > Target day 10, YET Excel official Indeks = 1!
  s3.getCell('I7').value = 1;
  s3.getCell('B8').value = 2;
  s3.getCell('C8').value = 'Improvement Menu Teriyaki Pakai Minyak Wijen';
  s3.getCell('C9').value = 'd. Trial Produk';
  s3.getCell('E9').value = 'Januari';
  s3.getCell('F9').value = 12;
  s3.getCell('G9').value = 12;
  s3.getCell('I9').value = 1;
  s3.getCell('B10').value = 3;
  s3.getCell('C10').value = 'Trial Wajan Teriyaki';
  s3.getCell('C11').value = 'd. Trial Produk';
  s3.getCell('E11').value = 'Januari';
  s3.getCell('F11').value = 15;
  s3.getCell('G11').value = 15;
  s3.getCell('I11').value = 1;

  // 3B Basic Principle
  s3.getCell('B14').value = 'B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE';
  s3.getCell('B15').value = 'No';
  s3.getCell('B16').value = 1;
  s3.getCell('C16').value = 'Alternatif Sumpit Existing PT Karunia';
  s3.getCell('C17').value = 'LHP Sumpit';
  s3.getCell('E17').value = 'Januari';
  s3.getCell('G17').value = 0;

  // 3C Documentation Q1 = 100%
  s3.getCell('B20').value = 'C. DOCUMENTATION & FILLING';
  s3.getCell('B21').value = 'No';
  s3.getCell('B22').value = 1;
  s3.getCell('E22').value = 'JAN - MAR';
  s3.getCell('G22').value = 1;

  // Sheet 4: Cost Trial with fractional material rows (7,994,121.6 + 7,994,122.2 = 15,988,243.8 -> rounds to 15,988,244, NOT 15,988,245!)
  const sCost = wb.addWorksheet('Cost Trial');
  sCost.getCell('A2').value = 'COSTING LAB TRIAL DAN PROD TRIAL JANUARI 2026';
  sCost.getCell('A4').value = '1. Alternatif Sumpit Existing PT Karunia';
  sCost.getCell('A5').value = 'No.';
  sCost.getCell('B5').value = 'Bahan Baku';
  sCost.getCell('A6').value = 1;
  sCost.getCell('B6').value = 'Bahan A';
  sCost.getCell('C6').value = 1;
  sCost.getCell('D6').value = 'Lot';
  sCost.getCell('E6').value = 7994121.6;
  sCost.getCell('F6').value = 7994121.6;
  sCost.getCell('A7').value = 2;
  sCost.getCell('B7').value = 'Bahan B';
  sCost.getCell('C7').value = 1;
  sCost.getCell('D7').value = 'Lot';
  sCost.getCell('E7').value = 7994122.2;
  sCost.getCell('F7').value = 7994122.2;
  sCost.getCell('A8').value = 'Total';
  sCost.getCell('F8').value = 15988243.8;

  const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const parsed = await parseIPPWorkbook(buf, {
    fileName: 'IPP_YUDI_TRI_WICAKSONO_SR_STAFF_JAN-NOV_2026.xlsx',
    teamUsers: USER_ACCOUNTS,
  });

  // 1. Exact 3 projects (no Jan ghost "Support Project Quality", no May/variant duplicate, no empty Dec rows!)
  assert.equal(parsed.projects.length, 3);
  assert.equal(parsed.projects.some((p) => /support project quality/i.test(p.namaProject)), false);
  assert.equal(parsed.projects.some((p) => p.ippMonth === '2026-12'), false);

  // 2. Variant title in 1B linked cleanly to #2 master 1A project
  const teriyaki = parsed.projects.find((p) => /teriyaki/i.test(p.namaProject))!;
  assert.equal(teriyaki.benefitResult, 'Accepted Variant');

  // 3. 1D Speed serial 39 & 5 decoded accurately
  const sumpit = parsed.projects.find((p) => /sumpit/i.test(p.namaProject))!;
  assert.equal(sumpit.ippSpeedStdDays, 39);
  assert.equal(sumpit.ippSpeedActualDays, 5);

  // 4. "d. Trial Produk" mapped to stage 3 AND official Excel Indeks=1 honored!
  assert.equal(sumpit.ippComplianceStageIndices?.[3], 1);
  assert.equal(getProjectKPI(sumpit).comp, 100);

  // 5. Fractional Cost Trial preserved before total rounding -> exact 15,988,244 (not 15,988,245)
  assert.equal(parsed.costTrialTotalParsed, 15988244);

  // 6. Jan = 80.00 and Dec = 8.00 (0 projects, Kaizen 4.00 + SLA 4.00)
  const manualKPIs: Record<string, EmployeeSupportData> = { YUDI: {} };
  MONTHS.forEach((m) => {
    manualKPIs.YUDI[getSupportMonthKey('2026', m)] = parsed.months[m];
  });
  const cum = buildCumulativeMonthlyKPI(parsed.projects, 'YUDI', manualKPIs, '2026');
  assert.equal(cum.Jan.totalScoreExact, 80);
  assert.equal(cum.Dec.totalScoreExact, 8);
});

