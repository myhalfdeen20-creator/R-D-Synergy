import React, { useState, useRef, useEffect } from 'react';
import { AppView, Project, Section, UserAccount, UserPermissions } from '../types';
import { ActiveBellAlert } from '../utils/dashboardAnalytics';
import {
  Bell,
  Search,
  ChevronRight,
  Calendar,
  AlertTriangle,
  Clock,
  Archive,
  KeyRound,
  LogOut,
  X,
  CircleHelp,
} from 'lucide-react';
import { HokBenEmblem } from './HokBenEmblem';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentUser: UserAccount;
  permissions: UserPermissions;
  onLogout: () => void;
  onOpenChangePassword?: () => void;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  selectedYear: string;
  availableYears: string[];
  onYearChange: (year: string) => void;
  activeView: AppView;
  currentSection?: Section;
  activeAlerts: ActiveBellAlert[];
  onOpenAlertProject: (project: Project) => void;
  onNavigateToDelays: () => void;
  onOpenYearManager: () => void;
  onSearchSubmit?: () => void;
  onOpenGuide?: () => void;
}

const VIEW_LABELS: Record<AppView, string> = {
  dashboard: 'Dashboard',
  tracker: 'Projects Hub',
  kpi: 'Performance KPI',
  support: 'Support Data KPI',
  team: 'Tim & Akun',
  system: 'Sistem & Monitoring',
};

const MOBILE_VIEW_LABELS: Record<AppView, string> = {
  dashboard: 'Dashboard',
  tracker: 'Projects',
  kpi: 'KPI Kinerja',
  support: 'Support KPI',
  team: 'Tim & Akun',
  system: 'Sistem',
};

