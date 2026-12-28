import test from 'node:test';
import assert from 'node:assert/strict';
import {
  USER_ACCOUNTS,
  applyProjectHandover,
  canDeactivateUser,
  canViewProject,
  deriveBaseUsername,
  filterEmployeesBySection,
  filterProjectsForUser,
  formatEmployeeLabel,
  formatEmployeeLabelWithSection,
  formatPicFilterOption,
  getAccessibleSections,
  getEmployeeSectionOptions,
  getInitialsForPicKey,
  getSelectablePICsForSection,
  getUserById,
  getUserPermissions,
  getUserUsername,
  getVisibleKPIEmployees,
  isRegisteredPic,
  normalizeUsernameInput,
  normalizeWhatsappNumber,
  suggestUniquePicKey,
  suggestUniqueUsername,
  validateTeamMemberInput,
} from './users';
import { Project, SLA_STEPS, UserAccount } from '../types';
import {
  buildKPIGovernanceAudit,
  buildLightweightTeamLoadSummary,
  buildSectionHealthScorecard,
  buildTeamWorkloadMatrix,
} from '../utils/dashboardAnalytics';

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-1',
    kodeProject: overrides.kodeProject || 'MTPP26-01',
    namaProject: overrides.namaProject || 'Sample Project',
    section: overrides.section || 'MTPP',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'Internal',
    pic: overrides.pic || 'YUDI',
    targetPenyelesaian: overrides.targetPenyelesaian || '2026-06-15',
    progress: overrides.progress ?? 0,
    status: overrides.status || 'On-Going',
    delayDays: overrides.delayDays ?? 0,
    notes: overrides.notes ?? '',
    steps: overrides.steps || Array(SLA_STEPS.length).fill(false),
    actualDates: {},
  };
}

const sampleProjects: Project[] = [
  makeProject({ id: '1', section: 'MTPP', pic: 'MELIA' }),
  makeProject({ id: '2', section: 'MTPP', pic: 'YUDI' }),
  makeProject({ id: '3', section: 'MTPP', pic: 'YUDI, NAUFAL' }),
  makeProject({ id: '4', section: 'MTPP', pic: 'NAUFAL' }),
  makeProject({ id: '5', section: 'MTPP', pic: 'TBD' }),
  makeProject({ id: '6', section: 'NPL', pic: 'JAFAR' }),
  makeProject({ id: '7', section: 'NPL', pic: 'ESA, FIFI' }),
  makeProject({ id: '8', section: 'RTL', pic: 'GERRY' }),
  makeProject({ id: '9', section: 'IMP', pic: 'AIDA, TIARA' }),
  // Edge case: same PIC name accidentally listed in a different section
  makeProject({ id: '10', section: 'NPL', pic: 'YUDI' }),
];

test('user directory contains all 18 R&D accounts across 4 hierarchy roles and 6 sections', () => {
  assert.equal(USER_ACCOUNTS.length, 18);
  assert.equal(USER_ACCOUNTS.filter((u) => u.role === 'Manager R&D').length, 1);
  assert.equal(USER_ACCOUNTS.filter((u) => u.role === 'Admin R&D').length, 1);
  assert.equal(USER_ACCOUNTS.filter((u) => u.role === 'Section Head').length, 4);
  assert.equal(USER_ACCOUNTS.filter((u) => u.role === 'PIC / Staff').length, 12);

  assert.equal(getUserById('dyah-tantri')?.fullName, 'Dyah Tantri Fridahni');
  assert.equal(getUserById('radit')?.role, 'Admin R&D');
  assert.equal(getUserById('radit')?.section, 'ADM');
  assert.equal(getUserById('rini-hapsari')?.section, 'NPL');
  assert.equal(getUserById('rifky-dwi-ananda')?.section, 'RTL');
  assert.equal(getUserById('sekar-indraswari')?.section, 'IMP');
  assert.equal(getUserById('melia-trirachma')?.section, 'MTPP');
  assert.equal(getUserById('mutia')?.section, 'LAB');
  assert.equal(getUserById('nanda')?.section, 'LAB');
});

