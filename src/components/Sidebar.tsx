import React from 'react';
import { cn } from '../utils';
import { AppView, Section } from '../types';
import {
  LayoutDashboard,
  ListTodo,
  Layers,
  UserCheck,
  Database,
  Users,
  Archive,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

interface SidebarProps {
  currentSection: Section;
  accessibleSections: Section[];
  scopeLabel?: string;
  onSectionChange: (section: Section) => void;
  activeView: AppView;
  onViewChange: (view: AppView) => void;
  canManageTeam?: boolean;
  canOpenYearManager?: boolean;
  onOpenYearManager?: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  slaCompliance: number;
}

const SECTIONS: {
  id: Section;
  label: string;
  shortCode: string;
}[] = [
  { id: 'All', label: 'Semua Proyek', shortCode: 'AL' },
  { id: 'NPL', label: 'Section NPL', shortCode: 'NP' },
  { id: 'RTL', label: 'Section RTL', shortCode: 'RT' },
  { id: 'IMP', label: 'Section IMP', shortCode: 'IM' },
  { id: 'MTPP', label: 'Section MTPP', shortCode: 'MT' },
  { id: 'LAB', label: 'Section LAB', shortCode: 'LA' },
  { id: 'ADM', label: 'Section ADM', shortCode: 'AD' },
];

export function Sidebar({
  currentSection,
  accessibleSections,
  scopeLabel,
  onSectionChange,
  activeView,
  onViewChange,
  canManageTeam = false,
  canOpenYearManager = false,
  onOpenYearManager,
  isCollapsed,
  onToggleCollapse,
  slaCompliance,
}: SidebarProps) {
  const visibleSections = SECTIONS.filter((s) => accessibleSections.includes(s.id));

  const navItems: {
    id: AppView;
    label: string;
    icon: React.ElementType;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'tracker', label: 'Projects Hub', icon: ListTodo },
    { id: 'kpi', label: 'Performance KPI', icon: UserCheck },
    { id: 'support', label: 'Support Data KPI', icon: Database },
    ...(canManageTeam ? [{ id: 'team' as const, label: 'Tim & Akun', icon: Users }] : []),
  ];

  const slaBarColor =
    slaCompliance >= 85
      ? 'bg-emerald-500'
      : slaCompliance >= 70
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const slaTextColor =
    slaCompliance >= 85
      ? 'text-emerald-700'
      : slaCompliance >= 70
      ? 'text-amber-700'
      : 'text-rose-700';

  return (
    <aside
      aria-label="Navigasi utama desktop"
      className={cn(
        'hidden md:flex flex-col shrink-0 bg-[#FAFAFC] border-r border-slate-200/80 text-slate-700 transition-[width] duration-200 ease-out',
        isCollapsed ? 'w-[60px]' : 'w-56'
      )}
    >
      {/* Brand Workspace Header + Desktop Collapse Toggle */}
      <div
        className={cn(
          'h-14 border-b border-slate-200/75 flex items-center shrink-0',
          isCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3.5'
        )}
      >
        {!isCollapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#5B52F0] text-white flex items-center justify-center shadow-2xs shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <span className="font-semibold text-[14px] tracking-tight text-slate-900 truncate">
              R&amp;D Synergy
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          title={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer shrink-0"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        className={cn(
          'flex-1 py-4 space-y-6 overflow-y-auto',
          isCollapsed ? 'px-2' : 'px-2.5'
        )}
      >
        <div>
          {!isCollapsed && (
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
              Workspace
            </div>
          )}
          <div className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={isCollapsed ? item.label : undefined}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onViewChange(item.id)}
                  className={cn(
                    'w-full flex items-center rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer',
                    isCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2',
                    isActive
                      ? 'bg-[#EEF0FF] text-[#4338CA] font-semibold'
                      : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
                  )}
                >
                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0',
                      isActive ? 'text-[#5B52F0]' : 'text-slate-400'
                    )}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* ClickUp-style Quiet Neutral Spaces / Sections */}
        <div>
          {!isCollapsed ? (
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
              {scopeLabel || 'R&D Sections'}
            </div>
          ) : (
            <div className="mx-2 mb-2 border-t border-slate-200/80" />
          )}
          <div className="space-y-0.5">
            {visibleSections.map((section) => {
              const isActive = currentSection === section.id && activeView === 'tracker';
              return (
                <button
                  key={section.id}
                  type="button"
                  title={isCollapsed ? section.label : undefined}
                  aria-label={section.label}
                  onClick={() => {
                    onSectionChange(section.id);
                    if (activeView !== 'tracker') onViewChange('tracker');
                  }}
                  className={cn(
                    'group w-full flex items-center rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer',
                    isCollapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-1.5',
                    isActive
                      ? 'bg-[#EEF0FF] text-[#4338CA] font-semibold'
                      : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
                  )}
                >
                  <span
                    className={cn(
                      'w-5 h-5 rounded-md text-[9px] font-semibold flex items-center justify-center shrink-0 tracking-tight transition-colors',
                      isActive
                        ? 'bg-[#5B52F0] text-white'
                        : 'bg-slate-200/70 text-slate-600 group-hover:bg-slate-200 group-hover:text-slate-800'
                    )}
                  >
                    {section.shortCode}
                  </span>
                  {!isCollapsed && <span className="truncate">{section.label}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Utility: Arsip & Kelola Tahun */}
      {canOpenYearManager && onOpenYearManager && (
        <div
          className={cn(
            'border-t border-slate-200/75 shrink-0',
            isCollapsed ? 'px-2 py-2' : 'px-2.5 py-2'
          )}
        >
          <button
            type="button"
            onClick={onOpenYearManager}
            title="Arsip & Kelola Tahun"
            aria-label="Kelola Tahun & Backup JSON"
            className={cn(
              'w-full flex items-center rounded-lg text-[12.5px] font-medium text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap',
              isCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-1.5'
            )}
          >
            <Archive className="w-4 h-4 text-slate-400 shrink-0" />
            {!isCollapsed && <span className="truncate">Arsip &amp; Tahun</span>}
          </button>
        </div>
      )}

      {/* Flattened Quiet SLA Rate Footer */}
      <div
        title={`On-Time SLA Rate: ${slaCompliance.toFixed(1)}%`}
        className={cn(
          'border-t border-slate-200/75 shrink-0',
          isCollapsed ? 'px-1.5 py-3 text-center' : 'px-3.5 py-3.5'
        )}
      >
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-1">
            <span className={cn('text-[11px] font-semibold tabular-nums', slaTextColor)}>
              {Math.round(slaCompliance)}%
            </span>
            <div className="w-8 h-1 bg-slate-200/70 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full', slaBarColor)}
                style={{ width: `${Math.min(100, Math.max(0, slaCompliance))}%` }}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-medium text-slate-500">On-Time SLA Rate</span>
              <span className={cn('text-[13px] font-semibold tabular-nums', slaTextColor)}>
                {slaCompliance.toFixed(1)}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-300', slaBarColor)}
                style={{ width: `${Math.min(100, Math.max(0, slaCompliance))}%` }}
              />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
