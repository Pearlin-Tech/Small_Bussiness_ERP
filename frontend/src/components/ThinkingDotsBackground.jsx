import React, { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from './UseReveal';

/**
 * Original site-wide "Thinking Dots" background canvas.
 *
 * A unified grid of dots across the entire viewport that swell, lift in brightness,
 * and shift from quiet midnight slate into Jewel-Teal / Electric-Sky under multiple
 * organically drifting soft clouds—plus a responsive interactive cloud under the
 * user's pointer and gentle vertical drift linked to page scroll.
 *
 * NOTE: React Bits Pro (`@reactbits-starter/thinking-dots-tw`) was not installed
 * because `components.json` and `REACTBITS_LICENSE_KEY` are not configured here.
 * This zero-dependency canvas implementation respects `prefers-reduced-motion: reduce`.
 */
export function ThinkingDotsBackground() {
  const canvasRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let spacing = 30;
    let offsetX = 0;
    let offsetY = 0;
    let rafId = 0;
    let lastScrollY = window.scrollY;
    let lastDraw = 0;
    let scrollingUntil = 0;
    const pointer = { x: -9999, y: -9999, targetX: -9999, targetY: -9999, active: 0 };

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      spacing = width < 640 ? 26 : 30;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(width / spacing) + 2;
      rows = Math.ceil(height / spacing) + 2;
      offsetX = (width - (cols - 1) * spacing) * 0.5;
      offsetY = (height - (rows - 1) * spacing) * 0.5;
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);

      // Subtle scroll-linked parallax drift for the dot lattice
      const scrollY = window.scrollY || 0;
      lastScrollY += (scrollY - lastScrollY) * 0.12;
      const latticeShiftY = -(lastScrollY * 0.08) % spacing;

      // Smooth pointer interpolation
      pointer.x += (pointer.targetX - pointer.x) * 0.16;
      pointer.y += (pointer.targetY - pointer.y) * 0.16;

      // Three drifting soft "thinking" clouds traversing the viewport
      const clouds = [
        {
          x: width * (0.28 + 0.24 * Math.sin(t * 0.27)),
          y: height * (0.34 + 0.22 * Math.cos(t * 0.21)),
          r: Math.max(width, height) * 0.28,
          hue: 'teal',
        },
        {
          x: width * (0.72 + 0.22 * Math.cos(t * 0.19 + 1.4)),
          y: height * (0.62 + 0.2 * Math.sin(t * 0.25 + 0.8)),
          r: Math.max(width, height) * 0.26,
          hue: 'sky',
        },
        {
          x: width * (0.5 + 0.3 * Math.sin(t * 0.16 + 2.7)),
          y: height * (0.22 + 0.28 * Math.sin(t * 0.23 + 3.1)),
          r: Math.max(width, height) * 0.22,
          hue: 'teal',
        },
      ];

      const ptrRadius = 210;

      for (let r = 0; r < rows; r += 1) {
        const y = offsetY + r * spacing + latticeShiftY;
        if (y < -spacing || y > height + spacing) continue;

        for (let c = 0; c < cols; c += 1) {
          const x = offsetX + c * spacing;
          if (x < -spacing || x > width + spacing) continue;

          // Evaluate soft cloud field intensity (0..1)
          let tealInfluence = 0;
          let skyInfluence = 0;

          for (let k = 0; k < clouds.length; k += 1) {
            const cl = clouds[k];
            const dx = x - cl.x;
            const dy = y - cl.y;
            const d2 = dx * dx + dy * dy;
            const r2 = cl.r * cl.r;
            if (d2 < r2) {
              const norm = 1 - d2 / r2;
              const swell = norm * norm; // smooth Gaussian-like bell
              if (cl.hue === 'teal') tealInfluence = Math.max(tealInfluence, swell);
              else skyInfluence = Math.max(skyInfluence, swell);
            }
          }

          // Pointer cloud adds a vivid, unmistakable magnetic swell & focus
          let ptrInfluence = 0;
          let drawX = x;
          let drawY = y;
          if (pointer.active > 0.01) {
            const dx = pointer.x - x;
            const dy = pointer.y - y;
            const d2 = dx * dx + dy * dy;
            const r2 = ptrRadius * ptrRadius;
            if (d2 < r2) {
              const dist = Math.sqrt(d2) || 1;
              const norm = 1 - d2 / r2;
              ptrInfluence = norm * norm * pointer.active;
              // Gently draw surrounding dots slightly toward the cursor focus
              const pull = norm * 6 * pointer.active;
              drawX += (dx / dist) * pull;
              drawY += (dy / dist) * pull;
            }
          }

          const energy = Math.min(1, Math.max(tealInfluence, skyInfluence) * 0.78 + ptrInfluence * 1.15);
          const radius = 0.9 + energy * 1.95;
          const alpha = 0.08 + energy * 0.34;

          // Blend quiet dark graphite -> luminous amethyst/violet (#8b5cf6 / #c4b5fd)
          const mixLavender = skyInfluence > tealInfluence ? skyInfluence : 0;
          const baseR = 110;
          const baseG = 104;
          const baseB = 132;
          const targetR = mixLavender > 0.05 ? 196 : 139;
          const targetG = mixLavender > 0.05 ? 181 : 92;
          const targetB = mixLavender > 0.05 ? 253 : 246;

          const rr = Math.round(baseR + (targetR - baseR) * energy);
          const gg = Math.round(baseG + (targetG - baseG) * energy);
          const bb = Math.round(baseB + (targetB - baseB) * energy);

          ctx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(drawX, drawY, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const onScrollRest = () => {
      scrollingUntil = performance.now() + 140;
    };

    const tick = (now) => {
      // Leave the whole frame to scrolling, and otherwise redraw about 30 times a second.
      if (now >= scrollingUntil && now - lastDraw >= 32) {
        lastDraw = now;
        draw(now * 0.001);
      }
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onPointerMove = (event) => {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      if (pointer.x < -1000) {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
      }
      pointer.active = 1;
      if (reducedMotion) draw(0);
    };

    const onPointerLeave = () => {
      pointer.active = 0;
      if (reducedMotion) draw(0);
    };

    resize();
    draw(0);
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    window.addEventListener('scroll', onScrollRest, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onScrollRest);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [reducedMotion]);

  return (
    <div className="thinking-dots-layer" aria-hidden="true">
      <div className="thinking-dots-base" />
      <canvas ref={canvasRef} className="thinking-dots-canvas" />
    </div>
  );
}
