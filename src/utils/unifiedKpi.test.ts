import assert from 'node:assert/strict';
import test from 'node:test';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { buildUnifiedEmployeeMonthlyKPI, resolveEmployeeKpiProfile } from './unifiedKpi';
import {
  buildKPIGovernanceAudit,
  buildKPITrendSeries,
  buildSectionHealthScorecard,
  buildTeamWorkloadMatrix,
} from './dashboardAnalytics';
import { buildDashboardPptReportData } from './dashboardPptData';
import { buildKPIPdfTableData } from '../exportPdf';

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-1',
    section: overrides.section || 'MTPP',
    kodeProject: overrides.kodeProject || 'MTPP26-01',
    namaProject: overrides.namaProject || 'Sample Project',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'Internal',
    pic: overrides.pic || 'YUDI',
    picKeys: overrides.picKeys || ['YUDI'],
    targetPenyelesaian: overrides.targetPenyelesaian || '2026-01-25',
    year: overrides.year || '2026',
    status: overrides.status || 'Completed',
    progress: overrides.progress ?? 100,
    delayDays: overrides.delayDays ?? 0,
    notes: overrides.notes || '',
    steps: overrides.steps || Array(14).fill(true),
    targetDates: overrides.targetDates || { 13: '2026-01-25' },
    actualDates: overrides.actualDates || { 13: '2026-01-20' },
    ...overrides,
  };
}

const TEAM: UserAccount[] = [
  {
    id: 'dyah',
    username: 'dyah',
    fullName: 'Dyah',
    initials: 'DY',
    role: 'Manager R&D',
    section: 'All',
    picKey: 'DYAH',
    title: 'Manager R&D',
    status: 'active',
  },
  {
    id: 'melia',
    username: 'melia',
    fullName: 'Melia Trirachma',
    initials: 'MT',
    role: 'Section Head',
    section: 'MTPP',
    picKey: 'MELIA',
    title: 'Section Head MTPP',
    status: 'active',
  },
  {
    id: 'rtl-sh',
    username: 'elvi',
    fullName: 'Elvi',
    initials: 'EL',
    role: 'Section Head',
    section: 'RTL',
    picKey: 'ELVI',
    title: 'Section Head RTL',
    status: 'active',
  },
  {
    id: 'yudi',
    username: 'yudi',
    fullName: 'Yudi',
    initials: 'YD',
    role: 'PIC / Staff',
    section: 'MTPP',
    picKey: 'YUDI',
    title: 'Sr. Staff MTPP',
    status: 'active',
  },
  {
    id: 'rubi',
    username: 'rubi',
    fullName: 'Rubi',
    initials: 'RB',
    role: 'PIC / Staff',
    section: 'IMP',
    picKey: 'RUBI',
    title: 'Sr. Staff IMP',
    status: 'active',
  },
  {
    id: 'rtl-staff',
    username: 'sari',
    fullName: 'Sari',
    initials: 'SR',
    role: 'PIC / Staff',
    section: 'RTL',
    picKey: 'SARI',
    title: 'Sr. Staff RTL',
    status: 'active',
  },
  {
    id: 'npl-staff',
    username: 'nina',
    fullName: 'Nina',
    initials: 'NN',
    role: 'PIC / Staff',
    section: 'NPL',
    picKey: 'NINA',
    title: 'Sr. Staff NPL',
    status: 'active',
  },
];

test('resolveEmployeeKpiProfile routes all 6 role/section KPI profiles accurately', () => {
  assert.equal(resolveEmployeeKpiProfile('MELIA', TEAM).profile, 'section-head');
  assert.equal(resolveEmployeeKpiProfile('ELVI', TEAM).profile, 'rtl-section-head');
  assert.equal(resolveEmployeeKpiProfile('YUDI', TEAM).profile, 'mtpp-staff');
  assert.equal(resolveEmployeeKpiProfile('RUBI', TEAM).profile, 'imp-staff');
  assert.equal(resolveEmployeeKpiProfile('SARI', TEAM).profile, 'rtl-staff');
  assert.equal(resolveEmployeeKpiProfile('NINA', TEAM).profile, 'npl-staff');
});

