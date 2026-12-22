import React, { useEffect, useRef } from 'react';
import { usePrefersReducedMotion, useReveal } from './UseReveal';

/**
 * Masked word-by-word entrance headline for the hero opening.
 * Each word rises out of an overflow mask with crisp exponential easing
 * and explicit space nodes for accurate screen-reader text.
 */
export function SplitRevealText({ lines, className = '', startDelayMs = 80 }) {
  let wordIndex = 0;
  return (
    <span className={`split-lines ${className}`.trim()}>
      {lines.map((line, lineIdx) => {
        const words = line.split(' ');
        return (
          <React.Fragment key={lineIdx}>
            <span className="split-line">
              {words.map((word, wIdx) => {
                const delay = startDelayMs + wordIndex * 70;
                wordIndex += 1;
                return (
                  <React.Fragment key={`${lineIdx}-${wIdx}`}>
                    <span className="split-word-mask">
                      <span
                        className="split-word"
                        style={{ animationDelay: `${delay}ms` }}
                      >
                        {word}
                      </span>
                    </span>
                    {wIdx < words.length - 1 ? ' ' : null}
                  </React.Fragment>
                );
              })}
            </span>
            {lineIdx < lines.length - 1 ? ' ' : null}
          </React.Fragment>
        );
      })}
    </span>
  );
}

/**
 * Continuous scroll-scrubbed word reveal heading.
 * Words start softly masked/recessed and smoothly glide upward + illuminate
 * to full crisp contrast tied directly to scroll position.
 * Renders cleanly at 100% visibility under `prefers-reduced-motion: reduce`.
 */
export function ScrollScrubHeading({
  text,
  as: Tag = 'h2',
  className = '',
  id,
}) {
  const containerRef = useRef(null);
  const wordRefs = useRef([]);
  const reducedMotion = usePrefersReducedMotion();
  const words = text.split(' ');

  useEffect(() => {
    const setSettled = () => {
      for (const el of wordRefs.current) {
        if (!el) continue;
        el.style.opacity = '1';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    if (reducedMotion) {
      setSettled();
      return undefined;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const start = vh * 0.94;
      const end = vh * 0.42;
      const progress = Math.min(1, Math.max(0, (start - rect.top) / (start - end)));
      const total = words.length;

      for (let i = 0; i < total; i += 1) {
        const wordEl = wordRefs.current[i];
        if (!wordEl) continue;
        const wordStart = (i / total) * 0.65;
        const wordEnd = wordStart + 0.35;
        const local = Math.min(1, Math.max(0, (progress - wordStart) / (wordEnd - wordStart)));
        const eased = 1 - Math.pow(1 - local, 3);
        const opacity = 0.22 + eased * 0.78;
        const y = (1 - eased) * 14;
        wordEl.style.opacity = opacity.toFixed(3);
        wordEl.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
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
  }, [reducedMotion, words.length]);

  return (
    <Tag ref={containerRef} id={id} className={`scrub-heading ${className}`.trim()}>
      {words.map((word, index) => (
        <React.Fragment key={`${word}-${index}`}>
          <span
            ref={(el) => {
              wordRefs.current[index] = el;
            }}
            className="scrub-word"
          >
            {word}
          </span>
          {index < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </Tag>
  );
}

/**
 * Scroll-triggered subtle text block reveal for paragraphs and supporting copy.
 */
export function ScrollTextReveal({ children, className = '', delayMs = 0, as: Tag = 'p' }) {
  const { ref, visible } = useReveal({ threshold: 0.12 });
  return (
    <Tag
      ref={ref}
      className={`scroll-copy ${visible ? 'is-visible' : ''} ${className}`.trim()}
      style={{ transitionDelay: `${delayMs}ms` }}
    >
      {children}
    </Tag>
  );
}
