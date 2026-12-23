import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import { cn } from '../utils';

export type ToastTone = 'success' | 'warning' | 'error' | 'info';

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'title' | 'tone'>> {
  id: string;
  description?: string;
}

export type ConfirmTone = 'danger' | 'warning' | 'primary';

export interface ConfirmOptions {
  title: string;
  description: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

interface FeedbackContextValue {
  showToast: (input: ToastInput) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue>({
  showToast: () => {},
  confirm: async () => true,
});

export function useFeedback(): FeedbackContextValue {
  return useContext(FeedbackContext);
}

const MAX_TOASTS = 3;

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const timersRef = useRef<Map<string, number>>(new Map());
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, description, tone = 'success', durationMs = 4200 }: ToastInput) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => {
        const next = [...prev, { id, title, description, tone }];
        if (next.length > MAX_TOASTS) {
          const dropped = next.shift();
          if (dropped) {
            const oldTimer = timersRef.current.get(dropped.id);
            if (oldTimer !== undefined) {
              window.clearTimeout(oldTimer);
              timersRef.current.delete(dropped.id);
            }
          }
        }
        return next;
      });
      if (durationMs > 0) {
        const timerId = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timerId);
      }
    },
    [dismissToast]
  );

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setPendingConfirm((prev) => {
        if (prev) prev.resolve(false);
        return { ...options, resolve };
      });
    });
  }, []);

  const finishConfirm = useCallback((result: boolean) => {
    setPendingConfirm((prev) => {
      if (prev) prev.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pendingConfirm) return;
    // Focus safe Cancel button by default so accidental Enter never triggers destructive actions
    cancelBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finishConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingConfirm, finishConfirm]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();
    };
  }, []);

  return (
    <FeedbackContext.Provider value={{ showToast, confirm }}>
      {children}

      {/* Global Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          data-testid="global-toast-stack"
          className="fixed top-4 inset-x-3 sm:left-auto sm:right-4 sm:w-[360px] z-[90] flex flex-col gap-2 pointer-events-none"
        >
          {toasts.map((toast) => {
            const isSuccess = toast.tone === 'success';
            const isWarning = toast.tone === 'warning';
            const isError = toast.tone === 'error';

            return (
              <div
                key={toast.id}
                role={isError ? 'alert' : 'status'}
                data-testid={`toast-${toast.tone}`}
                className={cn(
                  'pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-xl border shadow-lg bg-white transition-all',
                  isSuccess
                    ? 'border-emerald-200 shadow-emerald-900/10'
                    : isWarning
                    ? 'border-amber-200 shadow-amber-900/10'
                    : isError
                    ? 'border-rose-200 shadow-rose-900/10'
                    : 'border-slate-200 shadow-slate-900/10'
                )}
              >
                <div
                  className={cn(
                    'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5',
                    isSuccess
                      ? 'bg-emerald-50 text-emerald-600'
                      : isWarning
                      ? 'bg-amber-50 text-amber-600'
                      : isError
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-slate-100 text-slate-600'
                  )}
                >
                  {isSuccess ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : isWarning ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : isError ? (
                    <AlertCircle className="w-4 h-4" />
                  ) : (
                    <Info className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 leading-snug">
                    {toast.title}
                  </p>
                  {toast.description && (
                    <p className="text-[11.5px] text-slate-600 mt-0.5 leading-snug break-words">
                      {toast.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Tutup notifikasi"
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Global Accessible Confirmation Dialog */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          data-testid="global-confirm-overlay"
        >
          <div
            className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            onClick={() => finishConfirm(false)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="global-confirm-title"
            aria-describedby="global-confirm-desc"
            data-testid="global-confirm-dialog"
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="p-5 flex items-start gap-3.5">
              <div
                className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                  pendingConfirm.tone === 'danger'
                    ? 'bg-rose-50 text-rose-600 border border-rose-200/80'
                    : pendingConfirm.tone === 'warning'
                    ? 'bg-amber-50 text-amber-600 border border-amber-200/80'
                    : 'bg-slate-100 text-slate-700 border border-slate-200/80'
                )}
              >
                {pendingConfirm.tone === 'danger' ? (
                  <AlertCircle className="w-5 h-5" />
                ) : pendingConfirm.tone === 'warning' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <Info className="w-5 h-5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3
                  id="global-confirm-title"
                  className="text-sm font-bold text-slate-900 leading-snug"
                >
                  {pendingConfirm.title}
                </h3>
                <p
                  id="global-confirm-desc"
                  className="mt-1.5 text-xs text-slate-600 leading-relaxed whitespace-pre-line"
                >
                  {pendingConfirm.description}
                </p>
                {pendingConfirm.detail && (
                  <div className="mt-2.5 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/90 text-[11.5px] font-semibold text-slate-800 break-words">
                    {pendingConfirm.detail}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 bg-[#FBFBFD] border-t border-slate-200/80 flex items-center justify-end gap-2">
              <button
                ref={cancelBtnRef}
                type="button"
                data-testid="global-confirm-cancel"
                onClick={() => finishConfirm(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                {pendingConfirm.cancelLabel || 'Batal'}
              </button>
              <button
                type="button"
                data-testid="global-confirm-accept"
                onClick={() => finishConfirm(true)}
                className={cn(
                  'px-3.5 py-2 rounded-lg text-white text-xs font-semibold transition-colors cursor-pointer',
                  pendingConfirm.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : pendingConfirm.tone === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[#D9232E] hover:bg-[#B91C26]'
                )}
              >
                {pendingConfirm.confirmLabel || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}
