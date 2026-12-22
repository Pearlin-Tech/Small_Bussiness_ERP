import React, { useEffect, useId, useRef } from 'react';
import { usePrefersReducedMotion } from './UseReveal';

/**
 * Original SVG-Metaball "Glue Dots" interactive component.
 *
 * NOTE: The authenticated React Bits Pro package (`@reactbits-starter/glue-dots-tw`)
 * was not installed because `REACTBITS_LICENSE_KEY` and `components.json` are not
 * configured in this environment. This original zero-dependency implementation
 * delivers smooth sticky metaball droplets (feGaussianBlur + feColorMatrix alpha
 * threshold) with spring-damper pointer physics aligned to our Obsidian /
 * Glacier-Teal / Cobalt-Sapphire tokens.
 *
 * Respects `prefers-reduced-motion: reduce` (renders a calm static cluster).
 */

const PRESETS = {
  sculpture: {
    width: 460,
    height: 300,
    blur: 14,
    dots: [
      { bx: 230, by: 150, r: 44, phase: 0.0, amp: 10 },
      { bx: 158, by: 122, r: 28, phase: 1.1, amp: 14 },
      { bx: 304, by: 124, r: 30, phase: 2.3, amp: 13 },
      { bx: 176, by: 204, r: 24, phase: 3.4, amp: 12 },
      { bx: 288, by: 200, r: 26, phase: 4.5, amp: 14 },
      { bx: 232, by: 76, r: 21, phase: 5.2, amp: 12 },
      { bx: 106, by: 162, r: 16, phase: 0.7, amp: 16 },
      { bx: 356, by: 162, r: 17, phase: 2.9, amp: 16 },
    ],
  },
  ambient: {
    width: 240,
    height: 112,
    blur: 9,
    dots: [
      { bx: 120, by: 56, r: 24, phase: 0.0, amp: 7 },
      { bx: 78, by: 52, r: 16, phase: 1.4, amp: 9 },
      { bx: 162, by: 58, r: 17, phase: 2.8, amp: 9 },
      { bx: 106, by: 28, r: 12, phase: 4.1, amp: 8 },
      { bx: 144, by: 82, r: 12, phase: 5.0, amp: 8 },
    ],
  },
};

export function GlueDots({ variant = 'sculpture', className = '' }) {
  const reducedMotion = usePrefersReducedMotion();
  const uid = useId().replace(/:/g, '');
  const filterId = `sb-glue-${uid}`;
  const gradId = `sb-glue-grad-${uid}`;
  const svgRef = useRef(null);
  const circleRefs = useRef([]);
  const pointerRef = useRef({ active: false, x: 0, y: 0 });

  const preset = PRESETS[variant] || PRESETS.sculpture;

  useEffect(() => {
    const state = preset.dots.map((d) => ({
      x: d.bx,
      y: d.by,
      vx: 0,
      vy: 0,
    }));

    const applyPositions = () => {
      for (let i = 0; i < state.length; i += 1) {
        const el = circleRefs.current[i];
        if (el) {
          el.setAttribute('cx', state[i].x.toFixed(2));
          el.setAttribute('cy', state[i].y.toFixed(2));
        }
      }
    };

    if (reducedMotion) {
      applyPositions();
      return undefined;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now) => {
      const t = (now - startTime) * 0.001;
      const ptr = pointerRef.current;

      for (let i = 0; i < preset.dots.length; i += 1) {
        const spec = preset.dots[i];
        const node = state[i];

        // Organic breathing orbit around base anchor
        const tx = spec.bx + Math.cos(t * 0.9 + spec.phase) * spec.amp;
        const ty = spec.by + Math.sin(t * 1.15 + spec.phase * 1.2) * (spec.amp * 0.72);

        // Spring pull toward home anchor
        let ax = (tx - node.x) * 0.06;
        let ay = (ty - node.y) * 0.06;

        // Sticky magnetic stretch toward pointer when hovering/dragging inside
        if (ptr.active) {
          const dx = ptr.x - node.x;
          const dy = ptr.y - node.y;
          const dist = Math.hypot(dx, dy) || 1;
          const radius = variant === 'sculpture' ? 190 : 120;
          if (dist < radius) {
            const pull = (1 - dist / radius) * (i === 0 ? 0.14 : 0.28);
            ax += dx * pull * 0.14;
            ay += dy * pull * 0.14;
          }
        }

        node.vx = (node.vx + ax) * 0.84;
        node.vy = (node.vy + ay) * 0.84;
        node.x += node.vx;
        node.y += node.vy;
      }

      applyPositions();
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [preset, variant, reducedMotion]);

  const updatePointer = (event) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * preset.width;
    const y = ((event.clientY - rect.top) / rect.height) * preset.height;
    pointerRef.current = { active: true, x, y };
  };

  return (
    <div className={`glue-stage glue-stage--${variant} ${className}`.trim()}>
      <div className="glue-glow" aria-hidden="true" />
      <svg
        ref={svgRef}
        className="glue-svg"
        viewBox={`0 0 ${preset.width} ${preset.height}`}
        onPointerEnter={updatePointer}
        onPointerMove={updatePointer}
        onPointerDown={updatePointer}
        onPointerLeave={() => {
          pointerRef.current.active = false;
        }}
        role="img"
        aria-label="Interactive connected module droplets that stretch toward the pointer and snap back together"
      >
        <defs>
          <filter id={filterId} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur in="SourceGraphic" stdDeviation={preset.blur} result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#5EEAD4" />
            <stop offset="48%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0B6B78" />
          </linearGradient>
        </defs>

        <g filter={`url(#${filterId})`}>
          {preset.dots.map((dot, index) => (
            <circle
              key={index}
              ref={(el) => {
                circleRefs.current[index] = el;
              }}
              cx={dot.bx}
              cy={dot.by}
              r={dot.r}
              fill={`url(#${gradId})`}
            />
          ))}
        </g>

        {/* Subtle crisp specular inner highlights (outside goo filter for sharpness) */}
        <g opacity="0.45" pointerEvents="none">
          <circle cx={preset.width * 0.48} cy={preset.height * 0.44} r={variant === 'sculpture' ? 6 : 3} fill="#FFFFFF" />
          <circle cx={preset.width * 0.34} cy={preset.height * 0.39} r={variant === 'sculpture' ? 3 : 2} fill="#E0F7FA" />
        </g>
      </svg>
    </div>
  );
}
