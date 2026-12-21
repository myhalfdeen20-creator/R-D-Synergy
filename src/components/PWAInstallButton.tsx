import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { cn } from '../utils';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'menu-item';
  isCollapsed?: boolean;
  onAfterClick?: () => void;
}

export function PWAInstallButton({
  variant = 'sidebar',
  isCollapsed = false,
  onAfterClick,
}: PWAInstallButtonProps) {
  const { canInstall, isIOS, hasNativePrompt, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await install();
      onAfterClick?.();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'menu-item' ? (
        <button
          type="button"
          data-testid="pwa-install-btn-menu"
          onClick={handleClick}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
          <span>Install Aplikasi (PWA)</span>
        </button>
      ) : (
        <button
          type="button"
          data-testid="pwa-install-btn-sidebar"
          onClick={handleClick}
          title={isCollapsed ? 'Install Aplikasi R&D Synergy' : undefined}
          className={cn(
            'w-full flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-slate-700 hover:text-[#B91C26] text-xs font-semibold transition-colors cursor-pointer',
            isCollapsed ? 'justify-center p-2' : 'px-3 py-2'
          )}
        >
          <Download className="w-4 h-4 text-[#D9232E] shrink-0" />
          {!isCollapsed && <span className="truncate">Install Aplikasi</span>}
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-guide-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-sm p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#B91C26] flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </div>
                <h3 id="ios-pwa-guide-title" className="text-sm font-bold text-slate-900">
                  Install R&amp;D Synergy di iOS
                </h3>
              </div>
              <button
                type="button"
                aria-label="Tutup panduan install iOS"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="list-decimal list-inside space-y-2 text-xs text-slate-600 leading-relaxed">
              <li>
                Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.
              </li>
              <li>
                Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong> (Add to Home
                Screen).
              </li>
              <li>
                Ketuk <strong>Tambah</strong> di pojok kanan atas untuk membuka aplikasi secara
                penuh.
              </li>
            </ol>
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
