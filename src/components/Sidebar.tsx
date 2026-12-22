import React from 'react';
import { cn } from '../utils';
import { AppView } from '../types';
import {
  LayoutDashboard,
  ListTodo,
  UserCheck,
  Database,
  Users,
  ShieldCheck,
  Archive,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { HokBenEmblem } from './HokBenEmblem';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeView: AppView;
  onViewChange: (view: AppView) => void;
  canManageTeam?: boolean;
  canManageSystem?: boolean;
  canOpenYearManager?: boolean;
  onOpenYearManager?: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  slaCompliance: number;
}

export function Sidebar({
  activeView,
  onViewChange,
  canManageTeam = false,
  canManageSystem = false,
  canOpenYearManager = false,
  onOpenYearManager,
  isCollapsed,
  onToggleCollapse,
  slaCompliance,
}: SidebarProps) {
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
    ...(canManageSystem
      ? [{ id: 'system' as const, label: 'Sistem & Monitoring', icon: ShieldCheck }]
      : []),
  ];

  const slaBarColor =
    slaCompliance >= 85
      ? 'bg-emerald-500'
      : slaCompliance >= 70
      ? 'bg-[#FDB913]'
      : 'bg-[#D9232E]';

  const slaTextColor =
    slaCompliance >= 85
      ? 'text-emerald-700'
      : slaCompliance >= 70
      ? 'text-amber-700'
      : 'text-[#B91C26]';

  return (
    <aside
      aria-label="Navigasi utama desktop"
      className={cn(
        'hidden md:flex flex-col shrink-0 bg-[#FAFAFC] border-r border-slate-200/80 text-slate-700 transition-[width] duration-200 ease-out',
        isCollapsed ? 'w-[60px]' : 'w-56'
      )}
    >
      {/* Signature HokBen Dual-Tone Top Accent Hairline */}
      <div className="w-full h-[3px] flex shrink-0" aria-hidden="true">
        <div className="w-[68%] bg-[#FDB913]" />
        <div className="w-[32%] bg-[#D9232E]" />
      </div>

      {/* Brand Workspace Header + Desktop Collapse Toggle */}
      <div
        className={cn(
          'h-[53px] border-b border-slate-200/75 flex items-center shrink-0',
          isCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3.5'
        )}
      >
        {!isCollapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <HokBenEmblem size="xs" />
            <div className="min-w-0 leading-tight">
              <span className="block font-bold text-[13.5px] tracking-tight text-slate-900 truncate">
                R&amp;D Synergy
              </span>
              <span className="block text-[10px] font-medium text-slate-500 truncate">
                SPECIFIC INNOVATION PLATFORM
              </span>
            </div>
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

      {/* Primary Workspace Navigation Links (Zero duplicated Section filters) */}
      <nav
        data-tour="sidebar-nav"
        className={cn(
          'flex-1 py-4 space-y-5 overflow-y-auto',
          isCollapsed ? 'px-2' : 'px-2.5'
        )}
      >
        <div>
          {!isCollapsed && (
            <div className="px-2.5 mb-2 text-[11px] font-semibold text-slate-400">
              Menu Utama
            </div>
          )}
          <div className="space-y-1">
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
                      ? 'bg-[#FEF2F2] text-[#B91C26] font-semibold'
                      : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
                  )}
                >
                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0',
                      isActive ? 'text-[#D9232E]' : 'text-slate-400'
                    )}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Utility: Arsip & Kelola Tahun + Install PWA */}
      <div
        className={cn(
          'border-t border-slate-200/75 shrink-0 space-y-1.5 empty:hidden',
          isCollapsed ? 'px-2 py-2' : 'px-2.5 py-2'
        )}
      >
        {canOpenYearManager && onOpenYearManager && (
          <button
            type="button"
            onClick={onOpenYearManager}
            title="Arsip & Kelola Tahun"
            aria-label="Kelola Tahun & Backup JSON"
            className={cn(
              'w-full flex items-center rounded-lg text-[12.5px] font-medium text-slate-600 hover:bg-[#FEF2F2]/70 hover:text-[#B91C26] transition-colors cursor-pointer whitespace-nowrap',
              isCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'
            )}
          >
            <Archive className="w-4 h-4 text-slate-400 shrink-0" />
            {!isCollapsed && <span className="truncate">Arsip &amp; Tahun</span>}
          </button>
        )}
        <PWAInstallButton variant="sidebar" isCollapsed={isCollapsed} />
      </div>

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
