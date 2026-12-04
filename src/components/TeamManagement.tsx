import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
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
import { Project, Role, Section, UserAccount, WorkSection } from '../types';
import {
  SECTION_LABELS,
  WORK_SECTIONS,
  canDeactivateUser,
  generateInitials,
  generateUserId,
  isUserActive,
  normalizeInitials,
  normalizePicKey,
  suggestUniquePicKey,
  validateTeamMemberInput,
} from '../auth/users';
import { cn, extractPICs } from '../utils';

interface TeamManagementProps {
  users: UserAccount[];
  allProjects: Project[];
  selectedYear?: string;
  currentUserId: string;
  onSaveUsers: (nextUsers: UserAccount[]) => Promise<void> | void;
  onDeactivateWithHandover: (params: {
    userId: string;
    targetPicKey?: string;
    reason?: string;
  }) => Promise<{ updatedCount: number; skippedClosedCount: number }>;
}

const ROLES: Role[] = ['PIC / Staff', 'Section Head', 'Admin R&D', 'Manager R&D'];

export function TeamManagement({
  users,
  allProjects,
  selectedYear,
  currentUserId,
  onSaveUsers,
  onDeactivateWithHandover,
}: TeamManagementProps) {
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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
  const [formTitle, setFormTitle] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formError, setFormError] = useState('');

  // Deactivate + Handover Wizard Modal state
  const [handoverUser, setHandoverUser] = useState<UserAccount | null>(null);
  const [replacementPicKey, setReplacementPicKey] = useState<string>('');
  const [handoverReason, setHandoverReason] = useState('Resign / serah terima tugas');
  const [handoverError, setHandoverError] = useState('');
  const [isSubmittingHandover, setIsSubmittingHandover] = useState(false);

  // Count active & closed projects per PIC across ALL years
  const projectCountsByPic = useMemo(() => {
    const counts: Record<string, { active: number; closed: number }> = {};
    allProjects.forEach((p) => {
      const pics = extractPICs(p.pic);
      const isClosed = p.status === 'Completed' || p.status === 'Hold/Cancel';
      pics.forEach((pic) => {
        if (!counts[pic]) counts[pic] = { active: 0, closed: 0 };
        if (isClosed) counts[pic].closed += 1;
        else counts[pic].active += 1;
      });
    });
    return counts;
  }, [allProjects]);

  const summary = useMemo(() => {
    const active = users.filter(isUserActive).length;
    const inactive = users.length - active;
    const activeManagers = users.filter((u) => u.role === 'Manager R&D' && isUserActive(u)).length;
    const activeHeads = users.filter((u) => u.role === 'Section Head' && isUserActive(u)).length;
    return { total: users.length, active, inactive, activeManagers, activeHeads };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'active' && !isUserActive(u)) return false;
      if (statusFilter === 'inactive' && isUserActive(u)) return false;
      if (sectionFilter !== 'ALL' && u.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.picKey.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.section.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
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
          // Active first, then Section Head / Admin R&D first, then alphabetical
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
              ? `${SECTION_LABELS[sec]} · Workspace sendiri + akses operasional lintas section`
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
    setFormTitle('');
    setFormEmail('');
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
    setFormTitle(user.title);
    setFormEmail(user.email || '');
    setFormError('');
    setIsFormOpen(true);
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
    const cleanEmail = formEmail.trim() || undefined;
    const cleanTitle = formTitle.trim() || defaultTitle;
    const cleanInitials = normalizeInitials(formInitials) || generateInitials(cleanName);

    if (editingUser) {
      const nextUsers = users.map((u) =>
        u.id === editingUser.id
          ? {
              ...u,
              fullName: cleanName,
              picKey: validation.cleanedPicKey!,
              role: formRole,
              section: effectiveSection,
              title: cleanTitle,
              initials: cleanInitials,
              email: cleanEmail,
            }
          : u
      );
      await onSaveUsers(nextUsers);
      setBannerMessage({
        type: 'success',
        text: `Data ${cleanName} (${validation.cleanedPicKey}) berhasil diperbarui.`,
      });
    } else {
      const newUser: UserAccount = {
        id: generateUserId(cleanName, users),
        fullName: cleanName,
        picKey: validation.cleanedPicKey,
        role: formRole,
        section: effectiveSection,
        title: cleanTitle,
        initials: cleanInitials,
        email: cleanEmail,
        status: 'active',
        joinedAt: new Date().toISOString().split('T')[0],
      };
      await onSaveUsers([...users, newUser]);
      setBannerMessage({
        type: 'success',
        text: `${cleanName} (${newUser.picKey}) berhasil ditambahkan ke ${
          effectiveSection === 'All' ? 'Manager R&D' : `Section ${effectiveSection}`
        }.`,
      });
    }

    setIsFormOpen(false);
    setEditingUser(null);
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
  };

  const handleConfirmDeactivate = async () => {
    if (!handoverUser) return;
    setIsSubmittingHandover(true);
    setHandoverError('');
    try {
      const counts = projectCountsByPic[handoverUser.picKey.toUpperCase()] || {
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
          ? ` ${result.skippedClosedCount} proyek Closed/Hold tetap dipertahankan atas nama ${handoverUser.picKey} demi akurasi KPI historis.`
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
  };

  const editingUserProjectCount = editingUser
    ? (projectCountsByPic[editingUser.picKey.toUpperCase()]?.active || 0) +
      (projectCountsByPic[editingUser.picKey.toUpperCase()]?.closed || 0)
    : 0;

  const handoverCounts = handoverUser
    ? projectCountsByPic[handoverUser.picKey.toUpperCase()] || { active: 0, closed: 0 }
    : { active: 0, closed: 0 };

  const handoverCandidates = useMemo(() => {
    if (!handoverUser) return { sameSection: [] as UserAccount[], otherSections: [] as UserAccount[] };
    const actives = users.filter((u) => u.id !== handoverUser.id && isUserActive(u));
    const sameSection = actives.filter(
      (u) => u.section === handoverUser.section && u.role !== 'Manager R&D'
    );
    const otherSections = actives.filter((u) => !sameSection.some((s) => s.id === u.id));
    return { sameSection, otherSections };
  }, [handoverUser, users]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8F9FB] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Page Header & Primary CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-[17px] sm:text-lg font-semibold text-slate-900 tracking-tight">
              Manajemen Tim &amp; Akun R&amp;D
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola PIC, Section Head, dan Manager R&amp;D — tambah anggota baru, mutasi section,
              atau nonaktifkan akun resign dengan serah terima proyek otomatis
              {selectedYear && selectedYear !== 'All' ? ` (beban ditampilkan untuk tahun ${selectedYear})` : ''}.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5B52F0] hover:bg-[#4C43DB] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Tambah Anggota
          </button>
        </div>

        {/* Calm Typographic Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Total Terdaftar</div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {summary.total}
              </span>
              <span className="text-[11px] text-slate-400">akun</span>
            </div>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Anggota Aktif</div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {summary.active}
              </span>
              <span className="text-[11px] text-emerald-700 font-medium">Aktif login &amp; PIC</span>
            </div>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Nonaktif (Resign)</div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold text-slate-700 tabular-nums leading-none">
                {summary.inactive}
              </span>
              <span className="text-[11px] text-slate-400">Histori KPI aman</span>
            </div>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">Pimpinan Aktif</div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {summary.activeManagers + summary.activeHeads}
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {summary.activeManagers} Mgr · {summary.activeHeads} Sec Head
              </span>
            </div>
          </div>
        </div>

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
              className="text-slate-400 hover:text-slate-700 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-3 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Cari anggota tim"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, kode PIC, email, atau section..."
              className="w-full pl-8 pr-3 py-1.5 bg-[#F7F8FA] border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
            />
          </div>

          <select
            aria-label="Filter Section Tim"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
          >
            <option value="ALL">Semua Section</option>
            <option value="All">Manager R&amp;D</option>
            {WORK_SECTIONS.map((sec) => (
              <option key={sec} value={sec}>
                Section {sec}
              </option>
            ))}
          </select>

          <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/80">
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
                onClick={() => setStatusFilter(opt.id)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all',
                  statusFilter === opt.id
                    ? 'bg-white text-[#4338CA] shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grouped Team Directory */}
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
        ) : (
          <div className="space-y-4">
            {groupedUsers.map((group) => (
              <section
                key={group.key}
                className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
              >
                <div className="px-4 py-3 bg-[#FAFAFC] border-b border-slate-200/75 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-[13px] font-semibold text-slate-900">{group.title}</h2>
                    <span className="text-xs text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-500 truncate">{group.subtitle}</span>
                  </div>
                  <span className="text-xs text-slate-400 font-medium tabular-nums shrink-0">
                    {group.members.length} orang
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-xs text-left border-collapse">
                    <thead className="bg-white text-slate-400 border-b border-slate-100 text-[11px] font-medium">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Nama &amp; Email</th>
                        <th className="px-3 py-2.5 w-28 font-medium">Kode PIC</th>
                        <th className="px-3 py-2.5 w-44 font-medium">Peran &amp; Jabatan</th>
                        <th className="px-3 py-2.5 w-44 font-medium">
                          {selectedYear && selectedYear !== 'All'
                            ? `Beban Proyek (${selectedYear})`
                            : 'Beban Proyek (Semua Thn)'}
                        </th>
                        <th className="px-3 py-2.5 w-28 font-medium">Status</th>
                        <th className="px-4 py-2.5 w-48 text-right font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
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
                              active ? 'bg-white hover:bg-slate-50/70' : 'bg-slate-50/60 text-slate-400'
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
                                      ? 'bg-[#5B52F0] text-white'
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
                                      <span className="text-[10px] font-semibold text-[#4338CA] bg-[#EEF0FF] px-1.5 py-0.5 rounded">
                                        Anda
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    {member.email || 'Belum ada email (siap diisi saat Firebase Auth)'}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-700">
                              {member.picKey}
                            </td>

                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-700 flex items-center gap-1">
                                {member.role === 'Manager R&D' && (
                                  <ShieldCheck className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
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
                                <span className="text-slate-500">{counts.closed} Closed</span>
                              </div>
                            </td>

                            <td className="px-3 py-2.5">
                              {active ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                                  Aktif
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                                  Nonaktif
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(member)}
                                  aria-label={`Edit ${member.fullName}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-[11px] font-semibold transition-colors"
                                >
                                  <Pencil className="w-3 h-3" />
                                  Edit
                                </button>
                                {active ? (
                                  <button
                                    type="button"
                                    onClick={() => openHandoverWizard(member)}
                                    aria-label={`Nonaktifkan ${member.fullName}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition-colors"
                                  >
                                    <UserMinus className="w-3 h-3" />
                                    Nonaktifkan
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleReactivateUser(member)}
                                    aria-label={`Aktifkan kembali ${member.fullName}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold transition-colors"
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
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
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
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg"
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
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
                    disabled={Boolean(editingUser && editingUserProjectCount > 0)}
                    value={formPicKey}
                    onChange={(e) => {
                      setPicKeyManuallyEdited(true);
                      setFormPicKey(normalizePicKey(e.target.value));
                      setFormError('');
                    }}
                    placeholder="Contoh: BUDI.S"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono font-bold uppercase text-center text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
                  />
                </div>

                <div className="sm:col-span-12 -mt-2">
                  {editingUser && editingUserProjectCount > 0 ? (
                    <p className="text-[10px] text-slate-400">
                      Kode PIC terkunci karena terhubung ke {editingUserProjectCount} proyek historis. Inisial avatar (2 huruf) dipakai seragam di Login, Header, dan Projects Hub.
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400">
                      Kode PIC otomatis unik (boleh pakai titik seperti YUDI.P). Inisial avatar (2 huruf) otomatis terisi dan bisa disesuaikan.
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] disabled:bg-slate-100 disabled:text-slate-500"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="member-title"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Label Jabatan (Opsional)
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
                        : `PIC · ${formSection}`
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="member-email"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Email Kantor (Opsional · Firebase Auth)
                  </label>
                  <input
                    id="member-email"
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="nama@perusahaan.co.id"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#5B52F0] hover:bg-[#4C43DB] shadow-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {editingUser ? 'Simpan Perubahan' : 'Tambahkan Anggota'}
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
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg"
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

              {/* Project Impact Summary */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80">
                  <div className="text-[10px] font-bold uppercase text-amber-700">
                    Proyek Aktif (On-Going / Overdue)
                  </div>
                  <div className="text-xl font-bold text-amber-900 mt-0.5 tabular-nums">
                    {handoverCounts.active} proyek
                  </div>
                  <p className="text-[11px] text-amber-700 mt-0.5">
                    Akan dipindahkan ke PIC pengganti
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Proyek Selesai (Closed / Hold)
                  </div>
                  <div className="text-xl font-bold text-slate-800 mt-0.5 tabular-nums">
                    {handoverCounts.closed} proyek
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
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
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
                              {u.fullName} ({u.picKey}) — {u.section === 'All' ? u.role : `Section ${u.section}`}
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
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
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
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSubmittingHandover}
                  onClick={handleConfirmDeactivate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-xs transition-colors"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  {handoverCounts.active > 0 && replacementPicKey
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
