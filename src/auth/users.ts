import { Project, Role, Section, UserAccount, UserPermissions, WorkSection } from '../types';
import { extractPICs, getActiveStepCounts } from '../utils';

export const WORK_SECTIONS: WorkSection[] = ['NPL', 'RTL', 'IMP', 'MTPP', 'LAB', 'ADM'];

export const SECTION_LABELS: Record<WorkSection, string> = {
  NPL: 'New Product Launch',
  RTL: 'Ready to Launch / Process',
  IMP: 'Improvement',
  MTPP: 'Machine Tools & Packaging',
  LAB: 'Laboratory',
  ADM: 'Admin R&D',
};

export function hasAllSectionAccess(role: Role): boolean {
  return role === 'Manager R&D' || role === 'Admin R&D';
}

export const USER_ACCOUNTS: UserAccount[] = [
  // 1. Manager R&D (Lintas semua section)
  {
    id: 'dyah-tantri',
    username: 'dyah',
    fullName: 'Dyah Tantri Fridahni',
    picKey: 'DYAH',
    role: 'Manager R&D',
    section: 'All',
    title: 'Manager R&D',
    initials: 'DT',
  },

  // 2. Section NPL
  {
    id: 'rini-hapsari',
    username: 'rini',
    fullName: 'Rini Hapsari',
    picKey: 'RINI',
    role: 'Section Head',
    section: 'NPL',
    title: 'NPL Section Head',
    initials: 'RH',
  },
  {
    id: 'jafar',
    username: 'jafar',
    fullName: 'Jafar Efendi',
    picKey: 'JAFAR',
    role: 'PIC / Staff',
    section: 'NPL',
    title: 'NPL Sr. Staff',
    nik: '2140720',
    initials: 'JF',
  },
  {
    id: 'esa',
    username: 'esa',
    fullName: 'Esa Laelani Ismayanti',
    picKey: 'ESA',
    role: 'PIC / Staff',
    section: 'NPL',
    title: 'NPL Sr. Staff',
    nik: '2240794',
    initials: 'ES',
  },
  {
    id: 'fifi',
    username: 'fifi',
    fullName: 'Fifi',
    picKey: 'FIFI',
    role: 'PIC / Staff',
    section: 'NPL',
    title: 'NPL Sr. Staff',
    initials: 'FF',
  },

  // 3. Section RTL
  {
    id: 'rifky-dwi-ananda',
    username: 'rifky',
    fullName: 'Rifky Dwi Ananda',
    picKey: 'RIFKY',
    role: 'Section Head',
    section: 'RTL',
    title: 'RTL Section Head',
    nik: '2221091',
    initials: 'RA',
  },
  {
    id: 'gerry',
    username: 'gerry',
    fullName: 'Gerry Sandy Yudita',
    picKey: 'GERRY',
    role: 'PIC / Staff',
    section: 'RTL',
    title: 'RTL Sr. Staff',
    nik: '2230995',
    initials: 'GR',
  },

  // 4. Section IMP
  {
    id: 'sekar-indraswari',
    username: 'sekar',
    fullName: 'Sekar Indraswari',
    picKey: 'SEKAR',
    role: 'Section Head',
    section: 'IMP',
    title: 'IMP Section Head',
    initials: 'SI',
  },
  {
    id: 'aida',
    username: 'aida',
    fullName: 'Aida',
    picKey: 'AIDA',
    role: 'PIC / Staff',
    section: 'IMP',
    title: 'PIC 1 · IMP',
    initials: 'AI',
  },
  {
    id: 'rubi',
    username: 'rubi',
    fullName: 'Rubiyatun',
    picKey: 'RUBI',
    role: 'PIC / Staff',
    section: 'IMP',
    title: 'Improvement Research Sr. Staff',
    nik: '2230571',
    initials: 'RB',
  },
  {
    id: 'yasmin',
    username: 'yasmin',
    fullName: 'Yasmin',
    picKey: 'YASMIN',
    role: 'PIC / Staff',
    section: 'IMP',
    title: 'PIC 3 · IMP',
    initials: 'YS',
  },
  {
    id: 'tiara',
    username: 'tiara',
    fullName: 'Tiara',
    picKey: 'TIARA',
    role: 'PIC / Staff',
    section: 'IMP',
    title: 'PIC 4 · IMP',
    initials: 'TR',
  },

  // 5. Section MTPP
  {
    id: 'melia-trirachma',
    username: 'melia',
    fullName: 'Melia Trirachma Ningtyas',
    picKey: 'MELIA',
    role: 'Section Head',
    section: 'MTPP',
    title: 'Machine & Tools SH',
    nik: '2150136',
    initials: 'MT',
  },
  {
    id: 'yudi',
    username: 'yudi',
    fullName: 'Yudi Tri Wicaksono',
    picKey: 'YUDI',
    role: 'PIC / Staff',
    section: 'MTPP',
    title: 'Machine, Tools, Plant, Packaging Sr Staff',
    nik: '2140670',
    initials: 'YD',
  },
  {
    id: 'naufal',
    username: 'naufal',
    fullName: 'Naufal',
    picKey: 'NAUFAL',
    role: 'PIC / Staff',
    section: 'MTPP',
    title: 'PIC 2 · MTPP',
    initials: 'NF',
  },

  // 6. Section LAB (Langsung di bawah Manager R&D; siap ditambahkan Section Head di masa depan)
  {
    id: 'mutia',
    username: 'mutia',
    fullName: 'Mutia',
    picKey: 'MUTIA',
    role: 'PIC / Staff',
    section: 'LAB',
    title: 'PIC 1 · LAB',
    initials: 'MU',
  },
  {
    id: 'nanda',
    username: 'nanda',
    fullName: 'Nanda',
    picKey: 'NANDA',
    role: 'PIC / Staff',
    section: 'LAB',
    title: 'PIC 2 · LAB',
    initials: 'ND',
  },

  // 7. Section ADM — Admin R&D (Langsung di bawah Manager R&D; hybrid lintas semua section + workspace sendiri)
  {
    id: 'radit',
    username: 'radit',
    fullName: 'Radit',
    picKey: 'RADIT',
    role: 'Admin R&D',
    section: 'ADM',
    title: 'Admin R&D · ADM',
    initials: 'RD',
  },
];

