import { useEffect, useRef, useState } from 'react';

export function useOnlineStatus(onReconnect?: () => void): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const onReconnectRef = useRef(onReconnect);
  const wasOfflineRef = useRef(!online);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        onReconnectRef.current?.();
      }
    };
    const handleOffline = () => {
      wasOfflineRef.current = true;
      setOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return online;
}
