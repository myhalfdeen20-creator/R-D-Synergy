import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Download,
  FileSpreadsheet,
  FolderKanban,
  Search,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';
import { AppView, UserAccount, UserPermissions } from '../types';
import { cn } from '../utils';
import {
  EXPORT_GUIDE_ROWS,
  GUIDE_CHAPTERS,
  GuideChapterId,
  PROJECTS_GUIDE_ITEMS,
  ROLE_OPS_GUIDE_ITEMS,
  SECTION_GUIDE_PROFILES,
  SectionGuideProfileId,
  WORKFLOW_STEPS,
  getDefaultSectionGuideId,
  getOwnedSectionGuideId,
  getRoleDisplayContext,
  searchQuickGuide,
} from '../utils/guideEngine';

interface QuickGuideDrawerProps {
  isOpen: boolean;
  currentUser: UserAccount;
  permissions: UserPermissions;
  onClose: () => void;
  onStartSpotlightTour: () => void;
  onNavigateView: (view: AppView) => void;
  onOpenYearManager?: () => void;
}

const CHAPTER_ICONS: Record<GuideChapterId, React.ElementType> = {
  workflow: Workflow,
  projects: FolderKanban,
  'kpi-support': FileSpreadsheet,
  'export-import': Download,
  'roles-ops': ShieldCheck,
};

