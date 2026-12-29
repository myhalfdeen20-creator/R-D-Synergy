import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { USER_ACCOUNTS, getUserByPicKey } from './auth/users';
import {
  EmployeeSupportData,
  MonthData,
  NplCostTrialForm,
  Project,
} from './types';
import { MONTHS, getSupportMonthKey, normalizeProject } from './utils';
import {
  NPL_COMPLIANCE_STAGES,
  NPL_STAFF_INDICATOR_SPECS,
  buildNplStaffMonthlyKPI,
  computeCostTrialFormTotal,
  isNplStaffUser,
} from './nplStaffKpi';
import { buildNplStaffIPPWorkbook } from './ippNplStaffExport';
import { parseNplStaffIPPWorkbook } from './ippNplStaffImport';
import { detectIPPWorkbookFormat } from './ippSectionHeadImport';

function makeEmptyMonth(): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
  };
}

function makeNplClosedProject(
  id: string,
  pic: string,
  monthNum: number,
  name: string,
  overrides: Partial<Project> = {}
): Project {
  const ym = `2026-${String(monthNum).padStart(2, '0')}`;
  return normalizeProject({
    id,
    kodeProject: `NPL26-${id}`,
    namaProject: name,
    pic,
    section: 'NPL',
    kategori: 'Medium',
    requestBy: 'MKT',
    status: 'Completed',
    progress: 100,
    year: '2026',
    ippMonth: ym,
    initialTargetDate: `${ym}-20`,
    targetPenyelesaian: `${ym}-20`,
    actualCloseDate: `${ym}-18`,
    delayDays: 0,
    notes: '',
    steps: [],
    nplMeta: {
      projectType: 'Main Project',
      timelineTargetDate: `${ym}-20`,
      timelineActualDate: `${ym}-18`,
      timelineIndex: 1,
      complianceStages: NPL_COMPLIANCE_STAGES.slice(0, 4).map((stageName) => ({
        stageName,
        targetDate: `${ym}-15`,
        actualDate: `${ym}-14`,
        index: 1,
      })),
    },
    ...overrides,
  });
}

function collectAllFormulas(wb: ExcelJS.Workbook): string[] {
  const formulas: string[] = [];
  wb.worksheets.forEach((ws) => {
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        const val = cell.value;
        if (val && typeof val === 'object' && 'formula' in val && typeof val.formula === 'string') {
          formulas.push(val.formula);
        }
      });
    });
  });
  return formulas;
}

test('NPL Sr. Staff scope covers ESA, JAFAR, and FIFI while keeping RINI as Section Head', () => {
  const esa = getUserByPicKey('ESA', USER_ACCOUNTS);
  const jafar = getUserByPicKey('JAFAR', USER_ACCOUNTS);
  const fifi = getUserByPicKey('FIFI', USER_ACCOUNTS);
  const rini = getUserByPicKey('RINI', USER_ACCOUNTS);
  const yudi = getUserByPicKey('YUDI', USER_ACCOUNTS);
  const gerry = getUserByPicKey('GERRY', USER_ACCOUNTS);

  assert.ok(esa);
  assert.equal(esa.fullName, 'Esa Laelani Ismayanti');
  assert.equal(esa.nik, '2240794');
  assert.equal(isNplStaffUser(esa), true);

  assert.ok(jafar);
  assert.equal(jafar.fullName, 'Jafar Efendi');
  assert.equal(jafar.nik, '2140720');
  assert.equal(isNplStaffUser(jafar), true);

  assert.ok(fifi);
  assert.equal(isNplStaffUser(fifi), true);

  assert.ok(rini);
  assert.equal(rini.role, 'Section Head');
  assert.equal(isNplStaffUser(rini), false);

  assert.equal(isNplStaffUser(yudi), false);
  assert.equal(isNplStaffUser(gerry), false);

  const weightSum = NPL_STAFF_INDICATOR_SPECS.reduce((sum, s) => sum + s.weightPct, 0);
  assert.equal(NPL_STAFF_INDICATOR_SPECS.length, 11);
  assert.ok(Math.abs(weightSum - 100) < 1e-6);
});

