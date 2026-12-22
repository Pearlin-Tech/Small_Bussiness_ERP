import React from 'react';
import { BrandMark } from './Icons';

/**
 * Original DesignForge-aligned "Box Shutter Close -> Circle Open" route transition.
 * Top and bottom interlocking shutters meet smoothly at the center with a delicate
 * violet + champagne ring framing the isometric BrandMark, then part outward to
 * reveal the destination view. Zero transitions under `prefers-reduced-motion: reduce`.
 */
export function RouteTransition({ phase, targetTone = 'light' }) {
  if (phase === 'idle') return null;

  return (
    <div
      className={`shutter-tx shutter-tx--${targetTone} shutter-tx--${phase}`}
      aria-hidden="true"
    >
      <div className="shutter-panel shutter-panel--top" />
      <div className="shutter-panel shutter-panel--bottom" />
      <div className="shutter-core">
        <span className="shutter-ring shutter-ring--outer" />
        <span className="shutter-ring shutter-ring--inner" />
        <BrandMark className="shutter-mark" />
        <span className="shutter-label">
          {targetTone === 'light' ? 'Entering workspace sign-in' : 'Returning to overview'}
        </span>
      </div>
    </div>
  );
}
