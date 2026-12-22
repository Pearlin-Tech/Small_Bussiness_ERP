import { useEffect } from 'react';

/**
 * Lightweight delegated pointer handler powering cursor-tracking radial
 * spotlight hover glows across every `.has-spotlight` card on the page.
 */
export function useCardSpotlights() {
  useEffect(() => {
    const onPointerMove = (event) => {
      const target = event.target?.closest?.('.has-spotlight');
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--mx', `${(event.clientX - rect.left).toFixed(1)}px`);
      target.style.setProperty('--my', `${(event.clientY - rect.top).toFixed(1)}px`);
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => document.removeEventListener('pointermove', onPointerMove);
  }, []);
}