test('NPL Sr. Staff KPI engine handles Esa/Jafar scoring, Dec blank input slots (Kaizen/SLA/Sensory), and Cost Trial dynamic SUM > 16 rows', async () => {
  const esa = getUserByPicKey('ESA', USER_ACCOUNTS)!;

  // Create closed projects across Jan..Dec (including 1 delayed project in Feb -> timelineAccuracy 0)
  const projects: Project[] = [];
  for (let m = 1; m <= 12; m++) {
    const ym = `2026-${String(m).padStart(2, '0')}`;
    const isFeb = m === 2;
    projects.push(
      makeNplClosedProject(`e-${m}`, 'ESA', m, `NPL Menu ${MONTHS[m - 1]}`, {
        actualCloseDate: isFeb ? '2026-02-26' : `${ym}-18`,
        delayDays: isFeb ? 6 : 0,
        nplMeta: {
          projectType: 'Main Project',
          timelineTargetDate: `${ym}-20`,
          timelineActualDate: isFeb ? '2026-02-26' : `${ym}-18`,
          timelineIndex: isFeb ? 0 : 1,
          complianceStages: NPL_COMPLIANCE_STAGES.slice(0, 3).map((stageName) => ({
            stageName,
            targetDate: `${ym}-15`,
            actualDate: `${ym}-14`,
            index: 1,
          })),
        },
      })
    );
  }

  // Cost Trial form with 20 rows (exceeds legacy 16-row bug!) summing to exactly 1,423,809
  const twentyRows = Array.from({ length: 20 }, (_, i) => ({
    id: `act-${i + 1}`,
    activity: `Trial Bahan #${i + 1}`,
    date: `2026-01-${String((i % 25) + 1).padStart(2, '0')}`,
    cost: i === 19 ? 93809 : 70000, // 19 * 70,000 + 93,809 = 1,423,809
  }));
  const bigCostForm: NplCostTrialForm = {
    id: 'ct-esa-1',
    formType: 'main',
    projectName: 'NPL Menu Jan',
    targetFinish: '2026-01-20',
    pic: 'ESA',
    rows: twentyRows,
  };
  assert.equal(computeCostTrialFormTotal(bigCostForm), 1423809);

  const manualKPIs: Record<string, EmployeeSupportData> = { ESA: {} };
  MONTHS.forEach((m, idx) => {
    const isDec = idx === 11;
    const md = makeEmptyMonth();
    md.kaizenEntries = isDec
      ? [] // December blank slot for Kaizen!
      : [{ id: `kz-${m}`, desc: `Improvement NPL ${m}`, impact: 'Efisiensi' }];
    md.slaEntries = isDec
      ? [] // December blank slot for SLA!
      : [{ id: `sla-${m}`, desc: `Support SLA NPL ${m}` }];
    md.nplStaff = {
      workingDays: 20, // 1 closed project / 20 working days = 5.0% >= 5% target!
      kaizenBlankSlot: isDec,
      slaBlankSlot: isDec,
      sensoryBlankSlot: isDec,
      recommendations: [
        {
          id: `rec-${m}`,
          indicator: `Rekomendasi RM ${m}`,
          note: 'Approved',
        },
      ],
      sensoryTests: isDec
        ? [] // December blank slot for Sensory!
        : [
            {
              id: `sens-${m}`,
              testName: `NPL Menu ${m}`,
              methodStandard: 'Hedonik',
              methodActual: 'Hedonik',
              attributeStandard: 'Sesuai',
              attributeActual: 'Sesuai',
            },
          ],
      reportDocs: [
        {
          id: `rep-${m}`,
          documentName: `LHP NPL ${m}`,
          maxRevisions: 2,
          revisions: 1,
        },
      ],
      complainCount: 0,
      docAudits:
        idx % 2 === 0
          ? [
              {
                id: `aud-${m}`,
                period: (['Jan-Feb', 'Mar-Apr', 'Mei-Jun', 'Jul-Ags', 'Sep-Okt', 'Nov-Des'] as const)[
                  Math.floor(idx / 2)
                ],
                auditName: `Audit NPL ${m}`,
                targetPct: 100,
                actualPct: 100,
              },
            ]
          : [],
      launchEntries:
        idx === 0
          ? [
              {
                id: 'launch-1',
                menuName: 'Bento Special 2026',
                launchDate: '2026-01-25',
                note: 'Nasional',
              },
            ]
          : [],
      costTrialForms: idx === 0 ? [bigCostForm] : [],
    };
    manualKPIs.ESA[getSupportMonthKey('2026', m)] = md;
  });

  const kpi = buildNplStaffMonthlyKPI(projects, 'ESA', manualKPIs, '2026');

  // Jan: all 11 goals at 100% -> 80.00 pts
  assert.equal(Number(kpi.Jan.goalsTotal.toFixed(2)), 80.0);
  // Feb: timelineAccuracy (20% * 0.8 = 16 pts) drops to 50% cumulative -> 72.00 pts
  assert.equal(kpi.Feb.timelineAccuracy.ytdPct, 50);
  assert.equal(Number(kpi.Feb.goalsTotal.toFixed(2)), 72.0);
  // Dec: Kaizen, SLA, Sensory are blank slots -> null (excluded from Dec total!)
  assert.equal(kpi.Dec.kaizen.ytdPct, null);
  assert.equal(kpi.Dec.sla.ytdPct, null);
  assert.equal(kpi.Dec.sensoryQuality.ytdPct, null);
  assert.ok(kpi.Dec.goalsTotal < 70, 'Dec total excludes blank Kaizen/SLA/Sensory slots');

  // Export 7-sheet Lampiran B workbook
  const wb = await buildNplStaffIPPWorkbook({
    projects,
    manualKPIs,
    picKey: 'ESA',
    year: '2026',
    upToMonth: 12,
    employee: esa,
    sectionHeadName: 'Rini Hapsari',
    managerName: 'Dyah Tantri Fridahni',
  });

  const visibleNames = wb.worksheets
    .filter((ws) => ws.state !== 'hidden' && ws.state !== 'veryHidden')
    .map((ws) => ws.name);
  assert.deepEqual(visibleNames, [
    'Scorecard',
    '1. NPL Dev Project',
    '2. NPL Dev Operation',
    '3. Sensory & Report',
    '4. Maintaining NPL System Std.',
    'NPL Launch',
    'Cost Trial',
  ]);

  // Verify unified Clean Blue visual styling: Tab 1 #8EB4E3 header + Arial typography
  const wsTab1 = wb.getWorksheet('1. NPL Dev Project')!;
  const tab1TitleFont = wsTab1.getCell('B1').font;
  assert.equal(tab1TitleFont?.name, 'Arial');
  assert.equal(tab1TitleFont?.size, 10.5);
  let foundCleanBlueHeaderTab1 = false;
  wsTab1.eachRow((row) => {
    const fill = row.getCell(2).fill as { fgColor?: { argb?: string } } | undefined;
    if (fill?.fgColor?.argb === 'FF8EB4E3') foundCleanBlueHeaderTab1 = true;
  });
  assert.equal(foundCleanBlueHeaderTab1, true, 'Tab 1 headers must use unified Clean Blue #8EB4E3 fill');

  // Verify Cost Trial sheet uses unified Arial 9.5pt and sums ALL 20 rows dynamically to 1,423,809!
  const wsCost = wb.getWorksheet('Cost Trial')!;
  let foundDynamicSum1423809 = false;
  wsCost.eachRow((row) => {
    row.eachCell((cell) => {
      const v = cell.value as { formula?: string; result?: unknown } | null;
      if (v && typeof v === 'object' && typeof v.formula === 'string' && v.formula.startsWith('SUM(')) {
        if (v.result === 1423809) {
          foundDynamicSum1423809 = true;
          assert.equal(cell.font?.name, 'Arial');
          assert.equal(cell.font?.size, 9.5);
        }
      }
    });
  });
  assert.equal(foundDynamicSum1423809, true, 'Cost Trial SUM formula must cover all 20 rows (= 1,423,809)');

  // Zero Excel error tokens in formulas
  const formulas = collectAllFormulas(wb);
  assert.ok(formulas.length > 80, 'Expected live Excel formulas across 7 NPL Staff sheets');
  assert.ok(
    formulas.every((f) => !/(#REF!|#DIV\/0!|#NAME\?|#VALUE!)/.test(f)),
    'NPL formulas must contain zero Excel error tokens'
  );

  // Detect format & lossless Export -> Import round-trip!
  const rawBuf = await wb.xlsx.writeBuffer();
  const detected = await detectIPPWorkbookFormat(rawBuf as ArrayBuffer);
  assert.equal(detected, 'npl-staff');

  const parsed = await parseNplStaffIPPWorkbook(rawBuf as ArrayBuffer, {
    fileName: 'IPP_2240794_-_ESA_LAELANI_ISMAYANTI__JAN_-_DES_2026__SR_STAFF_NPL.xlsx',
    teamUsers: USER_ACCOUNTS,
  });

  assert.equal(parsed.format, 'npl-staff');
  assert.equal(parsed.metadata.detectedPicKey, 'ESA');
  assert.equal(parsed.metadata.detectedNik, '2240794');
  assert.equal(parsed.projects.length, 12);
  assert.equal(parsed.kaizenCount, 11);
  assert.equal(parsed.slaCount, 11);
  assert.equal(parsed.sensoryTestCount, 11);
  assert.equal(parsed.launchCount, 1);
  assert.equal(parsed.costTrialFormCount, 1);
  assert.equal(parsed.costTrialTotalRp, 1423809);
  // December blank slots stay empty after re-import
  assert.equal(parsed.months.Dec.kaizenEntries.length, 0);
  assert.equal(parsed.months.Dec.slaEntries.length, 0);
  assert.equal(parsed.months.Dec.nplStaff?.sensoryTests?.length || 0, 0);
});
