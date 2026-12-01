import React from 'react';
import { cn } from '../utils';
import { Section } from '../types';
import { LayoutDashboard, ListTodo, TestTube, Package, Settings, Beaker, PieChart, UserCheck, Database } from 'lucide-react';

interface SidebarProps {
  currentSection: Section;
  onSectionChange: (section: Section) => void;
  activeView: 'dashboard' | 'tracker' | 'kpi' | 'support';
  onViewChange: (view: 'dashboard' | 'tracker' | 'kpi' | 'support') => void;
  isOpen: boolean;
  onClose: () => void;
}

const SECTIONS: { id: Section; label: string; icon: React.ElementType, color: string }[] = [
  { id: 'All', label: 'All Projects', icon: ListTodo, color: 'bg-slate-400' },
  { id: 'NPL', label: 'Section NPL', icon: Package, color: 'bg-blue-400' },
  { id: 'RTL', label: 'Section RTL', icon: Settings, color: 'bg-emerald-400' },
  { id: 'IMP', label: 'Section IMP', icon: TestTube, color: 'bg-orange-400' },
  { id: 'MTPP', label: 'Section MTPP', icon: Beaker, color: 'bg-purple-400' },
];

export function Sidebar({ currentSection, onSectionChange, activeView, onViewChange, isOpen, onClose }: SidebarProps) {
  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden" onClick={onClose} />
      )}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 lg:w-56 bg-slate-900 text-white flex flex-col shrink-0 transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 shadow-2xl lg:shadow-none",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 font-bold text-xl tracking-tight border-b border-slate-700 flex items-center gap-2">
          <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
            <PieChart className="w-5 h-5 text-white" />
          </div>
          <span>R&D Core</span>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          <div className="text-[10px] uppercase text-slate-500 font-bold mb-2 px-2 mt-2">Navigation</div>
          <button
            onClick={() => onViewChange('dashboard')}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
              activeView === 'dashboard' ? "bg-slate-800 text-white" : "hover:bg-slate-800 text-slate-400"
            )}
          >
            <LayoutDashboard className="w-4 h-4" />
            Dashboard
          </button>
          <button
            onClick={() => onViewChange('tracker')}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
              activeView === 'tracker' ? "bg-slate-800 text-white" : "hover:bg-slate-800 text-slate-400"
            )}
          >
            <ListTodo className="w-4 h-4" />
            Projects Hub
          </button>
          
          <button
            onClick={() => onViewChange('kpi')}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
              activeView === 'kpi' ? "bg-slate-800 text-white" : "hover:bg-slate-800 text-slate-400"
            )}
          >
            <UserCheck className="w-4 h-4" />
            Performance KPI
          </button>

          <button
            onClick={() => onViewChange('support')}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
              activeView === 'support' ? "bg-slate-800 text-white" : "hover:bg-slate-800 text-slate-400"
            )}
          >
            <Database className="w-4 h-4" />
            Support Data KPI
          </button>

          <div className="mt-6 text-[10px] uppercase text-slate-500 font-bold mb-2 px-2 pt-4">R&D Sections</div>
          {SECTIONS.map((section) => (
            <button
              key={section.id}
              onClick={() => {
                onSectionChange(section.id);
                if (activeView === 'dashboard' || activeView === 'kpi') onViewChange('tracker');
                if (window.innerWidth < 1024) onClose();
              }}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                currentSection === section.id && activeView === 'tracker'
                  ? "bg-slate-800 text-white" 
                  : "hover:bg-slate-800 text-slate-400"
              )}
            >
              <span className={cn("w-2 h-2 rounded-full", section.color)}></span>
              {section.label}
            </button>
          ))}
        </nav>
        
        <div className="p-4 border-t border-slate-700">
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <p className="text-xs text-slate-400">SLA Compliance</p>
            <p className="text-lg font-bold text-emerald-400">94.2%</p>
          </div>
        </div>
      </aside>
    </>
  );
}
