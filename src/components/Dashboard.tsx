import React, { useMemo, useState, useEffect } from 'react';
import { Project, Role, Section, EmployeeSupportData } from '../types';
import {
  PieChart,
  Pie,
  ResponsiveContainer,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Filter,
  Calendar,
  CheckCircle2,
  PlayCircle,
  AlertTriangle,
  TrendingUp,
  ArrowUpRight,
} from 'lucide-react';
import {
  calculateDashboardStats,
  calculateEmployeeKPI,
  extractPICs,
  getMonthSupportData,
  MONTHS,
} from '../utils';

interface DashboardProps {
  projects: Project[];
  role: Role;
  selectedYear: string;
  accessibleSections: Section[];
  currentSection: Section;
  onSectionChange: (section: Section) => void;
  manualKPIs?: Record<string, EmployeeSupportData>;
  onNavigateToProjects?: (
    filter: string | null,
    section?: Section,
    pic?: string
  ) => void;
}

export function Dashboard({
  projects,
  role,
  selectedYear,
  accessibleSections,
  currentSection,
  onSectionChange,
  manualKPIs = {},
  onNavigateToProjects,
}: DashboardProps) {
  const [selectedPIC, setSelectedPIC] = useState<string>('All');

  const sectionProjects = useMemo(() => {
    if (currentSection === 'All') return projects;
    return projects.filter((p) => p.section === currentSection);
  }, [projects, currentSection]);

  const allPICsList = useMemo(() => {
    const pics = new Set<string>();
    sectionProjects.forEach((p) => {
      extractPICs(p.pic).forEach((individualPic) => pics.add(individualPic));
    });
    return Array.from(pics).sort();
  }, [sectionProjects]);

  useEffect(() => {
    if (selectedPIC !== 'All' && !allPICsList.includes(selectedPIC)) {
      setSelectedPIC('All');
    }
  }, [allPICsList, selectedPIC]);

  const filteredProjects = useMemo(() => {
    if (role === 'PIC / Staff' || selectedPIC === 'All') {
      return sectionProjects;
    }
    return sectionProjects.filter((p) => extractPICs(p.pic).includes(selectedPIC));
  }, [sectionProjects, selectedPIC, role]);

  const stats = useMemo(
    () => calculateDashboardStats(filteredProjects),
    [filteredProjects]
  );

  const donutData = useMemo(
    () => [
      { name: 'Completed', value: stats.completedProjects, fill: '#10b981' },
      { name: 'On-Going', value: stats.ongoingProjects, fill: '#f59e0b' },
      { name: 'Overdue', value: stats.overdueProjects, fill: '#f43f5e' },
      { name: 'Hold/Cancel', value: stats.holdCancelProjects, fill: '#94a3b8' },
    ],
    [stats]
  );

  const trendData = useMemo(() => {
    const allPICs: string[] = Array.from(
      new Set<string>(filteredProjects.flatMap((p) => extractPICs(p.pic)))
    ).filter((pic) => pic !== 'TBD');

    const activePICs =
      role !== 'PIC / Staff' && selectedPIC !== 'All' ? [selectedPIC] : allPICs;

    const picCumulativeScores: Record<string, number[]> = {};

    activePICs.forEach((pic) => {
      let sumTotal = 0;
      const cumulative: number[] = [];
      MONTHS.forEach((month, idx) => {
        const supportData = getMonthSupportData(manualKPIs, pic, selectedYear, month);
        const kpi = calculateEmployeeKPI(
          filteredProjects,
          pic,
          supportData,
          month,
          selectedYear
        );
        sumTotal += kpi.totalScore;
        cumulative.push(sumTotal / (idx + 1));
      });
      picCumulativeScores[pic] = cumulative;
    });

    return MONTHS.map((month, idx) => {
      let monthSum = 0;
      activePICs.forEach((pic) => {
        monthSum += picCumulativeScores[pic]?.[idx] || 0;
      });
      return {
        name: month,
        score:
          activePICs.length > 0
            ? Number((monthSum / activePICs.length).toFixed(1))
            : 0,
        ideal: 80,
      };
    });
  }, [filteredProjects, manualKPIs, selectedYear, selectedPIC, role]);

  const navigateWithContext = (statusFilter: string | null) => {
    if (onNavigateToProjects) {
      onNavigateToProjects(
        statusFilter,
        currentSection,
        role !== 'PIC / Staff' && selectedPIC !== 'All' ? selectedPIC : ''
      );
    }
  };

  return (
    <div className="flex-1 p-4 md:p-6 overflow-y-auto min-h-0 flex flex-col gap-5 bg-[#F7F8FA]">
      {/* ClickUp-style Compact Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white px-4 py-3 rounded-xl border border-slate-200/90 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
            <Filter className="w-3.5 h-3.5 text-[#5B52F0]" />
            <span className="text-xs font-semibold text-slate-700">Filter Overview</span>
          </div>
          <div className="h-4 w-px bg-slate-200 hidden sm:block" />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="dashboard-section-filter"
                className="text-xs font-medium text-slate-500"
              >
                Section
              </label>
              <select
                id="dashboard-section-filter"
                value={currentSection}
                disabled={accessibleSections.length <= 1}
                onChange={(e) => onSectionChange(e.target.value as Section)}
                className="bg-[#F7F8FA] border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] transition-colors disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              >
                {accessibleSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec === 'All' ? 'All Sections' : sec}
                  </option>
                ))}
              </select>
            </div>
            {role !== 'PIC / Staff' && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="dashboard-pic-filter"
                  className="text-xs font-medium text-slate-500"
                >
                  PIC
                </label>
                <select
                  id="dashboard-pic-filter"
                  value={selectedPIC}
                  onChange={(e) => setSelectedPIC(e.target.value)}
                  className="bg-[#F7F8FA] border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] transition-colors"
                >
                  <option value="All">All PICs</option>
                  {allPICsList.map((pic) => (
                    <option key={pic} value={pic}>
                      {pic}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          Periode {selectedYear === 'All' ? 'Semua Tahun' : selectedYear} · Target Ideal 80.0
        </div>
      </div>

      {/* 4 STAT CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => navigateWithContext(null)}
          className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between text-left cursor-pointer hover:border-[#5B52F0]/50 hover:shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Total Project R&amp;D
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#EEF0FF] flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4 text-[#5B52F0]" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {stats.totalProjects}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5B52F0] group-hover:translate-x-0.5 transition-transform">
              SLA Terintegrasi
              <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateWithContext('Completed')}
          className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between text-left cursor-pointer hover:border-emerald-300 hover:shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Project Selesai (Closed)
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {stats.completedProjects}
            </span>
            <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
              Pencapaian {stats.completedPercentage}%
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateWithContext('On-Going')}
          className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between text-left cursor-pointer hover:border-amber-300 hover:shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Project On Going
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center shrink-0">
              <PlayCircle className="w-4 h-4 text-amber-600" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {stats.ongoingProjects}
            </span>
            <span className="text-[11px] font-semibold text-amber-700 tabular-nums">
              Berjalan {stats.ongoingPercentage}%
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateWithContext('Critical Delays')}
          className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between text-left cursor-pointer hover:border-rose-300 hover:shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-500 truncate">
              Akumulasi Kemunduran
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {stats.totalDelay}{' '}
                <span className="text-base font-semibold text-slate-500">Hari</span>
              </span>
              <span className="text-[11px] font-semibold text-rose-600 tabular-nums">
                Overdue: {stats.overdueProjects} ({stats.overduePercentage}%)
              </span>
            </div>
            <div className="mt-1.5 text-[11px] font-medium text-slate-500 tabular-nums">
              {stats.totalDelay > 0
                ? `${stats.closedDelay} hr Closed · ${stats.activeDelay} hr Aktif`
                : `Avg Progress ${stats.averageProgress}%`}
            </div>
          </div>
        </button>
      </div>

      {/* 2-COLUMN ANALYTICS ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* DONUT CHART */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900">Rasio Penyelesaian Project</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-3">
              Target KPI Departemen R&amp;D: 85% Closed
            </p>
          </div>

          <div className="flex justify-center items-center relative h-52 my-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={66}
                  outerRadius={86}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="none"
                  isAnimationActive={false}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [`${value} Project`, name]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgb(15 23 42 / 0.08)',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {stats.completedPercentage}%
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Selesai</span>
            </div>
          </div>

          <div className="space-y-1 mt-4 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => navigateWithContext('Completed')}
              className="w-full flex items-center justify-between text-xs px-2 py-1.5 -mx-2 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-sm bg-[#10b981]" />
                <span className="text-slate-600 font-medium">Closed / Selesai</span>
              </div>
              <div className="font-semibold text-slate-900 tabular-nums">
                {stats.completedProjects} Project ({stats.completedPercentage}%)
              </div>
            </button>
            <button
              type="button"
              onClick={() => navigateWithContext('On-Going')}
              className="w-full flex items-center justify-between text-xs px-2 py-1.5 -mx-2 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-sm bg-[#f59e0b]" />
                <span className="text-slate-600 font-medium">On Going / Berjalan</span>
              </div>
              <div className="font-semibold text-slate-900 tabular-nums">
                {stats.ongoingProjects} Project ({stats.ongoingPercentage}%)
              </div>
            </button>
            <button
              type="button"
              onClick={() => navigateWithContext('Overdue')}
              className="w-full flex items-center justify-between text-xs px-2 py-1.5 -mx-2 rounded-lg hover:bg-rose-50/70 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-sm bg-[#f43f5e]" />
                <span className="text-slate-600 font-medium">Overdue / Terlambat</span>
              </div>
              <div className="font-semibold text-rose-700 tabular-nums">
                {stats.overdueProjects} Project ({stats.overduePercentage}%)
              </div>
            </button>
            <button
              type="button"
              onClick={() => navigateWithContext('Hold/Cancel')}
              className="w-full flex items-center justify-between text-xs px-2 py-1.5 -mx-2 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 rounded-sm bg-[#94a3b8]" />
                <span className="text-slate-600 font-medium">Cancel / Hold</span>
              </div>
              <div className="font-semibold text-slate-900 tabular-nums">
                {stats.holdCancelProjects} Project ({stats.holdCancelPercentage}%)
              </div>
            </button>
          </div>
        </div>

        {/* COMPLEXITY BREAKDOWN */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900">
              Rincian Berdasarkan Kategori Project
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-6">
              Klasifikasi tingkat kerumitan project R&amp;D (Heavy, Medium, Easy)
            </p>

            <div className="space-y-6">
              <div>
                <div className="flex justify-between items-end mb-1.5">
                  <span className="text-xs font-bold text-slate-800">
                    Heavy Project · Tingkat Tinggi
                  </span>
                  <span className="text-xs font-semibold text-slate-900 tabular-nums">
                    {stats.heavyCompleted} dari {stats.heavyCount} Selesai
                  </span>
                </div>
                <div className="w-full h-2.5 bg-red-100/90 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500 rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        stats.heavyCount > 0
                          ? (stats.heavyCompleted / stats.heavyCount) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex justify-between items-center mt-1.5 text-[11px] text-slate-500">
                  <span>Pengembangan produk baru, formulasi kompleks, validasi penuh</span>
                  <span className="tabular-nums shrink-0 ml-2">{stats.heavyCount} Total</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-end mb-1.5">
                  <span className="text-xs font-bold text-slate-800">
                    Medium Project · Tingkat Menengah
                  </span>
                  <span className="text-xs font-semibold text-slate-900 tabular-nums">
                    {stats.mediumCompleted} dari {stats.mediumCount} Selesai
                  </span>
                </div>
                <div className="w-full h-2.5 bg-blue-100/90 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        stats.mediumCount > 0
                          ? (stats.mediumCompleted / stats.mediumCount) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex justify-between items-center mt-1.5 text-[11px] text-slate-500">
                  <span>Modifikasi proses, uji mesin/kemasan, peningkatan performa</span>
                  <span className="tabular-nums shrink-0 ml-2">{stats.mediumCount} Total</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-end mb-1.5">
                  <span className="text-xs font-bold text-slate-800">
                    Easy Project · Sederhana
                  </span>
                  <span className="text-xs font-semibold text-slate-900 tabular-nums">
                    {stats.easyCompleted} dari {stats.easyCount} Selesai
                  </span>
                </div>
                <div className="w-full h-2.5 bg-pink-100/90 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-pink-500 rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        stats.easyCount > 0
                          ? (stats.easyCompleted / stats.easyCount) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex justify-between items-center mt-1.5 text-[11px] text-slate-500">
                  <span>Alternatif material minor, evaluasi cepat, penyesuaian spesifikasi</span>
                  <span className="tabular-nums shrink-0 ml-2">{stats.easyCount} Total</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
            <div className="flex gap-4">
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm bg-red-500" />
                <span>Heavy</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm bg-blue-500" />
                <span>Medium</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm bg-pink-500" />
                <span>Easy</span>
              </div>
            </div>
            <span>Sisa bar: On Going / Overdue / Hold</span>
          </div>
        </div>
      </div>

      {/* KPI TREND CHART */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#5B52F0]" />
              Trend Pencapaian Kinerja R&amp;D{' '}
              {role !== 'PIC / Staff' && selectedPIC !== 'All'
                ? `(${selectedPIC})`
                : currentSection !== 'All'
                ? `(${currentSection})`
                : ''}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nilai Akhir KPI Terbobot Bulanan Kumulatif (
              {selectedYear === 'All' ? 'Semua Tahun' : `Januari – Desember ${selectedYear}`})
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums shrink-0">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
              <span className="w-3 h-0.5 bg-[#5B52F0] inline-block rounded-full" />
              Average KPI
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-rose-500 inline-block" />
              Target Ideal 80.0
            </span>
          </div>
        </div>

        <div className="h-72 w-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="name"
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
                tick={{ fontSize: 12, fill: '#64748b' }}
                dy={10}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: '#64748b' }}
                dx={-10}
                domain={[0, 100]}
                ticks={[0, 20, 40, 60, 80, 100]}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  fontSize: '12px',
                  boxShadow: '0 4px 12px rgb(15 23 42 / 0.08)',
                }}
                itemStyle={{ color: '#1e293b', fontWeight: 600 }}
                formatter={(value: number, name: string) => [
                  `${value}`,
                  name === 'ideal' ? 'Target Ideal' : 'Average KPI',
                ]}
              />
              <Line
                type="monotone"
                dataKey="ideal"
                stroke="#f43f5e"
                strokeWidth={1.5}
                strokeDasharray="5 5"
                dot={false}
                activeDot={false}
                name="ideal"
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="score"
                stroke="#5B52F0"
                strokeWidth={2.5}
                dot={{ r: 3.5, strokeWidth: 2, fill: '#5B52F0' }}
                activeDot={{ r: 5.5 }}
                name="score"
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
