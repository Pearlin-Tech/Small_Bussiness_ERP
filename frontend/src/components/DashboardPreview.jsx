import React, { useEffect, useId, useState } from 'react';
import {
  BrandMark,
  IconBarChart,
  IconDashboard,
  IconPackage,
  IconReceipt,
} from './Icons';
import { PREVIEW_TABS, TOUR_STEPS } from '../data/homepageData';

const TAB_ICONS = {
  overview: IconDashboard,
  inventory: IconPackage,
  sales: IconReceipt,
  reports: IconBarChart,
};

/**
 * VANTUS-inspired interactive workspace preview housed inside a crisp
 * original device/laptop frame. Includes an optional 3-step guided tour
 * overlay inspired by the second reference video.
 */
export function DashboardPreview({ variant = 'full' }) {
  const [selectedId, setSelectedId] = useState(PREVIEW_TABS[0].id);
  const [tourIndex, setTourIndex] = useState(variant === 'full' ? 0 : null);
  const instanceId = useId();
  const current = PREVIEW_TABS.find((tab) => tab.id === selectedId) || PREVIEW_TABS[0];

  useEffect(() => {
    if (tourIndex === null) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setTourIndex(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourIndex]);

  const handleTabSelect = (id) => {
    setSelectedId(id);
    if (tourIndex !== null) setTourIndex(null);
  };

  const handleKeyDown = (event, index) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % PREVIEW_TABS.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = PREVIEW_TABS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextTab = PREVIEW_TABS[nextIndex];
    handleTabSelect(nextTab.id);
    document.getElementById(`${instanceId}-tab-${nextTab.id}`)?.focus();
  };

  const activeTour = tourIndex !== null ? TOUR_STEPS[tourIndex] : null;

  const advanceTour = () => {
    if (tourIndex === null) return;
    if (tourIndex + 1 >= TOUR_STEPS.length) {
      setTourIndex(null);
      return;
    }
    const next = tourIndex + 1;
    setTourIndex(next);
    setSelectedId(TOUR_STEPS[next].tab);
  };

  return (
    <div className={`device-shell device-shell--${variant}`}>
      <div className="device-frame">
        {/* Crisp original app chrome bar */}
        <div className="device-chrome" aria-hidden="true">
          <div className="device-dots">
            <i />
            <i />
            <i />
          </div>
          <span className="device-url">small-business-erp · illustrative preview</span>
          <span className="device-chip">Sample Data</span>
        </div>

        {/* Light VANTUS-inspired workspace interior */}
        <div className="ws-shell-wrap">
          <div className={`ws-shell ${activeTour ? 'ws-shell--dimmed' : ''}`}>
            <aside
              className="ws-sidebar"
              aria-label={variant === 'full' ? 'Preview workspace navigation' : undefined}
            >
              <div className="ws-brand">
                <BrandMark className="brand-mark--sm" />
                <span>Workspace</span>
              </div>

              {variant === 'full' ? (
                <div className="ws-nav" role="tablist" aria-label="Workspace preview views">
                  {PREVIEW_TABS.map((tab, index) => {
                    const Icon = TAB_ICONS[tab.id];
                    const isActive = tab.id === current.id;
                    return (
                      <button
                        key={tab.id}
                        id={`${instanceId}-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-controls={`${instanceId}-panel`}
                        tabIndex={isActive ? 0 : -1}
                        className={`ws-nav__item ${isActive ? 'ws-nav__item--active' : ''}`}
                        onClick={() => handleTabSelect(tab.id)}
                        onKeyDown={(event) => handleKeyDown(event, index)}
                      >
                        <Icon width={15} height={15} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="ws-nav" aria-hidden="true">
                  {PREVIEW_TABS.map((tab) => {
                    const Icon = TAB_ICONS[tab.id];
                    return (
                      <div
                        key={tab.id}
                        className={`ws-nav__item ${tab.id === 'overview' ? 'ws-nav__item--active' : ''}`}
                      >
                        <Icon width={15} height={15} />
                        <span>{tab.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="ws-sidebar__foot">
                <span className="ws-role-pill">Admin view</span>
                {variant === 'full' && (
                  <button
                    type="button"
                    className="ws-tour-reopen"
                    onClick={() => {
                      setSelectedId(TOUR_STEPS[0].tab);
                      setTourIndex(0);
                    }}
                  >
                    Quick tour
                  </button>
                )}
              </div>
            </aside>

            <div
              id={variant === 'full' ? `${instanceId}-panel` : undefined}
              role={variant === 'full' ? 'tabpanel' : undefined}
              aria-labelledby={variant === 'full' ? `${instanceId}-tab-${current.id}` : undefined}
              className="ws-main"
              key={current.id}
            >
              <div className="ws-topbar">
                <span className="ws-breadcrumb">{current.breadcrumb}</span>
                <span className="ws-period">{current.period}</span>
              </div>

              <div className="ws-header">
                <div>
                  <h3 className="ws-title">{current.heading}</h3>
                  <p className="ws-subtitle">Illustrative figures — not live business data</p>
                </div>
                <span className="ws-demo-badge">INR · Asia/Kolkata</span>
              </div>

              <div className="ws-kpis">
                {current.kpis.map((kpi) => (
                  <div className={`ws-kpi ws-kpi--${kpi.tone}`} key={kpi.label}>
                    <span className="ws-kpi__label">{kpi.label}</span>
                    <strong className="ws-kpi__value tabular">{kpi.value}</strong>
                    <span className="ws-kpi__meta">{kpi.meta}</span>
                  </div>
                ))}
              </div>

              <div className="ws-lower">
                <div className="ws-panel ws-panel--chart">
                  <div className="ws-panel__head">
                    <div>
                      <strong className="ws-panel__title">{current.chartTitle}</strong>
                      <span className="ws-panel__sub">{current.chartSub}</span>
                    </div>
                    <div className="ws-legend" aria-hidden="true">
                      <span>
                        <i className="ws-dot ws-dot--teal" /> Primary
                      </span>
                      <span>
                        <i className="ws-dot ws-dot--cyan" /> Comparison
                      </span>
                    </div>
                  </div>

                  <div
                    className="ws-chart"
                    role="img"
                    aria-label={`${current.chartTitle}: illustrative 6-month bar comparison from January to June`}
                  >
                    <div className="ws-chart__grid" aria-hidden="true" />
                    <div className="ws-chart__bars">
                      {current.bars.map((bar, idx) => (
                        <div className="ws-bar-group" key={bar.label}>
                          <div className="ws-bar-pair">
                            <span
                              className="ws-bar ws-bar--primary"
                              style={{
                                height: `${bar.sales}%`,
                                animationDelay: `${idx * 45}ms`,
                              }}
                            />
                            <span
                              className="ws-bar ws-bar--secondary"
                              style={{
                                height: `${bar.purchases}%`,
                                animationDelay: `${idx * 45 + 30}ms`,
                              }}
                            />
                          </div>
                          <span className="ws-bar-label">{bar.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ws-panel ws-panel--rows">
                  <div className="ws-panel__head">
                    <strong className="ws-panel__title">{current.rowsTitle}</strong>
                  </div>
                  <ul className="ws-row-list">
                    {current.rows.map((row) => (
                      <li className="ws-row" key={row.id}>
                        <div className="ws-row__info">
                          <span className="ws-row__id">{row.id}</span>
                          <span className="ws-row__label">{row.label}</span>
                        </div>
                        <div className="ws-row__right">
                          <span className={`ws-status ws-status--${row.tone}`}>{row.status}</span>
                          <strong className="ws-row__amount tabular">{row.amount}</strong>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Guided Tour Card (inspired by reference video frame 0) */}
          {variant === 'full' && activeTour && (
            <div className="ws-tour-overlay" role="dialog" aria-label="Interactive workspace preview tour">
              <div className="ws-tour-card" key={tourIndex}>
                <span className="ws-tour-step tabular">
                  Interactive Tour · {tourIndex + 1} / {TOUR_STEPS.length}
                </span>
                <h4>{activeTour.title}</h4>
                <p>{activeTour.body}</p>
                <div className="ws-tour-actions">
                  <button
                    type="button"
                    className="ws-tour-btn ws-tour-btn--primary"
                    onClick={advanceTour}
                  >
                    {tourIndex + 1 >= TOUR_STEPS.length ? 'Explore preview' : 'Next step'}
                  </button>
                  <button
                    type="button"
                    className="ws-tour-btn ws-tour-btn--ghost"
                    onClick={() => setTourIndex(null)}
                  >
                    Skip tour
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {variant === 'full' && <div className="device-base" aria-hidden="true" />}
    </div>
  );
}
