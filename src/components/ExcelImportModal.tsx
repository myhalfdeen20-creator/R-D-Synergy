import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Info,
} from 'lucide-react';
import { Project, Section, WorkSection } from '../types';
import { WORK_SECTIONS } from '../auth/users';
import {
  ExcelImportMode,
  ExcelImportOptions,
  ExcelImportResult,
} from '../excelImport';
import { cn } from '../utils';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  accessibleSections: Section[];
  currentSection: Section;
  selectedYear: string;
  onConfirmImport: (
    projects: Project[],
    options: { mode: ExcelImportMode; section: WorkSection; year: string }
  ) => Promise<{ added: number; updated: number; total: number }>;
}

export function ExcelImportModal({
  isOpen,
  onClose,
  accessibleSections,
  currentSection,
  selectedYear,
  onConfirmImport,
}: ExcelImportModalProps) {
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
  const [fixObviousYearTypos, setFixObviousYearTypos] = useState(true);

  const [fileName, setFileName] = useState('');
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [downloadingType, setDownloadingType] = useState<'sla' | 'simple' | null>(null);
  const [parseError, setParseError] = useState('');
  const [preview, setPreview] = useState<ExcelImportResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTargetSection(defaultWorkSection);
      setDefaultYear(/^\d{4}$/.test(selectedYear) ? selectedYear : String(new Date().getFullYear()));
      setParseError('');
    } else {
      setFileName('');
      setFileBuffer(null);
      setPreview(null);
      setParseError('');
      setIsDragging(false);
    }
  }, [isOpen, defaultWorkSection, selectedYear]);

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
          setPreview(res);
          setParseError('');
        } else {
          setPreview(null);
          setParseError('error' in res ? res.error : 'Gagal membaca file Excel.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreview(null);
          setParseError('Terjadi kesalahan saat membaca file Excel.');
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

  const handleDownloadTemplate = async (type: 'sla' | 'simple') => {
    if (downloadingType) return;
    setDownloadingType(type);
    try {
      const mod = await import('../excelImport');
      if (type === 'simple') {
        await mod.downloadSimpleExcelTemplate(targetSection, defaultYear);
      } else {
        await mod.downloadExcelTemplate(targetSection, defaultYear);
      }
    } finally {
      setDownloadingType(null);
    }
  };

  const handleConfirm = async () => {
    if (!preview || preview.projects.length === 0 || isImporting) return;
    setIsImporting(true);
    setParseError('');
    try {
      await onConfirmImport(preview.projects, {
        mode: importMode,
        section: targetSection,
        year: defaultYear,
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      setParseError(msg || 'Gagal menyimpan data hasil import. Silakan coba lagi.');
    } finally {
      setIsImporting(false);
    }
  };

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
                Deteksi kolom otomatis — mendukung Timeline SLA resmi, sheet yang sudah dimodifikasi, maupun tabel sederhana
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadTemplate('simple')}
              disabled={downloadingType !== null}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-800 text-xs font-semibold transition-colors"
              title="Template 1 baris header tanpa merge cell (mudah diisi + mendukung 14 tahap SLA)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              {downloadingType === 'simple' ? 'Menyiapkan...' : 'Template Sederhana'}
            </button>
            <button
              type="button"
              onClick={() => handleDownloadTemplate('sla')}
              disabled={downloadingType !== null}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              title="Template resmi 2 sheet (MAIN PROJECT & ADDITIONAL PROJECT)"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              {downloadingType === 'sla' ? 'Menyiapkan...' : 'Template SLA Resmi'}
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
                onChange={(e) => setTargetSection(e.target.value as WorkSection)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/20 focus:border-[#5B52F0]"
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
                onChange={(e) => setDefaultYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/20 focus:border-[#5B52F0]"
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
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as ExcelImportMode)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/20 focus:border-[#5B52F0]"
              >
                <option value="merge">Merge / Update per Kode</option>
                <option value="replace">Ganti Data Section &amp; Tahun</option>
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
                className="rounded border-slate-300 text-[#5B52F0] focus:ring-[#5B52F0]"
              />
              <span>
                Seragamkan awalan kode ke{' '}
                <strong className="font-mono">{targetSection}{defaultYear.slice(-2)}-</strong>
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={treatHoldNotesAsHold}
                onChange={(e) => setTreatHoldNotesAsHold(e.target.checked)}
                className="rounded border-slate-300 text-[#5B52F0] focus:ring-[#5B52F0]"
              />
              <span>Tandai catatan &ldquo;Hold on&rdquo; sebagai Hold/Cancel</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fillCompletedActualDates}
                onChange={(e) => setFillCompletedActualDates(e.target.checked)}
                className="rounded border-slate-300 text-[#5B52F0] focus:ring-[#5B52F0]"
              />
              <span>Isi tanggal aktual tahap selesai mengikuti target (KPI)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fixObviousYearTypos}
                onChange={(e) => setFixObviousYearTypos(e.target.checked)}
                className="rounded border-slate-300 text-[#5B52F0] focus:ring-[#5B52F0]"
              />
              <span>Perbaiki otomatis typo tahun (mis. 2025 &rarr; {defaultYear})</span>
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
                ? 'border-[#5B52F0] bg-[#EEF0FF]/70'
                : 'border-slate-200 hover:border-[#5B52F0]/50 bg-slate-50/50'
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
              <div className="w-10 h-10 rounded-full bg-[#EEF0FF] text-[#5B52F0] flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              {fileName ? (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-800">{fileName}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-semibold text-[#5B52F0] hover:underline"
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
                    className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#5B52F0] hover:bg-[#4C43DB] text-white text-xs font-semibold transition-colors"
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
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-medium text-indigo-700">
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
                  <Info className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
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
                  <div className="text-[10px] font-semibold text-slate-400 uppercase">Main / Add</div>
                  <div className="text-sm font-bold text-slate-800 tabular-nums">
                    {preview.summary.mainCount} / {preview.summary.additionalCount}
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
                <div className="p-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/40">
                  <div className="text-[10px] font-semibold text-indigo-700 uppercase">Extend</div>
                  <div className="text-base font-bold text-indigo-700 tabular-nums">
                    {preview.summary.extendRowCount}
                  </div>
                </div>
              </div>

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
                        <th className="px-2.5 py-2 font-semibold">Kat</th>
                        <th className="px-2.5 py-2 font-semibold">PIC</th>
                        <th className="px-2.5 py-2 font-semibold">Target</th>
                        <th className="px-2.5 py-2 font-semibold">Progress</th>
                        <th className="px-2.5 py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.projects.slice(0, 50).map((p) => {
                        const stageCount = countActiveStages(p);
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-2.5 py-1.5 font-mono text-slate-600 whitespace-nowrap">
                              {p.kodeProject}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-800 font-medium max-w-[230px] truncate">
                              {p.namaProject}
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              <span className="font-semibold text-slate-600">{p.kategori}</span>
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
            {importMode === 'replace'
              ? `Mode Ganti: hanya data Section ${targetSection} Tahun ${defaultYear} yang diganti.`
              : `Mode Merge: project berkode sama diperbarui, data KPI Benefit/Sensorik tetap terjaga.`}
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
              disabled={!preview || preview.projects.length === 0 || isParsing || isImporting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#5B52F0] hover:bg-[#4C43DB] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isImporting
                ? 'Mengimpor...'
                : preview
                ? `Import ${preview.projects.length} Project`
                : 'Import Project'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
