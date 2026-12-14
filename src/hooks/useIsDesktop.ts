import { useEffect, useState } from 'react';

/**
 * Lightweight responsive media-query hook so components mount ONLY the desktop table
 * or ONLY the mobile card list, avoiding double-DOM rendering.
 */
export function useIsDesktop(minWidthPx = 1024): boolean {
  const query = `(min-width: ${minWidthPx}px)`;
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return true;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);

  return isDesktop;
}
