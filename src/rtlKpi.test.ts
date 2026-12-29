import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { USER_ACCOUNTS, getUserByPicKey } from './auth/users';
import { EmployeeSupportData, MonthData, Project, UserAccount } from './types';
import { MONTHS, getSupportMonthKey, normalizeProject } from './utils';
import {
  RTL_REPORT_DOC_TYPES,
  RTL_SOP_STAGES,
  RTL_STAFF_INDICATOR_SPECS,
  buildRtlStaffMonthlyKPI,
  evaluateRtlTimelineIndex,
  isRtlStaffUser,
} from './rtlStaffKpi';
import {
  RTL_SH_ALIGNMENT_DEFAULT_INDICATORS,
  RTL_SH_INDICATOR_SPECS,
  buildRtlSectionHeadMonthlyKPI,
  evaluateRtlProjectCostIndex,
  isRtlSectionHeadUser,
  selectRtlSectionHeadProjects,
} from './rtlSectionHeadKpi';
import { buildRtlStaffIPPWorkbook } from './ippRtlStaffExport';
import { buildRtlSectionHeadIPPWorkbook } from './ippRtlSectionHeadExport';
import { parseRtlSectionHeadIPPWorkbook, parseRtlStaffIPPWorkbook } from './ippRtlImport';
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

