import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSectionHeadMonthlyKPI,
  evaluateAbsenteeismRowIndex,
  evaluateAlignmentEntryStatus,
  evaluateDisciplinaryRowIndex,
  evaluateReportingSkillEntryPct,
  getSectionHeadcountConfig,
  isSectionHeadUser,
} from './sectionHeadKpi';
import { USER_ACCOUNTS } from './auth/users';
import { EmployeeSupportData, MonthData, Project, UserAccount } from './types';
import { MONTHS, normalizeProject } from './utils';

function makeCompletedProject(
  id: string,
  pic: string,
  section: 'MTPP' | 'NPL' | 'Packaging',
  monthNum: number,
  onTime: boolean
): Project {
  const mm = String(monthNum).padStart(2, '0');
  const targetDate = `2026-${mm}-15`;
  const actualDate = onTime ? `2026-${mm}-15` : `2026-${mm}-25`;
  const targetDates: string[] = Array.from({ length: 15 }, () => targetDate);
  const actualDates: string[] = Array.from({ length: 15 }, () => actualDate);
  return normalizeProject({
    id,
    kodeProject: `MTPP-${id}`,
    namaProject: `Project ${id}`,
    section,
    year: '2026',
    kategori: 'Medium',
    requestBy: 'Internal',
    pic,
    picKeys: pic.split(',').map((s) => s.trim().toUpperCase()),
    status: 'Completed',
    progress: 100,
    delayDays: onTime ? 0 : 10,
    notes: '',
    targetPenyelesaian: targetDate,
    actualPenyelesaian: actualDate,
    ippMonth: `2026-${mm}`,
    steps: Array(15).fill(true),
    targetDates,
    actualDates,
    benefitResult: 'Sesuai',
    resultSummary: 'Sesuai target',
    benefit: 'Efisiensi biaya',
  } as Project);
}

function emptyMonth(patch?: Partial<MonthData>): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
    ...patch,
  };
}

test('Melia profile in USER_ACCOUNTS has official fullName, NIK 2150136, and Machine & Tools SH title', () => {
  const melia = USER_ACCOUNTS.find((u) => u.id === 'melia-trirachma');
  assert.ok(melia, 'Melia user should exist');
  assert.equal(melia.fullName, 'Melia Trirachma Ningtyas');
  assert.equal(melia.nik, '2150136');
  assert.equal(melia.title, 'Machine & Tools SH');
  assert.equal(melia.role, 'Section Head');
  assert.equal(isSectionHeadUser(melia), true);
});

test('getSectionHeadcountConfig computes dynamic headcount (SH=0.5 + staff=1.0) across sections', () => {
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;
  const mtppConfig = getSectionHeadcountConfig(melia, USER_ACCOUNTS);
  assert.equal(mtppConfig.section, 'MTPP');
  assert.equal(mtppConfig.staffPicKeys.length, 2); // YUDI, NAUFAL
  assert.equal(mtppConfig.headcountWeight, 2.5);
  assert.equal(mtppConfig.stdProductivity, 2.4);

  // Another Section Head with 3 active staff should get 3.5 HC and std = 9 / 3.5 = 2.5714
  const customSH: UserAccount = {
    ...melia,
    id: 'test-sh',
    picKey: 'TESTSH',
    section: 'NPL',
  };
  const customTeam: UserAccount[] = [
    customSH,
    { ...melia, id: 's1', picKey: 'S1', role: 'PIC / Staff', section: 'NPL', status: 'active' },
    { ...melia, id: 's2', picKey: 'S2', role: 'PIC / Staff', section: 'NPL', status: 'active' },
    { ...melia, id: 's3', picKey: 'S3', role: 'PIC / Staff', section: 'NPL', status: 'active' },
  ];
  const nplConfig = getSectionHeadcountConfig(customSH, customTeam);
  assert.equal(nplConfig.headcountWeight, 3.5);
  assert.equal(Number(nplConfig.stdProductivity.toFixed(2)), 2.57);
});

