import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Lightbulb,
  X,
} from 'lucide-react';
import { AppView, UserAccount, UserPermissions } from '../types';
import {
  SpotlightRect,
  SpotlightStep,
  computeSpotlightCardLayout,
  getRoleDisplayContext,
  getSpotlightStepsForUser,
} from '../utils/guideEngine';

interface SpotlightTourOverlayProps {
  isOpen: boolean;
  initialMode: 'welcome' | 'steps';
  currentUser: UserAccount;
  permissions: UserPermissions;
  activeView: AppView;
  onNavigateView: (view: AppView) => void;
  onComplete: () => void;
  onSkip: () => void;
  onOpenQuickGuide: () => void;
}

const SPOTLIGHT_PADDING = 6;
const CARD_DEFAULT_WIDTH = 384;
const CARD_DEFAULT_HEIGHT = 250;

function findVisibleAnchorElement(step: SpotlightStep): HTMLElement | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const isMobile = window.innerWidth < 768;
  const candidates = isMobile && step.anchorMobile
    ? [step.anchorMobile, step.anchorDesktop]
    : [step.anchorDesktop, ...(step.anchorMobile ? [step.anchorMobile] : [])];

  for (const anchor of candidates) {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${anchor}"]`);
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i];
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (
        rect.width > 0 &&
        rect.height > 0 &&
        style.display !== 'none' &&
        style.visibility !== 'hidden'
      ) {
        return el;
      }
    }
  }
  return null;
}

