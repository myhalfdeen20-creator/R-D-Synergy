import React, { useState, useMemo } from 'react';
import { Project, Status } from '../types';
import { cn, getEffectiveProjectStatus, getWibDateParts, isValidISODate } from '../utils';

interface GanttChartProps {
  projects: Project[];
  onSelectProject?: (project: Project) => void;
}

type TimeScale = 'month' | 'week';

interface TimelineRow {
  id: string;
  project: Project;
  kode: string;
  name: string;
  pic: string;
  section: string;
  startMs: number;
  endMs: number;
  hasExplicitStart: boolean;
  progress: number;
  status: Status;
}

interface TimelineColumn {
  key: string;
  label: string;
  subLabel?: string;
  startMs: number;
  endMs: number;
  widthPx: number;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function parseUtcDateMs(iso: string): number {
  return Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
}

function formatDateShort(ms: number): string {
  return new Date(ms).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getStatusBarStyles(status: Status, hasExplicitStart: boolean) {
  switch (status) {
    case 'Completed':
      return hasExplicitStart
        ? {
            track: 'bg-emerald-500/20 border border-emerald-500/40',
            fill: 'bg-emerald-500',
            dot: 'bg-emerald-500',
          }
        : {
            track: 'bg-emerald-500/10 border border-dashed border-emerald-500/60',
            fill: 'bg-emerald-500/75',
            dot: 'bg-emerald-500',
          };
    case 'Overdue':
      return hasExplicitStart
        ? {
            track: 'bg-rose-500/20 border border-rose-500/40',
            fill: 'bg-rose-500',
            dot: 'bg-rose-500',
          }
        : {
            track: 'bg-rose-500/10 border border-dashed border-rose-500/60',
            fill: 'bg-rose-500/75',
            dot: 'bg-rose-500',
          };
    case 'Hold/Cancel':
      return {
        track: hasExplicitStart
          ? 'bg-slate-300/40 border border-slate-400/50'
          : 'bg-slate-200/40 border border-dashed border-slate-400/60',
        fill: 'bg-slate-400',
        dot: 'bg-slate-400',
      };
    case 'On-Going':
    default:
      return hasExplicitStart
        ? {
            track: 'bg-amber-500/20 border border-amber-500/45',
            fill: 'bg-amber-500',
            dot: 'bg-amber-500',
          }
        : {
            track: 'bg-amber-500/10 border border-dashed border-amber-500/60',
            fill: 'bg-amber-500/75',
            dot: 'bg-amber-500',
          };
  }
}

export function GanttChart({ projects, onSelectProject }: GanttChartProps) {
  const [timeScale, setTimeScale] = useState<TimeScale>('month');

  const rows = useMemo<TimelineRow[]>(() => {
    return projects
      .filter((p) => isValidISODate(p.targetPenyelesaian))
      .map((p) => {
        const endMs = parseUtcDateMs(p.targetPenyelesaian);

        // Find explicit start date from targetDates[0] or earliest valid step date
        let explicitStartIso: string | undefined;
        if (p.targetDates?.[0] && isValidISODate(p.targetDates[0])) {
          explicitStartIso = p.targetDates[0];
        } else {
          const allStepDates = [
            ...Object.values(p.targetDates || {}),
            ...Object.values(p.actualDates || {}),
          ].filter((d): d is string => typeof d === 'string' && isValidISODate(d));
          if (allStepDates.length > 0) {
            allStepDates.sort();
            if (allStepDates[0].slice(0, 10) < p.targetPenyelesaian.slice(0, 10)) {
              explicitStartIso = allStepDates[0];
            }
          }
        }

        const hasExplicitStart = Boolean(explicitStartIso);
        const startMs = explicitStartIso
          ? Math.min(parseUtcDateMs(explicitStartIso), endMs)
          : endMs - 39 * MS_PER_DAY;

        return {
          id: p.id,
          project: p,
          kode: p.kodeProject,
          name: p.namaProject,
          pic: p.pic || 'TBD',
          section: p.section,
          startMs,
          endMs: Math.max(startMs + MS_PER_DAY, endMs),
          hasExplicitStart,
          progress: p.progress,
          status: getEffectiveProjectStatus(p),
        };
      })
      .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  }, [projects]);

  const { columns, rangeStartMs, totalWidthPx, pxPerDay, todayOffsetPx } = useMemo(() => {
    const wibToday = getWibDateParts();
    const todayUtcMs = Date.UTC(wibToday.year, wibToday.monthIndex, wibToday.day);

    const rawMin = rows.length > 0 ? Math.min(...rows.map((r) => r.startMs)) : todayUtcMs;
    const rawMax =
      rows.length > 0 ? Math.max(...rows.map((r) => r.endMs)) : todayUtcMs + 60 * MS_PER_DAY;

    const computedCols: TimelineColumn[] = [];
    let startBoundaryMs = rawMin;
    let endBoundaryMs = rawMax;
    const dayPx = timeScale === 'week' ? 14 : 4.2;

    if (timeScale === 'month') {
      const startD = new Date(rawMin);
      startBoundaryMs = Date.UTC(startD.getUTCFullYear(), startD.getUTCMonth(), 1);

      const endD = new Date(rawMax);
      endBoundaryMs = Date.UTC(endD.getUTCFullYear(), endD.getUTCMonth() + 1, 1);

      const cur = new Date(startBoundaryMs);
      while (cur.getTime() < endBoundaryMs) {
        const colStart = cur.getTime();
        const next = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1));
        const colEnd = next.getTime();
        const daysInMonth = Math.round((colEnd - colStart) / MS_PER_DAY);
        computedCols.push({
          key: `${cur.getUTCFullYear()}-${cur.getUTCMonth()}`,
          label: cur.toLocaleDateString('id-ID', { month: 'short', timeZone: 'UTC' }),
          subLabel: String(cur.getUTCFullYear()),
          startMs: colStart,
          endMs: colEnd,
          widthPx: Math.max(96, Math.round(daysInMonth * dayPx)),
        });
        cur.setUTCMonth(cur.getUTCMonth() + 1);
      }
    } else {
      // Align start to Monday
      const startD = new Date(rawMin - 7 * MS_PER_DAY);
      const dayOfWeek = startD.getUTCDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      startD.setUTCDate(startD.getUTCDate() + diffToMonday);
      startBoundaryMs = Date.UTC(
        startD.getUTCFullYear(),
        startD.getUTCMonth(),
        startD.getUTCDate()
      );
      endBoundaryMs = rawMax + 7 * MS_PER_DAY;

      let cursorMs = startBoundaryMs;
      while (cursorMs < endBoundaryMs) {
        const colEnd = cursorMs + 7 * MS_PER_DAY;
        const d = new Date(cursorMs);
        computedCols.push({
          key: `w-${cursorMs}`,
          label: `${d.getUTCDate()} ${d.toLocaleDateString('id-ID', {
            month: 'short',
            timeZone: 'UTC',
          })}`,
          subLabel: String(d.getUTCFullYear()),
          startMs: cursorMs,
          endMs: colEnd,
          widthPx: 7 * dayPx,
        });
        cursorMs = colEnd;
      }
    }

    const totalW = computedCols.reduce((sum, c) => sum + c.widthPx, 0);
    const totalRangeDays = Math.max(1, (endBoundaryMs - startBoundaryMs) / MS_PER_DAY);
    const effectivePxPerDay = totalW / totalRangeDays;

    const todayPx =
      todayUtcMs >= startBoundaryMs && todayUtcMs <= endBoundaryMs
        ? ((todayUtcMs - startBoundaryMs) / MS_PER_DAY) * effectivePxPerDay
        : null;

    return {
      columns: computedCols,
      rangeStartMs: startBoundaryMs,
      totalWidthPx: totalW,
      pxPerDay: effectivePxPerDay,
      todayOffsetPx: todayPx,
    };
  }, [rows, timeScale]);

