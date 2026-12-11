import React, { useState, useRef, useEffect } from 'react';
import { AppView, Project, Section, UserAccount, UserPermissions } from '../types';
import { ActiveBellAlert } from '../utils/dashboardAnalytics';
import {
  Bell,
  Search,
  Layers,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FileJson,
  Calendar,
  AlertTriangle,
  Clock,
  Archive,
  KeyRound,
  LogOut,
  X,
} from 'lucide-react';

interface HeaderProps {
  currentUser: UserAccount;
  permissions: UserPermissions;
  onLogout: () => void;
  onOpenChangePassword?: () => void;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  onExport: (format: 'excel' | 'pdf') => void;
  selectedYear: string;
  availableYears: string[];
  onYearChange: (year: string) => void;
  activeView: AppView;
  currentSection?: Section;
  activeAlerts: ActiveBellAlert[];
  onOpenAlertProject: (project: Project) => void;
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
  onOpenChangePassword,
  searchTerm,
  onSearchChange,
  onExport,
  selectedYear,
  availableYears,
  onYearChange,
  activeView,
  currentSection = 'All',
  activeAlerts,
  onOpenAlertProject,
  onNavigateToDelays,
  isExporting = false,
  onOpenYearManager,
  onExportJSON,
  onSearchSubmit,
}: HeaderProps) {
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (isMobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [isMobileSearchOpen]);

  useEffect(() => {
    if (activeView !== 'tracker' && isMobileSearchOpen) {
      setIsMobileSearchOpen(false);
    }
  }, [activeView, isMobileSearchOpen]);

  const showProjectSearch = activeView === 'tracker';
  const isKpiExportView = activeView === 'kpi' || activeView === 'support';
  const exportLabel = isKpiExportView ? 'Export KPI' : 'Export';
  const roleSubtitle =
    currentUser.section === 'All'
      ? currentUser.role
      : `${currentUser.section} · ${currentUser.role}`;

  return (
    <header className="relative h-14 bg-white border-b border-slate-200/75 px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
      {/* Mobile Expandable Search Overlay (< sm, only on Projects Hub) */}
      {showProjectSearch && isMobileSearchOpen && (
        <div className="sm:hidden absolute inset-0 z-40 bg-white px-3 flex items-center gap-2 border-b border-slate-200">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={mobileSearchInputRef}
              type="text"
              aria-label="Search projects"
              placeholder="Cari kode, nama project, atau PIC..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (activeView !== 'tracker' && onSearchSubmit) {
                    onSearchSubmit();
                  }
                  setIsMobileSearchOpen(false);
                } else if (e.key === 'Escape') {
                  setIsMobileSearchOpen(false);
                }
              }}
              className="w-full h-10 pl-9 pr-8 rounded-lg border border-[#5B52F0] bg-[#F7F8FA] text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsMobileSearchOpen(false)}
            aria-label="Tutup pencarian"
            className="h-10 px-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Left Zone: Mobile Brand Mark, Contextual Breadcrumb & Year Scope */}
      <div className="flex items-center gap-2 md:gap-3 min-w-0">
        <div className="md:hidden w-7 h-7 rounded-lg bg-[#5B52F0] text-white flex items-center justify-center shadow-2xs shrink-0">
          <Layers className="w-4 h-4" />
        </div>

        {/* Clean Breadcrumb */}
        <div className="hidden sm:flex items-center gap-1.5 text-[13px] min-w-0">
          <span className="font-semibold text-slate-900 whitespace-nowrap">
            {VIEW_LABELS[activeView]}
          </span>
          {(activeView === 'tracker' || activeView === 'dashboard') && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span className="text-slate-500 font-medium whitespace-nowrap shrink-0">
                {currentSection === 'All' ? 'Semua Section' : `Section ${currentSection}`}
              </span>
            </>
          )}
        </div>

        <div className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />

        <div className="flex items-center gap-1.5 bg-slate-50/80 border border-slate-200/80 hover:border-slate-300 rounded-lg px-2 sm:px-2.5 py-1.5 shrink-0 transition-colors">
          <Calendar className="w-3.5 h-3.5 text-[#5B52F0] shrink-0" />
          <label htmlFor="global-year-filter" className="sr-only">
            Filter Tahun
          </label>
          <select
            id="global-year-filter"
            aria-label="Filter Tahun"
            value={selectedYear}
            onChange={(e) => onYearChange(e.target.value)}
            className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer tabular-nums"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Tahun {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Right Zone: Contextual Search (Projects Hub only), Export, Alerts, Account */}
      <div className="flex items-center gap-1.5 sm:gap-2 md:gap-2.5 shrink-0">
        {showProjectSearch && (
          <>
            {/* Mobile Search Trigger (< sm) */}
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen(true)}
              aria-label="Cari project"
              className="sm:hidden relative w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200/90 bg-[#F7F8FA] text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <Search className="w-4 h-4" />
              {searchTerm && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#5B52F0]" />
              )}
            </button>

            {/* Desktop / Tablet Search Input (>= sm) */}
            <div className="relative hidden sm:block">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                aria-label="Search projects"
                placeholder="Cari kode, nama project, PIC..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-44 lg:w-56 pl-8 pr-7 py-1.5 rounded-lg border border-slate-200/80 bg-slate-50/80 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] transition-all"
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
          </>
        )}

        <div className="relative" ref={exportMenuRef}>
          <button
            type="button"
            onClick={() => setIsExportOpen(!isExportOpen)}
            disabled={isExporting}
            aria-label={exportLabel}
            aria-expanded={isExportOpen}
            className="h-9 sm:h-auto w-9 sm:w-auto flex items-center justify-center sm:justify-start gap-1.5 bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 disabled:opacity-60 disabled:cursor-not-allowed sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
            <span className="hidden sm:inline">{isExporting ? 'Mengekspor...' : exportLabel}</span>
            <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:block" />
          </button>

          {isExportOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-slate-200 shadow-lg rounded-xl py-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  onExport('excel');
                  setIsExportOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                {isKpiExportView ? 'Export IPP KPI (Excel)' : 'Export Projects (Excel)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onExport('pdf');
                  setIsExportOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
              >
                <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                {isKpiExportView ? 'Export KPI (PDF)' : 'Export Projects (PDF)'}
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
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
                  >
                    <FileJson className="w-4 h-4 text-[#5B52F0] shrink-0" />
                    Simpan Backup JSON ({selectedYear})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenYearManager();
                      setIsExportOpen(false);
                    }}
                    className="md:hidden w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
                  >
                    <Archive className="w-4 h-4 text-[#5B52F0] shrink-0" />
                    Arsip &amp; Kelola Tahun
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="relative" ref={notifMenuRef}>
          <button
            type="button"
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            aria-label="Perlu perhatian aktif"
            aria-expanded={isNotifOpen}
            className="relative w-9 h-9 sm:w-auto sm:h-auto sm:p-1.5 flex items-center justify-center text-slate-600 sm:text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {activeAlerts.length > 0 && (
              <span className="absolute top-0.5 right-0.5 sm:-top-0.5 sm:-right-0.5 min-w-[15px] h-[15px] px-1 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums">
                {activeAlerts.length}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-[min(19rem,calc(100vw-1.5rem))] bg-white border border-slate-200 shadow-lg rounded-xl overflow-hidden z-50">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Perlu Perhatian Aktif</span>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {activeAlerts.length} project
                </span>
              </div>
              {activeAlerts.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Seluruh project aktif berjalan sesuai jadwal pada periode ini.
                </div>
              ) : (
                <>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {activeAlerts.slice(0, 6).map((alert) => {
                      const isCritical = alert.severity === 'critical';
                      return (
                        <button
                          key={alert.project.id}
                          type="button"
                          onClick={() => {
                            setIsNotifOpen(false);
                            onOpenAlertProject(alert.project);
                          }}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          {isCritical ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              {alert.project.namaProject}
                            </p>
                            <p
                              className={`text-[11px] font-medium tabular-nums truncate ${
                                isCritical ? 'text-rose-600' : 'text-amber-700'
                              }`}
                            >
                              {alert.project.kodeProject} · {alert.reason}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNotifOpen(false);
                        onNavigateToDelays();
                      }}
                      className="w-full text-center text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] cursor-pointer"
                    >
                      Lihat semua ({activeAlerts.length}) di Projects Hub →
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Logged-in User Profile + Logout */}
        <div className="border-l border-slate-200/75 pl-1.5 sm:pl-2 md:pl-3 flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#5B52F0] text-white flex items-center justify-center text-[11px] font-semibold shrink-0">
              {currentUser.initials}
            </div>
            <div className="hidden lg:flex flex-col leading-tight min-w-0">
              <span className="text-xs font-semibold text-slate-800 truncate max-w-[140px]">
                {currentUser.fullName}
              </span>
              <span className="text-[11px] text-slate-500 whitespace-nowrap">{roleSubtitle}</span>
            </div>
          </div>

          {onOpenChangePassword && (
            <button
              type="button"
              onClick={onOpenChangePassword}
              aria-label="Ganti kata sandi"
              title="Ganti Kata Sandi"
              className="h-9 sm:h-auto w-9 sm:w-auto inline-flex items-center justify-center gap-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 text-slate-600 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="hidden xl:inline">Sandi</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar atau ganti akun"
            title="Keluar / Ganti Akun"
            className="h-9 sm:h-auto w-9 sm:w-auto inline-flex items-center justify-center sm:justify-start gap-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 text-slate-600 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>
    </header>
  );
}