test('Unified KPI engine keeps Dashboard, Workload Matrix, Scorecard, Governance Audit, PPT, and KPI PDF synchronized across roles & isolated IPP snapshots', () => {
  const refDate = new Date('2026-01-31T12:00:00.000Z');

  const hubProjects: Project[] = [
    makeProject({
      id: 'p-yudi-1',
      section: 'MTPP',
      kodeProject: 'MTPP26-01',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      benefitResult: 'Sesuai',
      sensoricResult: 'Sesuai',
      documentRevisions: 0,
    }),
    makeProject({
      id: 'p-rubi-1',
      section: 'IMP',
      kodeProject: 'IMP26-01',
      pic: 'RUBI',
      picKeys: ['RUBI'],
      benefitResult: 'Sesuai',
      sensoricResult: 'Sesuai',
    }),
    makeProject({
      id: 'p-sari-1',
      section: 'RTL',
      kodeProject: 'RTL26-01',
      pic: 'SARI',
      picKeys: ['SARI'],
    }),
    makeProject({
      id: 'p-nina-1',
      section: 'NPL',
      kodeProject: 'NPL26-01',
      pic: 'NINA',
      picKeys: ['NINA'],
    }),
  ];

  // Give RUBI an isolated IPP snapshot with a completed project + IMP support data
  const snapshotProj = makeProject({
    id: 'ipp-snap-rubi-1',
    section: 'IMP',
    kodeProject: 'IMP26-SNAP-01',
    namaProject: 'Snapshot IMP Project',
    pic: 'RUBI',
    picKeys: ['RUBI'],
    targetPenyelesaian: '2026-01-20',
    actualDates: { 13: '2026-01-18' },
    benefitResult: 'Sesuai',
    sensoricResult: 'Sesuai',
    documentRevisions: 0,
  });

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Jan': {
        docScore: 4,
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen 1', impact: 'Efisiensi 10%' }],
        slaEntries: [{ id: 's1', desc: 'SLA 1', date: '2026-01-10', targetDays: 5, actualDays: 4 }],
        behavior: { resp: 4, pos: 4, exc: 4, compas: 4, team: 4 },
      },
    },
    RUBI: {
      '2026-Jan': {
        docScore: 4,
        kaizenEntries: [{ id: 'k2', desc: 'Kaizen IMP', impact: 'Cost saving' }],
        slaEntries: [{ id: 's2', desc: 'SLA IMP', date: '2026-01-12', targetDays: 5, actualDays: 4 }],
        behavior: { resp: 4, pos: 4, exc: 4, compas: 4, team: 4 },
        kpiSnapshotProjects: [snapshotProj],
        kpiSnapshotMeta: {
          sourceFileName: 'IPP_RUBI_2026.xlsx',
          importedAt: '2026-01-31T00:00:00.000Z',
          totalProjects: 1,
          importScope: 'imp-staff',
        },
        impStaff: {
          sensoryEntries: [{ id: 'se1', testName: 'Sensory IMP 1', result: 'Sama dengan Standar' }],
          reportAccuracyEntries: [{ id: 'ra1', documentName: 'LHP IMP 1', revisions: 0 }],
          docAuditScore: 100,
        },
      },
    },
    SARI: {
      '2026-Jan': {
        docScore: 4,
        kaizenEntries: [],
        slaEntries: [],
        behavior: { resp: 4, pos: 4, exc: 4, compas: 4, team: 4 },
      },
    },
    NINA: {
      '2026-Jan': {
        docScore: 4,
        kaizenEntries: [],
        slaEntries: [],
        behavior: { resp: 4, pos: 4, exc: 4, compas: 4, team: 4 },
      },
    },
  };

  // Verify RUBI uses IMP Staff engine + isolated snapshot
  const rubiUnified = buildUnifiedEmployeeMonthlyKPI({
    projects: hubProjects,
    picKey: 'RUBI',
    manualKPIs,
    selectedYear: '2026',
    teamUsers: TEAM,
  });
  assert.equal(rubiUnified.profile, 'imp-staff');
  assert.equal(rubiUnified.snapshotInfo.isActive, true);
  assert.ok(rubiUnified.cumulativeTotalByMonth.Jan > 0);

  // Verify KPI PDF table builder matches Unified KPI engine score for RUBI (Jan)
  const rubiPdf = buildKPIPdfTableData(hubProjects, manualKPIs, 'RUBI', '2026', TEAM);
  assert.equal(rubiPdf.profileLabel, rubiUnified.profileLabel);
  assert.equal(rubiPdf.snapshotActive, true);
  const finalPdfRow = rubiPdf.body[rubiPdf.body.length - 1];
  assert.equal(finalPdfRow[0], 'TOTAL FINAL SCORE');
  assert.equal(finalPdfRow[2], rubiUnified.cumulativeTotalLabelByMonth.Jan);

  // Verify Workload Matrix uses the exact same cumulative score as Unified engine
  const workload = buildTeamWorkloadMatrix(
    hubProjects,
    manualKPIs,
    '2026',
    TEAM,
    refDate,
    'FULL_YEAR'
  );
  const rubiRow = workload.find((r) => r.picKey === 'RUBI');
  const yudiRow = workload.find((r) => r.picKey === 'YUDI');
  assert.ok(rubiRow && yudiRow);
  assert.equal(rubiRow.kpiYtd, Number(rubiUnified.cumulativeTotalByMonth.Jan.toFixed(1)));
  const yudiUnified = buildUnifiedEmployeeMonthlyKPI({
    projects: hubProjects,
    picKey: 'YUDI',
    manualKPIs,
    selectedYear: '2026',
    teamUsers: TEAM,
  });
  assert.equal(yudiRow.kpiYtd, Number(yudiUnified.cumulativeTotalByMonth.Jan.toFixed(1)));

  // Verify Dashboard Trend Series (Jan) matches Unified engine cumulative score for RUBI
  const trend = buildKPITrendSeries(
    hubProjects,
    manualKPIs,
    '2026',
    ['RUBI'],
    'cumulative',
    refDate,
    'FULL_YEAR',
    TEAM
  );
  assert.equal(trend.points[0].score, Number(rubiUnified.cumulativeTotalByMonth.Jan.toFixed(1)));

  // Verify Section Scorecard averages match workload rows
  const scorecard = buildSectionHealthScorecard(
    hubProjects,
    manualKPIs,
    '2026',
    ['All'],
    refDate,
    'FULL_YEAR',
    TEAM,
    workload
  );
  const impCard = scorecard.find((c) => c.section === 'IMP');
  assert.ok(impCard);
  assert.equal(impCard.avgKpiYtd, rubiRow.kpiYtd);

  // Verify Governance Audit runs cleanly across mixed sections
  const audit = buildKPIGovernanceAudit(
    hubProjects,
    manualKPIs,
    '2026',
    ['YUDI', 'RUBI', 'SARI', 'NINA'],
    TEAM,
    refDate,
    'FULL_YEAR'
  );
  assert.equal(audit.referenceMonthName, 'Jan');
  assert.ok(audit.weakestComponents.length > 0);

  // Verify PPT Data builder consumes the unified trend & workload consistently
  const pptData = buildDashboardPptReportData({
    currentUser: TEAM[0],
    accessibleSections: ['All'],
    projects: hubProjects,
    manualKPIs,
    teamUsers: TEAM,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: '',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: refDate,
  });
  const pptRubi = pptData.teamWorkload.find((r) => r.picKey === 'RUBI');
  assert.ok(pptRubi);
  assert.equal(pptRubi.kpiYtd, rubiRow.kpiYtd);
});
