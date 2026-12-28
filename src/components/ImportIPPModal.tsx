import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  STALE_CHUNK_USER_MESSAGE,
  isDynamicImportError,
  recoverFromStaleChunk,
} from '../utils/chunkRecovery';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  GitCompareArrows,
  Info,
  Link2,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EmployeeSupportData,
  IPPImportPayload,
  IPPImportResultSummary,
  IPPImportScope,
  IPPProjectSyncMode,
  Project,
  UserAccount,
  WorkSection,
} from '../types';
import {
  MONTHS,
  buildCumulativeMonthlyKPI,
  cn,
  extractPICs,
  extractYearFromDate,
  getEffectiveProjectStatus,
  getSupportMonthKey,
  isProjectIncludedInPicKPI,
  resolveProjectKpiDate,
} from '../utils';
import {
  WORK_SECTIONS,
  formatEmployeeLabel,
  getUserByPicKey,
} from '../auth/users';
import { IPPParseResult } from '../ippImport';
import { SectionHeadIPPParseResult } from '../ippSectionHeadImport';
import { ImpStaffIPPParseResult } from '../ippImpStaffImport';
import {
  RtlSectionHeadIPPParseResult,
  RtlStaffIPPParseResult,
} from '../ippRtlImport';
import { NplStaffIPPParseResult } from '../ippNplStaffImport';
import { buildSectionHeadMonthlyKPI } from '../sectionHeadKpi';
import { buildImpStaffMonthlyKPI } from '../impStaffKpi';
import { buildRtlStaffMonthlyKPI } from '../rtlStaffKpi';
import { buildRtlSectionHeadMonthlyKPI } from '../rtlSectionHeadKpi';
import { buildNplStaffMonthlyKPI } from '../nplStaffKpi';
import {
  ReconciliationItem,
  buildProjectedProjectsForSyncMode,
  reconcileIPPProjectsWithHub,
} from '../ippReconcile';

interface ImportIPPModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingProjects: Project[];
  existingManualKPIs: Record<string, EmployeeSupportData>;
  selectedYear: string;
  allowedEmployees: string[];
  initialEmployee?: string;
  currentUser: UserAccount;
  canEditBehavior: boolean;
  teamUsers: UserAccount[];
  onConfirmImport: (payload: IPPImportPayload) => Promise<IPPImportResultSummary>;
}

type ReconcileFilterTab = 'all-diffs' | 'field-mismatch' | 'only-in-ipp' | 'only-in-hub' | 'synced';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
}

function getMonthShortLabel(project: Project): string {
  const ym =
    project.ippMonth && /^\d{4}-\d{2}$/.test(project.ippMonth)
      ? project.ippMonth
      : (resolveProjectKpiDate(project) || project.targetPenyelesaian || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) return '—';
  const idx = Number(ym.slice(5, 7)) - 1;
  return idx >= 0 && idx < 12 ? `${MONTHS[idx]} ${ym.slice(0, 4)}` : ym;
}

