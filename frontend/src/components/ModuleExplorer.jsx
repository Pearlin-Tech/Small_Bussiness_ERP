import React, { useId, useState } from 'react';
import {
  IconArrowUpRight,
  IconBarChart,
  IconCreditCard,
  IconDashboard,
  IconPackage,
  IconReceipt,
  IconSettings,
  IconShoppingBag,
  IconSparkDiamond,
  IconTruck,
  IconUsers,
  IconWallet,
} from './Icons';
import { ERP_MODULES, MODULE_FILTERS } from '../data/homepageData';

const MODULE_ICONS = {
  dashboard: IconDashboard,
  users: IconUsers,
  package: IconPackage,
  receipt: IconReceipt,
  truck: IconTruck,
  shoppingBag: IconShoppingBag,
  creditCard: IconCreditCard,
  wallet: IconWallet,
  barChart: IconBarChart,
  settings: IconSettings,
};

/**
 * Upgraded Module Explorer inspired by reference video2 frame 3:
 * Pill-tab navigation above a dramatic rounded Alabaster-Ice light sheet
 * featuring the mini workspace preview on the left and a bold dark title,
 * scope rule, and 2-column diamond-bulleted highlights on the right.
 * Below sits the complete filterable 10-module reference catalog.
 */
export function ModuleExplorer({ onNavigate }) {
  const [selectedModuleId, setSelectedModuleId] = useState(ERP_MODULES[0].id);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const tabPrefix = useId();

  const activeModule =
    ERP_MODULES.find((item) => item.id === selectedModuleId) || ERP_MODULES[0];
  const ActiveIcon = MODULE_ICONS[activeModule.icon] || IconDashboard;

  const filteredModules =
    categoryFilter === 'all'
      ? ERP_MODULES
      : ERP_MODULES.filter((item) => item.category === categoryFilter);

  const handleTabKeyDown = (event, index) => {
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (index + 1) % ERP_MODULES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + ERP_MODULES.length) % ERP_MODULES.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = ERP_MODULES.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const target = ERP_MODULES[next];
    setSelectedModuleId(target.id);
    document.getElementById(`${tabPrefix}-mod-${target.id}`)?.focus();
  };

  const handleRoute = (event) => {
    if (onNavigate) {
      event.preventDefault();
      onNavigate('/login');
    }
  };

  return (
    <div className="module-explorer">
      {/* Centered pill tabs */}
      <div className="pill-tabs" role="tablist" aria-label="Explore ERP modules">
        {ERP_MODULES.map((mod, index) => {
          const isActive = mod.id === activeModule.id;
          return (
            <button
              key={mod.id}
              id={`${tabPrefix}-mod-${mod.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`${tabPrefix}-mod-panel`}
              tabIndex={isActive ? 0 : -1}
              className={`pill-tab ${isActive ? 'pill-tab--active' : ''}`}
              onClick={() => setSelectedModuleId(mod.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {mod.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Rounded Alabaster-Ice Light Sheet Spotlight (mirrors video2 frame 3) */}
      <div
        id={`${tabPrefix}-mod-panel`}
        role="tabpanel"
        aria-labelledby={`${tabPrefix}-mod-${activeModule.id}`}
        className="feature-sheet"
        key={activeModule.id}
      >
        <div
          className="feature-sheet__visual"
          aria-label={`${activeModule.title} illustrative sample preview`}
        >
          <div className="mini-device">
            <div className="mini-device__bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>{activeModule.shortLabel} · Sample</span>
            </div>
            <div className="mini-card">
              <div className="mini-card__head">
                <span className="mini-card__label">{activeModule.previewMetric.label}</span>
                <span className="mini-card__tag">Sample</span>
              </div>
              <strong className="mini-card__value tabular">{activeModule.previewMetric.value}</strong>
              <span className="mini-card__note">{activeModule.previewMetric.note}</span>
              <ul className="mini-card__rows">
                {activeModule.previewRows.map((row) => (
                  <li key={row.left} className="mini-card__row">
                    <span>{row.left}</span>
                    <span className={`ws-status ws-status--${row.tone}`}>{row.right}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <span className="feature-sheet__caption">
            <strong>Illustrative data</strong> · matches documented ERP rules
          </span>
        </div>

        <div className="feature-sheet__copy">
          <div className="feature-sheet__icon" aria-hidden="true">
            <ActiveIcon width={20} height={20} />
          </div>
          <h3 className="feature-sheet__title">{activeModule.title}</h3>
          <p className="feature-sheet__summary">{activeModule.summary}</p>

          <ul className="feature-sheet__bullets">
            {activeModule.highlights.map((item) => (
              <li key={item}>
                <IconSparkDiamond width={12} height={12} />
                <span>{item}</span>
              </li>
            ))}
            <li>
              <IconSparkDiamond width={12} height={12} />
              <span>Role-aware access</span>
            </li>
          </ul>

          <p className="feature-sheet__rule">{activeModule.rule}</p>

          <a href="/login" onClick={handleRoute} className="feature-sheet__link">
            <span>Sign in to access</span>
            <IconArrowUpRight width={16} height={16} />
          </a>
        </div>
      </div>

      {/* Full scannable 10-module catalog index below */}
      <div className="module-index">
        <div className="module-index__head">
          <h3 className="module-index__title">Complete MVP module index</h3>
          <div className="filter-group" role="group" aria-label="Filter module index by area">
            {MODULE_FILTERS.map((filter) => {
              const active = categoryFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={active}
                  className={`filter-chip ${active ? 'filter-chip--active' : ''}`}
                  onClick={() => setCategoryFilter(filter.id)}
                >
                  <span>{filter.label}</span>
                  <span className="filter-chip__count tabular">{filter.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="module-grid">
          {filteredModules.map((mod) => {
            const Icon = MODULE_ICONS[mod.icon] || IconDashboard;
            const isSelected = mod.id === activeModule.id;
            return (
              <article
                key={mod.id}
                className={`module-card has-spotlight ${isSelected ? 'module-card--selected' : ''}`}
              >
                <div className="module-card__top">
                  <span className="module-card__icon" aria-hidden="true">
                    <Icon width={18} height={18} />
                  </span>
                  <button
                    type="button"
                    className="module-card__inspect"
                    onClick={() => {
                      setSelectedModuleId(mod.id);
                      document.getElementById(`${tabPrefix}-mod-${mod.id}`)?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                      });
                    }}
                  >
                    Preview
                  </button>
                </div>
                <h4 className="module-card__title">{mod.title}</h4>
                <p className="module-card__summary">{mod.summary}</p>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