export function normalizeUsernameInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

/**
 * Extracts a single-word lowercase username from a full name.
 * Multi-word names (e.g. "Dyah Tantri Fridahni") resolve to their first word ("dyah").
 */
export function deriveBaseUsername(fullName: string): string {
  const firstWord = fullName
    .trim()
    .split(/\s+/)
    .map((part) => part.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .find(Boolean);
  return firstWord || '';
}

export function getUserUsername(
  user: Pick<UserAccount, 'username' | 'fullName' | 'picKey'>
): string {
  if (user.username && normalizeUsernameInput(user.username)) {
    return normalizeUsernameInput(user.username);
  }
  const fromName = deriveBaseUsername(user.fullName);
  if (fromName) return fromName;
  return normalizeUsernameInput(user.picKey);
}

export function suggestUniqueUsername(
  fullName: string,
  existingUsers: UserAccount[] = USER_ACCOUNTS,
  excludeUserId?: string
): string {
  const base = deriveBaseUsername(fullName);
  if (!base) return '';
  const used = new Set(
    existingUsers
      .filter((u) => !excludeUserId || u.id !== excludeUserId)
      .map((u) => getUserUsername(u))
      .filter(Boolean)
  );
  if (!used.has(base)) return base;
  let seq = 2;
  while (used.has(`${base}${seq}`)) {
    seq += 1;
  }
  return `${base}${seq}`;
}

export function isUserActive(user: UserAccount): boolean {
  return user.status !== 'inactive';
}

export function getActiveUsers(users: UserAccount[] = USER_ACCOUNTS): UserAccount[] {
  return users.filter(isUserActive);
}

export function normalizeInitials(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 2);
}

