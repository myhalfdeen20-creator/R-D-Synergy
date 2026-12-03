import React, { useState, useMemo, useEffect } from 'react';
import { Complexity, Project, Section, SLA_STEPS, UserAccount } from '../types';
import {
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
  Check,
  Save,
  ListChecks,
  BarChart3,
  FileText,
  Lock,
  ArrowRightLeft,
  History,
} from 'lucide-react';
import {
  cn,
  extractPICs,
  getDefaultTargetDates,
  getProjectKPI,
  getWorkingDaysDelayed,
  normalizeActualDates,
  recalculateProjectMetrics,
} from '../utils';
import {
  USER_ACCOUNTS,
  WORK_SECTIONS,
  buildHandoverNote,
  getUserByPicKey,
  isUserActive,
} from '../auth/users';

interface ProjectModalProps {
  project: Project | null;
  onClose: () => void;
  onUpdateProject?: (project: Project) => void;
  onDeleteProject?: (projectId: string) => void;
  lockedSection?: Exclude<Section, 'All'>;
  lockedPicKey?: string;
  teamUsers?: UserAccount[];
}

type ModalTab = 'timeline' | 'kpi' | 'info';

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const clean = iso.slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function ProjectModal({
  project,
  onClose,
  onUpdateProject,
  onDeleteProject,
  lockedSection,
  lockedPicKey,
  teamUsers = USER_ACCOUNTS,
}: ProjectModalProps) {
  const [draft, setDraft] = useState<Project | null>(null);
  const [activeTab, setActiveTab] = useState<ModalTab>('timeline');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [editKode, setEditKode] = useState('');
  const [editNama, setEditNama] = useState('');
  const [editSection, setEditSection] = useState<Exclude<Section, 'All'>>('MTPP');
  const [editKategori, setEditKategori] = useState<Complexity>('Medium');
  const [editSelectedPics, setEditSelectedPics] = useState<string[]>([]);
  const [showOtherSectionsPics, setShowOtherSectionsPics] = useState(false);
  const [recordHandoverLog, setRecordHandoverLog] = useState(true);
  const [handoverReason, setHandoverReason] = useState('');
  const [picError, setPicError] = useState('');
  const [editRequestBy, setEditRequestBy] = useState('');
  const [editNotes, setEditNotes] = useState('');

  useEffect(() => {
    if (project) {
      const normalizedDraft: Project = {
        ...project,
        steps: [...project.steps],
        actualDates: normalizeActualDates(project.actualDates),
        targetDates: { ...(project.targetDates || {}) },
        ...(project.initialTargetDates
          ? { initialTargetDates: { ...project.initialTargetDates } }
          : {}),
        skippedSteps: { ...(project.skippedSteps || {}) },
        extendedSteps: { ...(project.extendedSteps || {}) },
      };
      setDraft(normalizedDraft);
      setEditKode(project.kodeProject);
      setEditNama(project.namaProject);
      setEditSection(project.section === 'All' ? 'MTPP' : project.section);
      setEditKategori(project.kategori);
      setEditSelectedPics(extractPICs(project.pic));
      setShowOtherSectionsPics(false);
      setRecordHandoverLog(true);
      setHandoverReason('');
      setPicError('');
      setEditRequestBy(project.requestBy);
      setEditNotes(project.notes || '');
      setShowDeleteConfirm(false);
      setShowUnsavedConfirm(false);
      setSavedNotice(false);
      setActiveTab('timeline');
    } else {
      setDraft(null);
      setShowUnsavedConfirm(false);
    }
  }, [project]);

  const isDirty = useMemo(() => {
    if (!project || !draft) return false;
    const normalizedOriginal: Project = {
      ...project,
      steps: [...project.steps],
      actualDates: normalizeActualDates(project.actualDates),
      targetDates: { ...(project.targetDates || {}) },
      ...(project.initialTargetDates
        ? { initialTargetDates: { ...project.initialTargetDates } }
        : {}),
      skippedSteps: { ...(project.skippedSteps || {}) },
      extendedSteps: { ...(project.extendedSteps || {}) },
    };
    return JSON.stringify(draft) !== JSON.stringify(normalizedOriginal);
  }, [project, draft]);

  const targetDates = useMemo(() => {
    if (!draft) return [];
    return getDefaultTargetDates(draft.targetPenyelesaian);
  }, [draft?.targetPenyelesaian]);

  const projectKPI = useMemo(() => {
    if (!draft) {
      return { timeline: 0, benefit: 0, sensoric: 0, speed: 0, comp: 0, basic: 100 };
    }
    return getProjectKPI(draft);
  }, [draft]);

  const updateDraftRecalculated = (
    patch: Partial<Project>,
    forcedStatus?: Project['status'] | 'Recalculate'
  ) => {
    setSavedNotice(false);
    setDraft((prev) => {
      if (!prev) return prev;
      return recalculateProjectMetrics({ ...prev, ...patch }, forcedStatus);
    });
  };

  const updateDraftField = (patch: Partial<Project>) => {
    setSavedNotice(false);
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleSaveChanges = () => {
    if (!draft || !onUpdateProject) return;
    onUpdateProject(draft);
    setShowUnsavedConfirm(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const requestClose = () => {
    if (isDirty) {
      setShowUnsavedConfirm(true);
      return;
    }
    onClose();
  };

  const effectiveEditSection = lockedSection || editSection;

  const activeSectionMembers = useMemo(() => {
    return teamUsers
      .filter(
        (u) =>
          isUserActive(u) &&
          u.role !== 'Manager R&D' &&
          u.section === effectiveEditSection
      )
      .sort((a, b) => a.picKey.localeCompare(b.picKey));
  }, [teamUsers, effectiveEditSection]);

  const otherActiveMembers = useMemo(() => {
    if (lockedSection) return [];
    return teamUsers
      .filter(
        (u) =>
          isUserActive(u) &&
          u.role !== 'Manager R&D' &&
          u.section !== effectiveEditSection
      )
      .sort((a, b) => a.section.localeCompare(b.section) || a.picKey.localeCompare(b.picKey));
  }, [teamUsers, effectiveEditSection, lockedSection]);

  const legacySelectedPics = useMemo(() => {
    const knownActiveKeys = new Set(
      [...activeSectionMembers, ...otherActiveMembers].map((u) => u.picKey.toUpperCase())
    );
    return editSelectedPics.filter((pk) => !knownActiveKeys.has(pk.toUpperCase()));
  }, [editSelectedPics, activeSectionMembers, otherActiveMembers]);

  const normalizedDraftPics = useMemo(
    () => (draft ? extractPICs(draft.pic).sort() : []),
    [draft?.pic]
  );

  const normalizedEditPics = useMemo(() => {
    const base = [...editSelectedPics];
    if (lockedPicKey) {
      const locked = lockedPicKey.trim().toUpperCase();
      if (!base.includes(locked)) base.unshift(locked);
    }
    return Array.from(new Set(base.map((p) => p.trim().toUpperCase()).filter(Boolean))).sort();
  }, [editSelectedPics, lockedPicKey]);

  const hasPicChanged = useMemo(() => {
    if (!draft) return false;
    return JSON.stringify(normalizedDraftPics) !== JSON.stringify(normalizedEditPics);
  }, [draft, normalizedDraftPics, normalizedEditPics]);

  const handleTogglePic = (picKey: string) => {
    const upper = picKey.trim().toUpperCase();
    if (lockedPicKey && upper === lockedPicKey.trim().toUpperCase()) return;
    setPicError('');
    setEditSelectedPics((prev) =>
      prev.includes(upper) ? prev.filter((item) => item !== upper) : [...prev, upper]
    );
  };

  const handleApplyBasicInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;

    const picTokens = [...editSelectedPics];
    if (lockedPicKey) {
      const normalizedLocked = lockedPicKey.trim().toUpperCase();
      if (!picTokens.includes(normalizedLocked)) {
        picTokens.unshift(normalizedLocked);
      }
    }

    const uniquePics = Array.from(
      new Set(picTokens.map((s) => s.trim().toUpperCase()).filter(Boolean))
    );
    if (uniquePics.length === 0) {
      setPicError('Pilih minimal 1 PIC aktif untuk proyek ini.');
      return;
    }
    setPicError('');

    const normalizedPic = uniquePics.join(', ');
    setEditSelectedPics(uniquePics);

    let nextNotes = editNotes.trim();
    if (hasPicChanged && recordHandoverLog) {
      const prevPics = extractPICs(draft.pic);
      const removed = prevPics.filter((p) => !uniquePics.includes(p));
      const added = uniquePics.filter((p) => !prevPics.includes(p));
      const fromLabel = removed.length > 0 ? removed.join(', ') : prevPics.join(', ') || 'TBD';
      const toLabel = added.length > 0 ? added.join(', ') : uniquePics.join(', ');
      const completedCount = draft.steps.filter(Boolean).length;
      const handoverLine = buildHandoverNote(
        fromLabel,
        toLabel,
        completedCount,
        draft.steps.length,
        handoverReason
      );
      nextNotes = nextNotes ? `${nextNotes}\n${handoverLine}` : handoverLine;
      setEditNotes(nextNotes);
      setHandoverReason('');
    }

    updateDraftField({
      kodeProject: editKode.trim().toUpperCase() || draft.kodeProject,
      namaProject: editNama.trim() || draft.namaProject,
      section: lockedSection || editSection,
      kategori: editKategori,
      pic: normalizedPic,
      picKeys: uniquePics,
      requestBy: editRequestBy.trim() || 'INTERNAL',
      notes: nextNotes,
    });
  };

  const handleToggleHoldCancel = () => {
    if (!draft) return;
    const nextForcedStatus = draft.status === 'Hold/Cancel' ? 'Recalculate' : 'Hold/Cancel';
    updateDraftRecalculated({}, nextForcedStatus);
  };

  const handleTargetCompletionChange = (val: string) => {
    if (!draft) return;
    const hasActiveExtends =
      Object.values(draft.extendedSteps || {}).some(Boolean) ||
      Boolean(draft.extendHistory && draft.extendHistory.length > 0);
    const shouldSnapshotInitial =
      hasActiveExtends &&
      !draft.initialTargetDate &&
      Boolean(draft.targetPenyelesaian) &&
      Boolean(val) &&
      val !== draft.targetPenyelesaian;
    updateDraftRecalculated({
      targetPenyelesaian: val,
      ...(shouldSnapshotInitial ? { initialTargetDate: draft.targetPenyelesaian } : {}),
    });
  };

  const handleDateChange = (index: number, val: string) => {
    if (!draft) return;
    const nextDates = { ...normalizeActualDates(draft.actualDates) };
    if (val) nextDates[index] = val;
    else delete nextDates[index];

    const nextSteps = [...draft.steps];
    nextSteps[index] = Boolean(val);
    updateDraftRecalculated({ actualDates: nextDates, steps: nextSteps });
  };

  const handleTargetDateChange = (index: number, val: string) => {
    if (!draft) return;
    const prevStageDate = draft.targetDates?.[index] || targetDates[index];
    const shouldSnapshotStage =
      Boolean(draft.extendedSteps?.[index]) &&
      !draft.initialTargetDates?.[index] &&
      Boolean(prevStageDate) &&
      prevStageDate !== val;
    const nextInitialTargets = shouldSnapshotStage
      ? {
          ...(draft.initialTargetDates || draft.targetDates || {}),
          [index]: prevStageDate,
        }
      : draft.initialTargetDates;
    const nextTargets = { ...(draft.targetDates || {}), [index]: val };
    updateDraftRecalculated({
      targetDates: nextTargets,
      ...(nextInitialTargets ? { initialTargetDates: nextInitialTargets } : {}),
    });
  };

  const handleToggleSkip = (index: number) => {
    if (!draft) return;
    const nextSkipped = { ...(draft.skippedSteps || {}) };
    nextSkipped[index] = !nextSkipped[index];
    updateDraftRecalculated({ skippedSteps: nextSkipped });
  };

  const handleToggleExtend = (index: number) => {
    if (!draft) return;
    const nextExtended = { ...(draft.extendedSteps || {}) };
    const turningOn = !nextExtended[index];
    nextExtended[index] = turningOn;

    let nextInitialTargets = draft.initialTargetDates;
    if (turningOn) {
      const currentStageDate = draft.targetDates?.[index] || targetDates[index];
      if (!nextInitialTargets) {
        nextInitialTargets = {
          ...(draft.targetDates || {}),
          ...(currentStageDate ? { [index]: currentStageDate } : {}),
        };
      } else if (!nextInitialTargets[index] && currentStageDate) {
        nextInitialTargets = { ...nextInitialTargets, [index]: currentStageDate };
      }
    }

    updateDraftRecalculated({
      extendedSteps: nextExtended,
      ...(nextInitialTargets && Object.keys(nextInitialTargets).length > 0
        ? { initialTargetDates: nextInitialTargets }
        : {}),
    });
  };

  const handleStepToggle = (index: number) => {
    if (!draft) return;
    const nextSteps = [...draft.steps];
    nextSteps[index] = !nextSteps[index];

    const nextDates = { ...normalizeActualDates(draft.actualDates) };
    if (!nextSteps[index]) {
      delete nextDates[index];
    } else if (!nextDates[index]) {
      nextDates[index] = new Date().toISOString().split('T')[0];
    }
    updateDraftRecalculated({ actualDates: nextDates, steps: nextSteps });
  };

  if (!project || !draft) return null;

  const actualDatesMap = normalizeActualDates(draft.actualDates);
  const completedStepsCount = draft.steps.filter(Boolean).length;
  const complexityDotColor =
    draft.kategori === 'Heavy'
      ? 'bg-red-500'
      : draft.kategori === 'Medium'
      ? 'bg-blue-500'
      : 'bg-pink-500';

  const renderBasicInfoForm = () => (
    <form
      onSubmit={handleApplyBasicInfo}
      className="p-4 bg-white border border-slate-200/90 rounded-xl space-y-3.5"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <h3 className="text-xs font-bold text-slate-800">Informasi Project</h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="edit-kode"
            className="block text-[11px] font-semibold text-slate-500 mb-1"
          >
            Kode Project
          </label>
          <input
            id="edit-kode"
            type="text"
            value={editKode}
            onChange={(e) => setEditKode(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
          />
        </div>
        <div>
          <label
            htmlFor="edit-section"
            className="block text-[11px] font-semibold text-slate-500 mb-1"
          >
            Section
          </label>
          <select
            id="edit-section"
            value={lockedSection || editSection}
            disabled={Boolean(lockedSection)}
            onChange={(e) => setEditSection(e.target.value as Exclude<Section, 'All'>)}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            {WORK_SECTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label
          htmlFor="edit-nama"
          className="block text-[11px] font-semibold text-slate-500 mb-1"
        >
          Nama Project
        </label>
        <input
          id="edit-nama"
          type="text"
          value={editNama}
          onChange={(e) => setEditNama(e.target.value)}
          className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="edit-kategori"
            className="block text-[11px] font-semibold text-slate-500 mb-1"
          >
            Kategori
          </label>
          <select
            id="edit-kategori"
            value={editKategori}
            onChange={(e) => setEditKategori(e.target.value as Complexity)}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
          >
            <option value="Heavy">Heavy</option>
            <option value="Medium">Medium</option>
            <option value="Easy">Easy</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="edit-req"
            className="block text-[11px] font-semibold text-slate-500 mb-1"
          >
            Requested By
          </label>
          <input
            id="edit-req"
            type="text"
            value={editRequestBy}
            onChange={(e) => setEditRequestBy(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
          />
        </div>
      </div>

      {/* Active PIC Multi-Select Picker (replaces error-prone free-text input) */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="block text-[11px] font-semibold text-slate-500">
            PIC Proyek (Section {effectiveEditSection})
          </span>
          {otherActiveMembers.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOtherSectionsPics((prev) => !prev)}
              className="text-[11px] font-semibold text-[#5B52F0] hover:text-[#4338CA]"
            >
              {showOtherSectionsPics ? 'Sembunyikan Section Lain' : '+ PIC Section Lain'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {activeSectionMembers.map((member) => {
            const pk = member.picKey.toUpperCase();
            const isLockedOwn = Boolean(lockedPicKey && pk === lockedPicKey.trim().toUpperCase());
            const isChecked = isLockedOwn || editSelectedPics.includes(pk);
            return (
              <label
                key={member.id}
                title={`${member.fullName} (${member.role})`}
                className={cn(
                  'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors',
                  isLockedOwn
                    ? 'bg-[#EEF0FF] border-[#5B52F0]/40 text-[#4338CA] cursor-default'
                    : isChecked
                    ? 'bg-[#EEF0FF]/70 border-[#5B52F0]/40 text-slate-900 cursor-pointer'
                    : 'bg-[#FBFBFD] border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={isLockedOwn}
                    onChange={() => handleTogglePic(pk)}
                    className="rounded border-slate-300 text-[#5B52F0] focus:ring-[#5B52F0]"
                  />
                  <span className="min-w-0">
                    <span className="font-semibold block truncate">{pk}</span>
                    <span className="text-[10px] text-slate-400 block truncate">
                      {member.fullName}
                    </span>
                  </span>
                </span>
                {isLockedOwn && <Lock className="w-3 h-3 text-[#5B52F0] shrink-0" />}
              </label>
            );
          })}
        </div>

        {showOtherSectionsPics && otherActiveMembers.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-100">
            <span className="block text-[10px] font-semibold text-slate-400 mb-1.5">
              Anggota Aktif Section Lain
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {otherActiveMembers.map((member) => {
                const pk = member.picKey.toUpperCase();
                const isChecked = editSelectedPics.includes(pk);
                return (
                  <label
                    key={member.id}
                    title={`${member.fullName} · Section ${member.section}`}
                    className={cn(
                      'flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors',
                      isChecked
                        ? 'bg-[#EEF0FF]/70 border-[#5B52F0]/40 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleTogglePic(pk)}
                      className="rounded border-slate-300 text-[#5B52F0] focus:ring-[#5B52F0]"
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

        {legacySelectedPics.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {legacySelectedPics.map((pk) => {
              const matched = getUserByPicKey(pk, teamUsers);
              const isInactive = matched && !isUserActive(matched);
              return (
                <label
                  key={pk}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={editSelectedPics.includes(pk)}
                    onChange={() => handleTogglePic(pk)}
                    className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                  />
                  <span>
                    {pk}
                    {isInactive ? ' (Nonaktif)' : ' (Lainnya)'}
                  </span>
                </label>
              );
            })}
          </div>
        )}

        {lockedPicKey && (
          <p className="text-[10px] text-slate-500 mt-1.5">
            PIC Anda ({lockedPicKey}) tetap tercantum; Anda bisa menambah rekan satu section.
          </p>
        )}

        {picError && (
          <p role="alert" className="text-[11px] font-semibold text-rose-600 mt-1.5">
            {picError}
          </p>
        )}

        {hasPicChanged && (
          <div className="mt-2.5 p-3 rounded-lg bg-[#EEF0FF]/60 border border-[#5B52F0]/25 space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#4338CA] cursor-pointer">
              <input
                type="checkbox"
                checked={recordHandoverLog}
                onChange={(e) => setRecordHandoverLog(e.target.checked)}
                className="rounded border-[#5B52F0] text-[#5B52F0] focus:ring-[#5B52F0]"
              />
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Catat pergantian PIC ke Notes sebagai log Handover</span>
            </label>
            {recordHandoverLog && (
              <input
                type="text"
                aria-label="Alasan handover PIC"
                value={handoverReason}
                onChange={(e) => setHandoverReason(e.target.value)}
                placeholder="Alasan singkat (opsional, misal: Rotasi beban kerja / Resign)"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
              />
            )}
          </div>
        )}
      </div>
      <div>
        <label
          htmlFor="edit-notes"
          className="block text-[11px] font-semibold text-slate-500 mb-1"
        >
          Catatan / Update Progress
        </label>
        <textarea
          id="edit-notes"
          rows={5}
          value={editNotes}
          onChange={(e) => setEditNotes(e.target.value)}
          placeholder="Tulis catatan atau progres terbaru proyek..."
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0]"
        />
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          className="px-3.5 py-1.5 bg-[#5B52F0] text-white text-xs font-semibold rounded-lg hover:bg-[#4C43DB] flex items-center gap-1.5 transition-colors"
        >
          <Check className="w-3.5 h-3.5" /> Terapkan ke Draft
        </button>
      </div>
    </form>
  );

  const renderTimelineSection = () => (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-bold text-slate-700">14-Step SLA Timeline</h3>
        <span className="text-xs text-slate-500 tabular-nums">
          {completedStepsCount} / {draft.steps.length} tahap selesai
        </span>
      </div>

      {draft.extendHistory && draft.extendHistory.length > 0 && (
        <div
          data-testid="extend-history-card"
          className="mb-4 p-3 rounded-xl border border-amber-200/90 bg-amber-50/50 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <History className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Riwayat Extend ({draft.extendHistory.length} revisi)</span>
            </div>
            {draft.initialTargetDate && (
              <span className="text-[11px] font-medium text-amber-800 tabular-nums">
                Rencana awal: <strong className="font-semibold">{formatShortDate(draft.initialTargetDate)}</strong>
                {draft.targetPenyelesaian ? ` → ${formatShortDate(draft.targetPenyelesaian)}` : ''}
              </span>
            )}
          </div>
          <div className="divide-y divide-amber-200/60 border-t border-amber-200/60">
            {draft.extendHistory.map((ext, i) => {
              const stageNums = Object.keys(ext.targetDates || {})
                .map((k) => Number(k) + 1)
                .filter((n) => Number.isFinite(n))
                .sort((a, b) => a - b);
              const revDate = ext.revisedTarget || ext.targetDate;
              return (
                <div
                  key={`${ext.rev}-${i}`}
                  className="py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-amber-900">{ext.rev}</span>
                    {revDate && (
                      <span className="text-slate-700 tabular-nums">
                        Target: {formatShortDate(revDate)}
                      </span>
                    )}
                    {stageNums.length > 0 && (
                      <span className="text-slate-500">
                        (Stage {stageNums.join(', ')})
                      </span>
                    )}
                  </div>
                  {typeof ext.delayDays === 'number' && ext.delayDays > 0 && (
                    <span className="font-semibold text-rose-700 tabular-nums">
                      +{ext.delayDays} hari
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="relative pl-3">
        <div className="absolute left-[23px] top-5 bottom-5 w-px bg-slate-200" />
        <div className="space-y-3">
          {SLA_STEPS.map((step, index) => {
            const isSkipped = draft.skippedSteps?.[index];
            const isCompleted = draft.steps[index];
            const isCurrent =
              !isSkipped &&
              !isCompleted &&
              (index === 0 || draft.steps[index - 1] || draft.skippedSteps?.[index - 1]);

            const targetDate = draft.targetDates?.[index] || targetDates[index];
            const actualDate = actualDatesMap[index] || '';

            let status: 'pending' | 'ontime' | 'delayed' | 'skipped' = 'pending';
            if (isSkipped) {
              status = 'skipped';
            } else if (actualDate) {
              if (targetDate && new Date(actualDate) > new Date(targetDate)) {
                status = 'delayed';
              } else {
                status = 'ontime';
              }
            } else if (isCompleted) {
              status = 'ontime';
            }

            return (
              <div
                key={index}
                className={cn(
                  'relative flex items-start gap-3',
                  isSkipped && 'opacity-55 grayscale'
                )}
              >
                <div className="flex-shrink-0 relative z-10 mt-3">
                  {status === 'skipped' ? (
                    <div className="w-6 h-6 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center ring-4 ring-[#F7F8FA]">
                      <X className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  ) : status === 'ontime' ? (
                    <div className="w-6 h-6 rounded-full bg-emerald-100 border border-emerald-500 flex items-center justify-center ring-4 ring-[#F7F8FA]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    </div>
                  ) : status === 'delayed' ? (
                    <div className="w-6 h-6 rounded-full bg-rose-100 border border-rose-500 flex items-center justify-center ring-4 ring-[#F7F8FA]">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                    </div>
                  ) : isCurrent ? (
                    <div className="w-6 h-6 rounded-full bg-[#EEF0FF] border-2 border-[#5B52F0] flex items-center justify-center ring-4 ring-[#F7F8FA]">
                      <div className="w-2 h-2 rounded-full bg-[#5B52F0]" />
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-white border border-slate-300 flex items-center justify-center ring-4 ring-[#F7F8FA]" />
                  )}
                </div>

                <div className="flex-1 min-w-0 bg-white border border-slate-200/90 rounded-xl p-3.5 hover:border-slate-300 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h4
                      className={cn(
                        'text-[13px] font-semibold flex flex-wrap items-center gap-2',
                        status === 'delayed'
                          ? 'text-rose-700'
                          : status === 'skipped'
                          ? 'text-slate-500 line-through'
                          : 'text-slate-800'
                      )}
                    >
                      <span className="font-mono text-[11px] text-slate-400">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span>{step}</span>
                      {draft.extendedSteps?.[index] && (
                        <span className="text-[10px] font-semibold text-amber-600">· Extended</span>
                      )}
                    </h4>

                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                      {!isSkipped && (
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isCompleted || false}
                            onChange={() => handleStepToggle(index)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                          <span
                            className={cn(
                              'text-[11px] font-semibold',
                              isCompleted ? 'text-emerald-600' : 'text-slate-500'
                            )}
                          >
                            {isCompleted ? 'Done' : 'Mark Done'}
                          </span>
                        </label>
                      )}
                      <label className="flex items-center gap-1.5 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={isSkipped || false}
                          onChange={() => handleToggleSkip(index)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-slate-600 focus:ring-slate-500 cursor-pointer"
                        />
                        <span className="text-[11px] font-medium text-slate-400 group-hover:text-slate-600">
                          Skip
                        </span>
                      </label>
                      {!isCompleted && !isSkipped && (
                        <label className="flex items-center gap-1.5 cursor-pointer group">
                          <input
                            type="checkbox"
                            checked={draft.extendedSteps?.[index] || false}
                            onChange={() => handleToggleExtend(index)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                          />
                          <span className="text-[11px] font-medium text-slate-400 group-hover:text-amber-600">
                            Extend
                          </span>
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="px-2.5 py-2 rounded-lg border bg-[#FBFBFD] border-slate-200/80">
                      <label className="text-[10px] font-semibold text-slate-400 block mb-0.5">
                        Target Date
                      </label>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                        <input
                          type="date"
                          disabled={isSkipped || false}
                          value={targetDate || ''}
                          onChange={(e) => handleTargetDateChange(index, e.target.value)}
                          className="w-full text-xs font-medium text-slate-700 bg-transparent border-none p-0 focus:ring-0 outline-none disabled:opacity-50 cursor-pointer tabular-nums"
                        />
                      </div>
                      {draft.initialTargetDates?.[index] &&
                        targetDate &&
                        draft.initialTargetDates[index] !== targetDate && (
                          <div className="mt-1 pt-1 border-t border-slate-200/70 flex items-center gap-1 text-[10px] font-medium text-amber-700 tabular-nums">
                            <History className="w-2.5 h-2.5 shrink-0" />
                            <span>Rencana awal: {formatShortDate(draft.initialTargetDates[index])}</span>
                          </div>
                        )}
                    </div>

                    <div
                      className={cn(
                        'px-2.5 py-2 rounded-lg border',
                        isSkipped
                          ? 'bg-slate-50 border-slate-200'
                          : status === 'delayed'
                          ? 'bg-rose-50/70 border-rose-200'
                          : status === 'ontime'
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-white border-slate-200'
                      )}
                    >
                      <label
                        className={cn(
                          'text-[10px] font-semibold block mb-0.5',
                          isSkipped
                            ? 'text-slate-400'
                            : status === 'delayed'
                            ? 'text-rose-600'
                            : status === 'ontime'
                            ? 'text-emerald-600'
                            : 'text-[#5B52F0]'
                        )}
                      >
                        Actual Date
                      </label>
                      <input
                        type="date"
                        disabled={isSkipped || false}
                        value={actualDate || ''}
                        onChange={(e) => handleDateChange(index, e.target.value)}
                        className={cn(
                          'w-full text-xs px-1.5 py-0.5 border rounded bg-white focus:outline-none focus:ring-2 transition-colors disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400 cursor-pointer tabular-nums',
                          !isSkipped && status === 'delayed'
                            ? 'border-rose-300 text-rose-700 focus:ring-rose-200'
                            : !isSkipped && status === 'ontime'
                            ? 'border-emerald-300 text-emerald-700 focus:ring-emerald-200'
                            : 'border-slate-200 text-slate-700 focus:ring-[#5B52F0]/20'
                        )}
                      />
                    </div>
                  </div>

                  {!isSkipped && status === 'delayed' && (
                    <div className="mt-2.5 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 border border-rose-200 tabular-nums">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Delay: {getWorkingDaysDelayed(targetDate, actualDate)} Hari Kerja
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderKPISection = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-slate-700">Project KPI &amp; Quality Assessment</h4>
        <span className="text-xs text-slate-500 tabular-nums">
          Delay: {draft.delayDays} hari kerja
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/90">
          <div className="text-[11px] font-semibold text-slate-500 mb-1">Timeline Accuracy</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {projectKPI.timeline}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Evaluasi akhir ketepatan penyelesaian proyek
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200/90">
          <div className="text-[11px] font-semibold text-slate-500 mb-1">Speed</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">{projectKPI.speed}%</div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            Delay tercatat: {draft.delayDays} hari kerja
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200/90">
          <div className="text-[11px] font-semibold text-slate-500 mb-1">Sistem Compliance</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">{projectKPI.comp}%</div>
          <div className="text-[11px] text-slate-400 mt-1">
            Rasio stage yang selesai tepat waktu
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200/90">
          <label
            htmlFor="doc-revisions-input"
            className="text-[11px] font-semibold text-slate-500 block mb-1.5"
          >
            Basic Principle (Doc Revisions)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="doc-revisions-input"
              type="number"
              min="0"
              value={draft.documentRevisions || 0}
              onChange={(e) =>
                updateDraftField({
                  documentRevisions: Math.max(0, parseInt(e.target.value, 10) || 0),
                })
              }
              className="w-20 text-sm px-2.5 py-1 border border-slate-200 rounded-lg focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 tabular-nums"
            />
            <span className="text-lg font-bold text-slate-900 ml-auto tabular-nums">
              {projectKPI.basic}%
            </span>
          </div>
        </div>

        {/* Benefit */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/90">
          <label
            htmlFor="benefit-select"
            className="text-[11px] font-semibold text-slate-500 block mb-1.5"
          >
            Benefit
          </label>
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <select
                id="benefit-select"
                value={
                  draft.benefitResult?.startsWith('Other:')
                    ? 'Other'
                    : draft.benefitResult || ''
                }
                onChange={(e) => {
                  if (e.target.value === 'Other') updateDraftField({ benefitResult: 'Other: ' });
                  else updateDraftField({ benefitResult: e.target.value });
                }}
                className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 bg-white"
              >
                <option value="">Select option...</option>
                <option value="Accepted">Accepted (100%)</option>
                <option value="Not significant different">Not significant different (75%)</option>
                <option value="Need Improvement">Need Improvement (40%)</option>
                <option value="Other">Other (specify)</option>
              </select>
              {draft.benefitResult?.startsWith('Other:') && (
                <input
                  type="text"
                  value={draft.benefitResult.replace('Other: ', '')}
                  onChange={(e) =>
                    updateDraftField({ benefitResult: 'Other: ' + e.target.value })
                  }
                  placeholder="Specify..."
                  className="w-full text-xs px-2.5 py-1.5 mt-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15"
                />
              )}
            </div>
            <span
              data-testid="benefit-score"
              className="text-base font-bold text-slate-900 ml-auto mt-0.5 whitespace-nowrap tabular-nums"
            >
              {projectKPI.benefit}%
            </span>
          </div>
        </div>

        {/* Sensoric */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/90">
          <label
            htmlFor="sensoric-select"
            className="text-[11px] font-semibold text-slate-500 block mb-1.5"
          >
            Sensoric Test Level
          </label>
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <select
                id="sensoric-select"
                value={
                  draft.sensoricResult?.startsWith('Other:')
                    ? 'Other'
                    : draft.sensoricResult || ''
                }
                onChange={(e) => {
                  if (e.target.value === 'Other') updateDraftField({ sensoricResult: 'Other: ' });
                  else updateDraftField({ sensoricResult: e.target.value });
                }}
                className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 bg-white"
              >
                <option value="">Select option...</option>
                <option value="Accepted">Accepted (100%)</option>
                <option value="Not significant different">Not significant different (75%)</option>
                <option value="Need Improvement">Need Improvement (40%)</option>
                <option value="Other">Other (specify)</option>
              </select>
              {draft.sensoricResult?.startsWith('Other:') && (
                <input
                  type="text"
                  value={draft.sensoricResult.replace('Other: ', '')}
                  onChange={(e) =>
                    updateDraftField({ sensoricResult: 'Other: ' + e.target.value })
                  }
                  placeholder="Specify..."
                  className="w-full text-xs px-2.5 py-1.5 mt-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15"
                />
              )}
            </div>
            <span
              data-testid="sensoric-score"
              className="text-base font-bold text-slate-900 ml-auto mt-0.5 whitespace-nowrap tabular-nums"
            >
              {projectKPI.sensoric}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] z-40 transition-opacity"
        onClick={requestClose}
      />

      {/* ClickUp-inspired Task Detail Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detail Project ${draft.kodeProject}`}
        className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-2xl bg-white shadow-2xl border-l border-slate-200 flex flex-col"
      >
        {/* Top Control Bar: Metadata + Close */}
        <div className="px-5 py-3 border-b border-slate-200/80 bg-[#FBFBFD] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <span className={cn('w-2 h-2 rounded-xs shrink-0', complexityDotColor)} />
            <span className="font-mono font-semibold text-slate-800">{draft.kodeProject}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-600">{draft.section}</span>
            <span aria-hidden="true">·</span>
            <span>{draft.kategori}</span>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Close project details"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Project Title & Persistent Quick Controls */}
        <div className="px-5 py-4 border-b border-slate-200/80 bg-white shrink-0 space-y-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {draft.namaProject}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-500">
              <span>
                <span className="font-semibold text-slate-700">PIC:</span> {draft.pic}
              </span>
              <span>
                <span className="font-semibold text-slate-700">Req:</span> {draft.requestBy}
              </span>
              <span>
                <span className="font-semibold text-slate-700">Status:</span> {draft.status}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <div className="px-3 py-2 rounded-lg bg-[#F7F8FA] border border-slate-200/80">
              <div className="text-[10px] font-semibold text-slate-400 mb-0.5">
                Target Completion
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
                <input
                  type="date"
                  aria-label="Target Completion Date"
                  value={draft.targetPenyelesaian.split('T')[0]}
                  onChange={(e) => handleTargetCompletionChange(e.target.value)}
                  className="font-semibold text-slate-800 text-xs w-full bg-transparent border-none p-0 focus:ring-0 outline-none tabular-nums"
                />
              </div>
              {draft.initialTargetDate &&
                draft.initialTargetDate.slice(0, 10) !== draft.targetPenyelesaian.slice(0, 10) && (
                  <div className="mt-1 text-[10px] font-medium text-amber-700 tabular-nums">
                    Awal: {formatShortDate(draft.initialTargetDate)}
                  </div>
                )}
            </div>

            <div className="px-3 py-2 rounded-lg bg-[#F7F8FA] border border-slate-200/80">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 mb-1">
                <span>Overall Progress</span>
                <span className="text-slate-700 tabular-nums">
                  {draft.status === 'Hold/Cancel' ? 100 : draft.progress}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-300',
                    draft.status === 'Hold/Cancel'
                      ? 'bg-slate-400'
                      : draft.status === 'Overdue'
                      ? 'bg-rose-500'
                      : draft.status === 'Completed' || draft.progress === 100
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                  )}
                  style={{
                    width: `${draft.status === 'Hold/Cancel' ? 100 : draft.progress}%`,
                  }}
                />
              </div>
            </div>

            <div className="px-3 py-2 rounded-lg bg-[#F7F8FA] border border-slate-200/80 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">Hold / Cancel</div>
                <div className="text-xs font-semibold text-slate-700 truncate">
                  {draft.status === 'Hold/Cancel' ? 'Ditunda (Hold)' : 'Proyek Aktif'}
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  aria-label="Hold or Cancel Project"
                  checked={draft.status === 'Hold/Cancel'}
                  onChange={handleToggleHoldCancel}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-slate-600" />
              </label>
            </div>
          </div>
        </div>

        {/* ClickUp Underline Tabs */}
        <div
          role="tablist"
          aria-label="Bagian detail project"
          className="px-5 border-b border-slate-200/80 bg-white flex items-center gap-5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'timeline'}
            onClick={() => setActiveTab('timeline')}
            className={cn(
              'py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap',
              activeTab === 'timeline'
                ? 'border-[#5B52F0] text-[#4338CA]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <ListChecks className="w-3.5 h-3.5" />
            SLA Timeline
            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
              ({completedStepsCount}/{draft.steps.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kpi'}
            onClick={() => setActiveTab('kpi')}
            className={cn(
              'py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap',
              activeTab === 'kpi'
                ? 'border-[#5B52F0] text-[#4338CA]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            KPI &amp; Kualitas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'info'}
            onClick={() => setActiveTab('info')}
            className={cn(
              'py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap',
              activeTab === 'info'
                ? 'border-[#5B52F0] text-[#4338CA]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <FileText className="w-3.5 h-3.5" />
            Info &amp; Catatan
          </button>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#F7F8FA]">
          {activeTab === 'timeline' && renderTimelineSection()}
          {activeTab === 'kpi' && renderKPISection()}
          {activeTab === 'info' && (
            <div className="space-y-4">
              {renderBasicInfoForm()}
              {draft.notes && (
                <div className="bg-amber-50/80 p-4 rounded-xl border border-amber-200/80">
                  <span className="text-[11px] font-bold text-amber-800 block mb-1">
                    Catatan Tersimpan Saat Ini
                  </span>
                  <p className="text-xs text-amber-950 whitespace-pre-line leading-relaxed">
                    {draft.notes}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inline Unsaved Changes Guard */}
        {showUnsavedConfirm && isDirty && (
          <div
            role="alert"
            data-testid="project-unsaved-confirm"
            className="px-5 py-3 bg-amber-50 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Ada perubahan belum disimpan. Yakin ingin menutup?</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUnsavedConfirm(false)}
                className="px-2.5 py-1.5 bg-white border border-amber-300 text-amber-800 text-xs font-semibold rounded-md hover:bg-amber-100 transition-colors"
              >
                Kembali Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedConfirm(false);
                  onClose();
                }}
                className="px-2.5 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-md hover:bg-amber-700 transition-colors"
              >
                Tutup Tanpa Simpan
              </button>
            </div>
          </div>
        )}

        {/* Footer with Explicit Save (1 Write per Save) */}
        <div className="px-5 py-3.5 border-t border-slate-200/90 bg-white flex flex-wrap justify-between items-center gap-2 shrink-0">
          <div>
            {onDeleteProject &&
              (showDeleteConfirm ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteProject(project.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 transition-colors"
                  >
                    Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-3 py-1.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 transition-colors"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="px-3 py-1.5 bg-rose-50 text-rose-600 text-xs font-semibold rounded-lg hover:bg-rose-100 transition-colors"
                >
                  Delete
                </button>
              ))}
          </div>

          <div className="flex items-center gap-2">
            {savedNotice && !isDirty && (
              <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1 mr-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Tersimpan
              </span>
            )}
            <button
              type="button"
              onClick={requestClose}
              className="px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 transition-colors"
            >
              {isDirty ? 'Batal' : 'Tutup'}
            </button>
            <button
              type="button"
              disabled={!isDirty}
              onClick={handleSaveChanges}
              className="px-4 py-2 bg-[#5B52F0] text-white text-xs font-semibold rounded-lg hover:bg-[#4C43DB] disabled:bg-slate-300 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Perubahan
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