test('Section Head helper evaluators score Disciplinary, Absenteeism, Reporting Skill, and Penyelarasan accurately', () => {
  assert.equal(evaluateDisciplinaryRowIndex({ picKey: 'YUDI', lateCount: 1, absentCount: 0 }), 1);
  assert.equal(evaluateDisciplinaryRowIndex({ picKey: 'YUDI', lateCount: 2, absentCount: 0 }), 0);
  assert.equal(evaluateDisciplinaryRowIndex({ picKey: 'YUDI', lateCount: null, absentCount: 0 }), null);

  assert.equal(evaluateAbsenteeismRowIndex({ picKey: 'YUDI', lateCount: null, absentCount: 0 }), 1);
  assert.equal(evaluateAbsenteeismRowIndex({ picKey: 'YUDI', lateCount: null, absentCount: 1 }), 0);

  assert.equal(
    evaluateReportingSkillEntryPct({
      id: 'r1',
      title: 'Exec Summary',
      pic: 'MELIA',
      periodLabel: 'Jan',
      revisions: 0,
      sistematikaOk: true,
    }),
    100
  );
  assert.equal(
    evaluateReportingSkillEntryPct({
      id: 'r2',
      title: 'Exec Summary',
      pic: 'MELIA',
      periodLabel: 'Jan',
      revisions: 2,
      sistematikaOk: true,
    }),
    50
  );

  assert.equal(
    evaluateAlignmentEntryStatus({
      id: 'a1',
      label: 'IPP SH',
      pic: 'MELIA',
      targetDay: '5',
      actualDay: '5',
    }),
    'on-time'
  );
  assert.equal(
    evaluateAlignmentEntryStatus({
      id: 'a2',
      label: 'IPP SH',
      pic: 'MELIA',
      targetDay: '5',
      actualDay: '7',
    }),
    'late'
  );
  assert.equal(
    evaluateAlignmentEntryStatus({
      id: 'a3',
      label: 'IPP SH',
      pic: 'MELIA',
      targetDay: '5',
      actualDay: '',
    }),
    'pending'
  );
});

