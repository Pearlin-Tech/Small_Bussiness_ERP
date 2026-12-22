import React from 'react';
import { IconArrowUpRight } from './Icons';

/**
 * Signature split pill CTA inspired by the reference video's paired button + arrow chip,
 * implemented as a single accessible anchor with unified keyboard focus.
 */
export function SplitButton({
  label = 'Sign in',
  href = '/login',
  onNavigate,
  variant = 'primary',
  className = '',
}) {
  const handleClick = (event) => {
    if (onNavigate && href.startsWith('/')) {
      event.preventDefault();
      onNavigate(href);
    }
  };

  return (
    <a
      href={href}
      onClick={handleClick}
      className={`split-cta split-cta--${variant} ${className}`.trim()}
    >
      <span className="split-cta__label">{label}</span>
      <span className="split-cta__chip" aria-hidden="true">
        <IconArrowUpRight width={16} height={16} />
      </span>
    </a>
  );
}
