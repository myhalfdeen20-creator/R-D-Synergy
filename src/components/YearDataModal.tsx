import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  Download,
  FileJson,
  HardDrive,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BackupRestoreOptions,
  EmployeeSupportData,
  Project,
  RestoreMode,
  Role,
  Section,
  YearlyBackupPayload,
  YearStatSummary,
} from '../types';
import {
  CLOUDFLARE_D1_FREE_LIMIT_BYTES,
  countEmployeeYearKPIDocuments,
  countKPIEntriesForYear,
  estimateYearStorageBytes,
  filterProjectsByYear,
  formatBytes,
  getWibTodayISO,
  parseYearlyBackup,
} from '../utils';
import { analyzeBackupRestoreDiff } from '../utils/backupRestoreDiff';
import { getBackupAgeStatus } from '../utils/whatsappReminder';
import { useFeedback } from './FeedbackProvider';

const MAX_BACKUP_JSON_BYTES = 20 * 1024 * 1024;

interface YearDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: Role;
  sectionScope?: Section;
  selectedYear: string;
  availableYears: string[];
  customYears: string[];
  /** Pre-computed per-year summary from Cloudflare D1 `/api/years` */
  yearStats?: Record<string, YearStatSummary>;
  /** Actual Cloudflare D1 database size in bytes (when reported by backend) */
  databaseBytes?: number;
  /** Cloudflare D1 storage limit in bytes (default 500 MB Free plan) */
  storageLimitBytes?: number;
  /** Currently loaded active-year data (fallback for section-scoped users) */
  activeYearProjects: Project[];
  activeYearKPIs: Record<string, EmployeeSupportData>;
  backupHistory: Record<string, string>;
  onSelectYear: (year: string) => void;
  onAddYear: (
    year: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onDeleteYear: (
    year: string
  ) =>
    | Promise<{ removedProjects: number; removedKPIEntries: number }>
    | { removedProjects: number; removedKPIEntries: number };
  onDownloadYearlyJSON: (year: string) => Promise<string> | string;
  onRestoreBackup: (
    payload: YearlyBackupPayload,
    mode: RestoreMode,
    options?: BackupRestoreOptions
  ) => Promise<void> | void;
}