function makeRtlClosedProject(
  id: string,
  seqNo: number,
  monthNum: number,
  overrides: Partial<Project> = {}
): Project {
  const ym = `2026-${String(monthNum).padStart(2, '0')}`;
  const defaultTarget = `${ym}-20`;
  const defaultClosed = `${ym}-18`;
  return normalizeProject({
    id,
    kodeProject: `RTL26-${seqNo}`,
    namaProject: `RTL Project #${seqNo} (${ym})`,
    pic: 'GERRY',
    section: 'RTL',
    kategori: 'Medium',
    requestBy: 'RTL',
    progress: 100,
    status: 'Completed',
    year: '2026',
    ippMonth: ym,
    initialTargetDate: defaultTarget,
    targetPenyelesaian: defaultTarget,
    completedDate: defaultClosed,
    delayDays: 0,
    notes: '',
    steps: [],
    rtlMeta: {
      ippSeqNo: seqNo,
      rtlStatus: 'CLOSED',
      actualClosedDate: defaultClosed,
      formQualityStandard: '80',
      formQualityActual: '85',
      formQualityIndex: 1,
      formRepStandard: 3,
      formRepActual: 2,
      formRepIndex: 1,
      sensoryMethodStandard: 'Hedonik',
      sensoryMethodActual: 'Hedonik',
      sensoryMethodIndex: 1,
      sensoryAttrStandard: 'Sesuai Parameter',
      sensoryAttrActual: 'Sesuai Parameter',
      sensoryAttrIndex: 1,
      sensoryRepStandard: 1,
      sensoryRepActual: 1,
      sensoryRepIndex: 1,
      sopStages: RTL_SOP_STAGES.slice(0, 3).map((stageName) => ({
        stageName,
        targetDate: defaultTarget,
        actualDate: defaultClosed,
        index: 1,
      })),
      reportDocs: [
        { docType: 'LHP', revisions: 1, index: 1 },
        { docType: 'Surat Informasi', revisions: 0, index: 1 },
      ],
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

test('RTL user profiles have exact NIKs and auto-route without colliding with MTPP or IMP', () => {
  const gerry = getUserByPicKey('GERRY', USER_ACCOUNTS);
  const rifky = getUserByPicKey('RIFKY', USER_ACCOUNTS);
  const melia = getUserByPicKey('MELIA', USER_ACCOUNTS);
  const yudi = getUserByPicKey('YUDI', USER_ACCOUNTS);
  const naufal = getUserByPicKey('NAUFAL', USER_ACCOUNTS);
  const rubi = getUserByPicKey('RUBI', USER_ACCOUNTS);

  assert.ok(gerry);
  assert.equal(gerry.fullName, 'Gerry Sandy Yudita');
  assert.equal(gerry.nik, '2230995');
  assert.equal(gerry.title, 'RTL Sr. Staff');

  assert.ok(rifky);
  assert.equal(rifky.fullName, 'Rifky Dwi Ananda');
  assert.equal(rifky.nik, '2221091');
  assert.equal(rifky.role, 'Section Head');
  assert.equal(rifky.section, 'RTL');

  assert.equal(isRtlStaffUser(gerry), true);
  assert.equal(isRtlSectionHeadUser(gerry), false);

  assert.equal(isRtlSectionHeadUser(rifky), true);
  assert.equal(isRtlStaffUser(rifky), false);

  // Any future RTL staff/SH auto-routes too
  const newRtlStaff: UserAccount = {
    id: 'rtl-new-staff',
    username: 'budi',
    fullName: 'Budi RTL',
    picKey: 'BUDI',
    role: 'PIC / Staff',
    section: 'RTL',
    title: 'RTL Staff',
    initials: 'BR',
  };
  assert.equal(isRtlStaffUser(newRtlStaff), true);

  // Zero collision with MTPP & IMP users
  [melia, yudi, naufal, rubi].forEach((u) => {
    assert.equal(isRtlStaffUser(u), false);
    assert.equal(isRtlSectionHeadUser(u), false);
  });
});

test('RTL Sr. Staff indicator weights sum to 100% (80 pts) and SH RTL weights sum to 100% (80 pts)', () => {
  const staffWeightSum = RTL_STAFF_INDICATOR_SPECS.reduce((s, i) => s + i.weightPct, 0);
  const staffMaxPts = RTL_STAFF_INDICATOR_SPECS.reduce((s, i) => s + i.maxPoints, 0);
  assert.equal(RTL_STAFF_INDICATOR_SPECS.length, 11);
  assert.ok(Math.abs(staffWeightSum - 100) < 1e-6);
  assert.ok(Math.abs(staffMaxPts - 80) < 1e-6);

  const shWeightSum = RTL_SH_INDICATOR_SPECS.reduce((s, i) => s + i.weightPct, 0);
  const shMaxPts = RTL_SH_INDICATOR_SPECS.reduce((s, i) => s + i.maxPoints, 0);
  assert.equal(RTL_SH_INDICATOR_SPECS.length, 12);
  assert.ok(Math.abs(shWeightSum - 100) < 1e-6);
  assert.ok(Math.abs(shMaxPts - 80) < 1e-6);
});

test('RTL Sr. Staff KPI engine enforces July 0-closed rule, [EKSTERNAL] exemption, Target Perubahan, Q3-Q4 blank audit, and SLA carry-forward', () => {
  // Build closed projects in Jan..Jun and Aug..Dec (skipping Jul = month 7 -> 0 closed!)
  const projects: Project[] = [];
  let seq = 1;
  for (let m = 1; m <= 12; m++) {
    if (m === 7) continue; // July intentionally has 0 closed projects
    const p = makeRtlClosedProject(`p-${m}`, seq++, m);
    if (m === 2) {
      // Test Target Perubahan override: Target Awal passed, but closed before Target Perubahan -> index 1
      p.initialTargetDate = '2026-02-10';
      p.targetPenyelesaian = '2026-02-25';
      p.completedDate = '2026-02-22';
      p.rtlMeta = {
        ...p.rtlMeta,
        revisedTargetDate: '2026-02-25',
        actualClosedDate: '2026-02-22',
        timelineIndex: undefined,
      };
    }
    if (m === 3) {
      // Test [EKSTERNAL] exemption: closed AFTER targetAcuan, still index 1!
      p.initialTargetDate = '2026-03-10';
      p.targetPenyelesaian = '2026-03-10';
      p.completedDate = '2026-03-28';
      p.delayDays = 18;
      p.notes = '[EKSTERNAL] Menunggu hasil lab eksternal';
      p.rtlMeta = {
        ...p.rtlMeta,
        actualClosedDate: '2026-03-28',
        timelineNote: '[EKSTERNAL] Menunggu hasil lab eksternal',
        timelineIndex: undefined,
      };
    }
    if (m === 4) {
      // Test genuine internal delay (no [EKSTERNAL]) -> index 0
      p.initialTargetDate = '2026-04-10';
      p.targetPenyelesaian = '2026-04-10';
      p.completedDate = '2026-04-20';
      p.delayDays = 10;
      p.rtlMeta = {
        ...p.rtlMeta,
        actualClosedDate: '2026-04-20',
        timelineNote: 'Revisi formula internal',
        timelineIndex: undefined,
      };
    }
    projects.push(p);
  }

  // Verify direct timeline evaluator
  assert.equal(evaluateRtlTimelineIndex(projects[1]).index, 1); // Feb revised target
  assert.equal(evaluateRtlTimelineIndex(projects[2]).index, 1); // Mar [EKSTERNAL]
  assert.equal(evaluateRtlTimelineIndex(projects[2]).isExternal, true);
  assert.equal(evaluateRtlTimelineIndex(projects[3]).index, 0); // Apr genuine delay

  const manualKPIs: Record<string, EmployeeSupportData> = {
    GERRY: {},
  };
  MONTHS.forEach((m, idx) => {
    const md = makeEmptyMonth();
    md.rtlStaff = {
      zeroClosedProjectMonth: idx === 6, // Jul
      kaizenActualOverride: idx < 6 ? 1 : null,
      slaActivities:
        idx === 0 || idx === 1
          ? [{ id: `s-${m}`, activity: 'Support QC', standard: 1, actual: 1 }]
          : [],
      slaNoRequestCarryForward: idx === 2, // Mar carries forward SLA from Jan-Feb (100%)
      auditEntry:
        idx === 0
          ? { quarter: 'Q1', auditedProject: 'Audit Q1', actual: 1 }
          : idx === 3
          ? { quarter: 'Q2', auditedProject: 'Audit Q2', actual: 1 }
          : null,
    };
    manualKPIs.GERRY[getSupportMonthKey('2026', m)] = md;
  });

  const kpi = buildRtlStaffMonthlyKPI(projects, 'GERRY', manualKPIs, '2026');

  // Jun (6/6 months closed) -> 100% productivity
  assert.equal(kpi.Jun.productivity.actualPct, 100);
  // Jul (0 closed projects) -> ONLY 2A Productivity pushes 0% (6/7 = 85.7143%);
  // Project-based metrics (1a..1d, 3a, 3b1, 3b2) push null & carry forward YTD (100% for 1a & 3a)!
  assert.equal(kpi.Jul.isZeroClosedMonth, true);
  assert.equal(kpi.Jul.productivity.monthlyPct, 0);
  assert.ok(Math.abs((kpi.Jul.productivity.actualPct ?? 0) - (600 / 7)) < 0.01);
  assert.equal(kpi.Jul.formQuality.monthlyPct, null);
  assert.equal(kpi.Jul.formQuality.actualPct, 100);
  assert.equal(kpi.Jul.sistemCompliance.monthlyPct, null);
  assert.equal(kpi.Jul.sistemCompliance.actualPct, 100);

  // Dec (11/12 months closed, Jul was 0%) -> cumulative 11/12 = 91.6667%
  assert.ok(Math.abs((kpi.Dec.productivity.actualPct ?? 0) - (1100 / 12)) < 0.01);

  // 3B1 Timeline Accuracy: Jan=100, Feb=100, Mar=100, Apr=0 -> Apr cumulative = 75%
  assert.equal(kpi.Mar.timelineAccuracy.actualPct, 100);
  assert.equal(kpi.Apr.timelineAccuracy.monthlyPct, 0);
  assert.equal(kpi.Apr.timelineAccuracy.actualPct, 75);

  // 2C SLA: Mar has carry-forward -> retains 100%; Apr has no request & no carry-forward -> null
  assert.equal(kpi.Mar.sla.actualPct, 100);
  assert.equal(kpi.Apr.sla.actualPct, null);

  // 3C Audit: Q1 & Q2 = 100%, Q3 & Q4 = null (no fallback)
  assert.equal(kpi.Jun.documentation.actualPct, 100);
  assert.equal(kpi.Jul.documentation.actualPct, null);
  assert.equal(kpi.Oct.documentation.actualPct, null);
  assert.equal(kpi.Dec.documentation.value, null);
});

test('Section Head RTL KPI engine handles continuous Jan-Des cumulative, On-Going slots, [OVER APPROVED], budget=0 N/A, 2A disciplinary, 2B HC 1.5, 4 Culinary, 5 Alignment, and Sem 2 blanks', () => {
  const rifky = getUserByPicKey('RIFKY', USER_ACCOUNTS)!;

  const projects: Project[] = [];
  for (let m = 1; m <= 12; m++) {
    const p = makeRtlClosedProject(`sh-p-${m}`, m, m, {
      pic: m % 2 === 0 ? 'GERRY' : 'RIFKY',
    });
    if (m === 1) {
      // Normal under budget -> index 1
      p.rtlMeta = { ...p.rtlMeta, costBudgetRp: 500000, costActualRp: 450000, costIndex: undefined };
    } else if (m === 2) {
      // Over budget WITH [OVER APPROVED] -> index 1!
      p.rtlMeta = {
        ...p.rtlMeta,
        costBudgetRp: 500000,
        costActualRp: 650000,
        costNote: '[OVER APPROVED] Disetujui Manager R&D',
        costIndex: undefined,
      };
    } else if (m === 3) {
      // Vendor sample budget = 0 -> N/A (null)
      p.rtlMeta = {
        ...p.rtlMeta,
        costBudgetRp: 0,
        costActualRp: 0,
        costNote: 'Sampel Vendor Gratis',
        costIndex: undefined,
      };
    } else if (m === 4) {
      // Genuine over budget (no tag) -> index 0
      p.rtlMeta = {
        ...p.rtlMeta,
        costBudgetRp: 500000,
        costActualRp: 700000,
        costNote: 'Over trial berulang',
        costIndex: undefined,
      };
    }
    projects.push(p);
  }

  // Add 2 green dynamic On-Going slots (must NOT affect closed KPI score!)
  projects.push(
    normalizeProject({
      id: 'sh-og-1',
      kodeProject: 'RTL-OG-1',
      namaProject: 'Pengembangan Saus Baru On-Going 1',
      pic: 'GERRY',
      section: 'RTL',
      kategori: 'Medium',
      requestBy: 'RTL',
      progress: 50,
      status: 'On-Going',
      year: '2026',
      initialTargetDate: '2026-12-20',
      targetPenyelesaian: '2026-12-20',
      completedDate: '',
      delayDays: 0,
      notes: '',
      steps: [],
      rtlMeta: { ippSeqNo: 13, rtlStatus: 'ON GOING' },
    }),
    normalizeProject({
      id: 'sh-og-2',
      kodeProject: 'RTL-OG-2',
      namaProject: 'Pengembangan Saus Baru On-Going 2',
      pic: 'RIFKY',
      section: 'RTL',
      kategori: 'Medium',
      requestBy: 'RTL',
      progress: 50,
      status: 'On-Going',
      year: '2026',
      initialTargetDate: '2026-12-28',
      targetPenyelesaian: '2026-12-28',
      completedDate: '',
      delayDays: 0,
      notes: '',
      steps: [],
      rtlMeta: { ippSeqNo: 14, rtlStatus: 'ON GOING' },
    })
  );

  // Verify cost evaluator directly
  assert.equal(evaluateRtlProjectCostIndex(projects[0]).index, 1);
  assert.equal(evaluateRtlProjectCostIndex(projects[1]).index, 1);
  assert.equal(evaluateRtlProjectCostIndex(projects[1]).isOverApproved, true);
  assert.equal(evaluateRtlProjectCostIndex(projects[2]).index, null);
  assert.equal(evaluateRtlProjectCostIndex(projects[3]).index, 0);

  const selected = selectRtlSectionHeadProjects(projects, '2026', 12, { includeOnGoingSlots: true });
  assert.equal(selected.closedRows.length, 12);
  assert.equal(selected.onGoingRows.length, 2);

  const manualKPIs: Record<string, EmployeeSupportData> = {
    RIFKY: {},
  };
  MONTHS.forEach((m, idx) => {
    const md = makeEmptyMonth();
    const isSem1 = idx < 6;
    md.rtlSectionHead = {
      headcount: 1.5,
      projectCostBlankSlot: !isSem1,
      disciplinaryEntries: isSem1
        ? [
            { id: `d1-${m}`, employeeName: 'Rifky Dwi Ananda', lateCount: idx === 0 ? 2 : 3, absentCount: 0 },
            { id: `d2-${m}`, employeeName: 'Gerry Sandy Yudita', lateCount: 0, absentCount: 0 },
          ]
        : [],
      improvementActualOverride: isSem1 ? 1 : null,
      slaActivities:
        idx < 9
          ? [{ id: `sla-${m}`, pic: 'GERRY', activity: 'Support Pabrik', standard: 1, actual: 1 }]
          : [],
      auditEntry:
        idx === 0
          ? { quarter: 'Q1', auditedProject: 'Audit Q1 RTL', actual: 1 }
          : idx === 3
          ? { quarter: 'Q2', auditedProject: 'Audit Q2 RTL', actual: 1 }
          : null,
      culinaryEntry: isSem1
        ? { productSpec: `Menu Inovasi ${m}`, standard: 1, actual: 1 }
        : null,
      alignmentSubRows: isSem1
        ? RTL_SH_ALIGNMENT_DEFAULT_INDICATORS.map((ind, i) => ({
            id: `al-${m}-${i}`,
            indicator: ind,
            standard: 'Sesuai',
            actual: 'Sesuai',
            index: 1,
          }))
        : [],
    };
    manualKPIs.RIFKY[getSupportMonthKey('2026', m)] = md;
  });

  const kpi = buildRtlSectionHeadMonthlyKPI(projects, rifky, manualKPIs, '2026', USER_ACCOUNTS);

  // Verify continuous Jan-Des cumulative (NO July reset!)
  // Productivity: 1 closed / 1.5 HC = 0.6667 >= std 1/1.5 = 0.6667 -> 100% every month
  assert.equal(kpi.Jan.headcount, 1.5);
  assert.ok(Math.abs(kpi.Jan.stdProductivity - 1 / 1.5) < 1e-6);
  assert.equal(kpi.Jul.productivity.actualPct, 100);
  assert.equal(kpi.Dec.productivity.actualPct, 100);
  assert.equal(kpi.Dec.onGoingCount, 2);

  // 1B Cost: Jan=100, Feb=100 ([OVER APPROVED]), Mar=null (budget 0 N/A), Apr=0 -> Apr cum = (100+100+0)/3 = 66.67%
  assert.equal(kpi.Jan.projectCost.actualPct, 100);
  assert.equal(kpi.Feb.projectCost.actualPct, 100);
  assert.equal(kpi.Mar.projectCost.actualPct, null);
  assert.ok(Math.abs((kpi.Apr.projectCost.actualPct ?? 0) - 200 / 3) < 0.01);
  // Sem 2 cost blank slot -> null (no fallback)
  assert.equal(kpi.Jul.projectCost.actualPct, null);
  assert.equal(kpi.Dec.projectCost.value, null);

  // 2A Disciplinary: Jan has 4/4 (late=2<=2, abs=0, late=0, abs=0) -> 100%; Feb has 3/4 (late=3>2) -> 75% -> Feb cum = 87.5%
  assert.equal(kpi.Jan.disciplinary.actualPct, 100);
  assert.equal(kpi.Feb.disciplinary.monthlyPct, 75);
  assert.equal(kpi.Feb.disciplinary.actualPct, 87.5);
  assert.equal(kpi.Jul.disciplinary.actualPct, null);

  // Sem 2 blank slots: 2C, 3C Q3-Q4, 4 Culinary, 5 Alignment all null in Jul..Dec; 2D SLA null in Oct..Dec
  assert.equal(kpi.Jun.culinaryInnovation.actualPct, 100);
  assert.equal(kpi.Jul.culinaryInnovation.actualPct, null);
  assert.equal(kpi.Jun.alignment.actualPct, 100);
  assert.equal(kpi.Jul.alignment.actualPct, null);
  assert.equal(kpi.Jun.improvement.actualPct, 100);
  assert.equal(kpi.Jul.improvement.actualPct, null);
  assert.equal(kpi.Jun.documentation.actualPct, 100);
  assert.equal(kpi.Jul.documentation.actualPct, null);
  assert.equal(kpi.Sep.sla.actualPct, 100);
  assert.equal(kpi.Oct.sla.actualPct, null);
});

test('RTL Sr. Staff 5-sheet Clean Blue Excel export (#8EB4E3, Arial, Improvement tab, zero empty Dec slots) generates live formulas and round-trips cleanly', async () => {
  const gerry = getUserByPicKey('GERRY', USER_ACCOUNTS)!;
  const projects: Project[] = [
    makeRtlClosedProject('g-1', 1, 1, {
      namaProject: 'Trial Saus Keju Premium',
      rtlMeta: {
        ippSeqNo: 1,
        rtlStatus: 'CLOSED',
        actualClosedDate: '2026-01-18',
        formQualityStandard: '80',
        formQualityActual: '88',
        formQualityIndex: 1,
        formRepStandard: 3,
        formRepActual: 2,
        formRepIndex: 1,
        sensoryMethodStandard: 'Hedonik',
        sensoryMethodActual: 'Hedonik',
        sensoryMethodIndex: 1,
        sensoryAttrStandard: 'Sesuai Parameter',
        sensoryAttrActual: 'Sesuai Parameter',
        sensoryAttrIndex: 1,
        sensoryRepStandard: 1,
        sensoryRepActual: 1,
        sensoryRepIndex: 1,
        sopStages: RTL_SOP_STAGES.slice(0, 3).map((stageName) => ({
          stageName,
          targetDate: '2026-01-20',
          actualDate: '2026-01-18',
          index: 1,
        })),
        reportDocs: RTL_REPORT_DOC_TYPES.slice(0, 2).map((docType) => ({
          docType,
          revisions: 1,
          index: 1,
        })),
      },
    }),
    makeRtlClosedProject('g-2', 2, 8, {
      namaProject: 'Reformulasi Bolognese [Eksternal]',
      initialTargetDate: '2026-08-10',
      targetPenyelesaian: '2026-08-10',
      completedDate: '2026-08-22',
      delayDays: 0,
      notes: '[EKSTERNAL] Menunggu sample supplier',
      rtlMeta: {
        ippSeqNo: 2,
        rtlStatus: 'CLOSED',
        actualClosedDate: '2026-08-22',
        timelineNote: '[EKSTERNAL] Menunggu sample supplier',
        timelineIndex: 1,
        formQualityStandard: '80',
        formQualityActual: '82',
        formQualityIndex: 1,
        formRepStandard: 3,
        formRepActual: 1,
        formRepIndex: 1,
        sensoryMethodStandard: 'Hedonik',
        sensoryMethodActual: 'Hedonik',
        sensoryMethodIndex: 1,
        sensoryAttrStandard: 'Sesuai Parameter',
        sensoryAttrActual: 'Sesuai Parameter',
        sensoryAttrIndex: 1,
        sensoryRepStandard: 1,
        sensoryRepActual: 1,
        sensoryRepIndex: 1,
        sopStages: [
          {
            stageName: 'Product Knowledge',
            targetDate: '2026-08-05',
            actualDate: '2026-08-04',
            index: 1,
          },
        ],
        reportDocs: [{ docType: 'LHP', revisions: 0, index: 1 }],
      },
    }),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    GERRY: {},
  };
  MONTHS.forEach((m, idx) => {
    const md = makeEmptyMonth();
    md.rtlStaff = {
      zeroClosedProjectMonth: idx === 6, // July 0-closed
      kaizenActualOverride: idx === 0 ? 1 : null,
      slaActivities:
        idx === 0
          ? [{ id: 's1', date: '2026-01-12', pic: 'GERRY', activity: 'Support Panel QC', standard: 1, actual: 1 }]
          : [],
      slaNoRequestCarryForward: idx === 1,
      auditEntry:
        idx === 0 ? { quarter: 'Q1', auditedProject: 'Audit Q1 Gerry', actual: 1 } : null,
    };
    if (idx === 0) {
      md.kaizenEntries = [
        {
          id: 'k1',
          desc: 'Optimasi urutan trial lab',
          impact: '',
          date: '2026-01-15',
          contoh: 'Pengelompokan bahan sebelum penimbangan',
          tujuan: 'Mempercepat durasi trial sebesar 20%',
        },
      ];
    }
    manualKPIs.GERRY[getSupportMonthKey('2026', m)] = md;
  });

  const { workbook, filename } = await buildRtlStaffIPPWorkbook({
    projects,
    manualKPIs,
    picKey: 'GERRY',
    year: '2026',
    upToMonth: 12,
    employee: gerry,
    teamUsers: USER_ACCOUNTS,
  });

  assert.match(filename, /IPP_PR_RTL_Sr_Staff_2026_Gerry/i);
  const visibleNames = workbook.worksheets
    .filter((ws) => ws.state !== 'hidden' && ws.state !== 'veryHidden')
    .map((ws) => ws.name);
  assert.deepEqual(visibleNames, [
    'RTL-Sr Staff',
    '1_Formulation_Sensory',
    '2_Prod_Improv_SLA',
    '3_Maintaining_RTL_Std',
    'Improvement',
  ]);

  const formulas = collectAllFormulas(workbook);
  assert.ok(formulas.length > 50, 'Expected live Excel formulas across 5 RTL Staff sheets');
  assert.ok(
    formulas.some((f) => f.includes('3_Maintaining_RTL_Std')),
    'Expected Direct Link formulas referencing 3_Maintaining_RTL_Std'
  );
  assert.ok(
    formulas.some((f) => f.includes('[EKSTERNAL]')),
    'Expected [EKSTERNAL] live formula rule in 3B1 Timeline Accuracy'
  );
  assert.ok(
    formulas.every((f) => !/(#REF!|#DIV\/0!|#NAME\?|#VALUE!)/.test(f)),
    'Formulas must contain zero Excel error tokens'
  );

  // Verify unified Clean Blue visual styling: #8EB4E3 Scorecard & detail headers, Arial font, dark slate header text, col widths A=3..N=46
  const wsStaffScore = workbook.getWorksheet('RTL-Sr Staff')!;
  const staffJanFill = wsStaffScore.getCell('I9').fill as { fgColor?: { argb?: string } } | undefined;
  const staffJulFill = wsStaffScore.getCell('AA9').fill as { fgColor?: { argb?: string } } | undefined;
  assert.equal(staffJanFill?.fgColor?.argb, 'FF8EB4E3', 'RTL Staff Jan header must use unified Clean Blue #8EB4E3');
  assert.equal(staffJulFill?.fgColor?.argb, 'FF8EB4E3', 'RTL Staff Jul header must use unified Clean Blue #8EB4E3');
  assert.equal(wsStaffScore.getCell('I9').font?.name, 'Arial');
  assert.equal(wsStaffScore.getCell('I9').font?.color?.argb, 'FF0F172A');

  const wsForm = workbook.getWorksheet('1_Formulation_Sensory')!;
  const expectedWidths = [3, 10, 6, 34, 48, 34, 22, 13, 22, 12, 10, 18, 18, 46];
  expectedWidths.forEach((w, idx) => {
    assert.equal(wsForm.getColumn(idx + 1).width, w, `Detail col ${idx + 1} width must be ${w}`);
  });
  let foundCleanBlueDetailHeader = false;
  let foundOnGoingPlaceholder = false;
  wsForm.eachRow((row) => {
    const fill = row.getCell(3).fill as { fgColor?: { argb?: string } } | undefined;
    if (fill?.fgColor?.argb === 'FF8EB4E3') foundCleanBlueDetailHeader = true;
    const text = `${String(row.getCell(4).value || '')} ${String(row.getCell(5).value || '')}`.toUpperCase();
    if (text.includes('ON GOING') || text.includes('ON-GOING')) foundOnGoingPlaceholder = true;
  });
  assert.equal(foundCleanBlueDetailHeader, true, 'RTL Staff detail table headers must use unified Clean Blue #8EB4E3');
  assert.equal(foundOnGoingPlaceholder, false, 'RTL Staff export must contain filled projects only without On-Going/empty Dec slots');

  // Round-trip: Detect -> Re-import
  const buffer = await workbook.xlsx.writeBuffer();
  const detected = await detectIPPWorkbookFormat(buffer as ArrayBuffer);
  assert.equal(detected, 'rtl-staff');

  const parsed = await parseRtlStaffIPPWorkbook(buffer as ArrayBuffer, {
    fileName: filename,
    teamUsers: USER_ACCOUNTS,
  });

  assert.equal(parsed.format, 'rtl-staff');
  assert.equal(parsed.metadata.detectedPicKey, 'GERRY');
  assert.equal(parsed.metadata.detectedNik, '2230995');
  assert.equal(parsed.projects.length, 2);
  assert.ok(parsed.zeroClosedMonths.includes('Jul'));
  assert.equal(parsed.populatedAuditQuarters, 1);
  assert.equal(parsed.projects[1].rtlMeta?.timelineIndex, 1);
  assert.equal(parsed.months.Feb.rtlStaff?.slaNoRequestCarryForward, true);
  const wsImpSheet = workbook.getWorksheet('Improvement')!;
  assert.equal(wsImpSheet.getCell('B5').value, 'Januari');
  assert.equal(wsImpSheet.getCell('C5').value, 'Optimasi urutan trial lab');
  assert.equal(parsed.months.Jan.kaizenEntries[0]?.desc, 'Optimasi urutan trial lab');
});

test('Section Head RTL 1-sheet Excel export generates live formulas + dynamic On-Going slots and round-trips cleanly', async () => {
  const rifky = getUserByPicKey('RIFKY', USER_ACCOUNTS)!;
  const projects: Project[] = [
    makeRtlClosedProject('sh-1', 1, 1, {
      pic: 'GERRY',
      namaProject: 'Trial Sambal Matah',
      rtlMeta: {
        ippSeqNo: 1,
        rtlStatus: 'CLOSED',
        actualClosedDate: '2026-01-19',
        costBudgetRp: 400000,
        costActualRp: 480000,
        costNote: '[OVER APPROVED] Approved Manager',
        costIndex: 1,
        formQualityStandard: '80',
        formQualityActual: '86',
        formQualityIndex: 1,
        sopStages: [
          {
            stageName: 'Product Knowledge',
            targetDate: '2026-01-10',
            actualDate: '2026-01-09',
            index: 1,
          },
        ],
        reportDocs: [{ docType: 'LHP', revisions: 1, index: 1 }],
      },
    }),
    normalizeProject({
      id: 'sh-og-1',
      kodeProject: 'RTL-OG-1',
      namaProject: 'New Crispy Coating Dec On-Going',
      pic: 'GERRY',
      section: 'RTL',
      kategori: 'Medium',
      requestBy: 'RTL',
      progress: 50,
      status: 'On-Going',
      year: '2026',
      initialTargetDate: '2026-12-22',
      targetPenyelesaian: '2026-12-22',
      completedDate: '',
      delayDays: 0,
      notes: '',
      steps: [],
      rtlMeta: {
        ippSeqNo: 2,
        rtlStatus: 'ON GOING',
      },
    }),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    RIFKY: {},
  };
  MONTHS.forEach((m, idx) => {
    const md = makeEmptyMonth();
    md.rtlSectionHead = {
      headcount: 1.5,
      projectCostBlankSlot: idx >= 6,
      disciplinaryEntries:
        idx === 0
          ? [
              { id: 'd1', employeeName: 'Rifky Dwi Ananda', lateCount: 1, absentCount: 0 },
              { id: 'd2', employeeName: 'Gerry Sandy Yudita', lateCount: 0, absentCount: 0 },
            ]
          : [],
      improvementActualOverride: idx === 0 ? 1 : null,
      slaActivities:
        idx === 0
          ? [{ id: 's1', date: '2026-01-14', pic: 'RIFKY', activity: 'Review QC Plant', standard: 1, actual: 1 }]
          : [],
      auditEntry:
        idx === 0 ? { quarter: 'Q1', auditedProject: 'Audit Q1 Section RTL', actual: 1 } : null,
      culinaryEntry:
        idx === 0 ? { productSpec: 'Signature Glaze 2026', standard: 1, actual: 1 } : null,
      alignmentSubRows:
        idx === 0
          ? RTL_SH_ALIGNMENT_DEFAULT_INDICATORS.map((indicator, i) => ({
              id: `al-${i}`,
              indicator,
              standard: 'Sesuai',
              actual: 'Sesuai',
              index: 1,
            }))
          : [],
    };
    manualKPIs.RIFKY[getSupportMonthKey('2026', m)] = md;
  });

  const { workbook, filename } = await buildRtlSectionHeadIPPWorkbook({
    projects,
    manualKPIs,
    shUser: rifky,
    year: '2026',
    upToMonth: 12,
    teamUsers: USER_ACCOUNTS,
  });

  assert.match(filename, /IPP_PR_RTL_SH_2026_Rifky/i);
  assert.deepEqual(
    workbook.worksheets.map((ws) => ws.name),
    ['Section Head RTL']
  );

  const formulas = collectAllFormulas(workbook);
  assert.ok(formulas.length > 80, 'Expected live Excel formulas across 1-sheet Section Head RTL');
  assert.ok(
    formulas.some((f) => f.includes('"CLOSED","ON GOING"')),
    'Expected dynamic On-Going -> CLOSED formula in Tabel 1A'
  );
  assert.ok(
    formulas.some((f) => f.includes('[OVER APPROVED]')),
    'Expected [OVER APPROVED] live formula rule in Tabel 1B'
  );
  assert.ok(
    formulas.every((f) => !/(#REF!|#DIV\/0!|#NAME\?|#VALUE!)/.test(f)),
    'Formulas must contain zero Excel error tokens'
  );

  const buffer = await workbook.xlsx.writeBuffer();
  const detected = await detectIPPWorkbookFormat(buffer as ArrayBuffer);
  assert.equal(detected, 'rtl-section-head');

  const parsed = await parseRtlSectionHeadIPPWorkbook(buffer as ArrayBuffer, {
    fileName: filename,
    teamUsers: USER_ACCOUNTS,
  });

  assert.equal(parsed.format, 'rtl-section-head');
  assert.equal(parsed.metadata.detectedPicKey, 'RIFKY');
  assert.equal(parsed.metadata.detectedNik, '2221091');
  assert.equal(parsed.projects.length, 1);
  assert.equal(parsed.onGoingProjects.length, 1);
  assert.equal(parsed.onGoingProjects[0].status, 'On-Going');
  assert.equal(parsed.projects[0].rtlMeta?.costIndex, 1);
  assert.equal(parsed.culinaryCount, 1);
  assert.equal(parsed.alignmentCount, 5);
  assert.equal(parsed.populatedAuditQuarters, 1);
  assert.equal(parsed.months.Jan.rtlSectionHead?.disciplinaryEntries?.length, 2);

  // Verify MTPP Clean Blue visual styling & merges on 1-sheet RTL Section Head (12-month horizontal layout preserved)
  const wsSh = workbook.getWorksheet('Section Head RTL')!;
  const shMerges = new Set<string>((wsSh.model.merges || []) as string[]);
  assert.ok(shMerges.has('B3:AR3'), 'RTL SH title must merge across full 12-month scorecard width B3:AR3');
  assert.ok(shMerges.has('B5:C5') && shMerges.has('D5:J5'), 'RTL SH identity row 5 must merge cleanly while keeping D5 master cell');
  assert.ok(shMerges.has('C42:F42') && shMerges.has('I42:N42'), 'RTL SH 2-party Pengesahan must be merged cleanly');
  assert.equal(wsSh.getCell('C42').alignment?.horizontal, 'center', 'RTL SH Pengesahan header must be centered');
  assert.ok(shMerges.has('AU7:BH7'), 'RTL SH Tabel 1A title must merge across AU7:BH7');
  const janHdrFill = wsSh.getCell('I9').fill as { fgColor?: { argb?: string } } | undefined;
  const julHdrFill = wsSh.getCell('AA9').fill as { fgColor?: { argb?: string } } | undefined;
  assert.equal(janHdrFill?.fgColor?.argb, 'FF8EB4E3', 'RTL SH Jan header must use MTPP light blue #8EB4E3');
  assert.equal(julHdrFill?.fgColor?.argb, 'FF8EB4E3', 'RTL SH Jul header must match unified MTPP light blue #8EB4E3');
  const totalShFill = wsSh.getCell('B33').fill as { fgColor?: { argb?: string } } | undefined;
  assert.equal(totalShFill?.fgColor?.argb, 'FFD9E1F2', 'RTL SH TOTAL row must use soft accent blue #D9E1F2');

  // Verify RTL SH right-side detail table uses yellow #FFFF00 header, monthly soft pastel on data cols, white summary/notes, and green On-Going slot
  const detailHdr1aFill = wsSh.getCell('AU8').fill as { fgColor?: { argb?: string } } | undefined;
  const janRow1aFill = wsSh.getCell('AU9').fill as { fgColor?: { argb?: string } } | undefined;
  const janSummary1aFill = wsSh.getCell('BF9').fill as { fgColor?: { argb?: string } } | undefined;
  const janNote1aFill = wsSh.getCell('BH9').fill as { fgColor?: { argb?: string } } | undefined;
  const ongoingRow1aFill = wsSh.getCell('AU10').fill as { fgColor?: { argb?: string } } | undefined;
  assert.equal(detailHdr1aFill?.fgColor?.argb, 'FFFFFF00', 'RTL SH detail table header must be yellow #FFFF00');
  assert.equal(janRow1aFill?.fgColor?.argb, 'FFFDE9D9', 'RTL SH Jan data row must use Jan soft pastel');
  assert.equal(janSummary1aFill?.fgColor?.argb, 'FFFFFFFF', 'RTL SH summary column Rata-Rata Bulanan must stay white');
  assert.equal(janNote1aFill?.fgColor?.argb, 'FFFFFFFF', 'RTL SH Keterangan column must stay white');
  assert.equal(ongoingRow1aFill?.fgColor?.argb, 'FFE2EFDA', 'RTL SH On-Going slot must preserve green pastel #E2EFDA');
});
