import React from 'react';
import {
  LayoutDashboard,
  ListTodo,
  UserCheck,
  Database,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { AppView } from '../types';
import { cn } from '../utils';

interface MobileBottomNavProps {
  activeView: AppView;
  canManageTeam: boolean;
  canManageSystem?: boolean;
  onViewChange: (view: AppView) => void;
}

export function MobileBottomNav({
  activeView,
  canManageTeam,
  canManageSystem = false,
  onViewChange,
}: MobileBottomNavProps) {
  const items: {
    id: AppView;
    label: string;
    ariaLabel: string;
    icon: React.ElementType;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      ariaLabel: 'Buka Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'tracker',
      label: 'Projects',
      ariaLabel: 'Buka Projects Hub',
      icon: ListTodo,
    },
    {
      id: 'kpi',
      label: 'KPI',
      ariaLabel: 'Buka Performance KPI',
      icon: UserCheck,
    },
    {
      id: 'support',
      label: 'Support',
      ariaLabel: 'Buka Support Data KPI',
      icon: Database,
    },
    ...(canManageTeam
      ? [
          {
            id: 'team' as const,
            label: 'Tim',
            ariaLabel: 'Buka Tim dan Akun',
            icon: Users,
          },
        ]
      : []),
    ...(canManageSystem
      ? [
          {
            id: 'system' as const,
            label: 'Sistem',
            ariaLabel: 'Buka Sistem dan Monitoring',
            icon: ShieldCheck,
          },
        ]
      : []),
  ];

  return (
    <nav
      data-tour="mobile-nav"
      aria-label="Navigasi utama mobile"
      className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-xs border-t border-slate-200/90 shadow-[0_-2px_10px_rgba(15,23,42,0.06)] z-30 pb-[env(safe-area-inset-bottom)]"
    >
      <div
        className={cn(
          'grid h-15',
          items.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
        )}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onViewChange(item.id)}
              aria-label={item.ariaLabel}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1 min-h-[48px] px-1 transition-colors cursor-pointer select-none focus:outline-none focus-visible:bg-slate-50',
                isActive
                  ? 'text-[#B91C26] font-semibold'
                  : 'text-slate-500 hover:text-slate-800 font-medium'
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-[#D9232E]"
                />
              )}
              <Icon
                className={cn(
                  'w-[19px] h-[19px] shrink-0 transition-transform duration-150',
                  isActive ? 'text-[#D9232E]' : 'text-slate-400'
                )}
              />
              <span className="text-[11px] leading-none truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
