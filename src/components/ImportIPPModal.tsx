import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Loader2,
  Lock,
  Upload,
  X,
} from 'lucide-react';
import {
  EmployeeSupportData,
  IPPImportPayload,
  IPPImportResultSummary,
  Project,
  UserAccount,
  WorkSection,
} from '../types';
import {
  MONTHS,
  buildCumulativeMonthlyKPI,
  cn,
  getSupportMonthKey,
} from '../utils';
import {
  WORK_SECTIONS,
  formatEmployeeLabel,
  getUserByPicKey,
} from '../auth/users';
import { IPPParseResult, mergeIPPProjectsWithExisting } from '../ippImport';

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

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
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
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<IPPParseResult | null>(null);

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
    setParseError(null);
    setSaveError(null);
    setFileName('');
    setParsed(null);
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

    setIsParsing(true);
    setFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const { parseIPPWorkbook } = await import('../ippImport');
      const result = await parseIPPWorkbook(buffer, {
        fileName: file.name,
        fallbackPicKey: defaultPic,
        fallbackSection: targetSection,
        fallbackYear: targetYear,
        teamUsers,
      });

      setParsed(result);

      // Auto-select detected PIC if user has permission to update that PIC
      const detectedPic = result.metadata.detectedPicKey;
      if (detectedPic) {
        if (allowedEmployees.includes(detectedPic)) {
          setTargetPic(detectedPic);
          const matchedUser = getUserByPicKey(detectedPic, teamUsers);
          if (!isSectionLocked && matchedUser && matchedUser.section !== 'All') {
            setTargetSection(matchedUser.section as WorkSection);
          }
        } else if (currentUser.role === 'Manager R&D' || currentUser.role === 'Admin R&D') {
          setTargetPic(detectedPic);
          const matchedUser = getUserByPicKey(detectedPic, teamUsers);
          if (matchedUser && matchedUser.section !== 'All') {
            setTargetSection(matchedUser.section as WorkSection);
          }
        }
      }

      if (/^\d{4}$/.test(result.metadata.detectedYear)) {
        setTargetYear(result.metadata.detectedYear);
      }
    } catch (err) {
      setParsed(null);
      setParseError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file Excel IPP. Pastikan file tidak rusak atau terproteksi sandi.'
      );
    } finally {
      setIsParsing(false);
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

  const previewStats = useMemo(() => {
    if (!parsed || !targetPic || !/^\d{4}$/.test(targetYear)) return null;

    const cleanPic = targetPic.trim().toUpperCase();
    const mergeResult = mergeIPPProjectsWithExisting(existingProjects, parsed.projects, {
      picKey: cleanPic,
      section: targetSection,
      year: targetYear,
    });

    // Build projected manualKPIs for previewing recalculated monthly scores
    const projectedEmpData: EmployeeSupportData = {
      ...(existingManualKPIs[cleanPic] || {}),
    };
    const effectivePreserveBehavior = !canEditBehavior || preserveExistingBehavior;
    MONTHS.forEach((m) => {
      const mKey = getSupportMonthKey(targetYear, m);
      const existingM = projectedEmpData[mKey];
      const incomingM = parsed.months[m];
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

    const projectedCumulative = buildCumulativeMonthlyKPI(
      mergeResult.mergedAllProjects,
      cleanPic,
      projectedManualKPIs,
      targetYear,
      MONTHS
    );

    const projectsPerMonth: Record<string, number> = {};
    MONTHS.forEach((m, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      projectsPerMonth[m] = parsed.projects.filter((p) => {
        const ym = p.ippMonth || (p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 7) : '');
        return ym === `${targetYear}-${mm}`;
      }).length;
    });

    const comparisonRows = MONTHS.map((m) => {
      const excelScore = parsed.scorecardTotals[m];
      const appScore = projectedCumulative[m]?.totalScoreExact ?? 0;
      const diff = excelScore !== null ? Number((appScore - excelScore).toFixed(2)) : null;
      const isAligned = diff !== null ? Math.abs(diff) <= 0.15 : true;
      return {
        month: m,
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
      mergeResult,
      comparisonRows,
      activeMonthsWithExcelCount: activeMonthsWithExcel.length,
      alignedCount,
    };
  }, [
    parsed,
    targetPic,
    targetSection,
    targetYear,
    existingProjects,
    existingManualKPIs,
    canEditBehavior,
    preserveExistingBehavior,
  ]);

  const picMismatchWarning = useMemo(() => {
    if (!parsed?.metadata.detectedPicKey || !targetPic) return null;
    if (parsed.metadata.detectedPicKey !== targetPic.trim().toUpperCase()) {
      return `File terdeteksi untuk PIC ${parsed.metadata.detectedPicKey}, sedangkan target dipilih ${targetPic}. Pastikan pilihan PIC target sudah sesuai sebelum menyimpan.`;
    }
    return null;
  }, [parsed, targetPic]);

  const handleConfirm = async () => {
    if (!parsed || isSaving) return;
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
      const normalizedProjects = parsed.projects.map((p) => ({
        ...p,
        section: targetSection,
        year: targetYear.trim(),
        pic: cleanPic,
        picKeys: [cleanPic],
      }));

      await onConfirmImport({
        picKey: cleanPic,
        year: targetYear.trim(),
        section: targetSection,
        projects: normalizedProjects,
        months: parsed.months,
        preserveExistingBehavior: canEditBehavior ? preserveExistingBehavior : true,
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
              Unggah file Excel IPP resmi (.xlsx) untuk memperbarui proyek selesai dan Support Data KPI langsung ke Cloudflare D1.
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
                : parsed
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
                    Membaca Scorecard (A:Z), 1. Quality, 2. Productivity, 3. System Std., & Cost Trial · Sheet tersembunyi diabaikan otomatis.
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
                <span>{parsed ? 'Ganti File' : 'Pilih File .xlsx'}</span>
              </button>
            </div>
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

          {parsed && previewStats && (
            <>
              {/* Detected Identity Strip */}
              <div className="rounded-lg border border-slate-200/80 bg-white px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Metadata Terdeteksi dari Workbook
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">
                    {parsed.metadata.detectedName || 'Nama tidak tercantum'}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="tabular-nums">
                    NIK {parsed.metadata.detectedNik || '—'}
                  </span>
                  {parsed.metadata.detectedPosition && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span>{parsed.metadata.detectedPosition}</span>
                    </>
                  )}
                  <span className="text-slate-300">·</span>
                  <span>
                    {parsed.metadata.sheetsRead.length} sheet terbaca (
                    {parsed.metadata.sheetsRead.join(', ')})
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
                    {previewStats.mergeResult.updatedCount} update · {previewStats.mergeResult.addedCount} baru
                    {previewStats.mergeResult.excludedLegacyCount > 0
                      ? ` · ${previewStats.mergeResult.excludedLegacyCount} sinkron`
                      : ''}
                  </div>
                </div>

                <div className="p-3">
                  <div className="text-[11px] font-medium text-slate-500">Kaizen & Tugas SLA</div>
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

              {/* Behavior Option */}
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 flex items-center justify-between gap-3">
                {canEditBehavior ? (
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
                      Nilai Behavior Review (20%) dijaga tetap sesuai otorisasi Manager / Section Head.
                    </span>
                  </div>
                )}
              </div>

              {/* 12-Month Scorecard Verification Table */}
              <div className="rounded-lg border border-slate-200/80 bg-white overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200/80 flex items-center justify-between gap-2 bg-slate-50/70">
                  <span className="text-xs font-semibold text-slate-800">
                    Verifikasi Scorecard Bulanan (Excel vs Proyeksi Aplikasi)
                  </span>
                  {previewStats.activeMonthsWithExcelCount > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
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
                        <tr key={row.month} className="hover:bg-slate-50/60">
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
                            ) : Math.abs(row.diff) <= 0.15 ? (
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
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Transparent Advisories */}
              {parsed.warnings.length > 0 && (
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Catatan Import
                  </div>
                  {parsed.warnings.map((w, idx) => (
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
        <div className="px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/60 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500">
            Proyek On-Going & data PIC lain tetap aman dan tidak akan terhapus.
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
              disabled={!parsed || isParsing || isSaving}
              data-testid="import-ipp-confirm-btn"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? 'Menyimpan ke Database...' : 'Simpan ke Database'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
