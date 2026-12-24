import React from 'react';
import { WorkspaceLoader } from './WorkspaceLoader';

/**
 * Sign-in hand-off. Shows the same loader used for the workspace data load, so the two stages read as one
 * continuous experience. 'close' fades it in over the sign-in page; 'open' fades it out as the workspace mounts.
 * Reduced-motion visitors never reach this component (main.jsx switches pages instantly).
 */
export function RouteTransition({ phase, targetTone = 'light' }) {
  if (phase === 'idle') return null;
  return <WorkspaceLoader variant="signin" exiting={phase === 'open'} />;
}