test('Manager R&D sees all 6 sections including LAB and ADM, all projects, and has full permissions including canManageTeam', () => {
  const dyah = getUserById('dyah-tantri')!;
  const visible = filterProjectsForUser(sampleProjects, dyah);
  assert.equal(visible.length, sampleProjects.length);
  assert.deepEqual(getAccessibleSections(dyah), ['All', 'NPL', 'RTL', 'IMP', 'MTPP', 'LAB', 'ADM']);

  const perms = getUserPermissions(dyah);
  assert.equal(perms.canViewAllSections, true);
  assert.equal(perms.canCreateProject, true);
  assert.equal(perms.canDeleteProject, true);
  assert.equal(perms.canEditBehaviorScore, true);
  assert.equal(perms.canManageYears, true);
  assert.equal(perms.canManageTeam, true);
  assert.equal(perms.canManageSystem, false);
  assert.equal(perms.canViewActivityLog, true);
});

test('Admin R&D (Radit) belongs to Section ADM with full archive/system/delete controls while Tim & Akun stays Manager-only', () => {
  const radit = getUserById('radit')!;
  const admProject = makeProject({ id: 'adm-1', kodeProject: 'ADM26-01', section: 'ADM', pic: 'RADIT' });
  const visible = filterProjectsForUser([...sampleProjects, admProject], radit);
  assert.equal(visible.length, sampleProjects.length + 1);
  assert.deepEqual(getAccessibleSections(radit), ['All', 'NPL', 'RTL', 'IMP', 'MTPP', 'LAB', 'ADM']);

  const perms = getUserPermissions(radit);
  assert.equal(perms.canViewAllSections, true);
  assert.equal(perms.canCreateProject, true);
  assert.equal(perms.canEditSupportData, true);
  assert.equal(perms.canExportBackupJSON, true);
  assert.equal(perms.canDeleteProject, true);
  assert.equal(perms.canEditBehaviorScore, false);
  assert.equal(perms.canManageYears, true);
  assert.equal(perms.canManageTeam, false);
  assert.equal(perms.canManageSystem, true);
  assert.equal(perms.canViewActivityLog, true);

  const kpiEmps = getVisibleKPIEmployees(radit, visible);
  assert.equal(kpiEmps.includes('RADIT'), true);
  assert.equal(kpiEmps.includes('MUTIA'), true);
  assert.equal(kpiEmps.includes('NANDA'), true);
  assert.equal(formatEmployeeLabel('RADIT'), 'Radit (ADM)');
});

test('Section Head only sees projects and KPI employees in their own section and cannot manage team', () => {
  const melia = getUserById('melia-trirachma')!;
  const visible = filterProjectsForUser(sampleProjects, melia);
  assert.deepEqual(
    visible.map((p) => p.id),
    ['1', '2', '3', '4', '5']
  );
  assert.deepEqual(getAccessibleSections(melia), ['MTPP']);

  const kpiEmps = getVisibleKPIEmployees(melia, visible);
  assert.deepEqual(kpiEmps, ['MELIA', 'NAUFAL', 'YUDI']);

  const perms = getUserPermissions(melia);
  assert.equal(perms.canViewAllSections, false);
  assert.equal(perms.canCreateProject, true);
  assert.equal(perms.canDeleteProject, true);
  assert.equal(perms.canEditBehaviorScore, true);
  assert.equal(perms.canManageYears, false);
  assert.equal(perms.canManageTeam, false);
  assert.equal(perms.canExportBackupJSON, true);
});

