import React, { useEffect, useMemo, useState } from 'react';
import { BrandMark } from '../../components/Icons';
import GlideSelect from '../../components/GlideSelect';
import { DashIcon, ModuleIcon } from '../components/IconsDash';
import { ActionModals } from '../components/ActionModals';
import { DashboardOverview } from './DashboardOverview';
import { ModulesView } from './ModulesView';
import { LiveTeamPanel } from '../../pages/LiveTeamPanel';
import { useAuth } from '../../context/AuthContext';
import { workspaceApi } from '../../lib/workspaceApi';
import { ALL_MODULES, INITIAL_DATASETS, ROLE_LABEL, ROLE_MODULES } from '../data/demoData';
import { getInitials } from '../utils/format';
import type {
  Business,
  BusinessDataset,
  BusinessId,
  DateRangeKey,
  ModuleId,
  QuickActionKind,
  RoleKey,
  UserSession,
} from '../types';

interface AuthProfile {
  user: { id: string; name: string; email: string };
  memberships: { id: string; businessId: string; businessName: string; city: string; role: string; status: string }[];
  activeMembership: {
    id: string;
    businessId: string;
    role: string;
    status: string;
    business: { id: string; name: string; city: string };
  } | null;
}

interface Props {
  initialSession?: UserSession | null;
  authProfile?: AuthProfile | null;
  onNavigate: (path: string) => void;
  aiSlot?: React.ReactNode; // Reserved future AI assistant extension point (no fake button rendered)
}

const DEFAULT_SESSION: UserSession = {
  name: 'Ananya Mehta',
  email: 'owner@demo.local',
  role: 'owner',
  roleLabel: 'Business Owner',
  businessId: 'aarav',
  businessIds: ['aarav', 'mehta'],
};

const GROUPS: { key: 'workspace' | 'sales' | 'operations' | 'finance' | 'admin'; label: string }[] = [
  { key: 'workspace', label: 'Workspace' },
  { key: 'sales', label: 'Sales' },
  { key: 'operations', label: 'Operations' },
  { key: 'finance', label: 'Finance' },
  { key: 'admin', label: 'Administration' },
];