export function generateInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'RD';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Single source of truth for avatar initials across Login, Header, Team Management, and Projects Hub:
 * 1. Always resolves from the registered team directory (`user.initials`) when `picKey` matches.
 * 2. Falls back cleanly for legacy/unregistered PIC keys (including dot-separated keys like `BUDI.S` -> `BS`).
 */
export function getInitialsForPicKey(
  picKey: string,
  users: UserAccount[] = USER_ACCOUNTS
): string {
  const clean = picKey.trim();
  if (!clean) return '?';
  const upper = clean.toUpperCase();
  const matched = users.find((u) => u.picKey.trim().toUpperCase() === upper);
  if (matched && matched.initials.trim()) {
    return normalizeInitials(matched.initials) || generateInitials(matched.fullName);
  }
  return generateInitials(clean);
}

export function normalizePicKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, '');
}

export function suggestUniquePicKey(
  fullName: string,
  existingUsers: UserAccount[] = USER_ACCOUNTS
): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.replace(/[^A-Za-z0-9]/g, '').toUpperCase())
    .filter(Boolean);
  if (parts.length === 0) return '';

  const used = new Set(existingUsers.map((u) => u.picKey.trim().toUpperCase()));
  const first = parts[0];
  if (!used.has(first)) return first;

  if (parts.length > 1) {
    const withInitial = `${first}.${parts[parts.length - 1][0]}`;
    if (!used.has(withInitial)) return withInitial;
    const withFullLast = `${first}.${parts[parts.length - 1]}`;
    if (!used.has(withFullLast)) return withFullLast;
  }

  let seq = 2;
  while (used.has(`${first}${seq}`)) {
    seq += 1;
  }
  return `${first}${seq}`;
}

export function generateUserId(
  fullName: string,
  existingUsers: UserAccount[] = USER_ACCOUNTS
): string {
  const base =
    fullName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'member';
  const used = new Set(existingUsers.map((u) => u.id));
  if (!used.has(base)) return base;
  let seq = 2;
  while (used.has(`${base}-${seq}`)) {
    seq += 1;
  }
  return `${base}-${seq}`;
}

export function canDeactivateUser(
  userId: string,
  users: UserAccount[]
): { ok: boolean; error?: string } {
  const target = users.find((u) => u.id === userId);
  if (!target) {
    return { ok: false, error: 'Akun tidak ditemukan.' };
  }
  if (!isUserActive(target)) {
    return { ok: false, error: 'Akun ini sudah berstatus Nonaktif.' };
  }
  if (target.role === 'Manager R&D') {
    const activeManagers = users.filter((u) => u.role === 'Manager R&D' && isUserActive(u));
    if (activeManagers.length <= 1) {
      return {
        ok: false,
        error:
          'Tidak dapat menonaktifkan Manager R&D terakhir yang aktif. Tambahkan atau aktifkan Manager R&D pengganti terlebih dahulu.',
      };
    }
  }
  return { ok: true };
}