test('PIC/Staff only sees projects matching BOTH their section AND their PIC key (including multi-PIC)', () => {
  const yudi = getUserById('yudi')!;
  const visible = filterProjectsForUser(sampleProjects, yudi);
  // Sees id 2 (YUDI in MTPP) and id 3 (YUDI, NAUFAL in MTPP); excludes id 4 (NAUFAL), id 5 (TBD), and id 10 (YUDI in NPL!)
  assert.deepEqual(
    visible.map((p) => p.id),
    ['2', '3']
  );
  assert.equal(canViewProject(yudi, sampleProjects[9]), false);
  assert.deepEqual(getAccessibleSections(yudi), ['MTPP']);
  assert.deepEqual(getVisibleKPIEmployees(yudi, visible), ['YUDI']);

  const perms = getUserPermissions(yudi);
  assert.equal(perms.canCreateProject, true);
  assert.equal(perms.canEditSupportData, true);
  assert.equal(perms.canDeleteProject, false);
  assert.equal(perms.canEditBehaviorScore, false);
  assert.equal(perms.canManageYears, false);
  assert.equal(perms.canManageTeam, false);
});

test('Selectable PICs for a section include registered active members and exclude inactive/resigned members', () => {
  assert.deepEqual(getSelectablePICsForSection('NPL', []), ['ESA', 'FIFI', 'JAFAR', 'RINI']);
  assert.deepEqual(getSelectablePICsForSection('RTL', []), ['GERRY', 'RIFKY']);
  assert.deepEqual(getSelectablePICsForSection('IMP', []), [
    'AIDA',
    'RUBI',
    'SEKAR',
    'TIARA',
    'YASMIN',
  ]);
  assert.deepEqual(getSelectablePICsForSection('MTPP', []), ['MELIA', 'NAUFAL', 'YUDI']);
  assert.deepEqual(getSelectablePICsForSection('LAB', []), ['MUTIA', 'NANDA']);
  assert.deepEqual(getSelectablePICsForSection('ADM', []), ['RADIT']);

  const usersWithResignedYudi: UserAccount[] = USER_ACCOUNTS.map((u) =>
    u.id === 'yudi' ? { ...u, status: 'inactive', resignedAt: '2026-08-01' } : u
  );
  assert.deepEqual(getSelectablePICsForSection('MTPP', sampleProjects, usersWithResignedYudi), [
    'MELIA',
    'NAUFAL',
  ]);
  assert.match(formatEmployeeLabel('YUDI', usersWithResignedYudi), /Nonaktif/);
});

test('suggestUniquePicKey avoids first-name collision and validateTeamMemberInput enforces unique picKey', () => {
  // YUDI already exists -> suggest YUDI.S for Yudi Santoso
  assert.equal(suggestUniquePicKey('Yudi Santoso', USER_ACCOUNTS), 'YUDI.S');
  // Unique first name -> suggest BUDI
  assert.equal(suggestUniquePicKey('Budi Santoso', USER_ACCOUNTS), 'BUDI');

  const dupResult = validateTeamMemberInput(
    {
      fullName: 'Yudi Santoso',
      picKey: 'YUDI',
      role: 'PIC / Staff',
      section: 'MTPP',
    },
    USER_ACCOUNTS
  );
  assert.equal(dupResult.ok, false);
  assert.match(dupResult.error || '', /sudah digunakan/i);

  const okResult = validateTeamMemberInput(
    {
      fullName: 'Budi Santoso',
      picKey: 'BUDI.S',
      role: 'PIC / Staff',
      section: 'MTPP',
    },
    USER_ACCOUNTS
  );
  assert.equal(okResult.ok, true);
  assert.equal(okResult.cleanedPicKey, 'BUDI.S');
});

test('canDeactivateUser blocks deactivating the last active Manager R&D but allows once replacement exists', () => {
  const blocked = canDeactivateUser('dyah-tantri', USER_ACCOUNTS);
  assert.equal(blocked.ok, false);

  const withReplacementManager: UserAccount[] = [
    ...USER_ACCOUNTS,
    {
      id: 'manager-baru',
      fullName: 'Andi Pratama',
      picKey: 'ANDI',
      role: 'Manager R&D',
      section: 'All',
      title: 'Manager R&D',
      initials: 'AP',
      status: 'active',
    },
  ];
  assert.equal(canDeactivateUser('dyah-tantri', withReplacementManager).ok, true);
  assert.equal(canDeactivateUser('yudi', USER_ACCOUNTS).ok, true);
});

