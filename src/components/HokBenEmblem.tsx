import React, { useState } from 'react';
import { cn } from '../utils';

export const HOKBEN_LOGO_SRC = '/assets/brand-logo.webp';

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
      ? 'w-9 h-7 p-1 rounded-lg text-[10px]'
      : size === 'sm'
      ? 'w-11 h-8 p-1 rounded-lg text-xs'
      : 'w-16 h-10 p-1.5 rounded-xl text-sm';

  if (logoFailed) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          sizeClass,
          'bg-[#FDB913] text-[#181614] font-extrabold tracking-tight flex items-center justify-center relative overflow-hidden shrink-0 shadow-xs ring-1 ring-black/5',
          className
        )}
      >
        <span className="relative z-10 leading-none">R&amp;D</span>
        <span className="absolute bottom-0 inset-x-0 h-1.5 bg-[#D9232E]" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        sizeClass,
        'flex items-center justify-center shrink-0 select-none overflow-hidden',
        variant === 'dark'
          ? 'bg-white/95 ring-1 ring-white/25 shadow-md'
          : 'bg-white ring-1 ring-slate-200/80 shadow-2xs',
        className
      )}
    >
      <img
        src={HOKBEN_LOGO_SRC}
        alt="Logo R&D Synergy"
        width={360}
        height={161}
        decoding="async"
        onError={() => setLogoFailed(true)}
        className="w-full h-full object-contain"
      />
    </div>
  );
}
