import React, { useState } from 'react';
import { ArrowUpRight, CheckCircle2, ClipboardCheck, UserCheck } from 'lucide-react';
import { Project } from '../../types';
import { KPIGovernanceAudit } from '../../utils/dashboardAnalytics';
import { cn } from '../../utils';

interface KPIGovernancePanelProps {
  audit: KPIGovernanceAudit;
  onOpenProject: (project: Project) => void;
  onNavigateToSupport: (picKey: string, month: string) => void;
  onFilterMissingReview: () => void;
}

export function KPIGovernancePanel({
  audit,
  onOpenProject,
  onNavigateToSupport,
  onFilterMissingReview,
}: KPIGovernancePanelProps) {
  const [showAllSupport, setShowAllSupport] = useState(false);

  const topMissingProjects = audit.missingQualitativeProjects.slice(0, 5);
  const topWeakest = audit.weakestComponents.slice(0, 5);
  const weakestLead = topWeakest[0];
  const visibleSupportEmployees = showAllSupport
    ? audit.missingSupportEmployees
    : audit.missingSupportEmployees.slice(0, 4);

  return (
    <section
      aria-label="Tata Kelola & Pending Review KPI"
      className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Pending Review &amp; Kelengkapan Penilaian KPI
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pastikan penilaian Benefit, Sensoric, Behavior, dan Support Data terisi agar skor KPI tim mencerminkan performa aktual
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
          Bulan acuan: {audit.referenceMonthName}
        </span>
      </div>

      {/* Concise Executive Summary Strip */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-3 border-b border-slate-100 text-xs text-slate-600 tabular-nums">
        <span>
          Belum dinilai:{' '}
          <strong className={audit.missingQualitativeProjects.length > 0 ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
            {audit.missingQualitativeProjects.length} project
          </strong>
        </span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>
          Belum input {audit.referenceMonthName}:{' '}
          <strong className={audit.missingSupportEmployees.length > 0 ? 'text-slate-900 font-semibold' : 'text-emerald-700 font-semibold'}>
            {audit.missingSupportEmployees.length} PIC
          </strong>
        </span>
        {weakestLead && (
          <>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Indikator terlemah:{' '}
              <strong className={weakestLead.avgAch < 50 ? 'text-rose-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {weakestLead.label} ({weakestLead.avgAch}%)
              </strong>
            </span>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:gap-6">
        {/* Column 1: Completed projects missing Benefit / Sensoric */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <ClipboardCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Project Selesai Belum Dinilai</span>
            </div>
            <span className="text-xs font-bold text-amber-700 tabular-nums">
              {audit.missingQualitativeProjects.length}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 tabular-nums">
            Belum isi Benefit: {audit.missingBenefitCount} · Belum isi Sensoric: {audit.missingSensoricCount}
          </p>

          {topMissingProjects.length === 0 ? (
            <div className="py-3 flex items-center gap-2 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Semua project selesai sudah memiliki nilai Benefit &amp; Sensoric.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {topMissingProjects.map((entry) => {
                const missingLabel =
                  entry.missingBenefit && entry.missingSensoric
                    ? 'Benefit & Sensoric kosong'
                    : entry.missingBenefit
                    ? 'Benefit kosong'
                    : 'Sensoric kosong';
                return (
                  <button
                    key={entry.project.id}
                    type="button"
                    onClick={() => onOpenProject(entry.project)}
                    className="w-full py-2 text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors flex items-start justify-between gap-2 group cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 group-hover:text-[#5B52F0] truncate">
                        {entry.project.kodeProject} · {entry.project.namaProject}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {entry.project.pic || 'TBD'} ·{' '}
                        <span className="text-amber-700 font-medium">{missingLabel}</span>
                      </div>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#5B52F0] shrink-0 mt-0.5" />
                  </button>
                );
              })}
            </div>
          )}

          {audit.missingQualitativeProjects.length > 5 && (
            <button
              type="button"
              onClick={onFilterMissingReview}
              className="text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] text-left cursor-pointer"
            >
              Lihat semua ({audit.missingQualitativeProjects.length}) di Projects Hub →
            </button>
          )}
        </div>

        {/* Column 2: Missing monthly Behavior / Support Data */}
        <div className="flex flex-col gap-2.5 pt-4 border-t border-slate-100 lg:pt-0 lg:border-t-0 lg:border-l lg:border-slate-100 lg:pl-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <UserCheck className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
              <span>Input Support &amp; Behavior ({audit.referenceMonthName})</span>
            </div>
            <span className="text-xs font-bold text-slate-800 tabular-nums">
              {audit.missingSupportEmployees.length} PIC
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Klik nama PIC untuk langsung melengkapi penilaian di menu Support Data KPI.
          </p>

          {audit.missingSupportEmployees.length === 0 ? (
            <div className="py-3 flex items-center gap-2 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Seluruh PIC aktif sudah lengkap input bulan {audit.referenceMonthName}.</span>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {visibleSupportEmployees.map((emp) => {
                  const gaps: string[] = [];
                  if (emp.missingBehavior) gaps.push('Behavior');
                  if (emp.missingDocScore) gaps.push('Doc');
                  if (emp.missingKaizen) gaps.push('Kaizen');
                  if (emp.missingSla) gaps.push('SLA');

                  return (
                    <button
                      key={emp.picKey}
                      type="button"
                      onClick={() => onNavigateToSupport(emp.picKey, audit.referenceMonthName)}
                      className="w-full py-2 text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors flex items-center justify-between gap-2 group cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 group-hover:text-[#5B52F0] truncate">
                          {emp.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          Belum isi: {gaps.join(' · ')}
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#5B52F0] shrink-0" />
                    </button>
                  );
                })}
              </div>

              {audit.missingSupportEmployees.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllSupport((prev) => !prev)}
                  className="text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] text-left cursor-pointer"
                >
                  {showAllSupport
                    ? 'Tampilkan lebih ringkas'
                    : `Lihat semua (${audit.missingSupportEmployees.length} PIC)`}
                </button>
              )}
            </>
          )}
        </div>

        {/* Column 3: Weakest KPI Components for Coaching */}
        <div className="flex flex-col gap-2.5 pt-4 border-t border-slate-100 lg:pt-0 lg:border-t-0 lg:border-l lg:border-slate-100 lg:pl-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900">
              Komponen KPI Terlemah (Fokus Coaching)
            </span>
            <span className="text-[11px] text-slate-500 shrink-0">Rata-rata Ach</span>
          </div>
          <p className="text-[11px] text-slate-500">
            5 indikator dengan pencapaian terendah pada cakupan filter saat ini.
          </p>

          <div className="space-y-2.5">
            {topWeakest.map((comp) => {
              const barColor =
                comp.avgAch >= 80
                  ? 'bg-emerald-500'
                  : comp.avgAch >= 50
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
              const textColor =
                comp.avgAch >= 80
                  ? 'text-emerald-700'
                  : comp.avgAch >= 50
                  ? 'text-amber-700'
                  : 'text-rose-700';

              return (
                <div key={comp.key}>
                  <div className="flex items-center justify-between gap-2 text-xs mb-1 tabular-nums">
                    <span className="font-medium text-slate-700 truncate">
                      {comp.label}
                    </span>
                    <span className={cn('font-bold shrink-0', textColor)}>
                      {comp.avgAch}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={cn('h-full rounded-full transition-all duration-300', barColor)}
                      style={{ width: `${Math.max(4, comp.avgAch)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