test('applyProjectHandover transfers ONLY active projects, preserves closed/hold history, deduplicates multi-PIC, and appends audit note', () => {
  const stepsFiveDone = Array(SLA_STEPS.length)
    .fill(false)
    .map((_, i) => i < 5);

  const projects: Project[] = [
    makeProject({ id: 'active-1', pic: 'YUDI', status: 'On-Going', steps: stepsFiveDone, notes: 'Trial awal OK' }),
    makeProject({ id: 'overdue-1', pic: 'YUDI, BUDI.S', status: 'Overdue' }),
    makeProject({ id: 'closed-1', pic: 'YUDI', status: 'Completed', notes: 'Selesai tepat waktu' }),
    makeProject({ id: 'hold-1', pic: 'YUDI', status: 'Hold/Cancel' }),
    makeProject({ id: 'other-1', pic: 'NAUFAL', status: 'On-Going' }),
  ];

  const fixedDate = new Date('2026-08-15T10:00:00.000Z');
  const res = applyProjectHandover(projects, 'YUDI', 'BUDI.S', 'Resign akhir bulan', fixedDate);

  assert.equal(res.updatedCount, 2);
  assert.equal(res.skippedClosedCount, 2);

  const pActive = res.updatedProjects.find((p) => p.id === 'active-1')!;
  assert.equal(pActive.pic, 'BUDI.S');
  assert.deepEqual(pActive.picKeys, ['BUDI.S']);
  assert.match(pActive.notes, /Trial awal OK/);
  assert.match(pActive.notes, /\[Handover .*YUDI → BUDI\.S pada tahap 5\/14 — Resign akhir bulan\]/);

  // Multi-PIC deduplicated (was YUDI, BUDI.S -> becomes BUDI.S, not BUDI.S, BUDI.S)
  const pOverdue = res.updatedProjects.find((p) => p.id === 'overdue-1')!;
  assert.equal(pOverdue.pic, 'BUDI.S');
  assert.deepEqual(pOverdue.picKeys, ['BUDI.S']);

  // Closed & Hold/Cancel strictly preserved under YUDI
  const pClosed = res.updatedProjects.find((p) => p.id === 'closed-1')!;
  assert.equal(pClosed.pic, 'YUDI');
  assert.equal(pClosed.notes, 'Selesai tepat waktu');

  const pHold = res.updatedProjects.find((p) => p.id === 'hold-1')!;
  assert.equal(pHold.pic, 'YUDI');

  // Other PIC untouched
  const pOther = res.updatedProjects.find((p) => p.id === 'other-1')!;
  assert.equal(pOther.pic, 'NAUFAL');
});

test('getInitialsForPicKey returns exact directory initials and handles dotted fallback keys', () => {
  assert.equal(getInitialsForPicKey('YUDI'), 'YD');
  assert.equal(getInitialsForPicKey('yudi'), 'YD');
  assert.equal(getInitialsForPicKey('NAUFAL'), 'NF');
  assert.equal(getInitialsForPicKey('MELIA'), 'MT');
  assert.equal(getInitialsForPicKey('DYAH'), 'DT');
  assert.equal(getInitialsForPicKey('JAFAR'), 'JF');
  assert.equal(getInitialsForPicKey('RIFKY'), 'RA');
  assert.equal(getInitialsForPicKey('MUTIA'), 'MU');
  assert.equal(getInitialsForPicKey('NANDA'), 'ND');
  assert.equal(getInitialsForPicKey('RADIT'), 'RD');

  // Dynamic team member with custom initials
  const customTeam: UserAccount[] = [
    ...USER_ACCOUNTS,
    {
      id: 'budi-santoso',
      fullName: 'Budi Santoso',
      picKey: 'BUDI.S',
      role: 'PIC / Staff',
      section: 'MTPP',
      title: 'PIC · MTPP',
      initials: 'BS',
      status: 'active',
    },
  ];
  assert.equal(getInitialsForPicKey('BUDI.S', customTeam), 'BS');

  // Fallback for unregistered/legacy PIC keys
  assert.equal(getInitialsForPicKey('TBD'), 'TB');
  assert.equal(getInitialsForPicKey('ANDI.P'), 'AP');
});