export function QuickGuideDrawer({
  isOpen,
  currentUser,
  permissions,
  onClose,
  onStartSpotlightTour,
  onNavigateView,
  onOpenYearManager,
}: QuickGuideDrawerProps) {
  const defaultSectionId = useMemo(
    () => getDefaultSectionGuideId(currentUser),
    [currentUser]
  );
  const ownedSectionId = useMemo(
    () => getOwnedSectionGuideId(currentUser),
    [currentUser]
  );
  const roleCtx = useMemo(() => getRoleDisplayContext(currentUser), [currentUser]);

  const [activeChapter, setActiveChapter] = useState<GuideChapterId>('workflow');
  const [selectedSectionId, setSelectedSectionId] =
    useState<SectionGuideProfileId>(defaultSectionId);
  const [searchQuery, setSearchQuery] = useState('');

  // Keep selected section aligned when user changes
  useEffect(() => {
    setSelectedSectionId(defaultSectionId);
  }, [defaultSectionId]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const searchHits = useMemo(
    () => searchQuickGuide(searchQuery, currentUser.role),
    [searchQuery, currentUser.role]
  );

  const activeSectionProfile = useMemo(
    () =>
      SECTION_GUIDE_PROFILES.find((p) => p.id === selectedSectionId) ||
      SECTION_GUIDE_PROFILES[0],
    [selectedSectionId]
  );

  const visibleExportRows = useMemo(
    () =>
      EXPORT_GUIDE_ROWS.filter(
        (row) => !row.roles || row.roles.includes(currentUser.role)
      ),
    [currentUser.role]
  );

  const visibleRoleOps = useMemo(
    () =>
      ROLE_OPS_GUIDE_ITEMS.filter(
        (item) => !item.roles || item.roles.includes(currentUser.role)
      ),
    [currentUser.role]
  );

  if (!isOpen) return null;

  const handleJumpToView = (view: AppView) => {
    if (view === 'system' && !permissions.canManageSystem) {
      if (permissions.canManageYears && onOpenYearManager) {
        onClose();
        onOpenYearManager();
        return;
      }
      onClose();
      onNavigateView('dashboard');
      return;
    }
    if (view === 'team' && !permissions.canManageTeam) {
      onClose();
      onNavigateView('dashboard');
      return;
    }
    onClose();
    onNavigateView(view);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-guide-title"
      className="fixed inset-0 z-[65] flex justify-end"
      data-testid="quick-guide-drawer"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px] transition-opacity"
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 w-full max-w-[560px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* HokBen Signature Top Hairline */}
        <div className="w-full h-[3px] flex shrink-0" aria-hidden="true">
          <div className="w-[68%] bg-[#FDB913]" />
          <div className="w-[32%] bg-[#D9232E]" />
        </div>

        {/* Drawer Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FEF2F2] border border-[#FECACA]/70 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4 text-[#D9232E]" />
            </div>
            <div className="min-w-0">
              <h2
                id="quick-guide-title"
                className="text-[15px] font-bold text-slate-900 tracking-tight truncate"
              >
                Panduan Aplikasi R&amp;D Synergy
              </h2>
              <p className="text-[11.5px] font-medium text-slate-500 truncate">
                {roleCtx.roleLabel} · {roleCtx.sectionBadge}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="inline-flex items-center justify-center w-10 h-10 -mr-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Replay Spotlight Tour Action Strip */}
        <div className="px-4 sm:px-5 py-3 bg-[#FAFAFC] border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-slate-800 leading-tight">
              Tur Sorot Interaktif (±1 Menit)
            </p>
            <p className="text-[11.5px] text-slate-500 mt-0.5 truncate">
              Sorot langsung menu demi menu sesuai peran Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartSpotlightTour();
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>Mulai Tur</span>
          </button>
        </div>

        {/* Live Keyword Search Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200/75 bg-white shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari panduan: mis. PPT, RTL, IMP, IPP, Backup, WA..."
              aria-label="Cari topik panduan"
              className="w-full pl-9 pr-9 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 bg-[#F7F8FA] border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20 focus:border-[#D9232E]/50 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian panduan"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Chapter Tabs (Hidden while live search is active) */}
        {!searchQuery.trim() && (
          <div
            role="tablist"
            aria-label="Kategori panduan"
            className="px-3 sm:px-5 border-b border-slate-200/80 bg-white flex items-center sm:justify-between gap-0.5 sm:gap-1 overflow-x-auto shrink-0"
          >
            {GUIDE_CHAPTERS.map((chapter) => {
              const Icon = CHAPTER_ICONS[chapter.id];
              const isActive = activeChapter === chapter.id;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveChapter(chapter.id)}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 px-2.5 py-3 text-[12px] sm:text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[44px]',
                    isActive
                      ? 'text-[#B91C26] font-semibold'
                      : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                  <Icon
                    className={cn(
                      'w-3.5 h-3.5 shrink-0',
                      isActive ? 'text-[#D9232E]' : 'text-slate-400'
                    )}
                  />
                  <span>{chapter.shortLabel}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-2 h-[2px] rounded-full bg-[#D9232E]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 bg-[#F7F8FA]">
          {/* SEARCH RESULTS MODE */}
          {searchQuery.trim() ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Hasil pencarian untuk <strong className="text-slate-800">&ldquo;{searchQuery.trim()}&rdquo;</strong>
                </span>
                <span className="tabular-nums font-medium">{searchHits.length} topik</span>
              </div>

              {searchHits.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-xl p-6 text-center">
                  <p className="text-sm font-semibold text-slate-800 mb-1">
                    Topik tidak ditemukan
                  </p>
                  <p className="text-xs text-slate-500 mb-3">
                    Coba kata kunci lain seperti <strong>PPT</strong>, <strong>IPP</strong>,{' '}
                    <strong>RTL</strong>, <strong>IMP</strong>, <strong>Section Head</strong>, atau{' '}
                    <strong>Excel</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Tampilkan semua bab panduan
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {searchHits.map((hit) => (
                    <div
                      key={hit.id}
                      className="bg-white border border-slate-200/85 rounded-xl p-3.5 hover:border-slate-300 transition-colors"
                    >
                      <p className="text-[11px] font-semibold text-[#B91C26] mb-0.5">
                        {hit.chapterLabel}
                      </p>
                      <h3 className="text-[13.5px] font-bold text-slate-900 mb-1">
                        {hit.title}
                      </h3>
                      <p className="text-[12.5px] text-slate-600 leading-relaxed mb-3">
                        {hit.snippet}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveChapter(hit.chapterId);
                            if (hit.sectionProfileId) {
                              setSelectedSectionId(hit.sectionProfileId);
                            }
                            setSearchQuery('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C26] text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <span>Baca detailnya</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        {hit.targetView && (
                          <button
                            type="button"
                            onClick={() => handleJumpToView(hit.targetView!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
                          >
                            <span>Langsung ke halaman</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* CHAPTER 1: ALUR KERJA CEPAT */}
              {activeChapter === 'workflow' && (
                <div className="space-y-3.5">
                  <div className="bg-white border border-slate-200/85 rounded-xl p-4">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="w-4 h-4 text-[#D9232E] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[12px] font-semibold text-slate-900">
                          Ringkasan Fokus {roleCtx.roleLabel} ({roleCtx.sectionBadge})
                        </p>
                        <p className="text-[12.5px] text-slate-600 leading-relaxed mt-0.5">
                          {roleCtx.focusSummary}
                        </p>
                      </div>
                    </div>
                  </div>

                  {WORKFLOW_STEPS.map((step) => (
                    <section
                      key={step.id}
                      className="bg-white border border-slate-200/85 rounded-xl p-4 space-y-2.5"
                    >
                      <div>
                        <h3 className="text-[14px] font-bold text-slate-900">{step.title}</h3>
                        <p className="text-[12.5px] text-slate-600 mt-0.5 leading-relaxed">
                          {step.summary}
                        </p>
                      </div>
                      <ul className="space-y-1.5 text-[12.5px] text-slate-700 leading-relaxed list-disc pl-4">
                        {step.bullets.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                      {step.note && (
                        <p className="text-[12px] text-slate-600 bg-[#FAFAFC] border border-slate-200/75 rounded-lg px-3 py-2 leading-relaxed">
                          {step.note}
                        </p>
                      )}
                      {step.targetView && step.targetViewLabel && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => handleJumpToView(step.targetView!)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:text-[#D9232E] cursor-pointer"
                          >
                            <span>{step.targetViewLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}

              {/* CHAPTER 2: PROJECTS HUB */}
              {activeChapter === 'projects' && (
                <div className="space-y-3.5">
                  {PROJECTS_GUIDE_ITEMS.map((item) => (
                    <section
                      key={item.id}
                      className="bg-white border border-slate-200/85 rounded-xl p-4 space-y-2.5"
                    >
                      <div>
                        <h3 className="text-[14px] font-bold text-slate-900">{item.title}</h3>
                        <p className="text-[12.5px] text-slate-600 mt-0.5 leading-relaxed">
                          {item.summary}
                        </p>
                      </div>
                      <ul className="space-y-1.5 text-[12.5px] text-slate-700 leading-relaxed list-disc pl-4">
                        {item.bullets.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                      {item.note && (
                        <p className="text-[12px] text-slate-600 bg-[#FAFAFC] border border-slate-200/75 rounded-lg px-3 py-2 leading-relaxed">
                          {item.note}
                        </p>
                      )}
                      {item.targetView && item.targetViewLabel && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => handleJumpToView(item.targetView!)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:text-[#D9232E] cursor-pointer"
                          >
                            <span>{item.targetViewLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}

              {/* CHAPTER 3: SUPPORT DATA & KPI PER SECTION */}
              {activeChapter === 'kpi-support' && (
                <div className="space-y-3.5">
                  {/* Section Profile Selector */}
                  <div className="bg-white border border-slate-200/85 rounded-xl p-3.5">
                    <p className="text-[11.5px] font-semibold text-slate-500 mb-2">
                      Pilih template panduan berdasarkan Section &amp; Jabatan:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {SECTION_GUIDE_PROFILES.map((profile) => {
                        const isSelected = profile.id === activeSectionProfile.id;
                        const isMine = ownedSectionId !== null && profile.id === ownedSectionId;
                        return (
                          <button
                            key={profile.id}
                            type="button"
                            onClick={() => setSelectedSectionId(profile.id)}
                            className={cn(
                              'px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer min-h-[42px]',
                              isSelected
                                ? 'bg-[#FEF2F2] border-[#D9232E]/40 text-[#B91C26]'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            )}
                          >
                            <span className="block text-[12px] font-semibold leading-tight truncate">
                              {profile.shortLabel}
                            </span>
                            {isMine && (
                              <span className="block text-[10px] font-medium text-slate-500 mt-0.5">
                                Sesuai akun Anda
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active Section Detail Card */}
                  <section className="bg-white border border-slate-200/85 rounded-xl p-4 space-y-4">
                    <div>
                      <h3 className="text-[14.5px] font-bold text-slate-900">
                        {activeSectionProfile.fullLabel}
                      </h3>
                      <p className="text-[12px] font-medium text-slate-500 mt-0.5">
                        Siklus Penilaian: {activeSectionProfile.cadence}
                      </p>
                    </div>

                    {activeSectionProfile.isInterim && activeSectionProfile.statusNote && (
                      <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <p className="text-[12px] text-amber-900 leading-relaxed">
                          {activeSectionProfile.statusNote}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3">
                      <div className="rounded-xl bg-[#FAFAFC] border border-slate-200/80 p-3">
                        <p className="text-[12px] font-bold text-emerald-700 mb-1.5 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Otomatis Tersinkron dari Sistem</span>
                        </p>
                        <ul className="space-y-1 text-[12.5px] text-slate-700 list-disc pl-4 leading-relaxed">
                          {activeSectionProfile.autoSyncedMetrics.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-xl bg-[#FAFAFC] border border-slate-200/80 p-3">
                        <p className="text-[12px] font-bold text-slate-800 mb-1.5">
                          Input Manual di Support Data KPI
                        </p>
                        <ul className="space-y-1 text-[12.5px] text-slate-700 list-disc pl-4 leading-relaxed">
                          {activeSectionProfile.manualInputMetrics.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div>
                      <p className="text-[12.5px] font-bold text-slate-900 mb-2">
                        Langkah Pengisian:
                      </p>
                      <ol className="space-y-1.5 text-[12.5px] text-slate-700 list-decimal pl-4 leading-relaxed">
                        {activeSectionProfile.howToFillSteps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <p className="text-[12px] text-slate-600 leading-relaxed">
                        <strong className="text-slate-800">Output Export IPP:</strong>{' '}
                        {activeSectionProfile.ippExportNote}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleJumpToView('support')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <span>Buka Support Data KPI</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleJumpToView('kpi')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <span>Buka Performance KPI</span>
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* CHAPTER 4: EXPORT & IMPORT */}
              {activeChapter === 'export-import' && (
                <div className="space-y-3">
                  <p className="text-[12.5px] text-slate-600 leading-relaxed">
                    Setiap format export punya peruntukan berbeda dan selalu mengikuti filter Tahun
                    serta Section yang sedang aktif di layar.
                  </p>
                  {visibleExportRows.map((row) => (
                    <section
                      key={row.id}
                      className="bg-white border border-slate-200/85 rounded-xl p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-[14px] font-bold text-slate-900">
                            {row.formatName}
                          </h3>
                          <p className="text-[11.5px] font-semibold text-[#B91C26] mt-0.5">
                            Lokasi: {row.location}
                          </p>
                        </div>
                      </div>
                      <p className="text-[12.5px] text-slate-800 font-medium">
                        Cocok untuk: {row.bestFor}
                      </p>
                      <p className="text-[12.5px] text-slate-600 leading-relaxed">{row.notes}</p>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => handleJumpToView(row.targetView)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:text-[#D9232E] cursor-pointer"
                        >
                          <span>Buka menu terkait</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </section>
                  ))}
                </div>
              )}

              {/* CHAPTER 5: PERAN KHUSUS & SISTEM */}
              {activeChapter === 'roles-ops' && (
                <div className="space-y-3.5">
                  {visibleRoleOps.map((item) => (
                    <section
                      key={item.id}
                      className="bg-white border border-slate-200/85 rounded-xl p-4 space-y-2.5"
                    >
                      <div>
                        <h3 className="text-[14px] font-bold text-slate-900">{item.title}</h3>
                        <p className="text-[12.5px] text-slate-600 mt-0.5 leading-relaxed">
                          {item.summary}
                        </p>
                      </div>
                      <ul className="space-y-1.5 text-[12.5px] text-slate-700 leading-relaxed list-disc pl-4">
                        {item.bullets.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                      {item.targetView && item.targetViewLabel && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => handleJumpToView(item.targetView!)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:text-[#D9232E] cursor-pointer"
                          >
                            <span>{item.targetViewLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
