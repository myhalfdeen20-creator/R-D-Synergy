import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Loader2,
  X,
} from 'lucide-react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS, getMonthSupportData } from '../utils';
import { formatEmployeeLabel, getUserByPicKey } from '../auth/users';
import {
  IPP_MONTHS_ID,
  computeMonthlyCostTrialTotals,
  resolveIppSummarySheetName,
  selectIppProjects,
} from '../ippHelpers';

interface KPIExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  selectedYear: string;
  allowedEmployees: string[];
  initialEmployee: string;
  teamUsers: UserAccount[];
}

function getDefaultCutoffMonth(
  projects: Project[],
  picKey: string,
  year: string
): number {
  const allCompleted = selectIppProjects(projects, picKey, year, 12);
  if (allCompleted.length > 0) {
    return Math.max(...allCompleted.map((item) => item.completionMonth));
  }
  return Math.max(1, Math.min(12, new Date().getMonth() + 1));
}

export function KPIExportModal({
  isOpen,
  onClose,
  projects,
  manualKPIs,
  selectedYear,
  allowedEmployees,
  initialEmployee,
  teamUsers,
}: KPIExportModalProps) {
  const resolvedYear =
    selectedYear && selectedYear !== 'All' ? selectedYear : String(new Date().getFullYear());

  const [selectedPic, setSelectedPic] = useState<string>(
    initialEmployee || allowedEmployees[0] || ''
  );
  const [upToMonth, setUpToMonth] = useState<number>(3);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportedFile, setExportedFile] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const nextPic =
      initialEmployee && allowedEmployees.includes(initialEmployee)
        ? initialEmployee
        : allowedEmployees[0] || '';
    setSelectedPic(nextPic);
    setUpToMonth(getDefaultCutoffMonth(projects, nextPic, resolvedYear));
    setExportError('');
    setExportedFile('');
  }, [isOpen, initialEmployee, allowedEmployees, projects, resolvedYear]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  const activeEmployee = useMemo(
    () => getUserByPicKey(selectedPic, teamUsers),
    [selectedPic, teamUsers]
  );

  const summarySheetName = useMemo(
    () => resolveIppSummarySheetName(activeEmployee, selectedPic),
    [activeEmployee, selectedPic]
  );

  const previewStats = useMemo(() => {
    if (!selectedPic) {
      return {
        completedCount: 0,
        kaizenCount: 0,
        slaCount: 0,
        costTrialTotal: 0,
        monthsWithProjects: 0,
      };
    }
    const ippProjects = selectIppProjects(projects, selectedPic, resolvedYear, upToMonth);
    const monthsWithProjects = new Set(ippProjects.map((p) => p.completionMonth)).size;

    let kaizenCount = 0;
    let slaCount = 0;
    for (let m = 1; m <= upToMonth; m++) {
      const mData = getMonthSupportData(manualKPIs, selectedPic, resolvedYear, MONTHS[m - 1]);
      if (mData) {
        kaizenCount += (mData.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
        slaCount += (mData.slaEntries || []).filter((s) => s.desc.trim().length > 0).length;
      }
    }

    const costTotals = computeMonthlyCostTrialTotals(
      projects,
      manualKPIs,
      selectedPic,
      resolvedYear,
      upToMonth
    );
    const costTrialTotal = costTotals.reduce((sum, item) => sum + item.total, 0);

    return {
      completedCount: ippProjects.length,
      kaizenCount,
      slaCount,
      costTrialTotal,
      monthsWithProjects,
    };
  }, [projects, manualKPIs, selectedPic, resolvedYear, upToMonth]);

  if (!isOpen) return null;

  const handleEmployeeChange = (nextPic: string) => {
    setSelectedPic(nextPic);
    setUpToMonth(getDefaultCutoffMonth(projects, nextPic, resolvedYear));
    setExportError('');
    setExportedFile('');
  };

  const handleDownload = async () => {
    if (!selectedPic || isExporting) return;
    setIsExporting(true);
    setExportError('');
    setExportedFile('');
    try {
      const { exportIPPToExcel } = await import('../ippExport');
      const filename = await exportIPPToExcel({
        projects,
        manualKPIs,
        picKey: selectedPic,
        year: resolvedYear,
        upToMonth,
        employee: activeEmployee,
      });
      setExportedFile(filename);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat file Excel IPP. Silakan coba lagi.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const sheetTabs = [
    summarySheetName,
    '1. Quality of MTRI',
    '2. Productivity & Imp. Level',
    '3. Maintaining MTRI System Std.',
    'Cost Trial',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kpi-export-modal-title"
      data-testid="kpi-export-modal"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 bg-[#FBFBFD] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="kpi-export-modal-title"
                className="text-sm sm:text-base font-bold text-slate-900 tracking-tight"
              >
                Export IPP Achievement Performance
              </h2>
              <p className="text-[11px] text-slate-500">
                Format resmi 5 sheet dengan rumus Excel aktif &amp; grafik Cost Trial
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup modal export IPP"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {exportError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{exportError}</span>
            </div>
          )}

          {exportedFile && (
            <div
              role="status"
              data-testid="kpi-export-success"
              className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div>File IPP berhasil diunduh:</div>
                <div className="font-mono text-[11px] text-emerald-900 truncate mt-0.5">
                  {exportedFile}
                </div>
              </div>
            </div>
          )}

          {/* Employee & Period Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label
                htmlFor="ipp-export-employee"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Karyawan / PIC
              </label>
              {allowedEmployees.length <= 1 ? (
                <div className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                  {selectedPic ? formatEmployeeLabel(selectedPic, teamUsers) : '—'}
                </div>
              ) : (
                <select
                  id="ipp-export-employee"
                  value={selectedPic}
                  onChange={(e) => handleEmployeeChange(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 cursor-pointer"
                >
                  {allowedEmployees.map((emp) => (
                    <option key={emp} value={emp}>
                      {formatEmployeeLabel(emp, teamUsers)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="ipp-export-month"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Sampai Bulan ({resolvedYear})
              </label>
              <select
                id="ipp-export-month"
                value={upToMonth}
                onChange={(e) => {
                  setUpToMonth(Number(e.target.value));
                  setExportedFile('');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 cursor-pointer"
              >
                {IPP_MONTHS_ID.map((label, idx) => (
                  <option key={label} value={idx + 1}>
                    {idx + 1}. {label} {resolvedYear}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Employee Identity Card */}
          <div
            data-testid="ipp-export-identity"
            className="p-3.5 rounded-xl bg-[#F7F8FA] border border-slate-200/80 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">
                {activeEmployee?.fullName || selectedPic || '—'}
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#4338CA] bg-[#EEF0FF] px-2 py-0.5 rounded">
                Tab 1: {summarySheetName}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-slate-400 block">NIK</span>
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {activeEmployee?.nik || 'Belum diisi'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Jabatan</span>
                <span className="font-medium text-slate-700 truncate block">
                  {activeEmployee?.title || activeEmployee?.role || '—'}
                </span>
              </div>
            </div>
            {!activeEmployee?.nik && (
              <p className="text-[10.5px] text-amber-700 bg-amber-50/80 border border-amber-200/80 rounded-md px-2.5 py-1.5">
                NIK belum diatur untuk karyawan ini. Anda tetap bisa export, atau lengkapi NIK di menu <strong>Tim &amp; Akun</strong>.
              </p>
            )}
          </div>

          {/* Live Data Preview */}
          <div className="grid grid-cols-3 gap-2.5 tabular-nums">
            <div className="p-3 rounded-lg border border-slate-200/80 bg-white">
              <div className="text-[10.5px] font-medium text-slate-500">Project Completed</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {previewStats.completedCount}
              </div>
              <div className="text-[10px] text-slate-400">
                di {previewStats.monthsWithProjects} bulan (Jan–{IPP_MONTHS_ID[upToMonth - 1].slice(0, 3)})
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-white">
              <div className="text-[10.5px] font-medium text-slate-500">Kaizen &amp; SLA</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {previewStats.kaizenCount} / {previewStats.slaCount}
              </div>
              <div className="text-[10px] text-slate-400">entri tercatat</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-white">
              <div className="text-[10.5px] font-medium text-slate-500">Cost Trial</div>
              <div className="text-sm font-bold text-emerald-700 mt-1 truncate">
                Rp {previewStats.costTrialTotal.toLocaleString('id-ID')}
              </div>
              <div className="text-[10px] text-slate-400">termasuk grafik PNG</div>
            </div>
          </div>

          {/* 5-Sheet Structure Overview */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <Layers className="w-3.5 h-3.5 text-[#5B52F0]" />
              <span>5 Worksheet dalam Workbook (.xlsx):</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sheetTabs.map((tab) => (
                <span
                  key={tab}
                  className="text-[10.5px] font-medium text-slate-600 bg-slate-100 border border-slate-200/70 px-2 py-0.5 rounded-md"
                >
                  {tab}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-[#FBFBFD] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={!selectedPic || isExporting}
            onClick={handleDownload}
            data-testid="ipp-export-download-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#5B52F0] hover:bg-[#4C43DB] disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Menyiapkan Excel...
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                Download IPP Excel (.xlsx)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