test('buildSectionHeadMonthlyKPI aggregates team projects, resets cumulatives cleanly in July, caps %Ach at 100%, and honors Q4 Doc override', () => {
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;

  // Build Jan (6 projects: 6 on-time -> 100%, prod 6/2.5 = 2.4 -> 100%)
  // Build Feb (6 projects: 5 on-time, 1 late -> Feb 83.33%, H1 YTD = (100+83.33)/2 = 91.67%)
  // Build Jul (6 projects: 6 on-time -> resets in Jul cleanly to 100%!)
  const projects: Project[] = [
    ...Array.from({ length: 6 }, (_, i) => makeCompletedProject(`jan-${i}`, i < 3 ? 'YUDI' : 'NAUFAL', 'MTPP', 1, true)),
    ...Array.from({ length: 5 }, (_, i) => makeCompletedProject(`feb-ok-${i}`, 'YUDI', 'MTPP', 2, true)),
    makeCompletedProject('feb-late', 'NAUFAL', 'MTPP', 2, false),
    ...Array.from({ length: 6 }, (_, i) => makeCompletedProject(`jul-${i}`, 'YUDI', 'MTPP', 7, true)),
  ];

  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Jan': emptyMonth({
        kaizenEntries: [{ id: 'k1', desc: 'Kaizen Yudi Jan', impact: 'Hemat waktu' }],
        slaEntries: [{ id: 's1', desc: 'SLA Jan' }],
        docScore: 100,
      }),
      '2026-Feb': emptyMonth({
        kaizenEntries: [{ id: 'k2', desc: 'Kaizen Yudi Feb', impact: 'Efisiensi' }],
        slaEntries: [{ id: 's2', desc: 'SLA Feb' }],
        docScore: 100,
      }),
      '2026-Jul': emptyMonth({
        kaizenEntries: [{ id: 'k3', desc: 'Kaizen Yudi Jul', impact: 'Cepat' }],
        slaEntries: [{ id: 's3', desc: 'SLA Jul' }],
        docScore: 100,
      }),
    },
    NAUFAL: {
      '2026-Jan': emptyMonth({
        kaizenEntries: [{ id: 'k4', desc: 'Kaizen Naufal Jan', impact: 'Bagus' }],
        docScore: 100,
      }),
      '2026-Jul': emptyMonth({
        kaizenEntries: [{ id: 'k5', desc: 'Kaizen Naufal Jul', impact: 'Mantap' }],
        docScore: 100,
      }),
    },
    MELIA: {
      '2026-Jan': emptyMonth({
        sectionHead: {
          // 1 of 3 late (>=2) -> disciplinary = 66.67%, absenteeism = 100% -> Jan avg = 83.33% -> Wait: 2 of 3 on-time = 66.67%
          // Using lateCount: YUDI=2(0), NAUFAL=0(1), MELIA=0(1), absent all 0 -> (66.67+100)/2 = 83.33%
          disciplinaryEntries: [
            { picKey: 'YUDI', lateCount: 2, absentCount: 0 },
            { picKey: 'NAUFAL', lateCount: 0, absentCount: 0 },
            { picKey: 'MELIA', lateCount: 0, absentCount: 0 },
          ],
          projectCostItems: [
            { id: 'c1', pic: 'YUDI', projectName: 'Trial A', budget: 100000, actualCost: 80000 },
          ],
          reportingSkillEntries: [
            { id: 'r1', title: 'Exec Summary H1', pic: 'MELIA', periodLabel: 'Jan–Jun', revisions: 0, sistematikaOk: true },
          ],
          alignmentEntries: [
            { id: 'a1', label: 'IPP Sr.Staff', pic: 'MELIA', targetDay: '5', actualDay: '5' },
          ],
        },
      }),
      '2026-Feb': emptyMonth({
        sectionHead: {
          disciplinaryEntries: [
            { picKey: 'YUDI', lateCount: null, absentCount: 0 },
            { picKey: 'NAUFAL', lateCount: null, absentCount: 0 },
            { picKey: 'MELIA', lateCount: null, absentCount: 0 },
          ],
          projectCostItems: [
            { id: 'c2', pic: 'YUDI', projectName: 'Trial B', budget: 100000, actualCost: 90000 },
          ],
          improvementActualOverride: 183.33,
          alignmentEntries: [
            { id: 'a2', label: 'IPP SH', pic: 'MELIA', targetDay: '5', actualDay: '4' },
          ],
        },
      }),
      '2026-Jul': emptyMonth({
        sectionHead: {
          disciplinaryEntries: [
            { picKey: 'YUDI', lateCount: 0, absentCount: 0 },
            { picKey: 'NAUFAL', lateCount: 0, absentCount: 0 },
            { picKey: 'MELIA', lateCount: 0, absentCount: 0 },
          ],
          projectCostItems: [
            { id: 'c3', pic: 'YUDI', projectName: 'Trial Jul', budget: 100000, actualCost: 100000 },
          ],
          reportingSkillEntries: [
            { id: 'r2', title: 'Exec Summary H2', pic: 'MELIA', periodLabel: 'Jul–Des', revisions: 0, sistematikaOk: true },
          ],
          alignmentEntries: [
            { id: 'a3', label: 'IPP SH', pic: 'MELIA', targetDay: '5', actualDay: '5' },
          ],
        },
      }),
      '2026-Oct': emptyMonth({
        sectionHead: {
          docScoreOverride: 100,
        },
      }),
    },
  };

  const result = buildSectionHeadMonthlyKPI(projects, melia, manualKPIs, '2026', USER_ACCOUNTS, MONTHS);

  // Jan checks
  assert.equal(result['Jan'].semester, 'H1');
  assert.equal(result['Jan'].metrics.timeline.actualPct, 100);
  assert.equal(result['Jan'].metrics.timeline.value, 16);
  assert.equal(result['Jan'].metrics.productivity.achPct, 100);
  assert.equal(result['Jan'].detail.teamKaizens.length, 2);

  // Feb checks: cumulative H1 timeline = (100 + 83.3333) / 2 = 91.67%, %Ach = 91.67/95 = 96.49% -> val = 15.44
  assert.equal(Number(result['Feb'].metrics.timeline.actualPct.toFixed(2)), 91.67);
  assert.equal(Number(result['Feb'].metrics.timeline.achPct.toFixed(2)), 96.49);
  assert.equal(Number(result['Feb'].metrics.timeline.value.toFixed(2)), 15.44);

  // Improvement > 100% actual must cap %Ach at 100% and Value at 4.00
  assert.equal(result['Feb'].metrics.improvement.achPct, 100);
  assert.equal(result['Feb'].metrics.improvement.value, 4);

  // Jul reset check: Timeline resets cleanly to 100% (16.00 pts) — NOT dragged down by Feb's late project!
  assert.equal(result['Jul'].semester, 'H2');
  assert.equal(result['Jul'].metrics.timeline.actualPct, 100);
  assert.equal(result['Jul'].metrics.timeline.value, 16);
  assert.equal(result['Jul'].goalsTotal, 80);
  assert.equal(result['Jul'].behaviorTotal, 0);
  assert.equal(result['Jul'].totalScore, '80.00');

  // Oct Q4 Doc override check
  assert.equal(result['Oct'].metrics.documentation.actualPct, 100);
  assert.equal(result['Oct'].metrics.documentation.value, 8);
});