export function DashboardApp({ initialSession, authProfile = null, onNavigate, aiSlot = null }: Props) {
  const { switchBusiness: authSwitchBusiness, signOut: authSignOut } = useAuth();
  const [session, setSession] = useState<UserSession>(initialSession || DEFAULT_SESSION);
  const [datasets, setDatasets] = useState<Record<BusinessId, BusinessDataset>>(INITIAL_DATASETS);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeKey>('month');
  const [customStart, setCustomStart] = useState('2026-12-01');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [actionModal, setActionModal] = useState<QuickActionKind>(null);
  const [liveDataset, setLiveDataset] = useState<BusinessDataset | null>(null);
  const [apiError, setApiError] = useState<string>('');
  const [apiNotice, setApiNotice] = useState<string>('');

  const isLive = Boolean(authProfile);
  const demoKey: BusinessId = session.businessId === 'mehta' ? 'mehta' : 'aarav';
  const emptyLiveDataset: BusinessDataset = useMemo(
    () => ({
      business: {
        id: (authProfile?.activeMembership?.businessId || 'aarav') as BusinessId,
        name: authProfile?.activeMembership?.business?.name || 'My Business',
        city: authProfile?.activeMembership?.business?.city || '',
        currency: 'INR',
        gstin: '',
        invoicePrefix: 'INV-26',
        defaultTaxRate: 18,
        industry: 'Business Operations',
      },
      customers: [],
      suppliers: [],
      products: [],
      invoices: [],
      purchases: [],
      payments: [],
      expenses: [],
      team: [],
      alerts: [],
    }),
    [authProfile]
  );

  const dataset = isLive ? liveDataset || emptyLiveDataset : datasets[demoKey];
  const allowedModules = ROLE_MODULES[session.role];
  const unreadAlerts = dataset.alerts.filter((a) => a.unread).length;
  const lowStockBadge = dataset.products.filter((p) => p.stock <= p.threshold).length;

  const refreshLive = React.useCallback(async (silent = false) => {
    if (!isLive) return;
    if (!silent) setLoading(true);
    try {
      const data = await workspaceApi.load();
      setLiveDataset(data);
      setApiError('');
    } catch (err: any) {
      setApiError(err?.message || 'Could not load workspace data from server.');
    } finally {
      setLoading(false);
    }
  }, [isLive]);

  useEffect(() => {
    document.title = `${dataset.business.name} — Bizora`;
  }, [dataset.business.name]);

  useEffect(() => {
    if (!isLive) {
      const timer = window.setTimeout(() => setLoading(false), 240);
      return () => window.clearTimeout(timer);
    }
    refreshLive(false);
    const onFocus = () => refreshLive(true);
    const interval = window.setInterval(() => refreshLive(true), 15000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [isLive, session.businessId, refreshLive]);

  const runLiveAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    setApiError('');
    setApiNotice('');
    try {
      await fn();
      await refreshLive(true);
      setApiNotice(successMsg);
      window.setTimeout(() => setApiNotice(''), 2500);
    } catch (err: any) {
      setApiError(err?.message || 'Action failed on server.');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAlertsOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
        setActionModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const visibleModules = useMemo(
    () => ALL_MODULES.filter((m) => allowedModules.includes(m.id)),
    [allowedModules]
  );

  const activeTitle = ALL_MODULES.find((m) => m.id === activeModule)?.label || 'Dashboard';

  const mutate = (fn: (ds: BusinessDataset) => BusinessDataset) => {
    setDatasets((prev) => ({ ...prev, [demoKey]: fn(prev[demoKey]) }));
  };

  const switchBusiness = (id: string) => {
    if (id === session.businessId) return;
    if (authProfile) {
      authSwitchBusiness(id);
      return;
    }
    setLoading(true);
    setSession((s) => ({ ...s, businessId: id as BusinessId }));
    setActiveModule('dashboard');
  };

  const switchDemoRole = (nextRole: RoleKey) => {
    setSession((s) => ({ ...s, role: nextRole, roleLabel: ROLE_LABEL[nextRole] }));
    if (!ROLE_MODULES[nextRole].includes(activeModule)) setActiveModule('dashboard');
    setProfileOpen(false);
  };

  const handleSelectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
  };

  return (
    <div className={`erp-shell ${collapsed ? 'erp-shell--collapsed' : ''}`}>
      {mobileOpen && <div className="erp-drawer-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      {/* Collapsible Left Sidebar */}
      <aside className={`erp-sidebar ${mobileOpen ? 'erp-sidebar--open' : ''}`} aria-label="Workspace navigation">
        <div className="erp-sidebar__head">
          <a
            href="/app"
            className="erp-brand"
            onClick={(e) => {
              e.preventDefault();
              handleSelectModule('dashboard');
            }}
          >
            <BrandMark />
            <div className="erp-brand__copy">
              <strong>Bizora</strong>
              <span>{dataset.business.name}</span>
            </div>
          </a>
          <button
            type="button"
            className="erp-icon-btn"
            onClick={() => (mobileOpen ? setMobileOpen(false) : setCollapsed((c) => !c))}
            aria-label={mobileOpen ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {mobileOpen ? DashIcon.x(17) : DashIcon.panelLeft(17)}
          </button>
        </div>

        <nav className="erp-nav">
          {GROUPS.map((g) => {
            const items = visibleModules.filter((m) => m.group === g.key);
            if (!items.length) return null;
            return (
              <div key={g.key} className="erp-nav-group">
                <span className="erp-nav-label">{g.label}</span>
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`erp-nav-item ${activeModule === item.id ? 'erp-nav-item--active' : ''}`}
                    aria-current={activeModule === item.id ? 'page' : undefined}
                    onClick={() => handleSelectModule(item.id)}
                    title={collapsed ? item.label : undefined}
                  >
                    <ModuleIcon id={item.id} size={17} />
                    <span className="erp-nav-text">{item.label}</span>
                    {item.id === 'inventory' && lowStockBadge > 0 && (
                      <span className="erp-nav-badge">{lowStockBadge}</span>
                    )}
                  </button>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="erp-sidebar__foot" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="erp-nav-item"
            style={{ padding: '7px 10px', fontSize: 12.5 }}
            onClick={() => onNavigate('/')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            <span className="erp-nav-text">Back to homepage</span>
          </button>
          <span className="erp-demo-chip">{isLive ? 'Live PostgreSQL' : 'Demo Data'} · {ROLE_LABEL[session.role]}</span>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="erp-main-wrap">
        <header className="erp-topbar">
          <div className="erp-topbar__left">
            <button
              type="button"
              className="erp-icon-btn erp-mobile-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              {DashIcon.menu(20)}
            </button>
            <div className="erp-breadcrumb">
              <span>{dataset.business.name}</span>
              <span>/</span>
              <strong>{activeTitle}</strong>
            </div>
            {/* Business selector shown ONLY when user belongs to multiple businesses */}
            {(authProfile ? authProfile.memberships.length > 1 : session.businessIds.length > 1) && (
              <GlideSelect
                ariaLabel="Switch business workspace"
                value={authProfile?.activeMembership?.businessId || session.businessId}
                options={
                  authProfile
                    ? authProfile.memberships.map((m) => ({
                        value: m.businessId,
                        label: m.businessName,
                        tag: m.role,
                      }))
                    : session.businessIds.map((id) => ({
                        value: id,
                        label: datasets[id].business.name,
                        tag: datasets[id].business.city,
                      }))
                }
                onChange={(val: string) => switchBusiness(val)}
                menuWidth={220}
                size="md"
              />
            )}
          </div>

          <div className="erp-topbar__right">
            <div className="erp-search">
              {DashIcon.search(15)}
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search records..."
                aria-label="Search workspace records"
              />
            </div>

            <GlideSelect
              ariaLabel="Date range"
              value={dateRange}
              options={[
                { value: 'today', label: 'Today', tag: '1d' },
                { value: 'week', label: 'Last 7 days', tag: '7d' },
                { value: 'month', label: 'This month', tag: 'MTD' },
                { value: 'quarter', label: 'This quarter', tag: 'QTD' },
                { value: 'custom', label: 'Custom', tag: 'Range' },
              ]}
              onChange={(val: string) => setDateRange(val as DateRangeKey)}
              menuWidth={184}
              align="right"
              size="md"
            />

            {dateRange === 'custom' && (
              <input
                type="date"
                aria-label="Custom start date"
                className="erp-select"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
            )}

            {/* In-app Alerts */}
            <div className="erp-popover-anchor">
              <button
                type="button"
                className="erp-icon-btn erp-alert-btn"
                aria-label={`Alerts (${unreadAlerts} unread)`}
                onClick={() => {
                  setAlertsOpen((o) => !o);
                  setProfileOpen(false);
                }}
              >
                {DashIcon.bell(18)}
                {unreadAlerts > 0 && <span className="erp-alert-dot" aria-hidden="true" />}
              </button>
              {alertsOpen && (
                <div className="erp-popover" role="menu">
                  <div className="erp-popover__head">
                    <span>Alerts</span>
                    <button
                      type="button"
                      className="erp-btn erp-btn--sm"
                      onClick={() => mutate((ds) => ({ ...ds, alerts: ds.alerts.map((a) => ({ ...a, unread: false })) }))}
                    >
                      Mark read
                    </button>
                  </div>
                  {dataset.alerts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="erp-alert-item"
                      onClick={() => {
                        handleSelectModule(a.module);
                        setAlertsOpen(false);
                      }}
                    >
                      <strong>{a.title}</strong>
                      <span>{a.detail} · {a.time}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="erp-popover-anchor">
              <button
                type="button"
                className="erp-avatar-btn"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setAlertsOpen(false);
                }}
                aria-label="Account menu"
              >
                <span className="erp-avatar">{getInitials(session.name)}</span>
                <span className="erp-avatar-name">{session.name.split(' ')[0]}</span>
                {DashIcon.chevronDown(14)}
              </button>
              {profileOpen && (
                <div className="erp-popover erp-popover--sm" role="menu">
                  <div style={{ padding: '6px 10px 8px', borderBottom: '1px solid #e2e8f0', marginBottom: 4 }}>
                    <strong style={{ display: 'block', fontSize: 13 }}>{session.name}</strong>
                    <span style={{ fontSize: 12, color: '#64748b' }}>{session.email}</span>
                  </div>
                  {!authProfile && (
                    <>
                      <div style={{ padding: '4px 10px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                        Preview role
                      </div>
                      {(['owner', 'manager', 'sales', 'purchasing'] as RoleKey[]).map((rk) => (
                        <button key={rk} type="button" className="erp-menu-btn" onClick={() => switchDemoRole(rk)}>
                          {session.role === rk ? DashIcon.check(14) : <span style={{ width: 14 }} />}
                          {ROLE_LABEL[rk]}
                        </button>
                      ))}
                    </>
                  )}
                  <div style={{ borderTop: '1px solid #e2e8f0', marginTop: 6, paddingTop: 6 }}>
                    <button
                      type="button"
                      className="erp-menu-btn"
                      onClick={() => {
                        setProfileOpen(false);
                        onNavigate('/');
                      }}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                        <polyline points="9 22 9 12 15 12 15 22" />
                      </svg>
                      Go to homepage
                    </button>
                    <button
                      type="button"
                      className="erp-menu-btn erp-menu-btn--danger"
                      onClick={async () => {
                        if (authProfile) await authSignOut();
                        onNavigate('/login');
                      }}
                    >
                      {DashIcon.logout(15)}
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="erp-content" key={`${session.businessId}-${activeModule}`}>
          {apiNotice && (
            <div className="erp-card" role="status" style={{ background: '#f0fdfa', borderColor: '#99f6e4', fontSize: 13, color: '#0f766e', padding: '10px 14px' }}>
              {apiNotice}
            </div>
          )}
          {apiError && (
            <div className="erp-card" role="alert" style={{ background: '#fef2f2', borderColor: '#fecaca', fontSize: 13, color: '#b91c1c', padding: '10px 14px' }}>
              {apiError}
            </div>
          )}
          {activeModule === 'team' && authProfile ? (
            <LiveTeamPanel
              currentUserId={authProfile.user.id}
              currentRole={authProfile.activeMembership?.role || 'SALES'}
            />
          ) : activeModule === 'dashboard' ? (
            <DashboardOverview
              dataset={dataset}
              session={session}
              dateRange={dateRange}
              customStart={customStart}
              loading={loading}
              onNavigateModule={handleSelectModule}
              onOpenAction={(k) => setActionModal(k)}
              onResetFilters={() => setDateRange('month')}
              onQuickPayInvoice={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.payInvoice(id), 'Payment recorded.');
                return mutate((ds) => {
                  const target = ds.invoices.find((i) => i.id === id);
                  if (!target) return ds;
                  const remaining = Math.max(0, target.total - target.paidAmount);
                  return {
                    ...ds,
                    invoices: ds.invoices.map((i) => (i.id === id ? { ...i, paidAmount: i.total, status: 'Paid' } : i)),
                    payments: [{ id: `pay-${Date.now()}`, ref: `RCPT-${420 + ds.payments.length}`, date: '2026-12-22', partyName: target.customerName, type: 'Incoming', method: 'Bank Transfer', amount: remaining, allocation: target.number, status: 'Completed' }, ...ds.payments],
                  };
                });
              }}
            />
          ) : (
            <ModulesView
              module={activeModule}
              dataset={dataset}
              role={session.role}
              globalSearch={search}
              onOpenAction={(k) => setActionModal(k)}
              onIssueInvoice={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.issueInvoice(id), 'Invoice issued and stock updated.');
                return mutate((ds) => ({ ...ds, invoices: ds.invoices.map((i) => (i.id === id ? { ...i, status: 'Unpaid' } : i)) }));
              }}
              onReceivePurchase={(id, mode) => {
                if (isLive) return runLiveAction(() => workspaceApi.receivePurchase(id, mode), `Purchase ${mode === 'full' ? 'fully' : 'partially'} received.`);
                return mutate((ds) => ({ ...ds, purchases: ds.purchases.map((p) => p.id !== id ? p : mode === 'full' ? { ...p, receivedQty: p.orderedQty, status: 'Received' } : { ...p, receivedQty: Math.min(p.orderedQty, Math.ceil(p.orderedQty / 2)), status: 'Partial' }) }));
              }}
              onPostExpense={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.postExpense(id), 'Expense posted.');
                return mutate((ds) => ({ ...ds, expenses: ds.expenses.map((e) => (e.id === id ? { ...e, status: 'Posted' } : e)) }));
              }}
              onReversePayment={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.reversePayment(id), 'Payment reversed.');
                return mutate((ds) => ({ ...ds, payments: ds.payments.map((p) => (p.id === id ? { ...p, status: 'Reversed' } : p)) }));
              }}
              onToggleMemberStatus={(id) =>
                mutate((ds) => ({ ...ds, team: ds.team.map((m) => (m.id === id ? { ...m, status: m.status === 'Suspended' ? 'Active' : 'Suspended' } : m)) }))
              }
              onQuickPayInvoice={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.payInvoice(id), 'Invoice marked paid.');
                return mutate((ds) => {
                  const target = ds.invoices.find((i) => i.id === id);
                  if (!target) return ds;
                  const remaining = Math.max(0, target.total - target.paidAmount);
                  return {
                    ...ds,
                    invoices: ds.invoices.map((i) => (i.id === id ? { ...i, paidAmount: i.total, status: 'Paid' } : i)),
                    payments: [{ id: `pay-${Date.now()}`, ref: `RCPT-${420 + ds.payments.length}`, date: '2026-12-22', partyName: target.customerName, type: 'Incoming', method: 'Bank Transfer', amount: remaining, allocation: target.number, status: 'Completed' }, ...ds.payments],
                  };
                });
              }}
              onAdjustStock={(id, delta) => {
                if (isLive) return runLiveAction(() => workspaceApi.adjustStock(id, delta, 'Quick stock adjustment'), 'Stock updated.');
                return mutate((ds) => ({ ...ds, products: ds.products.map((p) => (p.id === id ? { ...p, stock: Math.max(0, p.stock + delta) } : p)) }));
              }}
              onUpdateBusiness={(patch: Partial<Business>) => {
                if (isLive) return runLiveAction(() => workspaceApi.updateBusiness(patch), 'Business settings saved to PostgreSQL.');
                return mutate((ds) => ({ ...ds, business: { ...ds.business, ...patch } }));
              }}
              onAddMasterData={(kind, value) => {
                if (isLive) return runLiveAction(() => workspaceApi.addMasterData(kind, value), `${kind === 'CATEGORY' ? 'Category' : 'Unit'} saved to PostgreSQL.`);
              }}
              onDeleteMasterData={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.deleteMasterData(id), 'Item removed from PostgreSQL.');
              }}
            />
          )}
        </main>
      </div>

      {/* Reserved extension slot for future AI assistant */}
      {aiSlot}

      <ActionModals
        kind={actionModal}
        dataset={dataset}
        onClose={() => setActionModal(null)}
        onAddInvoice={(inv) => {
          if (isLive) {
            const it = inv.items[0];
            return runLiveAction(
              () => workspaceApi.createInvoice({ customerId: inv.customerId, productId: it.productId, qty: it.qty, status: inv.status === 'Paid' ? 'Paid' : inv.status === 'Draft' ? 'Draft' : 'Unpaid' }),
              'Invoice saved to PostgreSQL.'
            );
          }
          return mutate((ds) => ({ ...ds, invoices: [inv, ...ds.invoices] }));
        }}
        onAddCustomer={(c) => {
          if (isLive) return runLiveAction(() => workspaceApi.createCustomer({ name: c.name, contact: c.contact, phone: c.phone, email: c.email, city: c.city, creditLimit: c.creditLimit }), 'Customer saved to PostgreSQL.');
          return mutate((ds) => ({ ...ds, customers: [c, ...ds.customers] }));
        }}
        onAddProduct={(p) => {
          if (isLive) return runLiveAction(() => workspaceApi.createProduct({ sku: p.sku, name: p.name, category: p.category, unit: p.unit, unitPrice: p.unitPrice, costPrice: p.costPrice, taxRate: p.taxRate, stock: p.stock, threshold: p.threshold, imageUrl: p.imageUrl, qrCode: p.qrCode }), 'Product saved to PostgreSQL.');
          return mutate((ds) => ({ ...ds, products: [p, ...ds.products] }));
        }}
        onAddPurchase={(po) => {
          if (isLive) return runLiveAction(() => workspaceApi.createPurchase({ supplierId: po.supplierId, orderedQty: po.orderedQty, total: po.total, summary: po.summary }), 'Purchase order saved to PostgreSQL.');
          return mutate((ds) => ({ ...ds, purchases: [po, ...ds.purchases] }));
        }}
        onAddPayment={(pay) => {
          if (isLive) return runLiveAction(() => workspaceApi.createPayment({ partyName: pay.partyName, type: pay.type, method: pay.method, amount: pay.amount, allocation: pay.allocation }), 'Payment saved to PostgreSQL.');
          return mutate((ds) => ({ ...ds, payments: [pay, ...ds.payments] }));
        }}
        onAddExpense={(exp) => {
          if (isLive) return runLiveAction(() => workspaceApi.createExpense({ category: exp.category, vendor: exp.vendor, note: exp.note, amount: exp.amount, status: exp.status }), 'Expense saved to PostgreSQL.');
          return mutate((ds) => ({ ...ds, expenses: [exp, ...ds.expenses] }));
        }}
        onAddTeamMember={(m) => mutate((ds) => ({ ...ds, team: [...ds.team, m] }))}
      />
    </div>
  );
}