export const ImportIPPModal: React.FC<ImportIPPModalProps> = ({
  isOpen,
  onClose,
  existingProjects,
  existingManualKPIs,
  selectedYear,
  allowedEmployees,
  initialEmployee,
  currentUser,
  canEditBehavior,
  teamUsers,
  onConfirmImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedBufferRef = useRef<ArrayBuffer | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selectedFormatMode, setSelectedFormatMode] = useState<'auto' | IPPImportScope>('auto');
  const [importScope, setImportScope] = useState<IPPImportScope>('staff');
  const [parsed, setParsed] = useState<IPPParseResult | null>(null);
  const [shParsed, setShParsed] = useState<SectionHeadIPPParseResult | null>(null);
  const [impParsed, setImpParsed] = useState<ImpStaffIPPParseResult | null>(null);
  const [rtlStaffParsed, setRtlStaffParsed] = useState<RtlStaffIPPParseResult | null>(null);
  const [rtlShParsed, setRtlShParsed] = useState<RtlSectionHeadIPPParseResult | null>(null);
  const [nplStaffParsed, setNplStaffParsed] = useState<NplStaffIPPParseResult | null>(null);

  // Safe KPI-only default across all staff & all sections
  const [projectSyncMode, setProjectSyncMode] = useState<IPPProjectSyncMode>('kpi-only');
  const [reconcileFilter, setReconcileFilter] = useState<ReconcileFilterTab>('all-diffs');
  const [isReconcileExpanded, setIsReconcileExpanded] = useState<boolean>(true);
  const [selectedIncomingIds, setSelectedIncomingIds] = useState<Set<string>>(() => new Set());
  const [hubLinkMap, setHubLinkMap] = useState<Record<string, string>>({});
  const [removeHubIds, setRemoveHubIds] = useState<Set<string>>(() => new Set());
  const [excludeHubIds, setExcludeHubIds] = useState<Set<string>>(() => new Set());

  const defaultPic = useMemo(() => {
    const candidate = (initialEmployee || currentUser.picKey || allowedEmployees[0] || '')
      .trim()
      .toUpperCase();
    if (allowedEmployees.includes(candidate)) return candidate;
    return allowedEmployees[0] || candidate;
  }, [initialEmployee, currentUser.picKey, allowedEmployees]);

  const [targetPic, setTargetPic] = useState<string>(defaultPic);
  const [targetSection, setTargetSection] = useState<WorkSection>(() => {
    const u = getUserByPicKey(defaultPic, teamUsers);
    if (u && u.section !== 'All') return u.section as WorkSection;
    if (currentUser.section !== 'All') return currentUser.section as WorkSection;
    return 'MTPP';
  });
  const [targetYear, setTargetYear] = useState<string>(
    /^\d{4}$/.test(selectedYear) ? selectedYear : String(new Date().getFullYear())
  );
  const [preserveExistingBehavior, setPreserveExistingBehavior] = useState<boolean>(false);

  const isPicLocked = currentUser.role === 'PIC / Staff' || allowedEmployees.length <= 1;
  const isSectionLocked =
    currentUser.role === 'PIC / Staff' || currentUser.role === 'Section Head';

  useEffect(() => {
    if (!isOpen) return;
    loadedBufferRef.current = null;
    setParseError(null);
    setSaveError(null);
    setFileName('');
    setSelectedFormatMode('auto');
    setImportScope('staff');
    setParsed(null);
    setShParsed(null);
    setImpParsed(null);
    setRtlStaffParsed(null);
    setRtlShParsed(null);
    setNplStaffParsed(null);
    setProjectSyncMode('kpi-only');
    setReconcileFilter('all-diffs');
    setIsReconcileExpanded(true);
    setSelectedIncomingIds(new Set());
    setHubLinkMap({});
    setRemoveHubIds(new Set());
    setExcludeHubIds(new Set());
    setTargetPic(defaultPic);
    const u = getUserByPicKey(defaultPic, teamUsers);
    setTargetSection(
      u && u.section !== 'All'
        ? (u.section as WorkSection)
        : currentUser.section !== 'All'
        ? (currentUser.section as WorkSection)
        : 'MTPP'
    );
    setTargetYear(/^\d{4}$/.test(selectedYear) ? selectedYear : String(new Date().getFullYear()));
    setPreserveExistingBehavior(false);
  }, [isOpen, defaultPic, selectedYear, teamUsers, currentUser.section]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, onClose]);

  const handlePicChange = (nextPic: string) => {
    setTargetPic(nextPic);
    if (!isSectionLocked) {
      const matched = getUserByPicKey(nextPic, teamUsers);
      if (matched && matched.section !== 'All') {
        setTargetSection(matched.section as WorkSection);
      }
    }
  };

  const applyDetectedTarget = (detectedPic: string | undefined, detectedYear: string | undefined, fallbackSec?: WorkSection) => {
    if (detectedPic) {
      if (
        allowedEmployees.includes(detectedPic) ||
        currentUser.role === 'Manager R&D' ||
        currentUser.role === 'Admin R&D'
      ) {
        setTargetPic(detectedPic);
        const matchedUser = getUserByPicKey(detectedPic, teamUsers);
        if (!isSectionLocked) {
          if (matchedUser && matchedUser.section !== 'All') {
            setTargetSection(matchedUser.section as WorkSection);
          } else if (fallbackSec) {
            setTargetSection(fallbackSec);
          }
        }
      }
    } else if (fallbackSec && !isSectionLocked) {
      setTargetSection(fallbackSec);
    }

    if (detectedYear && /^\d{4}$/.test(detectedYear)) {
      setTargetYear(detectedYear);
    }
  };

  const parseBufferWithFormat = async (
    buffer: ArrayBuffer,
    sourceName: string,
    formatMode: 'auto' | IPPImportScope
  ) => {
    setParseError(null);
    setSaveError(null);
    setIsParsing(true);
    setProjectSyncMode('kpi-only');
    setReconcileFilter('all-diffs');
    setHubLinkMap({});
    try {
      const { detectIPPWorkbookFormat, parseSectionHeadIPPWorkbook } = await import(
        '../ippSectionHeadImport'
      );
      const format: IPPImportScope =
        formatMode === 'auto'
          ? await detectIPPWorkbookFormat(buffer, {
              fallbackSection: targetSection,
              fallbackRole: currentUser.role,
            })
          : formatMode;

      if (format === 'rtl-section-head') {
        if (currentUser.role === 'PIC / Staff') {
          setParsed(null);
          setShParsed(null);
          setImpParsed(null);
          setRtlStaffParsed(null);
          setRtlShParsed(null);
          setNplStaffParsed(null);
          setParseError(
            'Format IPP Section Head RTL hanya dapat diimpor oleh Section Head, Manager R&D, atau Admin R&D.'
          );
          return;
        }
        const { parseRtlSectionHeadIPPWorkbook } = await import('../ippRtlImport');
        const rtlShResult = await parseRtlSectionHeadIPPWorkbook(buffer, {
          fileName: sourceName,
          fallbackPicKey: defaultPic,
          fallbackSection: 'RTL',
          fallbackYear: targetYear,
          teamUsers,
        });
        setImportScope('rtl-section-head');
        setParsed(null);
        setShParsed(null);
        setImpParsed(null);
        setRtlStaffParsed(null);
        setNplStaffParsed(null);
        setRtlShParsed(rtlShResult);
        applyDetectedTarget(rtlShResult.metadata.detectedPicKey, rtlShResult.metadata.detectedYear, 'RTL');
        return;
      }

      if (format === 'rtl-staff') {
        const { parseRtlStaffIPPWorkbook } = await import('../ippRtlImport');
        const rtlStaffResult = await parseRtlStaffIPPWorkbook(buffer, {
          fileName: sourceName,
          fallbackPicKey: defaultPic,
          fallbackSection: 'RTL',
          fallbackYear: targetYear,
          teamUsers,
        });
        setImportScope('rtl-staff');
        setParsed(null);
        setShParsed(null);
        setImpParsed(null);
        setRtlShParsed(null);
        setNplStaffParsed(null);
        setRtlStaffParsed(rtlStaffResult);
        applyDetectedTarget(
          rtlStaffResult.metadata.detectedPicKey,
          rtlStaffResult.metadata.detectedYear,
          'RTL'
        );
        return;
      }

      if (format === 'npl-staff') {
        const { parseNplStaffIPPWorkbook } = await import('../ippNplStaffImport');
        const nplResult = await parseNplStaffIPPWorkbook(buffer, {
          fileName: sourceName,
          fallbackPicKey: defaultPic,
          fallbackYear: targetYear,
          teamUsers,
        });
        setImportScope('npl-staff');
        setParsed(null);
        setShParsed(null);
        setImpParsed(null);
        setRtlStaffParsed(null);
        setRtlShParsed(null);
        setNplStaffParsed(nplResult);
        applyDetectedTarget(
          nplResult.metadata.detectedPicKey,
          nplResult.metadata.detectedYear,
          'NPL'
        );
        return;
      }

      if (format === 'section-head') {
        if (currentUser.role === 'PIC / Staff') {
          setParsed(null);
          setShParsed(null);
          setImpParsed(null);
          setRtlStaffParsed(null);
          setRtlShParsed(null);
          setNplStaffParsed(null);
          setParseError(
            'Format IPP Section Head (sheet SH) hanya dapat diimpor oleh Section Head, Manager R&D, atau Admin R&D.'
          );
          return;
        }
        const shResult = await parseSectionHeadIPPWorkbook(buffer, {
          fileName: sourceName,
          fallbackPicKey: defaultPic,
          fallbackSection: targetSection,
          fallbackYear: targetYear,
          teamUsers,
        });
        setImportScope('section-head');
        setParsed(null);
        setImpParsed(null);
        setRtlStaffParsed(null);
        setRtlShParsed(null);
        setNplStaffParsed(null);
        setShParsed(shResult);
        applyDetectedTarget(shResult.metadata.detectedPicKey, shResult.metadata.detectedYear);
        return;
      }

      if (format === 'imp-staff') {
        const { parseImpStaffIPPWorkbook } = await import('../ippImpStaffImport');
        const impResult = await parseImpStaffIPPWorkbook(buffer, {
          fileName: sourceName,
          fallbackPicKey: defaultPic,
          fallbackSection: 'IMP',
          fallbackYear: targetYear,
          teamUsers,
        });
        setImportScope('imp-staff');
        setParsed(null);
        setShParsed(null);
        setRtlStaffParsed(null);
        setRtlShParsed(null);
        setNplStaffParsed(null);
        setImpParsed(impResult);
        applyDetectedTarget(impResult.metadata.detectedPicKey, impResult.metadata.detectedYear, 'IMP');
        return;
      }

      const { parseIPPWorkbook } = await import('../ippImport');
      const result = await parseIPPWorkbook(buffer, {
        fileName: sourceName,
        fallbackPicKey: defaultPic,
        fallbackSection: targetSection,
        fallbackYear: targetYear,
        teamUsers,
      });

      setImportScope('staff');
      setShParsed(null);
      setImpParsed(null);
      setRtlStaffParsed(null);
      setRtlShParsed(null);
      setNplStaffParsed(null);
      setParsed(result);
      applyDetectedTarget(result.metadata.detectedPicKey, result.metadata.detectedYear);
    } catch (err) {
      setParsed(null);
      setShParsed(null);
      setImpParsed(null);
      setRtlStaffParsed(null);
      setRtlShParsed(null);
      setNplStaffParsed(null);
      if (isDynamicImportError(err)) {
        const reloading = await recoverFromStaleChunk(err);
        if (reloading) return;
        setParseError(STALE_CHUNK_USER_MESSAGE);
      } else {
        setParseError(
          err instanceof Error
            ? err.message
            : 'Gagal membaca file Excel IPP. Pastikan file tidak rusak atau terproteksi sandi.'
        );
      }
    } finally {
      setIsParsing(false);
    }
  };

  const processFile = async (file: File) => {
    setParseError(null);
    setSaveError(null);

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setParseError('Format file harus berupa Excel .xlsx (file IPP resmi).');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setParseError('Ukuran file melebihi batas maksimum 15 MB.');
      return;
    }

    setFileName(file.name);
    const buffer = await file.arrayBuffer();
    loadedBufferRef.current = buffer;
    await parseBufferWithFormat(buffer, file.name, selectedFormatMode);
  };

  const handleFormatModeChange = (nextMode: 'auto' | IPPImportScope) => {
    setSelectedFormatMode(nextMode);
    if (loadedBufferRef.current && fileName) {
      void parseBufferWithFormat(loadedBufferRef.current, fileName, nextMode);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const isSHSelfImport =
    (importScope === 'section-head' || importScope === 'rtl-section-head') &&
    currentUser.role === 'Section Head' &&
    targetPic.trim().toUpperCase() === currentUser.picKey.trim().toUpperCase();

  const effectiveCanEditBehavior = canEditBehavior && !isSHSelfImport;

  const hasParsedWorkbook = Boolean(
    importScope === 'section-head'
      ? shParsed
      : importScope === 'imp-staff'
      ? impParsed
      : importScope === 'rtl-staff'
      ? rtlStaffParsed
      : importScope === 'rtl-section-head'
      ? rtlShParsed
      : importScope === 'npl-staff'
      ? nplStaffParsed
      : parsed
  );

  // Normalized incoming projects for the currently selected target PIC / Section / Year
  const incomingProjectsForTarget = useMemo(() => {
    const cleanPic = targetPic.trim().toUpperCase();
    const cleanYear = targetYear.trim();
    if (importScope === 'rtl-section-head') {
      const combined = [...(rtlShParsed?.projects || []), ...(rtlShParsed?.onGoingProjects || [])];
      return combined.map((p) => ({
        ...p,
        section: 'RTL' as WorkSection,
        year: cleanYear,
      }));
    }
    const rawList =
      importScope === 'section-head'
        ? shParsed?.shOwnProjects || []
        : importScope === 'imp-staff'
        ? impParsed?.projects || []
        : importScope === 'rtl-staff'
        ? rtlStaffParsed?.projects || []
        : importScope === 'npl-staff'
        ? nplStaffParsed?.projects || []
        : parsed?.projects || [];

    return rawList.map((p) => ({
      ...p,
      section: targetSection,
      year: cleanYear,
      pic: cleanPic,
      picKeys: [cleanPic],
    }));
  }, [importScope, shParsed, impParsed, rtlStaffParsed, rtlShParsed, nplStaffParsed, parsed, targetPic, targetSection, targetYear]);

  const reconcileReport = useMemo(() => {
    if (!hasParsedWorkbook || !targetPic || !/^\d{4}$/.test(targetYear)) return null;
    return reconcileIPPProjectsWithHub(existingProjects, incomingProjectsForTarget, {
      picKey: targetPic.trim().toUpperCase(),
      section: targetSection,
      year: targetYear.trim(),
      importScope,
    });
  }, [
    hasParsedWorkbook,
    existingProjects,
    incomingProjectsForTarget,
    targetPic,
    targetSection,
    targetYear,
    importScope,
  ]);

  // Seed default selective checkboxes whenever reconciliation report changes (only applied if user chooses 'sync-selected')
  useEffect(() => {
    if (!reconcileReport) {
      setSelectedIncomingIds(new Set());
      setRemoveHubIds(new Set());
      setExcludeHubIds(new Set());
      setHubLinkMap({});
      return;
    }
    const nextIncoming = new Set<string>();
    const nextRemove = new Set<string>();
    const nextHubLinks: Record<string, string> = {};
    reconcileReport.items.forEach((item) => {
      if (item.status === 'field-mismatch' && item.ippProject) {
        nextIncoming.add(item.ippProject.id);
      } else if (item.status === 'only-in-ipp' && item.ippProject) {
        // High-confidence fuzzy match -> auto-link to official Hub project & check for KPI sync.
        // Unlinked items stay UNCHECKED by default so slight name differences never create silent duplicates!
        if (item.suggestedAutoLinkHubId) {
          nextHubLinks[item.ippProject.id] = item.suggestedAutoLinkHubId;
          nextIncoming.add(item.ippProject.id);
        }
      }
      if (item.status === 'only-in-hub' && item.hubProject && item.isStaleIppGhost && item.canDeleteFromHub) {
        nextRemove.add(item.hubProject.id);
      }
    });
    setSelectedIncomingIds(nextIncoming);
    setRemoveHubIds(nextRemove);
    setExcludeHubIds(new Set());
    setHubLinkMap(nextHubLinks);
    setIsReconcileExpanded(reconcileReport.hasDiscrepancies);
  }, [reconcileReport]);

  const previewStats = useMemo(() => {
    if (!hasParsedWorkbook || !targetPic || !/^\d{4}$/.test(targetYear)) return null;
    const cleanPic = targetPic.trim().toUpperCase();
    const cleanYear = targetYear.trim();

    const projectedProjects = buildProjectedProjectsForSyncMode(
      existingProjects,
      incomingProjectsForTarget,
      projectSyncMode,
      {
        picKey: cleanPic,
        section: targetSection,
        year: cleanYear,
        importScope,
      },
      {
        selectedIncomingIds,
        hubLinkMap,
        removeHubIds,
        excludeHubIds,
      }
    );

    const effectivePreserveBehavior = !effectiveCanEditBehavior || preserveExistingBehavior;
    const incomingMonthsMap =
      importScope === 'section-head'
        ? shParsed?.months
        : importScope === 'imp-staff'
        ? impParsed?.months
        : importScope === 'rtl-staff'
        ? rtlStaffParsed?.months
        : importScope === 'rtl-section-head'
        ? rtlShParsed?.months
        : importScope === 'npl-staff'
        ? nplStaffParsed?.months
        : parsed?.months;

    if (!incomingMonthsMap) return null;

    const projectedEmpData: EmployeeSupportData = {
      ...(existingManualKPIs[cleanPic] || {}),
    };
    MONTHS.forEach((m) => {
      const mKey = getSupportMonthKey(cleanYear, m);
      const existingM = projectedEmpData[mKey];
      const incomingM = incomingMonthsMap[m];
      if (!incomingM) return;
      projectedEmpData[mKey] = {
        ...incomingM,
        behavior: effectivePreserveBehavior
          ? existingM?.behavior || { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 }
          : incomingM.behavior || { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
      };
    });

    const projectedManualKPIs: Record<string, EmployeeSupportData> = {
      ...existingManualKPIs,
      [cleanPic]: projectedEmpData,
    };

    if (importScope === 'section-head' && shParsed) {
      const matchedShUser = getUserByPicKey(cleanPic, teamUsers);
      const shUserForCalc: Pick<UserAccount, 'picKey' | 'section' | 'role'> = {
        picKey: cleanPic,
        section: targetSection,
        role: matchedShUser?.role || 'Section Head',
      };

      const projectedSH = buildSectionHeadMonthlyKPI(
        projectedProjects,
        shUserForCalc,
        projectedManualKPIs,
        cleanYear,
        teamUsers,
        MONTHS
      );

      const comparisonRows = MONTHS.map((m) => {
        const excelScore = shParsed.scorecardTotals[m];
        const row = projectedSH[m];
        const appScore = row?.totalScoreExact ?? 0;
        const diff = excelScore !== null ? Number((appScore - excelScore).toFixed(2)) : null;
        const isAligned = diff !== null ? Math.abs(diff) <= 0.25 : true;
        return {
          month: m,
          semester: row?.semester || (MONTHS.indexOf(m) < 6 ? 'H1' : 'H2'),
          projectCount: row?.detail.closedProjectsCount ?? 0,
          excelScore,
          appScore,
          diff,
          isAligned,
        };
      });

      const activeMonthsWithExcel = comparisonRows.filter((r) => r.excelScore !== null);
      const alignedCount = activeMonthsWithExcel.filter((r) => r.isAligned).length;
      return {
        comparisonRows,
        activeMonthsWithExcelCount: activeMonthsWithExcel.length,
        alignedCount,
      };
    }

    if (importScope === 'imp-staff' && impParsed) {
      const projectedImp = buildImpStaffMonthlyKPI(
        projectedProjects,
        cleanPic,
        projectedManualKPIs,
        cleanYear,
        MONTHS
      );

      const comparisonRows = MONTHS.map((m) => {
        const excelScore = impParsed.scorecardTotals[m];
        const row = projectedImp[m];
        const appScore = row?.totalScore ?? 0;
        const diff = excelScore !== null ? Number((appScore - excelScore).toFixed(2)) : null;
        const isAligned = diff !== null ? Math.abs(diff) <= 0.15 : true;
        return {
          month: m,
          semester: (MONTHS.indexOf(m) < 6 ? 'H1' : 'H2') as 'H1' | 'H2',
          projectCount: row?.closedProjectCount ?? 0,
          excelScore,
          appScore,
          diff,
          isAligned,
        };
      });

      const activeMonthsWithExcel = comparisonRows.filter((r) => r.excelScore !== null);
      const alignedCount = activeMonthsWithExcel.filter((r) => r.isAligned).length;
      return {
        comparisonRows,
        activeMonthsWithExcelCount: activeMonthsWithExcel.length,
        alignedCount,
      };
    }

    if (importScope === 'rtl-staff' && rtlStaffParsed) {
      const projectedRtl = buildRtlStaffMonthlyKPI(
        projectedProjects,
        cleanPic,
        projectedManualKPIs,
        cleanYear,
        MONTHS
      );
      const comparisonRows = MONTHS.map((m) => {
        const excelScore = rtlStaffParsed.scorecardTotals[m];
        const row = projectedRtl[m];
        const appScore = row?.totalScore ?? 0;
        const diff = excelScore !== null ? Number((appScore - excelScore).toFixed(2)) : null;
        const isAligned = diff !== null ? Math.abs(diff) <= 0.15 : true;
        return {
          month: m,
          semester: (MONTHS.indexOf(m) < 6 ? 'H1' : 'H2') as 'H1' | 'H2',
          projectCount: row?.closedCount ?? 0,
          excelScore,
          appScore,
          diff,
          isAligned,
        };
      });
      const activeMonthsWithExcel = comparisonRows.filter((r) => r.excelScore !== null);
      const alignedCount = activeMonthsWithExcel.filter((r) => r.isAligned).length;
      return {
        comparisonRows,
        activeMonthsWithExcelCount: activeMonthsWithExcel.length,
        alignedCount,
      };
    }

    if (importScope === 'rtl-section-head' && rtlShParsed) {
      const matchedSh = getUserByPicKey(cleanPic, teamUsers);
      const shUserObj: UserAccount = matchedSh || {
        id: 'rtl-sh-preview',
        fullName: rtlShParsed.metadata.detectedName || 'Rifky Dwi Ananda',
        username: 'rifky',
        email: 'rifky@sariroti.com',
        role: 'Section Head',
        section: 'RTL',
        picKey: cleanPic,
        title: 'Section Head RTL',
        initials: 'RD',
        nik: rtlShParsed.metadata.detectedNik || '2221091',
      };
      const projectedRtlSh = buildRtlSectionHeadMonthlyKPI(
        projectedProjects,
        shUserObj,
        projectedManualKPIs,
        cleanYear,
        teamUsers,
        MONTHS
      );
      const comparisonRows = MONTHS.map((m) => {
        const excelScore = rtlShParsed.scorecardTotals[m];
        const row = projectedRtlSh[m];
        const appScore = row?.totalScore ?? 0;
        const diff = excelScore !== null ? Number((appScore - excelScore).toFixed(2)) : null;
        const isAligned = diff !== null ? Math.abs(diff) <= 0.15 : true;
        return {
          month: m,
          semester: (MONTHS.indexOf(m) < 6 ? 'H1' : 'H2') as 'H1' | 'H2',
          projectCount: row?.closedCount ?? 0,
          excelScore,
          appScore,
          diff,
          isAligned,
        };
      });
      const activeMonthsWithExcel = comparisonRows.filter((r) => r.excelScore !== null);
      const alignedCount = activeMonthsWithExcel.filter((r) => r.isAligned).length;
      return {
        comparisonRows,
        activeMonthsWithExcelCount: activeMonthsWithExcel.length,
        alignedCount,
      };
    }

    if (importScope === 'npl-staff' && nplStaffParsed) {
      const projectedNpl = buildNplStaffMonthlyKPI(
        projectedProjects,
        cleanPic,
        projectedManualKPIs,
        cleanYear,
        MONTHS
      );
      const comparisonRows = MONTHS.map((m) => {
        const rawExcel = nplStaffParsed.scorecardTotals[m];
        const excelScore = typeof rawExcel === 'number' && Number.isFinite(rawExcel) ? rawExcel : null;
        const row = projectedNpl[m];
        const appScore = row?.totalScore ?? 0;
        const diff = excelScore !== null ? Number((appScore - excelScore).toFixed(2)) : null;
        const isAligned = diff !== null ? Math.abs(diff) <= 0.25 : true;
        return {
          month: m,
          semester: (MONTHS.indexOf(m) < 6 ? 'H1' : 'H2') as 'H1' | 'H2',
          projectCount: row?.closedCount ?? 0,
          excelScore,
          appScore,
          diff,
          isAligned,
        };
      });
      const activeMonthsWithExcel = comparisonRows.filter((r) => r.excelScore !== null);
      const alignedCount = activeMonthsWithExcel.filter((r) => r.isAligned).length;
      return {
        comparisonRows,
        activeMonthsWithExcelCount: activeMonthsWithExcel.length,
        alignedCount,
      };
    }

    if (!parsed) return null;

    const projectedCumulative = buildCumulativeMonthlyKPI(
      projectedProjects,
      cleanPic,
      projectedManualKPIs,
      cleanYear,
      MONTHS
    );

    // Count effective closed KPI projects per month from projectedProjects for cleanPic
    const projectsPerMonth: Record<string, number> = {};
    MONTHS.forEach((m) => {
      projectsPerMonth[m] = 0;
    });
    projectedProjects.forEach((p) => {
      const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
      if (!pics.includes(cleanPic) || !isProjectIncludedInPicKPI(p, cleanPic)) return;
      const effStatus = getEffectiveProjectStatus(p);
      if (effStatus !== 'Completed' && effStatus !== 'Hold/Cancel') return;
      const kpiDate = resolveProjectKpiDate(p);
      const pYear = extractYearFromDate(kpiDate) || p.year;
      if (pYear !== cleanYear) return;
      const ym =
        p.ippMonth && /^\d{4}-\d{2}$/.test(p.ippMonth)
          ? p.ippMonth
          : kpiDate && kpiDate.length >= 7
          ? kpiDate.slice(0, 7)
          : '';
      if (!ym.startsWith(`${cleanYear}-`)) return;
      const mIdx = Number(ym.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        projectsPerMonth[MONTHS[mIdx]] = (projectsPerMonth[MONTHS[mIdx]] || 0) + 1;
      }
    });

    const comparisonRows = MONTHS.map((m) => {
      const excelScore = parsed.scorecardTotals[m];
      const appScore = projectedCumulative[m]?.totalScoreExact ?? 0;
      const diff = excelScore !== null ? Number((appScore - excelScore).toFixed(2)) : null;
      const isAligned = diff !== null ? Math.abs(diff) <= 0.15 : true;
      return {
        month: m,
        semester: (MONTHS.indexOf(m) < 6 ? 'H1' : 'H2') as 'H1' | 'H2',
        projectCount: projectsPerMonth[m] || 0,
        excelScore,
        appScore,
        diff,
        isAligned,
      };
    });

    const activeMonthsWithExcel = comparisonRows.filter((r) => r.excelScore !== null);
    const alignedCount = activeMonthsWithExcel.filter((r) => r.isAligned).length;

    return {
      comparisonRows,
      activeMonthsWithExcelCount: activeMonthsWithExcel.length,
      alignedCount,
    };
  }, [
    hasParsedWorkbook,
    importScope,
    parsed,
    shParsed,
    impParsed,
    rtlStaffParsed,
    rtlShParsed,
    nplStaffParsed,
    targetPic,
    targetSection,
    targetYear,
    existingProjects,
    incomingProjectsForTarget,
    projectSyncMode,
    selectedIncomingIds,
    hubLinkMap,
    removeHubIds,
    excludeHubIds,
    existingManualKPIs,
    effectiveCanEditBehavior,
    preserveExistingBehavior,
    teamUsers,
  ]);

  const activeMetadata =
    importScope === 'section-head'
      ? shParsed?.metadata
      : importScope === 'imp-staff'
      ? impParsed?.metadata
      : importScope === 'rtl-staff'
      ? rtlStaffParsed?.metadata
      : importScope === 'rtl-section-head'
      ? rtlShParsed?.metadata
      : importScope === 'npl-staff' && nplStaffParsed
      ? {
          detectedPicKey: nplStaffParsed.metadata.detectedPicKey,
          detectedName: nplStaffParsed.metadata.detectedFullName,
          detectedNik: nplStaffParsed.metadata.detectedNik,
          detectedPosition: nplStaffParsed.metadata.detectedPosition,
          detectedYear: nplStaffParsed.metadata.detectedYear,
          sheetsRead: nplStaffParsed.metadata.sheetNames,
        }
      : parsed?.metadata;

  const activeWarnings =
    importScope === 'section-head'
      ? shParsed?.warnings || []
      : importScope === 'imp-staff'
      ? impParsed?.warnings || []
      : importScope === 'rtl-staff'
      ? rtlStaffParsed?.warnings || []
      : importScope === 'rtl-section-head'
      ? rtlShParsed?.warnings || []
      : importScope === 'npl-staff' && nplStaffParsed
      ? nplStaffParsed.warnings.map((msg, idx) => ({ code: `npl-${idx}`, message: msg }))
      : parsed?.warnings || [];

  const detectedPicFromWorkbook = activeMetadata?.detectedPicKey;

  const picMismatchWarning = useMemo(() => {
    if (!detectedPicFromWorkbook || !targetPic) return null;
    if (detectedPicFromWorkbook !== targetPic.trim().toUpperCase()) {
      return `File terdeteksi untuk PIC ${detectedPicFromWorkbook}, sedangkan target dipilih ${targetPic}. Pastikan pilihan PIC target sudah sesuai sebelum menyimpan.`;
    }
    return null;
  }, [detectedPicFromWorkbook, targetPic]);

  const filteredReconcileItems = useMemo(() => {
    if (!reconcileReport) return [];
    if (reconcileFilter === 'all-diffs') {
      return reconcileReport.items.filter((i) => i.status !== 'synced');
    }
    return reconcileReport.items.filter((i) => i.status === reconcileFilter);
  }, [reconcileReport, reconcileFilter]);

  const toggleIncomingSelected = (id: string) => {
    setSelectedIncomingIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleHubRemoval = (item: ReconciliationItem) => {
    if (!item.hubProject) return;
    const hubId = item.hubProject.id;
    if (item.canDeleteFromHub) {
      setRemoveHubIds((prev) => {
        const next = new Set(prev);
        if (next.has(hubId)) next.delete(hubId);
        else next.add(hubId);
        return next;
      });
    } else {
      setExcludeHubIds((prev) => {
        const next = new Set(prev);
        if (next.has(hubId)) next.delete(hubId);
        else next.add(hubId);
        return next;
      });
    }
  };

  const handleLinkCandidateChange = (incomingId: string, hubProjectId: string) => {
    setHubLinkMap((prev) => {
      const next = { ...prev };
      if (!hubProjectId) {
        delete next[incomingId];
      } else {
        next[incomingId] = hubProjectId;
      }
      return next;
    });
    if (hubProjectId) {
      setSelectedIncomingIds((prev) => new Set(prev).add(incomingId));
      setProjectSyncMode('sync-selected');
    } else {
      setSelectedIncomingIds((prev) => {
        if (!prev.has(incomingId)) return prev;
        const next = new Set(prev);
        next.delete(incomingId);
        return next;
      });
    }
  };

  const handleMarkAllStaleGhosts = () => {
    if (!reconcileReport) return;
    setProjectSyncMode('sync-selected');
    setRemoveHubIds((prev) => {
      const next = new Set(prev);
      reconcileReport.items.forEach((item) => {
        if (item.status === 'only-in-hub' && item.hubProject && item.isStaleIppGhost && item.canDeleteFromHub) {
          next.add(item.hubProject.id);
        }
      });
      return next;
    });
    setExcludeHubIds((prev) => {
      const next = new Set(prev);
      reconcileReport.items.forEach((item) => {
        if (item.status === 'only-in-hub' && item.hubProject && item.isStaleIppGhost && !item.canDeleteFromHub) {
          next.add(item.hubProject.id);
        }
      });
      return next;
    });
  };

  const handleSelectAllIppDiffs = () => {
    if (!reconcileReport) return;
    const next = new Set<string>();
    reconcileReport.items.forEach((item) => {
      if (!item.ippProject) return;
      if (item.status === 'field-mismatch') {
        next.add(item.ippProject.id);
      } else if (item.status === 'only-in-ipp' && hubLinkMap[item.ippProject.id]) {
        // Only bulk-check IPP items already linked to a Hub project; unlinked items require explicit manual opt-in
        next.add(item.ippProject.id);
      }
    });
    setSelectedIncomingIds(next);
  };

  const handleClearAllSyncSelections = () => {
    setSelectedIncomingIds(new Set());
    setRemoveHubIds(new Set());
    setExcludeHubIds(new Set());
    setHubLinkMap({});
  };

  const handleConfirm = async () => {
    if (!hasParsedWorkbook || isSaving) return;
    if (!targetPic.trim()) {
      setSaveError('Silakan pilih PIC target terlebih dahulu.');
      return;
    }
    if (!/^\d{4}$/.test(targetYear.trim())) {
      setSaveError('Tahun harus berupa 4 digit (contoh: 2026).');
      return;
    }

    setSaveError(null);
    setIsSaving(true);
    try {
      const cleanPic = targetPic.trim().toUpperCase();
      const cleanYear = targetYear.trim();
      const monthsPayload =
        importScope === 'section-head'
          ? shParsed?.months
          : importScope === 'imp-staff'
          ? impParsed?.months
          : importScope === 'rtl-staff'
          ? rtlStaffParsed?.months
          : importScope === 'rtl-section-head'
          ? rtlShParsed?.months
          : importScope === 'npl-staff'
          ? nplStaffParsed?.months
          : parsed?.months;

      if (!monthsPayload) return;

      const selectedHubSyncProjects =
        projectSyncMode === 'sync-selected'
          ? incomingProjectsForTarget.filter((p) => selectedIncomingIds.has(p.id))
          : undefined;

      const filteredLinkMap =
        projectSyncMode === 'sync-selected'
          ? Object.fromEntries(
              Object.entries(hubLinkMap).filter(([incId, hubId]) => selectedIncomingIds.has(incId) && Boolean(hubId))
            )
          : undefined;

      await onConfirmImport({
        picKey: cleanPic,
        year: cleanYear,
        section: targetSection,
        importScope,
        projectSyncMode,
        projects: incomingProjectsForTarget,
        selectedHubSyncProjects,
        hubLinkMap: filteredLinkMap,
        removeHubProjectIds: projectSyncMode === 'sync-selected' ? Array.from(removeHubIds) : undefined,
        excludeHubProjectIds: projectSyncMode === 'sync-selected' ? Array.from(excludeHubIds) : undefined,
        months: monthsPayload,
        preserveExistingBehavior: effectiveCanEditBehavior ? preserveExistingBehavior : true,
        sourceFileName: fileName || undefined,
      });
      onClose();
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data IPP ke database. Silakan coba lagi.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const selectablePics = Array.from(
    new Set([...allowedEmployees, ...(targetPic ? [targetPic] : [])])
  ).filter(Boolean);

  const hubProjectById = new Map<string, Project>(existingProjects.map((p) => [p.id, p]));
  const linkedOnlyInIppCount = reconcileReport
    ? reconcileReport.items.filter(
        (item) => item.status === 'only-in-ipp' && item.ippProject && Boolean(hubLinkMap[item.ippProject.id])
      ).length
    : 0;
  const unlinkedCreateCount = reconcileReport
    ? reconcileReport.items.filter(
        (item) =>
          item.status === 'only-in-ipp' &&
          item.ippProject &&
          selectedIncomingIds.has(item.ippProject.id) &&
          !hubLinkMap[item.ippProject.id]
      ).length
    : 0;

  const selectedSyncCount = selectedIncomingIds.size;
  const selectedCleanupCount = removeHubIds.size + excludeHubIds.size;

  const confirmButtonLabel = isSaving
    ? 'Menyimpan ke Database...'
    : projectSyncMode === 'kpi-only'
    ? 'Simpan KPI & Support Data'
    : projectSyncMode === 'kpi-snapshot'
    ? 'Simpan KPI & Snapshot'
    : 'Simpan & Sinkronkan Terpilih';

  const footerNoticeText =
    projectSyncMode === 'kpi-only'
      ? 'Mode aman: Hanya KPI & Support Data yang disimpan — Project Hub tidak diubah.'
      : projectSyncMode === 'kpi-snapshot'
      ? 'Snapshot KPI disimpan terisolasi di data KPI — Project Hub tetap aman tidak disentuh.'
      : `Mode selektif: ${selectedSyncCount} proyek disinkronkan${
          unlinkedCreateCount > 0 ? ` (${unlinkedCreateCount} buat baru)` : ''
        } · ${selectedCleanupCount} dibersihkan/dikeluarkan · Nama resmi & timeline Hub tetap dijaga.`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-ipp-modal-title"
      data-testid="import-ipp-modal"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-xl border border-slate-200/80 shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="import-ipp-modal-title"
              className="text-base font-semibold text-slate-900 tracking-tight"
            >
              Import Excel IPP KPI
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Default aman hanya memperbarui KPI &amp; Support Data, lalu menandai selisih proyek agar Anda dapat memilih sumber data yang benar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Tutup modal Import IPP"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              'rounded-xl border border-dashed transition-colors p-4',
              isDragging
                ? 'border-[#D9232E] bg-red-50/40'
                : hasParsedWorkbook
                ? 'border-slate-200 bg-slate-50/60'
                : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={handleFileInputChange}
              data-testid="import-ipp-file-input"
              className="hidden"
            />
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 text-[#D9232E]">
                  {isParsing ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">
                    {isParsing
                      ? 'Membaca workbook IPP...'
                      : fileName
                      ? fileName
                      : 'Tarik & lepas file Excel IPP (.xlsx) di sini'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mendukung otomatis Sr. Staff MTPP (5 sheet), Staff IMP (6 sheet), NPL Sr. Staff (7 sheet), RTL Staff/SH, &amp; Section Head (1 sheet SH).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing || isSaving}
                data-testid="import-ipp-browse-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{hasParsedWorkbook ? 'Ganti File' : 'Pilih File .xlsx'}</span>
              </button>
            </div>
          </div>

          {/* Template Format Mode Selector (Auto-Detect + Manual Override for non-standard files) */}
          <div className="rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <label
                htmlFor="import-ipp-format-select"
                className="block text-xs font-semibold text-slate-800"
              >
                Template Format IPP &amp; Deteksi Kolom Dinamis
              </label>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Otomatis membaca nama tab, isi indikator, dan judul kolom header. Ubah manual jika file Anda menggunakan nama tab kustom.
              </p>
            </div>
            <select
              id="import-ipp-format-select"
              data-testid="import-ipp-format-select"
              value={selectedFormatMode}
              onChange={(e) => handleFormatModeChange(e.target.value as 'auto' | IPPImportScope)}
              disabled={isParsing || isSaving}
              className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20 focus:border-[#D9232E] shrink-0"
            >
              <option value="auto">Deteksi Otomatis (Sesuai File &amp; Section)</option>
              <option value="imp-staff">Staff / PIC IMP (PPRI · 6 Tab)</option>
              <option value="staff">Staff / PIC MTPP (MTRI · 5 Tab)</option>
              <option value="npl-staff">Staff / PIC NPL (7 Tab)</option>
              <option value="rtl-staff">Staff / PIC RTL (4 Tab)</option>
              {currentUser.role !== 'PIC / Staff' && (
                <>
                  <option value="section-head">Section Head (MTPP / NPL / IMP · 1 Tab SH)</option>
                  <option value="rtl-section-head">Section Head RTL (1 Tab · 12 Indikator)</option>
                </>
              )}
            </select>
          </div>

          {parseError && (
            <div
              role="alert"
              data-testid="import-ipp-error"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              data-testid="import-ipp-save-error"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{saveError}</span>
            </div>
          )}

          {hasParsedWorkbook && previewStats && (
            <>
              {/* Detected Identity Strip */}
              <div className="rounded-lg border border-slate-200/80 bg-white px-4 py-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Metadata Terdeteksi dari Workbook
                  </div>
                  <span
                    data-testid="import-ipp-detected-format"
                    className="text-[11px] font-semibold text-[#B91C26]"
                  >
                    Format Terdeteksi:{' '}
                    {importScope === 'rtl-section-head'
                      ? 'Section Head RTL (1-Sheet · 12 Indikator)'
                      : importScope === 'rtl-staff'
                      ? 'RTL Sr. Staff (4-Sheet · 11 Indikator)'
                      : importScope === 'npl-staff'
                      ? 'NPL Sr. Staff (7-Sheet · 11 Indikator)'
                      : importScope === 'section-head'
                      ? 'Section Head (1-Sheet SH)'
                      : importScope === 'imp-staff'
                      ? 'Staff / PIC IMP (6-Sheet PPRI)'
                      : 'PIC / Sr. Staff (5-Sheet IPP)'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">
                    {activeMetadata?.detectedName || 'Nama tidak tercantum'}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="tabular-nums">
                    NIK {activeMetadata?.detectedNik || '—'}
                  </span>
                  {activeMetadata?.detectedPosition && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span>{activeMetadata.detectedPosition}</span>
                    </>
                  )}
                  <span className="text-slate-300">·</span>
                  <span>
                    {importScope === 'section-head' && shParsed
                      ? `Sheet "${shParsed.metadata.sheetName}"`
                      : activeMetadata && 'sheetsRead' in activeMetadata
                      ? `${activeMetadata.sheetsRead.length} sheet terbaca (${activeMetadata.sheetsRead.join(', ')})`
                      : ''}
                  </span>
                </div>
              </div>

              {/* Target Configuration (RBAC-scoped) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="ipp-target-pic"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    PIC Target
                  </label>
                  <select
                    id="ipp-target-pic"
                    value={targetPic}
                    disabled={isPicLocked || isSaving}
                    onChange={(e) => handlePicChange(e.target.value)}
                    data-testid="import-ipp-pic-select"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200/80 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {selectablePics.map((pic) => (
                      <option key={pic} value={pic}>
                        {formatEmployeeLabel(pic, teamUsers)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ipp-target-section"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Section
                  </label>
                  <select
                    id="ipp-target-section"
                    value={targetSection}
                    disabled={isSectionLocked || isSaving}
                    onChange={(e) => setTargetSection(e.target.value as WorkSection)}
                    data-testid="import-ipp-section-select"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200/80 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {WORK_SECTIONS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ipp-target-year"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Tahun IPP
                  </label>
                  <input
                    id="ipp-target-year"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={targetYear}
                    disabled={isSaving}
                    onChange={(e) => setTargetYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                    data-testid="import-ipp-year-input"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200/80 bg-white text-xs font-medium text-slate-800 tabular-nums focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
                  />
                </div>
              </div>

              {picMismatchWarning && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{picMismatchWarning}</span>
                </div>
              )}

              {/* Impact Summary Strip */}
              {importScope === 'section-head' && shParsed ? (
                <div
                  data-testid="import-ipp-summary-grid"
                  className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 rounded-lg border border-slate-200/80 bg-white overflow-hidden"
                >
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Proyek PIC Tunggal SH</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {shParsed.shOwnProjects.length}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {shParsed.skippedStaffProjectsCount} proyek staff aman ·{' '}
                      {shParsed.skippedSlotRowsCount} slot dilewati
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Project Cost (1b)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {shParsed.projectCostCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Rincian budget vs aktual tim
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      Reporting &amp; Penyelarasan
                    </div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {shParsed.reportingSkillCount} · {shParsed.alignmentCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Executive Summary &amp; Jadwal IPP
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      Disiplin (2a) &amp; Doc Q4
                    </div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {shParsed.disciplinaryMonthsCount} bln
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      Doc Okt–Des:{' '}
                      {shParsed.months['Oct']?.sectionHead?.docScoreOverride ??
                        shParsed.months['Oct']?.docScore ??
                        0}
                      %
                    </div>
                  </div>
                </div>
              ) : importScope === 'imp-staff' && impParsed ? (
                <div
                  data-testid="import-ipp-summary-grid"
                  className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 rounded-lg border border-slate-200/80 bg-white overflow-hidden"
                >
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Proyek Selesai IMP</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {impParsed.projects.length}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      Format PPRI (min. 1/bln)
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Uji Beda (1b) &amp; Report (3b2)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {impParsed.sensoryTotal} · {impParsed.reportDocTotal}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Support Data IMP terpisah
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Kaizen (2b) &amp; SLA (2c)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {impParsed.kaizenTotal} · {impParsed.slaTotal}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {impParsed.populatedDocQuarters}/4 kuartal Audit Doc
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Total Cost Trial</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {formatRupiah(impParsed.costTrialTotalParsed)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Akumulasi 12 bulan
                    </div>
                  </div>
                </div>
              ) : importScope === 'rtl-staff' && rtlStaffParsed ? (
                <div
                  data-testid="import-ipp-summary-grid"
                  className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 rounded-lg border border-slate-200/80 bg-white overflow-hidden"
                >
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Proyek RTL Closed</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {rtlStaffParsed.projects.length}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {rtlStaffParsed.zeroClosedMonths.length > 0
                        ? `0 proyek: ${rtlStaffParsed.zeroClosedMonths.join(', ')}`
                        : 'Master 3B1 terbaca'}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Kaizen (2B) &amp; SLA (2C)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {rtlStaffParsed.kaizenTotal} · {rtlStaffParsed.slaTotal}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Aktivitas tercatat
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Audit Doc (3C)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {rtlStaffParsed.populatedAuditQuarters}/4 Kuartal
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Kuartal kosong dibiarkan
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Format Workbook</div>
                    <div className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                      5 Sheet RTL
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Kumulatif Jan–Des
                    </div>
                  </div>
                </div>
              ) : importScope === 'rtl-section-head' && rtlShParsed ? (
                <div
                  data-testid="import-ipp-summary-grid"
                  className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 rounded-lg border border-slate-200/80 bg-white overflow-hidden"
                >
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Proyek RTL (1A)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {rtlShParsed.projects.length}
                    </div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">
                      +{rtlShParsed.onGoingProjects.length} slot On-Going dinamis
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Project Cost (1B)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {rtlShParsed.projectCostCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Dukung [OVER APPROVED] &amp; N/A
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Culinary (4) &amp; Align (5)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {rtlShParsed.culinaryCount} · {rtlShParsed.alignmentCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Slot Sem 2 dibiarkan kosong
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Audit Doc (3C)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {rtlShParsed.populatedAuditQuarters}/4 Kuartal
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Kumulatif Jan–Des (tanpa reset)
                    </div>
                  </div>
                </div>
              ) : importScope === 'npl-staff' && nplStaffParsed ? (
                <div
                  data-testid="import-ipp-summary-grid"
                  className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 rounded-lg border border-slate-200/80 bg-white overflow-hidden"
                >
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Proyek NPL Closed (2a/2c)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {nplStaffParsed.projects.length}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {nplStaffParsed.recommendationCount} Recommendation (2b)
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Sensori (4a) &amp; Report (4b)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {nplStaffParsed.sensoryTestCount} · {nplStaffParsed.reportDocCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {nplStaffParsed.auditCount} audit dokumen (5c)
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Kaizen (3b) &amp; SLA (3c)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {nplStaffParsed.kaizenCount} · {nplStaffParsed.slaCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Slot kosong Des tetap terjaga
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Launch &amp; Cost Trial</div>
                    <div className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                      {formatRupiah(nplStaffParsed.costTrialTotalRp)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {nplStaffParsed.launchCount} menu launch · {nplStaffParsed.costTrialFormCount} form
                    </div>
                  </div>
                </div>
              ) : parsed ? (
                <div
                  data-testid="import-ipp-summary-grid"
                  className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 rounded-lg border border-slate-200/80 bg-white overflow-hidden"
                >
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Proyek Selesai IPP</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {parsed.projects.length}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {reconcileReport
                        ? `${reconcileReport.syncedCount} sinkron · ${reconcileReport.mismatchCount + reconcileReport.onlyInIppCount + reconcileReport.onlyInHubCount} selisih`
                        : 'Siap direkonsiliasi'}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Kaizen &amp; Tugas SLA</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {parsed.kaizenTotal} · {parsed.slaTotal}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {parsed.kaizenTotal} Kaizen (2B) · {parsed.slaTotal} SLA (2C)
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Documentation (3C)</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {parsed.populatedDocQuarters}/4 Kuartal
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Okt–Des: {parsed.months['Oct']?.docScore || 0}%
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[11px] font-medium text-slate-500">Total Cost Trial</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {formatRupiah(parsed.costTrialTotalParsed)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Akumulasi 12 bulan
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Safe KPI-Only & Project Hub Reconciliation Panel */}
              {reconcileReport && (
                <section
                  data-testid="import-ipp-reconciliation-panel"
                  className="rounded-xl border border-slate-200/85 bg-white overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/75 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <GitCompareArrows className="w-4 h-4 text-[#D9232E] shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-xs font-semibold text-slate-900">
                          Rekonsiliasi Proyek: Excel IPP vs Project Hub
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {reconcileReport.syncedCount} sinkron · {reconcileReport.mismatchCount} beda data ·{' '}
                          {reconcileReport.onlyInIppCount} hanya di IPP
                          {linkedOnlyInIppCount > 0 ? ` (${linkedOnlyInIppCount} tertaut ke Hub)` : ''} ·{' '}
                          {reconcileReport.onlyInHubCount} hanya di Hub
                          {reconcileReport.staleGhostCount > 0
                            ? ` (${reconcileReport.staleGhostCount} indikasi sisa impor lama)`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsReconcileExpanded((v) => !v)}
                      aria-expanded={isReconcileExpanded}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 px-2 py-1 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer"
                    >
                      <span>{isReconcileExpanded ? 'Sembunyikan Detail' : 'Lihat Detail Selisih'}</span>
                      {isReconcileExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Source Decision Selector (3 explicit modes) */}
                  <div className="p-3.5 space-y-3 border-b border-slate-100">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-800">
                        {reconcileReport.hasDiscrepancies
                          ? 'Ditemukan perbedaan dengan Project Hub — pilih sumber data yang benar:'
                          : 'Semua proyek sinkron dengan Project Hub. Pilih mode penyimpanan:'}
                      </div>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="Sumber data proyek saat Import IPP"
                      className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
                    >
                      {(
                        [
                          {
                            id: 'kpi-only' as IPPProjectSyncMode,
                            title: 'Ikuti Project Hub (Aman)',
                            badge: 'Default',
                            desc: 'Hanya simpan Support Data & KPI. Project Hub tidak disentuh sama sekali.',
                          },
                          {
                            id: 'kpi-snapshot' as IPPProjectSyncMode,
                            title: 'Data IPP di KPI Saja',
                            badge: 'Snapshot KPI',
                            desc: 'Skor KPI mengikuti persis proyek di Excel IPP secara terisolasi tanpa mengubah Project Hub.',
                          },
                          {
                            id: 'sync-selected' as IPPProjectSyncMode,
                            title: 'Update Project Hub Selektif',
                            badge: `${selectedSyncCount} sync · ${selectedCleanupCount} bersih`,
                            desc: 'Perbarui hanya proyek yang dicentang, tautkan judul mirip, dan bersihkan duplikat lama di Hub.',
                          },
                        ] as const
                      ).map((opt) => {
                        const isSelected = projectSyncMode === opt.id;
                        return (
                          <label
                            key={opt.id}
                            data-testid={`import-ipp-mode-${opt.id}`}
                            className={cn(
                              'rounded-lg border p-2.5 cursor-pointer transition-colors flex items-start gap-2',
                              isSelected
                                ? 'border-[#D9232E] bg-[#FEF2F2]/45'
                                : 'border-slate-200/80 bg-white hover:border-slate-300'
                            )}
                          >
                            <input
                              type="radio"
                              name="ipp-project-sync-mode"
                              value={opt.id}
                              checked={isSelected}
                              disabled={isSaving}
                              onChange={() => setProjectSyncMode(opt.id)}
                              className="mt-0.5 text-[#D9232E] focus:ring-[#D9232E]/25"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900">
                                  {opt.title}
                                </span>
                                <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                  · {opt.badge}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                                {opt.desc}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    {reconcileReport.staleGhostCount > 0 && projectSyncMode !== 'sync-selected' && (
                      <div className="rounded-lg border border-amber-200/90 bg-amber-50/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900">
                        <span className="flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>
                            Terdeteksi <strong>{reconcileReport.staleGhostCount}</strong> proyek sisa/duplikat impor lama di Project Hub yang tidak ada di IPP terbaru.
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={handleMarkAllStaleGhosts}
                          data-testid="import-ipp-mark-stale-btn"
                          className="px-2.5 py-1 rounded-md bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
                        >
                          Tandai untuk dibersihkan
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Expandable Discrepancy List */}
                  {isReconcileExpanded && (
                    <div className="p-3.5 space-y-2.5 bg-slate-50/40">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              {
                                id: 'all-diffs' as ReconcileFilterTab,
                                label: `Semua Selisih (${reconcileReport.mismatchCount + reconcileReport.onlyInIppCount + reconcileReport.onlyInHubCount})`,
                              },
                              {
                                id: 'field-mismatch' as ReconcileFilterTab,
                                label: `Beda Data (${reconcileReport.mismatchCount})`,
                              },
                              {
                                id: 'only-in-ipp' as ReconcileFilterTab,
                                label: `Hanya di IPP (${reconcileReport.onlyInIppCount})`,
                              },
                              {
                                id: 'only-in-hub' as ReconcileFilterTab,
                                label: `Hanya di Hub (${reconcileReport.onlyInHubCount})`,
                              },
                              {
                                id: 'synced' as ReconcileFilterTab,
                                label: `Sinkron (${reconcileReport.syncedCount})`,
                              },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setReconcileFilter(tab.id)}
                              className={cn(
                                'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer tabular-nums',
                                reconcileFilter === tab.id
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white border border-slate-200/80 text-slate-600 hover:text-slate-900'
                              )}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        {projectSyncMode === 'sync-selected' && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={handleSelectAllIppDiffs}
                              className="text-slate-700 hover:text-[#B91C26] font-semibold underline underline-offset-2 cursor-pointer"
                            >
                              Centang semua selisih tertaut
                            </button>
                            {reconcileReport.staleGhostCount > 0 && (
                              <>
                                <span className="text-slate-300">·</span>
                                <button
                                  type="button"
                                  onClick={handleMarkAllStaleGhosts}
                                  className="text-amber-800 hover:text-amber-950 font-semibold underline underline-offset-2 cursor-pointer"
                                >
                                  Bersihkan {reconcileReport.staleGhostCount} sisa lama
                                </button>
                              </>
                            )}
                            <span className="text-slate-300">·</span>
                            <button
                              type="button"
                              onClick={handleClearAllSyncSelections}
                              className="text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                            >
                              Kosongkan
                            </button>
                          </div>
                        )}
                      </div>

                      {filteredReconcileItems.length === 0 ? (
                        <div className="rounded-lg border border-slate-200/70 bg-white px-3.5 py-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <span>
                            {reconcileFilter === 'all-diffs'
                              ? 'Tidak ada selisih proyek antara file Excel IPP dan Project Hub.'
                              : 'Tidak ada item pada kategori filter ini.'}
                          </span>
                        </div>
                      ) : (
                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/75 rounded-lg border border-slate-200/80 bg-white">
                          {filteredReconcileItems.map((item) => {
                            const proj = item.ippProject || item.hubProject!;
                            const isIncomingChecked = item.ippProject
                              ? selectedIncomingIds.has(item.ippProject.id)
                              : false;
                            const isHubCleanupChecked = item.hubProject
                              ? item.canDeleteFromHub
                                ? removeHubIds.has(item.hubProject.id)
                                : excludeHubIds.has(item.hubProject.id)
                              : false;
                            const linkedHubId = item.ippProject ? hubLinkMap[item.ippProject.id] || '' : '';
                            const linkedHubProject = linkedHubId ? hubProjectById.get(linkedHubId) : undefined;
                            const isAutoLinked =
                              Boolean(linkedHubId) && linkedHubId === item.suggestedAutoLinkHubId;

                            return (
                              <div
                                key={item.key}
                                className="px-3 py-2.5 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  {projectSyncMode === 'sync-selected' && item.status !== 'synced' && (
                                    <input
                                      type="checkbox"
                                      aria-label={`Pilih aksi sinkronisasi untuk ${proj.namaProject}`}
                                      checked={
                                        item.status === 'only-in-hub'
                                          ? isHubCleanupChecked
                                          : isIncomingChecked
                                      }
                                      onChange={() => {
                                        if (item.status === 'only-in-hub') {
                                          toggleHubRemoval(item);
                                        } else if (item.ippProject) {
                                          toggleIncomingSelected(item.ippProject.id);
                                        }
                                      }}
                                      className="mt-0.5 rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]/25 cursor-pointer"
                                    />
                                  )}

                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                      <span className="font-semibold text-slate-900 break-words">
                                        {proj.namaProject}
                                      </span>
                                      <span className="text-[11px] text-slate-500 tabular-nums">
                                        {getMonthShortLabel(proj)}
                                      </span>
                                      {item.status === 'field-mismatch' && (
                                        <span className="text-[10.5px] font-semibold text-amber-700">
                                          · Beda Data
                                          {item.hubProject?.kodeProject ? ` (${item.hubProject.kodeProject})` : ''}
                                        </span>
                                      )}
                                      {item.status === 'only-in-ipp' && linkedHubId && (
                                        <span className="text-[10.5px] font-semibold text-emerald-700">
                                          · {isAutoLinked ? 'Tertaut otomatis ke' : 'Tertaut ke'}{' '}
                                          {linkedHubProject?.kodeProject || linkedHubId}
                                        </span>
                                      )}
                                      {item.status === 'only-in-ipp' && !linkedHubId && (
                                        <span className="text-[10.5px] font-semibold text-[#B91C26]">
                                          · Hanya di Excel IPP
                                        </span>
                                      )}
                                      {item.status === 'only-in-hub' && (
                                        <span className="text-[10.5px] font-semibold text-slate-600">
                                          · Hanya di Project Hub
                                          {item.isStaleIppGhost ? ' (Indikasi sisa impor lama)' : ''}
                                        </span>
                                      )}
                                      {item.status === 'synced' && (
                                        <span className="text-[10.5px] font-semibold text-emerald-700">
                                          · Sinkron
                                        </span>
                                      )}
                                    </div>

                                    {item.diffs.length > 0 && (
                                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 tabular-nums">
                                        {item.diffs.map((d) => (
                                          <span key={d.field}>
                                            <span className="font-medium text-slate-500">{d.label}:</span>{' '}
                                            <span className="text-slate-700">Hub {d.hubValue}</span>{' '}
                                            <span className="text-slate-400">→</span>{' '}
                                            <span className="font-semibold text-slate-900">IPP {d.ippValue}</span>
                                          </span>
                                        ))}
                                      </div>
                                    )}

                                    {item.status === 'only-in-ipp' && item.ippProject && item.fuzzyCandidates.length > 0 && (
                                      <div className="pt-0.5 flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                          <Link2 className="w-3 h-3 text-slate-400" />
                                          Proyek mirip di Hub:
                                        </span>
                                        <select
                                          aria-label={`Tautkan ${item.ippProject.namaProject} ke proyek di Project Hub`}
                                          value={linkedHubId}
                                          onChange={(e) =>
                                            handleLinkCandidateChange(item.ippProject!.id, e.target.value)
                                          }
                                          className={cn(
                                            'max-w-full sm:max-w-md px-2 py-1 rounded-md border text-[11px] focus:outline-none focus:border-[#D9232E]',
                                            linkedHubId
                                              ? 'border-emerald-300 bg-emerald-50/60 text-emerald-950 font-medium'
                                              : 'border-amber-300 bg-amber-50/60 text-slate-800'
                                          )}
                                        >
                                          <option value="">
                                            Jangan tautkan (buat proyek baru hanya jika dicentang)
                                          </option>
                                          {item.fuzzyCandidates.map((cand) => (
                                            <option key={cand.hubProjectId} value={cand.hubProjectId}>
                                              Tautkan ({cand.similarityPct}% mirip · {cand.month}): {cand.namaProject}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    )}

                                    {item.status === 'only-in-ipp' && item.ippProject && (
                                      <div className="text-[11px] leading-snug">
                                        {linkedHubId ? (
                                          <span className="text-emerald-700">
                                            Nama resmi &amp; timeline Project Hub tetap dijaga; hanya data KPI yang disinkronkan.
                                          </span>
                                        ) : item.fuzzyCandidates.length > 0 ? (
                                          <span className="text-amber-700 font-medium">
                                            Berpotensi duplikat — pilih proyek mirip di atas agar tidak membuat proyek baru.
                                          </span>
                                        ) : projectSyncMode === 'sync-selected' && isIncomingChecked ? (
                                          <span className="text-amber-700 font-medium">
                                            Akan membuat proyek baru di Project Hub (tidak tertaut ke proyek lama).
                                          </span>
                                        ) : (
                                          <span className="text-slate-500">
                                            Tidak dicentang otomatis untuk mencegah duplikat — centang manual hanya jika ini benar-benar proyek baru.
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    {item.status === 'only-in-hub' && item.hubProject && (
                                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                                        <span>
                                          Kode: {item.hubProject.kodeProject || item.hubProject.id} · Status:{' '}
                                          {getEffectiveProjectStatus(item.hubProject)}
                                        </span>
                                        {projectSyncMode === 'sync-selected' && (
                                          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                            <Trash2 className="w-3 h-3 text-slate-400" />
                                            {item.canDeleteFromHub
                                              ? isHubCleanupChecked
                                                ? 'Akan dihapus dari Project Hub'
                                                : 'Centang untuk hapus sisa impor lama'
                                              : isHubCleanupChecked
                                              ? 'Akan dikeluarkan dari KPI PIC ini saja (tetap di Hub)'
                                              : 'Centang untuk keluarkan dari KPI PIC ini saja'}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Behavior Option */}
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 flex items-center justify-between gap-3">
                {effectiveCanEditBehavior ? (
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preserveExistingBehavior}
                      onChange={(e) => setPreserveExistingBehavior(e.target.checked)}
                      disabled={isSaving}
                      className="mt-0.5 rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]/25"
                    />
                    <span>
                      <span className="font-semibold text-slate-800">
                        Pertahankan nilai Behavior Review (20%) yang sudah ada di aplikasi
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        Biarkan tidak dicentang untuk mengikuti persis file IPP final (kosong / 0 jika belum diisi).
                      </span>
                    </span>
                  </label>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      {isSHSelfImport
                        ? 'Nilai Behavior Review Section Head (20%) hanya dapat diubah oleh Manager R&D.'
                        : 'Nilai Behavior Review (20%) dijaga tetap sesuai otorisasi Manager / Section Head.'}
                    </span>
                  </div>
                )}
              </div>

              {/* 12-Month Scorecard Verification Table */}
              <div className="rounded-lg border border-slate-200/80 bg-white overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                  <span className="text-xs font-semibold text-slate-800">
                    Verifikasi Scorecard Bulanan (Excel vs Proyeksi Aplikasi)
                  </span>
                  {previewStats.activeMonthsWithExcelCount > 0 && (
                    <span
                      data-testid="import-ipp-aligned-count"
                      className={cn(
                        'text-[11px] font-semibold tabular-nums',
                        previewStats.alignedCount === previewStats.activeMonthsWithExcelCount
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      )}
                    >
                      {previewStats.alignedCount}/{previewStats.activeMonthsWithExcelCount} bulan sinkron
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table
                    data-testid="import-ipp-verification-table"
                    className="w-full text-xs border-collapse"
                  >
                    <thead>
                      <tr className="border-b border-slate-200/80 text-[11px] text-slate-500 bg-white">
                        <th className="py-2 px-3 text-left font-semibold">Bulan</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Proyek</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Scorecard Excel</th>
                        <th className="py-2 px-2.5 text-right font-semibold">Proyeksi App</th>
                        <th className="py-2 px-3 text-right font-semibold">Selisih</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {previewStats.comparisonRows.map((row) => (
                        <React.Fragment key={row.month}>
                          {importScope === 'section-head' && row.month === 'Jan' && (
                            <tr className="bg-slate-50/90 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                              <td colSpan={5} className="py-1.5 px-3">
                                Semester 1 (Jan–Jun)
                              </td>
                            </tr>
                          )}
                          {importScope === 'section-head' && row.month === 'Jul' && (
                            <tr className="bg-[#FEF2F2]/70 text-[10.5px] font-semibold uppercase tracking-wider text-[#B91C26]">
                              <td colSpan={5} className="py-1.5 px-3">
                                Semester 2 (Jul–Des · Reset Akumulasi Juli)
                              </td>
                            </tr>
                          )}
                          <tr className="hover:bg-slate-50/60">
                            <td className="py-1.5 px-3 font-medium text-slate-800">{row.month}</td>
                            <td className="py-1.5 px-2.5 text-right text-slate-600">
                              {row.projectCount}
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-slate-700">
                              {row.excelScore !== null ? row.excelScore.toFixed(2) : '—'}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-semibold text-slate-900">
                              {row.appScore.toFixed(2)}
                            </td>
                            <td className="py-1.5 px-3 text-right">
                              {row.diff === null ? (
                                <span className="text-slate-400">—</span>
                              ) : row.isAligned ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {row.diff === 0 ? '0.00' : `${row.diff > 0 ? '+' : ''}${row.diff.toFixed(2)}`}
                                </span>
                              ) : (
                                <span className="text-amber-700 font-semibold">
                                  {row.diff > 0 ? '+' : ''}
                                  {row.diff.toFixed(2)}
                                </span>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Transparent Advisories */}
              {activeWarnings.length > 0 && (
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Catatan Import
                  </div>
                  {activeWarnings.map((w, idx) => (
                    <div
                      key={`${w.code}-${idx}`}
                      className="flex items-start gap-2 text-xs text-slate-600"
                    >
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{w.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-600">
            {footerNoticeText}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!hasParsedWorkbook || isParsing || isSaving}
              data-testid="import-ipp-confirm-btn"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{confirmButtonLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