export function validateTeamMemberInput(
  input: {
    id?: string;
    fullName: string;
    picKey: string;
    role: UserAccount['role'];
    section: Section;
    email?: string;
  },
  existingUsers: UserAccount[]
): { ok: boolean; error?: string; cleanedPicKey?: string } {
  const cleanName = input.fullName.trim();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Nama lengkap minimal 2 karakter.' };
  }

  const cleanedPicKey = normalizePicKey(input.picKey);
  if (cleanedPicKey.length < 2) {
    return {
      ok: false,
      error: 'Kode PIC minimal 2 karakter (huruf/angka, boleh pakai titik seperti BUDI.S).',
    };
  }
  if (cleanedPicKey === 'TBD') {
    return { ok: false, error: 'Kode PIC "TBD" dicadangkan oleh sistem.' };
  }

  const duplicatePic = existingUsers.find(
    (u) => u.id !== input.id && u.picKey.trim().toUpperCase() === cleanedPicKey
  );
  if (duplicatePic) {
    return {
      ok: false,
      error: `Kode PIC "${cleanedPicKey}" sudah digunakan oleh ${duplicatePic.fullName}. Gunakan kode unik (contoh: ${suggestUniquePicKey(cleanName, existingUsers)}).`,
    };
  }

  if (input.role !== 'Manager R&D' && input.section === 'All') {
    return { ok: false, error: 'Pilih section kerja (NPL, RTL, IMP, MTPP, LAB, atau ADM).' };
  }

  if (input.email && input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return { ok: false, error: 'Format email tidak valid.' };
  }

  // Prevent demoting the last active Manager R&D
  if (input.id) {
    const current = existingUsers.find((u) => u.id === input.id);
    if (current && current.role === 'Manager R&D' && input.role !== 'Manager R&D' && isUserActive(current)) {
      const activeManagers = existingUsers.filter(
        (u) => u.role === 'Manager R&D' && isUserActive(u)
      );
      if (activeManagers.length <= 1) {
        return {
          ok: false,
          error:
            'Tidak dapat mengubah peran Manager R&D terakhir yang aktif. Tambahkan Manager R&D lain terlebih dahulu.',
        };
      }
    }
  }

  return { ok: true, cleanedPicKey };
}

export function buildHandoverNote(
  fromPicKey: string,
  toPicKey: string,
  completedSteps: number,
  totalSteps: number,
  reason?: string,
  nowDate: Date = new Date()
): string {
  const dateLabel = nowDate.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const reasonSuffix = reason && reason.trim() ? ` — ${reason.trim()}` : '';
  return `[Handover ${dateLabel}: ${fromPicKey.trim().toUpperCase()} → ${toPicKey.trim().toUpperCase()} pada tahap ${completedSteps}/${totalSteps}${reasonSuffix}]`;
}

/**
 * Pure project handover utility:
 * - Transfers ONLY active projects (`On-Going` & `Overdue`) belonging to `fromPicKey`
 *   to `toPicKey`.
 * - Strictly preserves `Completed` & `Hold/Cancel` projects under `fromPicKey` so
 *   historical KPI achievements stay accurate.
 * - Handles multi-PIC projects cleanly without duplicating `toPicKey`.
 * - Appends an audit trail line to `notes` for fair KPI review.
 */
export function applyProjectHandover(
  projects: Project[],
  fromPicKey: string,
  toPicKey: string,
  reason?: string,
  nowDate: Date = new Date()
): { updatedCount: number; skippedClosedCount: number; updatedProjects: Project[] } {
  const fromNorm = fromPicKey.trim().toUpperCase();
  const toNorm = toPicKey.trim().toUpperCase();

  if (!fromNorm || !toNorm || fromNorm === toNorm) {
    return { updatedCount: 0, skippedClosedCount: 0, updatedProjects: projects };
  }

  let updatedCount = 0;
  let skippedClosedCount = 0;

  const updatedProjects = projects.map((project) => {
    const currentPics = extractPICs(project.pic);
    if (!currentPics.includes(fromNorm)) {
      return project;
    }

    if (project.status === 'Completed' || project.status === 'Hold/Cancel') {
      skippedClosedCount += 1;
      return project;
    }

    const nextPics = Array.from(
      new Set(currentPics.map((p) => (p === fromNorm ? toNorm : p)))
    );
    const { completed: completedSteps, active: totalSteps } = getActiveStepCounts(project);
    const handoverLine = buildHandoverNote(
      fromNorm,
      toNorm,
      completedSteps,
      totalSteps,
      reason,
      nowDate
    );
    const nextNotes = project.notes?.trim()
      ? `${project.notes.trim()}\n${handoverLine}`
      : handoverLine;

    updatedCount += 1;
    return {
      ...project,
      pic: nextPics.join(', '),
      picKeys: nextPics,
      notes: nextNotes,
      updatedAt: nowDate.toISOString(),
    };
  });

  return { updatedCount, skippedClosedCount, updatedProjects };
}

