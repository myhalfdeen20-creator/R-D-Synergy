import React, { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  onReconnect?: () => void;
}

export function OfflineIndicator({ onReconnect }: OfflineIndicatorProps) {
  const [justReconnected, setJustReconnected] = useState(false);
  const timerRef = useRef<number | null>(null);

  const online = useOnlineStatus(() => {
    setJustReconnected(true);
    onReconnect?.();
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setJustReconnected(false);
      timerRef.current = null;
    }, 3500);
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (online && !justReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={online ? 'online-reconnected-toast' : 'offline-indicator'}
      className={
        online
          ? 'fixed bottom-20 lg:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-600 text-white px-3.5 py-2 text-xs font-semibold shadow-lg'
          : 'fixed bottom-20 lg:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-950/95 text-amber-50 px-3.5 py-2 text-xs font-semibold shadow-lg'
      }
    >
      {online ? (
        <>
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span>Kembali online — menyinkronkan data terbaru...</span>
        </>
      ) : (
        <>
          <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>Sedang offline — menampilkan data terakhir tersimpan</span>
        </>
      )}
    </div>
  );
}
