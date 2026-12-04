import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Layers } from 'lucide-react';
import { StageBottleneckRow } from '../../utils/dashboardAnalytics';
import { cn } from '../../utils';

interface BottleneckPanelProps {
  rows: StageBottleneckRow[];
  onFilterByStage?: (stageIndex: number) => void;
}

type BottleneckMode = 'waiting' | 'delayed';

export function BottleneckPanel({ rows, onFilterByStage }: BottleneckPanelProps) {
  const [mode, setMode] = useState<BottleneckMode>('waiting');
  const [showAllStages, setShowAllStages] = useState(false);

  const rankedRows = useMemo(() => {
    const sorted = [...rows];
    if (mode === 'waiting') {
      sorted.sort(
        (a, b) =>
          b.activeWaitingCount - a.activeWaitingCount ||
          b.delayedOccurrences - a.delayedOccurrences ||
          a.stageNumber - b.stageNumber
      );
    } else {
      sorted.sort(
        (a, b) =>
          b.delayedOccurrences - a.delayedOccurrences ||
          b.totalDelayWorkingDays - a.totalDelayWorkingDays ||
          a.stageNumber - b.stageNumber
      );
    }
    return sorted;
  }, [rows, mode]);

  const topWaiting = useMemo(
    () => rows.reduce((best, r) => (r.activeWaitingCount > best.activeWaitingCount ? r : best), rows[0]),
    [rows]
  );
  const topDelayed = useMemo(
    () => rows.reduce((best, r) => (r.delayedOccurrences > best.delayedOccurrences ? r : best), rows[0]),
    [rows]
  );

  const maxMetric = useMemo(() => {
    if (mode === 'waiting') {
      return Math.max(1, ...rows.map((r) => r.activeWaitingCount));
    }
    return Math.max(1, ...rows.map((r) => r.delayedOccurrences));
  }, [rows, mode]);

  const hasAnySignal = useMemo(() => {
    if (mode === 'waiting') return rows.some((r) => r.activeWaitingCount > 0);
    return rows.some((r) => r.delayedOccurrences > 0);
  }, [rows, mode]);

  const displayedRows = useMemo(() => {
    if (showAllStages) return rankedRows;
    const nonZero = rankedRows.filter((r) =>
      mode === 'waiting' ? r.activeWaitingCount > 0 : r.delayedOccurrences > 0
    );
    if (nonZero.length >= 6) return nonZero;
    return rankedRows.slice(0, Math.max(4, nonZero.length));
  }, [rankedRows, showAllStages, mode]);

  const hiddenCount = rankedRows.length - displayedRows.length;

  return (
    <section
      aria-label="Analisa Bottleneck 14 Tahap SLA"
      className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-900">
            Analisa Bottleneck 14 Tahap SLA
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Identifikasi tahap tempat project aktif paling banyak tertahan serta tahap penyumbang keterlambatan terbanyak
          </p>
        </div>
      </div>

      {/* ClickUp-style Underline Mode Tabs + Headline Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200/80">
        <div
          role="tablist"
          aria-label="Mode analisa bottleneck"
          className="flex items-center gap-5 -mb-px overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'waiting'}
            onClick={() => setMode('waiting')}
            className={cn(
              'relative pb-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              mode === 'waiting'
                ? 'text-[#5B52F0] font-semibold'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            Tertahan Saat Ini
            {mode === 'waiting' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#5B52F0] rounded-full" />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'delayed'}
            onClick={() => setMode('delayed')}
            className={cn(
              'relative pb-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              mode === 'delayed'
                ? 'text-[#5B52F0] font-semibold'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            Riwayat Delay Tahap
            {mode === 'delayed' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#5B52F0] rounded-full" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2.5 text-xs text-slate-500 tabular-nums">
          <span>
            Antrean terbanyak:{' '}
            <strong className="font-semibold text-slate-800">
              {topWaiting && topWaiting.activeWaitingCount > 0
                ? `S${topWaiting.stageNumber} ${topWaiting.stageName} (${topWaiting.activeWaitingCount})`
                : 'Tidak ada'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Sering telat:{' '}
            <strong className="font-semibold text-rose-700">
              {topDelayed && topDelayed.delayedOccurrences > 0
                ? `S${topDelayed.stageNumber} ${topDelayed.stageName} (${topDelayed.delayedOccurrences}x · avg ${topDelayed.avgDelayWorkingDays} hr)`
                : 'Belum ada'}
            </strong>
          </span>
        </div>
      </div>

      {!hasAnySignal ? (
        <div className="py-8 text-center flex flex-col items-center gap-2">
          <Layers className="w-6 h-6 text-slate-400" />
          <p className="text-sm font-semibold text-slate-700">
            {mode === 'waiting'
              ? 'Tidak ada project aktif yang tertahan pada 14 tahap SLA'
              : 'Belum ada keterlambatan tahap yang tercatat pada periode ini'}
          </p>
          <p className="text-xs text-slate-500">
            Data akan muncul otomatis saat tanggal rencana dan aktual tahap SLA diisi pada project.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
            {displayedRows.map((row) => {
              const metricVal = mode === 'waiting' ? row.activeWaitingCount : row.delayedOccurrences;
              const barPct = metricVal > 0 ? Math.max(6, (metricVal / maxMetric) * 100) : 0;
              const isClickable = Boolean(onFilterByStage && row.activeWaitingCount > 0);

              const content = (
                <>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="text-xs font-medium text-slate-800 truncate flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-slate-400 shrink-0 w-6">
                        S{row.stageNumber}
                      </span>
                      <span className="truncate" title={row.stageName}>
                        {row.stageName}
                      </span>
                    </div>
                    <div className="text-xs font-semibold tabular-nums shrink-0 flex items-center gap-1.5">
                      {mode === 'waiting' ? (
                        <span className={row.activeWaitingCount > 0 ? 'text-slate-900' : 'text-slate-400'}>
                          {row.activeWaitingCount} aktif
                        </span>
                      ) : (
                        <span className={row.delayedOccurrences > 0 ? 'text-rose-700' : 'text-slate-400'}>
                          {row.delayedOccurrences}x
                          {row.avgDelayWorkingDays > 0 ? ` · avg ${row.avgDelayWorkingDays} hr` : ''}
                        </span>
                      )}
                      {isClickable && (
                        <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-[#5B52F0]" />
                      )}
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        mode === 'waiting' ? 'bg-[#5B52F0]' : 'bg-rose-500'
                      )}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </>
              );

              return isClickable ? (
                <button
                  key={row.stageIndex}
                  type="button"
                  onClick={() => onFilterByStage?.(row.stageIndex)}
                  className="text-left group py-1 -mx-2 px-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  {content}
                </button>
              ) : (
                <div key={row.stageIndex} className="py-1">
                  {content}
                </div>
              );
            })}
          </div>

          {(hiddenCount > 0 || showAllStages) && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 tabular-nums">
                Menampilkan {displayedRows.length} dari {rankedRows.length} tahap SLA
              </span>
              <button
                type="button"
                onClick={() => setShowAllStages((prev) => !prev)}
                className="font-semibold text-[#5B52F0] hover:text-[#4338CA] cursor-pointer"
              >
                {showAllStages
                  ? 'Sembunyikan tahap kosong'
                  : `Tampilkan semua 14 tahap (+${hiddenCount})`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
