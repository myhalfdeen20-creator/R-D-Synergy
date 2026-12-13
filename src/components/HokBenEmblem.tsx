import React, { useState } from 'react';
import { cn } from '../utils';

export const HOKBEN_LOGO_SRC = '/assets/hokben-logo.webp';

interface HokBenEmblemProps {
  size?: 'xs' | 'sm' | 'md';
  variant?: 'light' | 'dark';
  className?: string;
}

export function HokBenEmblem({
  size = 'sm',
  variant = 'light',
  className,
}: HokBenEmblemProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  const sizeClass =
    size === 'xs'
      ? 'w-7 h-7 text-[10px]'
      : size === 'sm'
      ? 'w-8 h-8 text-xs'
      : 'w-12 h-12 text-sm';

  if (logoFailed) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          sizeClass,
          'rounded-full bg-[#FDB913] text-[#181614] font-extrabold tracking-tight flex items-center justify-center relative overflow-hidden shrink-0 shadow-xs ring-1 ring-black/5',
          className
        )}
      >
        <span className="relative z-10 leading-none">HB</span>
        <span className="absolute bottom-0 inset-x-0 h-1.5 bg-[#D9232E]" />
      </div>
    );
  }

  return (
    <img
      src={HOKBEN_LOGO_SRC}
      alt="Logo HokBen"
      referrerPolicy="no-referrer"
      onError={() => setLogoFailed(true)}
      className={cn(
        sizeClass,
        'rounded-full object-contain shrink-0 select-none',
        variant === 'dark'
          ? 'ring-2 ring-white/20 shadow-md'
          : 'ring-1 ring-slate-200/80 bg-white shadow-2xs',
        className
      )}
    />
  );
}
