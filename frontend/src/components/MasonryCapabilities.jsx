import React, { useEffect, useRef } from 'react';
import { OrbitPrism3D } from './Premium3DElements';
import { usePrefersReducedMotion } from './UseReveal';
import { MASONRY_COLUMNS } from '../data/homepageData';

/**
 * Staggered 3-column masonry capability grid inspired by reference video2
 * frames 8–10, populated with 100% real documented ERP rules (no fake reviews
 * or fabricated logos) and subtle opposing scroll-linked column drift.
 */
export function MasonryCapabilities() {
  const sectionRef = useRef(null);
  const colRefs = useRef([]);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      for (const el of colRefs.current) {
        if (el) el.style.transform = '';
      }
      return undefined;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const norm = Math.min(1, Math.max(-1, (rect.top + rect.height * 0.5 - vh * 0.5) / vh));
      const offsets = [norm * -18, norm * 20, norm * -16];
      colRefs.current.forEach((col, i) => {
        if (col) col.style.transform = `translate3d(0, ${offsets[i].toFixed(1)}px, 0)`;
      });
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
  }, [reducedMotion]);

  return (
    <div ref={sectionRef} className="masonry-grid">
      {MASONRY_COLUMNS.map((column, colIdx) => (
        <div
          key={colIdx}
          ref={(el) => {
            colRefs.current[colIdx] = el;
          }}
          className={`masonry-col masonry-col--${colIdx}`}
        >
          {column.map((card) => {
            if (card.isCenterHero) {
              return (
                <article key={card.label} className="masonry-card masonry-card--hero has-spotlight">
                  <span className="masonry-hero-eyebrow">Connected MVP Scope</span>
                  <strong className="masonry-hero-stat tabular">10</strong>
                  <span className="masonry-hero-sub">
                    Modules · 6 CSV reports · 2 roles
                  </span>
                  <OrbitPrism3D />
                </article>
              );
            }
            return (
              <article key={card.label} className="masonry-card has-spotlight">
                <span className="masonry-card__cat">{card.category}</span>
                <h3 className="masonry-card__title">{card.label}</h3>
                <p className="masonry-card__detail">{card.detail}</p>
              </article>
            );
          })}
        </div>
      ))}
    </div>
  );
}