export function Header({
  currentUser,
  permissions,
  onLogout,
  onOpenChangePassword,
  searchTerm,
  onSearchChange,
  selectedYear,
  availableYears,
  onYearChange,
  activeView,
  currentSection = 'All',
  activeAlerts,
  onOpenAlertProject,
  onNavigateToDelays,
  onOpenYearManager,
  onSearchSubmit,
  onOpenGuide,
}: HeaderProps) {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileAccountOpen, setIsMobileAccountOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifMenuRef.current && !notifMenuRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setIsMobileAccountOpen(false);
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
  const roleSubtitle =
    currentUser.section === 'All'
      ? currentUser.role
      : `${currentUser.section} · ${currentUser.role}`;

  return (
    <header className="relative h-14 bg-white border-b border-slate-200/75 px-2.5 sm:px-4 md:px-6 flex items-center justify-between gap-1.5 sm:gap-3 shrink-0">
      {/* Subtle Mobile HokBen Top Accent Line */}
      <div className="md:hidden absolute top-0 inset-x-0 h-[2px] flex pointer-events-none" aria-hidden="true">
        <div className="w-[68%] bg-[#FDB913]" />
        <div className="w-[32%] bg-[#D9232E]" />
      </div>

      {/* Mobile & Tablet Expandable Search Overlay (< lg, only on Projects Hub) */}
      {showProjectSearch && isMobileSearchOpen && (
        <div className="lg:hidden absolute inset-0 z-40 bg-white px-3 sm:px-4 flex items-center gap-2 border-b border-slate-200">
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
              className="w-full h-10 pl-9 pr-8 rounded-lg border border-[#D9232E] bg-[#F7F8FA] text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15"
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

      {/* Left Zone: Mobile Brand Mark + Visible Page Title, Desktop Breadcrumb & Year Scope */}
      <div className="flex items-center gap-2 md:gap-2.5 min-w-0 flex-1 overflow-hidden">
        <HokBenEmblem size="xs" className="md:hidden shrink-0" />

        {/* Visible Mobile Page Title (< sm) */}
        <h1
          data-testid="mobile-page-title"
          className="sm:hidden text-[13px] font-bold tracking-tight text-slate-900 truncate min-w-0"
        >
          {MOBILE_VIEW_LABELS[activeView]}
        </h1>

        {/* Clean Desktop/Tablet Breadcrumb (sm+; section sub-crumb shown from lg+ to keep tablet spacious) */}
        <div className="hidden sm:flex items-center gap-1.5 text-[13px] min-w-0 overflow-hidden">
          <span className="font-semibold text-slate-900 whitespace-nowrap truncate">
            {VIEW_LABELS[activeView]}
          </span>
          {(activeView === 'tracker' || activeView === 'dashboard') && (
            <span className="hidden lg:inline-flex items-center gap-1.5 min-w-0 shrink-0">
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span className="text-slate-500 font-medium whitespace-nowrap">
                {currentSection === 'All' ? 'Semua Section' : `Section ${currentSection}`}
              </span>
            </span>
          )}
        </div>

        <div className="h-4 w-px bg-slate-200 hidden sm:block mx-0.5 shrink-0" />

        {/* Year Scope Selector (compact 4-digit on < sm to preserve full mobile page title) */}
        <div
          data-tour="year-selector"
          className="flex items-center gap-1 sm:gap-1.5 bg-slate-50/80 border border-slate-200/80 hover:border-slate-300 rounded-lg px-1.5 sm:px-2.5 py-1.5 shrink-0 transition-colors"
        >
          <Calendar className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
          <label htmlFor="global-year-filter" className="sr-only">
            Filter Tahun
          </label>
          <select
            id="global-year-filter"
            aria-label="Filter Tahun"
            value={selectedYear}
            onChange={(e) => onYearChange(e.target.value)}
            className="hidden sm:block bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer tabular-nums"
          >
            {(availableYears.length > 1 || selectedYear === 'All') && (
              <option value="All">Semua Tahun</option>
            )}
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Tahun {yr}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter Tahun Mobile"
            value={selectedYear}
            onChange={(e) => onYearChange(e.target.value)}
            className="sm:hidden bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer tabular-nums"
          >
            {(availableYears.length > 1 || selectedYear === 'All') && (
              <option value="All">Semua</option>
            )}
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Right Zone: Contextual Search (Projects Hub), Mobile Arsip & Tahun, Alerts, Account */}
      <div className="flex items-center gap-1 sm:gap-2 md:gap-2.5 shrink-0">
        {showProjectSearch && (
          <>
            {/* Mobile & Tablet Search Trigger (< lg) — avoids crowding header on 640px-1023px */}
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen(true)}
              aria-label="Cari project"
              title="Cari project"
              className="lg:hidden relative w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200/90 bg-[#F7F8FA] text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {searchTerm && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#D9232E]" />
              )}
            </button>

            {/* Desktop Search Input (>= lg) */}
            <div className="relative hidden lg:block">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                aria-label="Search projects"
                placeholder="Cari kode, nama project, PIC..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-48 xl:w-56 pl-8 pr-7 py-1.5 rounded-lg border border-slate-200/80 bg-slate-50/80 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-all"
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

        {/* Direct Mobile Trigger for Arsip & Tahun (< md) */}
        {permissions.canExportBackupJSON && (
          <button
            type="button"
            onClick={onOpenYearManager}
            data-testid="mobile-year-archive-btn"
            aria-label="Arsip & Kelola Tahun"
            title="Arsip & Kelola Tahun"
            className="md:hidden w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-slate-600 hover:text-[#B91C26] text-xs font-medium transition-colors shrink-0 cursor-pointer"
          >
            <Archive className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">Arsip</span>
          </button>
        )}

        {/* Direct Mobile Trigger for Panduan (< sm) */}
        {onOpenGuide && (
          <button
            type="button"
            onClick={onOpenGuide}
            data-tour="mobile-help-btn"
            data-testid="mobile-header-guide-btn"
            aria-label="Buka panduan dan tur aplikasi"
            title="Panduan & Tur Aplikasi"
            className="sm:hidden w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200/80 bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#D9232E] transition-colors shrink-0 cursor-pointer"
          >
            <CircleHelp className="w-4 h-4 shrink-0" />
          </button>
        )}

        <div className="relative mr-0.5 sm:mr-0" ref={notifMenuRef}>
          <button
            type="button"
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            aria-label="Perlu perhatian aktif"
            aria-expanded={isNotifOpen}
            className="relative w-8 h-8 sm:w-auto sm:h-auto sm:p-1.5 flex items-center justify-center text-slate-600 sm:text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {activeAlerts.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 bg-[#D9232E] text-white text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums ring-2 ring-white">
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
                            <AlertTriangle className="w-3.5 h-3.5 text-[#D9232E] shrink-0 mt-0.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              {alert.project.namaProject}
                            </p>
                            <p
                              className={`text-[11px] font-medium tabular-nums truncate ${
                                isCritical ? 'text-[#B91C26]' : 'text-amber-700'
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
                      className="w-full text-center text-xs font-semibold text-[#D9232E] hover:text-[#B91C26] cursor-pointer"
                    >
                      Lihat semua ({activeAlerts.length}) di Projects Hub →
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Mobile Compact Account Popover (< sm) — prevents header overflow at 390px */}
        <div className="relative sm:hidden" ref={accountMenuRef}>
          <button
            type="button"
            data-tour="mobile-account-btn"
            onClick={() => setIsMobileAccountOpen((prev) => !prev)}
            aria-label={
              currentUser.mustChangePassword
                ? 'Menu akun (disarankan ganti kata sandi)'
                : 'Menu akun'
            }
            aria-expanded={isMobileAccountOpen}
            className="relative w-8 h-8 rounded-full bg-[#D9232E] text-white flex items-center justify-center text-[11px] font-bold shrink-0 cursor-pointer ring-2 ring-[#FDB913]/40"
          >
            {currentUser.initials}
            {currentUser.mustChangePassword && (
              <span
                data-testid="mobile-password-dot"
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white"
              />
            )}
          </button>

          {isMobileAccountOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-slate-200 shadow-lg rounded-xl py-1.5 z-50">
              <div className="px-3.5 py-2 border-b border-slate-100">
                <p className="text-xs font-bold text-slate-900 truncate">{currentUser.fullName}</p>
                <p className="text-[11px] text-slate-500 truncate">{roleSubtitle}</p>
              </div>
              {onOpenChangePassword && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileAccountOpen(false);
                    onOpenChangePassword();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <KeyRound
                      className={`w-4 h-4 shrink-0 ${
                        currentUser.mustChangePassword ? 'text-amber-600' : 'text-slate-500'
                      }`}
                    />
                    <span className="truncate">Ganti Kata Sandi</span>
                  </span>
                  {currentUser.mustChangePassword && (
                    <span className="text-[10px] font-semibold text-amber-700 shrink-0">
                      Sandi awal
                    </span>
                  )}
                </button>
              )}
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileAccountOpen(false);
                    onOpenGuide();
                  }}
                  data-testid="mobile-guide-btn"
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 min-h-[42px] text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                >
                  <CircleHelp className="w-4 h-4 shrink-0 text-[#D9232E]" />
                  <span>Panduan &amp; Tur Aplikasi</span>
                </button>
              )}
              <div className="px-1 empty:hidden">
                <PWAInstallButton
                  variant="menu-item"
                  onAfterClick={() => setIsMobileAccountOpen(false)}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsMobileAccountOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-[#B91C26] hover:bg-[#FEF2F2] transition-colors text-left cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Keluar / Ganti Akun
              </button>
            </div>
          )}
        </div>

        {/* Desktop / Tablet User Profile + Actions (sm+) */}
        <div className="hidden sm:flex border-l border-slate-200/75 pl-2 md:pl-3 items-center gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#D9232E] text-white flex items-center justify-center text-[11px] font-semibold shrink-0 ring-2 ring-[#FDB913]/35">
              {currentUser.initials}
            </div>
            <div className="hidden lg:flex flex-col leading-tight min-w-0">
              <span className="text-xs font-semibold text-slate-800 truncate max-w-[140px]">
                {currentUser.fullName}
              </span>
              <span className="text-[11px] text-slate-500 whitespace-nowrap">{roleSubtitle}</span>
            </div>
          </div>

          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              data-tour="header-help-btn"
              data-testid="desktop-guide-btn"
              aria-label="Buka panduan dan tur aplikasi"
              title="Panduan & Tur Aplikasi"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-[#FEF2F2] hover:text-[#B91C26] hover:border-[#FECACA] text-slate-600 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CircleHelp className="w-3.5 h-3.5 shrink-0 text-[#D9232E]" />
              <span className="hidden xl:inline">Panduan</span>
            </button>
          )}

          {onOpenChangePassword && (
            <button
              type="button"
              onClick={onOpenChangePassword}
              aria-label="Ganti kata sandi"
              title={
                currentUser.mustChangePassword
                  ? 'Ganti Kata Sandi (masih memakai sandi awal)'
                  : 'Ganti Kata Sandi'
              }
              className="relative inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 text-slate-600 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Sandi</span>
              {currentUser.mustChangePassword && (
                <span
                  data-testid="desktop-password-dot"
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white"
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar atau ganti akun"
            title="Keluar / Ganti Akun"
            className="inline-flex items-center justify-start gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 text-slate-600 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </header>
  );
}
