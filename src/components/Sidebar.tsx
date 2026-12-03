import React from 'react';
import { cn } from '../utils';
import { AppView, Section } from '../types';
import {
  LayoutDashboard,
  ListTodo,
  TestTube,
  Package,
  Settings,
  Beaker,
  FlaskConical,
  ClipboardList,
  Layers,
  UserCheck,
  Database,
  Users,
  X,
} from 'lucide-react';

interface SidebarProps {
  currentSection: Section;
  accessibleSections: Section[];
  scopeLabel?: string;
  onSectionChange: (section: Section) => void;
  activeView: AppView;
  onViewChange: (view: AppView) => void;
  canManageTeam?: boolean;
  isOpen: boolean;
  onClose: () => void;
  slaCompliance: number;
}

const SECTIONS: {
  id: Section;
  label: string;
  shortCode: string;
  icon: React.ElementType;
  badgeBg: string;
  badgeText: string;
}[] = [
  {
    id: 'All',
    label: 'All Projects',
    shortCode: 'ALL',
    icon: ListTodo,
    badgeBg: 'bg-slate-200/90',
    badgeText: 'text-slate-700',
  },
  {
    id: 'NPL',
    label: 'Section NPL',
    shortCode: 'NPL',
    icon: Package,
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-700',
  },
  {
    id: 'RTL',
    label: 'Section RTL',
    shortCode: 'RTL',
    icon: Settings,
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-700',
  },
  {
    id: 'IMP',
    label: 'Section IMP',
    shortCode: 'IMP',
    icon: TestTube,
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-700',
  },
  {
    id: 'MTPP',
    label: 'Section MTPP',
    shortCode: 'MTP',
    icon: Beaker,
    badgeBg: 'bg-violet-100',
    badgeText: 'text-violet-700',
  },
  {
    id: 'LAB',
    label: 'Section LAB',
    shortCode: 'LAB',
    icon: FlaskConical,
    badgeBg: 'bg-cyan-100',
    badgeText: 'text-cyan-700',
  },
  {
    id: 'ADM',
    label: 'Section ADM',
    shortCode: 'ADM',
    icon: ClipboardList,
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-700',
  },
];

export function Sidebar({
  currentSection,
  accessibleSections,
  scopeLabel,
  onSectionChange,
  activeView,
  onViewChange,
  canManageTeam = false,
  isOpen,
  onClose,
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
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px] z-40 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 lg:w-60 bg-[#FBFBFD] border-r border-slate-200/90 text-slate-700 flex flex-col shrink-0 transition-transform duration-200 ease-out lg:static lg:translate-x-0 shadow-xl lg:shadow-none',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand Workspace Header */}
        <div className="h-14 px-4 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#5B52F0] text-white flex items-center justify-center shadow-xs shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm tracking-tight text-slate-900 truncate">
              R&amp;D Synergy
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu navigasi"
            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-md lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto">
          <div>
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400">
              Workspace
            </div>
            <div className="space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onViewChange(item.id)}
                    className={cn(
                      'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap',
                      isActive
                        ? 'bg-[#EEF0FF] text-[#4338CA] font-semibold'
                        : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900'
                    )}
                  >
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0',
                        isActive ? 'text-[#5B52F0]' : 'text-slate-400'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ClickUp-style Spaces / Sections */}
          <div>
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400">
              {scopeLabel || 'R&D Sections'}
            </div>
            <div className="space-y-0.5">
              {visibleSections.map((section) => {
                const isActive = currentSection === section.id && activeView === 'tracker';
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => {
                      onSectionChange(section.id);
                      if (activeView !== 'tracker') onViewChange('tracker');
                      if (window.innerWidth < 1024) onClose();
                    }}
                    className={cn(
                      'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap',
                      isActive
                        ? 'bg-[#EEF0FF] text-[#4338CA] font-semibold'
                        : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900'
                    )}
                  >
                    <span
                      className={cn(
                        'w-5 h-5 rounded-md text-[9px] font-bold flex items-center justify-center shrink-0 tracking-tight',
                        isActive
                          ? 'bg-[#5B52F0] text-white'
                          : cn(section.badgeBg, section.badgeText)
                      )}
                    >
                      {section.shortCode.slice(0, 2)}
                    </span>
                    <span className="truncate">{section.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        {/* Quiet SLA Rate Summary */}
        <div className="p-3 border-t border-slate-200/80 shrink-0">
          <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2.5">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-medium text-slate-500">On-Time SLA Rate</span>
              <span className={cn('text-sm font-bold tabular-nums', slaTextColor)}>
                {slaCompliance.toFixed(1)}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-300', slaBarColor)}
                style={{ width: `${Math.min(100, Math.max(0, slaCompliance))}%` }}
              />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
