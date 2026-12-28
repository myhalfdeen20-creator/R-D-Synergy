import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Complexity,
  Project,
  ProjectSheetGroup,
  ReportDocumentEntry,
  Section,
  SLA_STEPS,
  UserAccount,
} from '../types';
import {
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
  Save,
  ListChecks,
  BarChart3,
  FileText,
  Lock,
  ArrowRightLeft,
  History,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  RefreshCw,
  CalendarCheck2,
} from 'lucide-react';
import {
  applyTargetDateChange,
  cn,
  extractPICs,
  extractYearFromDate,
  getActiveStepCounts,
  getDefaultTargetDates,
  getEffectiveProjectStatus,
  getProjectKPI,
  getWibTodayISO,
  getWorkingDaysDelayed,
  normalizeActualDates,
  recalculateProjectMetrics,
} from '../utils';
import { reconcileRemoteDraft, serializeDraftSnapshot } from '../utils/draftSyncGuard';
import { classifySheetGroup } from '../utils/dashboardAnalytics';
import { isProjectConflictError } from '../utils/apiResponseGuard';
import { useBeforeUnloadWarning } from '../hooks/useBeforeUnloadWarning';
import {
  USER_ACCOUNTS,
  WORK_SECTIONS,
  buildHandoverNote,
  getUserByPicKey,
  isUserActive,
} from '../auth/users';
import { useFeedback } from './FeedbackProvider';
import {
  keepTimelineStepExpanded,
  shouldCollapseTimelineStep,
} from '../timelineUxHelpers';