  const unscheduledCount = projects.length - rows.length;
  const estimatedCount = useMemo(
    () => rows.filter((r) => !r.hasExplicitStart).length,
    [rows]
  );

  if (projects.length === 0) {
    return (
      <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200/80">
        Tidak ada proyek yang dapat ditampilkan pada Timeline Gantt.
      </div>
    );
  }

  return (
    <div
      data-testid="gantt-timeline"
      className="w-full h-full bg-white border border-slate-200/80 rounded-xl flex flex-col min-h-0 overflow-hidden"
    >
      {/* Compact Header Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 flex flex-wrap justify-between items-center gap-2 shrink-0 bg-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-slate-900">Timeline Proyek (Gantt)</h3>
            <span className="text-xs text-slate-400 tabular-nums">
              {rows.length} terjadwal
              {unscheduledCount > 0 ? ` · ${unscheduledCount} tanpa target` : ''}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Klik baris atau batang jadwal untuk membuka detail proyek
          </p>
        </div>

        <div
          role="group"
          aria-label="Skala waktu Gantt"
          className="inline-flex bg-slate-100/90 p-0.5 rounded-lg shrink-0"
        >
          {(
            [
              { id: 'month', label: 'Bulanan' },
              { id: 'week', label: 'Mingguan' },
            ] as { id: TimeScale; label: string }[]
          ).map((scale) => (
            <button
              key={scale.id}
              type="button"
              aria-pressed={timeScale === scale.id}
              onClick={() => setTimeScale(scale.id)}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer',
                timeScale === scale.id
                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                  : 'text-slate-500 font-medium hover:text-slate-800'
              )}
            >
              {scale.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Sticky Grid Timeline */}
      {rows.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-10 text-xs text-slate-500">
          Belum ada proyek dengan tanggal target valid untuk ditampilkan di timeline.
        </div>
      ) : (
        <div className="flex-1 overflow-auto min-h-0 relative">
          <div style={{ minWidth: `${280 + totalWidthPx}px` }}>
            {/* Sticky Top Timeline Header */}
            <div className="sticky top-0 z-30 flex bg-[#FAFAFC] border-b border-slate-200/80">
              <div className="sticky left-0 z-40 w-[260px] sm:w-[290px] shrink-0 px-4 py-2.5 bg-[#FAFAFC] border-r border-slate-200/80 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
                <span>Proyek &amp; PIC</span>
                <span className="text-[10.5px] font-normal text-slate-400">Progress</span>
              </div>

              <div className="flex relative" style={{ width: `${totalWidthPx}px` }}>
                {columns.map((col) => (
                  <div
                    key={col.key}
                    style={{ width: `${col.widthPx}px` }}
                    className="shrink-0 px-2 py-2 border-r border-slate-200/60 text-left"
                  >
                    <div className="text-[11px] font-semibold text-slate-700 leading-tight truncate">
                      {col.label}
                    </div>
                    {col.subLabel && (
                      <div className="text-[10px] text-slate-400 tabular-nums leading-tight">
                        {col.subLabel}
                      </div>
                    )}
                  </div>
                ))}

                {todayOffsetPx !== null && (
                  <div
                    aria-hidden="true"
                    style={{ left: `${todayOffsetPx}px` }}
                    className="absolute top-0 bottom-0 w-px bg-[#D9232E] z-20 pointer-events-none"
                  >
                    <span className="absolute top-1 left-1 text-[9.5px] font-semibold text-[#D9232E] bg-[#FEF2F2] px-1 rounded whitespace-nowrap">
                      Hari ini
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Project Rows */}
            <div className="divide-y divide-slate-100">
              {rows.map((row) => {
                const leftPx = Math.max(0, ((row.startMs - rangeStartMs) / MS_PER_DAY) * pxPerDay);
                const widthPx = Math.max(
                  14,
                  ((row.endMs - row.startMs) / MS_PER_DAY) * pxPerDay
                );
                const barStyles = getStatusBarStyles(row.status, row.hasExplicitStart);
                const tooltipText = `${row.kode} — ${row.name}\nPIC: ${row.pic} (${row.section})\n${
                  row.hasExplicitStart ? 'Mulai' : 'Estimasi mulai'
                }: ${formatDateShort(row.startMs)}\nTarget: ${formatDateShort(
                  row.endMs
                )}\nProgress: ${row.progress}% · Status: ${row.status}`;

                return (
                  <div
                    key={row.id}
                    onClick={() => onSelectProject?.(row.project)}
                    title={tooltipText}
                    className="flex hover:bg-slate-50/80 transition-colors group cursor-pointer"
                  >
                    {/* Sticky Left Project Column */}
                    <div className="sticky left-0 z-20 w-[260px] sm:w-[290px] shrink-0 px-4 py-2.5 bg-white group-hover:bg-slate-50/95 border-r border-slate-200/80 flex items-center justify-between gap-2 transition-colors">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn('w-2 h-2 rounded-full shrink-0', barStyles.dot)}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-medium text-slate-900 group-hover:text-[#D9232E] truncate transition-colors">
                            {row.name}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-400 mt-0.5 flex items-center gap-1.5 truncate">
                          <span className="font-mono text-slate-500 shrink-0">{row.kode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{row.pic}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums shrink-0">
                        {row.progress}%
                      </span>
                    </div>

                    {/* Timeline Bar Track */}
                    <div
                      className="relative flex items-center shrink-0"
                      style={{ width: `${totalWidthPx}px` }}
                    >
                      {/* Vertical column gridlines */}
                      <div className="absolute inset-0 flex pointer-events-none">
                        {columns.map((col) => (
                          <div
                            key={col.key}
                            style={{ width: `${col.widthPx}px` }}
                            className="shrink-0 h-full border-r border-slate-100"
                          />
                        ))}
                      </div>

                      {/* Today vertical marker */}
                      {todayOffsetPx !== null && (
                        <div
                          aria-hidden="true"
                          style={{ left: `${todayOffsetPx}px` }}
                          className="absolute top-0 bottom-0 w-px bg-[#D9232E]/45 pointer-events-none z-10"
                        />
                      )}

                      {/* Schedule Bar */}
                      <div
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        className={cn(
                          'relative z-10 h-5 rounded-md overflow-hidden flex items-center transition-opacity group-hover:opacity-95',
                          barStyles.track
                        )}
                      >
                        <div
                          className={cn('h-full rounded-l-md', barStyles.fill)}
                          style={{ width: `${Math.min(100, Math.max(0, row.progress))}%` }}
                        />
                        {widthPx >= 76 && (
                          <span
                            className={cn(
                              'absolute inset-x-1.5 text-[10px] font-semibold truncate pointer-events-none',
                              row.progress >= 45
                                ? 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]'
                                : 'text-slate-800'
                            )}
                          >
                            {formatDateShort(row.endMs)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Legend Footer */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-slate-100 bg-[#FAFAFC]/60 flex flex-wrap items-center justify-between gap-3 text-[11px] font-medium text-slate-500 shrink-0">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> On-Going
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Completed
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Overdue
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-xs bg-slate-400" /> Hold/Cancel
          </div>
        </div>
        {estimatedCount > 0 && (
          <div className="flex items-center gap-1.5 text-slate-400">
            <span className="inline-block w-4 h-2.5 rounded-xs border border-dashed border-slate-400 bg-slate-100" />
            <span className="tabular-nums">
              Garis putus-putus = estimasi mulai ({estimatedCount} proyek tanpa tanggal tahap 1)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
