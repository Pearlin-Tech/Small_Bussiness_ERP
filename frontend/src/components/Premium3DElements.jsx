import React, { useRef } from 'react';
import { usePrefersReducedMotion } from './UseReveal';

/**
 * Three distinct, pointer-interactive 3D architectural glass sculptures
 * tailored to our Obsidian + Pure White + Royal Violet palette.
 * Zero WebGL overhead — pure GPU-composited CSS 3D transforms.
 */

function useTilt3D() {
  const ref = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  const onPointerMove = (event) => {
    if (reducedMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    ref.current.style.setProperty('--rx', `${(-y * 16).toFixed(2)}deg`);
    ref.current.style.setProperty('--ry', `${(x * 18).toFixed(2)}deg`);
  };

  const onPointerLeave = () => {
    if (!ref.current) return;
    ref.current.style.setProperty('--rx', '0deg');
    ref.current.style.setProperty('--ry', '0deg');
  };

  return { ref, onPointerMove, onPointerLeave };
}

/**
 * 1. Sculptural Obsidian-Glass Isometric Monolith (centerpiece for #difference)
 */
export function GlassMonolith3D() {
  const tilt = useTilt3D();
  return (
    <div
      ref={tilt.ref}
      className="sculpture-monolith"
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      role="img"
      aria-label="Interactive 3D layered glass planes representing connected ERP modules"
    >
      <div className="monolith-glow" aria-hidden="true" />
      <div className="monolith-stage">
        <div className="monolith-plane monolith-plane--back" />
        <div className="monolith-plane monolith-plane--mid" />
        <div className="monolith-plane monolith-plane--front">
          <span className="monolith-sheen" />
          <span className="monolith-grid" />
        </div>
        <div className="monolith-core" />
      </div>
    </div>
  );
}

/**
 * 2. Stacked Floating Prism Cards (accent for Footer CTA Card)
 */
export function PrismStack3D() {
  const tilt = useTilt3D();
  return (
    <div
      ref={tilt.ref}
      className="sculpture-stack"
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      aria-hidden="true"
    >
      <div className="stack-slab stack-slab--3" />
      <div className="stack-slab stack-slab--2" />
      <div className="stack-slab stack-slab--1">
        <span className="stack-line" />
        <span className="stack-line stack-line--short" />
      </div>
    </div>
  );
}

/**
 * 3. Orbiting Violet Glass Ring (compact 3D emblem for Masonry Center Hero Card)
 */
export function OrbitPrism3D() {
  return (
    <div className="sculpture-orbit" aria-hidden="true">
      <div className="orbit-ring orbit-ring--outer" />
      <div className="orbit-ring orbit-ring--inner" />
      <div className="orbit-gem" />
    </div>
  );
}
