import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ChevronDown,
  ChevronRight,
  LayoutList,
  BarChartHorizontal,
  PauseCircle,
  RotateCcw,
  Plus,
  X,
  Calendar,
  FileSpreadsheet,
  CheckCircle2,
  Check,
  AlertCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import {
  ImportedSlaEntry,
  Project,
  ProjectSheetGroup,
  SLA_STEPS,
  Section,
  Status,
  UserAccount,
  UserPermissions,
  WorkSection,
} from '../types';
import {
  applyTargetDateChange,
  cn,
  extractPICs,
  getActiveStepCounts,
  getEffectiveProjectStatus,
  recalculateProjectMetrics,
} from '../utils';
import { classifySheetGroup, isProjectExtended } from '../utils/dashboardAnalytics';
import { InlineEditCell, isInlineCellEditing } from '../utils/layoutHelpers';
import {
  ProjectSortKey,
  ProjectSortState,
  sortProjects,
  toggleProjectSort,
} from '../utils/projectSorting';
import {
  USER_ACCOUNTS,
  formatPicFilterOption,
  getInitialsForPicKey,
  getUserByPicKey,
  hasAllSectionAccess,
  isRegisteredPic,
} from '../auth/users';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { ProjectModal } from './ProjectModal';
import { NewProjectModal } from './NewProjectModal';
import { ExcelImportModal } from './ExcelImportModal';
import { GanttChart } from './GanttChart';
import { ExportDropdown } from './ExportDropdown';
import { ExcelImportMode } from '../excelImport';
import { useFeedback } from './FeedbackProvider';
import { shouldCommitInlineDate } from '../timelineUxHelpers';

interface InlineDateEditorProps {
  value: string;
  ariaLabel: string;
  onCommit: (nextValue: string) => void;
  onClose: () => void;
}

function InlineDateEditor({ value, ariaLabel, onCommit, onClose }: InlineDateEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);
  const [draftValue, setDraftValue] = useState(value);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
  }, []);

  const commitAndClose = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (shouldCommitInlineDate(value, draftValue)) {
      onCommit(draftValue);
    }
    onClose();
  };

  const cancelAndClose = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onClose();
  };

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node)) {
          commitAndClose();
        }
      }}
      className="inline-flex items-center gap-1"
    >
      <input
        ref={inputRef}
        type="date"
        aria-label={ariaLabel}
        value={draftValue}
        onChange={(e) => setDraftValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitAndClose();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelAndClose();
          }
        }}
        className="w-[116px] px-1.5 py-0.5 rounded-md border border-[#D9232E] bg-white text-[11px] font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20"
      />
      <button
        type="button"
        aria-label="Simpan perubahan tanggal"
        title="Simpan tanggal (Enter)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={commitAndClose}
        className="w-5 h-5 inline-flex items-center justify-center rounded bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shrink-0"
      >
        <Check className="w-3 h-3" />
      </button>
      <button
        type="button"
        aria-label="Batal ubah tanggal"
        title="Batal (Esc)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={cancelAndClose}
        className="w-5 h-5 inline-flex items-center justify-center rounded bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer shrink-0"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}

interface ProjectTrackerProps {
  projects: Project[];
  allProjects: Project[];
  availablePICs: string[];
  onAddProject: (project: Project) => Promise<void> | void;
  onUpdateProject: (
    project: Project,
    options?: { expectedUpdatedAt?: string; forceOverwrite?: boolean }
  ) => Promise<void> | void;
  onDeleteProject?: (projectId: string) => Promise<void> | void;
  onImportExcelProjects?: (
    projects: Project[],
    options: {
      mode: ExcelImportMode;
      section: WorkSection;
      year: string;
      linkToExistingMap?: Record<string, string>;
      deleteExistingIds?: string[];
      slaEntries?: ImportedSlaEntry[];
    }
  ) => Promise<{
    added: number;
    updated: number;
    total: number;
    removedGhostCount?: number;
    removedCount?: number;
    slaSyncedCount?: number;
  }>;
  onValidateDuplicateCode?: (
    kodeProject: string,
    section: Section,
    year: string,
    excludeId?: string
  ) => Promise<boolean>;
  onFilteredProjectsChange?: (visibleProjects: Project[]) => void;
  onExport?: (format: 'excel' | 'pdf') => void;
  isExporting?: boolean;
  currentUser: UserAccount;
  permissions: UserPermissions;
  currentSection: Section;
  accessibleSections: Section[];
  onSectionChange?: (section: Section) => void;
  selectedYear: string;
  dashboardFilter?: string | null;
  onClearFilter?: () => void;
  searchTerm?: string;
  onClearSearch?: () => void;
  initialPicFilter?: string;
  initialSelectedProjectId?: string | null;
  onConsumeInitialProject?: () => void;
  teamUsers?: UserAccount[];
}

interface ProjectGroup {
  name: string;
  projects: Project[];
}

function groupProjectsDynamically(projects: Project[]): ProjectGroup[] {
  const mtppMain: Project[] = [];
  const mtppPackMain: Project[] = [];
  const mtppMtAdd: Project[] = [];
  const mtppPackAdd: Project[] = [];
  const mtppNutFacts: Project[] = [];
  const impMain: Project[] = [];
  const impAdditional: Project[] = [];
  const impPanelMi: Project[] = [];
  const otherSections = new Map<string, Project[]>();

  projects.forEach((p) => {
    if (p.section === 'MTPP') {
      const code = p.kodeProject.toUpperCase();
      if (code.includes('MTADD') || p.projectGroup === 'MTADD') mtppMtAdd.push(p);
      else if (code.includes('PACKADD') || p.projectGroup === 'PACKADD') mtppPackAdd.push(p);
      else if (code.includes('NUTFACTS') || p.projectGroup === 'NUTFACTS') mtppNutFacts.push(p);
      else if ((code.includes('-PACK-') && !code.includes('PACKADD')) || p.projectGroup === 'PACK')
        mtppPackMain.push(p);
      else mtppMain.push(p);
    } else if (p.section === 'IMP') {
      const sg = classifySheetGroup(p);
      if (sg === 'ADDITIONAL_PANEL_MI') impPanelMi.push(p);
      else if (sg === 'ADDITIONAL') impAdditional.push(p);
      else impMain.push(p);
    } else {
      const groupName = `Section ${p.section}`;
      const existing = otherSections.get(groupName) || [];
      existing.push(p);
      otherSections.set(groupName, existing);
    }
  });

  const groups: ProjectGroup[] = [];
  Array.from(otherSections.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([name, list]) => {
      if (list.length > 0) groups.push({ name, projects: list });
    });

  if (impMain.length > 0) groups.push({ name: 'IMP — Main Project', projects: impMain });
  if (impAdditional.length > 0)
    groups.push({ name: 'IMP — Additional Project', projects: impAdditional });
  if (impPanelMi.length > 0)
    groups.push({ name: 'IMP — Additional Panel MI', projects: impPanelMi });

  if (mtppMain.length > 0) groups.push({ name: 'MTPP — Machine Tools Main', projects: mtppMain });
  if (mtppPackMain.length > 0)
    groups.push({ name: 'MTPP — Packaging Main', projects: mtppPackMain });
  if (mtppMtAdd.length > 0)
    groups.push({ name: 'MTPP — Machine Tools Additional', projects: mtppMtAdd });
  if (mtppPackAdd.length > 0)
    groups.push({ name: 'MTPP — Packaging Additional', projects: mtppPackAdd });
  if (mtppNutFacts.length > 0)
    groups.push({ name: 'MTPP — Nutrition Facts Additional', projects: mtppNutFacts });

  return groups;
}

