import React, { useEffect, useState } from 'react';
import { BrandMark } from './Icons';

// Status lines are generic stages of loading. They describe what the app is doing, never business figures.
const STAGES = [
  'Verifying your session',
  'Opening your books',
  'Syncing customers',
  'Loading invoices',
  'Checking stock levels',
  'Preparing reports',
];

const TYPE_SPEED_MS = 34;
const HOLD_MS = 820;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Types one stage at a time, then moves to the next. Stops at the last stage under reduced motion. */
function useTypedStages(enabled) {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!enabled) return undefined;
    const text = STAGES[index];
    let i = 0;
    let holdTimer;
    setTyped('');
    const typer = window.setInterval(() => {
      i += 1;
      setTyped(text.slice(0, i));
      if (i >= text.length) {
        window.clearInterval(typer);
        holdTimer = window.setTimeout(() => setIndex((n) => (n + 1) % STAGES.length), HOLD_MS);
      }
    }, TYPE_SPEED_MS);
    return () => {
      window.clearInterval(typer);
      window.clearTimeout(holdTimer);
    };
  }, [index, enabled]);

  return typed;
}

/**
 * One loader for both stages of getting into the workspace: the sign-in hand-off and the data load.
 * variant 'signin' says "Signing you in"; 'workspace' says "Loading your workspace".
 * exiting fades the overlay out so the dashboard can take its place.
 */
export function WorkspaceLoader({ variant = 'workspace', exiting = false }) {
  const reduced = usePrefersReducedMotion();
  const typed = useTypedStages(!reduced);
  const title = variant === 'signin' ? 'Signing you in' : 'Loading your workspace';
  const line = reduced ? 'Loading your workspace…' : typed;

  return (
    <div className={`wl wl--${variant} ${exiting ? 'wl--exit' : ''}`} role="status" aria-live="polite">
      <div className="wl__card">
        <div className="wl__mark">
          <span className="wl__ring" aria-hidden="true" />
          <BrandMark className="wl__brand" />
        </div>
        <p className="wl__title">{title}</p>
        <p className="wl__line" aria-label={line}>
          <span>{line}</span>
          {!reduced && <span className="wl__caret" aria-hidden="true" />}
        </p>
        <div className="wl__bars" aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${i * 110}ms` }} />
          ))}
        </div>
        <div className="wl__track" aria-hidden="true">
          <span className="wl__fill" />
        </div>
      </div>
    </div>
  );
}
