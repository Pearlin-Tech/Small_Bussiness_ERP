import React, { useRef, useState } from 'react';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheckCircle,
  IconLock,
  IconShieldCheck,
  IconUserCheck,
} from './Icons';
import { ParallaxMedia } from './ParallaxMedia';
import { ROLE_SLIDES } from '../data/homepageData';
import ownerDeskImg from '../assets/owner-desk.jpg';
import warehouseOpsImg from '../assets/warehouse-ops.jpg';

const ROLE_ICONS = {
  shield: IconShieldCheck,
  userCheck: IconUserCheck,
  lock: IconLock,
};

const ROLE_PHOTOS = {
  administrator: {
    src: ownerDeskImg,
    alt: 'Small business owner standing near a sunlit studio window reviewing a notebook and tablet',
  },
  staff: {
    src: warehouseOpsImg,
    alt: 'Organized small-business stockroom with neatly stacked kraft boxes on matte steel shelving',
  },
};

/**
 * Interactive role showcase carousel with scroll-parallax editorial photography,
 * dot indicators, direct tabs, prev/next buttons, keyboard arrows, and touch swipe.
 */
export function RoleCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const pointerStartX = useRef(null);
  const current = ROLE_SLIDES[activeIndex];
  const Icon = ROLE_ICONS[current.icon] || IconShieldCheck;
  const photo = ROLE_PHOTOS[current.id];

  const goTo = (nextIndex) => {
    const wrapped = (nextIndex + ROLE_SLIDES.length) % ROLE_SLIDES.length;
    setActiveIndex(wrapped);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(activeIndex + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(activeIndex - 1);
    }
  };

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerStartX.current = event.clientX;
  };

  const handlePointerUp = (event) => {
    if (pointerStartX.current === null) return;
    const delta = event.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(delta) > 48) {
      goTo(delta < 0 ? activeIndex + 1 : activeIndex - 1);
    }
  };

  return (
    <div
      className="role-stage has-spotlight"
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        pointerStartX.current = null;
      }}
      role="region"
      aria-roledescription="carousel"
      aria-label="Workspace roles and access controls"
    >
      <div className="role-card" key={current.id}>
        <div className="role-dots" aria-hidden="true">
          {ROLE_SLIDES.map((slide, index) => (
            <span
              key={slide.id}
              className={`role-dot ${index === activeIndex ? 'role-dot--active' : ''}`}
            />
          ))}
        </div>

        <div className="role-card__lead">
          <span className="role-card__tag">{current.roleTag}</span>
          <h3 className="role-card__title">{current.title}</h3>
          <ul className="role-mini-matrix">
            {current.panelRows.map((row) => (
              <li key={row.label}>
                <span>{row.label}</span>
                <strong>{row.value}</strong>
              </li>
            ))}
          </ul>
        </div>

        <div className="role-card__panel">
          {photo ? (
            <ParallaxMedia
              src={photo.src}
              alt={photo.alt}
              className="role-photo-frame"
              strength={22}
            />
          ) : (
            <div className="role-visual">
              <div className="role-visual__icon" aria-hidden="true">
                <Icon width={24} height={24} />
              </div>
              <ul className="role-visual__rows">
                {current.panelRows.map((row) => (
                  <li key={row.label} className="role-visual__row">
                    <span>{row.label}</span>
                    <strong>{row.value}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="role-card__body">
          <p className="role-card__summary">{current.summary}</p>
          <ul className="role-card__list">
            {current.highlights.map((item) => (
              <li key={item}>
                <IconCheckCircle width={15} height={15} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="role-controls">
        <div className="role-tabs" role="tablist" aria-label="Select role view">
          {ROLE_SLIDES.map((slide, index) => {
            const selected = index === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`role-tab ${selected ? 'role-tab--active' : ''}`}
                onClick={() => setActiveIndex(index)}
              >
                {slide.tabLabel}
              </button>
            );
          })}
        </div>

        <div className="role-arrows">
          <button
            type="button"
            className="role-arrow"
            aria-label="Previous role"
            onClick={() => goTo(activeIndex - 1)}
          >
            <IconArrowLeft width={18} height={18} />
          </button>
          <button
            type="button"
            className="role-arrow"
            aria-label="Next role"
            onClick={() => goTo(activeIndex + 1)}
          >
            <IconArrowRight width={18} height={18} />
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        Showing {current.title} ({activeIndex + 1} of {ROLE_SLIDES.length})
      </p>
    </div>
  );
}
