import React, { useMemo, useState } from 'react';
import { Project, Role, Section } from '../types';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line } from 'recharts';
import { ChevronRight, Filter, Calendar, CheckCircle2, PlayCircle, AlertTriangle } from 'lucide-react';
import { cn, calculateEmployeeKPI, extractPICs, EmployeeSupportData, MONTHS } from '../utils';

interface DashboardProps {
  projects: Project[];
  role: Role;
  manualKPIs?: Record<string, EmployeeSupportData>;
  onNavigateToProjects?: (filter: string) => void;
}

const COLORS = {
  Completed: '#10b981', // emerald
  'On-Going': '#f59e0b', // amber
  'Overdue': '#f43f5e', // rose
  'Hold/Cancel': '#94a3b8' // slate
};

export function Dashboard({ projects, role, manualKPIs = {}, onNavigateToProjects }: DashboardProps) {
  
  const [selectedSection, setSelectedSection] = useState<Section>('All');
  const [selectedPIC, setSelectedPIC] = useState<string>('All');

  const allPICsList = useMemo(() => {
    const pics = new Set<string>();
    projects.forEach(p => {
      extractPICs(p.pic).forEach(individualPic => pics.add(individualPic));
    });
    return Array.from(pics).sort();
  }, [projects]);

  const filteredProjects = useMemo(() => {
    let filtered = projects;
    if (selectedSection !== 'All') {
      filtered = filtered.filter(p => p.section === selectedSection);
    }
    if (selectedPIC !== 'All') {
      filtered = filtered.filter(p => extractPICs(p.pic).includes(selectedPIC));
    }
    return filtered;
  }, [projects, selectedSection, selectedPIC]);

  const statusData = [
    { name: 'Completed', value: filteredProjects.filter(p => p.status === 'Completed').length },
    { name: 'On-Going', value: filteredProjects.filter(p => p.status === 'On-Going').length },
    { name: 'Overdue', value: filteredProjects.filter(p => p.status === 'Overdue').length },
    { name: 'Hold/Cancel', value: filteredProjects.filter(p => p.status === 'Hold/Cancel').length },
  ];

  const heavyCount = filteredProjects.filter(p => p.kategori === 'Heavy').length;
  const mediumCount = filteredProjects.filter(p => p.kategori === 'Medium').length;
  const easyCount = filteredProjects.filter(p => p.kategori === 'Easy').length;

  const delayedProjects = filteredProjects.filter(p => p.delayDays > 0);
  const totalDelay = delayedProjects.reduce((acc, curr) => acc + curr.delayDays, 0);
  const totalProjects = filteredProjects.length;
  const completedProjects = filteredProjects.filter(p => p.status === 'Completed').length;
  const ongoingProjects = filteredProjects.filter(p => p.status === 'On-Going').length;
  const holdCancelProjects = filteredProjects.filter(p => p.status === 'Hold/Cancel').length;
  const overdueProjects = filteredProjects.filter(p => p.status === 'Overdue').length;
  
  const completedPercentage = totalProjects > 0 ? ((completedProjects / totalProjects) * 100).toFixed(1) : '0.0';
  const ongoingPercentage = totalProjects > 0 ? ((ongoingProjects / totalProjects) * 100).toFixed(1) : '0.0';
  const holdCancelPercentage = totalProjects > 0 ? ((holdCancelProjects / totalProjects) * 100).toFixed(1) : '0.0';

  const averageProgress = totalProjects > 0 
    ? Math.round(filteredProjects.reduce((acc, curr) => acc + curr.progress, 0) / totalProjects)
    : 0;

  const performanceData = useMemo(() => {
    const allPICs = new Set<string>();
    filteredProjects.forEach(p => {
      extractPICs(p.pic).forEach(individualPic => allPICs.add(individualPic));
    });
    
    return Array.from(allPICs).map(pic => {
      const kpi = calculateEmployeeKPI(filteredProjects, pic, undefined);
      return {
        name: pic,
        performance: kpi.totalScore
      };
    }).sort((a, b) => b.performance - a.performance);
  }, [filteredProjects]);

  const averageSLA = performanceData.length > 0 
    ? Math.round(performanceData.reduce((acc, curr) => acc + curr.performance, 0) / performanceData.length)
    : 0;

  const trendData = useMemo(() => {
    const allPICs: string[] = Array.from(new Set(filteredProjects.flatMap(p => extractPICs(p.pic))));
    const monthlyTeamScore: { name: string, score: number, ideal: number }[] = [];
    const picCumulativeScores: Record<string, number[]> = {};
    
    allPICs.forEach(pic => {
      let sumTotal = 0;
      const cumulative: number[] = [];
      MONTHS.forEach((month, idx) => {
        const kpi = calculateEmployeeKPI(filteredProjects, pic, manualKPIs[pic]?.[month], month);
        const count = idx + 1;
        sumTotal += kpi.totalScore;
        cumulative.push(sumTotal / count);
      });
      picCumulativeScores[pic] = cumulative;
    });

    MONTHS.forEach((month, idx) => {
      let monthSum = 0;
      allPICs.forEach(pic => {
         monthSum += picCumulativeScores[pic][idx];
      });
      monthlyTeamScore.push({
         name: month,
         score: allPICs.length > 0 ? Number((monthSum / allPICs.length).toFixed(1)) : 0,
         ideal: 80
      });
    });

    return monthlyTeamScore;
  }, [filteredProjects, manualKPIs]);

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto min-h-0 flex flex-col gap-4">
      {/* FILTER BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-white p-3 md:p-4 rounded-xl border border-slate-200 shadow-sm shrink-0">
        <div className="flex items-center gap-2 text-slate-500 shrink-0">
          <Filter className="w-4 h-4" />
          <span className="text-xs font-bold uppercase tracking-wider">Filters</span>
        </div>
        <div className="h-4 w-px bg-slate-200 hidden sm:block mx-2"></div>
        <div className="flex flex-1 flex-col sm:flex-row gap-3">
          <div className="flex-1 sm:max-w-[200px]">
            <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Section</label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value as Section)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            >
              <option value="All">All Sections</option>
              <option value="NPL">NPL</option>
              <option value="RTL">RTL</option>
              <option value="IMP">IMP</option>
              <option value="MTPP">MTPP</option>
            </select>
          </div>
          <div className="flex-1 sm:max-w-[200px]">
            <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">PIC / Individual</label>
            <select
              value={selectedPIC}
              onChange={(e) => setSelectedPIC(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            >
              <option value="All">All PICs</option>
              {allPICsList.map(pic => (
                <option key={pic} value={pic}>{pic}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* ROW 1: 4 STAT CARDS */}
        <div 
          onClick={() => onNavigateToProjects && onNavigateToProjects('All')}
          className="bg-white border border-slate-200 rounded-xl p-5 flex gap-5 items-center shadow-sm cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all group"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#f0f4ff] flex items-center justify-center shrink-0">
            <Calendar className="w-6 h-6 text-[#6366f1]" />
          </div>
          <div className="flex flex-col">
            <p className="text-slate-500 text-[13px] font-semibold mb-0.5">Total Project R&D</p>
            <span className="text-3xl font-bold leading-none mb-1 text-slate-800">{totalProjects}</span>
            <span className="text-[#6366f1] text-[11px] font-semibold">SLA Timeline Terintegrasi</span>
          </div>
        </div>
        
        <div 
          onClick={() => onNavigateToProjects && onNavigateToProjects('Completed')}
          className="bg-white border border-slate-200 rounded-xl p-5 flex gap-5 items-center shadow-sm cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all group"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#ecfdf5] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6 text-[#10b981]" />
          </div>
          <div className="flex flex-col">
            <p className="text-slate-500 text-[13px] font-semibold mb-0.5">Project Selesai (Closed)</p>
            <span className="text-3xl font-bold leading-none mb-1 text-slate-800">{completedProjects}</span>
            <span className="text-[#10b981] text-[11px] font-semibold">Pencapaian {completedPercentage}%</span>
          </div>
        </div>

        <div 
          onClick={() => onNavigateToProjects && onNavigateToProjects('On-Going')}
          className="bg-white border border-slate-200 rounded-xl p-5 flex gap-5 items-center shadow-sm cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all group"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#fffbeb] flex items-center justify-center shrink-0">
            <PlayCircle className="w-6 h-6 text-[#f59e0b]" />
          </div>
          <div className="flex flex-col">
            <p className="text-slate-500 text-[13px] font-semibold mb-0.5">Project On Going</p>
            <span className="text-3xl font-bold leading-none mb-1 text-slate-800">{ongoingProjects}</span>
            <span className="text-[#d97706] text-[11px] font-semibold">Sedang Berjalan {ongoingPercentage}%</span>
          </div>
        </div>

        <div 
          onClick={() => onNavigateToProjects && onNavigateToProjects('Critical Delays')}
          className="bg-white border border-slate-200 rounded-xl p-5 flex gap-5 items-center shadow-sm cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all group"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#fff1f2] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6 text-[#f43f5e]" />
          </div>
          <div className="flex flex-col">
            <p className="text-slate-500 text-[13px] font-semibold mb-0.5">Akumulasi Kemunduran</p>
            <span className="text-3xl font-bold leading-none mb-1 text-slate-800">{totalDelay} Hari</span>
            <span className="text-[#e11d48] text-[11px] font-semibold">Rata-rata Progress {averageProgress}%</span>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col">
        <h2 className="text-lg font-bold text-slate-800">Rasio Penyelesaian Project</h2>
        <p className="text-sm text-slate-500 mb-8">Target KPI Departemen R&D: 85% Closed</p>

        <div className="flex justify-center items-center relative h-64 mb-8">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={[
                  { name: 'Completed', value: completedProjects, fill: '#10b981' },
                  { name: 'On-Going', value: ongoingProjects, fill: '#f59e0b' },
                  { name: 'Hold/Cancel', value: holdCancelProjects, fill: '#94a3b8' }
                ]}
                cx="50%"
                cy="50%"
                innerRadius={80}
                outerRadius={100}
                paddingAngle={2}
                dataKey="value"
                stroke="none"
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute flex flex-col items-center justify-center">
            <span className="text-3xl font-extrabold text-slate-900">{completedPercentage}%</span>
            <span className="text-xs font-bold text-slate-500 tracking-wider">SELESAI</span>
          </div>
        </div>

        <div className="space-y-3 max-w-3xl mx-auto w-full">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-[#10b981]"></div>
              <span className="text-slate-700">Closed / Selesai</span>
            </div>
            <div className="font-bold text-slate-800">
              {completedProjects} Project ({completedPercentage}%)
            </div>
          </div>
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-[#f59e0b]"></div>
              <span className="text-slate-700">On Going / Berjalan</span>
            </div>
            <div className="font-bold text-slate-800">
              {ongoingProjects} Project ({ongoingPercentage}%)
            </div>
          </div>
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-[#94a3b8]"></div>
              <span className="text-slate-700">Cancel / Hold</span>
            </div>
            <div className="font-bold text-slate-800">
              {holdCancelProjects} Project ({holdCancelPercentage}%)
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col">
        <h2 className="text-lg font-bold text-slate-800">Rincian Berdasarkan Kategori Project</h2>
        <p className="text-sm text-slate-500 mb-8">Klasifikasi tingkat kerumitan project R&D (Heavy, Medium, Easy)</p>
        
        <div className="space-y-8">
          <div>
            <div className="flex justify-between items-end mb-2">
              <span className="text-sm font-bold text-slate-700 uppercase tracking-wide">Heavy Project (Tingkat Tinggi)</span>
              <span className="text-sm font-bold text-slate-900">{filteredProjects.filter(p => p.kategori === 'Heavy' && p.status === 'Completed').length} dari {heavyCount} Selesai</span>
            </div>
            <div className="w-full h-4 bg-red-100 rounded-full overflow-hidden relative">
              <div className="h-full bg-red-500 rounded-full" style={{ width: `${heavyCount > 0 ? (filteredProjects.filter(p => p.kategori === 'Heavy' && p.status === 'Completed').length / heavyCount) * 100 : 0}%` }}></div>
            </div>
            <div className="flex justify-between items-center mt-2 text-xs text-slate-400">
              <span>Contoh: Formulasi Ready-to-Heat, Nutrition Facts</span>
              <span>{heavyCount} Total</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-end mb-2">
              <span className="text-sm font-bold text-slate-700 uppercase tracking-wide">Medium Project (Tingkat Menengah)</span>
              <span className="text-sm font-bold text-slate-900">{filteredProjects.filter(p => p.kategori === 'Medium' && p.status === 'Completed').length} dari {mediumCount} Selesai</span>
            </div>
            <div className="w-full h-4 bg-blue-100 rounded-full overflow-hidden relative">
              <div className="h-full bg-blue-500 rounded-full" style={{ width: `${mediumCount > 0 ? (filteredProjects.filter(p => p.kategori === 'Medium' && p.status === 'Completed').length / mediumCount) * 100 : 0}%` }}></div>
            </div>
            <div className="flex justify-between items-center mt-2 text-xs text-slate-400">
              <span>Contoh: Trial Thermos, Mesin Sealer, Pan Hard Anodized</span>
              <span>{mediumCount} Total</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-end mb-2">
              <span className="text-sm font-bold text-slate-700 uppercase tracking-wide">Easy Project (Sederhana)</span>
              <span className="text-sm font-bold text-slate-900">{filteredProjects.filter(p => p.kategori === 'Easy' && p.status === 'Completed').length} dari {easyCount} Selesai</span>
            </div>
            <div className="w-full h-4 bg-pink-100 rounded-full overflow-hidden relative">
              <div className="h-full bg-pink-500 rounded-full" style={{ width: `${easyCount > 0 ? (filteredProjects.filter(p => p.kategori === 'Easy' && p.status === 'Completed').length / easyCount) * 100 : 0}%` }}></div>
            </div>
            <div className="flex justify-between items-center mt-2 text-xs text-slate-400">
              <span>Contoh: Sendok makan alternatif, sedotan konyaku, kompor listrik</span>
              <span>{easyCount} Total</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-100">
          <div className="flex gap-6">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span className="text-sm text-slate-600">Heavy</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span className="text-sm text-slate-600">Medium</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-pink-500"></div>
              <span className="text-sm text-slate-600">Easy</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-3 rounded-full bg-slate-200"></div>
            <span className="text-sm text-slate-500">On Going / Cancelled</span>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <svg className="w-5 h-5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
              Trend Pencapaian Kinerja R&D {selectedPIC !== 'All' ? `(${selectedPIC})` : (selectedSection !== 'All' ? `(${selectedSection})` : '')}
            </h2>
            <p className="text-sm text-slate-500 mt-1">Nilai Akhir KPI Terbobot Bulanan (Januari - Desember 2026)</p>
          </div>
          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50 text-sm">
            <div className="px-4 py-2 bg-white text-indigo-600 font-semibold border-r border-slate-200">Data Aktual (Jan-Mei)</div>
            <div className="px-4 py-2 text-slate-500">Target Ideal: 80.00</div>
          </div>
        </div>

        <div className="h-80 w-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" axisLine={{stroke: '#e2e8f0'}} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dx={-10} domain={[60, 100]} ticks={[60, 70, 80, 90, 100]} />
              <Tooltip 
                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} 
                itemStyle={{ color: '#1e293b', fontWeight: 600 }}
                formatter={(value: number) => [`${value}%`, 'Average KPI']}
              />
              <Line type="monotone" dataKey="ideal" stroke="#f43f5e" strokeWidth={1} strokeDasharray="5 5" dot={false} activeDot={false} name="Target Ideal" />
              <Line type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={3} dot={{ r: 4, strokeWidth: 2, fill: '#6366f1' }} activeDot={{ r: 6 }} name="Average KPI" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
