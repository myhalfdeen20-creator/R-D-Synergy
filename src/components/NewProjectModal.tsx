import React, { useEffect, useMemo, useState } from 'react';
import { Complexity, Project, Section, SLA_STEPS, UserAccount, WorkSection } from '../types';
import {
  USER_ACCOUNTS,
  WORK_SECTIONS,
  getSelectablePICsForSection,
  hasAllSectionAccess,
  isUserActive,
} from '../auth/users';
import { X, AlertCircle, Plus, Lock } from 'lucide-react';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (project: Project) => void;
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
  availablePICs,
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
  const [kategori, setKategori] = useState<Complexity>('Medium');
  const [requestBy, setRequestBy] = useState('Management');
  const [selectedPics, setSelectedPics] = useState<string[]>(
    isPicRole ? [currentUser.picKey] : []
  );
  const [customPicInput, setCustomPicInput] = useState('');
  const [extraPics, setExtraPics] = useState<string[]>([]);
  const [targetPenyelesaian, setTargetPenyelesaian] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSection(lockedSection);
      setSectionManuallySet(false);
      setSelectedPics(isPicRole ? [currentUser.picKey] : []);
      setErrorMsg('');
    }
  }, [isOpen, lockedSection, isPicRole, currentUser.picKey]);

  const inactivePicKeys = useMemo(() => {
    return new Set(
      teamUsers
        .filter((u) => !isUserActive(u))
        .map((u) => u.picKey.trim().toUpperCase())
    );
  }, [teamUsers]);

  const allSelectablePics = useMemo(() => {
    const sectionPics = getSelectablePICsForSection(section, allProjects, teamUsers);
    const merged = new Set<string>([...sectionPics, ...extraPics]);
    if (hasAllSectionAccess(currentUser.role)) {
      teamUsers
        .filter((u) => u.role === 'Admin R&D' && isUserActive(u))
        .forEach((u) => merged.add(u.picKey.trim().toUpperCase()));
      availablePICs.forEach((p) => {
        const upper = p.trim().toUpperCase();
        if (upper && upper !== 'TBD' && !inactivePicKeys.has(upper)) {
          merged.add(upper);
        }
      });
    }
    if (isPicRole) {
      merged.add(currentUser.picKey);
    }
    return Array.from(merged).sort();
  }, [
    section,
    allProjects,
    teamUsers,
    availablePICs,
    extraPics,
    inactivePicKeys,
    currentUser.role,
    currentUser.picKey,
    isPicRole,
  ]);

  if (!isOpen) return null;

  const handleKodeChange = (val: string) => {
    setKodeProject(val);
    if (!isSectionLocked && !sectionManuallySet) {
      const upper = val.trim().toUpperCase();
      if (upper.startsWith('RTL')) setSection('RTL');
      else if (upper.startsWith('IMP')) setSection('IMP');
      else if (upper.startsWith('MTPP')) setSection('MTPP');
      else if (upper.startsWith('LAB')) setSection('LAB');
      else if (upper.startsWith('ADM')) setSection('ADM');
      else if (upper.startsWith('NPL')) setSection('NPL');
    }
  };

  const handleAddCustomPic = () => {
    const cleaned = customPicInput.trim().toUpperCase();
    if (!cleaned) return;
    if (!allSelectablePics.includes(cleaned)) {
      setExtraPics((prev) => [...prev, cleaned]);
    }
    if (!selectedPics.includes(cleaned)) {
      setSelectedPics((prev) => [...prev, cleaned]);
    }
    setCustomPicInput('');
    setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kodeProject.trim() || !namaProject.trim() || !targetPenyelesaian) {
      setErrorMsg('Mohon lengkapi Kode Project, Nama Project, dan Target Penyelesaian.');
      return;
    }
    const effectivePics = isPicRole
      ? Array.from(new Set([currentUser.picKey, ...selectedPics]))
      : selectedPics;

    if (effectivePics.length === 0) {
      setErrorMsg('Pilih minimal 1 PIC terlebih dahulu.');
      return;
    }

    const kodeUpper = kodeProject.trim().toUpperCase();
    const effectiveSection = isSectionLocked ? lockedSection : section;
    const newProject: Project = {
      id: `${kodeUpper}-${Date.now()}`,
      kodeProject: kodeUpper,
      namaProject: namaProject.trim(),
      section: effectiveSection,
      kategori,
      requestBy: requestBy.trim() || 'INTERNAL',
      pic: effectivePics.join(', '),
      targetPenyelesaian,
      progress: 0,
      status: 'On-Going',
      delayDays: 0,
      notes: notes.trim(),
      steps: Array(SLA_STEPS.length).fill(false),
      actualDates: {},
    };

    onSave(newProject);

    // Reset form
    setKodeProject('');
    setNamaProject('');
    setSection(lockedSection);
    setSectionManuallySet(false);
    setKategori('Medium');
    setRequestBy('Management');
    setSelectedPics(isPicRole ? [currentUser.picKey] : []);
    setCustomPicInput('');
    setTargetPenyelesaian('');
    setNotes('');
    setErrorMsg('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-modal-title"
        className="relative bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80 bg-[#FBFBFD] shrink-0">
          <div>
            <h2 id="new-project-modal-title" className="text-base font-bold text-slate-900 tracking-tight">
              Add New Project
            </h2>
            {isSectionLocked && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                Otomatis masuk ke Section {lockedSection}
                {isPicRole ? ` · PIC utama: ${currentUser.fullName}` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close Add New Project modal"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-kode-project"
                className="block text-xs font-semibold text-slate-700 uppercase mb-1"
              >
                Kode Project
              </label>
              <input
                id="new-kode-project"
                type="text"
                required
                value={kodeProject}
                onChange={(e) => handleKodeChange(e.target.value)}
                placeholder={`e.g., ${section}26-01`}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="new-section"
                className="block text-xs font-semibold text-slate-700 uppercase mb-1"
              >
                Section {isSectionLocked ? '(Terkunci)' : ''}
              </label>
              <select
                id="new-section"
                value={isSectionLocked ? lockedSection : section}
                disabled={isSectionLocked}
                onChange={(e) => {
                  setSection(e.target.value as WorkSection);
                  setSectionManuallySet(true);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors bg-white disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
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
              className="block text-xs font-semibold text-slate-700 uppercase mb-1"
            >
              Nama Project
            </label>
            <input
              id="new-nama-project"
              type="text"
              required
              value={namaProject}
              onChange={(e) => setNamaProject(e.target.value)}
              placeholder="e.g., VEGAN PATTY DEVELOPMENT"
              className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-kategori"
                className="block text-xs font-semibold text-slate-700 uppercase mb-1"
              >
                Kategori
              </label>
              <select
                id="new-kategori"
                value={kategori}
                onChange={(e) => setKategori(e.target.value as Complexity)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors bg-white"
              >
                <option value="Heavy">Heavy</option>
                <option value="Medium">Medium</option>
                <option value="Easy">Easy</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-request-by"
                className="block text-xs font-semibold text-slate-700 uppercase mb-1"
              >
                Requested By
              </label>
              <input
                id="new-request-by"
                type="text"
                value={requestBy}
                onChange={(e) => setRequestBy(e.target.value)}
                placeholder="e.g., Management / Marketing"
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-2">
              PIC {isPicRole ? '(Akun Anda otomatis terpilih; bisa tambah rekan 1 section)' : '(Bisa pilih lebih dari satu)'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-2">
              {allSelectablePics.map((p) => {
                const isOwnLocked = isPicRole && p === currentUser.picKey;
                return (
                  <label
                    key={p}
                    className={`flex items-center justify-between gap-2 text-sm border rounded-md px-2.5 py-1.5 ${
                      isOwnLocked
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-800 cursor-default'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isOwnLocked || selectedPics.includes(p)}
                        disabled={isOwnLocked}
                        onChange={(e) => {
                          setErrorMsg('');
                          if (e.target.checked) {
                            setSelectedPics([...selectedPics, p]);
                          } else {
                            setSelectedPics(selectedPics.filter((selected) => selected !== p));
                          }
                        }}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-xs font-semibold truncate">{p}</span>
                    </span>
                    {isOwnLocked && <Lock className="w-3 h-3 text-indigo-500 shrink-0" />}
                  </label>
                );
              })}
            </div>
            {!isPicRole && (
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Tambah nama PIC baru"
                  value={customPicInput}
                  onChange={(e) => setCustomPicInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomPic();
                    }
                  }}
                  placeholder="Tambah nama PIC baru..."
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomPic}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah
                </button>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="new-target-date"
              className="block text-xs font-semibold text-slate-700 uppercase mb-1"
            >
              Target Penyelesaian
            </label>
            <input
              id="new-target-date"
              type="date"
              required
              value={targetPenyelesaian}
              onChange={(e) => setTargetPenyelesaian(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors text-slate-700"
            />
          </div>

          <div>
            <label
              htmlFor="new-notes"
              className="block text-xs font-semibold text-slate-700 uppercase mb-1"
            >
              Catatan Awal (Opsional)
            </label>
            <textarea
              id="new-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan singkat atau konteks project..."
              className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="pt-4 flex justify-end gap-2.5 border-t border-slate-100 mt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#5B52F0] hover:bg-[#4C43DB] rounded-lg shadow-xs transition-colors"
            >
              Save Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