test('Modul A, C, D, E UAT: Single Source of Truth, collab dedup MAX, Benefit blank=100%, Retort 6/6 Compliance, ISO cross-month dates, Q4->Q3 Doc fallback & Dec cutoff', async () => {
  const {
    evaluateSectionHeadBenefitScore,
    evaluateSectionHeadComplianceScore,
    resolveSectionHeadComplianceSteps,
    selectSectionClosedProjects,
  } = await import('./sectionHeadKpi');

  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;

  // 1. Completed projects vs Hold/Cancel & On-Going (Single Source of Truth)
  const completedNoBenefit = normalizeProject({
    id: 'naufal-blank-benefit',
    kodeProject: 'MTPP26-PACKADD-01',
    namaProject: 'Tray Paperless Naufal',
    section: 'MTPP',
    year: '2026',
    kategori: 'Easy',
    requestBy: 'OPS',
    pic: 'NAUFAL',
    picKeys: ['NAUFAL'],
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    notes: '',
    targetPenyelesaian: '2026-01-20',
    actualPenyelesaian: '2026-01-20',
    ippMonth: '2026-01',
    steps: Array(15).fill(true),
    targetDates: { 0: '2026-01-05', 1: '2026-01-10', 9: '2026-01-20' },
    actualDates: { 0: '2026-01-05', 1: '2026-01-10', 9: '2026-01-20' },
    // Intentionally blank benefitResult & resultSummary -> Modul C must still score 100% (Indeks 1)
    benefitResult: '',
    resultSummary: '',
  } as Project);

  const completedNegativeBenefit = normalizeProject({
    ...completedNoBenefit,
    id: 'proj-rejected',
    kodeProject: 'MTPP26-PACKADD-02',
    namaProject: 'Kemasan Gagal Uji',
    benefitResult: 'Tidak tercapai / Rejected',
  } as Project);

  const holdCancelProj = normalizeProject({
    ...completedNoBenefit,
    id: 'hold-16',
    kodeProject: 'MTPP26-MTP-16',
    namaProject: 'Project Hold/Cancel',
    status: 'Hold/Cancel',
    progress: 100,
  } as Project);

  const onGoingProj = normalizeProject({
    ...completedNoBenefit,
    id: 'ongoing-1',
    kodeProject: 'MTPP26-MTADD-99',
    namaProject: 'Project Masih Berjalan',
    status: 'On-Going',
    progress: 50,
    steps: [true, true, false, false, false, false, false, false, false, false, false, false, false, false, false],
  } as Project);

  // Modul C Benefit assertions
  assert.equal(evaluateSectionHeadBenefitScore(completedNoBenefit).active, true);
  assert.equal(evaluateSectionHeadBenefitScore(completedNoBenefit).score, 100);
  assert.equal(evaluateSectionHeadBenefitScore(completedNoBenefit).displayLabel, 'Acceptable');
  assert.equal(evaluateSectionHeadBenefitScore(completedNegativeBenefit).score, 0);
  assert.equal(evaluateSectionHeadBenefitScore(onGoingProj).active, false);

  // 2. Retort project (MTPP26-MTP-20): 6 active steps, g. Evaluasi Produk (stage 6) NOT scheduled -> must score 6/6 = 100%, NOT 6/7 = 85.7%
  const retortProj = normalizeProject({
    id: 'retort-20',
    kodeProject: 'MTPP26-MTP-20',
    namaProject: 'Pengembangan Produk Retort Phase 1',
    section: 'MTPP',
    year: '2026',
    kategori: 'Heavy',
    requestBy: 'R&D',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    notes: '',
    targetPenyelesaian: '2026-08-31',
    actualPenyelesaian: '2026-08-29',
    ippMonth: '2026-08',
    steps: [true, true, true, true, true, true, false, false, false, true, false, false, false, false, false],
    targetDates: {
      0: '2026-07-01',
      1: '2026-07-10',
      2: '2026-07-20',
      3: '2026-08-05',
      4: '2026-08-15',
      5: '2026-08-25',
      // stage 6 (g. Evaluasi Produk) intentionally omitted (not scheduled in Phase 1)
    },
    actualDates: {
      0: '2026-07-01',
      1: '2026-07-10',
      2: '2026-07-20',
      3: '2026-08-05',
      4: '2026-08-15',
      5: '2026-08-24',
    },
  } as Project);

  const retortSteps = resolveSectionHeadComplianceSteps(retortProj);
  assert.equal(retortSteps.length, 6, 'Retort Phase 1 must evaluate only its 6 scheduled SOP steps (skipping unscheduled stage 6)');
  assert.equal(evaluateSectionHeadComplianceScore(retortProj), 100);

  // 3. Cross-month ISO date check: Target 2026-08-21 vs Actual 2026-09-11 -> day 11 < 21 numerically, MUST be LATE (0), NOT on-time (1)!
  const crossMonthLateProj = normalizeProject({
    id: 'cross-month-late',
    kodeProject: 'MTPP26-MTADD-55',
    namaProject: 'Pengujian Mesin Cross-Month',
    section: 'MTPP',
    year: '2026',
    kategori: 'Medium',
    requestBy: 'OPS',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    status: 'Completed',
    progress: 100,
    delayDays: 21,
    notes: '',
    targetPenyelesaian: '2026-08-21',
    actualPenyelesaian: '2026-09-11',
    ippMonth: '2026-09',
    steps: [true, true, false, false, false, false, false, false, false, false, false, false, false, false, false],
    targetDates: { 0: '2026-08-01', 1: '2026-08-21' },
    actualDates: { 0: '2026-08-01', 1: '2026-09-11' },
  } as Project);

  const crossSteps = resolveSectionHeadComplianceSteps(crossMonthLateProj);
  assert.equal(crossSteps[0].index, 1);
  assert.equal(crossSteps[1].index, 0, '2026-09-11 > 2026-08-21 MUST score 0 despite day 11 < 21');
  assert.equal(evaluateSectionHeadComplianceScore(crossMonthLateProj), 50);

  // 4. Collaborative project deduplication: two rows for same project (YUDI + NAUFAL) merge with MAX(indeks_pic_1, indeks_pic_2)
  const collabPic1 = normalizeProject({
    id: 'collab-yudi',
    kodeProject: 'MTPP26-JOINT-01',
    namaProject: 'Kolaborasi Mesin Kemasan',
    section: 'MTPP',
    year: '2026',
    kategori: 'Medium',
    requestBy: 'OPS',
    pic: 'YUDI, NAUFAL',
    picKeys: ['YUDI', 'NAUFAL'],
    status: 'Completed',
    progress: 100,
    delayDays: 0,
    notes: '',
    targetPenyelesaian: '2026-03-20',
    actualPenyelesaian: '2026-03-20',
    ippMonth: '2026-03',
    steps: [true, true, false, false, false, false, false, false, false, false, false, false, false, false, false],
    targetDates: { 0: '2026-03-05', 1: '2026-03-20' },
    actualDates: { 0: '2026-03-05', 1: '2026-03-25' }, // step 1 late (0) on pic1
    ippComplianceStageIndices: { 0: 1, 1: 0 },
  } as Project);
  const collabPic2 = normalizeProject({
    ...collabPic1,
    id: 'collab-naufal',
    actualDates: { 0: '2026-03-05', 1: '2026-03-19' }, // step 1 on-time (1) on pic2
    ippComplianceStageIndices: { 0: 1, 1: 1 },
  } as Project);

  const allProjects = [
    completedNoBenefit,
    holdCancelProj,
    onGoingProj,
    retortProj,
    crossMonthLateProj,
    collabPic1,
    collabPic2,
  ];

  const unifiedClosed = selectSectionClosedProjects(allProjects, 'MTPP', '2026');
  // Must exclude Hold/Cancel & On-Going AND deduplicate collabPic1+collabPic2 -> 4 unique Completed projects
  assert.equal(unifiedClosed.length, 4);
  assert.equal(unifiedClosed.some((p) => p.kodeProject === 'MTPP26-MTP-16'), false, 'Hold/Cancel must be excluded');
  assert.equal(unifiedClosed.some((p) => p.kodeProject === 'MTPP26-MTADD-99'), false, 'On-Going must be excluded');
  const mergedCollab = unifiedClosed.find((p) => p.kodeProject === 'MTPP26-JOINT-01')!;
  assert.equal(mergedCollab.ippComplianceStageIndices?.[1], 1, 'Dedup must apply MAX(0, 1) = 1 per SOP step');

  // 5. Q4 -> Q3 Documentation automatic fallback & December partial cutoff
  const manualKPIs: Record<string, EmployeeSupportData> = {
    YUDI: {
      '2026-Sep': emptyMonth({ docScore: 97.5 }),
      // Oct, Nov, Dec intentionally have NO docScore -> Q4 must fall back to Q3 (97.5%)
    },
    MELIA: {
      '2026-Dec': emptyMonth({
        sectionHead: {
          alignmentEntries: [
            { id: 'dec-pending', label: 'IPP SH', pic: 'MELIA', periodLabel: 'Des', targetDay: '5', actualDay: '' },
          ],
        },
      }),
    },
  };

  const kpi = buildSectionHeadMonthlyKPI(allProjects, melia, manualKPIs, '2026', USER_ACCOUNTS, MONTHS);
  assert.equal(kpi['Sep'].metrics.documentation.actualPct, 97.5);
  assert.equal(kpi['Oct'].metrics.documentation.active, true, 'Oct (Q4) must auto-fallback to Q3 audit');
  assert.equal(kpi['Oct'].metrics.documentation.actualPct, 97.5);
  assert.equal(kpi['Dec'].metrics.documentation.actualPct, 97.5);
  assert.equal(kpi['Dec'].metrics.penyelarasan.active, false, 'Pending Dec alignment (blank actual) must remain inactive/blank');
  // Single source of truth: Jan closed count is 1 (excluding Hold/Cancel & On-Going), so Productivity = 1 / 2.5 = 0.4
  assert.equal(kpi['Jan'].detail.completedProjects.length, 1);
  assert.equal(kpi['Jan'].detail.actualProductivity, 0.4);
  assert.equal(kpi['Jan'].metrics.benefit.actualPct, 100);
});