export function getUserById(
  id: string | null | undefined,
  users: UserAccount[] = USER_ACCOUNTS
): UserAccount | null {
  if (!id) return null;
  return users.find((u) => u.id === id) || null;
}

export function getManagerAccount(users: UserAccount[] = USER_ACCOUNTS): UserAccount {
  return (
    users.find((u) => u.role === 'Manager R&D' && isUserActive(u)) ||
    users.find((u) => u.role === 'Manager R&D') ||
    users[0] ||
    USER_ACCOUNTS[0]
  );
}

export function getUserByPicKey(
  picKey: string,
  users: UserAccount[] = USER_ACCOUNTS
): UserAccount | undefined {
  const normalized = picKey.trim().toUpperCase();
  return users.find((u) => u.picKey.trim().toUpperCase() === normalized);
}

/**
 * Returns `true` if `picKey` matches a registered account in `users`
 * (including inactive historical accounts, while excluding unregistered intern/helper names).
 * When `users` is omitted or empty (e.g. directory-less unit tests), falls back to `true`
 * for any non-empty, non-TBD key.
 */
export function isRegisteredPic(
  picKey: string,
  users?: UserAccount[]
): boolean {
  const clean = picKey.trim().toUpperCase();
  if (!clean || clean === 'TBD') return false;
  if (!users || users.length === 0) return true;
  return Boolean(getUserByPicKey(clean, users));
}

export function formatEmployeeLabel(
  picKey: string,
  users: UserAccount[] = USER_ACCOUNTS
): string {
  const user = getUserByPicKey(picKey, users);
  if (!user) return picKey;
  const inactiveSuffix = isUserActive(user) ? '' : ' · Nonaktif';
  if (user.fullName.toUpperCase() === user.picKey.toUpperCase()) {
    const scopeText = user.section === 'All' ? user.role : user.section;
    return `${user.fullName} (${scopeText})${inactiveSuffix}`;
  }
  return `${user.fullName} (${user.picKey})${inactiveSuffix}`;
}

export function formatEmployeeLabelWithSection(
  picKey: string,
  users: UserAccount[] = USER_ACCOUNTS
): string {
  const user = getUserByPicKey(picKey, users);
  if (!user) return picKey;
  const inactiveSuffix = isUserActive(user) ? '' : ' · Nonaktif';
  const sectionText = user.section === 'All' ? user.role : user.section;
  if (user.fullName.toUpperCase() === user.picKey.toUpperCase()) {
    return `${user.fullName} · ${sectionText}${inactiveSuffix}`;
  }
  return `${user.fullName} (${user.picKey}) · ${sectionText}${inactiveSuffix}`;
}

export function formatPicFilterOption(
  picKey: string,
  users: UserAccount[] = USER_ACCOUNTS
): string {
  const user = getUserByPicKey(picKey, users);
  if (!user || user.section === 'All') return picKey;
  return `${picKey} · ${user.section}`;
}

export function getEmployeeSectionOptions(
  picKeys: string[],
  users: UserAccount[] = USER_ACCOUNTS
): Section[] {
  const found = new Set<WorkSection>();
  picKeys.forEach((picKey) => {
    const user = getUserByPicKey(picKey, users);
    if (user && user.section !== 'All') {
      found.add(user.section);
    }
  });
  const ordered = WORK_SECTIONS.filter((sec) => found.has(sec));
  return ['All', ...ordered];
}

export function filterEmployeesBySection(
  picKeys: string[],
  section: Section,
  users: UserAccount[] = USER_ACCOUNTS
): string[] {
  if (!section || section === 'All') return picKeys;
  return picKeys.filter((picKey) => getUserByPicKey(picKey, users)?.section === section);
}