test('1-word username derivation extracts first word cleanly and prevents collisions', () => {
  assert.equal(deriveBaseUsername('Dyah Tantri Fridahni'), 'dyah');
  assert.equal(deriveBaseUsername('Rifky Dwi Ananda'), 'rifky');
  assert.equal(deriveBaseUsername('Melia Trirachma'), 'melia');
  assert.equal(deriveBaseUsername('Yudi'), 'yudi');
  assert.equal(normalizeUsernameInput('  DYAH  '), 'dyah');

  // Every seeded account has a clean 1-word lowercase username without spaces
  USER_ACCOUNTS.forEach((acc) => {
    const uname = getUserUsername(acc);
    assert.ok(uname.length >= 2);
    assert.equal(/\s/.test(uname), false);
    assert.equal(uname, uname.toLowerCase());
  });

  // Collision avoidance for new staff sharing a first name
  assert.equal(suggestUniqueUsername('Dyah Rahmawati', USER_ACCOUNTS), 'dyah2');
  assert.equal(suggestUniqueUsername('Budi Santoso', USER_ACCOUNTS), 'budi');
});

test('normalizeWhatsappNumber converts local 08xx numbers to international 62xx and rejects junk', () => {
  assert.equal(normalizeWhatsappNumber('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('81234567890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('12345'), undefined);
  assert.equal(normalizeWhatsappNumber(''), undefined);
});

test('section filter & label helpers format sections cleanly without duplication and filter PICs accurately', () => {
  assert.equal(formatEmployeeLabelWithSection('RADIT'), 'Radit · ADM');
  assert.equal(formatEmployeeLabelWithSection('DYAH'), 'Dyah Tantri Fridahni (DYAH) · Manager R&D');
  assert.equal(formatEmployeeLabelWithSection('YUDI'), 'Yudi Tri Wicaksono (YUDI) · MTPP');
  assert.equal(formatPicFilterOption('YUDI'), 'YUDI · MTPP');
  assert.equal(formatPicFilterOption('DYAH'), 'DYAH');
  assert.equal(formatPicFilterOption('UNKNOWN'), 'UNKNOWN');

  const sampleKeys = ['YUDI', 'NAUFAL', 'RADIT', 'JAFAR', 'DYAH'];
  assert.deepEqual(getEmployeeSectionOptions(sampleKeys), ['All', 'NPL', 'MTPP', 'ADM']);
  assert.deepEqual(filterEmployeesBySection(sampleKeys, 'All'), sampleKeys);
  assert.deepEqual(filterEmployeesBySection(sampleKeys, 'MTPP'), ['YUDI', 'NAUFAL']);
  assert.deepEqual(filterEmployeesBySection(sampleKeys, 'ADM'), ['RADIT']);
  assert.deepEqual(filterEmployeesBySection(sampleKeys, 'LAB'), []);
});

test('unregistered intern PICs (no login account) are excluded from KPI lists & dashboard analytics while their projects remain in section totals', () => {
  const usersWithInactiveNaufal: UserAccount[] = USER_ACCOUNTS.map((u) =>
    u.id === 'naufal' ? { ...u, status: 'inactive', resignedAt: '2026-07-01' } : u
  );

  // Registered active AND registered inactive accounts remain recognized; unregistered interns & TBD are excluded
  assert.equal(isRegisteredPic('YUDI', usersWithInactiveNaufal), true);
  assert.equal(isRegisteredPic('NAUFAL', usersWithInactiveNaufal), true);
  assert.equal(isRegisteredPic('MAGANG_BUDI', usersWithInactiveNaufal), false);
  assert.equal(isRegisteredPic('TBD', usersWithInactiveNaufal), false);

  const projectsWithIntern: Project[] = [
    makeProject({
      id: 'p-staff-plus-intern',
      kodeProject: 'MTPP26-01',
      section: 'MTPP',
      pic: 'YUDI, MAGANG_BUDI',
      status: 'Completed',
      progress: 100,
      targetPenyelesaian: '2026-03-20',
      steps: Array(SLA_STEPS.length).fill(true),
    }),
    makeProject({
      id: 'p-intern-only',
      kodeProject: 'MTPP26-02',
      section: 'MTPP',
      pic: 'MAGANG_SITI',
      status: 'Completed',
      progress: 100,
      targetPenyelesaian: '2026-03-25',
      steps: Array(SLA_STEPS.length).fill(true),
    }),
    makeProject({
      id: 'p-inactive-staff',
      kodeProject: 'MTPP26-03',
      section: 'MTPP',
      pic: 'NAUFAL',
      status: 'Completed',
      progress: 100,
      targetPenyelesaian: '2026-02-15',
      steps: Array(SLA_STEPS.length).fill(true),
    }),
  ];

  // 1. KPI employee lists exclude interns for both Manager and Section Head, while keeping inactive registered staff with projects
  const dyah = getUserById('dyah-tantri', usersWithInactiveNaufal)!;
  const melia = getUserById('melia-trirachma', usersWithInactiveNaufal)!;
  const managerKpiList = getVisibleKPIEmployees(dyah, projectsWithIntern, usersWithInactiveNaufal);
  const shKpiList = getVisibleKPIEmployees(melia, projectsWithIntern, usersWithInactiveNaufal);

  assert.equal(managerKpiList.includes('MAGANG_BUDI'), false);
  assert.equal(managerKpiList.includes('MAGANG_SITI'), false);
  assert.equal(managerKpiList.includes('YUDI'), true);
  assert.equal(managerKpiList.includes('NAUFAL'), true);

  assert.equal(shKpiList.includes('MAGANG_BUDI'), false);
  assert.equal(shKpiList.includes('MAGANG_SITI'), false);
  assert.equal(shKpiList.includes('YUDI'), true);
  assert.equal(shKpiList.includes('NAUFAL'), true);

  // 2. Dashboard workload matrix, lightweight load, section scorecard, and governance audit exclude interns
  const refDate = new Date('2026-04-15T00:00:00Z');
  const workload = buildTeamWorkloadMatrix(
    projectsWithIntern,
    {},
    '2026',
    usersWithInactiveNaufal,
    refDate
  );
  assert.deepEqual(
    workload.map((r) => r.picKey).sort(),
    ['NAUFAL', 'YUDI']
  );

  const lightLoad = buildLightweightTeamLoadSummary(
    projectsWithIntern,
    usersWithInactiveNaufal,
    refDate
  );
  assert.deepEqual(
    lightLoad.map((r) => r.picKey).sort(),
    ['NAUFAL', 'YUDI']
  );

  const scorecard = buildSectionHealthScorecard(
    projectsWithIntern,
    {},
    '2026',
    ['MTPP'],
    refDate,
    'FULL_YEAR',
    usersWithInactiveNaufal,
    workload
  );
  assert.equal(scorecard.length, 1);
  // Intern-held project is STILL counted in section project totals!
  assert.equal(scorecard[0].totalProjects, 3);
  assert.equal(scorecard[0].completedCount, 3);
  // Only registered PICs count toward activePicCount & avgKpiYtd denominator
  assert.equal(scorecard[0].activePicCount, 2);

  const governance = buildKPIGovernanceAudit(
    projectsWithIntern,
    {},
    '2026',
    ['YUDI', 'NAUFAL', 'MAGANG_BUDI', 'MAGANG_SITI'],
    usersWithInactiveNaufal,
    refDate
  );
  assert.equal(
    governance.missingSupportEmployees.some((e) => e.picKey.startsWith('MAGANG_')),
    false
  );
});



