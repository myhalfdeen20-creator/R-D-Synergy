import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  Layers,
  Search,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { UserAccount, WorkSection } from '../types';
import {
  SECTION_LABELS,
  USER_ACCOUNTS,
  WORK_SECTIONS,
  isUserActive,
} from '../auth/users';

interface LoginScreenProps {
  users?: UserAccount[];
  onSelectUser: (user: UserAccount) => void;
}

const SECTION_ACCENT_STYLES: Record<WorkSection, { dot: string; code: string }> = {
  NPL: { dot: 'bg-blue-500', code: 'text-blue-700' },
  RTL: { dot: 'bg-emerald-500', code: 'text-emerald-700' },
  IMP: { dot: 'bg-orange-500', code: 'text-orange-700' },
  MTPP: { dot: 'bg-purple-500', code: 'text-purple-700' },
  LAB: { dot: 'bg-cyan-500', code: 'text-cyan-700' },
  ADM: { dot: 'bg-rose-500', code: 'text-rose-700' },
};

export function LoginScreen({ users = USER_ACCOUNTS, onSelectUser }: LoginScreenProps) {
  const [query, setQuery] = useState('');

  const activeUsers = useMemo(() => users.filter(isUserActive), [users]);
  const normalizedQuery = query.trim().toLowerCase();

  const matchesUser = (user: UserAccount) => {
    if (!normalizedQuery) return true;
    return (
      user.fullName.toLowerCase().includes(normalizedQuery) ||
      user.picKey.toLowerCase().includes(normalizedQuery) ||
      user.role.toLowerCase().includes(normalizedQuery) ||
      user.section.toLowerCase().includes(normalizedQuery) ||
      user.title.toLowerCase().includes(normalizedQuery)
    );
  };

  const managers = useMemo(
    () => activeUsers.filter((u) => u.role === 'Manager R&D' && matchesUser(u)),
    [activeUsers, normalizedQuery]
  );

  const admins = useMemo(
    () =>
      activeUsers.filter(
        (u) => u.role === 'Admin R&D' && u.section === 'All' && matchesUser(u)
      ),
    [activeUsers, normalizedQuery]
  );

  const sectionGroups = useMemo(() => {
    return WORK_SECTIONS.map((sec) => {
      const members = activeUsers.filter((u) => u.role !== 'Manager R&D' && u.section === sec);
      const sectionMatches =
        !normalizedQuery ||
        sec.toLowerCase().includes(normalizedQuery) ||
        SECTION_LABELS[sec].toLowerCase().includes(normalizedQuery);
      const filteredMembers = sectionMatches ? members : members.filter(matchesUser);
      const heads = filteredMembers.filter((m) => m.role === 'Section Head');
      const sectionAdmins = filteredMembers.filter((m) => m.role === 'Admin R&D');
      const pics = filteredMembers.filter((m) => m.role === 'PIC / Staff');
      return {
        section: sec,
        label: SECTION_LABELS[sec],
        totalCount: members.length,
        heads,
        sectionAdmins,
        pics,
        visibleCount: heads.length + sectionAdmins.length + pics.length,
      };
    }).filter((g) => g.visibleCount > 0);
  }, [activeUsers, normalizedQuery]);

  const hasAnyResults = managers.length > 0 || admins.length > 0 || sectionGroups.length > 0;

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 bg-[#5B52F0] rounded-lg flex items-center justify-center shadow-xs">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
              R&D Synergy
            </span>
          </div>

          <div className="relative w-full max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Cari nama akun atau section"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, jabatan, atau section..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F7F8FA] border border-slate-200/90 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 transition-colors"
            />
            {query && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
              Masuk ke Portal R&D
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
              Pilih akun sesuai peran dan section Anda. Tampilan proyek, KPI, dan hak akses akan
              menyesuaikan secara otomatis.
            </p>
          </div>
          <div className="text-xs text-slate-500 tabular-nums shrink-0">
            {activeUsers.length} akun aktif · {WORK_SECTIONS.length} section aktif
          </div>
        </div>

        {/* Access Hierarchy Legend (clean unboxed metadata) */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-500 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
            <span className="font-semibold text-slate-700">Manager R&D:</span>
            <span>Semua section, tim &amp; tahun</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ClipboardList className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
            <span className="font-semibold text-slate-700">Admin R&D:</span>
            <span>Lintas section, Support KPI &amp; export</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="font-semibold text-slate-700">Section Head:</span>
            <span>Seluruh proyek &amp; KPI section-nya</span>
          </div>
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="font-semibold text-slate-700">PIC / Staff:</span>
            <span>Proyek &amp; KPI milik PIC terkait</span>
          </div>
        </div>

        {!hasAnyResults ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              Akun tidak ditemukan untuk &ldquo;{query}&rdquo;
            </p>
            <p className="text-xs text-slate-500">
              Coba cari nama lengkap, kode section (NPL, RTL, IMP, MTPP, LAB, ADM), atau jabatan.
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
            >
              Reset Pencarian
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Level 1: Manager R&D & Admin R&D (Lintas Section) */}
            {(managers.length > 0 || admins.length > 0) && (
              <section aria-label="Manager dan Admin R&D" className="space-y-2.5">
                {managers.map((manager) => (
                  <button
                    key={manager.id}
                    type="button"
                    onClick={() => onSelectUser(manager)}
                    aria-label={`Masuk sebagai ${manager.fullName} — ${manager.title}`}
                    className="w-full bg-white border border-slate-200/90 hover:border-[#5B52F0] rounded-xl px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-all group shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B52F0]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-[#5B52F0] text-white font-bold text-sm flex items-center justify-center shrink-0">
                        {manager.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-[#4338CA] transition-colors">
                            {manager.fullName}
                          </span>
                          <span className="text-xs text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs font-semibold text-slate-600">
                            {manager.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Akses penuh seluruh section (NPL, RTL, IMP, MTPP, LAB, ADM), manajemen tim, dan
                          backup JSON
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5B52F0] text-white text-xs font-semibold group-hover:bg-[#4C43DB] transition-colors whitespace-nowrap shrink-0">
                      Masuk
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}

                {admins.map((admin) => (
                  <button
                    key={admin.id}
                    type="button"
                    onClick={() => onSelectUser(admin)}
                    aria-label={`Masuk sebagai ${admin.fullName} — ${admin.title}`}
                    className="w-full bg-white border border-slate-200/90 hover:border-cyan-500 rounded-xl px-5 py-3 flex items-center justify-between gap-4 text-left transition-all group shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-cyan-50 border border-cyan-200 text-cyan-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {admin.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-bold text-slate-900 group-hover:text-cyan-700 transition-colors">
                            {admin.fullName}
                          </span>
                          <span className="text-xs text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs font-semibold text-cyan-700">
                            {admin.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Lintas semua section (NPL, RTL, IMP, MTPP, LAB, ADM) · Input proyek, Support
                          Data KPI &amp; export laporan
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-cyan-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                ))}
              </section>
            )}

            {/* Level 2 & 3: R&D Sections */}
            {sectionGroups.length > 0 && (
              <section
                aria-label="Daftar Section R&D"
                className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start"
              >
                {sectionGroups.map((group) => {
                  const accent = SECTION_ACCENT_STYLES[group.section];
                  return (
                    <div
                      key={group.section}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                    >
                      {/* Section Header */}
                      <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${accent.dot}`} />
                          <h2 className={`text-sm font-bold ${accent.code}`}>
                            Section {group.section}
                          </h2>
                          <span className="text-xs text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs text-slate-500 truncate">{group.label}</span>
                        </div>
                        <span className="text-xs text-slate-400 font-medium tabular-nums shrink-0">
                          {group.totalCount} orang
                        </span>
                      </div>

                      {/* Section Heads + PICs */}
                      <div className="divide-y divide-slate-100">
                        {group.heads.map((head) => (
                          <button
                            key={head.id}
                            type="button"
                            onClick={() => onSelectUser(head)}
                            aria-label={`Masuk sebagai ${head.fullName} — ${head.title}`}
                            className="w-full px-4 py-2.5 bg-slate-50/40 hover:bg-indigo-50/60 flex items-center justify-between gap-3 text-left transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200/70 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                                {head.initials}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 truncate transition-colors">
                                  {head.fullName}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  Section Head · Seluruh proyek &amp; KPI {group.section}
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        ))}

                        {group.sectionAdmins.map((admin) => (
                          <button
                            key={admin.id}
                            type="button"
                            onClick={() => onSelectUser(admin)}
                            aria-label={`Masuk sebagai ${admin.fullName} — ${admin.title}`}
                            className="w-full px-4 py-2.5 bg-rose-50/35 hover:bg-rose-50/75 flex items-center justify-between gap-3 text-left transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-500"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200/80 text-rose-700 font-bold text-xs flex items-center justify-center shrink-0">
                                {admin.initials}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 group-hover:text-rose-700 truncate transition-colors">
                                  {admin.fullName}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  Admin R&amp;D · Workspace {group.section} &amp; lintas semua section
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-rose-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        ))}

                        {group.pics.map((pic) => (
                          <button
                            key={pic.id}
                            type="button"
                            onClick={() => onSelectUser(pic)}
                            aria-label={`Masuk sebagai ${pic.fullName} — ${pic.title}`}
                            className="w-full px-4 py-2 hover:bg-slate-50 flex items-center justify-between gap-3 text-left transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-600 font-semibold text-[11px] flex items-center justify-center shrink-0">
                                {pic.initials}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800 group-hover:text-slate-950 truncate leading-snug">
                                  {pic.fullName}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {pic.title} · Proyek &amp; KPI pribadi
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/80 bg-white/60">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>R&D Synergy Portal · Mode akses cepat tanpa kata sandi</span>
          <span>Autentikasi email &amp; kata sandi siap diaktifkan saat integrasi Firebase</span>
        </div>
      </footer>
    </div>
  );
}
