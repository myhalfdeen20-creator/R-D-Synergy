import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  History,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ActivityLogEntry,
  PicProjectCounts,
  Project,
  Role,
  Section,
  UserAccount,
  WorkSection,
} from '../types';
import {
  SECTION_LABELS,
  WORK_SECTIONS,
  canDeactivateUser,
  generateInitials,
  generateUserId,
  getUserUsername,
  isUserActive,
  normalizeInitials,
  normalizePicKey,
  normalizeWhatsappNumber,
  suggestUniquePicKey,
  suggestUniqueUsername,
  validateTeamMemberInput,
} from '../auth/users';
import { cn, extractPICs, getEffectiveProjectStatus, getWibTodayISO } from '../utils';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { ActivityLogPanel } from './ActivityLogPanel';

interface TeamManagementProps {
  users: UserAccount[];
  allProjects: Project[];
  allYearsPicCounts?: Record<string, PicProjectCounts> | null;
  onFetchPicCounts?: (picKey: string) => Promise<PicProjectCounts>;
  onFetchActivityLogs?: (limit?: number) => Promise<ActivityLogEntry[]>;
  selectedYear?: string;
  currentUserId: string;
  onSaveUsers: (nextUsers: UserAccount[]) => Promise<void> | void;
  onResetUserPassword?: (user: UserAccount) => Promise<{ username: string }>;
  onDeactivateWithHandover: (params: {
    userId: string;
    targetPicKey?: string;
    reason?: string;
  }) => Promise<{ updatedCount: number; skippedClosedCount: number }>;
  showDefaultPasswordSecretWarning?: boolean;
  onDismissDefaultPasswordSecretWarning?: () => void;
}

const ROLES: Role[] = ['PIC / Staff', 'Section Head', 'Admin R&D', 'Manager R&D'];

