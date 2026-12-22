import React from 'react';
import { BrandMark } from './Icons';

/**
 * Architectural page-transition curtain shown briefly when moving between
 * the dark Obsidian homepage (/) and the light-theme ERP Sign-in experience (/login).
 * Uses GPU-composited opacity + clip-path scale; bypassed instantaneously under
 * `prefers-reduced-motion: reduce`.
 */
export function RouteTransition({ phase, targetTone = 'light' }) {
  if (phase === 'idle') return null;

  return (
    <div
      className={`route-curtain route-curtain--${targetTone} route-curtain--${phase}`}
      aria-hidden="true"
    >
      <div className="route-curtain__inner">
        <BrandMark className="route-curtain__mark" />
        <span className="route-curtain__label">
          {targetTone === 'light' ? 'Opening workspace sign-in' : 'Returning to overview'}
        </span>
      </div>
    </div>
  );
}