export function ProjectTracker({
  projects,
  allProjects,
  availablePICs,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
  onImportExcelProjects,
  onValidateDuplicateCode,
  onFilteredProjectsChange,
  onExport,
  isExporting = false,
  currentUser,
  permissions,
  currentSection,
  accessibleSections,
  onSectionChange,
  selectedYear,
  dashboardFilter,
  onClearFilter,
  searchTerm = '',
  onClearSearch,
  initialPicFilter = '',
  initialSelectedProjectId,
  onConsumeInitialProject,
  teamUsers,
}: ProjectTrackerProps) {
  const { showToast, confirm } = useFeedback();
  const isDesktop = useIsDesktop();
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    project: Project;
    message: string;
  } | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'gantt'>('list');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [editingCell, setEditingCell] = useState<InlineEditCell | null>(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [picFilter, setPicFilter] = useState(initialPicFilter);
  const [kategoriFilter, setKategoriFilter] = useState('');
  const [sheetGroupFilter, setSheetGroupFilter] = useState<'' | ProjectSheetGroup>('');
  const [sortState, setSortState] = useState<ProjectSortState | null>(null);

  useEffect(() => {
    setEditingCell(null);
  }, [viewMode, selectedProject]);

  useEffect(() => {
    setPicFilter(initialPicFilter);
  }, [initialPicFilter]);

  useEffect(() => {
    if (!initialSelectedProjectId) return;
    const found =
      allProjects.find((p) => p.id === initialSelectedProjectId) ||
      projects.find((p) => p.id === initialSelectedProjectId);
    if (found) {
      setSelectedProject(found);
      onConsumeInitialProject?.();
    }
  }, [initialSelectedProjectId, allProjects, projects, onConsumeInitialProject]);

  const uniquePics = useMemo(() => {
    const directory = teamUsers && teamUsers.length > 0 ? teamUsers : USER_ACCOUNTS;
    const pics = new Set<string>();
    projects.forEach((p) => {
      extractPICs(p.pic).forEach((picName) => {
        if (isRegisteredPic(picName, directory)) pics.add(picName);
      });
    });
    return Array.from(pics).sort();
  }, [projects, teamUsers]);

  // Clear stale PIC filter when switching sections/years so users are never stranded on an empty table
  useEffect(() => {
    if (picFilter && picFilter !== initialPicFilter && !uniquePics.includes(picFilter)) {
      setPicFilter('');
    }
  }, [picFilter, initialPicFilter, uniquePics]);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupName]: !(prev[groupName] ?? true) }));
  };

  const hasPanelMiProjects = useMemo(
    () =>
      currentSection === 'IMP' ||
      projects.some((p) => classifySheetGroup(p) === 'ADDITIONAL_PANEL_MI'),
    [currentSection, projects]
  );

  useEffect(() => {
    if (sheetGroupFilter === 'ADDITIONAL_PANEL_MI' && !hasPanelMiProjects) {
      setSheetGroupFilter('');
    }
  }, [sheetGroupFilter, hasPanelMiProjects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (statusFilter && getEffectiveProjectStatus(p) !== statusFilter) return false;
      if (picFilter && !extractPICs(p.pic).includes(picFilter)) return false;
      if (kategoriFilter && p.kategori !== kategoriFilter) return false;
      if (sheetGroupFilter && classifySheetGroup(p) !== sheetGroupFilter) return false;
      return true;
    });
  }, [projects, statusFilter, picFilter, kategoriFilter, sheetGroupFilter]);

  useEffect(() => {
    onFilteredProjectsChange?.(filteredProjects);
  }, [filteredProjects, onFilteredProjectsChange]);

  const projectGroups = useMemo(() => {
    const groups = groupProjectsDynamically(filteredProjects);
    if (!sortState) return groups;
    return groups.map((group) => ({
      ...group,
      projects: sortProjects(group.projects, sortState),
    }));
  }, [filteredProjects, sortState]);

  const handleSortColumn = (field: ProjectSortKey) => {
    setSortState((prev) => toggleProjectSort(prev, field));
  };

  const renderSortIcon = (field: ProjectSortKey) => {
    if (sortState?.key !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover/sort:text-slate-500 shrink-0" />;
    }
    return sortState.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#D9232E] shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#D9232E] shrink-0" />
    );
  };

  // Sync selectedProject against allProjects so saving edits never closes the modal unexpectedly when a project leaves an active filter
  useEffect(() => {
    if (selectedProject) {
      const updated = allProjects.find((p) => p.id === selectedProject.id);
      if (updated) {
        setSelectedProject(updated);
      } else {
        setSelectedProject(null);
      }
    }
  }, [allProjects]);

  // Preserved left-edge complexity indicator colors per user preference
  const getCategoryBarColor = (kategori: Project['kategori']) => {
    switch (kategori) {
      case 'Heavy':
        return 'bg-red-500';
      case 'Medium':
        return 'bg-blue-500';
      case 'Easy':
        return 'bg-pink-500';
      default:
        return 'bg-slate-300';
    }
  };

  const getStatusDropdownStyle = (status: Project['status']) => {
    switch (status) {
      case 'Completed':
        return 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100';
      case 'On-Going':
        return 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100';
      case 'Overdue':
        return 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100';
      case 'Hold/Cancel':
        return 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/80';
      default:
        return 'border-slate-200 bg-slate-50 text-slate-700';
    }
  };

  const formatTargetDate = (dateString: string) => {
    if (!dateString) return '—';
    try {
      const clean = dateString.slice(0, 10);
      const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const date = match
        ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
        : new Date(dateString);
      if (Number.isNaN(date.getTime())) return dateString;
      return new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(date);
    } catch {
      return dateString;
    }
  };

  return (
    <div className="flex-1 p-3 md:p-4 flex flex-col min-h-0 w-full bg-[#F8F9FB]">
      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden flex flex-col flex-1 h-full w-full relative">
        {/* Compact ClickUp View Switcher + Primary Actions Bar */}
        <div
          data-tour="tracker-toolbar"
          className="px-3.5 sm:px-4 py-2.5 border-b border-slate-200/80 bg-white flex flex-wrap gap-2 justify-between items-center shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              role="tablist"
              aria-label="Mode tampilan Projects Hub"
              className="flex items-center gap-1 bg-[#F3F4F8] p-0.5 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-white text-[#B91C26] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <LayoutList className="w-3.5 h-3.5" />
                Daftar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'gantt'}
                onClick={() => setViewMode('gantt')}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap cursor-pointer',
                  viewMode === 'gantt'
                    ? 'bg-white text-[#B91C26] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <BarChartHorizontal className="w-3.5 h-3.5" />
                Gantt
              </button>
            </div>

            {dashboardFilter && (
              <div
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border max-w-[200px] sm:max-w-none',
                  dashboardFilter === 'On-Going'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : dashboardFilter === 'Completed'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : dashboardFilter === 'Overdue' ||
                      dashboardFilter === 'Critical Delays' ||
                      dashboardFilter === 'Needs Attention'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : dashboardFilter === 'Hold/Cancel'
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : 'bg-[#FEF2F2] text-[#B91C26] border-amber-200/60'
                )}
              >
                <span className="truncate">
                  Filter:{' '}
                  {dashboardFilter.startsWith('Stage:')
                    ? (() => {
                        const idx = parseInt(dashboardFilter.slice('Stage:'.length), 10);
                        return !Number.isNaN(idx) && SLA_STEPS[idx]
                          ? `Tahap S${idx + 1} (${SLA_STEPS[idx]})`
                          : dashboardFilter;
                      })()
                    : dashboardFilter === 'Missing Review'
                    ? 'Belum Isi Benefit/Sensoric'
                    : dashboardFilter === 'Needs Attention'
                    ? 'Perlu Perhatian Aktif'
                    : dashboardFilter === 'MAIN'
                    ? 'Main Project'
                    : dashboardFilter === 'ADDITIONAL'
                    ? 'Additional Project'
                    : dashboardFilter === 'ADDITIONAL_PANEL_MI'
                    ? 'Additional Panel MI'
                    : dashboardFilter}
                </span>
                {onClearFilter && (
                  <button
                    type="button"
                    aria-label="Clear dashboard filter"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearFilter();
                    }}
                    className={cn(
                      'ml-0.5 p-0.5 rounded focus:outline-none cursor-pointer shrink-0',
                      dashboardFilter === 'On-Going'
                        ? 'hover:bg-amber-200/60'
                        : dashboardFilter === 'Completed'
                        ? 'hover:bg-emerald-200/60'
                        : dashboardFilter === 'Overdue' ||
                          dashboardFilter === 'Critical Delays' ||
                          dashboardFilter === 'Needs Attention'
                        ? 'hover:bg-rose-200/60'
                        : dashboardFilter === 'Hold/Cancel'
                        ? 'hover:bg-slate-200/80'
                        : 'hover:bg-amber-200/60'
                    )}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Compact Legend for Left Complexity Bar */}
            <div className="hidden xl:flex items-center gap-3 text-[11px] text-slate-500 mr-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-3 rounded-xs bg-red-500 inline-block" />
                Heavy
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-3 rounded-xs bg-blue-500 inline-block" />
                Medium
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-3 rounded-xs bg-pink-500 inline-block" />
                Easy
              </span>
            </div>

            {onExport && (
              <ExportDropdown
                label="Export"
                testId="tracker-export-btn"
                isExporting={isExporting}
                items={[
                  {
                    id: 'tracker-excel',
                    label: 'Export Projects (Excel)',
                    description: 'Sesuai filter aktif di tabel',
                    icon: 'excel',
                    onClick: () => onExport('excel'),
                  },
                  {
                    id: 'tracker-pdf',
                    label: 'Export Projects (PDF)',
                    description: 'Ringkasan daftar proyek',
                    icon: 'pdf',
                    onClick: () => onExport('pdf'),
                  },
                ]}
              />
            )}

            {permissions.canImportExcel && onImportExcelProjects && (
              <button
                type="button"
                onClick={() => setIsExcelImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-white border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">Import Excel</span>
                <span className="sm:hidden">Import</span>
              </button>
            )}

            {permissions.canCreateProject && (
              <button
                type="button"
                onClick={() => setIsNewProjectModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 bg-[#D9232E] text-white text-xs font-semibold rounded-lg hover:bg-[#B91C26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Proyek</span>
              </button>
            )}
          </div>
        </div>

        {importNotice && (
          <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-800 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              {importNotice}
            </span>
            <button
              type="button"
              aria-label="Tutup notifikasi import"
              onClick={() => setImportNotice(null)}
              className="p-0.5 rounded hover:bg-emerald-200/60 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {statusFeedback && (
          <div
            role="status"
            data-testid="tracker-status-feedback"
            className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 shrink-0"
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>{statusFeedback.message}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedProject(statusFeedback.project);
                  setStatusFeedback(null);
                }}
                className="px-2.5 py-1 rounded-md bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Buka Detail
              </button>
              <button
                type="button"
                aria-label="Tutup info status"
                onClick={() => setStatusFeedback(null)}
                className="p-0.5 rounded hover:bg-amber-200/60 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Quiet Inline Filter Toolbar (Unified Section Filter for Desktop & Mobile) */}
        <div className="px-3.5 sm:px-4 py-2 border-b border-slate-100 bg-[#FAFAFC] flex flex-wrap gap-2 items-center shrink-0">
          {onSectionChange && accessibleSections.length > 1 && (
            <select
              aria-label="Filter by Section"
              className={cn(
                'px-2.5 py-1.5 border rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] cursor-pointer transition-colors',
                currentSection !== 'All'
                  ? 'border-[#FECACA] text-[#B91C26] bg-[#FEF2F2] font-semibold'
                  : 'border-slate-200/80 text-slate-600 hover:text-slate-900 bg-white'
              )}
              value={currentSection}
              onChange={(e) => onSectionChange(e.target.value as Section)}
            >
              {accessibleSections.map((sec) => (
                <option key={sec} value={sec}>
                  {sec === 'All' ? 'Semua Section' : `Section ${sec}`}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Filter Status"
            className="px-2.5 py-1.5 border border-slate-200/80 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] cursor-pointer"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Semua Status</option>
            <option value="On-Going">On-Going</option>
            <option value="Completed">Completed</option>
            <option value="Overdue">Overdue</option>
            <option value="Hold/Cancel">Hold/Cancel</option>
          </select>
          {currentUser.role !== 'PIC / Staff' && (
            <select
              aria-label="Filter PIC"
              className="px-2.5 py-1.5 border border-slate-200/80 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] cursor-pointer"
              value={picFilter}
              onChange={(e) => setPicFilter(e.target.value)}
            >
              <option value="">Semua PIC</option>
              {uniquePics.map((pic) => (
                <option key={pic} value={pic}>
                  {formatPicFilterOption(pic, teamUsers)}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Filter Kategori"
            className="px-2.5 py-1.5 border border-slate-200/80 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] cursor-pointer"
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
          >
            <option value="">Semua Kategori</option>
            <option value="Heavy">Heavy</option>
            <option value="Medium">Medium</option>
            <option value="Easy">Easy</option>
          </select>
          <select
            aria-label="Filter Kelompok Project"
            data-testid="tracker-sheetgroup-filter"
            className={cn(
              'px-2.5 py-1.5 border rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] cursor-pointer transition-colors',
              sheetGroupFilter
                ? 'border-[#FECACA] text-[#B91C26] bg-[#FEF2F2] font-semibold'
                : 'border-slate-200/80 text-slate-600 hover:text-slate-900 bg-white'
            )}
            value={sheetGroupFilter}
            onChange={(e) => setSheetGroupFilter(e.target.value as '' | ProjectSheetGroup)}
          >
            <option value="">Semua Kelompok</option>
            <option value="MAIN">Main Project</option>
            <option value="ADDITIONAL">Additional Project</option>
            {hasPanelMiProjects && (
              <option value="ADDITIONAL_PANEL_MI">Additional Panel MI</option>
            )}
          </select>
          {(statusFilter || picFilter || kategoriFilter || sheetGroupFilter || searchTerm.trim()) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('');
                setPicFilter('');
                setKategoriFilter('');
                setSheetGroupFilter('');
                onClearSearch?.();
              }}
              className="text-xs font-medium text-[#D9232E] hover:text-[#B91C26] px-2 py-1 cursor-pointer"
            >
              Reset
            </button>
          )}
          <div className="ml-auto flex items-center gap-2.5">
            {sortState && (
              <button
                type="button"
                onClick={() => setSortState(null)}
                className="text-[11px] font-medium text-[#B91C26] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-2 py-0.5 rounded-md transition-colors cursor-pointer"
              >
                Reset Urutan
              </button>
            )}
            <span className="text-xs text-slate-500 tabular-nums">
              {filteredProjects.length} proyek
            </span>
            {viewMode === 'list' && projectGroups.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const allExpanded = projectGroups.every((g) => expandedGroups[g.name] ?? true);
                  const next: Record<string, boolean> = {};
                  projectGroups.forEach((g) => {
                    next[g.name] = !allExpanded;
                  });
                  setExpandedGroups(next);
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {projectGroups.every((g) => expandedGroups[g.name] ?? true)
                  ? 'Tutup Semua'
                  : 'Buka Semua'}
              </button>
            )}
          </div>
        </div>

        {/* Main Content Viewport */}
        <div
          className={cn(
            'flex-1 w-full relative bg-[#F8F9FB] p-3 space-y-3.5',
            viewMode === 'gantt' ? 'flex flex-col min-h-0 overflow-hidden' : 'overflow-auto'
          )}
        >
          {viewMode === 'gantt' ? (
            <GanttChart projects={filteredProjects} onSelectProject={setSelectedProject} />
          ) : (
            <>
              <div className="w-full space-y-4">
                {projectGroups.map((group) => {
                  const isExpanded = expandedGroups[group.name] ?? true;

                  return (
                    <div
                      key={group.name}
                      className="bg-white border border-slate-200/80 rounded-xl flex flex-col w-full overflow-hidden"
                    >
                      {/* ClickUp Group Accordion Header */}
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.name)}
                        aria-expanded={isExpanded}
                        className="flex items-center gap-2.5 px-4 py-3 cursor-pointer hover:bg-slate-50/70 transition-colors bg-white w-full border-b border-slate-100 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <h4 className="font-semibold text-slate-900 text-[13px] tracking-tight">
                          {group.name}
                        </h4>
                        <span className="text-xs font-medium text-slate-400 tabular-nums">
                          · {group.projects.length} Project
                        </span>
                      </button>

                      {/* Responsive Mobile Card List (< md) */}
                      {isExpanded && !isDesktop && (
                        <div className="divide-y divide-slate-100">
                          {group.projects.map((project) => {
                            const { active: activeStepsTotal, completed: completedStepsCount } =
                              getActiveStepCounts(project);
                            const isExtended = isProjectExtended(project);
                            const effectiveStatus = getEffectiveProjectStatus(project);
                            const displayProgress =
                              effectiveStatus === 'Hold/Cancel' ? 100 : project.progress;

                            return (
                              <button
                                key={project.id}
                                type="button"
                                onClick={() => setSelectedProject(project)}
                                className="w-full text-left pl-4 pr-3.5 py-3.5 hover:bg-slate-50/70 active:bg-slate-100/70 transition-colors relative flex flex-col gap-2 cursor-pointer"
                              >
                                <div
                                  title={`Kategori: ${project.kategori}`}
                                  data-complexity={project.kategori}
                                  className={cn(
                                    'absolute left-0 top-0 bottom-0 w-1',
                                    getCategoryBarColor(project.kategori)
                                  )}
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[11px] font-medium text-slate-500">
                                    {project.kodeProject}
                                  </span>
                                  <span
                                    className={cn(
                                      'px-2 py-0.5 rounded-md text-[10.5px] font-semibold border whitespace-nowrap',
                                      getStatusDropdownStyle(effectiveStatus)
                                    )}
                                  >
                                    {effectiveStatus === 'Completed' ? 'Closed' : effectiveStatus}
                                  </span>
                                </div>
                                <div className="text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2">
                                  {project.namaProject}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                  <span className="inline-flex items-center gap-1 min-w-0">
                                    <span className="font-medium text-slate-700">
                                      {project.pic || 'TBD'}
                                    </span>
                                    {(() => {
                                      const firstPic = extractPICs(project.pic)[0];
                                      const member = firstPic
                                        ? getUserByPicKey(firstPic, teamUsers)
                                        : undefined;
                                      if (!member || member.section === 'All') return null;
                                      const isCrossSection = member.section !== project.section;
                                      return (
                                        <span
                                          data-testid={`mobile-pic-section-${project.id}`}
                                          title={
                                            isCrossSection
                                              ? `Lintas section: ${member.fullName} dari ${member.section}`
                                              : `Section asal: ${member.section}`
                                          }
                                          className={cn(
                                            'px-1 py-0 rounded text-[9px] font-semibold border leading-tight shrink-0',
                                            isCrossSection
                                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                                              : 'bg-slate-100 text-slate-500 border-slate-200/70'
                                          )}
                                        >
                                          {member.section}
                                        </span>
                                      );
                                    })()}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-300">
                                    ·
                                  </span>
                                  <span>{project.kategori}</span>
                                  {classifySheetGroup(project) === 'ADDITIONAL_PANEL_MI' && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-300">
                                        ·
                                      </span>
                                      <span className="text-violet-700 font-semibold">Panel MI</span>
                                    </>
                                  )}
                                  {isExtended && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-300">
                                        ·
                                      </span>
                                      <span className="text-amber-600 font-medium">Extend</span>
                                    </>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-3 pt-1 text-[11px] tabular-nums">
                                  <span className="text-slate-500">
                                    Target:{' '}
                                    <span className="font-medium text-slate-700">
                                      {project.targetPenyelesaian
                                        ? formatTargetDate(project.targetPenyelesaian)
                                        : project.targetNote || '—'}
                                    </span>
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-slate-400">
                                      {completedStepsCount}/{activeStepsTotal}
                                    </span>
                                    <div className="w-12 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                      <div
                                        className={cn(
                                          'h-full rounded-full',
                                          effectiveStatus === 'Hold/Cancel'
                                            ? 'bg-slate-400'
                                            : effectiveStatus === 'Overdue'
                                            ? 'bg-rose-500'
                                            : effectiveStatus === 'Completed' ||
                                              project.progress === 100
                                            ? 'bg-emerald-500'
                                            : 'bg-amber-500'
                                        )}
                                        style={{ width: `${displayProgress}%` }}
                                      />
                                    </div>
                                    <span className="font-semibold text-slate-700 min-w-[28px] text-right">
                                      {displayProgress}%
                                    </span>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Desktop Table (>= md) — Compact 9-Column Layout with Lazy Click-to-Edit */}
                      {isExpanded && isDesktop && (
                        <div className="w-full overflow-x-auto">
                          <table className="w-full min-w-[820px] text-xs text-left whitespace-nowrap border-collapse">
                            <thead className="bg-[#FAFAFC] text-slate-500 border-b border-slate-200/75 text-[11px] font-medium">
                              <tr>
                                <th className="pl-2.5 pr-1 py-2 text-center w-[30px] font-medium">No</th>
                                <th
                                  aria-sort={
                                    sortState?.key === 'kodeProject'
                                      ? sortState.direction === 'asc'
                                        ? 'ascending'
                                        : 'descending'
                                      : 'none'
                                  }
                                  className="px-1.5 py-2 w-[82px] font-medium"
                                >
                                  <button
                                    type="button"
                                    data-testid="sort-col-kodeProject"
                                    onClick={() => handleSortColumn('kodeProject')}
                                    className="group/sort inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                                  >
                                    <span>Kode</span>
                                    {renderSortIcon('kodeProject')}
                                  </button>
                                </th>
                                <th
                                  aria-sort={
                                    sortState?.key === 'namaProject'
                                      ? sortState.direction === 'asc'
                                        ? 'ascending'
                                        : 'descending'
                                      : 'none'
                                  }
                                  className="px-1.5 py-2 min-w-[164px] font-medium"
                                >
                                  <button
                                    type="button"
                                    data-testid="sort-col-namaProject"
                                    onClick={() => handleSortColumn('namaProject')}
                                    className="group/sort inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                                  >
                                    <span>Nama Project</span>
                                    {renderSortIcon('namaProject')}
                                  </button>
                                </th>
                                <th className="px-1.5 py-2 w-[72px] font-medium">Request By</th>
                                <th
                                  aria-sort={
                                    sortState?.key === 'pic'
                                      ? sortState.direction === 'asc'
                                        ? 'ascending'
                                        : 'descending'
                                      : 'none'
                                  }
                                  className="px-1.5 py-2 w-[114px] font-medium"
                                >
                                  <button
                                    type="button"
                                    data-testid="sort-col-pic"
                                    onClick={() => handleSortColumn('pic')}
                                    className="group/sort inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                                  >
                                    <span>PIC</span>
                                    {renderSortIcon('pic')}
                                  </button>
                                </th>
                                <th
                                  aria-sort={
                                    sortState?.key === 'targetPenyelesaian'
                                      ? sortState.direction === 'asc'
                                        ? 'ascending'
                                        : 'descending'
                                      : 'none'
                                  }
                                  className="px-1.5 py-2 w-[96px] font-medium"
                                >
                                  <button
                                    type="button"
                                    data-testid="sort-col-targetPenyelesaian"
                                    onClick={() => handleSortColumn('targetPenyelesaian')}
                                    className="group/sort inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                                  >
                                    <span>Target Selesai</span>
                                    {renderSortIcon('targetPenyelesaian')}
                                  </button>
                                </th>
                                <th className="px-1 py-1.5 text-center w-[54px] font-medium whitespace-normal leading-tight">
                                  Progress Selesai
                                </th>
                                <th
                                  aria-sort={
                                    sortState?.key === 'progress'
                                      ? sortState.direction === 'asc'
                                        ? 'ascending'
                                        : 'descending'
                                      : 'none'
                                  }
                                  className="px-1.5 py-2 w-[78px] font-medium"
                                >
                                  <button
                                    type="button"
                                    data-testid="sort-col-progress"
                                    onClick={() => handleSortColumn('progress')}
                                    className="group/sort inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                                  >
                                    <span>Progress</span>
                                    {renderSortIcon('progress')}
                                  </button>
                                </th>
                                <th
                                  aria-sort={
                                    sortState?.key === 'status'
                                      ? sortState.direction === 'asc'
                                        ? 'ascending'
                                        : 'descending'
                                      : 'none'
                                  }
                                  className="pl-1.5 pr-2 py-2 w-[130px] font-medium"
                                >
                                  <button
                                    type="button"
                                    data-testid="sort-col-status"
                                    onClick={() => handleSortColumn('status')}
                                    className="group/sort inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                                  >
                                    <span>Status</span>
                                    {renderSortIcon('status')}
                                  </button>
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {group.projects.map((project, index) => {
                                const pics = extractPICs(project.pic);
                                const { active: activeStepsTotal, completed: completedStepsCount } =
                                  getActiveStepCounts(project);
                                const isExtended = isProjectExtended(project);
                                const effectiveStatus = getEffectiveProjectStatus(project);
                                const isEditingTarget = isInlineCellEditing(
                                  editingCell,
                                  project.id,
                                  'target'
                                );
                                const isEditingStatus = isInlineCellEditing(
                                  editingCell,
                                  project.id,
                                  'status'
                                );

                                return (
                                  <tr
                                    key={project.id}
                                    className="hover:bg-[#F5F6FB] cursor-pointer group bg-white transition-colors"
                                    onClick={() => setSelectedProject(project)}
                                  >
                                    {/* 1. No + Preserved Left Complexity Color Indicator */}
                                    <td className="pl-2.5 pr-1 py-2 text-center text-slate-400 font-medium tabular-nums w-[30px] relative">
                                      <div
                                        title={`Kategori: ${project.kategori}`}
                                        data-complexity={project.kategori}
                                        className={cn(
                                          'absolute left-0 top-0 bottom-0 w-1',
                                          getCategoryBarColor(project.kategori)
                                        )}
                                      />
                                      {index + 1}
                                    </td>

                                    {/* 2. Kode */}
                                    <td className="px-1.5 py-2 font-mono text-[11px] font-medium text-slate-500 whitespace-nowrap">
                                      {project.kodeProject}
                                    </td>

                                    {/* 3. Nama Project */}
                                    <td className="px-1.5 py-2 min-w-[170px] max-w-[340px]">
                                      <div className="flex flex-col gap-0.5 whitespace-normal">
                                        <span className="font-semibold text-[12px] text-slate-800 group-hover:text-[#D9232E] transition-colors leading-snug line-clamp-2">
                                          {project.namaProject}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          {classifySheetGroup(project) === 'ADDITIONAL_PANEL_MI' && (
                                            <span className="inline-block px-1.5 py-0 rounded text-[9.5px] font-semibold bg-violet-50 text-violet-700 border border-violet-200/80">
                                              Additional Panel MI
                                            </span>
                                          )}
                                          {isExtended && (
                                            <span className="text-[10px] font-semibold text-amber-600">
                                              Extend Process
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </td>

                                    {/* 4. Request By */}
                                    <td
                                      title={project.requestBy || 'INTERNAL'}
                                      className="px-1.5 py-2 text-[11px] text-slate-500 max-w-[74px] truncate"
                                    >
                                      {project.requestBy || 'INTERNAL'}
                                    </td>

                                    {/* 5. PIC */}
                                    <td
                                      className="px-1.5 py-2"
                                      title={(() => {
                                        const firstPic = pics[0];
                                        const matched = firstPic
                                          ? getUserByPicKey(firstPic, teamUsers)
                                          : undefined;
                                        if (!matched) return project.pic;
                                        return `${matched.fullName} (${project.pic}) · ${
                                          matched.section === 'All' ? matched.role : matched.section
                                        }`;
                                      })()}
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <div className="flex -space-x-1.5 shrink-0">
                                          {pics.slice(0, 2).map((picName) => {
                                            const matchedMember = getUserByPicKey(
                                              picName,
                                              teamUsers
                                            );
                                            const tooltip = matchedMember
                                              ? `${matchedMember.fullName} (${picName}) · ${
                                                  matchedMember.section === 'All'
                                                    ? matchedMember.role
                                                    : matchedMember.section
                                                }`
                                              : picName;
                                            return (
                                              <span
                                                key={picName}
                                                title={tooltip}
                                                className="w-5 h-5 rounded-full bg-slate-100 border border-white text-slate-700 group-hover:bg-[#FEF2F2] group-hover:text-[#B91C26] text-[9px] font-semibold flex items-center justify-center transition-colors"
                                              >
                                                {getInitialsForPicKey(picName, teamUsers)}
                                              </span>
                                            );
                                          })}
                                        </div>
                                        <div className="flex flex-col min-w-0 leading-tight">
                                          <span className="text-[11px] font-medium text-slate-700 truncate max-w-[74px]">
                                            {project.pic}
                                          </span>
                                          {(() => {
                                            const firstPic = pics[0];
                                            const member = firstPic
                                              ? getUserByPicKey(firstPic, teamUsers)
                                              : undefined;
                                            if (!member || member.section === 'All') return null;
                                            const isCrossSection = member.section !== project.section;
                                            return (
                                              <span
                                                data-testid={`desktop-pic-section-${project.id}`}
                                                className={cn(
                                                  'inline-block self-start px-1 py-0 rounded text-[9px] font-semibold border leading-tight mt-0.5',
                                                  isCrossSection
                                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                    : 'bg-slate-100 text-slate-500 border-slate-200/70'
                                                )}
                                              >
                                                {member.section}
                                              </span>
                                            );
                                          })()}
                                        </div>
                                      </div>
                                    </td>

                                    {/* 6. Target Selesai — Lazy Click-to-Edit */}
                                    <td
                                      className="px-1.5 py-2 text-[11px] text-slate-600 tabular-nums"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {isEditingTarget ? (
                                        <InlineDateEditor
                                          ariaLabel={`Target selesai ${project.kodeProject}`}
                                          value={(project.targetPenyelesaian || '').split('T')[0]}
                                          onCommit={(nextDate) => {
                                            const recalculated = applyTargetDateChange(
                                              project,
                                              nextDate
                                            );
                                            void Promise.resolve(onUpdateProject(recalculated))
                                              .then(() => {
                                                showToast({
                                                  tone: 'success',
                                                  title: 'Target tanggal berhasil diperbarui',
                                                  description: `${project.kodeProject} — ${project.namaProject}`,
                                                });
                                              })
                                              .catch(() => {});
                                          }}
                                          onClose={() => setEditingCell(null)}
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          data-testid={`target-trigger-${project.id}`}
                                          title="Klik untuk ubah target selesai"
                                          aria-label={`Ubah target selesai ${project.kodeProject}`}
                                          onClick={() =>
                                            setEditingCell({
                                              projectId: project.id,
                                              field: 'target',
                                            })
                                          }
                                          className="inline-flex items-center gap-1 cursor-pointer hover:bg-slate-100 hover:text-slate-900 px-1.5 py-0.5 -mx-1 rounded-md transition-colors text-left"
                                        >
                                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                                          <span className="font-medium truncate max-w-[70px]">
                                            {project.targetPenyelesaian
                                              ? formatTargetDate(project.targetPenyelesaian)
                                              : project.targetNote || '—'}
                                          </span>
                                        </button>
                                      )}
                                    </td>

                                    {/* 7. Progress Selesai */}
                                    <td
                                      title={`${completedStepsCount} dari ${activeStepsTotal} tahap selesai`}
                                      className="px-1 py-2 text-center text-[11px] text-slate-600 tabular-nums"
                                    >
                                      <span className="font-semibold text-slate-800">
                                        {completedStepsCount}
                                      </span>
                                      <span className="text-slate-400">/{activeStepsTotal}</span>
                                    </td>

                                    {/* 8. Progress */}
                                    <td className="px-1.5 py-2">
                                      <div className="flex items-center gap-1">
                                        <div className="w-9 h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                                          <div
                                            className={cn(
                                              'h-full rounded-full transition-all',
                                              effectiveStatus === 'Hold/Cancel'
                                                ? 'bg-slate-400'
                                                : effectiveStatus === 'Overdue'
                                                ? 'bg-rose-500'
                                                : effectiveStatus === 'Completed' ||
                                                  project.progress === 100
                                                ? 'bg-emerald-500'
                                                : 'bg-amber-500'
                                            )}
                                            style={{
                                              width: `${
                                                effectiveStatus === 'Hold/Cancel'
                                                  ? 100
                                                  : project.progress
                                              }%`,
                                            }}
                                          />
                                        </div>
                                        <span
                                          className={cn(
                                            'text-[11px] font-semibold tabular-nums min-w-[26px] text-right',
                                            effectiveStatus === 'Hold/Cancel'
                                              ? 'text-slate-500'
                                              : 'text-slate-700'
                                          )}
                                        >
                                          {effectiveStatus === 'Hold/Cancel'
                                            ? 100
                                            : project.progress}
                                          %
                                        </span>
                                      </div>
                                    </td>

                                    {/* 9. Status — Lazy Click-to-Edit */}
                                    <td
                                      className="pl-1.5 pr-2 py-2"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="flex items-center gap-1">
                                        {isEditingStatus ? (
                                          <select
                                            autoFocus
                                            aria-label={`Status ${project.kodeProject}`}
                                            value={effectiveStatus}
                                            onBlur={() => setEditingCell(null)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Escape') {
                                                e.preventDefault();
                                                setEditingCell(null);
                                              }
                                            }}
                                            onChange={async (e) => {
                                              const nextStatus = e.target.value as Status;
                                              setEditingCell(null);
                                              if (nextStatus === effectiveStatus) return;

                                              if (nextStatus === 'Hold/Cancel') {
                                                const ok = await confirm({
                                                  tone: 'warning',
                                                  title: 'Ubah Project ke Hold/Cancel?',
                                                  description:
                                                    'Proyek ini akan ditandai sebagai Hold/Cancel dan dikeluarkan dari perhitungan proyek aktif & KPI. Anda tetap dapat mengaktifkannya kembali nanti.',
                                                  detail: `${project.kodeProject} — ${project.namaProject}`,
                                                  confirmLabel: 'Ya, Ubah ke Hold/Cancel',
                                                  cancelLabel: 'Batal',
                                                });
                                                if (!ok) return;
                                              } else if (
                                                nextStatus === 'Completed' &&
                                                effectiveStatus !== 'Completed'
                                              ) {
                                                const ok = await confirm({
                                                  tone: 'warning',
                                                  title: 'Tandai Project Selesai (Closed)?',
                                                  description:
                                                    'Mengubah status langsung ke Closed akan menandai seluruh tahap SLA aktif menjadi selesai (100%). Pastikan seluruh tahap benar-benar telah selesai.',
                                                  detail: `${project.kodeProject} — ${project.namaProject}`,
                                                  confirmLabel: 'Ya, Tandai Closed',
                                                  cancelLabel: 'Batal',
                                                });
                                                if (!ok) return;
                                              }

                                              const updated = recalculateProjectMetrics(
                                                project,
                                                nextStatus
                                              );
                                              const resultingEffectiveStatus =
                                                getEffectiveProjectStatus(updated);
                                              if (
                                                nextStatus === 'On-Going' &&
                                                resultingEffectiveStatus === 'Overdue'
                                              ) {
                                                setStatusFeedback({
                                                  project,
                                                  message: `${project.kodeProject} tetap berstatus Overdue karena melewati target tanggal atau memiliki delay SLA. Perbarui Target Selesai atau tahap SLA di Detail Project.`,
                                                });
                                                return;
                                              }
                                              setStatusFeedback(null);
                                              void Promise.resolve(onUpdateProject(updated))
                                                .then(() => {
                                                  showToast({
                                                    tone: 'success',
                                                    title: `Status diubah ke ${nextStatus === 'Completed' ? 'Closed' : nextStatus}`,
                                                    description: `${project.kodeProject} — ${project.namaProject}`,
                                                  });
                                                })
                                                .catch(() => {});
                                            }}
                                            className={cn(
                                              'px-1.5 py-1 rounded-md text-[10.5px] font-semibold w-[98px] cursor-pointer border transition-colors focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20',
                                              getStatusDropdownStyle(effectiveStatus)
                                            )}
                                          >
                                            <option value="On-Going">On-Going</option>
                                            <option value="Completed">Closed</option>
                                            <option value="Overdue">Overdue</option>
                                            <option value="Hold/Cancel">Hold/Cancel</option>
                                          </select>
                                        ) : (
                                          <button
                                            type="button"
                                            data-testid={`status-trigger-${project.id}`}
                                            title="Klik untuk ubah status proyek"
                                            aria-label={`Ubah status ${project.kodeProject}`}
                                            onClick={() =>
                                              setEditingCell({
                                                projectId: project.id,
                                                field: 'status',
                                              })
                                            }
                                            className={cn(
                                              'inline-flex items-center justify-between gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold w-[98px] cursor-pointer border transition-colors',
                                              getStatusDropdownStyle(effectiveStatus)
                                            )}
                                          >
                                            <span className="truncate">
                                              {effectiveStatus === 'Completed'
                                                ? 'Closed'
                                                : effectiveStatus}
                                            </span>
                                            <ChevronDown className="w-2.5 h-2.5 opacity-60 shrink-0" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          data-testid={`hold-toggle-${project.id}`}
                                          onClick={async () => {
                                            setEditingCell(null);
                                            const isCurrentlyHold = project.status === 'Hold/Cancel';
                                            const ok = await confirm(
                                              isCurrentlyHold
                                                ? {
                                                    tone: 'primary',
                                                    title: 'Aktifkan Kembali Project?',
                                                    description:
                                                      'Status proyek akan dikembalikan mengikuti progress tahap SLA aktual dan masuk kembali ke perhitungan aktif.',
                                                    detail: `${project.kodeProject} — ${project.namaProject}`,
                                                    confirmLabel: 'Ya, Aktifkan Kembali',
                                                    cancelLabel: 'Batal',
                                                  }
                                                : {
                                                    tone: 'warning',
                                                    title: 'Ubah Project ke Hold/Cancel?',
                                                    description:
                                                      'Proyek ini akan ditandai sebagai Hold/Cancel dan dikeluarkan dari perhitungan proyek aktif & KPI. Anda tetap dapat mengaktifkannya kembali nanti.',
                                                    detail: `${project.kodeProject} — ${project.namaProject}`,
                                                    confirmLabel: 'Ya, Ubah ke Hold/Cancel',
                                                    cancelLabel: 'Batal',
                                                  }
                                            );
                                            if (!ok) return;

                                            const updated = recalculateProjectMetrics(
                                              project,
                                              isCurrentlyHold ? 'Recalculate' : 'Hold/Cancel'
                                            );
                                            void Promise.resolve(onUpdateProject(updated))
                                              .then(() => {
                                                showToast({
                                                  tone: 'success',
                                                  title: isCurrentlyHold
                                                    ? 'Project berhasil diaktifkan kembali'
                                                    : 'Project diubah ke Hold/Cancel',
                                                  description: `${project.kodeProject} — ${project.namaProject}`,
                                                });
                                              })
                                              .catch(() => {});
                                          }}
                                          aria-label={
                                            project.status === 'Hold/Cancel'
                                              ? `Aktifkan kembali ${project.kodeProject}`
                                              : `Hold atau Cancel ${project.kodeProject}`
                                          }
                                          title={
                                            project.status === 'Hold/Cancel'
                                              ? 'Aktifkan kembali (kembalikan ke progress aktual)'
                                              : 'Tandai proyek sebagai Hold/Cancel'
                                          }
                                          className={cn(
                                            'w-6 h-6 inline-flex items-center justify-center rounded-md border transition-colors shrink-0 cursor-pointer',
                                            project.status === 'Hold/Cancel'
                                              ? 'bg-slate-200 border-slate-300 text-slate-700 hover:bg-slate-300'
                                              : 'bg-white border-slate-200 text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                          )}
                                        >
                                          {project.status === 'Hold/Cancel' ? (
                                            <RotateCcw className="w-3 h-3" />
                                          ) : (
                                            <PauseCircle className="w-3 h-3" />
                                          )}
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {filteredProjects.length === 0 && (
                <div className="p-12 text-center bg-white rounded-xl border border-slate-200/80 space-y-3">
                  <p className="text-sm font-semibold text-slate-800">
                    Belum ada proyek pada tampilan ini
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {currentUser.role === 'PIC / Staff'
                      ? `Belum ada proyek terdaftar untuk ${currentUser.fullName} di Section ${currentUser.section} pada periode ini.`
                      : currentUser.role === 'Section Head'
                      ? `Belum ada proyek terdaftar pada Section ${currentUser.section} untuk filter saat ini.`
                      : 'Tidak ada proyek yang sesuai dengan filter saat ini.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {(statusFilter ||
                      picFilter ||
                      kategoriFilter ||
                      sheetGroupFilter ||
                      dashboardFilter ||
                      searchTerm.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('');
                          setPicFilter('');
                          setKategoriFilter('');
                          setSheetGroupFilter('');
                          onClearFilter?.();
                          onClearSearch?.();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Filter
                      </button>
                    )}
                    {permissions.canCreateProject && (
                      <button
                        type="button"
                        onClick={() => setIsNewProjectModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Project Baru
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ProjectModal
        project={selectedProject}
        onClose={() => setSelectedProject(null)}
        onUpdateProject={onUpdateProject}
        onDeleteProject={permissions.canDeleteProject ? onDeleteProject : undefined}
        onValidateDuplicateCode={onValidateDuplicateCode}
        lockedSection={
          !hasAllSectionAccess(currentUser.role) && currentUser.section !== 'All'
            ? currentUser.section
            : undefined
        }
        lockedPicKey={currentUser.role === 'PIC / Staff' ? currentUser.picKey : undefined}
        teamUsers={teamUsers}
      />

      <NewProjectModal
        isOpen={isNewProjectModalOpen}
        onClose={() => setIsNewProjectModalOpen(false)}
        availablePICs={availablePICs}
        allProjects={allProjects}
        onValidateDuplicateCode={onValidateDuplicateCode}
        currentUser={currentUser}
        defaultSection={currentSection}
        teamUsers={teamUsers}
        onSave={async (newProject) => {
          await onAddProject(newProject);
          setIsNewProjectModalOpen(false);
          showToast({
            tone: 'success',
            title: 'Project baru berhasil ditambahkan',
            description: `${newProject.kodeProject} — ${newProject.namaProject}`,
          });
        }}
      />

      {permissions.canImportExcel && onImportExcelProjects && (
        <ExcelImportModal
          isOpen={isExcelImportModalOpen}
          onClose={() => setIsExcelImportModalOpen(false)}
          accessibleSections={accessibleSections}
          currentSection={currentSection}
          selectedYear={selectedYear}
          existingProjects={allProjects}
          canReplaceImport={permissions.canReplaceExcelImport}
          onConfirmImport={async (importedProjects, options) => {
            const res = await onImportExcelProjects(importedProjects, options);
            const ghostNote =
              res.removedGhostCount && res.removedGhostCount > 0
                ? `, ${res.removedGhostCount} duplikat IPP lama diserap otomatis`
                : '';
            const removedNote =
              res.removedCount && res.removedCount > 0
                ? `, ${res.removedCount} proyek lama dihapus`
                : '';
            const slaNote =
              res.slaSyncedCount && res.slaSyncedCount > 0
                ? `, ${res.slaSyncedCount} aktivitas SLA disinkronkan`
                : '';
            const msg = `Section ${options.section} (${options.year}): ${res.added} baru, ${res.updated} diperbarui${removedNote}${ghostNote}${slaNote}.`;
            setImportNotice(`Import Excel berhasil untuk ${msg}`);
            showToast({
              tone: 'success',
              title: 'Import Excel berhasil',
              description: msg,
            });
            return res;
          }}
        />
      )}
    </div>
  );
}