export function normalizeWhatsappNumber(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  let digits = raw.replace(/[^\d+]/g, '').trim();
  if (!digits) return undefined;
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  }
  digits = digits.replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  if (digits.length < 8 || digits.length > 16) {
    return undefined;
  }
  return digits;
}

export function getUserPermissions(user: UserAccount): UserPermissions {
  const isManager = user.role === 'Manager R&D';
  const isAdmin = user.role === 'Admin R&D';
  const isSectionHead = user.role === 'Section Head';
  return {
    canViewAllSections: isManager || isAdmin,
    canCreateProject: true,
    canImportExcel: isManager || isAdmin || isSectionHead,
    canReplaceExcelImport: isManager || isAdmin,
    canDeleteProject: isManager || isAdmin || isSectionHead,
    canEditSupportData: true,
    canEditBehaviorScore: isManager || isSectionHead,
    canManageYears: isManager || isAdmin,
    canManageTeam: isManager,
    canManageSystem: isAdmin,
    canViewActivityLog: isManager || isAdmin,
    canExportBackupJSON: isManager || isAdmin || isSectionHead,
  };
}

export function getAccessibleSections(user: UserAccount): Section[] {
  if (hasAllSectionAccess(user.role)) {
    return ['All', ...WORK_SECTIONS];
  }
  return [user.section];
}

export function canViewProject(user: UserAccount, project: Project): boolean {
  if (hasAllSectionAccess(user.role)) {
    return true;
  }
  if (user.role === 'Section Head') {
    return project.section === user.section;
  }
  // PIC / Staff: must match both their section AND contain their exact PIC key
  if (project.section !== user.section) {
    return false;
  }
  const projectPics = extractPICs(project.pic);
  return projectPics.includes(user.picKey.trim().toUpperCase());
}

export function filterProjectsForUser(projects: Project[], user: UserAccount): Project[] {
  return projects.filter((p) => canViewProject(user, p));
}

export function getVisibleKPIEmployees(
  user: UserAccount,
  scopedProjects: Project[],
  users: UserAccount[] = USER_ACCOUNTS
): string[] {
  if (user.role === 'PIC / Staff') {
    return [user.picKey];
  }

  const keys = new Set<string>();

  if (hasAllSectionAccess(user.role)) {
    // Active team members (including Admin R&D, Section Heads, PICs) + any registered historical PIC in projects
    // (excludes unregistered intern/helper names that have no login account)
    users
      .filter((u) => u.role !== 'Manager R&D' && isUserActive(u))
      .forEach((u) => keys.add(u.picKey));
    scopedProjects.forEach((p) => {
      extractPICs(p.pic).forEach((pic) => {
        if (isRegisteredPic(pic, users)) keys.add(pic);
      });
    });
  } else {
    // Section Head: active accounts in their section + any registered PIC in their section's projects
    users
      .filter((u) => u.section === user.section && isUserActive(u))
      .forEach((u) => keys.add(u.picKey));
    scopedProjects
      .filter((p) => p.section === user.section)
      .forEach((p) => {
        extractPICs(p.pic).forEach((pic) => {
          if (isRegisteredPic(pic, users)) keys.add(pic);
        });
      });
  }

  return Array.from(keys).sort();
}

export function getSelectablePICsForSection(
  section: WorkSection,
  allProjects: Project[],
  users: UserAccount[] = USER_ACCOUNTS
): string[] {
  const inactiveKeys = new Set(
    users.filter((u) => !isUserActive(u)).map((u) => u.picKey.trim().toUpperCase())
  );
  const keys = new Set<string>();

  users
    .filter((u) => u.section === section && isUserActive(u))
    .forEach((u) => keys.add(u.picKey.trim().toUpperCase()));

  allProjects
    .filter((p) => p.section === section)
    .forEach((p) => {
      extractPICs(p.pic).forEach((pic) => {
        if (pic && pic !== 'TBD' && !inactiveKeys.has(pic)) {
          keys.add(pic);
        }
      });
    });

  return Array.from(keys).sort();
}
