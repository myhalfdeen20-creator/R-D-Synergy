import React, { useState, useMemo } from 'react';
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar, Cell } from 'recharts';
import { Project } from '../types';

interface GanttChartProps {
  projects: Project[];
}

type TimeScale = 'week' | 'month' | 'year';

export function GanttChart({ projects }: GanttChartProps) {
  const [timeScale, setTimeScale] = useState<TimeScale>('month');

  const chartData = useMemo(() => {
    return projects.filter(p => !Number.isNaN(new Date(p.targetPenyelesaian).getTime())).map((p) => {
      // Find the start date
      let startDateStr = p.targetDates?.[0];
      if (!startDateStr) {
        const finalDate = new Date(p.targetPenyelesaian);
        finalDate.setDate(finalDate.getDate() - (13 - 0) * 3); // Approx 39 days duration
        startDateStr = finalDate.toISOString().split('T')[0];
      }
      
      const start = new Date(startDateStr).getTime();
      const end = new Date(p.targetPenyelesaian).getTime();
      
      return {
        id: p.id,
        name: p.namaProject,
        shortName: p.namaProject.length > 25 ? p.namaProject.substring(0, 22) + '...' : p.namaProject,
        range: [start, end], // Data format for floating bar chart
        startDate: new Date(startDateStr),
        endDate: new Date(p.targetPenyelesaian),
        progress: p.progress,
        status: p.status,
      };
    }).sort((a, b) => a.startDate.getTime() - b.startDate.getTime()); // Sort chronologically
  }, [projects]);

  const MS_PER_DAY = 1000 * 60 * 60 * 24;
  const rawMinDate = chartData.length > 0 ? Math.min(...chartData.map(d => d.range[0])) : Date.now();
  const rawMaxDate = chartData.length > 0 ? Math.max(...chartData.map(d => d.range[1])) : Date.now() + MS_PER_DAY;
  
  // Add some padding to the dates (7 days before and after)
  const minDate = rawMinDate - (MS_PER_DAY * 7);
  const maxDate = rawMaxDate + (MS_PER_DAY * 7);

  const totalDays = Math.ceil((maxDate - minDate) / MS_PER_DAY);
  
  const chartHeight = Math.max(500, chartData.length * 35);
  
  let chartWidth = 1000;
  const ticks: number[] = [];
  let formatDate = (time: number) => new Date(time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  if (timeScale === 'week') {
    chartWidth = Math.max(1000, totalDays * 15);
    const currentTick = new Date(minDate);
    while (currentTick.getDay() !== 1) {
      currentTick.setDate(currentTick.getDate() + 1);
    }
    while (currentTick.getTime() <= maxDate) {
      if (currentTick.getTime() >= minDate) {
        ticks.push(currentTick.getTime());
      }
      currentTick.setDate(currentTick.getDate() + 7);
    }
    formatDate = (time: number) => {
      const d = new Date(time);
      return `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}`;
    };
  } else if (timeScale === 'month') {
    chartWidth = Math.max(1000, (totalDays / 30) * 80);
    const currentTick = new Date(minDate);
    currentTick.setDate(1);
    while (currentTick.getTime() <= maxDate) {
      if (currentTick.getTime() >= minDate) {
        ticks.push(currentTick.getTime());
      }
      currentTick.setMonth(currentTick.getMonth() + 1);
    }
    formatDate = (time: number) => {
      return new Date(time).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
    };
  } else if (timeScale === 'year') {
    chartWidth = Math.max(1000, (totalDays / 365) * 150);
    const currentTick = new Date(minDate);
    currentTick.setMonth(0, 1);
    while (currentTick.getTime() <= maxDate) {
      if (currentTick.getTime() >= minDate) {
        ticks.push(currentTick.getTime());
      }
      currentTick.setFullYear(currentTick.getFullYear() + 1);
    }
    formatDate = (time: number) => {
      return new Date(time).toLocaleDateString('en-GB', { year: 'numeric' });
    };
  }

  const formatTooltipDate = (time: number) => {
    return new Date(time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white p-3 border border-slate-200 shadow-md rounded-lg text-xs z-50">
          <p className="font-bold text-slate-800 mb-1">{data.name}</p>
          <p className="text-slate-600">Start: {formatTooltipDate(data.range[0])}</p>
          <p className="text-slate-600">End: {formatTooltipDate(data.range[1])}</p>
          <p className="text-slate-600">Progress: {data.progress}%</p>
          <p className="text-slate-600 font-semibold mt-1">Status: {data.status}</p>
        </div>
      );
    }
    return null;
  };

  if (projects.length === 0) return (
    <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
      No projects available for Gantt Chart.
    </div>
  );

  return (
    <div className="w-full h-full bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col min-h-0">
      <div className="flex justify-between items-center mb-4 px-2 shrink-0">
        <h3 className="text-sm font-bold text-slate-800">Project Timeline (Gantt)</h3>
        <div className="flex bg-slate-100 p-0.5 rounded-md">
          <button
            onClick={() => setTimeScale('week')}
            className={`px-3 py-1 rounded text-xs font-bold transition-all ${timeScale === 'week' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Week
          </button>
          <button
            onClick={() => setTimeScale('month')}
            className={`px-3 py-1 rounded text-xs font-bold transition-all ${timeScale === 'month' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Month
          </button>
          <button
            onClick={() => setTimeScale('year')}
            className={`px-3 py-1 rounded text-xs font-bold transition-all ${timeScale === 'year' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Year
          </button>
        </div>
      </div>
      <div className="flex-1 w-full relative overflow-auto min-h-0 pr-2">
        <div style={{ height: chartHeight, width: `${Math.max(1000, chartWidth)}px`, minWidth: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart 
              data={chartData} 
              layout="vertical"
              margin={{ top: 20, right: 30, left: 0, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} stroke="#f1f5f9" />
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
                width={180}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{fill: '#f8fafc'}} />
              <Bar dataKey="range" radius={[4, 4, 4, 4]} barSize={14}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={
                    entry.status === 'Completed' ? '#10b981' : 
                    entry.status === 'Hold/Cancel' ? '#94a3b8' : 
                    entry.status === 'Overdue' ? '#f59e0b' : '#6366f1'
                  } />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="flex gap-4 mt-4 text-[10px] font-bold text-slate-500 justify-center shrink-0">
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-[#6366f1]"></div> On-Going</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-[#10b981]"></div> Completed</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-[#f59e0b]"></div> Overdue</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-[#94a3b8]"></div> Hold/Cancel</div>
      </div>
    </div>
  );
}
