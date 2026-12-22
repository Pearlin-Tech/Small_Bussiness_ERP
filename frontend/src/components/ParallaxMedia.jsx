import React, { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from './UseReveal';

/**
 * Scroll-linked editorial image frame.
 * Gently translates the photograph vertically inside its rounded overflow-clipped
 * frame as the user scrolls past, creating authentic depth while remaining static
 * under `prefers-reduced-motion: reduce`.
 */
export function ParallaxMedia({ src, alt, className = '', strength = 26, width = '1024', height = '768' }) {
  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return undefined;

    if (reducedMotion) {
      img.style.transform = '';
      return undefined;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const frame = frameRef.current;
      if (!frame || !imgRef.current) return;
      const rect = frame.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      // -1 when well below viewport, 0 when centered, +1 when well above
      const progress = Math.min(1, Math.max(-1, (vh * 0.5 - (rect.top + rect.height * 0.5)) / (vh * 0.75)));
      const y = progress * strength;
      const scale = 1.1 + Math.abs(progress) * 0.025;
      imgRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion, strength]);

  return (
    <figure ref={frameRef} className={`parallax-media ${className}`.trim()}>
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        decoding="async"
        width={width}
        height={height}
      />
    </figure>
  );
}
