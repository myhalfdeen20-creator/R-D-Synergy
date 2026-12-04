import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { PortfolioMixResult } from '../../utils/dashboardAnalytics';

interface PortfolioMixPanelProps {
  mix: PortfolioMixResult;
  onFilterSheetGroup: (group: 'MAIN' | 'ADDITIONAL') => void;
}

export function PortfolioMixPanel({
  mix,
  onFilterSheetGroup,
}: PortfolioMixPanelProps) {
  const total = mix.mainCount + mix.additionalCount;
  const maxReq = Math.max(1, ...mix.topRequesters.map((r) => r.total));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Main vs Additional Composition */}
      <section
        aria-label="Komposisi Main vs Additional"
        className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4"
      >
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Komposisi Main vs Additional
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Rasio project terencana tahunan (MAIN) dibandingkan permintaan tambahan ad-hoc (ADDITIONAL)
          </p>

          {/* Stacked Proportion Bar */}
          <div className="mt-5">
            <div className="flex items-baseline justify-between text-xs mb-2 tabular-nums">
              <button
                type="button"
                onClick={() => onFilterSheetGroup('MAIN')}
                className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:text-[#5B52F0] cursor-pointer"
              >
                <span>Main: {mix.mainCount} ({mix.mainPct}%)</span>
                <ArrowUpRight className="w-3 h-3 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => onFilterSheetGroup('ADDITIONAL')}
                className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:text-[#5B52F0] cursor-pointer"
              >
                <span>Additional: {mix.additionalCount} ({mix.additionalPct}%)</span>
                <ArrowUpRight className="w-3 h-3 text-slate-400" />
              </button>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
              {total > 0 && (
                <>
                  <div
                    className="h-full bg-[#5B52F0] transition-all duration-300"
                    style={{ width: `${mix.mainPct}%` }}
                  />
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${mix.additionalPct}%` }}
                  />
                </>
              )}
            </div>
          </div>

          {/* Sub-group Breakdown */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="text-[11px] font-semibold text-slate-500 mb-2.5">
              Rincian Sub-Kelompok Project
            </div>
            {mix.groupBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada data kelompok project.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {mix.groupBreakdown.map((grp) => (
                  <div
                    key={grp.group}
                    className="py-1.5 flex items-center justify-between text-xs tabular-nums"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-xs inline-block ${
                          grp.sheet === 'MAIN' ? 'bg-[#5B52F0]' : 'bg-amber-500'
                        }`}
                      />
                      <span className="font-mono font-semibold text-slate-800">{grp.group}</span>
                      <span className="text-[11px] text-slate-400">
                        · {grp.sheet === 'MAIN' ? 'Terencana' : 'Additional'}
                      </span>
                    </div>
                    <span className="font-semibold text-slate-900">
                      {grp.count} project
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
          {mix.additionalPct >= 60
            ? 'Catatan kapasitas: Mayoritas beban tim berasal dari permintaan Additional (ad-hoc).'
            : 'Proporsi project terencana dan additional berada dalam rentang seimbang.'}
        </div>
      </section>

      {/* Top Requesters */}
      <section
        aria-label="Sumber Permintaan Project Terbanyak"
        className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4"
      >
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Sumber Permintaan Terbanyak (Request By)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Distribusi permintaan lintas unit kerja untuk evaluasi prioritas &amp; alokasi resource
          </p>

          {mix.topRequesters.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Belum ada data sumber permintaan pada periode ini.
            </p>
          ) : (
            <div className="space-y-3.5">
              {mix.topRequesters.map((req) => (
                <div key={req.requester}>
                  <div className="flex items-baseline justify-between gap-2 text-[11px] sm:text-xs mb-1 tabular-nums">
                    <span className="font-semibold text-slate-800 truncate">
                      {req.requester}
                    </span>
                    <span className="text-slate-600 shrink-0">
                      <strong className="text-slate-900">{req.total}</strong> ({req.sharePct}%) ·{' '}
                      <span className="text-emerald-700">{req.completed} selesai</span>
                      {req.active > 0 && (
                        <>
                          {' '}· <span className="text-amber-700">{req.active} aktif</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-700 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(5, (req.total / maxReq) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
          Menampilkan 6 sumber permintaan teratas dari total {total} project
        </div>
      </section>
    </div>
  );
}
