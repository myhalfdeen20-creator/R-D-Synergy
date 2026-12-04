import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  Cell,
} from 'recharts';
import { Project } from '../types';
import { getEffectiveProjectStatus } from '../utils';

interface GanttChartProps {
  projects: Project[];
  onSelectProject?: (project: Project) => void;
}

type TimeScale = 'week' | 'month' | 'year';

export function GanttChart({ projects, onSelectProject }: GanttChartProps) {
  const [timeScale, setTimeScale] = useState<TimeScale>('month');

  const chartData = useMemo(() => {
    return projects
      .filter((p) => !Number.isNaN(new Date(p.targetPenyelesaian).getTime()))
      .map((p) => {
        let startDateStr = p.targetDates?.[0];
        if (!startDateStr) {
          const finalDate = new Date(p.targetPenyelesaian);
          finalDate.setDate(finalDate.getDate() - 39);
          startDateStr = finalDate.toISOString().split('T')[0];
        }

        const start = new Date(startDateStr).getTime();
        const end = new Date(p.targetPenyelesaian).getTime();
        const shortTitle =
          p.namaProject.length > 22 ? p.namaProject.substring(0, 19) + '...' : p.namaProject;

        return {
          id: p.id,
          project: p,
          kode: p.kodeProject,
          name: p.namaProject,
          shortName: `${p.kodeProject} • ${shortTitle}`,
          range: [Math.min(start, end), Math.max(start, end)],
          startDate: new Date(startDateStr),
          endDate: new Date(p.targetPenyelesaian),
          progress: p.progress,
          status: getEffectiveProjectStatus(p),
          pic: p.pic,
        };
      })
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  }, [projects]);

  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  const rawMinDate =
    chartData.length > 0 ? Math.min(...chartData.map((d) => d.range[0])) : Date.now();
  const rawMaxDate =
    chartData.length > 0
      ? Math.max(...chartData.map((d) => d.range[1]))
      : Date.now() + MS_PER_DAY * 30;

  const minDate = rawMinDate - MS_PER_DAY * 7;
  const maxDate = rawMaxDate + MS_PER_DAY * 7;
  const totalDays = Math.max(30, Math.ceil((maxDate - minDate) / MS_PER_DAY));
  const chartHeight = Math.max(420, chartData.length * 34);

  const { chartWidth, ticks, formatDate } = useMemo(() => {
    const computedTicks: number[] = [];
    let width = 960;
    let formatter = (time: number) =>
      new Date(time).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

    if (timeScale === 'week') {
      width = Math.max(960, totalDays * 14);
      const cur = new Date(minDate);
      while (cur.getDay() !== 1) cur.setDate(cur.getDate() + 1);
      while (cur.getTime() <= maxDate) {
        if (cur.getTime() >= minDate) computedTicks.push(cur.getTime());
        cur.setDate(cur.getDate() + 7);
      }
      formatter = (time: number) => {
        const d = new Date(time);
        return `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}`;
      };
    } else if (timeScale === 'month') {
      width = Math.max(960, (totalDays / 30) * 95);
      const cur = new Date(minDate);
      cur.setDate(1);
      while (cur.getTime() <= maxDate) {
        if (cur.getTime() >= minDate) computedTicks.push(cur.getTime());
        cur.setMonth(cur.getMonth() + 1);
      }
      formatter = (time: number) =>
        new Date(time).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
    } else {
      width = Math.max(960, (totalDays / 365) * 240);
      const cur = new Date(minDate);
      cur.setMonth(0, 1);
      while (cur.getTime() <= maxDate) {
        if (cur.getTime() >= minDate) computedTicks.push(cur.getTime());
        cur.setFullYear(cur.getFullYear() + 1);
      }
      formatter = (time: number) =>
        new Date(time).toLocaleDateString('en-GB', { year: 'numeric' });
    }

    return { chartWidth: width, ticks: computedTicks, formatDate: formatter };
  }, [timeScale, minDate, maxDate, totalDays]);

  const formatTooltipDate = (time: number) =>
    new Date(time).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white p-3 border border-slate-200 shadow-md rounded-lg text-xs z-50 max-w-xs">
          <p className="text-[10px] font-bold text-indigo-600 uppercase mb-0.5">{data.kode}</p>
          <p className="font-bold text-slate-800 mb-1.5 leading-snug">{data.name}</p>
          <p className="text-slate-600">PIC: {data.pic}</p>
          <p className="text-slate-600">Start: {formatTooltipDate(data.range[0])}</p>
          <p className="text-slate-600">Target: {formatTooltipDate(data.range[1])}</p>
          <p className="text-slate-600">Progress: {data.progress}%</p>
          <p className="text-slate-700 font-semibold mt-1">Status: {data.status}</p>
        </div>
      );
    }
    return null;
  };

  if (projects.length === 0) {
    return (
      <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200/80">
        Tidak ada proyek yang dapat ditampilkan pada Gantt Chart.
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col min-h-0">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4 px-1 shrink-0">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">Project Timeline (Gantt)</h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Menampilkan {chartData.length} proyek · Klik batang untuk membuka detail proyek
          </p>
        </div>
        <div className="flex bg-slate-100/80 p-0.5 rounded-lg">
          {(['week', 'month', 'year'] as TimeScale[]).map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => setTimeScale(scale)}
              className={`px-3 py-1 rounded-md text-xs capitalize transition-colors cursor-pointer ${
                timeScale === scale
                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                  : 'text-slate-500 font-medium hover:text-slate-800'
              }`}
            >
              {scale}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 w-full relative overflow-auto min-h-0 pr-2">
        <div style={{ height: chartHeight, width: `${chartWidth}px`, minWidth: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 16, right: 30, left: 0, bottom: 16 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal vertical stroke="#f1f5f9" />
              <XAxis
                type="number"
                domain={[minDate, maxDate]}
                ticks={ticks}
                tickFormatter={formatDate}
                tick={{ fontSize: 10, fill: '#64748b' }}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={{ stroke: '#e2e8f0' }}
                orientation="top"
              />
              <YAxis
                type="category"
                dataKey="shortName"
                tick={{ fontSize: 10, fill: '#334155', fontWeight: 500 }}
                width={230}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
              <Bar
                dataKey="range"
                radius={[4, 4, 4, 4]}
                barSize={14}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(entry: any) => {
                  const proj = entry?.project ?? entry?.payload?.project;
                  if (onSelectProject && proj) {
                    onSelectProject(proj);
                  }
                }}
              >
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={
                      entry.status === 'Completed'
                        ? '#10b981'
                        : entry.status === 'Hold/Cancel'
                        ? '#94a3b8'
                        : entry.status === 'Overdue'
                        ? '#f43f5e'
                        : '#f59e0b'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 mt-3 pt-3 border-t border-slate-100 text-[11px] font-medium text-slate-500 justify-center shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-xs bg-[#f59e0b]" /> On-Going
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-xs bg-[#10b981]" /> Completed
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-xs bg-[#f43f5e]" /> Overdue
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-xs bg-[#94a3b8]" /> Hold/Cancel
        </div>
      </div>
    </div>
  );
}
