import React, { useState, useRef, useEffect } from 'react';
import { AppView, Project, Section, UserAccount, UserPermissions } from '../types';
import {
  Bell,
  Search,
  Menu,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FileJson,
  Calendar,
  AlertTriangle,
  Database,
  LogOut,
  X,
} from 'lucide-react';

interface HeaderProps {
  currentUser: UserAccount;
  permissions: UserPermissions;
  onLogout: () => void;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  onMenuClick: () => void;
  onExport: (format: 'excel' | 'pdf') => void;
  selectedYear: string;
  availableYears: string[];
  onYearChange: (year: string) => void;
  activeView: AppView;
  currentSection?: Section;
  delayedProjects: Project[];
  onNavigateToDelays: () => void;
  isExporting?: boolean;
  onOpenYearManager: () => void;
  onExportJSON: () => void | Promise<unknown>;
  onSearchSubmit?: () => void;
}

const VIEW_LABELS: Record<AppView, string> = {
  dashboard: 'Dashboard',
  tracker: 'Projects Hub',
  kpi: 'Performance KPI',
  support: 'Support Data KPI',
  team: 'Tim & Akun',
};

export function Header({
  currentUser,
  permissions,
  onLogout,
  searchTerm,
  onSearchChange,
  onMenuClick,
  onExport,
  selectedYear,
  availableYears,
  onYearChange,
  activeView,
  currentSection = 'All',
  delayedProjects,
  onNavigateToDelays,
  isExporting = false,
  onOpenYearManager,
  onExportJSON,
  onSearchSubmit,
}: HeaderProps) {
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setIsExportOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const exportLabel = activeView === 'kpi' ? 'Export KPI' : 'Export';
  const roleSubtitle =
    currentUser.section === 'All'
      ? currentUser.role
      : `${currentUser.section} · ${currentUser.role}`;

  return (
    <header className="h-14 bg-white border-b border-slate-200/90 px-4 md:px-6 flex items-center justify-between gap-3 shrink-0">
      {/* Left Zone: Contextual Breadcrumb + Year Scope */}
      <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="p-1.5 -ml-1 text-slate-500 hover:bg-slate-100 rounded-md lg:hidden shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* ClickUp-style Breadcrumb */}
        <div className="hidden sm:flex items-center gap-1.5 text-[13px] min-w-0">
          <span className="font-semibold text-slate-900 whitespace-nowrap">
            {VIEW_LABELS[activeView]}
          </span>
          {activeView === 'tracker' && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span className="text-slate-500 font-medium whitespace-nowrap truncate">
                {currentSection === 'All' ? 'All Sections' : `Section ${currentSection}`}
              </span>
            </>
          )}
        </div>

        <div className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />

        <div className="flex items-center gap-1.5 bg-[#F7F8FA] border border-slate-200/90 hover:border-slate-300 rounded-lg px-2.5 py-1.5 shrink-0 transition-colors">
          <Calendar className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
          <label htmlFor="global-year-filter" className="sr-only">
            Filter Tahun
          </label>
          <select
            id="global-year-filter"
            aria-label="Filter Tahun"
            value={selectedYear}
            onChange={(e) => onYearChange(e.target.value)}
            className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer tabular-nums"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Year {yr}
              </option>
            ))}
          </select>
        </div>

        {permissions.canExportBackupJSON && (
          <button
            type="button"
            onClick={onOpenYearManager}
            aria-label="Kelola Tahun & Backup JSON"
            title={
              permissions.canManageYears
                ? 'Tambah/hapus tahun atau simpan/pulihkan backup JSON per tahun'
                : 'Lihat kapasitas data dan unduh backup JSON per tahun'
            }
            className="flex items-center gap-1.5 bg-white border border-slate-200/90 hover:border-[#5B52F0]/40 hover:bg-[#EEF0FF]/60 text-slate-700 hover:text-[#4338CA] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
            <span className="hidden md:inline">Tahun &amp; JSON</span>
          </button>
        )}
      </div>

      {/* Right Zone: Search, Export, Delay Alerts, Account */}
      <div className="flex items-center gap-2 md:gap-2.5 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            aria-label="Search projects"
            placeholder="Search project..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && activeView !== 'tracker' && onSearchSubmit) {
                onSearchSubmit();
              }
            }}
            className="w-32 sm:w-44 lg:w-52 pl-8 pr-7 py-1.5 rounded-lg border border-slate-200/90 bg-[#F7F8FA] text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            onClick={() => setIsExportOpen(!isExportOpen)}
            disabled={isExporting}
            className="flex items-center gap-1.5 bg-white border border-slate-200/90 text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-60 disabled:cursor-not-allowed px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="hidden sm:inline">{isExporting ? 'Exporting...' : exportLabel}</span>
            <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:block" />
          </button>

          {isExportOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 shadow-lg rounded-xl py-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  onExport('excel');
                  setIsExportOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                {activeView === 'kpi' ? 'Export KPI (Excel)' : 'Export Projects (Excel)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onExport('pdf');
                  setIsExportOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
              >
                <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                {activeView === 'kpi' ? 'Export KPI (PDF)' : 'Export Projects (PDF)'}
              </button>
              {permissions.canExportBackupJSON && (
                <>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      onExportJSON();
                      setIsExportOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
                  >
                    <FileJson className="w-4 h-4 text-[#5B52F0] shrink-0" />
                    Save JSON ({selectedYear})
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="relative hidden sm:block" ref={notifMenuRef}>
          <button
            type="button"
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            aria-label="Delay alerts"
            className="relative p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <Bell className="w-4 h-4" />
            {delayedProjects.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums">
                {delayedProjects.length}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-72 bg-white border border-slate-200 shadow-lg rounded-xl overflow-hidden z-50">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">SLA Delay Alerts</span>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {delayedProjects.length} project
                </span>
              </div>
              {delayedProjects.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Tidak ada proyek yang mengalami keterlambatan pada periode ini.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {delayedProjects.slice(0, 6).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setIsNotifOpen(false);
                        onNavigateToDelays();
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-start gap-2.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {p.namaProject}
                        </p>
                        <p className="text-[11px] text-rose-600 font-medium tabular-nums">
                          {p.kodeProject} · Delay {p.delayDays} hari kerja
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Logged-in User Profile + Logout */}
        <div className="border-l border-slate-200/90 pl-2 md:pl-3 flex items-center gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#5B52F0] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
              {currentUser.initials}
            </div>
            <div className="hidden xl:flex flex-col leading-tight min-w-0">
              <span className="text-xs font-semibold text-slate-800 truncate max-w-[140px]">
                {currentUser.fullName}
              </span>
              <span className="text-[11px] text-slate-500 whitespace-nowrap">{roleSubtitle}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar atau ganti akun"
            title="Keluar / Ganti Akun"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 hover:text-slate-900 text-slate-600 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>
    </header>
  );
}
