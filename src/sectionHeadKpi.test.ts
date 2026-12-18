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
