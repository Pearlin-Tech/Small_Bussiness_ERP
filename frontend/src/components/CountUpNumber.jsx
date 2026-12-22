import React, { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from './UseReveal';

/**
 * Smooth numeric tick-up when stat tiles scroll into view.
 * Renders the final value immediately under `prefers-reduced-motion: reduce`.
 */
export function CountUpNumber({ target, suffix = '', className = '' }) {
  const reducedMotion = usePrefersReducedMotion();
  const ref = useRef(null);
  const [display, setDisplay] = useState(() => (reducedMotion ? target : 0));
  const startedRef = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(target);
      return undefined;
    }

    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setDisplay(target);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !startedRef.current) {
          startedRef.current = true;
          const start = performance.now();
          const duration = 850;
          const animate = (now) => {
            const p = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - p, 3);
            setDisplay(Math.round(eased * target));
            if (p < 1) window.requestAnimationFrame(animate);
          };
          window.requestAnimationFrame(animate);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [target, reducedMotion]);

  return (
    <span ref={ref} className={`tabular ${className}`.trim()}>
      {display}
      {suffix}
    </span>
  );
}