export function TeamManagement({
  users,
  allProjects,
  allYearsPicCounts,
  onFetchPicCounts,
  onFetchActivityLogs,
  selectedYear,
  currentUserId,
  onSaveUsers,
  onResetUserPassword,
  onDeactivateWithHandover,
  showDefaultPasswordSecretWarning = false,
  onDismissDefaultPasswordSecretWarning,
}: TeamManagementProps) {
  const isDesktop = useIsDesktop();
  const [activeSubTab, setActiveSubTab] = useState<'directory' | 'activity'>('directory');
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Targeted on-demand all-years counts for the user currently being edited or handed over
  const [focusedPicCounts, setFocusedPicCounts] = useState<Record<string, PicProjectCounts>>({});
  const [isLoadingFocusedCounts, setIsLoadingFocusedCounts] = useState(false);

  // Add / Edit Member Modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [formFullName, setFormFullName] = useState('');
  const [formPicKey, setFormPicKey] = useState('');
  const [picKeyManuallyEdited, setPicKeyManuallyEdited] = useState(false);
  const [formInitials, setFormInitials] = useState('');
  const [initialsManuallyEdited, setInitialsManuallyEdited] = useState(false);
  const [formRole, setFormRole] = useState<Role>('PIC / Staff');
  const [formSection, setFormSection] = useState<WorkSection>('NPL');
  const [formNik, setFormNik] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formError, setFormError] = useState('');
  const [isSavingMember, setIsSavingMember] = useState(false);

  // Deactivate + Handover Wizard Modal state
  const [handoverUser, setHandoverUser] = useState<UserAccount | null>(null);
  const [replacementPicKey, setReplacementPicKey] = useState<string>('');
  const [handoverReason, setHandoverReason] = useState('Resign / serah terima tugas');
  const [handoverError, setHandoverError] = useState('');
  const [isSubmittingHandover, setIsSubmittingHandover] = useState(false);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [confirmResetUserId, setConfirmResetUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!isFormOpen && !handoverUser) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (handoverUser && !isSubmittingHandover) {
          e.preventDefault();
          setHandoverUser(null);
        } else if (isFormOpen && !isSavingMember) {
          e.preventDefault();
          setIsFormOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFormOpen, isSavingMember, handoverUser, isSubmittingHandover]);

  const ensurePicAllYearsCounts = (picKey: string) => {
    const upper = picKey.trim().toUpperCase();
    if (!upper || !onFetchPicCounts || allYearsPicCounts?.[upper] || focusedPicCounts[upper]) {
      return;
    }
    setIsLoadingFocusedCounts(true);
    void onFetchPicCounts(upper)
      .then((counts) => {
        setFocusedPicCounts((prev) => ({ ...prev, [upper]: counts }));
      })
      .catch(() => {
        // Fallback to current-year counts if fetch fails
      })
      .finally(() => {
        setIsLoadingFocusedCounts(false);
      });
  };

  // Compute table counts from the active year's projects; all-years counts are fetched per-PIC on demand
  // (cached in allYearsPicCounts / focusedPicCounts) when opening Edit or Handover modals.
  const projectCountsByPic = useMemo<Record<string, PicProjectCounts>>(() => {
    const counts: Record<string, PicProjectCounts> = {};
    allProjects.forEach((p) => {
      const pics = extractPICs(p.pic);
      const effectiveStatus = getEffectiveProjectStatus(p);
      const isClosed = effectiveStatus === 'Completed' || effectiveStatus === 'Hold/Cancel';
      pics.forEach((pic) => {
        const key = pic.toUpperCase();
        if (!counts[key]) counts[key] = { active: 0, closed: 0 };
        if (isClosed) counts[key].closed += 1;
        else counts[key].active += 1;
      });
    });
    return counts;
  }, [allProjects]);

  const countsScopeLabel =
    selectedYear && selectedYear !== 'All' ? selectedYear : 'Semua Thn';

  const summary = useMemo(() => {
    const active = users.filter(isUserActive).length;
    const inactive = users.length - active;
    const activeManagers = users.filter((u) => u.role === 'Manager R&D' && isUserActive(u)).length;
    const activeHeads = users.filter((u) => u.role === 'Section Head' && isUserActive(u)).length;
    return { total: users.length, active, inactive, activeManagers, activeHeads };
  }, [users]);

  const sectionTabs = useMemo(() => {
    const baseUsers = users.filter((u) => {
      if (statusFilter === 'active' && !isUserActive(u)) return false;
      if (statusFilter === 'inactive' && isUserActive(u)) return false;
      return true;
    });
    const tabs: { id: string; label: string; count: number }[] = [
      { id: 'ALL', label: 'Semua', count: baseUsers.length },
      {
        id: 'All',
        label: 'Manager',
        count: baseUsers.filter((u) => u.section === 'All').length,
      },
      ...WORK_SECTIONS.map((sec) => ({
        id: sec,
        label: sec,
        count: baseUsers.filter((u) => u.section === sec).length,
      })),
    ];
    return tabs;
  }, [users, statusFilter]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'active' && !isUserActive(u)) return false;
      if (statusFilter === 'inactive' && isUserActive(u)) return false;
      if (sectionFilter !== 'ALL' && u.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        getUserUsername(u).toLowerCase().includes(q) ||
        u.picKey.toLowerCase().includes(q) ||
        (u.nik || '').toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.section.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.whatsappNumber || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, sectionFilter, statusFilter]);

  const groupedUsers = useMemo(() => {
    const groups: { key: string; title: string; subtitle: string; members: UserAccount[] }[] = [];

    const managers = filteredUsers.filter((u) => u.role === 'Manager R&D');
    if (managers.length > 0) {
      groups.push({
        key: 'MANAGER',
        title: 'Manager R&D',
        subtitle: 'Akses penuh seluruh section & manajemen tim',
        members: managers,
      });
    }

    const crossSectionAdmins = filteredUsers.filter(
      (u) => u.role === 'Admin R&D' && u.section === 'All'
    );
    if (crossSectionAdmins.length > 0) {
      groups.push({
        key: 'ADMIN',
        title: 'Admin R&D',
        subtitle: 'Lintas semua section · Input proyek, Support Data KPI & export laporan',
        members: crossSectionAdmins,
      });
    }

    WORK_SECTIONS.forEach((sec) => {
      const secMembers = filteredUsers
        .filter((u) => u.role !== 'Manager R&D' && u.section === sec)
        .sort((a, b) => {
          if (isUserActive(a) !== isUserActive(b)) return isUserActive(a) ? -1 : 1;
          const rank = (r: Role) =>
            r === 'Section Head' ? 0 : r === 'Admin R&D' ? 1 : 2;
          if (rank(a.role) !== rank(b.role)) return rank(a.role) - rank(b.role);
          return a.fullName.localeCompare(b.fullName);
        });
      if (secMembers.length > 0) {
        groups.push({
          key: sec,
          title: `Section ${sec}`,
          subtitle:
            sec === 'ADM'
              ? `${SECTION_LABELS[sec]} · Akses operasional lintas section`
              : SECTION_LABELS[sec],
          members: secMembers,
        });
      }
    });

    return groups;
  }, [filteredUsers]);

  const openAddModal = () => {
    setEditingUser(null);
    setFormFullName('');
    setFormPicKey('');
    setPicKeyManuallyEdited(false);
    setFormInitials('');
    setInitialsManuallyEdited(false);
    setFormRole('PIC / Staff');
    setFormSection('NPL');
    setFormNik('');
    setFormTitle('');
    setFormEmail('');
    setFormWhatsapp('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (user: UserAccount) => {
    setEditingUser(user);
    setFormFullName(user.fullName);
    setFormPicKey(user.picKey);
    setPicKeyManuallyEdited(true);
    setFormInitials(user.initials);
    setInitialsManuallyEdited(true);
    setFormRole(user.role);
    setFormSection(user.section === 'All' ? 'NPL' : user.section);
    setFormNik(user.nik || '');
    setFormTitle(user.title);
    setFormEmail(user.email || '');
    setFormWhatsapp(user.whatsappNumber || '');
    setFormError('');
    setIsFormOpen(true);
    ensurePicAllYearsCounts(user.picKey);
  };

  const handleFullNameChange = (val: string) => {
    setFormFullName(val);
    setFormError('');
    if (!editingUser && !picKeyManuallyEdited) {
      setFormPicKey(suggestUniquePicKey(val, users));
    }
    if (!editingUser && !initialsManuallyEdited) {
      setFormInitials(val.trim() ? generateInitials(val) : '');
    }
  };

  const handleSubmitMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveSection: Section = formRole === 'Manager R&D' ? 'All' : formSection;
    const validation = validateTeamMemberInput(
      {
        id: editingUser?.id,
        fullName: formFullName,
        picKey: formPicKey,
        role: formRole,
        section: effectiveSection,
        email: formEmail,
      },
      users
    );

    if (!validation.ok || !validation.cleanedPicKey) {
      setFormError(validation.error || 'Data anggota belum lengkap.');
      return;
    }

    const defaultTitle =
      formRole === 'Manager R&D'
        ? 'Manager R&D'
        : formRole === 'Admin R&D'
        ? `Admin R&D · ${effectiveSection}`
        : formRole === 'Section Head'
        ? `${effectiveSection} Section Head`
        : `PIC · ${effectiveSection}`;

    const cleanName = formFullName.trim();
    const cleanNik = formNik.trim() || undefined;
    const cleanEmail = formEmail.trim() || undefined;
    const cleanWhatsapp = normalizeWhatsappNumber(formWhatsapp);
    const cleanTitle = formTitle.trim() || defaultTitle;
    const cleanInitials = normalizeInitials(formInitials) || generateInitials(cleanName);

    setIsSavingMember(true);
    setFormError('');
    try {
      if (editingUser) {
        const nextUsers = users.map((u) =>
          u.id === editingUser.id
            ? {
                ...u,
                fullName: cleanName,
                picKey: validation.cleanedPicKey!,
                role: formRole,
                section: effectiveSection,
                nik: cleanNik,
                title: cleanTitle,
                initials: cleanInitials,
                email: cleanEmail,
                whatsappNumber: cleanWhatsapp,
              }
            : u
        );
        await onSaveUsers(nextUsers);
        setBannerMessage({
          type: 'success',
          text: `Data ${cleanName} (${validation.cleanedPicKey}) berhasil diperbarui.`,
        });
      } else {
        const assignedUsername = suggestUniqueUsername(cleanName, users);
        const newUser: UserAccount = {
          id: generateUserId(cleanName, users),
          username: assignedUsername,
          fullName: cleanName,
          picKey: validation.cleanedPicKey,
          role: formRole,
          section: effectiveSection,
          nik: cleanNik,
          title: cleanTitle,
          initials: cleanInitials,
          email: cleanEmail,
          whatsappNumber: cleanWhatsapp,
          status: 'active',
          joinedAt: getWibTodayISO(),
          mustChangePassword: true,
        };
        await onSaveUsers([...users, newUser]);
        setBannerMessage({
          type: 'success',
          text: `${cleanName} (@${assignedUsername}) berhasil ditambahkan ke ${
            effectiveSection === 'All' ? 'Manager R&D' : `Section ${effectiveSection}`
          }.`,
        });
      }

      setIsFormOpen(false);
      setEditingUser(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan data anggota tim. Silakan coba lagi.'
      );
    } finally {
      setIsSavingMember(false);
    }
  };

  const handleResetPassword = async (member: UserAccount) => {
    if (!onResetUserPassword || resettingUserId) return;
    setResettingUserId(member.id);
    setConfirmResetUserId(null);
    setBannerMessage(null);
    try {
      const res = await onResetUserPassword(member);
      setBannerMessage({
        type: 'success',
        text: `Kata sandi ${member.fullName} (@${res.username}) berhasil direset ke kata sandi awal.`,
      });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mereset kata sandi akun.',
      });
    } finally {
      setResettingUserId(null);
    }
  };

  const openHandoverWizard = (user: UserAccount) => {
    const check = canDeactivateUser(user.id, users);
    if (!check.ok) {
      setBannerMessage({
        type: 'error',
        text: check.error || 'Akun tidak dapat dinonaktifkan.',
      });
      return;
    }

    const candidates = users.filter((u) => u.id !== user.id && isUserActive(u));
    const sameSectionCandidate = candidates.find(
      (u) => u.section === user.section && u.role !== 'Manager R&D'
    );
    setHandoverUser(user);
    setReplacementPicKey(sameSectionCandidate?.picKey || candidates[0]?.picKey || '');
    setHandoverReason('Resign / serah terima tugas');
    setHandoverError('');
    ensurePicAllYearsCounts(user.picKey);
  };

  const handleConfirmDeactivate = async () => {
    if (!handoverUser) return;
    setIsSubmittingHandover(true);
    setHandoverError('');
    try {
      const upperKey = handoverUser.picKey.toUpperCase();
      const counts =
        allYearsPicCounts?.[upperKey] ||
        focusedPicCounts[upperKey] ||
        projectCountsByPic[upperKey] || {
          active: 0,
          closed: 0,
        };
      const result = await onDeactivateWithHandover({
        userId: handoverUser.id,
        targetPicKey: counts.active > 0 && replacementPicKey ? replacementPicKey : undefined,
        reason: handoverReason.trim() || undefined,
      });

      const handoverSummary =
        result.updatedCount > 0 && replacementPicKey
          ? ` ${result.updatedCount} proyek aktif dipindahkan ke ${replacementPicKey} (catatan handover otomatis tersimpan).`
          : '';
      const closedSummary =
        result.skippedClosedCount > 0
          ? ` ${result.skippedClosedCount} proyek selesai/ditunda tetap dipertahankan atas nama ${handoverUser.picKey} demi akurasi KPI historis.`
          : '';

      setBannerMessage({
        type: 'success',
        text: `${handoverUser.fullName} telah dinonaktifkan.${handoverSummary}${closedSummary}`,
      });
      setHandoverUser(null);
    } catch (err) {
      setHandoverError(
        err instanceof Error ? err.message : 'Gagal menonaktifkan akun dan memindahkan proyek.'
      );
    } finally {
      setIsSubmittingHandover(false);
    }
  };

  const handleReactivateUser = async (user: UserAccount) => {
    try {
      const nextUsers = users.map((u) =>
        u.id === user.id
          ? {
              ...u,
              status: 'active' as const,
              resignedAt: undefined,
            }
          : u
      );
      await onSaveUsers(nextUsers);
      setBannerMessage({
        type: 'success',
        text: `${user.fullName} (${user.picKey}) diaktifkan kembali dan dapat login serta dipilih sebagai PIC.`,
      });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Gagal mengaktifkan kembali akun anggota.',
      });
    }
  };

  const editingUserKey = editingUser?.picKey.toUpperCase() || '';
  const editingUserCounts = editingUser
    ? allYearsPicCounts?.[editingUserKey] ||
      focusedPicCounts[editingUserKey] ||
      projectCountsByPic[editingUserKey] || { active: 0, closed: 0 }
    : { active: 0, closed: 0 };

  const editingUserProjectCount = editingUserCounts.active + editingUserCounts.closed;

  const handoverUserKey = handoverUser?.picKey.toUpperCase() || '';
  const handoverCounts = handoverUser
    ? allYearsPicCounts?.[handoverUserKey] ||
      focusedPicCounts[handoverUserKey] ||
      projectCountsByPic[handoverUserKey] || { active: 0, closed: 0 }
    : { active: 0, closed: 0 };

  const handoverScopeLabel =
    handoverUser &&
    (allYearsPicCounts?.[handoverUserKey] || focusedPicCounts[handoverUserKey])
      ? 'Semua Thn'
      : countsScopeLabel;

  const handoverCandidates = useMemo(() => {
    if (!handoverUser)
      return { sameSection: [] as UserAccount[], otherSections: [] as UserAccount[] };
    const actives = users.filter((u) => u.id !== handoverUser.id && isUserActive(u));
    const sameSection = actives.filter(
      (u) => u.section === handoverUser.section && u.role !== 'Manager R&D'
    );
    const otherSections = actives.filter((u) => !sameSection.some((s) => s.id === u.id));
    return { sameSection, otherSections };
  }, [handoverUser, users]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F8F9FB]">
      {/* Compact Flush Workspace Bar (Matches Projects Hub & Performance KPI) */}
      <div
        data-tour="team-header"
        className="bg-white border-b border-slate-200/80 px-4 sm:px-6 shrink-0"
      >
        <div className="w-full">
          {/* Top Row: Compact Sub-View Toggle + Summary + Search/CTA */}
          <div className="py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center justify-between gap-3 min-w-0 flex-wrap">
              {onFetchActivityLogs && (
                <div
                  role="tablist"
                  aria-label="Sub-menu Tim dan Akun"
                  className="inline-flex items-center gap-1 bg-[#F3F4F8] p-0.5 rounded-lg shrink-0"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="team-tab-directory"
                    aria-selected={activeSubTab === 'directory'}
                    onClick={() => setActiveSubTab('directory')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap',
                      activeSubTab === 'directory'
                        ? 'bg-white text-[#B91C26] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    <Users className="w-3.5 h-3.5" />
                    Direktori Tim
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="team-tab-activity"
                    aria-selected={activeSubTab === 'activity'}
                    onClick={() => setActiveSubTab('activity')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap',
                      activeSubTab === 'activity'
                        ? 'bg-white text-[#B91C26] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    <History className="w-3.5 h-3.5" />
                    Riwayat Aktivitas
                  </button>
                </div>
              )}

              {activeSubTab === 'directory' && (
                <div className="flex items-center gap-2 flex-wrap min-w-0 text-xs text-slate-500 tabular-nums">
                  <span>
                    <strong className="font-semibold text-slate-900">{summary.active}</strong> anggota
                    aktif
                  </span>
                  {summary.inactive > 0 && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span>{summary.inactive} nonaktif</span>
                    </>
                  )}
                  <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden sm:inline">
                    {summary.activeManagers + summary.activeHeads} pimpinan
                  </span>
                </div>
              )}

              {activeSubTab === 'directory' && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="sm:hidden inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Tambah
                </button>
              )}
            </div>

            {activeSubTab === 'directory' && (
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-none sm:w-64 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    aria-label="Cari anggota tim"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, PIC, NIK, WA, atau email..."
                    className="w-full pl-8 pr-3 py-1.5 bg-[#F7F8FA] border border-slate-200/80 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Filter status anggota"
                  className="inline-flex bg-slate-100/90 p-0.5 rounded-lg shrink-0"
                >
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'active', label: 'Aktif' },
                      { id: 'inactive', label: 'Nonaktif' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={statusFilter === opt.id}
                      onClick={() => setStatusFilter(opt.id)}
                      className={cn(
                        'px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                        statusFilter === opt.id
                          ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={openAddModal}
                  className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Tambah Anggota
                </button>
              </div>
            )}
          </div>

          {/* Bottom Row: Clean Horizontal Section Filter Tabs */}
          {activeSubTab === 'directory' && (
            <div className="relative border-t border-slate-100">
              <div
                role="tablist"
                aria-label="Filter section tim"
                className="flex items-center gap-4 sm:gap-5 overflow-x-auto pr-7 lg:pr-0"
              >
                {sectionTabs.map((tab) => {
                  const isSelected = sectionFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSectionFilter(tab.id)}
                      className={cn(
                        'relative py-2.5 text-xs transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer',
                        isSelected
                          ? 'font-semibold text-slate-900'
                          : 'font-medium text-slate-500 hover:text-slate-800'
                      )}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={cn('ml-1', isSelected ? 'text-[#D9232E]' : 'text-slate-400')}
                      >
                        ({tab.count})
                      </span>
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D9232E] rounded-full"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="md:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-white via-white/85 to-transparent"
              />
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Main Content (Full-Width Workspace) */}
      <div className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6 py-4 sm:py-5">
        <div className="w-full space-y-4">
          {activeSubTab === 'activity' && onFetchActivityLogs ? (
            <ActivityLogPanel
              onFetchLogs={onFetchActivityLogs}
              readOnlyNotice={true}
            />
          ) : (
            <>
          {showDefaultPasswordSecretWarning && (
            <div
              role="status"
              data-testid="default-password-secret-warning"
              className="px-3.5 py-2.5 rounded-xl border border-amber-200 bg-amber-50/90 text-amber-900 text-xs flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  <strong>Pengaturan Produksi:</strong> Secret{' '}
                  <code className="px-1 py-0.5 rounded bg-amber-100 font-mono text-[11px]">
                    DEFAULT_USER_PASSWORD
                  </code>{' '}
                  belum dikonfigurasi di server. Atur melalui Cloudflare Secrets agar akun baru atau reset tidak memakai kata sandi bawaan.
                </span>
              </div>
              {onDismissDefaultPasswordSecretWarning && (
                <button
                  type="button"
                  aria-label="Tutup peringatan pengaturan produksi"
                  onClick={onDismissDefaultPasswordSecretWarning}
                  className="text-amber-700 hover:text-amber-950 shrink-0 p-0.5 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Inline Feedback Banner */}
          {bannerMessage && (
            <div
              role="alert"
              data-testid="team-feedback-banner"
              className={cn(
                'px-4 py-3 rounded-xl border flex items-start justify-between gap-3 text-xs font-medium',
                bannerMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              )}
            >
              <div className="flex items-start gap-2">
                {bannerMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span>{bannerMessage.text}</span>
              </div>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => setBannerMessage(null)}
                className="text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Unified Team Directory (Single Table on Desktop, Clean Cards on Mobile) */}
          {groupedUsers.length === 0 ? (
            <div className="bg-white border border-slate-200/80 rounded-xl p-10 text-center space-y-2">
              <Users className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Tidak ada anggota yang sesuai filter
              </p>
              <p className="text-xs text-slate-500">
                Ubah kata kunci pencarian atau filter status untuk melihat anggota lainnya.
              </p>
            </div>
          ) : isDesktop ? (
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-xs text-left border-collapse">
                  <thead className="bg-[#FAFAFC] text-slate-500 border-b border-slate-200/80 text-[11px] font-medium">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Nama &amp; Akun</th>
                      <th className="px-3 py-2.5 w-32 font-medium">Kode PIC &amp; NIK</th>
                      <th className="px-3 py-2.5 w-52 font-medium">Peran &amp; Jabatan</th>
                      <th className="px-3 py-2.5 w-44 font-medium">
                        Beban Proyek ({countsScopeLabel})
                      </th>
                      <th className="px-3 py-2.5 w-24 font-medium">Status</th>
                      <th className="px-4 py-2.5 w-64 text-right font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {groupedUsers.map((group) => (
                      <React.Fragment key={group.key}>
                        <tr className="bg-[#F7F8FA] border-y border-slate-200/70">
                          <td colSpan={6} className="px-4 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-semibold text-slate-800">
                                  {group.title}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[11px] text-slate-500 truncate">
                                  {group.subtitle}
                                </span>
                              </div>
                              <span className="text-[11px] font-medium text-slate-400 tabular-nums shrink-0">
                                {group.members.length} orang
                              </span>
                            </div>
                          </td>
                        </tr>

                        {group.members.map((member) => {
                          const active = isUserActive(member);
                          const counts = projectCountsByPic[member.picKey.toUpperCase()] || {
                            active: 0,
                            closed: 0,
                          };
                          const isSelf = member.id === currentUserId;

                          return (
                            <tr
                              key={member.id}
                              data-testid={`team-row-${member.id}`}
                              className={cn(
                                'transition-colors',
                                active
                                  ? 'bg-white hover:bg-slate-50/70'
                                  : 'bg-slate-50/60 text-slate-400'
                              )}
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div
                                    className={cn(
                                      'w-8 h-8 rounded-lg font-semibold text-xs flex items-center justify-center shrink-0',
                                      !active
                                        ? 'bg-slate-200 text-slate-500'
                                        : member.role === 'Manager R&D'
                                        ? 'bg-[#D9232E] text-white'
                                        : 'bg-slate-100 text-slate-700'
                                    )}
                                  >
                                    {member.initials}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={cn(
                                          'font-semibold text-[13px] truncate',
                                          active ? 'text-slate-900' : 'text-slate-500 line-through'
                                        )}
                                      >
                                        {member.fullName}
                                      </span>
                                      {isSelf && (
                                        <span className="text-[10px] font-semibold text-[#B91C26] bg-[#FEF2F2] px-1.5 py-0.5 rounded">
                                          Anda
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-400 truncate">
                                      <span className="font-mono text-slate-600">
                                        @{getUserUsername(member)}
                                      </span>
                                      <span aria-hidden="true" className="mx-1 text-slate-300">
                                        ·
                                      </span>
                                      <span>{member.email || 'Email belum diatur'}</span>
                                      {member.whatsappNumber && (
                                        <>
                                          <span aria-hidden="true" className="mx-1 text-slate-300">
                                            ·
                                          </span>
                                          <span className="text-emerald-700 font-mono">
                                            WA +{member.whatsappNumber}
                                          </span>
                                        </>
                                      )}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="px-3 py-2.5 font-mono">
                                <div className="text-[11px] font-semibold text-slate-700">
                                  {member.picKey}
                                </div>
                                <div className="text-[10.5px] text-slate-400 tabular-nums">
                                  {member.nik ? `NIK ${member.nik}` : 'NIK —'}
                                </div>
                              </td>

                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-slate-700 flex items-center gap-1">
                                  {member.role === 'Manager R&D' && (
                                    <ShieldCheck className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
                                  )}
                                  <span>{member.role}</span>
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {member.title}
                                </div>
                              </td>

                              <td className="px-3 py-2.5 tabular-nums">
                                <div className="flex items-center gap-2 text-[11px]">
                                  <span
                                    className={cn(
                                      'font-semibold',
                                      counts.active > 0 ? 'text-amber-700' : 'text-slate-400'
                                    )}
                                  >
                                    {counts.active} Aktif
                                  </span>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-500">{counts.closed} Selesai</span>
                                </div>
                              </td>

                              <td className="px-3 py-2.5">
                                {active ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    Aktif
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                                    Nonaktif
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-2.5 text-right">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(member)}
                                    aria-label={`Edit ${member.fullName}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-[11px] font-medium transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Edit
                                  </button>
                                  {active && onResetUserPassword && (
                                    confirmResetUserId === member.id ? (
                                      <span className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={resettingUserId === member.id}
                                          onClick={() => handleResetPassword(member)}
                                          aria-label={`Konfirmasi reset kata sandi ${member.fullName}`}
                                          className="inline-flex items-center px-2 py-1 rounded-md bg-[#D9232E] hover:bg-[#B91C26] text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                        >
                                          Yakin Reset?
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmResetUserId(null)}
                                          className="inline-flex items-center px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium transition-colors cursor-pointer"
                                        >
                                          Batal
                                        </button>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={resettingUserId === member.id}
                                        onClick={() => setConfirmResetUserId(member.id)}
                                        aria-label={`Reset kata sandi ${member.fullName}`}
                                        title="Reset kata sandi ke default"
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-amber-700 hover:text-amber-900 hover:bg-amber-50 disabled:opacity-60 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                                      >
                                        <KeyRound className="w-3 h-3" />
                                        Reset Sandi
                                      </button>
                                    )
                                  )}
                                  {active ? (
                                    isSelf ? (
                                      <span
                                        title="Akun yang sedang aktif login tidak dapat dinonaktifkan sendiri"
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-300 text-[11px] font-medium select-none cursor-not-allowed"
                                      >
                                        <UserMinus className="w-3 h-3" />
                                        Akun Anda
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => openHandoverWizard(member)}
                                        aria-label={`Nonaktifkan ${member.fullName}`}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-rose-600 hover:text-rose-800 hover:bg-rose-50 text-[11px] font-medium transition-colors cursor-pointer"
                                      >
                                        <UserMinus className="w-3 h-3" />
                                        Nonaktifkan
                                      </button>
                                    )
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleReactivateUser(member)}
                                      aria-label={`Aktifkan kembali ${member.fullName}`}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 text-[11px] font-medium transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      Aktifkan
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Mobile & Tablet Member Cards (< 1024px) — zero horizontal overflow */
            <div className="space-y-4">
              {groupedUsers.map((group) => (
                <section
                  key={group.key}
                  className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-slate-200/70 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">{group.title}</span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {group.members.length} orang
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 md:divide-y-0 md:grid md:grid-cols-2 md:gap-3 md:p-3.5">
                    {group.members.map((member) => {
                      const active = isUserActive(member);
                      const counts = projectCountsByPic[member.picKey.toUpperCase()] || {
                        active: 0,
                        closed: 0,
                      };
                      const isSelf = member.id === currentUserId;

                      return (
                        <div
                          key={member.id}
                          data-testid={`team-row-${member.id}`}
                          className={cn(
                            'p-4 space-y-3 md:border md:border-slate-200/80 md:rounded-xl md:bg-white',
                            !active && 'bg-slate-50/60 md:bg-slate-50/60 opacity-80'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={cn(
                                  'w-9 h-9 rounded-lg font-semibold text-xs flex items-center justify-center shrink-0',
                                  !active
                                    ? 'bg-slate-200 text-slate-500'
                                    : member.role === 'Manager R&D'
                                    ? 'bg-[#D9232E] text-white'
                                    : 'bg-slate-100 text-slate-700'
                                )}
                              >
                                {member.initials}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={cn(
                                      'font-semibold text-[13px] truncate',
                                      active ? 'text-slate-900' : 'text-slate-500 line-through'
                                    )}
                                  >
                                    {member.fullName}
                                  </span>
                                  {isSelf && (
                                    <span className="text-[10px] font-semibold text-[#B91C26] bg-[#FEF2F2] px-1.5 py-0.5 rounded">
                                      Anda
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono font-semibold text-slate-700">
                                    {member.picKey}
                                  </span>
                                  {member.nik && (
                                    <>
                                      <span>·</span>
                                      <span className="font-mono text-slate-500 tabular-nums">
                                        NIK {member.nik}
                                      </span>
                                    </>
                                  )}
                                  <span>·</span>
                                  <span className="truncate">{member.role}</span>
                                </div>
                                {member.title && (
                                  <p className="text-[10.5px] text-slate-400 truncate mt-0.5">
                                    {member.title}
                                  </p>
                                )}
                              </div>
                            </div>

                            {active ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                                Nonaktif
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums pt-1 border-t border-slate-100">
                            <span className="truncate pr-2">
                              <span className="font-mono text-slate-700">
                                @{getUserUsername(member)}
                              </span>
                              <span aria-hidden="true" className="mx-1 text-slate-300">
                                ·
                              </span>
                              <span>
                                {member.whatsappNumber
                                  ? `WA +${member.whatsappNumber}`
                                  : member.email || 'Email belum diatur'}
                              </span>
                            </span>
                            <span className="shrink-0">
                              <strong
                                className={
                                  counts.active > 0 ? 'text-amber-700' : 'text-slate-500'
                                }
                              >
                                {counts.active} Aktif
                              </strong>{' '}
                              · {counts.closed} Selesai
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            {active && onResetUserPassword && (
                              confirmResetUserId === member.id ? (
                                <div className="flex items-center gap-1.5 flex-1">
                                  <button
                                    type="button"
                                    disabled={resettingUserId === member.id}
                                    onClick={() => handleResetPassword(member)}
                                    aria-label={`Konfirmasi reset kata sandi ${member.fullName}`}
                                    className="flex-1 inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    Yakin Reset?
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmResetUserId(null)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-medium cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={resettingUserId === member.id}
                                  onClick={() => setConfirmResetUserId(member.id)}
                                  aria-label={`Reset kata sandi ${member.fullName}`}
                                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50/80 hover:bg-amber-100 disabled:opacity-60 text-amber-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  Reset Sandi
                                </button>
                              )
                            )}
                            {active ? (
                              !isSelf ? (
                                <button
                                  type="button"
                                  onClick={() => openHandoverWizard(member)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200/80 bg-rose-50/60 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                                >
                                  <UserMinus className="w-3 h-3" />
                                  Nonaktifkan
                                </button>
                              ) : null
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleReactivateUser(member)}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Aktifkan
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Member Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="team-member-modal-title"
        >
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/80 bg-[#FBFBFD] flex items-center justify-between">
              <div>
                <h2
                  id="team-member-modal-title"
                  className="text-base font-bold text-slate-900 tracking-tight"
                >
                  {editingUser ? `Edit Anggota — ${editingUser.fullName}` : 'Tambah Anggota Tim Baru'}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {editingUser
                    ? 'Ubah nama, jabatan, peran, mutasi section, atau email akun.'
                    : 'Anggota baru langsung dapat login dan dipilih sebagai PIC proyek.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal anggota"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitMember} className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="member-fullname"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Nama Lengkap *
                  </label>
                  <input
                    id="member-fullname"
                    type="text"
                    required
                    value={formFullName}
                    onChange={(e) => handleFullNameChange(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label
                    htmlFor="member-pickey"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Kode PIC Unik *
                  </label>
                  <input
                    id="member-pickey"
                    type="text"
                    required
                    disabled={Boolean(
                      editingUser && (isLoadingFocusedCounts || editingUserProjectCount > 0)
                    )}
                    value={formPicKey}
                    onChange={(e) => {
                      setPicKeyManuallyEdited(true);
                      setFormPicKey(normalizePicKey(e.target.value));
                      setFormError('');
                    }}
                    placeholder="Contoh: BUDI.S"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="member-initials"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Inisial Avatar
                  </label>
                  <input
                    id="member-initials"
                    type="text"
                    maxLength={2}
                    value={formInitials}
                    onChange={(e) => {
                      setInitialsManuallyEdited(true);
                      setFormInitials(normalizeInitials(e.target.value));
                    }}
                    placeholder="YD"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono font-bold uppercase text-center text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  />
                </div>

                <div className="sm:col-span-12 -mt-2">
                  {editingUser && isLoadingFocusedCounts ? (
                    <p className="text-[11px] text-slate-400">
                      Memeriksa keterkaitan proyek lintas tahun...
                    </p>
                  ) : editingUser && editingUserProjectCount > 0 ? (
                    <p className="text-[11px] text-slate-400">
                      Kode PIC terkunci karena terhubung ke {editingUserProjectCount} proyek lintas
                      semua tahun.
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      Kode PIC otomatis unik (boleh pakai titik seperti YUDI.P). Inisial avatar (2
                      huruf) dapat disesuaikan.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="member-role"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Peran (Role) *
                  </label>
                  <select
                    id="member-role"
                    value={formRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as Role;
                      setFormRole(nextRole);
                      if (nextRole === 'Admin R&D') {
                        setFormSection('ADM');
                      }
                      setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="member-section"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Section {formRole === 'Manager R&D' ? '(Semua Section)' : '*'}
                  </label>
                  <select
                    id="member-section"
                    disabled={formRole === 'Manager R&D'}
                    value={formRole === 'Manager R&D' ? 'All' : formSection}
                    onChange={(e) => {
                      setFormSection(e.target.value as WorkSection);
                      setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {formRole === 'Manager R&D' ? (
                      <option value="All">Semua Section (NPL, RTL, IMP, MTPP, LAB, ADM)</option>
                    ) : (
                      WORK_SECTIONS.map((sec) => (
                        <option key={sec} value={sec}>
                          Section {sec} — {SECTION_LABELS[sec]}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="member-nik"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    NIK Karyawan
                  </label>
                  <input
                    id="member-nik"
                    type="text"
                    value={formNik}
                    onChange={(e) => setFormNik(e.target.value)}
                    placeholder="Contoh: 2140670"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  />
                </div>

                <div className="sm:col-span-7">
                  <label
                    htmlFor="member-title"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Jabatan / Posisi
                  </label>
                  <input
                    id="member-title"
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder={
                      formRole === 'Manager R&D'
                        ? 'Manager R&D'
                        : formRole === 'Admin R&D'
                        ? `Admin R&D · ${formSection}`
                        : formRole === 'Section Head'
                        ? `${formSection} Section Head`
                        : `Machine, Tools, Plant, Packaging Sr Staff`
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  />
                </div>

                <div className="sm:col-span-12 -mt-2">
                  <p className="text-[11px] text-slate-400">
                    NIK &amp; Jabatan otomatis tampil pada header dan nama tab sheet utama saat Export IPP Excel.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="member-email"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Email Kantor (Opsional)
                  </label>
                  <input
                    id="member-email"
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="nama@perusahaan.co.id"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="member-whatsapp"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Nomor WhatsApp (Opsional)
                  </label>
                  <input
                    id="member-whatsapp"
                    type="tel"
                    inputMode="tel"
                    value={formWhatsapp}
                    onChange={(e) => setFormWhatsapp(e.target.value)}
                    placeholder="0812-3456-7890"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                  />
                  <p className="text-[10.5px] text-slate-400 mt-1">
                    Otomatis diubah ke format 62… untuk pengingat WA mingguan.
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingMember || isLoadingFocusedCounts}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isSavingMember
                    ? 'Menyimpan...'
                    : editingUser
                    ? 'Simpan Perubahan'
                    : 'Tambahkan Anggota'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate & Project Handover Wizard Modal */}
      {handoverUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="handover-modal-title"
        >
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/80 bg-[#FBFBFD] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <h2
                    id="handover-modal-title"
                    className="text-base font-bold text-slate-900 tracking-tight"
                  >
                    Nonaktifkan &amp; Handover Proyek
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {handoverUser.fullName} ({handoverUser.picKey}) · {handoverUser.role}
                    {handoverUser.section !== 'All' ? ` · Section ${handoverUser.section}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup wizard handover"
                onClick={() => setHandoverUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {handoverError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{handoverError}</span>
                </div>
              )}

              {/* Project Impact Summary (All Years — loaded on demand) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80">
                  <div className="text-[11px] font-semibold text-amber-800">
                    Proyek Aktif ({handoverScopeLabel})
                  </div>
                  <div className="text-xl font-bold text-amber-900 mt-0.5 tabular-nums">
                    {isLoadingFocusedCounts ? 'Memuat...' : `${handoverCounts.active} proyek`}
                  </div>
                  <p className="text-[11px] text-amber-700 mt-0.5">
                    Akan dipindahkan ke PIC pengganti
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Proyek Selesai ({handoverScopeLabel})
                  </div>
                  <div className="text-xl font-bold text-slate-800 mt-0.5 tabular-nums">
                    {isLoadingFocusedCounts ? 'Memuat...' : `${handoverCounts.closed} proyek`}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tetap atas nama {handoverUser.picKey} (KPI aman)
                  </p>
                </div>
              </div>

              {handoverCounts.active > 0 ? (
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="handover-target-pic"
                      className="block text-[11px] font-semibold text-slate-700 mb-1"
                    >
                      Pindahkan {handoverCounts.active} Proyek Aktif ke PIC Pengganti
                    </label>
                    <select
                      id="handover-target-pic"
                      value={replacementPicKey}
                      onChange={(e) => setReplacementPicKey(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                    >
                      {handoverCandidates.sameSection.length > 0 && (
                        <optgroup label={`Rekan 1 Section (${handoverUser.section})`}>
                          {handoverCandidates.sameSection.map((u) => (
                            <option key={u.id} value={u.picKey}>
                              {u.fullName} ({u.picKey}) — {u.role}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {handoverCandidates.otherSections.length > 0 && (
                        <optgroup label="Anggota Aktif Lainnya">
                          {handoverCandidates.otherSections.map((u) => (
                            <option key={u.id} value={u.picKey}>
                              {u.fullName} ({u.picKey}) —{' '}
                              {u.section === 'All' ? u.role : `Section ${u.section}`}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <option value="">Biarkan sementara tanpa pindah PIC</option>
                    </select>
                  </div>

                  {replacementPicKey && (
                    <div>
                      <label
                        htmlFor="handover-reason"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Catatan Log Serah Terima (Otomatis dicatat di Notes proyek)
                      </label>
                      <input
                        id="handover-reason"
                        type="text"
                        value={handoverReason}
                        onChange={(e) => setHandoverReason(e.target.value)}
                        placeholder="Contoh: Resign / mutasi / pembagian beban kerja"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800">
                  <strong>{handoverUser.fullName}</strong> tidak memiliki proyek aktif yang perlu
                  dipindahkan. Akun akan dinonaktifkan sementara histori KPI dan proyek selesai
                  tetap aman.
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHandoverUser(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSubmittingHandover || isLoadingFocusedCounts}
                  onClick={handleConfirmDeactivate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-xs transition-colors cursor-pointer"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  {isSubmittingHandover
                    ? 'Memproses...'
                    : handoverCounts.active > 0 && replacementPicKey
                    ? `Nonaktifkan & Pindahkan ${handoverCounts.active} Proyek`
                    : 'Nonaktifkan Akun'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
