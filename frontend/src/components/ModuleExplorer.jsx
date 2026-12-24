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
import shotDashboard from '../assets/product-dashboard.webp';
import shotInvoices from '../assets/product-invoices.webp';
import shotInventory from '../assets/product-inventory.webp';
import shotSettings from '../assets/product-settings.webp';

// Modules that have a real screen in the product. Others keep the compact illustrative card.
const MODULE_SHOTS = {
  dashboard: { src: shotDashboard, alt: 'Bizora dashboard with sample figures' },
  sales: { src: shotInvoices, alt: 'Bizora invoices screen with sample figures' },
  inventory: { src: shotInventory, alt: 'Bizora inventory screen with sample stock' },
  products: { src: shotInventory, alt: 'Bizora products and stock screen with sample data' },
  reports: { src: shotDashboard, alt: 'Bizora reports built from sample records' },
  settings: { src: shotSettings, alt: 'Bizora settings screen with sample business profile' },
};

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
  // Nothing is selected until the visitor chooses a module.
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const tabPrefix = useId();

  const activeModule = ERP_MODULES.find((item) => item.id === selectedModuleId) || null;
  const ActiveIcon = (activeModule && MODULE_ICONS[activeModule.icon]) || IconDashboard;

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
    const target = ERP_MODULES[selectedModuleId ? next : index];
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
          const isActive = mod.id === selectedModuleId;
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

      {activeModule ? (
        <div
          id={`${tabPrefix}-mod-panel`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-mod-${activeModule.id}`}
          className="feature-sheet"
          key={activeModule.id}
        >
          <div
            className="feature-sheet__visual"
            aria-label={`${activeModule.title} sample preview`}
          >
            {MODULE_SHOTS[activeModule.id] ? (
              <figure className="shot-frame">
                <div className="shot-frame__bar" aria-hidden="true"><i /><i /><i /><span>Bizora · sample workspace</span></div>
                <img src={MODULE_SHOTS[activeModule.id].src} alt={MODULE_SHOTS[activeModule.id].alt} loading="lazy" decoding="async" width="1280" height="800" />
              </figure>
            ) : (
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
            )}
            <span className="feature-sheet__caption">
              <strong>Sample data</strong> from a demo workspace, not live records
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
      ) : (
        <div id={`${tabPrefix}-mod-panel`} role="tabpanel" className="feature-sheet feature-sheet--empty">
          <div className="feature-sheet__copy">
            <div className="feature-sheet__icon" aria-hidden="true"><IconSparkDiamond width={20} height={20} /></div>
            <h3 className="feature-sheet__title">Choose a module</h3>
            <p className="feature-sheet__summary">Pick any module above or in the index below to see a sample preview and what it does.</p>
          </div>
        </div>
      )}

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
            const isSelected = mod.id === selectedModuleId;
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