export function SpotlightTourOverlay({
  isOpen,
  initialMode,
  currentUser,
  permissions,
  activeView,
  onNavigateView,
  onComplete,
  onSkip,
  onOpenQuickGuide,
}: SpotlightTourOverlayProps) {
  const [mode, setMode] = useState<'welcome' | 'steps'>(initialMode);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [cardSize, setCardSize] = useState({
    width: CARD_DEFAULT_WIDTH,
    height: CARD_DEFAULT_HEIGHT,
  });

  const cardRef = useRef<HTMLDivElement>(null);
  const activeTargetElRef = useRef<HTMLElement | null>(null);

  const steps = useMemo(
    () => getSpotlightStepsForUser(currentUser, permissions),
    [currentUser, permissions]
  );

  const roleCtx = useMemo(() => getRoleDisplayContext(currentUser), [currentUser]);
  const firstName = useMemo(
    () => (currentUser.fullName || 'Rekan R&D').trim().split(/\s+/)[0],
    [currentUser.fullName]
  );

  const currentStep = steps[stepIndex] || steps[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === steps.length - 1;

  // Reset internal tour state whenever reopened
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setStepIndex(0);
      setTargetRect(null);
      activeTargetElRef.current = null;
    }
  }, [isOpen, initialMode]);

  const measureCurrentTarget = useCallback(() => {
    const el = activeTargetElRef.current;
    if (!el || !document.body.contains(el)) {
      if (currentStep) {
        const fresh = findVisibleAnchorElement(currentStep);
        activeTargetElRef.current = fresh;
        if (fresh) {
          const r = fresh.getBoundingClientRect();
          setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height });
          return;
        }
      }
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [currentStep]);

  // Switch activeView & locate target anchor whenever step changes in 'steps' mode
  useEffect(() => {
    if (!isOpen || mode !== 'steps' || !currentStep) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    let settleTimer: number | null = null;

    if (activeView !== currentStep.view) {
      onNavigateView(currentStep.view);
    }

    const startTime = Date.now();
    const MAX_WAIT_MS = 1400;

    const locateAndScroll = () => {
      if (cancelled) return;
      const el = findVisibleAnchorElement(currentStep);
      if (el) {
        activeTargetElRef.current = el;
        const prefersReduced =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        try {
          el.scrollIntoView({
            behavior: prefersReduced ? 'auto' : 'smooth',
            block: 'nearest',
            inline: 'nearest',
          });
        } catch {
          // Ignore scroll errors on non-scrollable containers
        }

        const r = el.getBoundingClientRect();
        setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height });

        // Re-measure shortly after smooth scroll finishes
        settleTimer = window.setTimeout(() => {
          if (!cancelled) measureCurrentTarget();
        }, 260);
        return;
      }

      if (Date.now() - startTime < MAX_WAIT_MS) {
        pollTimer = window.setTimeout(locateAndScroll, 80);
      } else {
        // Graceful centered fallback if anchor isn't rendered in current state
        activeTargetElRef.current = null;
        setTargetRect(null);
      }
    };

    // Short delay so view swap / lazy Suspense settles first
    pollTimer = window.setTimeout(locateAndScroll, activeView !== currentStep.view ? 120 : 30);

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
    };
  }, [isOpen, mode, currentStep, activeView, onNavigateView, measureCurrentTarget]);

  // Track window resize & scroll to keep spotlight ring locked onto target
  useEffect(() => {
    if (!isOpen || mode !== 'steps') return;

    let rafId: number | null = null;
    const handleViewportUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        setViewport({ width: window.innerWidth, height: window.innerHeight });
        measureCurrentTarget();
      });
    };

    window.addEventListener('resize', handleViewportUpdate);
    window.addEventListener('scroll', handleViewportUpdate, true);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleViewportUpdate);
      window.removeEventListener('scroll', handleViewportUpdate, true);
    };
  }, [isOpen, mode, measureCurrentTarget]);

  // Measure actual rendered card height so positioning math never clips
  useLayoutEffect(() => {
    if (!isOpen || mode !== 'steps' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.height > 0 && Math.abs(rect.height - cardSize.height) > 4) {
      setCardSize({ width: CARD_DEFAULT_WIDTH, height: Math.ceil(rect.height) });
    }
  }, [isOpen, mode, stepIndex, targetRect, viewport.width, cardSize.height]);

  const handleNext = useCallback(() => {
    if (isLastStep) {
      onComplete();
    } else {
      setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
    }
  }, [isLastStep, onComplete, steps.length]);

  const handlePrev = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard navigation (Esc, ArrowRight, ArrowLeft)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (mode === 'steps' && e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (mode === 'steps' && e.key === 'ArrowLeft') {
        e.preventDefault();
        if (!isFirstStep) handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, mode, isFirstStep, handleNext, handlePrev, onSkip]);

  if (!isOpen || !currentStep) return null;

  // Mode 1: Welcome Screen (First-login auto-trigger)
  if (mode === 'welcome') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotlight-welcome-title"
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[1.5px]"
      >
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden">
          {/* HokBen signature dual-tone top hairline */}
          <div className="w-full h-[3px] flex" aria-hidden="true">
            <div className="w-[68%] bg-[#FDB913]" />
            <div className="w-[32%] bg-[#D9232E]" />
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA]/70 flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5 text-[#D9232E]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500 truncate">
                    {roleCtx.roleLabel} · {roleCtx.sectionBadge}
                  </p>
                  <h2
                    id="spotlight-welcome-title"
                    className="text-base sm:text-[17px] font-bold text-slate-900 tracking-tight"
                  >
                    Selamat datang, {firstName}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Lewati tur perkenalan"
                className="p-2 -mr-1.5 -mt-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[13.5px] text-slate-600 leading-relaxed mb-3">
              Ingin mengikuti <span className="font-semibold text-slate-800">Tur Sorot Interaktif</span> singkat ({steps.length} langkah, ±1 menit) untuk mengenal alur kerja, cara pengisian data, dan menu export yang disesuaikan dengan peran Anda?
            </p>

            <div className="rounded-xl bg-[#FAFAFC] border border-slate-200/80 px-3.5 py-2.5 mb-5">
              <p className="text-[12px] text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-800">Fokus peran Anda:</span>{' '}
                {roleCtx.focusSummary}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMode('steps')}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D9232E] hover:bg-[#B91C26] text-white text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Mulai Tur ({steps.length} Langkah)</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onSkip}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Lewati Dulu
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[12px]">
              <span className="text-slate-400">Bisa diulang kapan saja lewat tombol Panduan (?)</span>
              <button
                type="button"
                onClick={() => {
                  onSkip();
                  onOpenQuickGuide();
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#B91C26] hover:text-[#D9232E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Baca Panduan</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Mode 2: Interactive Spotlight Steps
  const paddedRect = targetRect
    ? {
        top: Math.max(4, targetRect.top - SPOTLIGHT_PADDING),
        left: Math.max(4, targetRect.left - SPOTLIGHT_PADDING),
        width: Math.min(viewport.width - 8, targetRect.width + SPOTLIGHT_PADDING * 2),
        height: Math.min(viewport.height - 8, targetRect.height + SPOTLIGHT_PADDING * 2),
      }
    : null;

  const layout = computeSpotlightCardLayout({
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    targetRect: paddedRect,
    cardWidth: CARD_DEFAULT_WIDTH,
    cardHeight: cardSize.height,
    preferredPlacement: currentStep.preferredPlacement,
  });

  const progressPct = Math.round(((stepIndex + 1) / steps.length) * 100);

  return (
    <div
      className="fixed inset-0 z-[70] pointer-events-none"
      data-testid="spotlight-tour-overlay"
    >
      {/* Darkened backdrop with crisp SVG cutout hole around spotlighted target */}
      <svg
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-auto"
        width={viewport.width}
        height={viewport.height}
      >
        <defs>
          <mask id="rd-synergy-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {paddedRect && (
              <rect
                x={paddedRect.left}
                y={paddedRect.top}
                width={paddedRect.width}
                height={paddedRect.height}
                rx="10"
                ry="10"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.62)"
          mask="url(#rd-synergy-spotlight-mask)"
        />
      </svg>

      {/* Crisp HokBen Crimson focus ring framing the highlighted element */}
      {paddedRect && (
        <div
          aria-hidden="true"
          className="fixed rounded-[10px] ring-2 ring-[#D9232E] shadow-[0_0_0_4px_rgba(255,255,255,0.9)] pointer-events-none transition-all duration-200 ease-out motion-reduce:transition-none"
          style={{
            top: paddedRect.top,
            left: paddedRect.left,
            width: paddedRect.width,
            height: paddedRect.height,
          }}
        />
      )}

      {/* Spotlight Explanation Card */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotlight-step-title"
        className="fixed z-[72] pointer-events-auto bg-white rounded-2xl border border-slate-200/95 shadow-2xl overflow-hidden transition-all duration-200 ease-out motion-reduce:transition-none"
        style={{
          left: layout.left,
          width: layout.width,
          top: layout.top,
          bottom: layout.bottom,
          maxHeight: 'calc(100vh - 32px)',
        }}
      >
        {/* Step Progress Bar */}
        <div className="w-full h-1 bg-slate-100" aria-hidden="true">
          <div
            className="h-full bg-[#D9232E] transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto max-h-[calc(100vh-44px)]">
          {/* Header Row: Unboxed Metadata + Step Counter + Close */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-[11.5px] font-semibold text-slate-500 truncate">
              <span className="text-[#B91C26]">{currentStep.category}</span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span className="tabular-nums text-slate-600">
                Langkah {stepIndex + 1} / {steps.length}
              </span>
            </p>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Tutup tur sorot"
              title="Tutup tur (Esc)"
              className="p-1.5 -mr-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Step Title & Body */}
          <h3
            id="spotlight-step-title"
            className="text-[15px] font-bold text-slate-900 tracking-tight leading-snug mb-1.5"
          >
            {currentStep.title}
          </h3>
          <p className="text-[13px] text-slate-600 leading-relaxed mb-3">
            {currentStep.description}
          </p>

          {/* Optional Practical Tip Box */}
          {currentStep.tip && (
            <div className="flex items-start gap-2 rounded-xl bg-[#FAFAFC] border border-slate-200/80 px-3 py-2 mb-4">
              <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[12px] text-slate-600 leading-relaxed">{currentStep.tip}</p>
            </div>
          )}

          {/* Footer Navigation Controls */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex items-center justify-center min-h-[40px] px-2.5 text-[12.5px] font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Lewati
            </button>

            <div className="flex items-center gap-2">
              {!isFirstStep && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Kembali</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {isLastStep ? (
                  <>
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>Selesai</span>
                  </>
                ) : (
                  <>
                    <span>Lanjut</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </>
                )}
              </button>
            </div>
          </div>

          {isLastStep && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onComplete();
                  onOpenQuickGuide();
                }}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#B91C26] hover:text-[#D9232E] transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Lanjut baca Panduan Ringkas per Section →</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
