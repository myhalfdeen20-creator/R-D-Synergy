import React, { useState } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { Section } from '../../types';
import { SECTION_LABELS } from '../../auth/users';
import { SectionHealthRow } from '../../utils/dashboardAnalytics';
import { cn } from '../../utils';
import { useIsDesktop } from '../../hooks/useIsDesktop';

interface SectionScorecardPanelProps {
  rows: SectionHealthRow[];
  currentSection: Section;
  periodLabel?: string;
  onSelectSection: (section: Section) => void;
}

export function SectionScorecardPanel({
  rows,
  currentSection,
  periodLabel = 'YTD',
  onSelectSection,
}: SectionScorecardPanelProps) {
  const isDesktop = useIsDesktop();
  const [showEmptySections, setShowEmptySections] = useState(false);

  const activeRows = rows.filter(
    (r) => r.totalProjects > 0 || r.section === currentSection
  );
  const emptyRows = rows.filter(
    (r) => r.totalProjects === 0 && r.section !== currentSection
  );
  const visibleRows =
    showEmptySections || activeRows.length === 0 ? rows : activeRows;

  return (
    <section
      aria-label="Section Health Scorecard"
      className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-900">
            Perbandingan Kesehatan Section R&amp;D
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Klik section untuk memfilter seluruh Dashboard ke section terkait
          </p>
        </div>
        {currentSection !== 'All' && (
          <button
            type="button"
            onClick={() => onSelectSection('All')}
            className="text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Tampilkan semua section
          </button>
        )}
      </div>

      {!isDesktop ? (
        /* Mobile Card List (< md) */
        <div className="divide-y divide-slate-100 -mx-5 sm:-mx-6">
        {visibleRows.map((row) => {
          const isSelected = currentSection === row.section;
          const slaColor =
            row.totalProjects === 0
              ? 'text-slate-400'
              : row.onTimeSlaRate >= 85
              ? 'text-emerald-700'
              : row.onTimeSlaRate >= 70
              ? 'text-amber-700'
              : 'text-rose-700';

          return (
            <button
              key={row.section}
              type="button"
              onClick={() => onSelectSection(isSelected ? 'All' : row.section)}
              className={cn(
                'w-full px-5 sm:px-6 py-3.5 text-left transition-colors flex flex-col gap-2 cursor-pointer',
                isSelected ? 'bg-[#EEF0FF]/55' : 'hover:bg-slate-50/80 active:bg-slate-100/70'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {row.section}
                    </span>
                    {isSelected && (
                      <span className="text-[11px] font-semibold text-[#4338CA]">
                        · Dipilih
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {SECTION_LABELS[row.section]}
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1.5 border-t border-slate-100/80 tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">Total</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">
                    {row.totalProjects}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Selesai</div>
                  <div className="text-xs font-bold text-slate-800 mt-0.5">
                    {row.completedCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">SLA</div>
                  <div className={cn('text-xs font-bold mt-0.5', slaColor)}>
                    {row.totalProjects > 0 ? `${row.onTimeSlaRate.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-500">Avg KPI {periodLabel}</div>
                  <div className="text-xs font-bold text-slate-800 mt-0.5">
                    {row.totalProjects > 0 ? row.avgKpiYtd.toFixed(1) : '—'}
                  </div>
                </div>
              </div>

              {row.totalProjects > 0 && (
                <div className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1.5">
                  <span>On-Going {row.ongoingCount}</span>
                  <span aria-hidden="true">·</span>
                  <span className={row.overdueCount > 0 ? 'text-rose-700 font-semibold' : ''}>
                    Overdue {row.overdueCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={row.activeDelayDays > 0 ? 'text-rose-700 font-semibold' : ''}>
                    Delay {row.activeDelayDays} hr
                  </span>
                </div>
              )}
            </button>
          );
        })}
        </div>
      ) : (
        /* Desktop Table (>= md) */
        <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
        <table className="w-full text-left border-collapse min-w-[740px]">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
              <th className="py-2.5 pr-3 font-medium">Section</th>
              <th className="py-2.5 px-3 text-right font-medium">Total</th>
              <th className="py-2.5 px-3 text-right font-medium">Selesai</th>
              <th className="py-2.5 px-3 text-right font-medium">On-Going</th>
              <th className="py-2.5 px-3 text-right font-medium">Overdue</th>
              <th className="py-2.5 px-3 text-right font-medium">On-Time SLA</th>
              <th className="py-2.5 px-3 text-right font-medium">Delay Aktif</th>
              <th className="py-2.5 pl-3 text-right font-medium">Avg KPI {periodLabel}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.map((row) => {
              const isSelected = currentSection === row.section;
              const slaColor =
                row.totalProjects === 0
                  ? 'text-slate-400'
                  : row.onTimeSlaRate >= 85
                  ? 'text-emerald-700'
                  : row.onTimeSlaRate >= 70
                  ? 'text-amber-700'
                  : 'text-rose-700';

              return (
                <tr
                  key={row.section}
                  className={cn(
                    'transition-colors group',
                    isSelected ? 'bg-[#EEF0FF]/55' : 'hover:bg-slate-50/70'
                  )}
                >
                  <td className="py-3 pr-3">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectSection(isSelected ? 'All' : row.section)
                      }
                      className="text-left focus:outline-none cursor-pointer flex items-center gap-2"
                    >
                      <span className="font-mono text-xs font-semibold text-slate-900 group-hover:text-[#5B52F0]">
                        {row.section}
                      </span>
                      <span className="text-xs text-slate-500 truncate max-w-[180px]">
                        {SECTION_LABELS[row.section]}
                      </span>
                      <ArrowUpRight className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </button>
                  </td>
                  <td className="py-3 px-3 text-right text-xs font-semibold text-slate-900 tabular-nums">
                    {row.totalProjects}
                  </td>
                  <td className="py-3 px-3 text-right text-xs text-slate-700 tabular-nums">
                    {row.completedCount}{' '}
                    <span className="text-slate-400">({row.completionRate}%)</span>
                  </td>
                  <td className="py-3 px-3 text-right text-xs text-slate-700 tabular-nums">
                    {row.ongoingCount}
                  </td>
                  <td className="py-3 px-3 text-right text-xs font-semibold tabular-nums">
                    <span className={row.overdueCount > 0 ? 'text-rose-700' : 'text-slate-400'}>
                      {row.overdueCount}
                    </span>
                  </td>
                  <td className={cn('py-3 px-3 text-right text-xs font-semibold tabular-nums', slaColor)}>
                    {row.totalProjects > 0 ? `${row.onTimeSlaRate.toFixed(1)}%` : '—'}
                  </td>
                  <td className="py-3 px-3 text-right text-xs tabular-nums">
                    <span className={row.activeDelayDays > 0 ? 'font-semibold text-rose-700' : 'text-slate-400'}>
                      {row.activeDelayDays > 0 ? `${row.activeDelayDays} hr` : '0 hr'}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right text-xs font-semibold text-slate-800 tabular-nums">
                    {row.totalProjects > 0 ? row.avgKpiYtd.toFixed(1) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      {emptyRows.length > 0 && activeRows.length > 0 && (
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 truncate">
            {showEmptySections
              ? `Menampilkan semua ${rows.length} section`
              : `${emptyRows.length} section belum ada project (${emptyRows.map((r) => r.section).join(', ')})`}
          </span>
          <button
            type="button"
            onClick={() => setShowEmptySections((prev) => !prev)}
            aria-expanded={showEmptySections}
            className="inline-flex items-center gap-1 font-semibold text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{showEmptySections ? 'Sembunyikan' : 'Tampilkan'}</span>
            <ChevronDown
              className={cn(
                'w-3.5 h-3.5 transition-transform',
                showEmptySections && 'rotate-180'
              )}
            />
          </button>
        </div>
      )}
    </section>
  );
}