interface ProjectModalProps {
  project: Project | null;
  onClose: () => void;
  onUpdateProject?: (
    project: Project,
    options?: { expectedUpdatedAt?: string; forceOverwrite?: boolean }
  ) => Promise<void> | void;
  onDeleteProject?: (projectId: string) => Promise<void> | void;
  onValidateDuplicateCode?: (
    kodeProject: string,
    section: Section,
    year: string,
    excludeId?: string
  ) => Promise<boolean>;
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
  onValidateDuplicateCode,
  lockedSection,
  lockedPicKey,
  teamUsers = USER_ACCOUNTS,
}: ProjectModalProps) {
  const { showToast, confirm } = useFeedback();
  const [draft, setDraft] = useState<Project | null>(null);
  const [activeTab, setActiveTab] = useState<ModalTab>('timeline');
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [hasRemoteUpdate, setHasRemoteUpdate] = useState(false);
  const [conflictServerProject, setConflictServerProject] = useState<Project | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [compactCompleted, setCompactCompleted] = useState(true);
  const [expandedStepIndices, setExpandedStepIndices] = useState<Record<number, boolean>>({});
  const [isTitleExpanded, setIsTitleExpanded] = useState(false);

  const prevProjectIdRef = useRef<string | null>(null);
  const isDirtyRef = useRef(false);
  const baseSnapshotRef = useRef<string | null>(null);
  const openedUpdatedAtRef = useRef<string | undefined>(undefined);
  const [showOtherSectionsPics, setShowOtherSectionsPics] = useState(false);
  const [recordHandoverLog, setRecordHandoverLog] = useState(true);
  const [handoverReason, setHandoverReason] = useState('');
  const [picError, setPicError] = useState('');

  useBeforeUnloadWarning(Boolean(project && isDirty));

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  const normalizeForDraft = (p: Project): Project => {
    const picKeys = extractPICs(p.pic);
    return {
      ...p,
      picKeys,
      steps: [...p.steps],
      actualDates: normalizeActualDates(p.actualDates),
      targetDates: { ...(p.targetDates || {}) },
      ...(p.initialTargetDates
        ? { initialTargetDates: { ...p.initialTargetDates } }
        : {}),
      skippedSteps: { ...(p.skippedSteps || {}) },
      extendedSteps: { ...(p.extendedSteps || {}) },
      ...(p.reportDocuments
        ? { reportDocuments: p.reportDocuments.map((d) => ({ ...d })) }
        : {}),
      notes: p.notes || '',
    };
  };

  useEffect(() => {
    if (project) {
      const normalizedIncoming = normalizeForDraft(project);
      const incomingSnapshot = serializeDraftSnapshot(normalizedIncoming);
      const isDifferentProject = prevProjectIdRef.current !== project.id;
      const action = reconcileRemoteDraft({
        prevContextId: prevProjectIdRef.current,
        nextContextId: project.id,
        isDirty: isDirtyRef.current,
        baseSnapshot: baseSnapshotRef.current,
        incomingSnapshot,
      });

      if (action === 'noop') {
        return;
      }
      if (action === 'remote-update-pending') {
        setHasRemoteUpdate(true);
        return;
      }

      prevProjectIdRef.current = project.id;
      baseSnapshotRef.current = incomingSnapshot;
      openedUpdatedAtRef.current = project.updatedAt;
      isDirtyRef.current = false;
      setDraft(normalizedIncoming);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      setConflictServerProject(null);
      setSaveError('');
      setShowUnsavedConfirm(false);
      setPicError('');
      if (isDifferentProject) {
        setShowOtherSectionsPics(false);
        setRecordHandoverLog(true);
        setHandoverReason('');
        setShowUnsavedConfirm(false);
        setActiveTab('timeline');
        setCompactCompleted(true);
        setExpandedStepIndices({});
        setIsTitleExpanded(false);
      }
    } else {
      prevProjectIdRef.current = null;
      baseSnapshotRef.current = null;
      openedUpdatedAtRef.current = undefined;
      isDirtyRef.current = false;
      setDraft(null);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      setConflictServerProject(null);
      setSaveError('');
      setShowUnsavedConfirm(false);
    }
  }, [project]);

  const handleReloadLatestRemote = (overrideProject?: Project) => {
    const source = overrideProject || project;
    if (!source) return;
    const normalizedIncoming = normalizeForDraft(source);
    baseSnapshotRef.current = serializeDraftSnapshot(normalizedIncoming);
    openedUpdatedAtRef.current = source.updatedAt;
    isDirtyRef.current = false;
    setDraft(normalizedIncoming);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setConflictServerProject(null);
    setSaveError('');
    setPicError('');
    setShowUnsavedConfirm(false);
  };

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
    setSaveError('');
    setIsDirty(true);
    setDraft((prev) => {
      if (!prev) return prev;
      return recalculateProjectMetrics({ ...prev, ...patch }, forcedStatus);
    });
  };

  const updateDraftField = (patch: Partial<Project>) => {
    setSaveError('');
    setIsDirty(true);
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const effectiveEditSection: Exclude<Section, 'All'> =
    lockedSection || (draft?.section && draft.section !== 'All' ? draft.section : 'MTPP');

  const draftSelectedPics = useMemo(
    () => (draft ? extractPICs(draft.pic) : []),
    [draft?.pic]
  );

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
    return draftSelectedPics.filter((pk) => !knownActiveKeys.has(pk.toUpperCase()));
  }, [draftSelectedPics, activeSectionMembers, otherActiveMembers]);

  const normalizedOriginalPics = useMemo(
    () => (project ? extractPICs(project.pic).sort() : []),
    [project?.pic]
  );

  const normalizedDraftPics = useMemo(() => {
    const base = [...draftSelectedPics];
    if (lockedPicKey) {
      const locked = lockedPicKey.trim().toUpperCase();
      if (!base.includes(locked)) base.unshift(locked);
    }
    return Array.from(new Set(base.map((p) => p.trim().toUpperCase()).filter(Boolean))).sort();
  }, [draftSelectedPics, lockedPicKey]);

  const hasPicChanged = useMemo(() => {
    if (!project || !draft) return false;
    return JSON.stringify(normalizedOriginalPics) !== JSON.stringify(normalizedDraftPics);
  }, [project, draft, normalizedOriginalPics, normalizedDraftPics]);

  const handleTogglePic = (picKey: string) => {
    const upper = picKey.trim().toUpperCase();
    if (lockedPicKey && upper === lockedPicKey.trim().toUpperCase()) return;
    setPicError('');
    setSaveError('');
    setIsDirty(true);
    setDraft((prev) => {
      if (!prev) return prev;
      const current = extractPICs(prev.pic);
      const next = current.includes(upper)
        ? current.filter((item) => item !== upper)
        : [...current, upper];
      if (lockedPicKey) {
        const locked = lockedPicKey.trim().toUpperCase();
        if (!next.includes(locked)) next.unshift(locked);
      }
      const unique = Array.from(new Set(next));
      return {
        ...prev,
        pic: unique.join(', '),
        picKeys: unique,
      };
    });
  };

  const handleSaveChanges = async (forceOverwrite = false) => {
    if (!draft || !project || !onUpdateProject || isSaving) return;

    const picTokens = extractPICs(draft.pic);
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
      setActiveTab('info');
      return;
    }
    setPicError('');

    let nextNotes = (draft.notes || '').trim();
    if (hasPicChanged && recordHandoverLog) {
      const prevPics = extractPICs(project.pic);
      const removed = prevPics.filter((p) => !uniquePics.includes(p));
      const added = uniquePics.filter((p) => !prevPics.includes(p));
      const fromLabel = removed.length > 0 ? removed.join(', ') : prevPics.join(', ') || 'TBD';
      const toLabel = added.length > 0 ? added.join(', ') : uniquePics.join(', ');
      const { completed: completedCount, active: activeCount } = getActiveStepCounts(draft);
      const handoverLine = buildHandoverNote(
        fromLabel,
        toLabel,
        completedCount,
        activeCount,
        handoverReason
      );
      nextNotes = nextNotes ? `${nextNotes}\n${handoverLine}` : handoverLine;
      setHandoverReason('');
    }

    const cleanedReportDocs = draft.reportDocuments
      ? draft.reportDocuments
          .map((d) => ({
            ...d,
            name: d.name.trim(),
            revisions: Math.max(0, Math.floor(Number(d.revisions) || 0)),
          }))
          .filter((d) => d.name.length > 0)
      : undefined;

    const syncedDocRevisions =
      cleanedReportDocs && cleanedReportDocs.length > 0
        ? Math.max(...cleanedReportDocs.map((d) => d.revisions))
        : Math.max(0, Math.floor(Number(draft.documentRevisions) || 0));

    const nextKode = draft.kodeProject.trim().toUpperCase() || project.kodeProject;
    const nextSection: Exclude<Section, 'All'> =
      lockedSection || (draft.section === 'All' ? 'MTPP' : draft.section);
    const nextActualCloseDate = (draft.actualCloseDate || '').trim().slice(0, 10) || undefined;
    const nextYear =
      (nextSection === 'IMP' && nextActualCloseDate
        ? extractYearFromDate(nextActualCloseDate)
        : '') ||
      extractYearFromDate(draft.targetPenyelesaian) ||
      draft.year ||
      project.year ||
      '';
    const origYear =
      (project.section === 'IMP' && project.actualCloseDate
        ? extractYearFromDate(project.actualCloseDate)
        : '') ||
      extractYearFromDate(project.targetPenyelesaian) ||
      project.year ||
      '';

    const identityChanged =
      nextKode !== (project.kodeProject || '').trim().toUpperCase() ||
      nextSection !== project.section ||
      nextYear !== origYear;

    const finalDraft: Project = {
      ...draft,
      kodeProject: nextKode,
      namaProject: draft.namaProject.trim() || project.namaProject,
      section: nextSection,
      pic: uniquePics.join(', '),
      picKeys: uniquePics,
      requestBy: draft.requestBy.trim() || 'INTERNAL',
      actualCloseDate: nextActualCloseDate,
      ...(nextYear ? { year: nextYear } : {}),
      documentRevisions: syncedDocRevisions,
      reportDocuments:
        cleanedReportDocs && cleanedReportDocs.length > 0 ? cleanedReportDocs : undefined,
      notes: nextNotes,
    };

    setIsSaving(true);
    setSaveError('');
    try {
      if (identityChanged && onValidateDuplicateCode && nextYear) {
        const isDuplicate = await onValidateDuplicateCode(nextKode, nextSection, nextYear, project.id);
        if (isDuplicate) {
          setSaveError(
            `Kode proyek "${nextKode}" sudah terdaftar di Section ${nextSection} tahun ${nextYear}. Gunakan kode proyek yang unik.`
          );
          setActiveTab('info');
          return;
        }
      }
      isDirtyRef.current = false;
      await onUpdateProject(finalDraft, {
        expectedUpdatedAt: openedUpdatedAtRef.current,
        forceOverwrite,
      });
      setIsDirty(false);
      setHasRemoteUpdate(false);
      setConflictServerProject(null);
      setShowUnsavedConfirm(false);
      showToast({
        tone: 'success',
        title: 'Perubahan project berhasil disimpan',
        description: `${finalDraft.kodeProject} — ${finalDraft.namaProject}`,
      });
      onClose();
    } catch (err) {
      isDirtyRef.current = true;
      if (isProjectConflictError(err)) {
        setConflictServerProject(err.serverProject || project);
        setSaveError('');
      } else {
        setSaveError(
          err instanceof Error ? err.message : 'Gagal menyimpan perubahan. Silakan coba lagi.'
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const requestClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowUnsavedConfirm(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showUnsavedConfirm) {
          setShowUnsavedConfirm(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [project, isDirty, isSaving, showUnsavedConfirm]);

  const handleToggleHoldCancel = async () => {
    if (!draft) return;
    const turningOnHold = draft.status !== 'Hold/Cancel';
    if (turningOnHold) {
      const ok = await confirm({
        tone: 'warning',
        title: 'Ubah Status ke Hold/Cancel?',
        description:
          'Proyek dengan status Hold/Cancel akan dihentikan sementara/dibatalkan dan dikeluarkan dari perhitungan proyek aktif pada KPI.\n\nSetelah ini, klik "Simpan Perubahan" untuk menerapkan ke database.',
        detail: `${draft.kodeProject} — ${draft.namaProject}`,
        confirmLabel: 'Ya, Tandai Hold/Cancel',
        cancelLabel: 'Batal',
      });
      if (!ok) return;
    }
    const nextForcedStatus = turningOnHold ? 'Hold/Cancel' : 'Recalculate';
    updateDraftRecalculated({}, nextForcedStatus);
  };

  const handleTargetCompletionChange = (val: string) => {
    if (!draft || !val) return;
    setSaveError('');
    setIsDirty(true);
    setDraft((prev) => (prev ? applyTargetDateChange(prev, val) : prev));
  };

  const handleActualCloseDateChange = (val: string) => {
    if (!draft) return;
    setSaveError('');
    setIsDirty(true);
    const cleaned = val.trim().slice(0, 10);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            actualCloseDate: cleaned || undefined,
          }
        : prev
    );
  };

  const handleDateChange = (index: number, val: string) => {
    if (!draft) return;
    // Keep the edited step expanded so native date pickers never unmount mid-selection (e.g. when changing month)
    setExpandedStepIndices((prev) => keepTimelineStepExpanded(prev, index));
    const nextDates = { ...normalizeActualDates(draft.actualDates) };
    if (val) nextDates[index] = val;
    else delete nextDates[index];

    const nextSteps = [...draft.steps];
    nextSteps[index] = Boolean(val);
    updateDraftRecalculated({ actualDates: nextDates, steps: nextSteps });
  };

  const handleTargetDateChange = (index: number, val: string) => {
    if (!draft) return;
    setExpandedStepIndices((prev) => keepTimelineStepExpanded(prev, index));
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
    setExpandedStepIndices((prev) => keepTimelineStepExpanded(prev, index));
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

    if (nextSteps[index]) {
      // Keep step expanded after clicking Mark Done so user can adjust Actual Date immediately
      setExpandedStepIndices((prev) => keepTimelineStepExpanded(prev, index));
    }

    const nextDates = { ...normalizeActualDates(draft.actualDates) };
    if (!nextSteps[index]) {
      delete nextDates[index];
    } else if (!nextDates[index]) {
      nextDates[index] = getWibTodayISO();
    }
    updateDraftRecalculated({ actualDates: nextDates, steps: nextSteps });
  };

  const handleRequestDeleteProject = async () => {
    if (!onDeleteProject || !project || !draft || isSaving) return;
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Project Permanen?',
      description:
        'Tindakan ini tidak dapat dibatalkan. Data project, timeline SLA, dan kontribusinya pada perhitungan KPI akan dihapus permanen dari database.',
      detail: `${draft.kodeProject} — ${draft.namaProject}`,
      confirmLabel: 'Ya, Hapus Project',
      cancelLabel: 'Batal',
    });
    if (!ok) return;

    setIsSaving(true);
    setSaveError('');
    try {
      await onDeleteProject(project.id);
      showToast({
        tone: 'success',
        title: 'Project berhasil dihapus',
        description: `${draft.kodeProject} — ${draft.namaProject}`,
      });
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menghapus proyek.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!project || !draft) return null;

  const actualDatesMap = normalizeActualDates(draft.actualDates);
  const { completed: completedStepsCount, active: activeStepsTotal } = getActiveStepCounts(draft);
  const effectiveStatus = getEffectiveProjectStatus(draft);
  const complexityDotColor =
    draft.kategori === 'Heavy'
      ? 'bg-red-500'
      : draft.kategori === 'Medium'
      ? 'bg-blue-500'
      : 'bg-pink-500';

  const renderBasicInfoForm = () => (
    <form
      onSubmit={(e) => e.preventDefault()}
      className="p-3.5 sm:p-4 bg-white border border-slate-200/90 rounded-xl space-y-3 sm:space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <h3 className="text-xs font-bold text-slate-800">Edit Informasi Project</h3>
        <span className="text-[10.5px] text-slate-400">
          Otomatis masuk draft · klik Simpan Perubahan
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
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
            value={draft.kodeProject}
            onChange={(e) => updateDraftField({ kodeProject: e.target.value })}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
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
            value={effectiveEditSection}
            disabled={Boolean(lockedSection)}
            onChange={(e) => {
              const nextSec = e.target.value as Exclude<Section, 'All'>;
              const currentSg = draft.sheetGroup || classifySheetGroup(draft);
              updateDraftField({
                section: nextSec,
                ...(nextSec !== 'IMP' && currentSg === 'ADDITIONAL_PANEL_MI'
                  ? { sheetGroup: 'ADDITIONAL' }
                  : {}),
              });
            }}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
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
          value={draft.namaProject}
          onChange={(e) => updateDraftField({ namaProject: e.target.value })}
          className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div>
          <label
            htmlFor="edit-sheet-group"
            className="block text-[11px] font-semibold text-slate-500 mb-1"
          >
            Kelompok Project
          </label>
          <select
            id="edit-sheet-group"
            data-testid="edit-sheet-group-select"
            value={draft.sheetGroup || classifySheetGroup(draft)}
            onChange={(e) => {
              const nextSg = e.target.value as ProjectSheetGroup;
              updateDraftField({
                sheetGroup: nextSg,
                ...(nextSg === 'ADDITIONAL_PANEL_MI'
                  ? { projectGroup: 'C. ADDITIONAL PANEL MENU INNOVATION (MI)' }
                  : draft.projectGroup === 'C. ADDITIONAL PANEL MENU INNOVATION (MI)'
                  ? { projectGroup: undefined }
                  : {}),
              });
            }}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
          >
            <option value="MAIN">Main Project</option>
            <option value="ADDITIONAL">Additional Project</option>
            {(effectiveEditSection === 'IMP' ||
              (draft.sheetGroup || classifySheetGroup(draft)) === 'ADDITIONAL_PANEL_MI') && (
              <option value="ADDITIONAL_PANEL_MI">Additional Panel MI</option>
            )}
          </select>
        </div>
        <div>
          <label
            htmlFor="edit-kategori"
            className="block text-[11px] font-semibold text-slate-500 mb-1"
          >
            Kategori
          </label>
          <select
            id="edit-kategori"
            value={draft.kategori}
            onChange={(e) => updateDraftField({ kategori: e.target.value as Complexity })}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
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
            value={draft.requestBy}
            onChange={(e) => updateDraftField({ requestBy: e.target.value })}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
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
              className="text-[11px] font-semibold text-[#D9232E] hover:text-[#B91C26]"
            >
              {showOtherSectionsPics ? 'Sembunyikan Section Lain' : '+ PIC Section Lain'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {activeSectionMembers.map((member) => {
            const pk = member.picKey.toUpperCase();
            const isLockedOwn = Boolean(lockedPicKey && pk === lockedPicKey.trim().toUpperCase());
            const isChecked = isLockedOwn || draftSelectedPics.includes(pk);
            return (
              <label
                key={member.id}
                title={`${member.fullName} (${member.role})`}
                className={cn(
                  'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors',
                  isLockedOwn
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
                    disabled={isLockedOwn}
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
                {isLockedOwn && <Lock className="w-3 h-3 text-[#D9232E] shrink-0" />}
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
                const isChecked = draftSelectedPics.includes(pk);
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
                    checked={draftSelectedPics.includes(pk)}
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
          <div className="mt-2.5 p-3 rounded-lg bg-[#FEF2F2]/60 border border-[#D9232E]/25 space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#B91C26] cursor-pointer">
              <input
                type="checkbox"
                checked={recordHandoverLog}
                onChange={(e) => setRecordHandoverLog(e.target.checked)}
                className="rounded border-[#D9232E] text-[#D9232E] focus:ring-[#D9232E]"
              />
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Catat pergantian PIC ke Notes sebagai log Handover saat disimpan</span>
            </label>
            {recordHandoverLog && (
              <input
                type="text"
                aria-label="Alasan handover PIC"
                value={handoverReason}
                onChange={(e) => setHandoverReason(e.target.value)}
                placeholder="Alasan singkat (opsional, misal: Rotasi beban kerja / Resign)"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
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
          rows={4}
          value={draft.notes || ''}
          onChange={(e) => updateDraftField({ notes: e.target.value })}
          placeholder="Tulis catatan atau progres terbaru proyek..."
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
        />
      </div>
    </form>
  );

  const completedOrSkippedCount = draft.steps.filter(
    (done, idx) => Boolean(done) || Boolean(draft.skippedSteps?.[idx])
  ).length;

  const toggleExpandedStep = (index: number) => {
    setExpandedStepIndices((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  const renderTimelineSection = () => (
    <div>
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-bold text-slate-700">14-Step SLA Timeline</h3>
          <span className="hidden sm:inline text-[11px] text-slate-500 tabular-nums">
            · {completedStepsCount}/{activeStepsTotal} selesai
          </span>
        </div>

        <span className="sm:hidden text-[11px] text-slate-500 tabular-nums shrink-0">
          {completedStepsCount}/{activeStepsTotal} selesai
        </span>

        {completedOrSkippedCount > 0 && (
          <div
            role="group"
            aria-label="Mode tampilan tahap selesai"
            className="hidden sm:inline-flex items-center gap-0.5 bg-slate-200/70 p-0.5 rounded-lg shrink-0"
          >
            <button
              type="button"
              aria-pressed={compactCompleted}
              onClick={() => {
                setCompactCompleted(true);
                setExpandedStepIndices({});
              }}
              className={cn(
                'px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                compactCompleted
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Ringkas
            </button>
            <button
              type="button"
              aria-pressed={!compactCompleted}
              onClick={() => setCompactCompleted(false)}
              className={cn(
                'px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                !compactCompleted
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Detail
            </button>
          </div>
        )}
      </div>

      {draft.extendHistory && draft.extendHistory.length > 0 && (
        <div
          data-testid="extend-history-card"
          className="mb-3.5 p-3 rounded-xl border border-amber-200/90 bg-amber-50/50 space-y-2"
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

      <div className="relative pl-0 sm:pl-3">
        <div className="absolute left-[9px] sm:left-[23px] top-4 bottom-4 w-px bg-slate-200" />
        <div className="space-y-2 sm:space-y-2.5">
          {SLA_STEPS.map((step, index) => {
            const isSkipped = Boolean(draft.skippedSteps?.[index]);
            const isCompleted = Boolean(draft.steps[index]);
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

            const isCollapsibleStep = isCompleted || isSkipped;
            const isCollapsed = shouldCollapseTimelineStep({
              compactCompleted,
              isCompleted,
              isSkipped,
              isExpanded: Boolean(expandedStepIndices[index]),
            });
            const delayDaysCount =
              !isSkipped && status === 'delayed'
                ? getWorkingDaysDelayed(targetDate, actualDate)
                : 0;

            return (
              <div
                key={index}
                className={cn(
                  'relative flex items-start gap-2 sm:gap-3',
                  isSkipped && 'opacity-65 grayscale'
                )}
              >
                <div className={cn('flex-shrink-0 relative z-10', isCollapsed ? 'mt-2.5' : 'mt-3')}>
                  {status === 'skipped' ? (
                    <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center ring-3 sm:ring-4 ring-[#F7F8FA]">
                      <X className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400" />
                    </div>
                  ) : status === 'ontime' ? (
                    <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-100 border border-emerald-500 flex items-center justify-center ring-3 sm:ring-4 ring-[#F7F8FA]">
                      <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
                    </div>
                  ) : status === 'delayed' ? (
                    <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-rose-100 border border-rose-500 flex items-center justify-center ring-3 sm:ring-4 ring-[#F7F8FA]">
                      <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-600" />
                    </div>
                  ) : isCurrent ? (
                    <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#FEF2F2] border-2 border-[#D9232E] flex items-center justify-center ring-3 sm:ring-4 ring-[#F7F8FA]">
                      <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#D9232E]" />
                    </div>
                  ) : (
                    <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white border border-slate-300 flex items-center justify-center ring-3 sm:ring-4 ring-[#F7F8FA]" />
                  )}
                </div>

                {isCollapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleExpandedStep(index)}
                    aria-expanded={false}
                    aria-label={`Buka edit tahap ${String(index + 1).padStart(2, '0')} ${step}`}
                    className="flex-1 min-w-0 bg-white border border-slate-200/80 hover:border-slate-300 rounded-xl px-3 py-2 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span className="font-mono text-[11px] text-slate-400 shrink-0">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={cn(
                            'truncate',
                            status === 'delayed'
                              ? 'text-rose-700'
                              : status === 'skipped'
                              ? 'text-slate-500 line-through'
                              : 'text-slate-800'
                          )}
                        >
                          {step}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5 tabular-nums">
                        {isSkipped ? (
                          <span>Di-skip</span>
                        ) : (
                          <>
                            <span className="text-emerald-700 font-medium">
                              Selesai {actualDate ? formatShortDate(actualDate) : ''}
                            </span>
                            {targetDate && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">·</span>
                                <span>Target {formatShortDate(targetDate)}</span>
                              </>
                            )}
                            {delayDaysCount > 0 && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">·</span>
                                <span className="font-semibold text-rose-700">
                                  Delay {delayDaysCount} hr
                                </span>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ) : (
                  <div
                    className={cn(
                      'flex-1 min-w-0 bg-white border rounded-xl p-3 sm:p-3.5 transition-colors',
                      isCurrent
                        ? 'border-[#D9232E]/40 hover:border-[#D9232E]/60'
                        : 'border-slate-200/90 hover:border-slate-300'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h4
                        className={cn(
                          'text-[12.5px] sm:text-[13px] font-semibold flex flex-wrap items-center gap-1.5 leading-snug min-w-0',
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
                        {isCurrent && (
                          <span className="text-[10px] font-semibold text-[#D9232E]">· Aktif</span>
                        )}
                        {draft.extendedSteps?.[index] && (
                          <span className="text-[10px] font-semibold text-amber-600">· Extended</span>
                        )}
                      </h4>

                      {compactCompleted && isCollapsibleStep && (
                        <button
                          type="button"
                          onClick={() => toggleExpandedStep(index)}
                          aria-label={`Ringkaskan tahap ${String(index + 1).padStart(2, '0')}`}
                          className="p-1 -mr-1 -mt-0.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer shrink-0"
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mb-2.5">
                      {!isSkipped && (
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isCompleted}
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
                          checked={isSkipped}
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

                    <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                      <div className="px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border bg-[#FBFBFD] border-slate-200/80 min-w-0">
                        <label className="text-[10px] font-semibold text-slate-400 block mb-0.5">
                          Target Date
                        </label>
                        <div className="flex items-center gap-1.5">
                          <Clock className="hidden sm:block w-3 h-3 text-slate-400 shrink-0" />
                          <input
                            type="date"
                            disabled={isSkipped}
                            value={targetDate || ''}
                            onChange={(e) => handleTargetDateChange(index, e.target.value)}
                            className="w-full min-w-0 text-[11px] sm:text-xs font-medium text-slate-700 bg-transparent border-none p-0 focus:ring-0 outline-none disabled:opacity-50 cursor-pointer tabular-nums"
                          />
                        </div>
                        {draft.initialTargetDates?.[index] &&
                          targetDate &&
                          draft.initialTargetDates[index] !== targetDate && (
                            <div className="mt-1 pt-1 border-t border-slate-200/70 flex items-center gap-1 text-[10px] font-medium text-amber-700 tabular-nums truncate">
                              <History className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">
                                Awal: {formatShortDate(draft.initialTargetDates[index])}
                              </span>
                            </div>
                          )}
                      </div>

                      <div
                        className={cn(
                          'px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border min-w-0',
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
                              : 'text-[#D9232E]'
                          )}
                        >
                          Actual Date
                        </label>
                        <input
                          type="date"
                          disabled={isSkipped}
                          value={actualDate || ''}
                          onChange={(e) => handleDateChange(index, e.target.value)}
                          className={cn(
                            'w-full min-w-0 text-[11px] sm:text-xs px-1 sm:px-1.5 py-0.5 border rounded bg-white focus:outline-none focus:ring-2 transition-colors disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400 cursor-pointer tabular-nums',
                            !isSkipped && status === 'delayed'
                              ? 'border-rose-300 text-rose-700 focus:ring-rose-200'
                              : !isSkipped && status === 'ontime'
                              ? 'border-emerald-300 text-emerald-700 focus:ring-emerald-200'
                              : 'border-slate-200 text-slate-700 focus:ring-[#D9232E]/20'
                          )}
                        />
                      </div>
                    </div>

                    {!isSkipped && status === 'delayed' && (
                      <div className="mt-2 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg inline-flex flex-wrap items-center gap-1.5 border border-rose-200 tabular-nums">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Delay: {delayDaysCount} Hari Kerja
                          <span className="font-normal text-rose-600">
                            {' '}— pastikan bulan &amp; tanggal aktual sudah sesuai
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const getKpiScoreTone = (score: number) =>
    score >= 85 ? 'text-emerald-700' : score >= 60 ? 'text-amber-700' : 'text-rose-700';

  const renderKPISection = () => (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-slate-700">Project KPI &amp; Quality Assessment</h4>
        <span className="text-[11px] sm:text-xs text-slate-500 tabular-nums shrink-0">
          Delay: <strong className={draft.delayDays > 0 ? 'text-rose-700 font-semibold' : 'text-slate-700 font-semibold'}>{draft.delayDays} hr</strong>
        </span>
      </div>

      {/* 3 Auto-Calculated KPI Metrics (3 columns side-by-side even on mobile) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-white p-2.5 sm:p-3.5 rounded-xl border border-slate-200/90 min-w-0">
          <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 truncate">
            <span className="sm:hidden">Timeline</span>
            <span className="hidden sm:inline">Timeline Accuracy</span>
          </div>
          <div className={cn('text-lg sm:text-xl font-bold mt-0.5 sm:mt-1 tabular-nums', getKpiScoreTone(projectKPI.timeline))}>
            {projectKPI.timeline}%
          </div>
          <div className="hidden sm:block text-[11px] text-slate-400 mt-1">
            Ketepatan penyelesaian proyek
          </div>
        </div>

        <div className="bg-white p-2.5 sm:p-3.5 rounded-xl border border-slate-200/90 min-w-0">
          <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 truncate">
            Speed
          </div>
          <div className={cn('text-lg sm:text-xl font-bold mt-0.5 sm:mt-1 tabular-nums', getKpiScoreTone(projectKPI.speed))}>
            {projectKPI.speed}%
          </div>
          <div className="hidden sm:block text-[11px] text-slate-400 mt-1 tabular-nums">
            Delay tercatat: {draft.delayDays} hr kerja
          </div>
        </div>

        <div className="bg-white p-2.5 sm:p-3.5 rounded-xl border border-slate-200/90 min-w-0">
          <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 truncate">
            <span className="sm:hidden">Compliance</span>
            <span className="hidden sm:inline">Sistem Compliance</span>
          </div>
          <div className={cn('text-lg sm:text-xl font-bold mt-0.5 sm:mt-1 tabular-nums', getKpiScoreTone(projectKPI.comp))}>
            {projectKPI.comp}%
          </div>
          <div className="hidden sm:block text-[11px] text-slate-400 mt-1">
            Stage selesai tepat waktu
          </div>
        </div>
      </div>

      {/* Editable Quality & Principle Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
        {/* Benefit */}
        <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/90">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="benefit-select"
              className="text-[11px] font-semibold text-slate-600"
            >
              Benefit Result
            </label>
            <span
              data-testid="benefit-score"
              className={cn(
                'text-sm sm:text-base font-bold whitespace-nowrap tabular-nums',
                draft.benefitResult ? getKpiScoreTone(projectKPI.benefit) : 'text-slate-400'
              )}
            >
              {projectKPI.benefit}%
            </span>
          </div>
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
            className="w-full text-xs px-2.5 py-2 sm:py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
          >
            <option value="">Pilih hasil Benefit...</option>
            <option value="Accepted">Accepted</option>
            <option value="Not significant different">Not significant different</option>
            <option value="Need Improvement">Need Improvement</option>
            <option value="Other">Other (tulis keterangan)</option>
          </select>
          <p className="mt-1.5 text-[10.5px] text-slate-400">
            Standar IPP: hasil terisi = 100% (index 1), kosong = 0%.
          </p>
          {draft.benefitResult?.startsWith('Other:') && (
            <input
              type="text"
              value={draft.benefitResult.replace('Other: ', '')}
              onChange={(e) =>
                updateDraftField({ benefitResult: 'Other: ' + e.target.value })
              }
              placeholder="Tulis keterangan hasil Benefit..."
              className="w-full text-xs px-2.5 py-1.5 mt-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
            />
          )}
        </div>

        {/* Sensoric */}
        <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/90">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="sensoric-select"
              className="text-[11px] font-semibold text-slate-600"
            >
              Sensoric Test Level
            </label>
            <span
              data-testid="sensoric-score"
              className={cn(
                'text-sm sm:text-base font-bold whitespace-nowrap tabular-nums',
                draft.sensoricResult ? getKpiScoreTone(projectKPI.sensoric) : 'text-slate-400'
              )}
            >
              {projectKPI.sensoric}%
            </span>
          </div>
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
            className="w-full text-xs px-2.5 py-2 sm:py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
          >
            <option value="">Pilih hasil Sensoric...</option>
            <option value="Accepted">Accepted</option>
            <option value="Not significant different">Not significant different</option>
            <option value="Need Improvement">Need Improvement</option>
            <option value="Other">Other (tulis keterangan)</option>
          </select>
          <p className="mt-1.5 text-[10.5px] text-slate-400">
            Standar IPP: hasil terisi = 100% (index 1), kosong = 0%.
          </p>
          {draft.sensoricResult?.startsWith('Other:') && (
            <input
              type="text"
              value={draft.sensoricResult.replace('Other: ', '')}
              onChange={(e) =>
                updateDraftField({ sensoricResult: 'Other: ' + e.target.value })
              }
              placeholder="Tulis keterangan hasil Sensoric..."
              className="w-full text-xs px-2.5 py-1.5 mt-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
            />
          )}
        </div>

        {/* Basic Principle & Daftar Dokumen 3B (Report Accuracy) */}
        <div className="sm:col-span-2 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/90 space-y-3">
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5">
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-semibold text-slate-700">
                Basic Principle — Daftar Dokumen &amp; Revisi (3B)
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Catat jenis dokumen kualitas (LHP, IK, Rancangan Mutu, dll.) beserta jumlah revisinya. Target ≤ 1 revisi per dokumen.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span
                className={cn(
                  'text-base sm:text-lg font-bold tabular-nums',
                  getKpiScoreTone(projectKPI.basic)
                )}
              >
                {projectKPI.basic}%
              </span>
              <button
                type="button"
                onClick={() => {
                  const current = draft.reportDocuments || [];
                  const nextDoc: ReportDocumentEntry = {
                    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    name: current.length === 0 ? 'LHP' : '',
                    revisions: current.length === 0 ? draft.documentRevisions || 0 : 0,
                  };
                  const nextDocs = [...current, nextDoc];
                  updateDraftField({
                    reportDocuments: nextDocs,
                    documentRevisions: Math.max(0, ...nextDocs.map((d) => d.revisions)),
                  });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#B91C26] bg-[#FEF2F2] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Dokumen
              </button>
            </div>
          </div>

          {/* Quick-add document type presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] font-medium text-slate-400 mr-0.5">Cepat tambah:</span>
            {['LHP', 'IK', 'Rancangan Mutu', 'LHP Panel Test', 'LHP Shelf Life'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  const current = draft.reportDocuments || [];
                  const nextDoc: ReportDocumentEntry = {
                    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    name: preset,
                    revisions: 0,
                  };
                  const nextDocs = [...current, nextDoc];
                  updateDraftField({
                    reportDocuments: nextDocs,
                    documentRevisions: Math.max(0, ...nextDocs.map((d) => d.revisions)),
                  });
                }}
                className="px-2 py-0.5 rounded-md border border-slate-200 bg-[#FBFBFD] hover:bg-slate-100 text-[10.5px] font-medium text-slate-600 transition-colors cursor-pointer"
              >
                + {preset}
              </button>
            ))}
          </div>

          {draft.reportDocuments && draft.reportDocuments.length > 0 ? (
            <div className="space-y-2" data-testid="report-documents-list">
              {draft.reportDocuments.map((doc, idx) => {
                const isPass = (doc.revisions || 0) <= 1;
                return (
                  <div
                    key={doc.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-lg bg-[#F7F8FA] border border-slate-200/80"
                  >
                    <input
                      type="text"
                      aria-label={`Nama dokumen 3B #${idx + 1}`}
                      value={doc.name}
                      onChange={(e) => {
                        const nextDocs = (draft.reportDocuments || []).map((item, i) =>
                          i === idx ? { ...item, name: e.target.value } : item
                        );
                        updateDraftField({ reportDocuments: nextDocs });
                      }}
                      placeholder="Jenis dokumen (mis. LHP, IK, Rancangan Mutu)"
                      className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label
                        htmlFor={`doc-rev-${doc.id}`}
                        className="text-[10.5px] font-medium text-slate-500"
                      >
                        Revisi
                      </label>
                      <input
                        id={`doc-rev-${doc.id}`}
                        type="number"
                        min="0"
                        value={doc.revisions}
                        onChange={(e) => {
                          const rev = Math.max(0, parseInt(e.target.value, 10) || 0);
                          const nextDocs = (draft.reportDocuments || []).map((item, i) =>
                            i === idx ? { ...item, revisions: rev } : item
                          );
                          updateDraftField({
                            reportDocuments: nextDocs,
                            documentRevisions: Math.max(0, ...nextDocs.map((d) => d.revisions)),
                          });
                        }}
                        className="w-16 text-xs text-center font-semibold px-2 py-1.5 border border-slate-200 rounded-md bg-white tabular-nums focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
                      />
                      <span
                        className={cn(
                          'text-[10.5px] font-semibold px-2 py-1 rounded-md tabular-nums w-12 text-center',
                          isPass
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                            : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                        )}
                      >
                        {isPass ? '100%' : '0%'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus dokumen ${doc.name || `#${idx + 1}`}`}
                        onClick={() => {
                          const nextDocs = (draft.reportDocuments || []).filter((_, i) => i !== idx);
                          updateDraftField({
                            reportDocuments: nextDocs.length > 0 ? nextDocs : undefined,
                            documentRevisions:
                              nextDocs.length > 0
                                ? Math.max(0, ...nextDocs.map((d) => d.revisions))
                                : 0,
                          });
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
              <label
                htmlFor="doc-revisions-input"
                className="text-[11px] text-slate-500"
              >
                Default 1 dokumen (<strong className="text-slate-700">LHP</strong>) saat export IPP · Jumlah revisi:
              </label>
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
                className="w-18 text-xs text-center font-semibold px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 tabular-nums"
              />
            </div>
          )}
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
        {/* Top Control Bar: Metadata + Progress + Close */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-slate-200/80 bg-[#FBFBFD] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-slate-500 min-w-0 truncate">
            <span className={cn('w-2 h-2 rounded-xs shrink-0', complexityDotColor)} />
            <span className="font-mono font-semibold text-slate-800 shrink-0">{draft.kodeProject}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-600 shrink-0">{draft.section}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline shrink-0">{draft.kategori}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-700 tabular-nums shrink-0">
              {effectiveStatus === 'Hold/Cancel' ? 100 : draft.progress}%
            </span>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Close project details"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Single-Scroll Body: Title + Quick Controls + Sticky Tabs + Tab Content */}
        <div
          data-testid="project-modal-scroll"
          className="flex-1 overflow-y-auto bg-[#F7F8FA] min-h-0"
        >
          {/* Project Title & Compact Quick Controls (scrolls naturally to open space for SLA) */}
          <div className="px-3.5 sm:px-5 py-3 sm:py-4 border-b border-slate-200/80 bg-white space-y-2.5 sm:space-y-3">
            <div>
              <h2
                onClick={() => setIsTitleExpanded((prev) => !prev)}
                className={cn(
                  'text-[15px] sm:text-lg font-bold text-slate-900 leading-snug',
                  !isTitleExpanded && 'line-clamp-2 sm:line-clamp-none cursor-pointer sm:cursor-auto'
                )}
              >
                {draft.namaProject}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-0.5 mt-1 text-[11px] sm:text-xs text-slate-500">
                <span>
                  <span className="font-semibold text-slate-700">PIC:</span> {draft.pic}
                </span>
                <span>
                  <span className="font-semibold text-slate-700">Req:</span> {draft.requestBy}
                </span>
                <span>
                  <span className="font-semibold text-slate-700">Status:</span> {effectiveStatus}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 pt-0.5">
              {/* Target Completion */}
              <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#F7F8FA] border border-slate-200/80 min-w-0">
                <div className="text-[10px] font-semibold text-slate-400 mb-0.5">
                  Target Completion
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <Clock className="hidden sm:block w-3.5 h-3.5 text-[#D9232E] shrink-0" />
                  <input
                    type="date"
                    aria-label="Target Completion Date"
                    value={draft.targetPenyelesaian.split('T')[0]}
                    onChange={(e) => handleTargetCompletionChange(e.target.value)}
                    className="font-semibold text-slate-800 text-[11px] sm:text-xs w-full min-w-0 bg-transparent border-none p-0 focus:ring-0 outline-none tabular-nums"
                  />
                </div>
                {draft.initialTargetDate &&
                  draft.initialTargetDate.slice(0, 10) !== draft.targetPenyelesaian.slice(0, 10) && (
                    <div className="mt-0.5 text-[10px] font-medium text-amber-700 tabular-nums truncate">
                      Awal: {formatShortDate(draft.initialTargetDate)}
                    </div>
                  )}
              </div>

              {/* Actual Close Date (Tanggal Selesai Aktual) */}
              <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#F7F8FA] border border-slate-200/80 min-w-0">
                <div className="text-[10px] font-semibold text-slate-400 mb-0.5">
                  Tanggal Selesai Aktual
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <CalendarCheck2 className="hidden sm:block w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <input
                    type="date"
                    aria-label="Tanggal Selesai Aktual"
                    data-testid="project-actual-close-date"
                    value={(draft.actualCloseDate || '').split('T')[0]}
                    onChange={(e) => handleActualCloseDateChange(e.target.value)}
                    className="font-semibold text-slate-800 text-[11px] sm:text-xs w-full min-w-0 bg-transparent border-none p-0 focus:ring-0 outline-none tabular-nums"
                  />
                </div>
                {!draft.actualCloseDate && (
                  <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                    Opsional · penentu bulan KPI
                  </div>
                )}
              </div>

              {/* Overall Progress */}
              <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#F7F8FA] border border-slate-200/80 flex flex-col justify-center min-w-0">
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 mb-1">
                  <span>Overall Progress</span>
                  <span className="text-slate-700 tabular-nums">
                    {effectiveStatus === 'Hold/Cancel' ? 100 : draft.progress}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-300',
                      effectiveStatus === 'Hold/Cancel'
                        ? 'bg-slate-400'
                        : effectiveStatus === 'Overdue'
                        ? 'bg-rose-500'
                        : effectiveStatus === 'Completed' || draft.progress === 100
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    )}
                    style={{
                      width: `${effectiveStatus === 'Hold/Cancel' ? 100 : draft.progress}%`,
                    }}
                  />
                </div>
              </div>

              {/* Hold / Cancel */}
              <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#F7F8FA] border border-slate-200/80 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400">Hold / Cancel</div>
                  <div className="text-[11px] sm:text-xs font-semibold text-slate-700 truncate">
                    {draft.status === 'Hold/Cancel' ? 'Ditunda' : 'Proyek Aktif'}
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    aria-label="Hold or Cancel Project"
                    checked={draft.status === 'Hold/Cancel'}
                    onChange={() => void handleToggleHoldCancel()}
                    className="sr-only peer"
                  />
                  <div className="w-8 sm:w-9 h-4.5 sm:h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 sm:after:h-4 sm:after:w-4 after:transition-all peer-checked:bg-slate-600" />
                </label>
              </div>
            </div>
          </div>

          {/* Sticky ClickUp Underline Tabs */}
          <div
            role="tablist"
            aria-label="Bagian detail project"
            className="sticky top-0 z-20 px-3.5 sm:px-5 border-b border-slate-200/90 bg-white/95 backdrop-blur-[2px] flex items-center gap-4 sm:gap-5 overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'timeline'}
              onClick={() => setActiveTab('timeline')}
              className={cn(
                'py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
                activeTab === 'timeline'
                  ? 'border-[#D9232E] text-[#B91C26]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              )}
            >
              <ListChecks className="w-3.5 h-3.5" />
              SLA Timeline
              <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                ({completedStepsCount}/{activeStepsTotal})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'kpi'}
              onClick={() => setActiveTab('kpi')}
              className={cn(
                'py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
                activeTab === 'kpi'
                  ? 'border-[#D9232E] text-[#B91C26]'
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
                'py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
                activeTab === 'info'
                  ? 'border-[#D9232E] text-[#B91C26]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              )}
            >
              <FileText className="w-3.5 h-3.5" />
              Info &amp; Catatan
            </button>
          </div>

          {/* Tab Content Area */}
          <div className="px-3.5 py-3.5 sm:p-5">
            {activeTab === 'timeline' && renderTimelineSection()}
            {activeTab === 'kpi' && renderKPISection()}
            {activeTab === 'info' && (
              <div className="space-y-3 sm:space-y-4">
                {draft.notes && (
                  <div className="bg-amber-50/80 p-3.5 sm:p-4 rounded-xl border border-amber-200/80">
                    <span className="text-[11px] font-bold text-amber-800 block mb-1">
                      Catatan Tersimpan Saat Ini
                    </span>
                    <p className="text-xs text-amber-950 whitespace-pre-line leading-relaxed">
                      {draft.notes}
                    </p>
                  </div>
                )}
                {renderBasicInfoForm()}
              </div>
            )}
          </div>
        </div>

        {/* Optimistic Locking Conflict Banner (HTTP 409 VERSION_CONFLICT) */}
        {conflictServerProject && (
          <div
            role="alert"
            data-testid="project-version-conflict-banner"
            className="px-3.5 sm:px-5 py-3 bg-rose-50 border-t border-rose-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0"
          >
            <div className="flex items-start gap-2 text-xs font-medium text-rose-900 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                <strong>Konflik Versi Terdeteksi:</strong> Proyek ini sudah diubah oleh pengguna lain
                saat Anda sedang mengedit. Pilih muat versi terbaru atau timpa dengan perubahan Anda.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleReloadLatestRemote(conflictServerProject)}
                className="px-2.5 py-1.5 bg-white border border-rose-300 text-rose-800 text-xs font-semibold rounded-md hover:bg-rose-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                Muat Versi Terbaru
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveChanges(true)}
                className="px-2.5 py-1.5 bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Timpa dengan Perubahan Saya
              </button>
            </div>
          </div>
        )}

        {/* Inline Remote Sync Conflict Guard (protects unsaved edits from 45s auto-sync) */}
        {hasRemoteUpdate && isDirty && !conflictServerProject && (
          <div
            role="status"
            data-testid="project-remote-update-banner"
            className="px-3.5 sm:px-5 py-2.5 bg-amber-50 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-amber-900">
              <RefreshCw className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
              <span>
                Proyek ini diperbarui di server oleh pengguna lain. Draft Anda tetap aman—muat ulang versi terbaru atau lanjut simpan perubahan Anda.
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleReloadLatestRemote()}
              className="px-2.5 py-1.5 bg-white border border-amber-300 text-amber-800 text-xs font-semibold rounded-md hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              Muat Versi Terbaru
            </button>
          </div>
        )}

        {/* Inline Unsaved Changes Guard */}
        {showUnsavedConfirm && isDirty && (
          <div
            role="alert"
            data-testid="project-unsaved-confirm"
            className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-amber-50 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Ada perubahan belum disimpan. Yakin ingin menutup?</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUnsavedConfirm(false)}
                className="px-2.5 py-1.5 bg-white border border-amber-300 text-amber-800 text-xs font-semibold rounded-md hover:bg-amber-100 transition-colors cursor-pointer"
              >
                Kembali Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedConfirm(false);
                  onClose();
                }}
                className="px-2.5 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-md hover:bg-amber-700 transition-colors cursor-pointer"
              >
                Tutup Tanpa Simpan
              </button>
            </div>
          </div>
        )}

        {/* Inline Save Error */}
        {saveError && (
          <div
            role="alert"
            className="px-3.5 sm:px-5 py-2.5 bg-rose-50 border-t border-rose-200 flex items-center gap-2 text-xs font-medium text-rose-700 shrink-0"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {/* Footer with Explicit Save (1 Write per Save) */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-slate-200/90 bg-white flex items-center justify-between gap-2 shrink-0">
          <div>
            {onDeleteProject && (
              <button
                type="button"
                disabled={isSaving}
                data-testid="project-delete-btn"
                onClick={() => void handleRequestDeleteProject()}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-rose-50 text-rose-600 text-xs font-semibold rounded-lg hover:bg-rose-100 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="px-3 sm:px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              {isDirty ? 'Batal' : 'Tutup'}
            </button>
            <button
              type="button"
              disabled={!isDirty || isSaving}
              onClick={() => void handleSaveChanges(false)}
              className="px-3.5 sm:px-4 py-2 bg-[#D9232E] text-white text-xs font-semibold rounded-lg hover:bg-[#B91C26] disabled:bg-slate-300 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="sm:hidden">{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
              <span className="hidden sm:inline">
                {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
