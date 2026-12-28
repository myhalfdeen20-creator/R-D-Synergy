import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Project,
  EmployeeSupportData,
  MonthData,
  BehaviorScores,
  UserAccount,
  CostTrialEntry,
  CostTrialMaterial,
  Role,
  Section,
  WorkSection,
} from '../types';
import {
  cn,
  getCompletedKpiProjectsForMonth,
  getMasterPICs,
  getMonthSupportData,
  DEFAULT_BEHAVIOR,
  MONTHS,
} from '../utils';
import { reconcileRemoteDraft, serializeDraftSnapshot } from '../utils/draftSyncGuard';
import { selectDefaultEmployeeWithData } from '../utils/kpiViewHelpers';
import {
  Plus,
  Trash2,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Lock,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  USER_ACCOUNTS,
  filterEmployeesBySection,
  formatEmployeeLabel,
  formatEmployeeLabelWithSection,
  getEmployeeSectionOptions,
  getUserByPicKey,
  isRegisteredPic,
} from '../auth/users';
import { isSectionHeadUser } from '../sectionHeadKpi';
import { isImpStaffUser } from '../impStaffKpi';
import { isRtlStaffUser, selectRtlStaffClosedProjects } from '../rtlStaffKpi';
import { isRtlSectionHeadUser, selectRtlSectionHeadProjects } from '../rtlSectionHeadKpi';
import {
  computeCostTrialFormTotal,
  isNplStaffUser,
  selectNplStaffClosedProjects,
} from '../nplStaffKpi';
import { ExportDropdown } from './ExportDropdown';
import { SectionHeadSupportPanel } from './SectionHeadSupportPanel';
import { ImpStaffSupportPanel } from './ImpStaffSupportPanel';
import { RtlSupportDataPanel } from './RtlSupportDataPanel';
import { NplSupportDataPanel } from './NplSupportDataPanel';
import { useBeforeUnloadWarning } from '../hooks/useBeforeUnloadWarning';
import { useFeedback } from './FeedbackProvider';
import { hasFilledSupportRowContent } from '../timelineUxHelpers';

interface SupportDataFormProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  selectedYear: string;
  onUpdate: (emp: string, year: string, month: string, data: MonthData) => void | Promise<void>;
  allowedEmployees?: string[];
  defaultEmployee?: string;
  canEditBehavior?: boolean;
  currentUserRole?: Role;
  initialEmployee?: string;
  initialMonth?: string;
  onConsumeInitialTarget?: () => void;
  onActiveEmployeeChange?: (emp: string) => void;
  teamUsers?: UserAccount[];
  onOpenIPPImport?: () => void;
  onExport?: (format: 'excel' | 'pdf') => void;
  isExporting?: boolean;
}

const BEHAVIOR_FIELDS: { key: keyof BehaviorScores; label: string }[] = [
  { key: 'resp', label: 'Responsiveness' },
  { key: 'pos', label: 'Positivity' },
  { key: 'exc', label: 'Excellence' },
  { key: 'compas', label: 'Compassion' },
  { key: 'team', label: 'Teamwork' },
];

function buildEmptyMonthData(existing?: MonthData): MonthData {
  const existingSH = existing?.sectionHead;
  const existingImp = existing?.impStaff;
  const existingRtlStaff = existing?.rtlStaff;
  const existingRtlSH = existing?.rtlSectionHead;
  const existingNpl = existing?.nplStaff;
  return {
    kaizenEntries: existing?.kaizenEntries ? existing.kaizenEntries.map((k) => ({ ...k })) : [],
    slaEntries: existing?.slaEntries ? existing.slaEntries.map((s) => ({ ...s })) : [],
    docScore: existing?.docScore || 0,
    behavior: {
      ...DEFAULT_BEHAVIOR,
      ...(existing?.behavior || {}),
    },
    costTrials: existing?.costTrials
      ? existing.costTrials.map((ct) => ({
          ...ct,
          materials: (ct.materials || []).map((m) => ({ ...m })),
        }))
      : [],
    ...(existingSH
      ? {
          sectionHead: {
            ...existingSH,
            ...(existingSH.disciplinaryEntries
              ? {
                  disciplinaryEntries: existingSH.disciplinaryEntries.map((d) => ({ ...d })),
                }
              : {}),
            ...(existingSH.projectCostItems
              ? { projectCostItems: existingSH.projectCostItems.map((c) => ({ ...c })) }
              : {}),
            ...(existingSH.reportingSkillEntries
              ? {
                  reportingSkillEntries: existingSH.reportingSkillEntries.map((r) => ({ ...r })),
                }
              : {}),
            ...(existingSH.alignmentEntries
              ? { alignmentEntries: existingSH.alignmentEntries.map((a) => ({ ...a })) }
              : {}),
          },
        }
      : {}),
    ...(existingImp
      ? {
          impStaff: {
            ...existingImp,
            ...(existingImp.sensoryEntries
              ? { sensoryEntries: existingImp.sensoryEntries.map((s) => ({ ...s })) }
              : {}),
            ...(existingImp.reportAccuracyEntries
              ? { reportAccuracyEntries: existingImp.reportAccuracyEntries.map((r) => ({ ...r })) }
              : {}),
          },
        }
      : {}),
    ...(existingRtlStaff
      ? {
          rtlStaff: {
            ...existingRtlStaff,
            slaActivities: (existingRtlStaff.slaActivities || []).map((s) => ({ ...s })),
            auditEntry: existingRtlStaff.auditEntry ? { ...existingRtlStaff.auditEntry } : existingRtlStaff.auditEntry,
            projectOverrides: existingRtlStaff.projectOverrides
              ? { ...existingRtlStaff.projectOverrides }
              : {},
          },
        }
      : {}),
    ...(existingRtlSH
      ? {
          rtlSectionHead: {
            ...existingRtlSH,
            disciplinaryEntries: (existingRtlSH.disciplinaryEntries || []).map((d) => ({ ...d })),
            slaActivities: (existingRtlSH.slaActivities || []).map((s) => ({ ...s })),
            alignmentSubRows: (existingRtlSH.alignmentSubRows || []).map((a) => ({ ...a })),
            auditEntry: existingRtlSH.auditEntry ? { ...existingRtlSH.auditEntry } : existingRtlSH.auditEntry,
            culinaryEntry: existingRtlSH.culinaryEntry
              ? { ...existingRtlSH.culinaryEntry }
              : existingRtlSH.culinaryEntry,
            projectOverrides: existingRtlSH.projectOverrides
              ? { ...existingRtlSH.projectOverrides }
              : {},
          },
        }
      : {}),
    ...(existingNpl
      ? {
          nplStaff: {
            ...existingNpl,
            recommendations: (existingNpl.recommendations || []).map((r) => ({ ...r })),
            sensoryTests: (existingNpl.sensoryTests || []).map((s) => ({ ...s })),
            reportDocs: (existingNpl.reportDocs || []).map((r) => ({ ...r })),
            docAudits: (existingNpl.docAudits || []).map((a) => ({ ...a })),
            launchEntries: (existingNpl.launchEntries || []).map((l) => ({ ...l })),
            costTrialForms: (existingNpl.costTrialForms || []).map((f) => ({
              ...f,
              rows: (f.rows || []).map((r) => ({ ...r })),
            })),
          },
        }
      : {}),
    ...(Array.isArray(existing?.kpiSnapshotProjects)
      ? { kpiSnapshotProjects: existing.kpiSnapshotProjects.map((p) => ({ ...p })) }
      : {}),
    ...(existing?.kpiSnapshotMeta
      ? { kpiSnapshotMeta: { ...existing.kpiSnapshotMeta } }
      : {}),
  };
}

