import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Presentation,
} from 'lucide-react';
import { cn } from '../utils';

export type ExportIconType = 'excel' | 'pdf' | 'ppt';

export interface ExportDropdownItem {
  id: string;
  label: string;
  description?: string;
  icon: ExportIconType;
  onClick: () => void;
  disabled?: boolean;
}

interface ExportDropdownProps {
  label?: string;
  mobileLabel?: string;
  items: ExportDropdownItem[];
  isExporting?: boolean;
  testId?: string;
  align?: 'left' | 'right';
  className?: string;
}

function renderItemIcon(icon: ExportIconType) {
  switch (icon) {
    case 'ppt':
      return <Presentation className="w-4 h-4 text-[#D9232E] shrink-0" />;
    case 'excel':
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'pdf':
      return <FileText className="w-4 h-4 text-rose-600 shrink-0" />;
  }
}

export function ExportDropdown({
  label = 'Export',
  mobileLabel,
  items,
  isExporting = false,
  testId,
  align = 'right',
  className,
}: ExportDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (items.length === 0) return null;

  return (
    <div className={cn('relative shrink-0', className)} ref={containerRef}>
      <button
        type="button"
        data-testid={testId}
        disabled={isExporting}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 hover:text-slate-900 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
        {mobileLabel ? (
          <>
            <span className="hidden sm:inline">{isExporting ? 'Mengekspor...' : label}</span>
            <span className="sm:hidden">{isExporting ? '...' : mobileLabel}</span>
          </>
        ) : (
          <span>{isExporting ? 'Mengekspor...' : label}</span>
        )}
        <ChevronDown
          className={cn(
            'w-3 h-3 text-slate-400 shrink-0 transition-transform',
            isOpen && 'rotate-180'
          )}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className={cn(
            'absolute top-full mt-1.5 w-56 bg-white border border-slate-200 shadow-lg rounded-xl py-1.5 z-50',
            align === 'left' ? 'left-0' : 'right-0'
          )}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled || isExporting}
              onClick={() => {
                setIsOpen(false);
                item.onClick();
              }}
              className="w-full flex items-start gap-2.5 px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <span className="mt-0.5">{renderItemIcon(item.icon)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-800 leading-tight">
                  {item.label}
                </span>
                {item.description && (
                  <span className="block text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                    {item.description}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
