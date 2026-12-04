import React from 'react';
import { ArrowUpRight, Users } from 'lucide-react';
import { Section } from '../../types';
import { TeamWorkloadRow } from '../../utils/dashboardAnalytics';
import { cn } from '../../utils';

interface TeamWorkloadPanelProps {
  rows: TeamWorkloadRow[];
  onInspectPIC: (picKey: string, section?: Section) => void;
}

export function TeamWorkloadPanel({ rows, onInspectPIC }: TeamWorkloadPanelProps) {
  const maxWeightedLoad = Math.max(1, ...rows.map((r) => r.weightedActiveLoad));

  return (
    <section
      aria-label="Team Workload & Capacity Matrix"
      className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Beban Kerja &amp; Kapasitas Tim (per PIC)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Bobot beban aktif dihitung berdasarkan kompleksitas (Heavy = 3, Medium = 2, Easy = 1) untuk deteksi overload
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-red-500 inline-block" />
            Heavy
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-blue-500 inline-block" />
            Medium
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-pink-500 inline-block" />
            Easy
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="py-8 text-center flex flex-col items-center gap-2">
          <Users className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-semibold text-slate-700">Belum ada data PIC pada cakupan filter ini</p>
          <p className="text-xs text-slate-500">Pilih cakupan Section atau Periode lain untuk melihat distribusi beban tim.</p>
        </div>
      ) : (
        <>
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100 -mx-4">
            {rows.map((row) => {
              const heavyWidth = ((row.activeHeavy * 3) / maxWeightedLoad) * 100;
              const medWidth = ((row.activeMedium * 2) / maxWeightedLoad) * 100;
              const easyWidth = ((row.activeEasy * 1) / maxWeightedLoad) * 100;

              const loadTextColor =
                row.loadLevel === 'Tinggi'
                  ? 'text-rose-700'
                  : row.loadLevel === 'Normal'
                  ? 'text-amber-700'
                  : 'text-emerald-700';

              const kpiColor =
                row.kpiYtd >= 80
                  ? 'text-emerald-700'
                  : row.kpiYtd >= 60
                  ? 'text-amber-700'
                  : 'text-rose-700';

              return (
                <button
                  key={row.picKey}
                  type="button"
                  onClick={() => onInspectPIC(row.picKey, row.section)}
                  aria-label={`Lihat project ${row.fullName}`}
                  className="w-full px-4 py-3.5 text-left hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors flex flex-col gap-2.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#EEF0FF] text-[#4338CA] text-xs font-bold flex items-center justify-center shrink-0">
                        {row.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-900 truncate flex items-center gap-1">
                          <span className="truncate">{row.fullName}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {row.picKey} · {row.section} · {row.totalProjects} total
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-xs font-bold text-slate-900">
                        {row.weightedActiveLoad} pt
                      </div>
                      <div className={cn('text-[11px] font-semibold', loadTextColor)}>
                        Beban {row.loadLevel}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums mb-1">
                      <span className="font-medium">{row.activeCount} project aktif</span>
                      <span className="text-slate-500">
                        {row.activeHeavy}H · {row.activeMedium}M · {row.activeEasy}E
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                      {row.activeHeavy > 0 && (
                        <div className="h-full bg-red-500" style={{ width: `${heavyWidth}%` }} />
                      )}
                      {row.activeMedium > 0 && (
                        <div className="h-full bg-blue-500" style={{ width: `${medWidth}%` }} />
                      )}
                      {row.activeEasy > 0 && (
                        <div className="h-full bg-pink-500" style={{ width: `${easyWidth}%` }} />
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100/80 tabular-nums">
                    <div>
                      <div className="text-[10px] text-slate-500">Overdue</div>
                      <div
                        className={cn(
                          'text-xs font-bold mt-0.5',
                          row.overdueCount > 0 ? 'text-rose-700' : 'text-slate-500'
                        )}
                      >
                        {row.overdueCount}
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
                      <div className="text-xs font-bold text-slate-800 mt-0.5">
                        {row.onTimeRate.toFixed(1)}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-500">KPI YTD</div>
                      <div className={cn('text-xs font-bold mt-0.5', kpiColor)}>
                        {row.kpiYtd.toFixed(1)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 pr-3">PIC / Anggota Tim</th>
                  <th className="py-2 px-3">Beban Aktif (H / M / E)</th>
                  <th className="py-2 px-3 text-right">Bobot &amp; Status</th>
                  <th className="py-2 px-3 text-right">Overdue</th>
                  <th className="py-2 px-3 text-right">Selesai</th>
                  <th className="py-2 px-3 text-right">On-Time SLA</th>
                  <th className="py-2 pl-3 text-right">KPI YTD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const heavyWidth = (row.activeHeavy * 3 / maxWeightedLoad) * 100;
                  const medWidth = (row.activeMedium * 2 / maxWeightedLoad) * 100;
                  const easyWidth = (row.activeEasy * 1 / maxWeightedLoad) * 100;

                  const loadTextColor =
                    row.loadLevel === 'Tinggi'
                      ? 'text-rose-700'
                      : row.loadLevel === 'Normal'
                      ? 'text-amber-700'
                      : 'text-emerald-700';

                  const kpiColor =
                    row.kpiYtd >= 80
                      ? 'text-emerald-700'
                      : row.kpiYtd >= 60
                      ? 'text-amber-700'
                      : 'text-rose-700';

                  return (
                    <tr
                      key={row.picKey}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => onInspectPIC(row.picKey, row.section)}
                          className="flex items-center gap-2.5 text-left focus:outline-none cursor-pointer"
                        >
                          <div className="w-7 h-7 rounded-full bg-[#EEF0FF] text-[#4338CA] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {row.initials}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 group-hover:text-[#5B52F0] transition-colors flex items-center gap-1">
                              <span className="truncate">{row.fullName}</span>
                              <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 text-[#5B52F0] transition-opacity shrink-0" />
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {row.picKey} · {row.section} · {row.totalProjects} total
                            </div>
                          </div>
                        </button>
                      </td>

                      <td className="py-2.5 px-3 w-[230px]">
                        <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums mb-1">
                          <span>{row.activeCount} aktif</span>
                          <span className="text-slate-500">
                            {row.activeHeavy}H · {row.activeMedium}M · {row.activeEasy}E
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                          {row.activeHeavy > 0 && (
                            <div
                              className="h-full bg-red-500"
                              style={{ width: `${heavyWidth}%` }}
                            />
                          )}
                          {row.activeMedium > 0 && (
                            <div
                              className="h-full bg-blue-500"
                              style={{ width: `${medWidth}%` }}
                            />
                          )}
                          {row.activeEasy > 0 && (
                            <div
                              className="h-full bg-pink-500"
                              style={{ width: `${easyWidth}%` }}
                            />
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="text-xs font-bold text-slate-900">
                          {row.weightedActiveLoad} pt
                        </div>
                        <div className={cn('text-[11px] font-semibold', loadTextColor)}>
                          Beban {row.loadLevel}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                        <span
                          className={cn(
                            'text-xs font-semibold',
                            row.overdueCount > 0 ? 'text-rose-700' : 'text-slate-400'
                          )}
                        >
                          {row.overdueCount}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums text-xs font-semibold text-slate-800">
                        {row.completedCount}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums text-xs font-semibold text-slate-700">
                        {row.onTimeRate.toFixed(1)}%
                      </td>

                      <td className="py-2.5 pl-3 text-right whitespace-nowrap tabular-nums">
                        <span className={cn('text-xs font-bold', kpiColor)}>
                          {row.kpiYtd.toFixed(1)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
