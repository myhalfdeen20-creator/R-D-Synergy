import React, { useEffect, useMemo, useState } from 'react';
import {
  Complexity,
  Project,
  ProjectSheetGroup,
  Section,
  SLA_STEPS,
  UserAccount,
  WorkSection,
} from '../types';
import {
  USER_ACCOUNTS,
  WORK_SECTIONS,
  hasAllSectionAccess,
  isUserActive,
} from '../auth/users';
import { cn, extractYearFromDate } from '../utils';
import { generateUniqueProjectId } from '../utils/draftSyncGuard';
import { X, AlertCircle, Lock } from 'lucide-react';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (project: Project) => Promise<void> | void;
  onValidateDuplicateCode?: (kodeProject: string, section: Section, year: string) => Promise<boolean>;
  availablePICs: string[];
  allProjects: Project[];
  currentUser: UserAccount;
  defaultSection?: Section;
  teamUsers?: UserAccount[];
}

export function NewProjectModal({
  isOpen,
  onClose,
  onSave,
  onValidateDuplicateCode,
  allProjects,
  currentUser,
  defaultSection,
  teamUsers = USER_ACCOUNTS,
}: NewProjectModalProps) {
  const isSectionLocked = !hasAllSectionAccess(currentUser.role) && currentUser.section !== 'All';
  const lockedSection: WorkSection = isSectionLocked
    ? (currentUser.section as WorkSection)
    : defaultSection && defaultSection !== 'All'
    ? defaultSection
    : currentUser.section !== 'All'
    ? currentUser.section
    : 'NPL';
  const isPicRole = currentUser.role === 'PIC / Staff';

  const [kodeProject, setKodeProject] = useState('');
  const [namaProject, setNamaProject] = useState('');
  const [section, setSection] = useState<WorkSection>(lockedSection);
  const [sectionManuallySet, setSectionManuallySet] = useState(false);
  const [sheetGroup, setSheetGroup] = useState<ProjectSheetGroup>('MAIN');
  const [sheetGroupManuallySet, setSheetGroupManuallySet] = useState(false);
  const [kategori, setKategori] = useState<Complexity>('Medium');
  const [requestBy, setRequestBy] = useState('Management');
  const [selectedPics, setSelectedPics] = useState<string[]>(
    isPicRole ? [currentUser.picKey] : []
  );
  const [showOtherSectionsPics, setShowOtherSectionsPics] = useState(false);
  const [targetPenyelesaian, setTargetPenyelesaian] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSection(lockedSection);
      setSectionManuallySet(false);
      setSheetGroup('MAIN');
      setSheetGroupManuallySet(false);
      setSelectedPics(isPicRole ? [currentUser.picKey] : []);
      setShowOtherSectionsPics(false);
      setErrorMsg('');
    }
  }, [isOpen, lockedSection, isPicRole, currentUser.picKey]);

  const effectiveSection: WorkSection = isSectionLocked ? lockedSection : section;

  useEffect(() => {
    if (effectiveSection !== 'IMP' && sheetGroup === 'ADDITIONAL_PANEL_MI') {
      setSheetGroup('ADDITIONAL');
    }
  }, [effectiveSection, sheetGroup]);

  const activeSectionMembers = useMemo(() => {
    return teamUsers
      .filter(
        (u) =>
          isUserActive(u) &&
          u.role !== 'Manager R&D' &&
          u.section === effectiveSection
      )
      .sort((a, b) => a.picKey.localeCompare(b.picKey));
  }, [teamUsers, effectiveSection]);

  const otherActiveMembers = useMemo(() => {
    if (isSectionLocked) return [];
    return teamUsers
      .filter(
        (u) =>
          isUserActive(u) &&
          u.role !== 'Manager R&D' &&
          u.section !== effectiveSection
      )
      .sort((a, b) => a.section.localeCompare(b.section) || a.picKey.localeCompare(b.picKey));
  }, [teamUsers, effectiveSection, isSectionLocked]);

  if (!isOpen) return null;

  const handleKodeChange = (val: string) => {
    setKodeProject(val);
    setErrorMsg('');
    const upper = val.trim().toUpperCase();
    if (!isSectionLocked && !sectionManuallySet) {
      if (upper.startsWith('RTL')) setSection('RTL');
      else if (upper.startsWith('IMP') || /PANEL[-_\s/]*MI/i.test(upper)) setSection('IMP');
      else if (upper.startsWith('MTPP')) setSection('MTPP');
      else if (upper.startsWith('LAB')) setSection('LAB');
      else if (upper.startsWith('ADM')) setSection('ADM');
      else if (upper.startsWith('NPL')) setSection('NPL');
    }
    if (!sheetGroupManuallySet) {
      if (/PANEL[-_\s/]*MI/i.test(upper)) {
        setSheetGroup('ADDITIONAL_PANEL_MI');
      } else if (/(\bAP[/-]|ADD\b|MTADD|PACKADD|NUTFACTS)/i.test(upper)) {
        setSheetGroup('ADDITIONAL');
      } else if (/(\bMP[/-]|MAIN\b)/i.test(upper)) {
        setSheetGroup('MAIN');
      }
    }
  };

  const handleTogglePic = (picKey: string) => {
    const upper = picKey.trim().toUpperCase();
    if (isPicRole && upper === currentUser.picKey.trim().toUpperCase()) return;
    setErrorMsg('');
    setSelectedPics((prev) =>
      prev.includes(upper) ? prev.filter((item) => item !== upper) : [...prev, upper]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!kodeProject.trim() || !namaProject.trim() || !targetPenyelesaian) {
      setErrorMsg('Mohon lengkapi Kode Proyek, Nama Proyek, dan Target Penyelesaian.');
      return;
    }

    const effectivePics = isPicRole
      ? Array.from(new Set([currentUser.picKey.toUpperCase(), ...selectedPics]))
      : selectedPics;

    if (effectivePics.length === 0) {
      setErrorMsg('Pilih minimal 1 PIC aktif dari direktori tim terlebih dahulu.');
      return;
    }

    const kodeUpper = kodeProject.trim().toUpperCase();
    const targetYear =
      extractYearFromDate(targetPenyelesaian) || String(new Date().getFullYear());

    setIsSaving(true);
    setErrorMsg('');
    try {
      const localDuplicate = allProjects.some((p) => {
        const pYear = extractYearFromDate(p.targetPenyelesaian) || p.year || '';
        return (
          p.kodeProject.trim().toUpperCase() === kodeUpper &&
          p.section === effectiveSection &&
          pYear === targetYear
        );
      });
      const storeDuplicate = onValidateDuplicateCode
        ? await onValidateDuplicateCode(kodeUpper, effectiveSection, targetYear)
        : false;

      if (localDuplicate || storeDuplicate) {
        setErrorMsg(
          `Kode proyek "${kodeUpper}" sudah terdaftar di Section ${effectiveSection} (${targetYear}). Gunakan kode unik.`
        );
        return;
      }

      const resolvedSheetGroup: ProjectSheetGroup =
        effectiveSection !== 'IMP' && sheetGroup === 'ADDITIONAL_PANEL_MI'
          ? 'ADDITIONAL'
          : sheetGroup;

      const newProject: Project = {
        id: generateUniqueProjectId(),
        kodeProject: kodeUpper,
        namaProject: namaProject.trim(),
        section: effectiveSection,
        year: targetYear,
        sheetGroup: resolvedSheetGroup,
        ...(resolvedSheetGroup === 'ADDITIONAL_PANEL_MI'
          ? { projectGroup: 'C. ADDITIONAL PANEL MENU INNOVATION (MI)' }
          : {}),
        kategori,
        requestBy: requestBy.trim() || 'INTERNAL',
        pic: effectivePics.join(', '),
        picKeys: effectivePics,
        targetPenyelesaian,
        progress: 0,
        status: 'On-Going',
        delayDays: 0,
        notes: notes.trim(),
        steps: Array(SLA_STEPS.length).fill(false),
        actualDates: {},
      };

      await onSave(newProject);

      setKodeProject('');
      setNamaProject('');
      setSection(lockedSection);
      setSectionManuallySet(false);
      setSheetGroup('MAIN');
      setSheetGroupManuallySet(false);
      setKategori('Medium');
      setRequestBy('Management');
      setSelectedPics(isPicRole ? [currentUser.picKey] : []);
      setShowOtherSectionsPics(false);
      setTargetPenyelesaian('');
      setNotes('');
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan proyek baru. Silakan coba lagi.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-modal-title"
        className="relative bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80 bg-[#FBFBFD] shrink-0">
          <div>
            <h2
              id="new-project-modal-title"
              className="text-base font-bold text-slate-900 tracking-tight"
            >
              Tambah Project Baru
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isSectionLocked
                ? `Otomatis masuk ke Section ${lockedSection}${
                    isPicRole ? ` · PIC utama: ${currentUser.fullName}` : ''
                  }`
                : 'Lengkapi detail project dan pilih PIC aktif dari direktori tim.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal tambah project"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="new-kode-project"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Kode Project *
              </label>
              <input
                id="new-kode-project"
                type="text"
                required
                value={kodeProject}
                onChange={(e) => handleKodeChange(e.target.value)}
                placeholder={`Contoh: ${effectiveSection}26-01`}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="new-section"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Section {isSectionLocked ? '(Terkunci)' : '*'}
              </label>
              <select
                id="new-section"
                value={effectiveSection}
                disabled={isSectionLocked}
                onChange={(e) => {
                  setSection(e.target.value as WorkSection);
                  setSectionManuallySet(true);
                  setErrorMsg('');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors bg-white disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
              >
                {WORK_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    Section {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="new-nama-project"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Nama Project *
            </label>
            <input
              id="new-nama-project"
              type="text"
              required
              value={namaProject}
              onChange={(e) => {
                setNamaProject(e.target.value);
                setErrorMsg('');
              }}
              placeholder="Contoh: Pengembangan Formulasi Produk Baru"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="new-sheet-group"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Kelompok Project *
              </label>
              <select
                id="new-sheet-group"
                data-testid="new-sheet-group-select"
                value={
                  effectiveSection !== 'IMP' && sheetGroup === 'ADDITIONAL_PANEL_MI'
                    ? 'ADDITIONAL'
                    : sheetGroup
                }
                onChange={(e) => {
                  setSheetGroup(e.target.value as ProjectSheetGroup);
                  setSheetGroupManuallySet(true);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors bg-white"
              >
                <option value="MAIN">Main Project</option>
                <option value="ADDITIONAL">Additional Project</option>
                {effectiveSection === 'IMP' && (
                  <option value="ADDITIONAL_PANEL_MI">Additional Panel MI</option>
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-kategori"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Kompleksitas *
              </label>
              <select
                id="new-kategori"
                value={kategori}
                onChange={(e) => setKategori(e.target.value as Complexity)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors bg-white"
              >
                <option value="Heavy">Heavy (Tinggi)</option>
                <option value="Medium">Medium (Menengah)</option>
                <option value="Easy">Easy (Sederhana)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-request-by"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Requested By
              </label>
              <input
                id="new-request-by"
                type="text"
                value={requestBy}
                onChange={(e) => setRequestBy(e.target.value)}
                placeholder="Contoh: Management / Marketing"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors"
              />
            </div>
          </div>

          {/* Active Directory PIC Picker (matches ProjectModal) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="block text-[11px] font-semibold text-slate-600">
                PIC Proyek — Section {effectiveSection} *
              </span>
              {otherActiveMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOtherSectionsPics((prev) => !prev)}
                  className="text-[11px] font-semibold text-[#D9232E] hover:text-[#B91C26] cursor-pointer"
                >
                  {showOtherSectionsPics ? 'Sembunyikan Section Lain' : '+ PIC Section Lain'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {activeSectionMembers.map((member) => {
                const pk = member.picKey.toUpperCase();
                const isOwnLocked = isPicRole && pk === currentUser.picKey.toUpperCase();
                const isChecked = isOwnLocked || selectedPics.includes(pk);
                return (
                  <label
                    key={member.id}
                    title={`${member.fullName} (${member.role})`}
                    className={cn(
                      'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors',
                      isOwnLocked
                        ? 'bg-[#FEF2F2] border-[#D9232E]/40 text-[#B91C26] cursor-default'
                        : isChecked
                        ? 'bg-[#FEF2F2]/70 border-[#D9232E]/40 text-slate-900 cursor-pointer'
                        : 'bg-[#FBFBFD] border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isOwnLocked}
                        onChange={() => handleTogglePic(pk)}
                        className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]"
                      />
                      <span className="min-w-0">
                        <span className="font-semibold block truncate">{pk}</span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          {member.fullName}
                        </span>
                      </span>
                    </span>
                    {isOwnLocked && <Lock className="w-3 h-3 text-[#D9232E] shrink-0" />}
                  </label>
                );
              })}
            </div>

            {showOtherSectionsPics && otherActiveMembers.length > 0 && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-100">
                <span className="block text-[10px] font-semibold text-slate-400 mb-1.5">
                  Anggota Aktif Section Lain
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {otherActiveMembers.map((member) => {
                    const pk = member.picKey.toUpperCase();
                    const isChecked = selectedPics.includes(pk);
                    return (
                      <label
                        key={member.id}
                        title={`${member.fullName} · Section ${member.section}`}
                        className={cn(
                          'flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors',
                          isChecked
                            ? 'bg-[#FEF2F2]/70 border-[#D9232E]/40 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleTogglePic(pk)}
                          className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]"
                        />
                        <span className="min-w-0">
                          <span className="font-semibold block truncate">{pk}</span>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {member.section} · {member.fullName}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-400 mt-1.5">
              {isPicRole
                ? 'Akun Anda otomatis terpilih; Anda bisa menambah rekan satu section.'
                : 'Daftar PIC diambil dari anggota aktif di menu Tim & Akun agar perhitungan KPI tetap sinkron.'}
            </p>
          </div>

          <div>
            <label
              htmlFor="new-target-date"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Target Penyelesaian *
            </label>
            <input
              id="new-target-date"
              type="date"
              required
              value={targetPenyelesaian}
              onChange={(e) => {
                setTargetPenyelesaian(e.target.value);
                setErrorMsg('');
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="new-notes"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Catatan Awal (Opsional)
            </label>
            <textarea
              id="new-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan singkat atau konteks project..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors"
            />
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Proyek'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
