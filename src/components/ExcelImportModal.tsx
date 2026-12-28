import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  STALE_CHUNK_USER_MESSAGE,
  isDynamicImportError,
  recoverFromStaleChunk,
} from '../utils/chunkRecovery';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Info,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import { ImportedSlaEntry, Project, Section, WorkSection } from '../types';
import { WORK_SECTIONS } from '../auth/users';
import {
  ExcelImportMode,
  ExcelImportOptions,
  ExcelImportResult,
} from '../excelImport';
import { cn } from '../utils';
import {
  previewHubReplaceImpact,
  reconcileHubExcelImport,
} from '../utils/hubImportReconcile';
import { useFeedback } from './FeedbackProvider';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  accessibleSections: Section[];
  currentSection: Section;
  selectedYear: string;
  existingProjects?: Project[];
  canReplaceImport?: boolean;
  onConfirmImport: (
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
}

const MAX_EXCEL_FILE_BYTES = 15 * 1024 * 1024;

export function ExcelImportModal({
  isOpen,
  onClose,
  accessibleSections,
  currentSection,
  selectedYear,
  existingProjects = [],
  canReplaceImport = true,
  onConfirmImport,
}: ExcelImportModalProps) {
  const { confirm } = useFeedback();
  const allowedWorkSections: WorkSection[] = accessibleSections.includes('All')
    ? WORK_SECTIONS
    : (accessibleSections.filter((s): s is WorkSection => s !== 'All') as WorkSection[]);

  const defaultWorkSection: WorkSection =
    currentSection !== 'All' && allowedWorkSections.includes(currentSection)
      ? currentSection
      : allowedWorkSections[0] || 'MTPP';

  const [targetSection, setTargetSection] = useState<WorkSection>(defaultWorkSection);
  const [defaultYear, setDefaultYear] = useState<string>(
    /^\d{4}$/.test(selectedYear) ? selectedYear : String(new Date().getFullYear())
  );
  const [importMode, setImportMode] = useState<ExcelImportMode>('merge');
  const [normalizeCodePrefix, setNormalizeCodePrefix] = useState(true);
  const [treatHoldNotesAsHold, setTreatHoldNotesAsHold] = useState(true);
  const [fillCompletedActualDates, setFillCompletedActualDates] = useState(true);
  const [fixObviousYearTypos, setFixObviousYearTypos] = useState(false);
  const [confirmResetDeletion, setConfirmResetDeletion] = useState(false);

  const [fileName, setFileName] = useState('');
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [syncSlaTab, setSyncSlaTab] = useState(true);
  const [parseError, setParseError] = useState('');
  const [preview, setPreview] = useState<ExcelImportResult | null>(null);
  const [linkToExistingMap, setLinkToExistingMap] = useState<Record<string, string>>({});
  const [selectedDeleteIds, setSelectedDeleteIds] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const userPickedSectionRef = useRef(false);
  const userPickedYearRef = useRef(false);
  const autoDetectedFileRef = useRef<ArrayBuffer | null>(null);

  const effectiveImportMode: ExcelImportMode = canReplaceImport ? importMode : 'merge';

  const hubReconcile = useMemo(() => {
    if (!preview || preview.projects.length === 0) return null;
    return reconcileHubExcelImport(existingProjects, preview.projects, {
      section: targetSection,
      year: defaultYear,
    });
  }, [preview, existingProjects, targetSection, defaultYear]);

  const replaceImpact = useMemo(() => {
    if (
      !preview ||
      preview.projects.length === 0 ||
      (effectiveImportMode !== 'replace' && effectiveImportMode !== 'sync')
    ) {
      return null;
    }
    return previewHubReplaceImpact(existingProjects, preview.projects, {
      section: targetSection,
      year: defaultYear,
    });
  }, [preview, existingProjects, targetSection, defaultYear, effectiveImportMode]);

  const syncOrphanProjects = useMemo(() => {
    if (effectiveImportMode !== 'sync' || !replaceImpact) return [];
    const linkedExistingIds = new Set(Object.values(linkToExistingMap).filter(Boolean));
    return replaceImpact.willDeleteProjects.filter((p) => !linkedExistingIds.has(p.id));
  }, [effectiveImportMode, replaceImpact, linkToExistingMap]);

  const activeDeleteIds = useMemo(
    () =>
      syncOrphanProjects
        .filter((p) => Boolean(selectedDeleteIds[p.id]))
        .map((p) => p.id),
    [syncOrphanProjects, selectedDeleteIds]
  );

  useEffect(() => {
    setConfirmResetDeletion(false);
    setSelectedDeleteIds({});
  }, [effectiveImportMode, preview, targetSection, defaultYear]);

  useEffect(() => {
    if (!canReplaceImport && (importMode === 'replace' || importMode === 'sync')) {
      setImportMode('merge');
    }
  }, [canReplaceImport, importMode]);

  // Auto-seed high-confidence duplicate links so -AUTO- or slightly renamed rows merge cleanly instead of creating duplicates
  useEffect(() => {
    if (!hubReconcile) {
      setLinkToExistingMap({});
      return;
    }
    const nextLinks: Record<string, string> = {};
    hubReconcile.items.forEach((item) => {
      if (item.kind === 'potential-duplicate' && item.suggestedLinkHubId) {
        nextLinks[item.incomingId] = item.suggestedLinkHubId;
      }
    });
    setLinkToExistingMap(nextLinks);
  }, [hubReconcile]);

  useEffect(() => {
    if (isOpen) {
      userPickedSectionRef.current = false;
      userPickedYearRef.current = false;
      autoDetectedFileRef.current = null;
      setImportMode(canReplaceImport ? 'sync' : 'merge');
      setConfirmResetDeletion(false);
      setSelectedDeleteIds({});
      setSyncSlaTab(true);
      setTargetSection(defaultWorkSection);
      setDefaultYear(/^\d{4}$/.test(selectedYear) ? selectedYear : String(new Date().getFullYear()));
      setParseError('');
    } else {
      userPickedSectionRef.current = false;
      userPickedYearRef.current = false;
      autoDetectedFileRef.current = null;
      setFileName('');
      setFileBuffer(null);
      setPreview(null);
      setLinkToExistingMap({});
      setSelectedDeleteIds({});
      setConfirmResetDeletion(false);
      setParseError('');
      setIsDragging(false);
    }
  }, [isOpen, defaultWorkSection, selectedYear, canReplaceImport]);

  // Re-parse automatically whenever options change on an already uploaded file
  useEffect(() => {
    if (!fileBuffer || !isOpen) return;
    let cancelled = false;
    setIsParsing(true);
    setParseError('');

    const options: ExcelImportOptions = {
      targetSection,
      defaultYear,
      normalizeCodePrefix,
      treatHoldNotesAsHold,
      fillCompletedActualDates,
      fixObviousYearTypos,
    };

    import('../excelImport')
      .then((mod) => mod.parseExcelWorkbook(fileBuffer, options))
      .then((res) => {
        if (cancelled) return;
        if (res.ok === true) {
          if (autoDetectedFileRef.current !== fileBuffer) {
            autoDetectedFileRef.current = fileBuffer;
            const haystacks = [...res.sheetNames, fileName];
            let nextDetectedSection: WorkSection | null = null;
            let nextDetectedYear: string | null = null;

            if (currentSection === 'All' && !userPickedSectionRef.current) {
              const foundSections = new Set<WorkSection>();
              for (const text of haystacks) {
                const matches = text.toUpperCase().match(/\b(NPL|RTL|IMP|MTPP|LAB|ADM)\b/g);
                if (matches) {
                  for (const m of matches) {
                    if (allowedWorkSections.includes(m as WorkSection)) {
                      foundSections.add(m as WorkSection);
                    }
                  }
                }
              }
              if (foundSections.size === 1) {
                const detected = Array.from(foundSections)[0];
                if (detected !== targetSection) {
                  nextDetectedSection = detected;
                }
              }
            }

            if (!userPickedYearRef.current) {
              const foundYears = new Set<string>();
              for (const text of haystacks) {
                const yrMatches = text.match(/\b(20[2-3]\d)\b/g);
                if (yrMatches) {
                  for (const y of yrMatches) foundYears.add(y);
                }
              }
              if (foundYears.size === 1) {
                const detectedYear = Array.from(foundYears)[0];
                if (detectedYear !== defaultYear) {
                  nextDetectedYear = detectedYear;
                }
              }
            }

            if (nextDetectedSection || nextDetectedYear) {
              if (nextDetectedSection) setTargetSection(nextDetectedSection);
              if (nextDetectedYear) setDefaultYear(nextDetectedYear);
              return;
            }
          }
          setPreview(res);
          setParseError('');
        } else {
          setPreview(null);
          setParseError('error' in res ? res.error : 'Gagal membaca file Excel.');
        }
      })
      .catch(async (err) => {
        if (!cancelled) {
          setPreview(null);
          if (isDynamicImportError(err)) {
            const reloading = await recoverFromStaleChunk(err);
            if (reloading) return;
            setParseError(STALE_CHUNK_USER_MESSAGE);
          } else {
            setParseError('Terjadi kesalahan saat membaca file Excel.');
          }
        }
      })
      .finally(() => {
        if (!cancelled) setIsParsing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    fileBuffer,
    isOpen,
    targetSection,
    defaultYear,
    normalizeCodePrefix,
    treatHoldNotesAsHold,
    fillCompletedActualDates,
    fixObviousYearTypos,
  ]);

  const existingById = useMemo(
    () => new Map(existingProjects.map((p) => [p.id, p])),
    [existingProjects]
  );

  if (!isOpen) return null;

  const handleFileSelected = async (file?: File | null) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsx')) {
      setParseError(
        'File .xls (Excel lama) belum didukung langsung. Buka di Excel lalu pilih Save As -> Excel Workbook (.xlsx).'
      );
      setFileBuffer(null);
      setPreview(null);
      return;
    }
    if (!lowerName.endsWith('.xlsx')) {
      setParseError('Format file harus Excel (.xlsx).');
      setFileBuffer(null);
      setPreview(null);
      return;
    }
    if (file.size > MAX_EXCEL_FILE_BYTES) {
      setParseError('Ukuran file Excel melebihi batas aman 15 MB. Pisahkan sheet atau kompres file terlebih dahulu.');
      setFileBuffer(null);
      setPreview(null);
      return;
    }
    setFileName(file.name);
    setParseError('');
    const buf = await file.arrayBuffer();
    setFileBuffer(buf);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      void handleFileSelected(droppedFile);
    }
  };

  const handleDownloadTemplate = async () => {
    if (isDownloadingTemplate) return;
    setIsDownloadingTemplate(true);
    try {
      const mod = await import('../excelImport');
      await mod.downloadExcelTemplate(targetSection, defaultYear);
    } catch (err) {
      if (isDynamicImportError(err)) {
        const reloading = await recoverFromStaleChunk(err);
        if (reloading) return;
        setParseError(STALE_CHUNK_USER_MESSAGE);
      }
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const needsResetDeletionConfirm =
    effectiveImportMode === 'replace' &&
    Boolean(replaceImpact && replaceImpact.willDeleteProjects.length > 0);

  const handleConfirm = async () => {
    if (!preview || preview.projects.length === 0 || isImporting) return;
    if (needsResetDeletionConfirm && !confirmResetDeletion) return;
    if (effectiveImportMode === 'replace') {
      const ok = await confirm({
        tone: 'danger',
        title: `Timpa Seluruh Project Section ${targetSection} (${defaultYear})?`,
        description:
          'Mode Reset & Import akan menimpa daftar proyek lama pada section dan tahun tersebut dengan isi file Excel ini.',
        detail: `${preview.projects.length} proyek akan diimpor ke Section ${targetSection} (${defaultYear})`,
        confirmLabel: 'Ya, Reset & Import',
        cancelLabel: 'Batal',
      });
      if (!ok) return;
    }
    setIsImporting(true);
    setParseError('');
    try {
      await onConfirmImport(preview.projects, {
        mode: effectiveImportMode,
        section: targetSection,
        year: defaultYear,
        linkToExistingMap:
          effectiveImportMode === 'merge' || effectiveImportMode === 'sync'
            ? linkToExistingMap
            : undefined,
        deleteExistingIds: effectiveImportMode === 'sync' ? activeDeleteIds : undefined,
        slaEntries: syncSlaTab && preview.slaEntries.length > 0 ? preview.slaEntries : undefined,
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      setParseError(msg || 'Gagal menyimpan data hasil import. Silakan coba lagi.');
    } finally {
      setIsImporting(false);
    }
  };

  const activeLinkedDuplicateCount = hubReconcile
    ? hubReconcile.items.filter(
        (item) => item.kind === 'potential-duplicate' && Boolean(linkToExistingMap[item.incomingId])
      ).length
    : 0;

  const flaggedDuplicateItems = hubReconcile
    ? hubReconcile.items.filter(
        (item) => item.kind === 'potential-duplicate' || Boolean(item.inFileDuplicateOfCode)
      )
    : [];

  const getStatusBadge = (status: Project['status']) => {
    if (status === 'Completed') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'On-Going') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'Overdue') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const countActiveStages = (p: Project) =>
    p.targetDates ? Object.keys(p.targetDates).length : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="excel-import-title" className="text-sm font-bold text-slate-900 truncate">
                Import Project dari Excel (.xlsx)
              </h2>
              <p className="text-[11px] text-slate-500">
                Format baku Timeline SLA ({targetSection === 'IMP' ? '5' : '4'} tab + sinkronisasi otomatis tab SLA) &amp; tetap mendukung tabel Excel sederhana
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="download-official-template-btn"
              onClick={handleDownloadTemplate}
              disabled={isDownloadingTemplate}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-800 text-xs font-semibold transition-colors cursor-pointer"
              title={
                targetSection === 'IMP'
                  ? 'Template baku 5 tab (MAIN PROJECT, ADDITIONAL PROJECT, ADDITIONAL PANEL MI, SLA, REKAP CLOSED PROJECT)'
                  : 'Template baku 4 tab (MAIN PROJECT, ADDITIONAL PROJECT, SLA, REKAP CLOSED PROJECT)'
              }
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              {isDownloadingTemplate
                ? 'Menyiapkan...'
                : `Template Resmi (${targetSection === 'IMP' ? '5' : '4'} Tab)`}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal import Excel"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Configuration Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8F9FC] border border-slate-200/80 rounded-xl p-3.5">
            <div>
              <label
                htmlFor="import-target-section"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Section Tujuan
              </label>
              <select
                id="import-target-section"
                value={targetSection}
                onChange={(e) => {
                  userPickedSectionRef.current = true;
                  setTargetSection(e.target.value as WorkSection);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20 focus:border-[#D9232E]"
              >
                {allowedWorkSections.map((sec) => (
                  <option key={sec} value={sec}>
                    Section {sec}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="import-default-year"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Tahun Default
              </label>
              <input
                id="import-default-year"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={defaultYear}
                onChange={(e) => {
                  userPickedYearRef.current = true;
                  setDefaultYear(e.target.value.replace(/\D/g, '').slice(0, 4));
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20 focus:border-[#D9232E]"
              />
            </div>

            <div>
              <label
                htmlFor="import-mode-select"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Mode Import
              </label>
              <select
                id="import-mode-select"
                value={effectiveImportMode}
                onChange={(e) => setImportMode(e.target.value as ExcelImportMode)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/20 focus:border-[#D9232E]"
              >
                {canReplaceImport && (
                  <option value="sync">Sinkronkan &amp; Analisa (Rekomendasi)</option>
                )}
                <option value="merge">Update Timeline (Gabung Aman)</option>
                {canReplaceImport && (
                  <option value="replace">Reset Total (Ubah Semua)</option>
                )}
              </select>
            </div>
          </div>

          {/* Options Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={normalizeCodePrefix}
                onChange={(e) => setNormalizeCodePrefix(e.target.checked)}
                className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]"
              />
              <span>
                Seragamkan awalan section kode ke{' '}
                <strong className="font-mono">{targetSection}</strong> (tahun kode dijaga)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={treatHoldNotesAsHold}
                onChange={(e) => setTreatHoldNotesAsHold(e.target.checked)}
                className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]"
              />
              <span>Tandai catatan &ldquo;Hold on&rdquo; sebagai Hold/Cancel</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fillCompletedActualDates}
                onChange={(e) => setFillCompletedActualDates(e.target.checked)}
                className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]"
              />
              <span>Isi tanggal aktual tahap selesai mengikuti target (KPI)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fixObviousYearTypos}
                onChange={(e) => setFixObviousYearTypos(e.target.checked)}
                className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]"
              />
              <span>
                Perbaiki otomatis typo tahun tahap (mis.{' '}
                {/^\d{4}$/.test(defaultYear) ? Number(defaultYear) - 1 : new Date().getFullYear() - 1}{' '}
                &rarr; {/^\d{4}$/.test(defaultYear) ? defaultYear : new Date().getFullYear()})
              </span>
            </label>
          </div>

          {/* File Upload Dropzone (with Drag & Drop) */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              'border-2 border-dashed rounded-xl p-5 text-center transition-colors',
              isDragging
                ? 'border-[#D9232E] bg-[#FEF2F2]/70'
                : 'border-slate-200 hover:border-[#D9232E]/50 bg-slate-50/50'
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              aria-label="Pilih file Excel (.xlsx)"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-[#FEF2F2] text-[#D9232E] flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              {fileName ? (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-800">{fileName}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-semibold text-[#D9232E] hover:underline"
                  >
                    Ganti file Excel lain (atau seret file ke sini)
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-700">
                    Seret &amp; lepas file Excel (.xlsx) ke sini, atau klik pilih file untuk Section {targetSection}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Posisi kolom fleksibel (tanpa kolom A, 1 atau 2 baris header, dengan/tanpa PT2, kolom Status teks atau warna)
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Pilih File Excel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Parsing / Error States */}
          {isParsing && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-700">
              Mendeteksi kolom header, tanggal tahap SLA, warna/teks status, dan catatan...
            </div>
          )}

          {parseError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Live Preview */}
          {preview && !isParsing && (
            <div className="space-y-3">
              {/* Detected Structure Bar */}
              <div className="p-3 rounded-xl bg-[#F8F9FC] border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 text-slate-700 min-w-0">
                  <Info className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
                  <span className="font-semibold text-slate-900">
                    {preview.detectedFormat === 'timeline_sla'
                      ? `Timeline SLA (${preview.detectedStageCount} kolom tahap)`
                      : 'Tabel Standar'}
                  </span>
                  <span className="text-slate-400">&middot;</span>
                  <span className="text-slate-600 truncate">
                    Kolom terbaca: {preview.detectedColumns.join(', ')}
                  </span>
                </div>
                {preview.ignoredSheets.length > 0 && (
                  <span className="text-[10px] font-medium text-slate-500">
                    Sheet dilewati: {preview.ignoredSheets.join(', ')}
                  </span>
                )}
              </div>

              {/* Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <div className="p-2.5 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase">Total</div>
                  <div className="text-base font-bold text-slate-900 tabular-nums">
                    {preview.summary.total}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase">
                    {targetSection === 'IMP' || preview.summary.panelMiCount > 0
                      ? 'Main / Add / Panel MI'
                      : 'Main / Add'}
                  </div>
                  <div className="text-sm font-bold text-slate-800 tabular-nums">
                    {targetSection === 'IMP' || preview.summary.panelMiCount > 0
                      ? `${preview.summary.mainCount} / ${preview.summary.additionalCount} / ${preview.summary.panelMiCount}`
                      : `${preview.summary.mainCount} / ${preview.summary.additionalCount}`}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50">
                  <div className="text-[10px] font-semibold text-emerald-700 uppercase">Closed</div>
                  <div className="text-base font-bold text-emerald-700 tabular-nums">
                    {preview.summary.completedCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-amber-200/80 bg-amber-50/60">
                  <div className="text-[10px] font-semibold text-amber-700 uppercase">On-Going</div>
                  <div className="text-base font-bold text-amber-700 tabular-nums">
                    {preview.summary.onGoingCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Hold/Cancel</div>
                  <div className="text-base font-bold text-slate-700 tabular-nums">
                    {preview.summary.holdCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-amber-200/80 bg-amber-50/40">
                  <div className="text-[10px] font-semibold text-amber-700 uppercase">Extend</div>
                  <div className="text-base font-bold text-amber-700 tabular-nums">
                    {preview.summary.extendRowCount}
                  </div>
                </div>
              </div>

              {preview.slaEntries.length > 0 && (
                <div
                  data-testid="excel-import-sla-sync-banner"
                  className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex flex-wrap items-center justify-between gap-2"
                >
                  <label className="flex items-start gap-2 cursor-pointer select-none min-w-0">
                    <input
                      type="checkbox"
                      checked={syncSlaTab}
                      onChange={(e) => setSyncSlaTab(e.target.checked)}
                      className="mt-0.5 rounded border-sky-300 text-[#D9232E] focus:ring-[#D9232E]"
                    />
                    <span>
                      <strong className="font-semibold">
                        Tab SLA terdeteksi ({preview.slaEntries.length} aktivitas)
                      </strong>
                      {' — '}
                      Sinkronkan otomatis ke Support Data KPI per PIC (tab REKAP dilewati otomatis).
                    </span>
                  </label>
                </div>
              )}

              {preview.fixedTypos.length > 0 && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {preview.fixedTypos.length} typo tahun diperbaiki otomatis:
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-0.5">
                      {preview.fixedTypos
                        .slice(0, 6)
                        .map((t) => `${t.kodeProject} (${t.stageLabel}: ${t.from} → ${t.to})`)
                        .join(', ')}
                      {preview.fixedTypos.length > 6 ? ` (+${preview.fixedTypos.length - 6} lainnya)` : ''}
                    </p>
                  </div>
                </div>
              )}

              {(preview.warnings.length > 0 || preview.skippedRows.length > 0) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                  {preview.warnings.slice(0, 5).map((w, i) => (
                    <p key={`w-${i}`}>&bull; {w}</p>
                  ))}
                  {preview.warnings.length > 5 && (
                    <p className="text-[11px] text-amber-700 font-medium">
                      +{preview.warnings.length - 5} catatan peringatan lainnya
                    </p>
                  )}
                  {preview.skippedRows.slice(0, 3).map((sr, i) => (
                    <p key={`s-${i}`}>
                      &bull; Baris {sr.row} ({sr.sheet}) dilewati: {sr.reason}
                    </p>
                  ))}
                  {preview.skippedRows.length > 3 && (
                    <p className="text-[11px] text-amber-700 font-medium">
                      +{preview.skippedRows.length - 3} baris lain dilewati
                    </p>
                  )}
                </div>
              )}

              {preview.inFileDuplicateCodes.length > 0 && (
                <div
                  data-testid="hub-import-infile-dup-codes"
                  className="p-3 rounded-xl bg-amber-50 border border-amber-300/80 text-xs text-amber-900 space-y-1"
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      {preview.inFileDuplicateCodes.length} kode project muncul lebih dari sekali di dalam file Excel ini:
                    </span>
                  </div>
                  <div className="space-y-0.5 text-[11px] text-amber-800 pl-5">
                    {preview.inFileDuplicateCodes.slice(0, 4).map((dup, idx) => (
                      <p key={`dupcode-${idx}`}>
                        <span className="font-mono font-semibold">{dup.kodeProject}</span>:{' '}
                        {dup.droppedName !== dup.keptName
                          ? `"${dup.droppedName.slice(0, 45)}" tertimpa oleh "${dup.keptName.slice(0, 45)}"`
                          : 'baris terakhir yang dipakai'}
                      </p>
                    ))}
                    {preview.inFileDuplicateCodes.length > 4 && (
                      <p className="font-medium">
                        +{preview.inFileDuplicateCodes.length - 4} kode dobel lainnya
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Reset Mode Impact & Deletion Safety Panel */}
              {effectiveImportMode === 'replace' && replaceImpact && (
                <section
                  data-testid="hub-import-replace-impact"
                  className={cn(
                    'rounded-xl border overflow-hidden',
                    replaceImpact.willDeleteProjects.length > 0
                      ? 'border-rose-300 bg-rose-50/40'
                      : 'border-slate-200 bg-white'
                  )}
                >
                  <div className="px-3.5 py-2.5 border-b border-rose-200/70 bg-rose-50/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-xs font-semibold text-rose-950">
                          Dampak Mode Ganti Semua Project (Reset) — Section {targetSection} ({defaultYear})
                        </h3>
                        <p className="text-[11px] text-rose-800 tabular-nums mt-0.5">
                          {replaceImpact.willUpdateCount} diperbarui (KPI dijaga) ·{' '}
                          {replaceImpact.willAddCount} proyek baru ·{' '}
                          <strong className="font-semibold">
                            {replaceImpact.willDeleteProjects.length} proyek lama akan dihapus permanen
                          </strong>
                          {replaceImpact.crossYearIncomingCount > 0
                            ? ` · ${replaceImpact.crossYearIncomingCount} proyek target lintas tahun`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  {replaceImpact.willDeleteProjects.length > 0 && (
                    <div className="px-3.5 py-2.5 space-y-2 text-xs">
                      <div className="text-[11px] text-slate-700 space-y-1">
                        <p className="font-semibold text-rose-900">
                          Proyek lama di Hub yang tidak ada di Excel dan akan terhapus:
                        </p>
                        <ul className="space-y-0.5 pl-3 list-disc text-slate-700">
                          {replaceImpact.willDeleteProjects.slice(0, 5).map((delProj) => {
                            const hasKpiData = Boolean(
                              delProj.benefitResult ||
                                delProj.sensoricResult ||
                                (delProj.documentRevisions && delProj.documentRevisions > 0) ||
                                delProj.ippMonth !== undefined
                            );
                            return (
                              <li key={delProj.id}>
                                <span className="font-mono font-semibold text-slate-800">
                                  {delProj.kodeProject}
                                </span>{' '}
                                — {delProj.namaProject}
                                {hasKpiData && (
                                  <span className="ml-1.5 text-[10px] font-semibold text-rose-700">
                                    (memiliki data KPI/IPP)
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        {replaceImpact.willDeleteProjects.length > 5 && (
                          <p className="text-[11px] font-medium text-rose-700">
                            +{replaceImpact.willDeleteProjects.length - 5} proyek lainnya akan dihapus.
                          </p>
                        )}
                      </div>

                      <label className="flex items-start gap-2 pt-1.5 border-t border-rose-200/70 cursor-pointer select-none text-[11.5px] font-medium text-rose-950">
                        <input
                          type="checkbox"
                          checked={confirmResetDeletion}
                          onChange={(e) => setConfirmResetDeletion(e.target.checked)}
                          className="mt-0.5 rounded border-rose-300 text-[#D9232E] focus:ring-[#D9232E]"
                        />
                        <span>
                          Saya memahami {replaceImpact.willDeleteProjects.length} proyek lama pada
                          Section {targetSection} ({defaultYear}) yang tidak ada di file ini akan
                          dihapus permanen.
                        </span>
                      </label>
                    </div>
                  )}
                </section>
              )}

              {/* Smart Sync Mode Selective Orphan Review Panel */}
              {effectiveImportMode === 'sync' && replaceImpact && (
                <section
                  data-testid="hub-import-sync-orphan-panel"
                  className="rounded-xl border border-amber-200 bg-amber-50/40 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 border-b border-amber-200/80 bg-amber-50/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-xs font-semibold text-slate-900">
                          Analisa Sinkronisasi — Section {targetSection} ({defaultYear})
                        </h3>
                        <p className="text-[11px] text-slate-700 tabular-nums mt-0.5">
                          Data lama tidak langsung dihapus.{' '}
                          {syncOrphanProjects.length > 0
                            ? `${syncOrphanProjects.length} proyek lama tidak ditemukan di Excel (${activeDeleteIds.length} dipilih untuk dihapus).`
                            : 'Semua proyek lama di Hub cocok dengan isi Excel ini.'}
                        </p>
                      </div>
                    </div>
                    {syncOrphanProjects.length > 0 && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const next: Record<string, boolean> = {};
                            syncOrphanProjects.forEach((p) => {
                              next[p.id] = true;
                            });
                            setSelectedDeleteIds(next);
                          }}
                          className="px-2 py-1 rounded border border-amber-300 bg-white hover:bg-amber-50 text-[11px] font-semibold text-amber-900"
                        >
                          Pilih Semua
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedDeleteIds({})}
                          className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600"
                        >
                          Batal Semua
                        </button>
                      </div>
                    )}
                  </div>

                  {syncOrphanProjects.length > 0 && (
                    <div className="divide-y divide-amber-200/60 max-h-44 overflow-y-auto bg-white">
                      {syncOrphanProjects.map((proj) => {
                        const checked = Boolean(selectedDeleteIds[proj.id]);
                        const hasKpiData = Boolean(
                          proj.benefitResult ||
                            proj.sensoricResult ||
                            (proj.documentRevisions && proj.documentRevisions > 0) ||
                            proj.ippMonth !== undefined
                        );
                        return (
                          <label
                            key={`sync-orphan-${proj.id}`}
                            className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs hover:bg-amber-50/40 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedDeleteIds((prev) => ({
                                    ...prev,
                                    [proj.id]: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]"
                              />
                              <span className="font-mono text-[11px] font-semibold text-slate-700 shrink-0">
                                {proj.kodeProject}
                              </span>
                              <span className="text-slate-800 truncate">{proj.namaProject}</span>
                              {hasKpiData && (
                                <span className="text-[10px] font-semibold text-amber-700 shrink-0">
                                  · Memiliki data KPI/IPP
                                </span>
                              )}
                            </div>
                            <span
                              className={cn(
                                'text-[10px] font-semibold shrink-0',
                                checked ? 'text-rose-700' : 'text-emerald-700'
                              )}
                            >
                              {checked ? 'Akan dihapus' : 'Dipertahankan'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Duplicate Guard & KPI Sync Reconciliation Panel */}
              {hubReconcile && (effectiveImportMode === 'merge' || effectiveImportMode === 'sync') && (
                <section
                  data-testid="hub-import-reconciliation-panel"
                  className="rounded-xl border border-slate-200/90 bg-white overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 border-b border-slate-200/80 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-xs font-semibold text-slate-900">
                          Proteksi Duplikat &amp; Sinkronisasi Hub ↔ KPI
                        </h3>
                        <p className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                          {hubReconcile.exactCodeCount} update kode cocok
                          {hubReconcile.crossYearShiftCount > 0
                            ? ` (${hubReconcile.crossYearShiftCount} lintas tahun)`
                            : ''}{' '}
                          · {hubReconcile.absorbGhostCount} serap IPP lama ·{' '}
                          {hubReconcile.potentialDuplicateCount} potensi duplikat nama
                          {activeLinkedDuplicateCount > 0
                            ? ` (${activeLinkedDuplicateCount} digabung otomatis)`
                            : ''}{' '}
                          · {hubReconcile.newProjectCount} proyek baru
                        </p>
                      </div>
                    </div>
                    <span className="text-[10.5px] font-medium text-emerald-700">
                      Review KPI Benefit/Sensorik/LHP tetap dijaga
                    </span>
                  </div>

                  {flaggedDuplicateItems.length > 0 && (
                    <div className="divide-y divide-slate-200/75 max-h-48 overflow-y-auto">
                      {flaggedDuplicateItems.map((item) => {
                        const selectedHubId = linkToExistingMap[item.incomingId] || '';
                        const selectedHub = selectedHubId ? existingById.get(selectedHubId) : undefined;
                        const isAutoLinked =
                          Boolean(selectedHubId) && selectedHubId === item.suggestedLinkHubId;

                        return (
                          <div
                            key={`dup-${item.incomingId}`}
                            className="px-3.5 py-2.5 text-xs space-y-1.5 bg-white"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-mono text-[11px] font-semibold text-slate-600">
                                  {item.incomingProject.kodeProject}
                                </span>
                                <span className="font-semibold text-slate-900 break-words">
                                  {item.incomingProject.namaProject}
                                </span>
                                {item.isAutoCode && (
                                  <span className="text-[10px] font-semibold text-amber-700">
                                    · Kode AUTO
                                  </span>
                                )}
                                {selectedHub && (
                                  <span className="text-[10.5px] font-semibold text-emerald-700">
                                    · {isAutoLinked ? 'Digabung otomatis ke' : 'Digabung ke'}{' '}
                                    {selectedHub.kodeProject}
                                  </span>
                                )}
                                {item.inFileDuplicateOfCode && (
                                  <span className="text-[10.5px] font-semibold text-amber-700">
                                    · Duplikat dalam file dengan {item.inFileDuplicateOfCode}
                                  </span>
                                )}
                              </div>
                            </div>

                            {item.candidates.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                  <Link2 className="w-3 h-3 text-slate-400" />
                                  Proyek mirip di Hub:
                                </span>
                                <select
                                  aria-label={`Aksi duplikat untuk ${item.incomingProject.namaProject}`}
                                  value={selectedHubId}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setLinkToExistingMap((prev) => {
                                      const next = { ...prev };
                                      if (!val) delete next[item.incomingId];
                                      else next[item.incomingId] = val;
                                      return next;
                                    });
                                  }}
                                  className={cn(
                                    'max-w-full sm:max-w-lg px-2 py-1 rounded-md border text-[11px] focus:outline-none focus:border-[#D9232E]',
                                    selectedHubId
                                      ? 'border-emerald-300 bg-emerald-50/60 text-emerald-950 font-medium'
                                      : 'border-amber-300 bg-amber-50/60 text-slate-800'
                                  )}
                                >
                                  <option value="">
                                    Tetap buat sebagai proyek baru (tidak digabung)
                                  </option>
                                  {item.candidates.map((cand) => (
                                    <option key={cand.hubProjectId} value={cand.hubProjectId}>
                                      Gabungkan ke {cand.kodeProject} ({cand.similarityPct}% mirip · PIC {cand.pic}): {cand.namaProject}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
                  <span className="font-semibold">
                    Pratinjau Data ({preview.sheetNames.join(', ')})
                  </span>
                  <span>
                    Menampilkan {Math.min(50, preview.projects.length)} dari {preview.projects.length} project
                  </span>
                </div>
                <div className="max-h-60 overflow-auto">
                  <table className="w-full text-[11px] text-left border-collapse">
                    <thead className="bg-white sticky top-0 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="px-2.5 py-2 font-semibold">Kode</th>
                        <th className="px-2.5 py-2 font-semibold">Nama Project</th>
                        <th className="px-2.5 py-2 font-semibold">Aksi Hub</th>
                        <th className="px-2.5 py-2 font-semibold">PIC</th>
                        <th className="px-2.5 py-2 font-semibold">Target</th>
                        <th className="px-2.5 py-2 font-semibold">Progress</th>
                        <th className="px-2.5 py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.projects.slice(0, 50).map((p) => {
                        const stageCount = countActiveStages(p);
                        const recItem = hubReconcile?.byIncomingId[p.id];
                        const linkedHubId = linkToExistingMap[p.id];
                        const linkedHub = linkedHubId ? existingById.get(linkedHubId) : undefined;
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-2.5 py-1.5 font-mono text-slate-600 whitespace-nowrap">
                              {p.kodeProject}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-800 font-medium max-w-[230px] truncate">
                              {p.namaProject}
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {effectiveImportMode === 'replace' ? (
                                <span className="text-[10.5px] font-semibold text-slate-600">
                                  Reset (KPI dijaga)
                                </span>
                              ) : recItem?.kind === 'exact-code' ? (
                                <span className="text-[10.5px] font-semibold text-slate-700">
                                  {recItem.isCrossYearShift ? 'Update (Lintas Tahun)' : 'Update'}
                                </span>
                              ) : recItem?.kind === 'absorb-ipp-ghost' ? (
                                <span className="text-[10.5px] font-semibold text-emerald-700">
                                  Serap IPP
                                </span>
                              ) : linkedHub ? (
                                <span className="text-[10.5px] font-semibold text-emerald-700">
                                  Gabung → {linkedHub.kodeProject}
                                </span>
                              ) : recItem?.kind === 'potential-duplicate' ? (
                                <span className="text-[10.5px] font-semibold text-amber-700">
                                  Mirip di Hub
                                </span>
                              ) : (
                                <span className="text-[10.5px] font-semibold text-[#B91C26]">
                                  Baru
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">{p.pic}</td>
                            <td className="px-2.5 py-1.5 text-slate-600 tabular-nums whitespace-nowrap">
                              {p.targetPenyelesaian || p.targetNote || '—'}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-600 tabular-nums whitespace-nowrap">
                              <span className="font-semibold text-slate-800">{p.progress}%</span>
                              {stageCount > 0 && (
                                <span className="text-[10px] text-slate-400 ml-1">
                                  ({stageCount} thp)
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              <span
                                className={cn(
                                  'inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold',
                                  getStatusBadge(p.status)
                                )}
                              >
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500">
            {effectiveImportMode === 'replace'
              ? `Mode Reset Total (Ubah Semua): data Section ${targetSection} Tahun ${defaultYear} diganti penuh; review KPI proyek cocok tetap dijaga.`
              : effectiveImportMode === 'sync'
              ? `Mode Sinkronkan & Analisa: proyek cocok diperbarui, duplikat digabung, dan hanya ${activeDeleteIds.length} proyek yang Anda centang yang akan dihapus.`
              : `Mode Update Timeline: proyek cocok diperbarui in-place, proyek baru ditambahkan, dan proyek lama yang tidak ada di Excel tetap aman.`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={
                !preview ||
                preview.projects.length === 0 ||
                isParsing ||
                isImporting ||
                (needsResetDeletionConfirm && !confirmResetDeletion)
              }
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isImporting
                ? 'Mengimpor...'
                : preview
                ? effectiveImportMode === 'replace'
                  ? `Reset & Import ${preview.projects.length} Project`
                  : effectiveImportMode === 'sync'
                  ? activeDeleteIds.length > 0
                    ? `Sinkronkan (${preview.projects.length}) & Hapus ${activeDeleteIds.length}`
                    : `Sinkronkan ${preview.projects.length} Project`
                  : `Update ${preview.projects.length} Project`
                : 'Import Project'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