function monthHasSavedData(data?: MonthData): boolean {
  if (!data) return false;
  const validKaizen = (data.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
  const validSla = (data.slaEntries || []).filter((s) => s.desc.trim().length > 0).length;
  const validCostTrials = (data.costTrials || []).filter(
    (ct) =>
      ct.projectName.trim().length > 0 ||
      (ct.materials || []).some((m) => m.name.trim().length > 0 || (m.totalPrice || 0) > 0)
  ).length;
  const sh = data.sectionHead;
  const hasSHData = Boolean(
    sh &&
      ((sh.disciplinaryEntries && sh.disciplinaryEntries.length > 0) ||
        (sh.projectCostItems && sh.projectCostItems.length > 0) ||
        (sh.reportingSkillEntries && sh.reportingSkillEntries.length > 0) ||
        (sh.alignmentEntries && sh.alignmentEntries.length > 0) ||
        sh.docScoreOverride !== undefined ||
        sh.alignmentScoreOverride !== undefined ||
        sh.improvementActualOverride !== undefined ||
        sh.headcountWeightOverride !== undefined ||
        sh.stdProductivityOverride !== undefined)
  );
  const imp = data.impStaff;
  const hasImpData = Boolean(
    imp &&
      ((imp.sensoryEntries && imp.sensoryEntries.length > 0) ||
        (imp.reportAccuracyEntries && imp.reportAccuracyEntries.length > 0) ||
        (typeof imp.docAuditScore === 'number' && Number.isFinite(imp.docAuditScore)))
  );
  const rtlS = data.rtlStaff;
  const hasRtlStaffData = Boolean(
    rtlS &&
      ((rtlS.slaActivities && rtlS.slaActivities.length > 0) ||
        rtlS.zeroClosedProjectMonth ||
        rtlS.slaNoRequestCarryForward ||
        (rtlS.kaizenActualOverride !== undefined && rtlS.kaizenActualOverride !== null) ||
        (rtlS.auditEntry && rtlS.auditEntry.actual !== null) ||
        (rtlS.projectOverrides && Object.keys(rtlS.projectOverrides).length > 0))
  );
  const rtlSh = data.rtlSectionHead;
  const hasRtlSHData = Boolean(
    rtlSh &&
      ((rtlSh.disciplinaryEntries && rtlSh.disciplinaryEntries.length > 0) ||
        (rtlSh.slaActivities && rtlSh.slaActivities.length > 0) ||
        (rtlSh.alignmentSubRows && rtlSh.alignmentSubRows.length > 0) ||
        (rtlSh.culinaryEntry && rtlSh.culinaryEntry.actual !== null) ||
        (rtlSh.auditEntry && rtlSh.auditEntry.actual !== null) ||
        (rtlSh.improvementActualOverride !== undefined && rtlSh.improvementActualOverride !== null) ||
        (rtlSh.projectOverrides && Object.keys(rtlSh.projectOverrides).length > 0))
  );
  const npl = data.nplStaff;
  const hasNplData = Boolean(
    npl &&
      ((npl.recommendations && npl.recommendations.length > 0) ||
        (npl.sensoryTests && npl.sensoryTests.length > 0) ||
        (npl.reportDocs && npl.reportDocs.length > 0) ||
        (npl.docAudits && npl.docAudits.length > 0) ||
        (npl.launchEntries && npl.launchEntries.length > 0) ||
        (npl.costTrialForms && npl.costTrialForms.length > 0) ||
        npl.workingDays !== undefined ||
        npl.complainCount !== undefined ||
        npl.kaizenBlankSlot ||
        npl.slaBlankSlot ||
        npl.sensoryBlankSlot)
  );
  return (
    validKaizen > 0 ||
    validSla > 0 ||
    validCostTrials > 0 ||
    hasSHData ||
    hasImpData ||
    hasRtlStaffData ||
    hasRtlSHData ||
    hasNplData ||
    (data.docScore || 0) > 0 ||
    Object.values(data.behavior || {}).some((v) => v > 0)
  );
}

function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

function createEmptyMaterial(): CostTrialMaterial {
  return {
    id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    qty: '',
    unit: '',
    unitPrice: undefined,
    totalPrice: 0,
    note: '',
  };
}

export function SupportDataForm({
  projects,
  manualKPIs,
  selectedYear,
  onUpdate,
  allowedEmployees,
  defaultEmployee,
  canEditBehavior = true,
  currentUserRole,
  initialEmployee,
  initialMonth,
  onConsumeInitialTarget,
  onActiveEmployeeChange,
  teamUsers,
  onOpenIPPImport,
  onExport,
  isExporting = false,
}: SupportDataFormProps) {
  const { showToast, confirm } = useFeedback();
  const allEmployees = useMemo(() => {
    if (allowedEmployees && allowedEmployees.length > 0) return allowedEmployees;
    const directory = teamUsers && teamUsers.length > 0 ? teamUsers : USER_ACCOUNTS;
    return getMasterPICs(projects).filter((pk) => isRegisteredPic(pk, directory));
  }, [allowedEmployees, projects, teamUsers]);

  const sectionOptions = useMemo(
    () => getEmployeeSectionOptions(allEmployees, teamUsers),
    [allEmployees, teamUsers]
  );
  const showSectionFilter = sectionOptions.length > 2;
  const [sectionFilter, setSectionFilter] = useState<Section>('All');
  const activeSectionFilter: Section =
    showSectionFilter && sectionOptions.includes(sectionFilter) ? sectionFilter : 'All';

  const employees = useMemo(
    () =>
      showSectionFilter
        ? filterEmployeesBySection(allEmployees, activeSectionFilter, teamUsers)
        : allEmployees,
    [showSectionFilter, allEmployees, activeSectionFilter, teamUsers]
  );

  const smartDefaultEmployee = useMemo(
    () =>
      selectDefaultEmployeeWithData({
        employees,
        projects,
        manualKPIs,
        selectedYear,
        currentSection: activeSectionFilter,
      }),
    [employees, projects, manualKPIs, selectedYear, activeSectionFilter]
  );

  const fallbackEmployee =
    defaultEmployee && employees.includes(defaultEmployee)
      ? defaultEmployee
      : smartDefaultEmployee || employees[0] || '';

  const [selectedEmployee, setSelectedEmployee] = useState(
    initialEmployee && employees.includes(initialEmployee) ? initialEmployee : fallbackEmployee
  );
  const [selectedMonth, setSelectedMonth] = useState(
    initialMonth && MONTHS.includes(initialMonth) ? initialMonth : MONTHS[0]
  );
  const [isDirty, setIsDirty] = useState(false);
  const [hasRemoteUpdate, setHasRemoteUpdate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [expandedTrialIds, setExpandedTrialIds] = useState<Record<string, boolean>>({});
  const [pendingSwitch, setPendingSwitch] = useState<{
    type: 'employee' | 'month' | 'section';
    value: string;
  } | null>(null);
  const isDirtyRef = useRef(false);
  const hasManualSelectRef = useRef(Boolean(initialEmployee));
  const prevContextKeyRef = useRef<string | null>(null);
  const baseSnapshotRef = useRef<string | null>(null);

  useBeforeUnloadWarning(isDirty);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    hasManualSelectRef.current = false;
  }, [selectedYear]);

  useEffect(() => {
    if (!initialEmployee && !initialMonth) return;
    if (initialEmployee && allEmployees.includes(initialEmployee)) {
      const targetUser = getUserByPicKey(initialEmployee, teamUsers);
      if (showSectionFilter && targetUser && targetUser.section !== 'All' && activeSectionFilter !== 'All' && activeSectionFilter !== targetUser.section) {
        setSectionFilter('All');
      }
      hasManualSelectRef.current = true;
      setSelectedEmployee(initialEmployee);
    }
    if (initialMonth && MONTHS.includes(initialMonth)) {
      setSelectedMonth(initialMonth);
    }
    onConsumeInitialTarget?.();
  }, [initialEmployee, initialMonth, allEmployees, teamUsers, showSectionFilter, activeSectionFilter, onConsumeInitialTarget]);

  useEffect(() => {
    if (employees.length === 0) return;
    if (
      !selectedEmployee ||
      !employees.includes(selectedEmployee) ||
      (!hasManualSelectRef.current && !isDirtyRef.current && selectedEmployee !== fallbackEmployee)
    ) {
      setSelectedEmployee(fallbackEmployee);
    }
  }, [employees, selectedEmployee, fallbackEmployee]);

  const activeEmployee =
    selectedEmployee && employees.includes(selectedEmployee)
      ? selectedEmployee
      : fallbackEmployee;

  const activeUserAccount = useMemo(
    () => getUserByPicKey(activeEmployee, teamUsers),
    [activeEmployee, teamUsers]
  );
  const isActiveRtlSectionHead = isRtlSectionHeadUser(activeUserAccount);
  const isActiveRtlStaff = isRtlStaffUser(activeUserAccount);
  const isActiveSectionHead = !isActiveRtlSectionHead && isSectionHeadUser(activeUserAccount);
  const isActiveImpStaff = isImpStaffUser(activeUserAccount);
  const isActiveNplStaff = isNplStaffUser(activeUserAccount);
  const effectiveCanEditBehavior =
    canEditBehavior &&
    !(currentUserRole === 'Section Head' && (isActiveSectionHead || isActiveRtlSectionHead));

  const savedData = useMemo(
    () =>
      buildEmptyMonthData(
        getMonthSupportData(manualKPIs, activeEmployee, selectedYear, selectedMonth)
      ),
    [manualKPIs, activeEmployee, selectedYear, selectedMonth]
  );

  const [draftData, setDraftData] = useState<MonthData>(savedData);
  const contextKey = `${activeEmployee}|${selectedYear}|${selectedMonth}`;

  useEffect(() => {
    const incomingSnapshot = serializeDraftSnapshot(savedData);
    const isDifferentContext = prevContextKeyRef.current !== contextKey;
    const action = reconcileRemoteDraft({
      prevContextId: prevContextKeyRef.current,
      nextContextId: contextKey,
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

    prevContextKeyRef.current = contextKey;
    baseSnapshotRef.current = incomingSnapshot;
    isDirtyRef.current = false;
    setDraftData(savedData);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    if (isDifferentContext) {
      setSavedNotice(false);
    }
    setValidationError('');
    setPendingSwitch(null);
    // Auto-expand the first cost trial entry if only 1 exists for quick editing
    const initialExpanded: Record<string, boolean> = {};
    if ((savedData.costTrials || []).length === 1) {
      initialExpanded[savedData.costTrials![0].id] = true;
    }
    setExpandedTrialIds(initialExpanded);
  }, [savedData, contextKey]);

  const monthFilledStatus = useMemo(() => {
    const status: Record<string, boolean> = {};
    MONTHS.forEach((month) => {
      status[month] = monthHasSavedData(
        getMonthSupportData(manualKPIs, activeEmployee, selectedYear, month)
      );
    });
    return status;
  }, [manualKPIs, activeEmployee, selectedYear]);

  const filledMonthsCount = useMemo(
    () => Object.values(monthFilledStatus).filter(Boolean).length,
    [monthFilledStatus]
  );

  // Single Source of Truth: completed KPI projects for this employee & month (excludes Hold/Cancel)
  const completedProjectsInMonth = useMemo(() => {
    if (!activeEmployee || !selectedMonth) return [];
    const mIdx = MONTHS.indexOf(selectedMonth);
    if (isActiveRtlSectionHead && mIdx >= 0) {
      const { closedRows } = selectRtlSectionHeadProjects(projects, selectedYear, 12, {
        includeOnGoingSlots: false,
        manualKPIs,
        shPicKey: activeEmployee,
      });
      return closedRows.filter((r) => r.monthIndex === mIdx).map((r) => r.project);
    }
    if (isActiveRtlStaff && mIdx >= 0) {
      const rows = selectRtlStaffClosedProjects(
        projects,
        activeEmployee,
        selectedYear,
        12,
        manualKPIs
      );
      return rows.filter((r) => r.monthIndex === mIdx).map((r) => r.project);
    }
    if (isActiveNplStaff && mIdx >= 0) {
      const rows = selectNplStaffClosedProjects(projects, activeEmployee, selectedYear, 12);
      return rows.filter((r) => r.monthIndex === mIdx).map((r) => r.project);
    }
    return getCompletedKpiProjectsForMonth(projects, activeEmployee, selectedYear, selectedMonth);
  }, [
    projects,
    activeEmployee,
    selectedMonth,
    selectedYear,
    isActiveRtlSectionHead,
    isActiveRtlStaff,
    isActiveNplStaff,
    manualKPIs,
  ]);

  const completedProjectsCount = completedProjectsInMonth.length;

  const costTrials = draftData.costTrials || [];
  const totalCostTrialMonth = useMemo(() => {
    if (isActiveNplStaff) {
      return (draftData.nplStaff?.costTrialForms || []).reduce(
        (sum, form) => sum + computeCostTrialFormTotal(form),
        0
      );
    }
    return costTrials.reduce(
      (sum, ct) =>
        sum +
        (ct.materials || []).reduce(
          (mSum, m) =>
            mSum + (Number.isFinite(Number(m.totalPrice)) ? Number(m.totalPrice) : 0),
          0
        ),
      0
    );
  }, [costTrials, isActiveNplStaff, draftData.nplStaff?.costTrialForms]);

  const handleDraftChange = <K extends keyof MonthData>(field: K, value: MonthData[K]) => {
    setIsDirty(true);
    setSavedNotice(false);
    setValidationError('');
    setDraftData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleAddCostTrial = (project?: Project) => {
    const newId = `ct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newEntry: CostTrialEntry = {
      id: newId,
      projectCode: project?.kodeProject,
      projectName: project ? project.namaProject : '',
      materials: [createEmptyMaterial()],
    };
    handleDraftChange('costTrials', [...costTrials, newEntry]);
    setExpandedTrialIds((prev) => ({ ...prev, [newId]: true }));
  };

  const toggleExpandTrial = (entryId: string) => {
    setExpandedTrialIds((prev) => ({ ...prev, [entryId]: !prev[entryId] }));
  };

  const handleUpdateCostTrialEntry = (
    entryId: string,
    updater: (entry: CostTrialEntry) => CostTrialEntry
  ) => {
    handleDraftChange(
      'costTrials',
      costTrials.map((entry) => (entry.id === entryId ? updater(entry) : entry))
    );
  };

  const handleUpdateMaterial = (
    entryId: string,
    materialId: string,
    patch: Partial<CostTrialMaterial>,
    autoCalcTotal = false
  ) => {
    handleUpdateCostTrialEntry(entryId, (entry) => ({
      ...entry,
      materials: entry.materials.map((m) => {
        if (m.id !== materialId) return m;
        const next: CostTrialMaterial = { ...m, ...patch };
        if (autoCalcTotal) {
          const numericQty =
            typeof next.qty === 'number'
              ? next.qty
              : parseFloat(String(next.qty ?? '').replace(',', '.'));
          const numericPrice =
            typeof next.unitPrice === 'number' ? next.unitPrice : Number(next.unitPrice);
          if (
            Number.isFinite(numericQty) &&
            numericQty > 0 &&
            Number.isFinite(numericPrice) &&
            numericPrice > 0
          ) {
            next.totalPrice = Math.round(numericQty * numericPrice);
          }
        }
        return next;
      }),
    }));
  };

  const handleBehaviorChange = (key: keyof BehaviorScores, rawValue: string) => {
    const parsed = Math.max(0, Math.min(100, parseInt(rawValue, 10) || 0));
    handleDraftChange('behavior', {
      ...(draftData.behavior || DEFAULT_BEHAVIOR),
      [key]: parsed,
    });
  };

  const applySectionSwitch = (nextSection: Section) => {
    setSectionFilter(nextSection);
    hasManualSelectRef.current = false;
    const nextEmployees = filterEmployeesBySection(allEmployees, nextSection, teamUsers);
    if (nextEmployees.length === 0) return;
    const nextDefault = selectDefaultEmployeeWithData({
      employees: nextEmployees,
      projects,
      manualKPIs,
      selectedYear,
      currentSection: nextSection,
    });
    const resolved = nextDefault || nextEmployees[0];
    setSelectedEmployee(resolved);
    onActiveEmployeeChange?.(resolved);
  };

  const handleRequestSwitch = (type: 'employee' | 'month' | 'section', value: string) => {
    if (
      (type === 'employee' && value === activeEmployee) ||
      (type === 'month' && value === selectedMonth) ||
      (type === 'section' && value === activeSectionFilter)
    ) {
      return;
    }
    if (isDirty) {
      setPendingSwitch({ type, value });
      return;
    }
    if (type === 'section') {
      applySectionSwitch(value as Section);
    } else if (type === 'employee') {
      hasManualSelectRef.current = true;
      setSelectedEmployee(value);
      onActiveEmployeeChange?.(value);
    } else {
      setSelectedMonth(value);
    }
  };

  const handleConfirmSwitch = () => {
    if (!pendingSwitch) return;
    const next = pendingSwitch;
    setPendingSwitch(null);
    setValidationError('');
    setIsDirty(false);
    if (next.type === 'section') {
      applySectionSwitch(next.value as Section);
    } else if (next.type === 'employee') {
      hasManualSelectRef.current = true;
      setSelectedEmployee(next.value);
      onActiveEmployeeChange?.(next.value);
    } else {
      setSelectedMonth(next.value);
    }
  };

  const isAllYearsMode = !/^\d{4}$/.test(selectedYear);

  const handleSave = async () => {
    if (isAllYearsMode) {
      setValidationError(
        'Pilih tahun spesifik (misalnya 2026) pada Filter Tahun di pojok kiri atas untuk menyimpan Support Data KPI.'
      );
      return;
    }
    const hasEmptyKaizen = draftData.kaizenEntries.some((k) => !k.desc.trim());
    const hasEmptySla = draftData.slaEntries.some((s) => !s.desc.trim());
    const hasEmptyCostTrialProject = (draftData.costTrials || []).some(
      (ct) => !ct.projectName.trim()
    );
    const hasEmptySHCost = (draftData.sectionHead?.projectCostItems || []).some(
      (c) => !c.projectName.trim()
    );
    const hasEmptySHReport = (draftData.sectionHead?.reportingSkillEntries || []).some(
      (r) => !r.title.trim()
    );
    const hasEmptySHAlign = (draftData.sectionHead?.alignmentEntries || []).some(
      (a) => !a.label.trim()
    );

    if (
      hasEmptyKaizen ||
      hasEmptySla ||
      hasEmptyCostTrialProject ||
      hasEmptySHCost ||
      hasEmptySHReport ||
      hasEmptySHAlign
    ) {
      setValidationError(
        hasEmptyCostTrialProject || hasEmptySHCost
          ? 'Nama proyek wajib diisi untuk setiap entri Cost sebelum menyimpan (atau hapus entri yang kosong).'
          : hasEmptySHReport
          ? 'Judul Executive Summary wajib diisi untuk setiap entri Reporting Skill.'
          : hasEmptySHAlign
          ? 'Nama indikator wajib diisi untuk setiap entri Penyelarasan Performance.'
          : 'Deskripsi wajib diisi untuk setiap entri Kaizen dan Tugas SLA sebelum menyimpan (atau hapus entri yang kosong).'
      );
      return;
    }

    const cleanedCostTrials: CostTrialEntry[] = (draftData.costTrials || []).map((ct) => ({
      ...ct,
      projectName: ct.projectName.trim(),
      materials: (ct.materials || [])
        .map((m) => ({
          ...m,
          name: m.name.trim(),
          qty: typeof m.qty === 'string' ? m.qty.trim() : m.qty,
          unit: (m.unit || '').trim(),
          unitPrice:
            m.unitPrice !== undefined && Number.isFinite(Number(m.unitPrice))
              ? Math.max(0, Number(m.unitPrice))
              : undefined,
          totalPrice: Math.max(0, Math.round(Number(m.totalPrice) || 0)),
          note: (m.note || '').trim(),
        }))
        .filter((m) => m.name.length > 0 || (m.totalPrice || 0) > 0 || (m.note || '').length > 0),
    }));

    const cleanedSH = draftData.sectionHead
      ? {
          ...draftData.sectionHead,
          ...(draftData.sectionHead.disciplinaryEntries
            ? {
                disciplinaryEntries: draftData.sectionHead.disciplinaryEntries
                  .map((d) => ({
                    ...d,
                    picKey: d.picKey.trim().toUpperCase(),
                    memberName: d.memberName.trim(),
                  }))
                  .filter((d) => d.picKey || d.memberName),
              }
            : {}),
          ...(draftData.sectionHead.projectCostItems
            ? {
                projectCostItems: draftData.sectionHead.projectCostItems.map((c) => ({
                  ...c,
                  pic: (c.pic || '').trim().toUpperCase(),
                  projectName: c.projectName.trim(),
                  budget: Math.max(0, Math.round(Number(c.budget) || 0)),
                  actualCost: Math.max(0, Math.round(Number(c.actualCost) || 0)),
                })),
              }
            : {}),
          ...(draftData.sectionHead.reportingSkillEntries
            ? {
                reportingSkillEntries: draftData.sectionHead.reportingSkillEntries.map((r) => ({
                  ...r,
                  title: r.title.trim(),
                  pic: (r.pic || '').trim().toUpperCase(),
                  periodLabel: (r.periodLabel || '').trim(),
                })),
              }
            : {}),
          ...(draftData.sectionHead.alignmentEntries
            ? {
                alignmentEntries: draftData.sectionHead.alignmentEntries.map((a) => ({
                  ...a,
                  label: a.label.trim(),
                  pic: (a.pic || '').trim().toUpperCase(),
                })),
              }
            : {}),
        }
      : undefined;

    const cleanedImp = draftData.impStaff
      ? {
          ...draftData.impStaff,
          ...(draftData.impStaff.sensoryEntries
            ? {
                sensoryEntries: draftData.impStaff.sensoryEntries
                  .filter((s) => s.testName.trim().length > 0)
                  .map((s) => ({
                    ...s,
                    testName: s.testName.trim(),
                    note: s.note?.trim() || '',
                  })),
              }
            : {}),
          ...(draftData.impStaff.reportAccuracyEntries
            ? {
                reportAccuracyEntries: draftData.impStaff.reportAccuracyEntries
                  .filter((r) => r.documentName.trim().length > 0)
                  .map((r) => ({
                    ...r,
                    documentName: r.documentName.trim(),
                    revisions: Math.max(0, Math.round(Number(r.revisions) || 0)),
                    note: r.note?.trim() || '',
                  })),
              }
            : {}),
        }
      : undefined;

    const cleanedDraft: MonthData = {
      ...draftData,
      kaizenEntries: draftData.kaizenEntries.map((k) => ({
        ...k,
        desc: k.desc.trim(),
        impact: k.impact.trim(),
        ...(k.contoh !== undefined ? { contoh: k.contoh.trim() } : {}),
        ...(k.tujuan !== undefined ? { tujuan: k.tujuan.trim() } : {}),
      })),
      slaEntries: draftData.slaEntries.map((s) => ({
        ...s,
        desc: s.desc.trim(),
      })),
      costTrials: cleanedCostTrials,
      ...(cleanedSH ? { sectionHead: cleanedSH } : {}),
      ...(cleanedImp ? { impStaff: cleanedImp } : {}),
    };

    setValidationError('');
    setPendingSwitch(null);
    setIsSaving(true);
    try {
      isDirtyRef.current = false;
      await onUpdate(activeEmployee, selectedYear, selectedMonth, cleanedDraft);
      baseSnapshotRef.current = serializeDraftSnapshot(cleanedDraft);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      setSavedNotice(true);
      showToast({
        tone: 'success',
        title: 'Data pendukung KPI berhasil disimpan',
        description: `${activeEmployee} · ${selectedMonth} ${selectedYear}`,
      });
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      isDirtyRef.current = true;
      setValidationError(
        err instanceof Error ? err.message : 'Gagal menyimpan data bulanan. Silakan coba lagi.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (isDirty) {
      const ok = await confirm({
        tone: 'warning',
        title: 'Reset Perubahan Draft?',
        description:
          'Seluruh perubahan yang belum disimpan pada bulan ini akan dibuang dan dikembalikan ke data terakhir yang tersimpan.',
        detail: `${activeEmployee} · ${selectedMonth} ${selectedYear}`,
        confirmLabel: 'Ya, Reset Draft',
        cancelLabel: 'Batal',
      });
      if (!ok) return;
    }
    baseSnapshotRef.current = serializeDraftSnapshot(savedData);
    isDirtyRef.current = false;
    setDraftData(savedData);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setSavedNotice(false);
    setValidationError('');
    setPendingSwitch(null);
  };

  const behaviorAverage = useMemo(() => {
    const b = draftData.behavior || DEFAULT_BEHAVIOR;
    return Math.round((b.resp + b.pos + b.exc + b.compas + b.team) / 5);
  }, [draftData.behavior]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F8F9FB]">
      {/* Compact Flush Workspace Bar (Matches Projects Hub & Performance KPI) */}
      <div
        data-tour="support-controls"
        className="bg-white border-b border-slate-200/80 px-4 sm:px-6 shrink-0"
      >
        <div className="w-full">
          <div className="py-2 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-start gap-2 sm:gap-2.5 min-w-0">
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                {showSectionFilter && (
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial shrink-0">
                    <label
                      htmlFor="support-section-filter"
                      className="hidden md:inline text-xs font-medium text-slate-500 shrink-0"
                    >
                      Section
                    </label>
                    <select
                      id="support-section-filter"
                      data-testid="support-section-filter"
                      aria-label="Filter Section Support Data KPI"
                      value={activeSectionFilter}
                      onChange={(e) => handleRequestSwitch('section', e.target.value)}
                      className="w-full sm:w-auto px-2.5 py-1.5 border border-slate-200/80 hover:border-slate-300 rounded-lg text-xs font-medium text-slate-700 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
                    >
                      {sectionOptions.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec === 'All' ? 'Semua Section' : `Section ${sec}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {(onOpenIPPImport || onExport) && (
                  <div className="sm:hidden flex items-center gap-1.5 shrink-0">
                    {onOpenIPPImport && (
                      <button
                        type="button"
                        onClick={onOpenIPPImport}
                        data-testid="support-toolbar-import-ipp-mobile"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200/80 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#D9232E]" />
                        <span>Import</span>
                      </button>
                    )}
                    {onExport && (
                      <ExportDropdown
                        label="Export KPI"
                        mobileLabel="Export"
                        testId="support-toolbar-export-mobile"
                        isExporting={isExporting}
                        items={[
                          {
                            id: 'support-excel',
                            label: 'Export IPP KPI (Excel)',
                            description: 'Template IPP bulanan & tahunan',
                            icon: 'excel',
                            onClick: () => onExport('excel'),
                          },
                          {
                            id: 'support-pdf',
                            label: 'Export KPI (PDF)',
                            description: 'Ringkasan skor karyawan aktif',
                            icon: 'pdf',
                            onClick: () => onExport('pdf'),
                          },
                        ]}
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
                <label
                  htmlFor="support-emp-select"
                  className="text-xs font-medium text-slate-500 shrink-0"
                >
                  <span className="sm:hidden">PIC</span>
                  <span className="hidden sm:inline">Karyawan</span>
                </label>
                {employees.length <= 1 ? (
                  <div className="w-full sm:w-auto px-2.5 py-1.5 border border-slate-200/80 rounded-lg text-xs font-semibold text-slate-800 bg-slate-50/70 truncate">
                    {activeEmployee
                      ? formatEmployeeLabelWithSection(activeEmployee, teamUsers)
                      : '—'}
                  </div>
                ) : (
                  <select
                    id="support-emp-select"
                    data-testid="support-emp-select"
                    aria-label="Pilih Karyawan"
                    value={activeEmployee}
                    onChange={(e) => handleRequestSwitch('employee', e.target.value)}
                    className="w-full sm:w-auto min-w-0 max-w-full sm:max-w-[240px] px-2.5 py-1.5 border border-slate-200/80 hover:border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer truncate"
                  >
                    {employees.map((emp) => (
                      <option key={emp} value={emp}>
                        {formatEmployeeLabelWithSection(emp, teamUsers)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <span className="hidden sm:inline text-slate-200" aria-hidden="true">
                |
              </span>
              <span className="hidden sm:inline text-xs font-semibold text-[#B91C26] tabular-nums whitespace-nowrap">
                {selectedMonth} {selectedYear === 'All' ? 'Semua Tahun' : selectedYear}
              </span>
              <span className="hidden sm:inline text-xs text-slate-400 tabular-nums whitespace-nowrap">
                ({filledMonthsCount}/12 bulan terisi)
              </span>
            </div>

            {/* Compact mobile period status line (Row 2) */}
            <div className="flex sm:hidden items-center justify-between gap-2 text-[11px] tabular-nums">
              <span className="font-semibold text-[#B91C26]">
                {selectedMonth} {selectedYear === 'All' ? 'Semua Tahun' : selectedYear}
              </span>
              <span className="text-slate-400">
                {filledMonthsCount}/12 bulan terisi
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-3 sm:gap-4 shrink-0">
              <div className="hidden lg:flex items-center gap-4 text-xs text-slate-500 tabular-nums">
                <span>
                  Proyek selesai:{' '}
                  <strong className="font-semibold text-slate-800">{completedProjectsCount}</strong>
                </span>
                <span>
                  Cost Trial:{' '}
                  <strong className="font-semibold text-slate-800">
                    {formatRupiah(totalCostTrialMonth)}
                  </strong>
                </span>
              </div>
              {onOpenIPPImport && (
                <button
                  type="button"
                  onClick={onOpenIPPImport}
                  data-testid="support-toolbar-import-ipp"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-[#D9232E]" />
                  <span>Import IPP</span>
                </button>
              )}
              {onExport && (
                <ExportDropdown
                  label="Export KPI"
                  mobileLabel="Export"
                  testId="support-toolbar-export"
                  isExporting={isExporting}
                  items={[
                    {
                      id: 'support-excel',
                      label: 'Export IPP KPI (Excel)',
                      description: 'Template IPP bulanan & tahunan',
                      icon: 'excel',
                      onClick: () => onExport('excel'),
                    },
                    {
                      id: 'support-pdf',
                      label: 'Export KPI (PDF)',
                      description: 'Ringkasan skor karyawan aktif',
                      icon: 'pdf',
                      onClick: () => onExport('pdf'),
                    },
                  ]}
                />
              )}
            </div>
          </div>

          {/* 12-Month Navigation Strip */}
          <div className="relative border-t border-slate-100">
            <div
              role="tablist"
              aria-label="Pilih Bulan Support Data KPI"
              className="flex items-center gap-1 overflow-x-auto -mx-1 px-1 pr-7 xl:pr-1"
            >
            {MONTHS.map((month) => {
              const isSelected = selectedMonth === month;
              const isFilled = monthFilledStatus[month];
              return (
                <button
                  key={month}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleRequestSwitch('month', month)}
                  className={cn(
                    'relative flex items-center gap-1.5 px-3 py-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none',
                    isSelected
                      ? 'font-semibold text-[#B91C26]'
                      : 'font-medium text-slate-500 hover:text-slate-800'
                  )}
                >
                  <span>{month}</span>
                  <span
                    aria-label={isFilled ? 'Sudah terisi' : 'Belum terisi'}
                    className={cn(
                      'w-1.5 h-1.5 rounded-full shrink-0',
                      isFilled ? 'bg-emerald-500' : 'bg-slate-200'
                    )}
                  />
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2px] bg-[#D9232E] rounded-full"
                    />
                  )}
                </button>
              );
            })}
            </div>
            <div
              aria-hidden="true"
              className="xl:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-white via-white/85 to-transparent"
            />
          </div>
        </div>
      </div>

      {/* Main Scrollable Full-Width Workspace Canvas */}
      <div className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6 py-4 sm:py-5">
        <div className="w-full space-y-5">
          {isAllYearsMode && (
            <div
              role="status"
              data-testid="support-all-years-guard"
              className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Mode <strong>Semua Tahun</strong> hanya untuk melihat ringkasan. Pilih tahun spesifik pada <strong>Filter Tahun</strong> di atas untuk mengisi atau menyimpan Support Data KPI bulanan.
              </span>
            </div>
          )}
          {hasRemoteUpdate && isDirty && (
            <div
              role="status"
              data-testid="support-remote-update-banner"
              className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-amber-900">
                <RefreshCw className="w-4 h-4 text-[#D9232E] shrink-0" />
                <span>
                  Data bulan ini diperbarui di server oleh pengguna lain. Draft Anda tetap aman—muat ulang data terbaru atau lanjut simpan perubahan Anda.
                </span>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="px-2.5 py-1 bg-white border border-amber-300 text-amber-800 text-xs font-semibold rounded-md hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                Muat Data Terbaru
              </button>
            </div>
          )}

          {pendingSwitch && isDirty && (
            <div
              role="alert"
              data-testid="support-unsaved-switch"
              className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Perubahan untuk {formatEmployeeLabel(activeEmployee, teamUsers)} ({selectedMonth})
                  belum disimpan.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingSwitch(null)}
                  className="px-2.5 py-1 bg-white border border-amber-300 text-amber-800 text-xs font-semibold rounded-md hover:bg-amber-100 transition-colors cursor-pointer"
                >
                  Tetap di Sini
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSwitch}
                  className="px-2.5 py-1 bg-amber-600 text-white text-xs font-semibold rounded-md hover:bg-amber-700 transition-colors cursor-pointer"
                >
                  Buang &amp; Pindah
                </button>
              </div>
            </div>
          )}

          {validationError && (
            <div
              role="alert"
              data-testid="support-validation-error"
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {isActiveRtlSectionHead && activeUserAccount ? (
            <RtlSupportDataPanel
              mode="section-head"
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              completedProjectsThisMonth={completedProjectsInMonth}
              draftData={draftData}
              canEditBehavior={effectiveCanEditBehavior}
              onChangeDraft={handleDraftChange}
              onBehaviorChange={handleBehaviorChange}
            />
          ) : isActiveRtlStaff ? (
            <RtlSupportDataPanel
              mode="staff"
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              completedProjectsThisMonth={completedProjectsInMonth}
              draftData={draftData}
              canEditBehavior={effectiveCanEditBehavior}
              onChangeDraft={handleDraftChange}
              onBehaviorChange={handleBehaviorChange}
            />
          ) : isActiveSectionHead && activeUserAccount && activeUserAccount.section !== 'All' ? (
            <SectionHeadSupportPanel
              activeUser={activeUserAccount}
              section={activeUserAccount.section as WorkSection}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              projects={projects}
              manualKPIs={manualKPIs}
              teamUsers={teamUsers || []}
              draftData={draftData}
              canEditBehavior={effectiveCanEditBehavior}
              onChangeDraft={handleDraftChange}
              onBehaviorChange={handleBehaviorChange}
            />
          ) : (
            <>
          {isActiveNplStaff && (
            <NplSupportDataPanel
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              draftData={draftData}
              onChangeNplData={(nextNpl) => handleDraftChange('nplStaff', nextNpl)}
            />
          )}
          {isActiveImpStaff ? (
            <ImpStaffSupportPanel
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              completedProjectsThisMonth={completedProjectsInMonth}
              draftData={draftData}
              canEditBehavior={effectiveCanEditBehavior}
              onChangeDraft={handleDraftChange}
              onBehaviorChange={handleBehaviorChange}
            />
          ) : (
          /* Balanced 12-Column Grid (5 cols Scoring & Audit | 7 cols Activities) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: Productivity, Documentation Audit & Behavior Review */}
            <div className="lg:col-span-5 space-y-5">
              {/* Productivity & Documentation Card (Single-elevation split, zero nested boxes) */}
              <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                  <div className="p-4 sm:p-5">
                    <div className="text-xs font-semibold text-slate-700">Produktivitas Proyek</div>
                    <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-2xl font-bold text-slate-900 leading-none">
                        {completedProjectsCount}
                      </span>
                      <span className="text-xs text-slate-500">/ Target 3 selesai</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                      Otomatis dari proyek Completed &amp; Hold/Cancel (Target Selesai) di{' '}
                      {selectedMonth} {selectedYear === 'All' ? '' : selectedYear}.
                    </p>
                  </div>

                  <div className="p-4 sm:p-5">
                    <label
                      htmlFor="doc-audit-score"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Skor Audit Dokumentasi
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        id="doc-audit-score"
                        type="number"
                        min="0"
                        max="100"
                        value={draftData.docScore}
                        onChange={(e) =>
                          handleDraftChange(
                            'docScore',
                            Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0))
                          )
                        }
                        className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm font-bold text-slate-900 bg-white tabular-nums focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
                      />
                      <span className="text-xs font-medium text-slate-500">/ 100</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                      Kelengkapan dokumen formula, trial, &amp; arsip.
                    </p>
                  </div>
                </div>
              </section>

              {/* Behavior Review Card (20% Weight) */}
              <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Penilaian Behavior (Bobot 20%)
                    </h2>
                    {!canEditBehavior ? (
                      <p className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Dinilai oleh Section Head / Manager R&amp;D
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Masing-masing indikator berbobot 4% dari total KPI
                      </p>
                    )}
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-xs font-semibold text-[#B91C26]">
                      {(behaviorAverage * 0.2).toFixed(1)} / 20
                    </div>
                    <div className="text-[11px] text-slate-400">Rata-rata {behaviorAverage}%</div>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {BEHAVIOR_FIELDS.map(({ key, label }) => {
                    const value = draftData.behavior?.[key] ?? 0;
                    return (
                      <div
                        key={key}
                        className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <label
                            htmlFor={`behavior-${key}`}
                            className="block text-xs font-semibold text-slate-800"
                          >
                            {label}
                          </label>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            Kontribusi: {((value / 100) * 4).toFixed(1)} / 4.0 poin
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            id={`behavior-${key}`}
                            type="number"
                            min="0"
                            max="100"
                            disabled={!canEditBehavior}
                            value={value}
                            onChange={(e) => {
                              if (!canEditBehavior) return;
                              handleBehaviorChange(key, e.target.value);
                            }}
                            className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-right tabular-nums text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                          />
                          <span className="text-xs text-slate-400 font-medium w-3">%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN: Improvement (Kaizen) & Tugas SLA Tambahan */}
            <div className="lg:col-span-7 space-y-5">
              {/* Kaizen Section (Flat divide-y rows, zero nested cards) */}
              <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Improvement / Kaizen</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Inisiatif perbaikan proses, efisiensi biaya, atau inovasi kerja di luar proyek
                      utama
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newEntries = [
                        ...draftData.kaizenEntries,
                        {
                          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          desc: '',
                          impact: '',
                        },
                      ];
                      handleDraftChange('kaizenEntries', newEntries);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Kaizen
                  </button>
                </div>

                {draftData.kaizenEntries.length === 0 ? (
                  <div className="px-5 py-7 text-center">
                    <p className="text-xs font-medium text-slate-600">
                      Belum ada catatan Kaizen untuk {selectedMonth}.
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Klik &quot;Tambah Kaizen&quot; untuk mencatat perbaikan dan dampaknya.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {draftData.kaizenEntries.map((k, i) => (
                      <div key={k.id} className="px-5 py-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700 tabular-nums">
                            Kaizen #{i + 1}
                          </span>
                          <button
                            type="button"
                            aria-label={`Hapus Kaizen #${i + 1}`}
                            onClick={async () => {
                              if (hasFilledSupportRowContent([k.desc, k.impact, k.contoh, k.tujuan])) {
                                const ok = await confirm({
                                  tone: 'warning',
                                  title: 'Hapus Baris Kaizen / Improvement?',
                                  description: 'Data improvement yang sudah diisi pada baris ini akan dihapus dari draft.',
                                  detail: k.desc.trim() || `Kaizen #${i + 1}`,
                                  confirmLabel: 'Ya, Hapus Baris',
                                  cancelLabel: 'Batal',
                                });
                                if (!ok) return;
                              }
                              handleDraftChange(
                                'kaizenEntries',
                                draftData.kaizenEntries.filter((x) => x.id !== k.id)
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Deskripsi Improvement *
                            </label>
                            <textarea
                              value={k.desc}
                              onChange={(e) => {
                                const next = draftData.kaizenEntries.map((entry, idx) =>
                                  idx === i ? { ...entry, desc: e.target.value } : entry
                                );
                                handleDraftChange('kaizenEntries', next);
                              }}
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                              rows={2}
                              placeholder="Jelaskan perbaikan yang dilakukan..."
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Dampak / Hasil
                            </label>
                            <textarea
                              value={k.impact}
                              onChange={(e) => {
                                const next = draftData.kaizenEntries.map((entry, idx) =>
                                  idx === i ? { ...entry, impact: e.target.value } : entry
                                );
                                handleDraftChange('kaizenEntries', next);
                              }}
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                              rows={2}
                              placeholder="Dampak terhadap waktu, biaya, atau kualitas..."
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* SLA Tasks Section (Flat divide-y rows) */}
              <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Tugas SLA Tambahan</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Pekerjaan dukungan operasional / permintaan departemen lain dengan SLA khusus
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newEntries = [
                        ...draftData.slaEntries,
                        {
                          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          desc: '',
                        },
                      ];
                      handleDraftChange('slaEntries', newEntries);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Tugas SLA
                  </button>
                </div>

                {draftData.slaEntries.length === 0 ? (
                  <div className="px-5 py-7 text-center">
                    <p className="text-xs font-medium text-slate-600">
                      Belum ada tugas SLA tambahan untuk {selectedMonth}.
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Klik &quot;Tambah Tugas SLA&quot; jika ada tugas pendukung di bulan ini.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {draftData.slaEntries.map((sla, i) => (
                      <div key={sla.id} className="px-5 py-3.5 flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Tugas #{i + 1} *
                          </label>
                          <textarea
                            value={sla.desc}
                            onChange={(e) => {
                              const next = draftData.slaEntries.map((entry, idx) =>
                                idx === i ? { ...entry, desc: e.target.value } : entry
                              );
                              handleDraftChange('slaEntries', next);
                            }}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                            rows={2}
                            placeholder="Tuliskan rincian tugas SLA..."
                          />
                        </div>
                        <button
                          type="button"
                          aria-label={`Hapus Tugas SLA #${i + 1}`}
                          onClick={async () => {
                            if (hasFilledSupportRowContent([sla.desc])) {
                              const ok = await confirm({
                                tone: 'warning',
                                title: 'Hapus Baris Tugas SLA?',
                                description: 'Data aktivitas SLA yang sudah diisi pada baris ini akan dihapus dari draft.',
                                detail: sla.desc.trim(),
                                confirmLabel: 'Ya, Hapus Baris',
                                cancelLabel: 'Batal',
                              });
                              if (!ok) return;
                            }
                            handleDraftChange(
                              'slaEntries',
                              draftData.slaEntries.filter((x) => x.id !== sla.id)
                            );
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md mt-5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
          )}

          {/* FULL-WIDTH COST TRIAL SECTION — Clean Flat Expandable Table (Zero Nested Card Clutter) */}
          {!isActiveNplStaff && (
          <section
            data-testid="cost-trial-section"
            className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Cost Trial (Lab &amp; Prod Trial)
                  </h2>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span
                    data-testid="cost-trial-month-total"
                    className="text-xs font-semibold text-emerald-700 tabular-nums"
                  >
                    Total {selectedMonth}: {formatRupiah(totalCostTrialMonth)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Klik baris proyek untuk membuka &amp; mengedit rincian bahan baku (sinkron dengan
                  Export IPP Excel)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {completedProjectsInMonth.length > 0 && (
                  <select
                    aria-label="Tambah Cost Trial dari proyek selesai bulan ini"
                    defaultValue=""
                    onChange={(e) => {
                      const pid = e.target.value;
                      if (!pid) return;
                      const proj = completedProjectsInMonth.find((p) => p.id === pid);
                      if (proj) handleAddCostTrial(proj);
                      e.target.value = '';
                    }}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 bg-white hover:border-slate-300 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer max-w-[260px]"
                  >
                    <option value="">
                      + Pilih Proyek Selesai ({completedProjectsInMonth.length})
                    </option>
                    {completedProjectsInMonth.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.kodeProject} — {proj.namaProject}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => handleAddCostTrial()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Cost Trial
                </button>
              </div>
            </div>

            {costTrials.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-xs font-medium text-slate-600">
                  Belum ada catatan Cost Trial untuk {selectedMonth}.
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Pilih proyek selesai bulan ini atau klik &quot;Tambah Cost Trial&quot; untuk
                  mencatat bahan baku &amp; biayanya.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-xs text-left border-collapse">
                  <thead className="bg-[#FAFAFC] text-slate-500 border-b border-slate-200/80 text-[11px] font-medium">
                    <tr>
                      <th className="py-2.5 pl-4 pr-2 w-10 text-center">#</th>
                      <th className="py-2.5 px-3">Proyek / Tugas Trial</th>
                      <th className="py-2.5 px-3 w-32 text-right">Item Bahan</th>
                      <th className="py-2.5 px-3 w-40 text-right">Subtotal</th>
                      <th className="py-2.5 pl-3 pr-4 w-28 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {costTrials.map((entry, entryIdx) => {
                      const isExpanded = Boolean(expandedTrialIds[entry.id]);
                      const subtotal = (entry.materials || []).reduce(
                        (s, m) =>
                          s + (Number.isFinite(Number(m.totalPrice)) ? Number(m.totalPrice) : 0),
                        0
                      );

                      return (
                        <React.Fragment key={entry.id}>
                          <tr
                            data-testid={`cost-trial-card-${entryIdx}`}
                            className={cn(
                              'transition-colors',
                              isExpanded ? 'bg-[#F8F9FC]' : 'bg-white hover:bg-slate-50/70'
                            )}
                          >
                            <td className="py-2.5 pl-4 pr-2 text-center">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                aria-label={
                                  isExpanded
                                    ? `Tutup rincian Cost Trial #${entryIdx + 1}`
                                    : `Buka rincian Cost Trial #${entryIdx + 1}`
                                }
                                onClick={() => toggleExpandTrial(entry.id)}
                                className="inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </td>

                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2 min-w-0">
                                {entry.projectCode && (
                                  <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
                                    {entry.projectCode}
                                  </span>
                                )}
                                <input
                                  type="text"
                                  aria-label={`Nama Project Cost Trial #${entryIdx + 1}`}
                                  value={entry.projectName}
                                  onFocus={() => {
                                    if (!isExpanded) {
                                      setExpandedTrialIds((prev) => ({
                                        ...prev,
                                        [entry.id]: true,
                                      }));
                                    }
                                  }}
                                  onChange={(e) =>
                                    handleUpdateCostTrialEntry(entry.id, (prev) => ({
                                      ...prev,
                                      projectName: e.target.value,
                                    }))
                                  }
                                  placeholder="Nama Proyek / Tugas Trial *"
                                  className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
                                />
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                              <button
                                type="button"
                                onClick={() => toggleExpandTrial(entry.id)}
                                className="text-xs font-medium text-[#D9232E] hover:text-[#B91C26] cursor-pointer"
                              >
                                {entry.materials.length} bahan{' '}
                                {isExpanded ? '(tutup)' : '(rincian)'}
                              </button>
                            </td>

                            <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                              {formatRupiah(subtotal)}
                            </td>

                            <td className="py-2.5 pl-3 pr-4 text-right">
                              <button
                                type="button"
                                aria-label={`Hapus Cost Trial #${entryIdx + 1}`}
                                onClick={async () => {
                                  const hasContent = hasFilledSupportRowContent([
                                    entry.projectName,
                                    entry.projectCode,
                                    ...entry.materials.flatMap((m) => [m.name, m.totalPrice]),
                                  ]);
                                  if (hasContent) {
                                    const ok = await confirm({
                                      tone: 'warning',
                                      title: 'Hapus Entri Cost Trial?',
                                      description: 'Seluruh daftar bahan dan biaya pada entri Cost Trial ini akan dihapus dari draft.',
                                      detail: entry.projectName.trim() || `Cost Trial #${entryIdx + 1}`,
                                      confirmLabel: 'Ya, Hapus Entri',
                                      cancelLabel: 'Batal',
                                    });
                                    if (!ok) return;
                                  }
                                  handleDraftChange(
                                    'costTrials',
                                    costTrials.filter((c) => c.id !== entry.id)
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-[#FAFAFC]">
                              <td colSpan={5} className="px-4 sm:px-6 py-3.5 border-t border-slate-100">
                                <div className="space-y-2.5">
                                  <table className="w-full min-w-[660px] text-xs border-collapse">
                                    <thead>
                                      <tr className="text-[10.5px] font-semibold text-slate-500 border-b border-slate-200/70">
                                        <th className="pb-2 pr-2 text-left">
                                          Bahan Baku / Item Trial
                                        </th>
                                        <th className="pb-2 px-2 text-center w-20">Jumlah</th>
                                        <th className="pb-2 px-2 text-center w-24">Satuan</th>
                                        <th className="pb-2 px-2 text-right w-32">
                                          Harga/Satuan (Rp)
                                        </th>
                                        <th className="pb-2 px-2 text-right w-32">
                                          Total Harga (Rp)
                                        </th>
                                        <th className="pb-2 px-2 text-left w-40">Keterangan</th>
                                        <th className="pb-2 pl-1 w-9" />
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200/50">
                                      {entry.materials.map((mat, matIdx) => (
                                        <tr key={mat.id}>
                                          <td className="py-1.5 pr-2">
                                            <input
                                              type="text"
                                              aria-label={`Bahan Baku #${matIdx + 1}`}
                                              value={mat.name}
                                              onChange={(e) =>
                                                handleUpdateMaterial(entry.id, mat.id, {
                                                  name: e.target.value,
                                                })
                                              }
                                              placeholder="Contoh: Bawang Putih / Botol PET"
                                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5">
                                            <input
                                              type="text"
                                              aria-label={`Jumlah bahan #${matIdx + 1}`}
                                              value={mat.qty ?? ''}
                                              onChange={(e) =>
                                                handleUpdateMaterial(
                                                  entry.id,
                                                  mat.id,
                                                  { qty: e.target.value },
                                                  true
                                                )
                                              }
                                              placeholder="0"
                                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-center tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5">
                                            <input
                                              type="text"
                                              aria-label={`Satuan bahan #${matIdx + 1}`}
                                              value={mat.unit || ''}
                                              onChange={(e) =>
                                                handleUpdateMaterial(entry.id, mat.id, {
                                                  unit: e.target.value,
                                                })
                                              }
                                              placeholder="kg / pcs"
                                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-center text-slate-800 focus:outline-none focus:border-[#D9232E]"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5">
                                            <input
                                              type="number"
                                              min="0"
                                              aria-label={`Harga satuan bahan #${matIdx + 1}`}
                                              value={mat.unitPrice ?? ''}
                                              onChange={(e) => {
                                                const raw = e.target.value;
                                                handleUpdateMaterial(
                                                  entry.id,
                                                  mat.id,
                                                  {
                                                    unitPrice:
                                                      raw === ''
                                                        ? undefined
                                                        : Math.max(0, Number(raw) || 0),
                                                  },
                                                  true
                                                );
                                              }}
                                              placeholder="0"
                                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-right tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5">
                                            <input
                                              type="number"
                                              min="0"
                                              aria-label={`Total harga bahan #${matIdx + 1}`}
                                              value={mat.totalPrice ?? 0}
                                              onChange={(e) =>
                                                handleUpdateMaterial(entry.id, mat.id, {
                                                  totalPrice: Math.max(
                                                    0,
                                                    Number(e.target.value) || 0
                                                  ),
                                                })
                                              }
                                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs font-semibold text-right tabular-nums text-slate-900 focus:outline-none focus:border-[#D9232E]"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5">
                                            <input
                                              type="text"
                                              aria-label={`Keterangan bahan #${matIdx + 1}`}
                                              value={mat.note || ''}
                                              onChange={(e) =>
                                                handleUpdateMaterial(entry.id, mat.id, {
                                                  note: e.target.value,
                                                })
                                              }
                                              placeholder="Opsional (Free / Lab)"
                                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-slate-700 focus:outline-none focus:border-[#D9232E]"
                                            />
                                          </td>
                                          <td className="py-1.5 pl-1 text-right">
                                            <button
                                              type="button"
                                              aria-label={`Hapus bahan #${matIdx + 1}`}
                                              onClick={async () => {
                                                if (hasFilledSupportRowContent([mat.name, mat.totalPrice, mat.note])) {
                                                  const ok = await confirm({
                                                    tone: 'warning',
                                                    title: 'Hapus Baris Bahan Trial?',
                                                    description: 'Item bahan dan nominal biaya pada baris ini akan dihapus dari draft.',
                                                    detail: mat.name.trim() || `Bahan #${matIdx + 1}`,
                                                    confirmLabel: 'Ya, Hapus Bahan',
                                                    cancelLabel: 'Batal',
                                                  });
                                                  if (!ok) return;
                                                }
                                                handleUpdateCostTrialEntry(entry.id, (prev) => ({
                                                  ...prev,
                                                  materials: prev.materials.filter(
                                                    (item) => item.id !== mat.id
                                                  ),
                                                }));
                                              }}
                                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateCostTrialEntry(entry.id, (prev) => ({
                                        ...prev,
                                        materials: [...prev.materials, createEmptyMaterial()],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    Tambah Bahan
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          )}
            </>
          )}
        </div>
      </div>

      {/* Sticky Bottom Save Action Bar */}
      <div className="bg-white border-t border-slate-200/80 px-4 sm:px-6 py-3 shrink-0">
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium">
            {isSaving ? (
              <span className="text-slate-500">Menyimpan perubahan...</span>
            ) : isDirty ? (
              <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                Ada perubahan belum disimpan
              </span>
            ) : savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Data berhasil disimpan
              </span>
            ) : (
              <span className="text-slate-400">Semua perubahan sudah tersimpan</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isDirty || isSaving}
              onClick={handleReset}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              disabled={!isDirty || isSaving || isAllYearsMode}
              onClick={handleSave}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#D9232E] hover:bg-[#B91C26] disabled:bg-slate-300 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? 'Menyimpan...' : 'Simpan Data'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