function formatBackupTimestamp(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function YearDataModal({
  isOpen,
  onClose,
  currentRole,
  sectionScope = 'All',
  selectedYear,
  availableYears,
  customYears,
  yearStats: metaYearStats,
  databaseBytes,
  storageLimitBytes,
  activeYearProjects,
  activeYearKPIs,
  backupHistory,
  onSelectYear,
  onAddYear,
  onDeleteYear,
  onDownloadYearlyJSON,
  onRestoreBackup,
}: YearDataModalProps) {
  const { showToast, confirm } = useFeedback();
  const canDeletePopulatedYear = currentRole === 'Manager R&D' || currentRole === 'Admin R&D';
  const isSectionScoped = sectionScope !== 'All';

  const nextSuggestedYear = useMemo(() => {
    const numericYears = availableYears
      .map((y) => parseInt(y, 10))
      .filter((n) => !Number.isNaN(n));
    const maxYr = numericYears.length > 0 ? Math.max(...numericYears) : new Date().getFullYear();
    return String(maxYr + 1);
  }, [availableYears]);

  const [newYearInput, setNewYearInput] = useState(nextSuggestedYear);
  const [yearError, setYearError] = useState('');
  const [yearSuccess, setYearSuccess] = useState('');
  const [isAddingYear, setIsAddingYear] = useState(false);

  const [pendingDeleteYear, setPendingDeleteYear] = useState<string | null>(null);
  const [confirmDeleteInput, setConfirmDeleteInput] = useState('');
  const [isDeletingYear, setIsDeletingYear] = useState(false);

  const [exportTargetYear, setExportTargetYear] = useState<string>(
    selectedYear === 'All' ? availableYears[availableYears.length - 1] || '2026' : selectedYear
  );
  const [exportNotice, setExportNotice] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);

  const [parsedBackup, setParsedBackup] = useState<YearlyBackupPayload | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('sync');
  const [selectedDeleteProjectIds, setSelectedDeleteProjectIds] = useState<Record<string, boolean>>({});
  const [selectedDeleteKpiDocIds, setSelectedDeleteKpiDocIds] = useState<Record<string, boolean>>({});
  const [confirmReplaceBackup, setConfirmReplaceBackup] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [restoreSuccess, setRestoreSuccess] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const deleteConfirmRef = useRef<HTMLDivElement>(null);
  const confirmInputRef = useRef<HTMLInputElement>(null);

  const backupDiff = useMemo(() => {
    if (!parsedBackup) return null;
    return analyzeBackupRestoreDiff(activeYearProjects, activeYearKPIs, parsedBackup);
  }, [parsedBackup, activeYearProjects, activeYearKPIs]);

  const activeDeleteProjectIds = useMemo(() => {
    if (!backupDiff) return [];
    return backupDiff.orphanExistingProjects
      .filter((p) => Boolean(selectedDeleteProjectIds[p.id]))
      .map((p) => p.id);
  }, [backupDiff, selectedDeleteProjectIds]);

  const activeDeleteKpiDocIds = useMemo(() => {
    if (!backupDiff) return [];
    return backupDiff.orphanKpiDocs
      .filter((d) => Boolean(selectedDeleteKpiDocIds[d.docId]))
      .map((d) => d.docId);
  }, [backupDiff, selectedDeleteKpiDocIds]);

  useEffect(() => {
    setSelectedDeleteProjectIds({});
    setSelectedDeleteKpiDocIds({});
    setConfirmReplaceBackup(false);
  }, [parsedBackup, restoreMode]);

  useEffect(() => {
    if (isOpen) {
      setNewYearInput(nextSuggestedYear);
      setYearError('');
      setYearSuccess('');
      setPendingDeleteYear(null);
      setConfirmDeleteInput('');
      setExportNotice('');
      setRestoreError('');
      setRestoreSuccess('');
      setRestoreMode('sync');
      setSelectedDeleteProjectIds({});
      setSelectedDeleteKpiDocIds({});
      setConfirmReplaceBackup(false);
      setExportTargetYear(
        selectedYear === 'All' ? availableYears[availableYears.length - 1] || '2026' : selectedYear
      );
    }
  }, [isOpen, nextSuggestedYear, selectedYear, availableYears]);

  useEffect(() => {
    if (parsedBackup && previewRef.current) {
      previewRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [parsedBackup]);

  useEffect(() => {
    if (pendingDeleteYear && deleteConfirmRef.current) {
      deleteConfirmRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const timer = window.setTimeout(() => {
        confirmInputRef.current?.focus({ preventScroll: true });
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [pendingDeleteYear]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isAddingYear && !isDeletingYear && !isDownloading && !isRestoring) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isAddingYear, isDeletingYear, isDownloading, isRestoring, onClose]);

  // Compute per-year cards from lightweight `meta/years.yearStats` (0 project/KPI collection scans)
  // For section-scoped users, display exact counts on the active year and metadata indicator for other years.
  const yearCards = useMemo(() => {
    return availableYears.map((yr) => {
      const isActiveYear = yr === selectedYear;
      const metaStat = !isSectionScoped ? metaYearStats?.[yr] : undefined;

      let projectCount = 0;
      let kpiEntryCount = 0;
      let kpiDocCount = 0;
      let rawBytes = 0;
      let estimatedBytes = 0;
      let isExact = true;

      if (metaStat) {
        projectCount = metaStat.projectCount;
        kpiEntryCount = metaStat.kpiEntryCount;
        kpiDocCount = metaStat.kpiDocCount;
        rawBytes = metaStat.rawBytes;
        estimatedBytes = metaStat.estimatedD1Bytes ?? metaStat.estimatedFirestoreBytes;
      } else if (isActiveYear) {
        const yrProjs = filterProjectsByYear(activeYearProjects, yr);
        projectCount = yrProjs.length;
        kpiEntryCount = countKPIEntriesForYear(activeYearKPIs, yr);
        kpiDocCount = countEmployeeYearKPIDocuments(activeYearKPIs, yr);
        const bytesInfo = estimateYearStorageBytes(yr, yrProjs, activeYearKPIs);
        rawBytes = bytesInfo.rawBytes;
        estimatedBytes = bytesInfo.estimatedD1Bytes;
      } else {
        isExact = false;
      }

      const isEmpty = isExact && projectCount === 0 && kpiEntryCount === 0;
      const isCustom = customYears.includes(yr);
      const lastBackup = backupHistory[yr];
      const canDelete =
        availableYears.length > 1 &&
        ((isEmpty && isCustom) || (!isEmpty && canDeletePopulatedYear));

      return {
        year: yr,
        projectCount,
        kpiEntryCount,
        kpiDocCount,
        rawBytes,
        estimatedBytes,
        isEmpty,
        isExact,
        lastBackup,
        canDelete,
      };
    });
  }, [
    availableYears,
    selectedYear,
    isSectionScoped,
    metaYearStats,
    activeYearProjects,
    activeYearKPIs,
    customYears,
    backupHistory,
    canDeletePopulatedYear,
  ]);

  const storageEstimate = useMemo(() => {
    let rawBytes = 0;
    let estimatedD1Bytes = 0;
    let projectDocuments = 0;
    let kpiDocuments = 0;

    yearCards.forEach((card) => {
      if (!card.isExact) return;
      rawBytes += card.rawBytes;
      estimatedD1Bytes += card.estimatedBytes;
      projectDocuments += card.projectCount;
      kpiDocuments += card.kpiDocCount;
    });

    const isActualDbBytes =
      !isSectionScoped && typeof databaseBytes === 'number' && databaseBytes > 0;
    const usedBytes = isActualDbBytes ? databaseBytes : estimatedD1Bytes;
    const limitBytes =
      typeof storageLimitBytes === 'number' && storageLimitBytes > 0
        ? storageLimitBytes
        : CLOUDFLARE_D1_FREE_LIMIT_BYTES;
    const percentUsed = limitBytes > 0 ? (usedBytes / limitBytes) * 100 : 0;
    const status: 'safe' | 'warning' | 'critical' =
      percentUsed >= 90 ? 'critical' : percentUsed >= 70 ? 'warning' : 'safe';

    return {
      rawBytes,
      usedBytes,
      isActualDbBytes,
      limitBytes,
      percentUsed,
      totalDocuments: projectDocuments + kpiDocuments,
      projectDocuments,
      kpiDocuments,
      status,
    };
  }, [yearCards, isSectionScoped, databaseBytes, storageLimitBytes]);

  const pendingDeleteStats = useMemo(() => {
    if (!pendingDeleteYear) return null;
    return yearCards.find((y) => y.year === pendingDeleteYear) || null;
  }, [pendingDeleteYear, yearCards]);

  const exportPreview = useMemo(() => {
    const matched = yearCards.find((c) => c.year === exportTargetYear);
    if (!matched || !matched.isExact) return null;
    return {
      projectCount: matched.projectCount,
      kpiMonthEntryCount: matched.kpiEntryCount,
    };
  }, [exportTargetYear, yearCards]);

  const todayISO = getWibTodayISO();
  const activeBackupReminder = useMemo(() => {
    const targetCard =
      yearCards.find((c) => c.year === selectedYear) ||
      yearCards.find((c) => c.year === exportTargetYear);
    if (!targetCard || targetCard.isEmpty) return null;
    const age = getBackupAgeStatus(targetCard.lastBackup, todayISO, 30);
    if (age.status === 'fresh') return null;
    return {
      year: targetCard.year,
      ...age,
    };
  }, [yearCards, selectedYear, exportTargetYear, todayISO]);

  if (!isOpen) return null;

  const statusMeta =
    storageEstimate.status === 'critical'
      ? {
          label: 'Kritis — Segera Arsipkan',
          badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
          barClass: 'bg-rose-500',
        }
      : storageEstimate.status === 'warning'
      ? {
          label: 'Waspada — Mulai Arsipkan',
          badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
          barClass: 'bg-amber-500',
        }
      : {
          label: 'Kapasitas Aman',
          badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          barClass: 'bg-emerald-500',
        };

  const formattedPercent =
    storageEstimate.percentUsed === 0
      ? '0%'
      : storageEstimate.percentUsed < 0.01
      ? '<0.01%'
      : `${storageEstimate.percentUsed.toFixed(2)}%`;

  const remainingBytes = Math.max(0, storageEstimate.limitBytes - storageEstimate.usedBytes);

  const handleAddYearSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingYear) return;
    setYearError('');
    setYearSuccess('');
    setIsAddingYear(true);
    try {
      const result = await onAddYear(newYearInput.trim());
      if (!result.ok) {
        setYearError(result.error || 'Gagal menambahkan tahun.');
        return;
      }
      setYearSuccess(`Tahun ${newYearInput.trim()} berhasil ditambahkan dan dipilih.`);
    } catch (err) {
      setYearError(err instanceof Error ? err.message : 'Gagal menambahkan tahun baru.');
    } finally {
      setIsAddingYear(false);
    }
  };

  const handleRequestDeleteYear = async (yr: string, isEmpty: boolean) => {
    if (isDeletingYear) return;
    setYearError('');
    setYearSuccess('');
    if (isEmpty) {
      setIsDeletingYear(true);
      try {
        await onDeleteYear(yr);
        setYearSuccess(`Tahun kosong ${yr} berhasil dihapus.`);
      } catch (err) {
        setYearError(err instanceof Error ? err.message : `Gagal menghapus tahun ${yr}.`);
      } finally {
        setIsDeletingYear(false);
      }
      return;
    }
    setPendingDeleteYear(yr);
    setConfirmDeleteInput('');
  };

  const handleConfirmDeleteYear = async () => {
    if (isDeletingYear || !pendingDeleteYear || confirmDeleteInput.trim() !== pendingDeleteYear) return;
    const targetYr = pendingDeleteYear;
    setIsDeletingYear(true);
    setYearError('');
    try {
      const { removedProjects, removedKPIEntries } = await onDeleteYear(targetYr);
      setYearSuccess(
        `Tahun ${targetYr} berhasil dihapus (${removedProjects} proyek, ${removedKPIEntries} record KPI).`
      );
      setPendingDeleteYear(null);
      setConfirmDeleteInput('');
    } catch (err) {
      setYearError(err instanceof Error ? err.message : `Gagal menghapus data tahun ${targetYr}.`);
    } finally {
      setIsDeletingYear(false);
    }
  };

  const handleDownloadClick = async (targetYr: string = exportTargetYear) => {
    if (isDownloading) return;
    setIsDownloading(true);
    setYearError('');
    try {
      const filename = await onDownloadYearlyJSON(targetYr);
      setExportNotice(`File ${filename} berhasil diunduh.`);
    } catch (err) {
      setYearError(err instanceof Error ? err.message : `Gagal mengunduh backup tahun ${targetYr}.`);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError('');
    setRestoreSuccess('');
    setParsedBackup(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFileName('');
      return;
    }
    if (file.size > MAX_BACKUP_JSON_BYTES) {
      setRestoreError('Ukuran file backup JSON melebihi batas aman 20 MB.');
      setSelectedFileName('');
      return;
    }
    setSelectedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseYearlyBackup(text);
      if ('error' in result) {
        setRestoreError(result.error);
        return;
      }
      setParsedBackup(result.data);
    };
    reader.onerror = () => {
      setRestoreError('Gagal membaca file JSON yang dipilih.');
    };
    reader.readAsText(file);
  };

  const handleApplyRestore = async () => {
    if (!parsedBackup || isRestoring) return;
    if (restoreMode === 'replace' && !confirmReplaceBackup) return;
    const backupToApply = parsedBackup;
    if (restoreMode === 'replace') {
      const ok = await confirm({
        tone: 'danger',
        title: `Reset Total Data Tahun ${backupToApply.year}?`,
        description:
          'Mode Reset Total (Ubah Semua) akan menimpa seluruh proyek dan data KPI tahun tersebut dengan isi file backup JSON.',
        detail: `${backupToApply.summary.projectCount} proyek · ${backupToApply.summary.kpiMonthEntryCount} record KPI`,
        confirmLabel: 'Ya, Reset & Pulihkan',
        cancelLabel: 'Batal',
      });
      if (!ok) return;
    }
    setIsRestoring(true);
    setRestoreError('');
    try {
      const restoreOptions: BackupRestoreOptions | undefined =
        restoreMode === 'sync'
          ? {
              deleteProjectIds: activeDeleteProjectIds,
              deleteKpiDocIds: activeDeleteKpiDocIds,
              linkToExistingMap: backupDiff?.defaultLinkMap,
            }
          : restoreMode === 'merge' && backupDiff && Object.keys(backupDiff.defaultLinkMap).length > 0
          ? {
              linkToExistingMap: backupDiff.defaultLinkMap,
            }
          : undefined;
      await onRestoreBackup(backupToApply, restoreMode, restoreOptions);
      const removedSummary =
        restoreMode === 'sync' && (activeDeleteProjectIds.length > 0 || activeDeleteKpiDocIds.length > 0)
          ? `, ${activeDeleteProjectIds.length} proyek & ${activeDeleteKpiDocIds.length} KPI lama dihapus`
          : '';
      const msg = `Data tahun ${backupToApply.year} berhasil dipulihkan (${backupToApply.summary.projectCount} proyek, ${backupToApply.summary.kpiMonthEntryCount} record KPI${removedSummary}).`;
      setRestoreSuccess(msg);
      showToast({
        tone: 'success',
        title: 'Restore backup JSON berhasil',
        description: msg,
      });
      setParsedBackup(null);
      setSelectedFileName('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Gagal memulihkan data backup JSON. Silakan coba lagi.'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="year-data-modal-title"
    >
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between bg-[#FBFBFD] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#B91C26] flex items-center justify-center">
              <Archive className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="year-data-modal-title"
                className="text-base font-bold text-slate-900 tracking-tight"
              >
                Arsip &amp; Manajemen Tahun
              </h2>
              <p className="text-xs text-slate-500">
                Kelola periode tahun kerja, kapasitas arsip data, serta backup &amp; restore JSON.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal manajemen tahun"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {isSectionScoped && (
            <div
              data-testid="year-modal-scope-notice"
              className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800"
            >
              <strong>Scope Section {sectionScope}:</strong> Arsip JSON dan ringkasan data hanya
              mencakup proyek dan KPI milik Section {sectionScope}.
            </div>
          )}

          {/* Section 0: Ringkasan Kapasitas Data */}
          <section
            data-testid="storage-estimate-card"
            className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#D9232E] shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    Kapasitas Penyimpanan Cloudflare D1
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isSectionScoped
                      ? `Ringkasan data aktif Tahun ${selectedYear} (Section ${sectionScope}) · Database Cloudflare D1`
                      : 'Database Cloudflare D1 (batas 500 MB / database) · Proyek & KPI seluruh periode'}
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-slate-800 tabular-nums">
                  {storageEstimate.isActualDbBytes ? '' : '~'}
                  {formatBytes(storageEstimate.usedBytes)}{' '}
                  <span className="font-normal text-slate-500">
                    dari {formatBytes(storageEstimate.limitBytes)} ({formattedPercent})
                  </span>
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Sisa: {storageEstimate.isActualDbBytes ? '' : '~'}
                  {formatBytes(remainingBytes)}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${statusMeta.barClass}`}
                  style={{
                    width: `${
                      storageEstimate.usedBytes > 0
                        ? Math.max(1.5, Math.min(100, storageEstimate.percentUsed))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">Ukuran Data</p>
                <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                  {formatBytes(storageEstimate.rawBytes)}
                </p>
              </div>
              <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">Total Baris D1</p>
                <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                  {storageEstimate.totalDocuments}{' '}
                  <span className="text-[11px] font-normal text-slate-500">baris</span>
                </p>
              </div>
              <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">Rincian</p>
                <p className="font-semibold text-slate-800 mt-0.5 truncate tabular-nums">
                  {storageEstimate.projectDocuments} Proyek · {storageEstimate.kpiDocuments} KPI
                </p>
              </div>
            </div>
          </section>

          {/* Section 1: Manajemen Tahun */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#D9232E]" />
                <h3 className="text-sm font-bold text-slate-800">Periode Tahun Tersimpan</h3>
              </div>
              {!canDeletePopulatedYear && (
                <span className="text-[11px] text-slate-400">
                  Hapus tahun berisi data khusus Manager R&amp;D atau Admin R&amp;D
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {yearCards.map(
                ({
                  year,
                  projectCount,
                  kpiEntryCount,
                  isEmpty,
                  isExact,
                  estimatedBytes,
                  lastBackup,
                  canDelete,
                }) => {
                  const isActive = selectedYear === year;
                  const isPendingDelete = pendingDeleteYear === year;
                  const formattedBackup = formatBackupTimestamp(lastBackup);
                  const backupAge = getBackupAgeStatus(lastBackup, todayISO, 30);
                  return (
                    <div
                      key={year}
                      data-testid={`year-card-${year}`}
                      className={`flex items-start justify-between gap-2 px-3.5 py-3 rounded-lg border transition-all ${
                        isPendingDelete
                          ? 'bg-rose-50/70 border-rose-400 ring-2 ring-rose-200'
                          : isActive
                          ? 'bg-[#FEF2F2]/70 border-[#D9232E]/40'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-800 tabular-nums">
                            Tahun {year}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#D9232E] text-white">
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                          {isExact ? (
                            <>
                              {projectCount} Proyek · {kpiEntryCount} KPI ·{' '}
                              <span className="font-semibold text-slate-700">
                                ~{formatBytes(estimatedBytes)}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-500">Pilih tahun untuk lihat rincian</span>
                          )}
                        </p>
                        <p className="text-[10px] mt-1">
                          {formattedBackup ? (
                            backupAge.status === 'stale' ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                <AlertTriangle className="w-3 h-3" /> Backup: {formattedBackup} ({backupAge.daysSince} hari lalu)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <CheckCircle2 className="w-3 h-3" /> Backup terakhir: {formattedBackup}
                              </span>
                            )
                          ) : isEmpty ? (
                            <span className="text-slate-400">Periode kosong</span>
                          ) : (
                            <span className="text-amber-700 font-medium">
                              Belum di-backup JSON
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => onSelectYear(year)}
                            className="px-2.5 py-1 text-xs font-semibold text-[#B91C26] bg-white border border-amber-200 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                          >
                            Pilih
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteYear(year, isEmpty)}
                            aria-label={`Hapus tahun ${year}`}
                            title={
                              isEmpty
                                ? `Hapus tahun kosong ${year}`
                                : `Hapus seluruh data tahun ${year}`
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            {/* 2-Step Safe Delete Confirmation Panel */}
            {pendingDeleteStats && (
              <div
                ref={deleteConfirmRef}
                data-testid="delete-year-confirm"
                className="rounded-xl border-2 border-rose-300 bg-rose-50/90 p-4 space-y-3 shadow-sm"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-bold text-rose-900">
                      Konfirmasi Hapus Data Tahun {pendingDeleteStats.year}
                    </h4>
                    <p className="text-xs text-rose-800 mt-1">
                      Tindakan ini akan menghapus permanen{' '}
                      <strong>{pendingDeleteStats.projectCount} proyek</strong> dan{' '}
                      <strong>{pendingDeleteStats.kpiEntryCount} record KPI</strong> (~
                      {formatBytes(pendingDeleteStats.estimatedBytes)}) pada tahun{' '}
                      <strong>{pendingDeleteStats.year}</strong>. Data tahun lain tidak terpengaruh.
                    </p>
                  </div>
                </div>

                {!pendingDeleteStats.lastBackup && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-amber-200 rounded-lg px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      Tahun {pendingDeleteStats.year} belum di-backup ke JSON. Disarankan backup
                      dulu.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownloadClick(pendingDeleteStats.year)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#D9232E] hover:bg-[#B91C26] text-white text-[11px] font-semibold rounded-md transition-colors cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Simpan JSON Dulu
                    </button>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label htmlFor="confirm-delete-year-input" className="sr-only">
                    Ketik tahun untuk konfirmasi hapus
                  </label>
                  <input
                    ref={confirmInputRef}
                    id="confirm-delete-year-input"
                    type="text"
                    inputMode="numeric"
                    value={confirmDeleteInput}
                    onChange={(e) => setConfirmDeleteInput(e.target.value)}
                    placeholder={`Ketik ${pendingDeleteStats.year} untuk konfirmasi...`}
                    className="flex-1 px-3 py-1.5 border border-rose-300 bg-white rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDeleteYear(null);
                        setConfirmDeleteInput('');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingYear || confirmDeleteInput.trim() !== pendingDeleteStats.year}
                      onClick={handleConfirmDeleteYear}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                    >
                      {isDeletingYear
                        ? 'Menghapus...'
                        : `Hapus Permanen Tahun ${pendingDeleteStats.year}`}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {canDeletePopulatedYear ? (
              <form onSubmit={handleAddYearSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
                <div className="flex-1">
                  <label htmlFor="add-year-input" className="sr-only">
                    Tambah Tahun Baru (4 digit)
                  </label>
                  <input
                    id="add-year-input"
                    type="number"
                    min={2020}
                    max={2100}
                    step={1}
                    value={newYearInput}
                    onChange={(e) => {
                      setNewYearInput(e.target.value);
                      setYearError('');
                      setYearSuccess('');
                    }}
                    placeholder="Contoh: 2028"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20 focus:border-[#D9232E]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isAddingYear}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> {isAddingYear ? 'Menyimpan...' : 'Tambah Tahun'}
                </button>
              </form>
            ) : (
              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                Penambahan dan penghapusan tahun hanya dapat dilakukan oleh{' '}
                <strong>Manager R&amp;D</strong> atau <strong>Admin R&amp;D</strong>.
              </p>
            )}

            {yearError && (
              <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{yearError}</span>
              </div>
            )}
            {yearSuccess && (
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{yearSuccess}</span>
              </div>
            )}
          </section>

          <hr className="border-slate-100" />

          {/* Section 2: Save Data JSON per Tahun */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-800">Simpan Backup JSON per Tahun</h3>
            </div>
            {activeBackupReminder && (
              <div
                data-testid="backup-stale-reminder"
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span className="leading-snug">
                    <strong>Pengingat Backup Berkala:</strong> Tahun{' '}
                    <strong>{activeBackupReminder.year}</strong>{' '}
                    {activeBackupReminder.status === 'never'
                      ? 'belum pernah di-backup ke JSON.'
                      : `terakhir di-backup ${activeBackupReminder.daysSince} hari lalu (> 30 hari).`}{' '}
                    Simpan salinan JSON sebagai arsip aman.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => handleDownloadClick(activeBackupReminder.year)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-[11px] font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Simpan Backup Sekarang
                </button>
              </div>
            )}
            <p className="text-xs text-slate-500">
              Unduh arsip lengkap (daftar proyek + Support Data KPI) khusus untuk tahun yang dipilih
              sebagai file JSON.
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div>
                  <label
                    htmlFor="export-json-year"
                    className="block text-[11px] font-medium text-slate-500 mb-1"
                  >
                    Pilih Tahun Backup
                  </label>
                  <select
                    id="export-json-year"
                    aria-label="Pilih Tahun Backup JSON"
                    value={exportTargetYear}
                    onChange={(e) => {
                      setExportTargetYear(e.target.value);
                      setExportNotice('');
                    }}
                    className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-xs text-slate-600 sm:border-l sm:border-slate-200 sm:pl-3">
                  <p className="font-semibold text-slate-800 tabular-nums">
                    {exportPreview
                      ? `${exportPreview.projectCount} Proyek · ${exportPreview.kpiMonthEntryCount} Record KPI`
                      : `Arsip Tahun ${exportTargetYear} (diambil saat unduh)`}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    File: RD_Synergy_{exportTargetYear}
                    {isSectionScoped ? `_${sectionScope}` : ''}_Backup.json
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isDownloading}
                onClick={() => handleDownloadClick(exportTargetYear)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />{' '}
                {isDownloading ? 'Menyiapkan...' : 'Simpan JSON'}
              </button>
            </div>

            {exportNotice && (
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{exportNotice}</span>
              </div>
            )}
          </section>

          <hr className="border-slate-100" />

          {/* Section 3: Import / Restore JSON per Tahun */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-800">Restore / Import JSON per Tahun</h3>
            </div>
            <p className="text-xs text-slate-500">
              Muat kembali file backup JSON dengan aman. Mode <strong>Sinkronkan &amp; Analisa</strong>{' '}
              mendeteksi duplikat dan tidak menghapus data lama sebelum Anda memilihnya secara eksplisit.
            </p>

            <div className="space-y-3">
              {!canDeletePopulatedYear ? (
                <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                  Fitur Restore / Import JSON hanya tersedia untuk <strong>Manager R&amp;D</strong>{' '}
                  atau <strong>Admin R&amp;D</strong> agar data seluruh section tetap terjaga.
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <label
                    htmlFor="restore-json-input"
                    className="flex-1 flex items-center justify-between px-3 py-2 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100/70 cursor-pointer text-xs text-slate-600 transition-colors"
                  >
                    <span className="truncate">
                      {selectedFileName || 'Pilih file backup (.json)...'}
                    </span>
                    <span className="px-2 py-0.5 bg-white border border-slate-200 rounded text-[11px] font-semibold text-slate-700 ml-2 shrink-0">
                      Browse
                    </span>
                    <input
                      ref={fileInputRef}
                      id="restore-json-input"
                      aria-label="Pilih file backup JSON"
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}

              {restoreError && (
                <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{restoreError}</span>
                </div>
              )}

              {parsedBackup && (
                <div
                  ref={previewRef}
                  data-testid="restore-preview"
                  className="bg-amber-50/70 border border-amber-200 rounded-lg p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Preview Backup: Tahun {parsedBackup.year}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                        {parsedBackup.summary.projectCount} Proyek ·{' '}
                        {parsedBackup.summary.kpiMonthEntryCount} Record KPI (
                        {parsedBackup.summary.kpiEmployeeCount} PIC)
                      </p>
                    </div>
                    <span className="text-[10px] font-medium text-slate-500">
                      Diekspor: {new Date(parsedBackup.exportedAt).toLocaleString('id-ID')}
                    </span>
                  </div>

                  {/* Diff Analysis Summary */}
                  {backupDiff && (
                    <div
                      data-testid="restore-diff-summary"
                      className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]"
                    >
                      <div className="bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
                        <div className="text-slate-500">Update Cocok</div>
                        <div className="font-bold text-slate-800 tabular-nums">
                          {backupDiff.matchedByIdProjects.length} proyek
                        </div>
                      </div>
                      <div className="bg-white border border-emerald-200 rounded-md px-2.5 py-1.5">
                        <div className="text-emerald-700">Duplikat Kode Digabung</div>
                        <div className="font-bold text-emerald-800 tabular-nums">
                          {backupDiff.duplicateCodeMatches.length} proyek
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
                        <div className="text-slate-500">Proyek Baru</div>
                        <div className="font-bold text-slate-800 tabular-nums">
                          {backupDiff.newProjects.length} proyek
                        </div>
                      </div>
                      <div className="bg-white border border-amber-200 rounded-md px-2.5 py-1.5">
                        <div className="text-amber-800">Hanya Ada di DB Saat Ini</div>
                        <div className="font-bold text-amber-900 tabular-nums">
                          {backupDiff.orphanExistingProjects.length} proyek ·{' '}
                          {backupDiff.orphanKpiDocs.length} KPI
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs">
                    <label className="flex items-start gap-2 cursor-pointer text-slate-800">
                      <input
                        type="radio"
                        name="restore-mode"
                        value="sync"
                        checked={restoreMode === 'sync'}
                        onChange={() => setRestoreMode('sync')}
                        className="mt-0.5 text-[#D9232E] focus:ring-[#D9232E]"
                      />
                      <span>
                        <strong>Sinkronkan &amp; Analisa (Rekomendasi)</strong> — gabungkan
                        duplikat kode secara otomatis, dan pilih manual data lama yang ingin dihapus.
                      </span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer text-slate-700">
                      <input
                        type="radio"
                        name="restore-mode"
                        value="merge"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                        className="mt-0.5 text-[#D9232E] focus:ring-[#D9232E]"
                      />
                      <span>
                        <strong>Gabungkan Saja (Merge)</strong> — tambah &amp; perbarui tanpa
                        menghapus data lama.
                      </span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer text-rose-800">
                      <input
                        type="radio"
                        name="restore-mode"
                        value="replace"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                        className="mt-0.5 text-[#D9232E] focus:ring-[#D9232E]"
                      />
                      <span>
                        <strong>Reset Total (Ubah Semua Tahun {parsedBackup.year})</strong> — ganti
                        penuh seluruh proyek &amp; KPI tahun tersebut sesuai isi file backup.
                      </span>
                    </label>
                  </div>

                  {/* Selective orphan deletion review in Sync mode */}
                  {restoreMode === 'sync' &&
                    backupDiff &&
                    (backupDiff.orphanExistingProjects.length > 0 ||
                      backupDiff.orphanKpiDocs.length > 0) && (
                      <div
                        data-testid="restore-sync-orphan-list"
                        className="rounded-lg border border-amber-300/80 bg-white overflow-hidden"
                      >
                        <div className="px-3 py-2 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-800">
                            Data lama di database yang tidak ada di file backup (default dipertahankan):
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextProj: Record<string, boolean> = {};
                                backupDiff.orphanExistingProjects.forEach((p) => {
                                  nextProj[p.id] = true;
                                });
                                const nextKpi: Record<string, boolean> = {};
                                backupDiff.orphanKpiDocs.forEach((d) => {
                                  nextKpi[d.docId] = true;
                                });
                                setSelectedDeleteProjectIds(nextProj);
                                setSelectedDeleteKpiDocIds(nextKpi);
                              }}
                              className="px-2 py-0.5 rounded border border-amber-300 bg-white hover:bg-amber-50 font-semibold text-amber-900"
                            >
                              Pilih Semua
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDeleteProjectIds({});
                                setSelectedDeleteKpiDocIds({});
                              }}
                              className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-600"
                            >
                              Batal Semua
                            </button>
                          </div>
                        </div>
                        <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-[11px]">
                          {backupDiff.orphanExistingProjects.map((proj) => {
                            const checked = Boolean(selectedDeleteProjectIds[proj.id]);
                            return (
                              <label
                                key={`orphan-proj-${proj.id}`}
                                className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) =>
                                      setSelectedDeleteProjectIds((prev) => ({
                                        ...prev,
                                        [proj.id]: e.target.checked,
                                      }))
                                    }
                                    className="rounded border-slate-300 text-[#D9232E]"
                                  />
                                  <span className="font-mono font-semibold text-slate-700 shrink-0">
                                    {proj.kodeProject}
                                  </span>
                                  <span className="text-slate-700 truncate">{proj.namaProject}</span>
                                </div>
                                <span
                                  className={
                                    checked
                                      ? 'font-semibold text-rose-700 shrink-0'
                                      : 'font-semibold text-emerald-700 shrink-0'
                                  }
                                >
                                  {checked ? 'Hapus' : 'Simpan'}
                                </span>
                              </label>
                            );
                          })}
                          {backupDiff.orphanKpiDocs.map((doc) => {
                            const checked = Boolean(selectedDeleteKpiDocIds[doc.docId]);
                            return (
                              <label
                                key={`orphan-kpi-${doc.docId}`}
                                className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) =>
                                      setSelectedDeleteKpiDocIds((prev) => ({
                                        ...prev,
                                        [doc.docId]: e.target.checked,
                                      }))
                                    }
                                    className="rounded border-slate-300 text-[#D9232E]"
                                  />
                                  <span className="font-semibold text-slate-800">
                                    KPI {doc.picKey} ({doc.year})
                                  </span>
                                  <span className="text-slate-500">
                                    · {doc.monthCount} bulan tersimpan
                                  </span>
                                </div>
                                <span
                                  className={
                                    checked
                                      ? 'font-semibold text-rose-700 shrink-0'
                                      : 'font-semibold text-emerald-700 shrink-0'
                                  }
                                >
                                  {checked ? 'Hapus' : 'Simpan'}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* Explicit confirmation checkbox in Reset Total mode */}
                  {restoreMode === 'replace' && (
                    <label className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmReplaceBackup}
                        onChange={(e) => setConfirmReplaceBackup(e.target.checked)}
                        className="mt-0.5 rounded border-rose-300 text-[#D9232E] focus:ring-[#D9232E]"
                      />
                      <span>
                        Saya memahami seluruh proyek dan KPI Tahun {parsedBackup.year} yang tidak
                        tercantum di file backup ini akan diganti penuh.
                      </span>
                    </label>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setParsedBackup(null);
                        setSelectedFileName('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={isRestoring || (restoreMode === 'replace' && !confirmReplaceBackup)}
                      onClick={handleApplyRestore}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                    >
                      {isRestoring
                        ? 'Memulihkan...'
                        : restoreMode === 'replace'
                        ? 'Reset Total & Pulihkan'
                        : restoreMode === 'sync'
                        ? activeDeleteProjectIds.length + activeDeleteKpiDocIds.length > 0
                          ? `Sinkronkan & Hapus ${activeDeleteProjectIds.length + activeDeleteKpiDocIds.length}`
                          : 'Terapkan Sinkronisasi'
                        : 'Gabungkan Backup'}
                    </button>
                  </div>
                </div>
              )}

              {restoreSuccess && (
                <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{restoreSuccess}</span>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/70 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
