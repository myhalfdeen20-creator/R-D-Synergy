import React, { useState, useRef, useEffect } from 'react';
import { Role } from '../types';
import { Bell, Search, Menu, ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';

interface HeaderProps {
  currentRole: Role;
  onRoleChange: (role: Role) => void;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  onMenuClick: () => void;
  onExport: (format: 'excel' | 'pdf') => void;
}

const ROLES: Role[] = [
  'Manager R&D',
  'Section Head R&D',
  'Sr. Staff R&D',
  'Admin Staff & Lab Staff'
];

export function Header({ currentRole, onRoleChange, searchTerm, onSearchChange, onMenuClick, onExport }: HeaderProps) {
  const [isExportOpen, setIsExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setIsExportOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-4 md:gap-6">
        <div className="flex items-center gap-2 md:gap-4">
          <button onClick={onMenuClick} className="p-1 -ml-1 text-slate-500 hover:bg-slate-100 rounded-md lg:hidden">
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="font-semibold text-base md:text-lg hidden xl:block">R&D Performance Hub</h1>
          <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-mono hidden xl:inline-block">v4.0.2</span>
        </div>
        
        <div className="hidden sm:flex flex-col ml-2">
          <button className="flex items-center gap-1 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-md hover:bg-slate-100 transition-colors">
            Period: This Month (May 2024)
            <ChevronDown className="w-3 h-3 ml-1" />
          </button>
          <span className="text-[9px] text-slate-400 mt-0.5 ml-1">Last synchronized: Today, 10:30 AM</span>
        </div>
      </div>
      
      <div className="flex items-center gap-2 md:gap-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text" 
            placeholder="Search..." 
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-24 sm:w-40 lg:w-48 pl-9 pr-4 py-1.5 rounded-md border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200 transition-all"
          />
        </div>
        
        <div className="relative" ref={exportMenuRef}>
          <button 
            onClick={() => setIsExportOpen(!isExportOpen)} 
            className="flex items-center gap-1.5 bg-slate-800 text-white hover:bg-slate-700 p-1.5 sm:px-3 sm:py-1.5 rounded-md text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline-block">Export Report</span>
            <ChevronDown className="w-3 h-3 opacity-70 hidden sm:block" />
          </button>
          
          {isExportOpen && (
            <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-slate-200 shadow-lg rounded-lg py-1 z-50">
              <button 
                onClick={() => { onExport('excel'); setIsExportOpen(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Export as Excel
              </button>
              <button 
                onClick={() => { onExport('pdf'); setIsExportOpen(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left"
              >
                <FileText className="w-4 h-4 text-rose-600" />
                Export as PDF
              </button>
            </div>
          )}
        </div>

        <button className="relative text-slate-400 hover:text-slate-600 transition-colors hidden sm:block">
          <Bell className="w-5 h-5" />
          <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full border border-white"></span>
        </button>
        
        <div className="relative border-l border-slate-200 pl-2 md:pl-4 flex items-center gap-2 md:gap-3">
          <select 
            value={currentRole}
            onChange={(e) => onRoleChange(e.target.value as Role)}
            className="bg-slate-100 border-none rounded-md px-2 md:px-3 py-1.5 text-[10px] md:text-xs font-medium focus:ring-2 focus:ring-slate-200 cursor-pointer max-w-[90px] lg:max-w-none"
          >
            {ROLES.map((role) => (
              <option key={role} value={role}>{role}</option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-full bg-slate-200 flex items-center justify-center text-[10px] md:text-xs font-bold text-slate-700 shrink-0">AM</div>
            <span className="text-xs font-medium text-slate-700 hidden lg:block whitespace-nowrap">Ananda Melia</span>
          </div>
        </div>
      </div>
    </header>
  );
}
