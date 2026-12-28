import React, { useEffect, useMemo, useState } from 'react';
import {
  STALE_CHUNK_USER_MESSAGE,
  isDynamicImportError,
  recoverFromStaleChunk,
} from '../utils/chunkRecovery';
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
import { useFeedback } from './FeedbackProvider';
import {
  IPP_MONTHS_ID,
  computeMonthlyCostTrialTotals,
  resolveIppSummarySheetName,
  selectIppProjects,
} from '../ippHelpers';
import {
  isSectionHeadUser,
  selectSectionClosedProjects,
} from '../sectionHeadKpi';
import {
  isImpStaffUser,
  selectImpStaffClosedProjects,
} from '../impStaffKpi';
import {
  isRtlStaffUser,
  selectRtlStaffClosedProjects,
} from '../rtlStaffKpi';
import {
  isRtlSectionHeadUser,
  selectRtlSectionHeadProjects,
} from '../rtlSectionHeadKpi';
import {
  collectNplCostTrialForms,
  computeCostTrialFormTotal,
  isNplStaffUser,
  selectNplStaffClosedProjects,
} from '../nplStaffKpi';
import { resolveEffectiveKPIProjects } from '../ippReconcile';
import { resolveProjectKpiDate } from '../utils';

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
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string,
  teamUsers: UserAccount[]
): number {
  const emp = getUserByPicKey(picKey, teamUsers);
  const isRtlSH = isRtlSectionHeadUser(emp);
  const isRtlStaff = isRtlStaffUser(emp);
  const isSH = !isRtlSH && isSectionHeadUser(emp);
  const { projects: effProjects } = resolveEffectiveKPIProjects(projects, picKey, manualKPIs, year, {
    isSectionHead: isSH || isRtlSH,
  });
  if (isRtlSH) {
    const { closedRows } = selectRtlSectionHeadProjects(effProjects, year, 12, {
      includeOnGoingSlots: false,
      manualKPIs,
      shPicKey: picKey,
    });
    if (closedRows.length > 0) {
      return Math.max(...closedRows.map((r) => (r.monthIndex ?? 0) + 1));
    }
    return 12;
  }
  if (isRtlStaff) {
    const rtlClosed = selectRtlStaffClosedProjects(effProjects, picKey, year, 12, manualKPIs);
    if (rtlClosed.length > 0) {
      return Math.max(...rtlClosed.map((r) => r.monthIndex + 1));
    }
    return 12;
  }
  if (isSH && emp && emp.section !== 'All') {
    const sectionClosed = selectSectionClosedProjects(effProjects, emp.section, year);
    const months = sectionClosed
      .map((p) => {
        const d = resolveProjectKpiDate(p);
        return d && d.includes('-') ? Number(d.split('-')[1]) : 0;
      })
      .filter((m) => m >= 1 && m <= 12);
    if (months.length > 0) return Math.max(...months);
  }
  if (isImpStaffUser(emp)) {
    const impClosed = selectImpStaffClosedProjects(effProjects, picKey, year, 12);
    if (impClosed.length > 0) {
      return Math.max(...impClosed.map((item) => item.monthIndex + 1));
    }
  }
  if (isNplStaffUser(emp)) {
    const nplClosed = selectNplStaffClosedProjects(effProjects, picKey, year, 12);
    if (nplClosed.length > 0) {
      return Math.max(...nplClosed.map((item) => item.monthIndex + 1));
    }
    return 12;
  }
  const allCompleted = selectIppProjects(effProjects, picKey, year, 12);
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
  const { showToast } = useFeedback();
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
    setUpToMonth(getDefaultCutoffMonth(projects, manualKPIs, nextPic, resolvedYear, teamUsers));
    setExportError('');
    setExportedFile('');
  }, [isOpen, initialEmployee, allowedEmployees, projects, manualKPIs, resolvedYear, teamUsers]);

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

  const isRtlSectionHead = isRtlSectionHeadUser(activeEmployee);
  const isRtlStaff = isRtlStaffUser(activeEmployee);
  const isSectionHead = !isRtlSectionHead && isSectionHeadUser(activeEmployee);
  const isImpStaff = isImpStaffUser(activeEmployee);
  const isNplStaff = isNplStaffUser(activeEmployee);

  const { projects: effectiveProjects, snapshotInfo } = useMemo(
    () =>
      resolveEffectiveKPIProjects(projects, selectedPic, manualKPIs, resolvedYear, {
        isSectionHead: isSectionHead || isRtlSectionHead,
      }),
    [projects, selectedPic, manualKPIs, resolvedYear, isSectionHead, isRtlSectionHead]
  );

  const summarySheetName = useMemo(
    () =>
      isRtlSectionHead
        ? 'Section Head RTL'
        : isRtlStaff
        ? 'RTL-Sr Staff'
        : isSectionHead
        ? 'SH'
        : isImpStaff
        ? `IPP Sr Staff ${resolvedYear}`
        : isNplStaff
        ? 'Scorecard'
        : resolveIppSummarySheetName(activeEmployee, selectedPic),
    [isRtlSectionHead, isRtlStaff, isSectionHead, isImpStaff, isNplStaff, resolvedYear, activeEmployee, selectedPic]
  );

  const previewStats = useMemo(() => {
    if (!selectedPic) {
      return {
        completedCount: 0,
        onGoingCount: 0,
        kaizenCount: 0,
        slaCount: 0,
        costTrialTotal: 0,
        projectCostCount: 0,
        monthsWithProjects: 0,
      };
    }

    if (isRtlSectionHead && activeEmployee) {
      const { closedRows, onGoingRows } = selectRtlSectionHeadProjects(
        effectiveProjects,
        resolvedYear,
        upToMonth,
        { includeOnGoingSlots: true, manualKPIs, shPicKey: selectedPic }
      );
      const monthsWithProjects = new Set(
        closedRows.map((r) => r.monthIndex).filter((m): m is number => m !== null)
      ).size;
      let kaizenCount = 0;
      let slaCount = 0;
      let costTrialTotal = 0;
      let projectCostCount = 0;
      closedRows.forEach((r) => {
        if (r.costBudgetRp !== null || r.costActualRp !== null) {
          projectCostCount++;
          costTrialTotal += Number(r.costActualRp || 0);
        }
      });
      for (let m = 1; m <= upToMonth; m++) {
        const mData = getMonthSupportData(manualKPIs, selectedPic, resolvedYear, MONTHS[m - 1]);
        if (mData) {
          kaizenCount += (mData.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
          slaCount += (mData.rtlSectionHead?.slaActivities || []).length || (mData.slaEntries || []).length;
        }
      }
      return {
        completedCount: closedRows.length,
        onGoingCount: onGoingRows.length,
        kaizenCount,
        slaCount,
        costTrialTotal,
        projectCostCount,
        monthsWithProjects,
      };
    }

    if (isRtlStaff) {
      const rtlClosed = selectRtlStaffClosedProjects(
        effectiveProjects,
        selectedPic,
        resolvedYear,
        upToMonth,
        manualKPIs
      );
      const monthsWithProjects = new Set(rtlClosed.map((r) => r.monthIndex)).size;
      let kaizenCount = 0;
      let slaCount = 0;
      for (let m = 1; m <= upToMonth; m++) {
        const mData = getMonthSupportData(manualKPIs, selectedPic, resolvedYear, MONTHS[m - 1]);
        if (mData) {
          kaizenCount += (mData.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
          slaCount += (mData.rtlStaff?.slaActivities || []).length || (mData.slaEntries || []).length;
        }
      }
      return {
        completedCount: rtlClosed.length,
        onGoingCount: 0,
        kaizenCount,
        slaCount,
        costTrialTotal: 0,
        projectCostCount: 0,
        monthsWithProjects,
      };
    }

    if (isSectionHead && activeEmployee && activeEmployee.section !== 'All') {
      const section = activeEmployee.section;
      const sectionClosed = selectSectionClosedProjects(effectiveProjects, section, resolvedYear).filter(
        (p) => {
          const d = resolveProjectKpiDate(p);
          const m = d && d.includes('-') ? Number(d.split('-')[1]) : 0;
          return m >= 1 && m <= upToMonth;
        }
      );
      const monthsWithProjects = new Set(
        sectionClosed
          .map((p) => {
            const d = resolveProjectKpiDate(p);
            return d && d.includes('-') ? Number(d.split('-')[1]) : 0;
          })
          .filter((m) => m >= 1 && m <= 12)
      ).size;

      const memberPics = Array.from(
        new Set([
          activeEmployee.picKey.trim().toUpperCase(),
          ...teamUsers
            .filter((u) => u.section === section && u.status !== 'inactive')
            .map((u) => u.picKey.trim().toUpperCase()),
        ])
      );

      let kaizenCount = 0;
      let slaCount = 0;
      let projectCostCount = 0;
      let costTrialTotal = 0;
      for (let m = 1; m <= upToMonth; m++) {
        const monthKey = MONTHS[m - 1];
        memberPics.forEach((pk) => {
          const mData = getMonthSupportData(manualKPIs, pk, resolvedYear, monthKey);
          if (mData) {
            kaizenCount += (mData.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
            slaCount += (mData.slaEntries || []).filter((s) => s.desc.trim().length > 0).length;
          }
        });
        const shMonth = getMonthSupportData(manualKPIs, selectedPic, resolvedYear, monthKey);
        const costItems = shMonth?.sectionHead?.projectCostItems || [];
        projectCostCount += costItems.length;
        costTrialTotal += costItems.reduce((sum, item) => sum + (Number(item.actualCost) || 0), 0);
      }

      return {
        completedCount: sectionClosed.length,
        kaizenCount,
        slaCount,
        costTrialTotal,
        projectCostCount,
        monthsWithProjects,
      };
    }

    if (isNplStaff) {
      const nplClosed = selectNplStaffClosedProjects(
        effectiveProjects,
        selectedPic,
        resolvedYear,
        upToMonth
      );
      const monthsWithProjects = new Set(nplClosed.map((r) => r.monthIndex)).size;
      let kaizenCount = 0;
      let slaCount = 0;
      for (let m = 1; m <= upToMonth; m++) {
        const mData = getMonthSupportData(manualKPIs, selectedPic, resolvedYear, MONTHS[m - 1]);
        if (mData) {
          kaizenCount += (mData.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
          slaCount += (mData.slaEntries || []).filter((s) => s.desc.trim().length > 0).length;
        }
      }
      const nplCostForms = collectNplCostTrialForms(manualKPIs, selectedPic, resolvedYear);
      const costTrialTotal = nplCostForms.reduce(
        (sum, form) => sum + computeCostTrialFormTotal(form),
        0
      );
      return {
        completedCount: nplClosed.length,
        onGoingCount: 0,
        kaizenCount,
        slaCount,
        costTrialTotal,
        projectCostCount: nplCostForms.length,
        monthsWithProjects,
      };
    }

    const ippProjects = isImpStaff
      ? selectImpStaffClosedProjects(effectiveProjects, selectedPic, resolvedYear, upToMonth).map((x) => ({
          completionMonth: x.monthIndex + 1,
        }))
      : selectIppProjects(effectiveProjects, selectedPic, resolvedYear, upToMonth);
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
      effectiveProjects,
      manualKPIs,
      selectedPic,
      resolvedYear,
      upToMonth
    );
    const costTrialTotal = costTotals.reduce((sum, item) => sum + item.total, 0);

      return {
        completedCount: ippProjects.length,
        onGoingCount: 0,
        kaizenCount,
        slaCount,
        costTrialTotal,
        projectCostCount: 0,
        monthsWithProjects,
      };
    }, [effectiveProjects, manualKPIs, selectedPic, resolvedYear, upToMonth, isRtlSectionHead, isRtlStaff, isSectionHead, isImpStaff, isNplStaff, activeEmployee, teamUsers]);

  if (!isOpen) return null;

  const handleEmployeeChange = (nextPic: string) => {
    setSelectedPic(nextPic);
    setUpToMonth(getDefaultCutoffMonth(projects, manualKPIs, nextPic, resolvedYear, teamUsers));
    setExportError('');
    setExportedFile('');
  };

  const handleDownload = async () => {
    if (!selectedPic || isExporting) return;
    setIsExporting(true);
    setExportError('');
    setExportedFile('');
    try {
      if (isRtlSectionHead && activeEmployee) {
        const { exportRtlSectionHeadIPPToExcel } = await import('../ippRtlSectionHeadExport');
        const managerUser = teamUsers.find((u) => u.role === 'Manager R&D' && u.status !== 'inactive');
        const filename = await exportRtlSectionHeadIPPToExcel({
          projects: effectiveProjects,
          manualKPIs,
          shUser: activeEmployee,
          year: resolvedYear,
          upToMonth,
          teamUsers,
          managerName: managerUser?.fullName || 'Manager R&D',
          includeOnGoingSlots: true,
        });
        setExportedFile(filename);
      } else if (isRtlStaff) {
        const { exportRtlStaffIPPToExcel } = await import('../ippRtlStaffExport');
        const managerUser = teamUsers.find((u) => u.role === 'Manager R&D' && u.status !== 'inactive');
        const shRtl = teamUsers.find((u) => u.section === 'RTL' && u.role === 'Section Head' && u.status !== 'inactive');
        const filename = await exportRtlStaffIPPToExcel({
          projects: effectiveProjects,
          manualKPIs,
          picKey: selectedPic,
          year: resolvedYear,
          upToMonth,
          employee: activeEmployee,
          sectionHeadName: shRtl?.fullName || 'Rifky Dwi Ananda',
          managerName: managerUser?.fullName || 'Manager R&D',
        });
        setExportedFile(filename);
      } else if (isSectionHead && activeEmployee) {
        const { exportSectionHeadIPPToExcel } = await import('../ippSectionHeadExport');
        const managerUser = teamUsers.find((u) => u.role === 'Manager R&D' && u.status !== 'inactive');
        const filename = await exportSectionHeadIPPToExcel({
          projects: effectiveProjects,
          manualKPIs,
          shUser: activeEmployee,
          year: resolvedYear,
          upToMonth,
          teamUsers,
          managerName: managerUser?.fullName || 'Dyah Ayu Paramitha',
        });
        setExportedFile(filename);
      } else if (isImpStaff) {
        const { exportImpStaffIPPToExcel } = await import('../ippImpStaffExport');
        const filename = await exportImpStaffIPPToExcel({
          projects: effectiveProjects,
          manualKPIs,
          picKey: selectedPic,
          year: resolvedYear,
          upToMonth,
          employee: activeEmployee,
          teamUsers,
        });
        setExportedFile(filename);
      } else if (isNplStaff) {
        const { exportNplStaffIPPToExcel } = await import('../ippNplStaffExport');
        const managerUser = teamUsers.find((u) => u.role === 'Manager R&D' && u.status !== 'inactive');
        const shNpl = teamUsers.find(
          (u) => u.section === 'NPL' && u.role === 'Section Head' && u.status !== 'inactive'
        );
        const filename = await exportNplStaffIPPToExcel({
          projects: effectiveProjects,
          manualKPIs,
          picKey: selectedPic,
          year: resolvedYear,
          upToMonth,
          employee: activeEmployee,
          sectionHeadName: shNpl?.fullName || 'Rini Hapsari',
          managerName: managerUser?.fullName || 'Diyah Tantri Fridahni',
        });
        setExportedFile(filename);
      } else {
        const { exportIPPToExcel } = await import('../ippExport');
        const filename = await exportIPPToExcel({
          projects: effectiveProjects,
          manualKPIs,
          picKey: selectedPic,
          year: resolvedYear,
          upToMonth,
          employee: activeEmployee,
        });
        setExportedFile(filename);
      }
      showToast({
        tone: 'success',
        title: 'Export Excel IPP berhasil diunduh',
        description: `${activeEmployee?.fullName || selectedPic} · Tahun ${resolvedYear}`,
      });
    } catch (err) {
      if (isDynamicImportError(err)) {
        const reloading = await recoverFromStaleChunk(err);
        if (reloading) return;
        setExportError(STALE_CHUNK_USER_MESSAGE);
      } else {
        setExportError(
          err instanceof Error
            ? err.message
            : 'Gagal membuat file Excel IPP. Silakan coba lagi.'
        );
      }
    } finally {
      setIsExporting(false);
    }
  };

  const sheetTabs = isRtlSectionHead
    ? ['Section Head RTL (Scorecard B:AR + 12 Tabel Rumus AU:BH + Slot On-Going 1A)']
    : isRtlStaff
    ? [
        'RTL-Sr Staff',
        '1_Formulation_Sensory',
        '2_Prod_Improv_SLA',
        '3_Maintaining_RTL_Std',
        'Improvement',
      ]
    : isSectionHead
    ? ['SH (Scorecard H1 & H2 + Rincian Tim H1 AD:AN & H2 AQ:BA)']
    : isImpStaff
    ? [
        summarySheetName,
        '1. Quality of PPRI',
        '2. Productivity & Imp. Level',
        '3. Maintaining PPRI System Std.',
        'Cost Trial',
        'Improvement',
      ]
    : isNplStaff
    ? [
        'Scorecard',
        '1. NPL Dev Project',
        '2. NPL Dev Operation',
        '3. Sensory & Report',
        '4. Maintaining NPL System Std.',
        'NPL Launch',
        'Cost Trial',
      ]
    : [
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
                {isRtlSectionHead
                  ? 'Format resmi 1 sheet Section Head RTL (12 indikator, kumulatif Jan–Des, slot dinamis On-Going 1A) dengan rumus Excel aktif'
                  : isRtlStaff
                  ? 'Format resmi 5 sheet RTL Sr. Staff (Lampiran B: Scorecard #1D41D5, Detail #7DF62A, Direct Link 3B1 & Improvement) dengan rumus Excel aktif'
                  : isSectionHead
                  ? 'Format resmi 1 sheet SH berdampingan (Scorecard H1 & H2 + Rincian Tim) dengan rumus Excel aktif'
                  : isImpStaff
                  ? 'Format resmi 6 sheet IMP PPRI (termasuk tabel Improvement & rumus Excel aktif)'
                  : isNplStaff
                  ? 'Format resmi 7 sheet NPL Sr. Staff (Lampiran B: Scorecard, Dev Project/Operation, Sensory & Report, Maintaining Std, NPL Launch & Cost Trial dinamis)'
                  : 'Format resmi 5 sheet dengan rumus Excel aktif & grafik Cost Trial'}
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
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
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
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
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
              <span className="font-mono text-[11px] font-semibold text-[#B91C26] bg-[#FEF2F2] px-2 py-0.5 rounded">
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
              <div className="text-[10.5px] font-medium text-slate-500">
                {isRtlSectionHead
                  ? 'Project RTL Closed'
                  : isSectionHead
                  ? `Project Tim ${activeEmployee?.section}`
                  : 'Project Completed'}
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {previewStats.completedCount}
              </div>
              <div className="text-[10px] text-slate-400">
                {isRtlSectionHead && (previewStats.onGoingCount || 0) > 0
                  ? `+ ${previewStats.onGoingCount} slot On-Going 1A`
                  : `di ${previewStats.monthsWithProjects} bulan (Jan–${IPP_MONTHS_ID[upToMonth - 1].slice(0, 3)})`}
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-white">
              <div className="text-[10.5px] font-medium text-slate-500">
                {isSectionHead || isRtlSectionHead ? 'Kaizen & SLA Tim' : 'Kaizen & SLA'}
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {previewStats.kaizenCount} / {previewStats.slaCount}
              </div>
              <div className="text-[10px] text-slate-400">
                {isSectionHead || isRtlSectionHead ? 'agregasi section' : 'entri tercatat'}
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-white">
              <div className="text-[10.5px] font-medium text-slate-500">
                {isRtlSectionHead
                  ? 'RTL Project Cost (1B)'
                  : isRtlStaff
                  ? 'Struktur Format'
                  : isSectionHead
                  ? 'Project Cost (1b)'
                  : 'Cost Trial'}
              </div>
              <div className="text-sm font-bold text-emerald-700 mt-1 truncate">
                {isRtlStaff
                  ? '5 Sheet RTL'
                  : `Rp ${previewStats.costTrialTotal.toLocaleString('id-ID')}`}
              </div>
              <div className="text-[10px] text-slate-400">
                {isRtlStaff
                  ? '11 indikator · Lampiran B + Improvement'
                  : isNplStaff
                  ? `${previewStats.projectCostCount} form Cost Trial (SUM dinamis)`
                  : isSectionHead || isRtlSectionHead
                  ? `${previewStats.projectCostCount} item tercatat`
                  : 'termasuk grafik PNG'}
              </div>
            </div>
          </div>

          {/* Worksheet Structure Overview */}
          <div className="space-y-1.5">
            {snapshotInfo.isActive && (
              <p className="text-[10.5px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-md px-2.5 py-1.5">
                Export menggunakan <strong>Snapshot KPI aktif</strong> ({snapshotInfo.meta?.totalProjects ?? snapshotInfo.snapshotProjects.length} proyek).
              </p>
            )}

            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <Layers className="w-3.5 h-3.5 text-[#D9232E]" />
              <span>
                {isRtlSectionHead
                  ? '1 Worksheet Section Head RTL dalam Workbook (.xlsx):'
                  : isRtlStaff
                  ? '5 Worksheet RTL Sr. Staff dalam Workbook (.xlsx):'
                  : isSectionHead
                  ? '1 Worksheet Section Head dalam Workbook (.xlsx):'
                  : isImpStaff
                  ? '6 Worksheet IMP PPRI dalam Workbook (.xlsx):'
                  : isNplStaff
                  ? '7 Worksheet NPL Sr. Staff dalam Workbook (.xlsx):'
                  : '5 Worksheet dalam Workbook (.xlsx):'}
              </span>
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#D9232E] hover:bg-[#B91C26] disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
