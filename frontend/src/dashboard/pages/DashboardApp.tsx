import React, { useEffect, useMemo, useState } from 'react';
import { BrandMark } from '../../components/Icons';
import GlideSelect from '../../components/GlideSelect';
import { DashIcon, ModuleIcon } from '../components/IconsDash';
import { ActionModals } from '../components/ActionModals';
import { DashboardOverview } from './DashboardOverview';
import { ModulesView } from './ModulesView';
import { PayrollView } from './PayrollView';
import { WarehousesView } from './WarehousesView';
import { AccountingView } from './AccountingView';
import { LiveTeamPanel } from '../../pages/LiveTeamPanel';
import { ActivityPanel } from './ActivityPanel';
import { AssistantView } from './AssistantView';
import { SetupView } from './SetupView';
import { DevicesView } from './DevicesView';
import { AssistantDock, AssistantProvider } from '../components/Assistant';
import { Dialog } from '../components/ViewKit';
import { useBarcodeListener, useDevices } from '../utils/devices';
import { ImportView } from './ImportView';
import { AlertsView } from './AlertsView';
import { GstView } from './GstView';
import { ScannerView } from './ScannerView';
import { GroupView } from './GroupView';
import { InstallPwaButton } from '../../components/PwaControls';
import { useAuth } from '../../context/AuthContext';
import { workspaceApi } from '../../lib/workspaceApi';
import { ALL_MODULES, INITIAL_DATASETS, ROLE_LABEL, ROLE_MODULES } from '../data/demoData';
import { getInitials } from '../utils/format';
import { exportModuleData } from '../utils/exportDataset';
import type {
  Business,
  BusinessDataset,
  BusinessId,
  Customer,
  DateRangeKey,
  ModuleId,
  QuickActionKind,
  RoleKey,
  UserSession,
} from '../types';

// Server-side CSV report for each live module that has a matching backend report.
/** Calendar date on this device as YYYY-MM-DD; pass 1 for the first of the month. */
const localDate = (day?: number) => { const d = new Date(); if (day) d.setDate(day); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// Screens with their own period controls, or none, so the shared date bar is hidden.
const NO_DATE_BAR: ModuleId[] = ['settings', 'team', 'payroll', 'warehouses', 'accounting', 'activity', 'assistant', 'scanner', 'gst', 'alerts', 'imports', 'integrations', 'devices'];

const LIVE_REPORT_KIND: Partial<Record<ModuleId, string>> = {
  invoices: 'sales',
  purchases: 'purchases',
  inventory: 'inventory',
  products: 'inventory',
  customers: 'receivables',
  suppliers: 'payables',
  expenses: 'expenses',
  payments: 'payments',
};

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

// Read state for alerts is kept per business in this browser, so "Mark read" survives a reload.
const alertReadKey = (businessId?: string) => `bizora_alerts_read_${businessId || 'default'}`;
function readAlertIds(businessId?: string): Set<string> {
  try { return new Set<string>(JSON.parse(localStorage.getItem(alertReadKey(businessId)) || '[]')); } catch { return new Set(); }
}
function rememberAlertsRead(businessId: string | undefined, ids: string[]) {
  try {
    const all = new Set([...readAlertIds(businessId), ...ids]);
    localStorage.setItem(alertReadKey(businessId), JSON.stringify([...all].slice(-200)));
  } catch { /* storage may be unavailable; the flags still clear for this session */ }
}

export function DashboardApp({ initialSession, authProfile = null, onNavigate, aiSlot = null }: Props) {
  const { switchBusiness: authSwitchBusiness, signOut: authSignOut } = useAuth();
  const [session, setSession] = useState<UserSession>(initialSession || DEFAULT_SESSION);
  const [datasets, setDatasets] = useState<Record<BusinessId, BusinessDataset>>(INITIAL_DATASETS);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeKey>('month');
  const [customStart, setCustomStart] = useState(() => localDate(1));
  const [customEnd, setCustomEnd] = useState(() => localDate());
  const [draftFrom, setDraftFrom] = useState(() => localDate(1));
  const [draftTo, setDraftTo] = useState(() => localDate());
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [actionModal, setActionModal] = useState<QuickActionKind>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [liveDataset, setLiveDataset] = useState<BusinessDataset | null>(null);
  const [apiError, setApiError] = useState<string>('');
  const [apiNotice, setApiNotice] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('bizora_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('bizora_theme', theme);
    } catch {}
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const friendlyError = (err: any, fallback = 'Something went wrong. Please try again or contact your administrator.') => {
    const raw = String(err?.message || '');
    if (!raw || /prisma|postgres|sql|p\d{4}|firebase|econn|network|fetch failed|500/i.test(raw)) {
      return fallback;
    }
    return raw;
  };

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
  const lowStockBadge = dataset.products.filter((p) => p.active !== false && p.stock <= p.threshold).length;

  const dateBounds = useMemo(() => {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (dateRange === 'today') return { from: fmt(today), to: fmt(today) };
    if (dateRange === 'week') {
      const start = new Date(today.getTime() - 6 * 86400000);
      return { from: fmt(start), to: fmt(today) };
    }
    if (dateRange === 'month') {
      const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
      return { from: fmt(start), to: fmt(today) };
    }
    if (dateRange === 'quarter') {
      const qMonth = Math.floor(today.getUTCMonth() / 3) * 3;
      const start = new Date(Date.UTC(today.getUTCFullYear(), qMonth, 1));
      return { from: fmt(start), to: fmt(today) };
    }
    return { from: customStart || undefined, to: customEnd || undefined };
  }, [dateRange, customStart, customEnd]);

  useEffect(() => {
    if (dateBounds.from) setDraftFrom(dateBounds.from);
    if (dateBounds.to) setDraftTo(dateBounds.to);
  }, [dateBounds.from, dateBounds.to]);

  const refreshLive = React.useCallback(async (silent = false) => {
    if (!isLive) return;
    if (!silent) setLoading(true);
    try {
      const data = await workspaceApi.load(dateBounds);
      // Alerts come back unread from the server; re-apply the ones this user already marked as read.
      const readIds = readAlertIds(data.business?.id);
      data.alerts = (data.alerts || []).map((a: any) => ({ ...a, unread: a.unread && !readIds.has(a.id) }));
      setLiveDataset(data);
      setApiError('');
    } catch (err: any) {
      setApiError(friendlyError(err, 'Unable to load workspace right now. Please refresh or contact your administrator.'));
    } finally {
      setLoading(false);
    }
  }, [isLive, dateBounds]);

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
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setApiError('You are offline. Financial postings and inventory updates require an internet connection — please reconnect and try again.');
      return;
    }
    try {
      await fn();
      await refreshLive(true);
      setApiNotice(successMsg);
      window.setTimeout(() => setApiNotice(''), 2500);
    } catch (err: any) {
      setApiError(friendlyError(err, 'Could not complete this action. Please try again or contact your administrator.'));
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAlertsOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
        setActionModal(null);
        setEditingCustomer(null);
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

  const canOpenModule = (m: string) => m !== 'assistant' && allowedModules.includes(m as ModuleId);
  const [payFor, setPayFor] = useState<string | null>(null);
  const [scanned, setScanned] = useState<string | null>(null);
  const clearScanned = React.useCallback(() => setScanned(null), []);
  const devices = useDevices();
  // The Devices screen runs its own scanner test.
  useBarcodeListener(isLive && devices.scanner && activeModule !== 'devices' && allowedModules.includes('scanner'), (code) => {
    setScanned(code);
    setActiveModule('scanner');
  });

  // Automatic sending: the server decides whether it is switched on and whether a run is due.
  useEffect(() => {
    if (!isLive || !['owner', 'manager'].includes(session.role)) return undefined;
    const tick = () => { workspaceApi.alertTick().catch(() => {}); };
    const first = window.setTimeout(tick, 20_000);
    const timer = window.setInterval(tick, 10 * 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [isLive, session.role, session.businessId]);

  const handleSelectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
  };

  return (
    <AssistantProvider key={session.businessId} isLive={isLive} role={session.role} businessId={session.businessId}>
    <div className={`erp-shell ${collapsed ? 'erp-shell--collapsed' : ''} ${theme === 'dark' ? 'erp-shell--dark' : ''}`} data-theme={theme}>
      <a href="#erp-main" className="erp-skip-link">Skip to main content</a>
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
            {dataset.business.logoUrl ? (
              <img
                src={dataset.business.logoUrl}
                alt={`${dataset.business.name} logo`}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 9,
                  objectFit: 'contain',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  padding: 3,
                  flexShrink: 0,
                }}
              />
            ) : (
              <BrandMark />
            )}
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
          <InstallPwaButton dark={theme === 'dark'} />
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
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="date"
                  aria-label="Custom start date"
                  className="erp-select"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
                <span style={{ fontSize: 12, color: '#64748b' }}>to</span>
                <input
                  type="date"
                  aria-label="Custom end date"
                  className="erp-select"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
              </div>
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
                      onClick={() => { rememberAlertsRead(dataset.business?.id, dataset.alerts.map((a) => a.id)); mutate((ds) => ({ ...ds, alerts: ds.alerts.map((a) => ({ ...a, unread: false })) })); }}
                    >
                      Mark read
                    </button>
                  </div>
                  {dataset.alerts.map((a) => (
                    <div key={a.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, borderBottom: '1px solid #f1f5f9', paddingBottom: 6, marginBottom: 4 }}>
                      <button
                        type="button"
                        className="erp-alert-item"
                        style={{ padding: '4px 6px' }}
                        onClick={() => {
                          handleSelectModule(a.module);
                          setAlertsOpen(false);
                        }}
                      >
                        <strong>{a.title}</strong>
                        <span>{a.detail} · {a.time}</span>
                      </button>
                      {(a.id === 'al-out' || a.id === 'al-low') && session.role !== 'sales' && (
                        <button
                          type="button"
                          className="erp-btn erp-btn--sm erp-btn--primary"
                          style={{ alignSelf: 'flex-start', marginLeft: 6, height: 26, fontSize: 11.5, padding: '0 10px' }}
                          onClick={() => {
                            setAlertsOpen(false);
                            setActionModal('purchase');
                          }}
                        >
                          {DashIcon.plus(12)} Create PO
                        </button>
                      )}
                    </div>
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

        <main id="erp-main" tabIndex={-1} className={`erp-content ${isLive && activeModule !== 'assistant' ? 'erp-content--docked' : ''}`} key={`${session.businessId}-${activeModule}`}>
          {!NO_DATE_BAR.includes(activeModule) && (
            <form
              className="erp-card erp-date-bar"
              aria-label="Filter by date range"
              onSubmit={(e) => {
                e.preventDefault();
                setCustomStart(draftFrom);
                setCustomEnd(draftTo);
                setDateRange('custom');
              }}
            >
              <div className="erp-date-bar__controls">
                <span style={{ display: 'inline-flex', alignItems: 'center', color: '#0d9488' }}>
                  {DashIcon.calendar(16)}
                </span>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#475569' }}>
                  From
                  <input
                    type="date"
                    aria-label="From date"
                    className="erp-input"
                    style={{ height: 34, fontSize: 12.5, width: 'auto' }}
                    value={draftFrom}
                    onChange={(e) => setDraftFrom(e.target.value)}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#475569' }}>
                  To
                  <input
                    type="date"
                    aria-label="To date"
                    className="erp-input"
                    style={{ height: 34, fontSize: 12.5, width: 'auto' }}
                    value={draftTo}
                    onChange={(e) => setDraftTo(e.target.value)}
                  />
                </label>
                <button type="submit" className="erp-btn erp-btn--primary erp-btn--sm" style={{ height: 34, padding: '0 14px' }}>
                  Apply
                </button>
                {dateRange === 'custom' && (
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    style={{ height: 34 }}
                    onClick={() => setDateRange('month')}
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="erp-date-bar__exports">
                <span style={{ fontSize: 12, color: '#64748b', marginRight: 4 }}>
                  Showing <strong style={{ color: '#0f172a' }}>{dateBounds.from || 'Start'}</strong> →{' '}
                  <strong style={{ color: '#0f172a' }}>{dateBounds.to || 'Today'}</strong>
                </span>
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 32, padding: '0 10px' }}
                  onClick={() => {
                    const kind = LIVE_REPORT_KIND[activeModule];
                    if (isLive && kind) {
                      workspaceApi
                        .downloadReportCsv(kind, { from: dateBounds.from || undefined, to: dateBounds.to || undefined })
                        .catch((e: Error) => window.alert(`Could not export CSV: ${e.message}`));
                      return;
                    }
                    exportModuleData(activeModule, dataset, `${dateBounds.from || 'start'} to ${dateBounds.to || 'today'}`, 'csv');
                  }}
                  title={`Export ${activeTitle} as CSV for this period`}
                >
                  {DashIcon.download(13)} CSV
                </button>
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 32, padding: '0 10px' }}
                  onClick={() => exportModuleData(activeModule, dataset, `${dateBounds.from || 'start'} to ${dateBounds.to || 'today'}`, 'pdf')}
                  title={`Export ${activeTitle} as PDF for this period`}
                >
                  {DashIcon.printer(13)} PDF
                </button>
              </div>
            </form>
          )}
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
          {activeModule === 'accounting' ? (
            <AccountingView business={dataset.business} isLive={isLive} />
          ) : activeModule === 'warehouses' ? (
            <WarehousesView products={dataset.products} isLive={isLive} onStockChanged={() => refreshLive(true)} />
          ) : activeModule === 'payroll' ? (
            <PayrollView business={dataset.business} isLive={isLive} onExpensePosted={() => refreshLive(true)} />
          ) : activeModule === 'activity' ? (
            <ActivityPanel isLive={isLive} />
          ) : activeModule === 'assistant' ? (
            <AssistantView isLive={isLive} role={session.role} canOpen={canOpenModule} onOpenModule={handleSelectModule} />
          ) : activeModule === 'integrations' ? (
            <SetupView isLive={isLive} onOpenModule={handleSelectModule} onChanged={() => refreshLive(true)} />
          ) : activeModule === 'devices' ? (
            <DevicesView isLive={isLive} business={dataset.business} onOpenModule={handleSelectModule} />
          ) : activeModule === 'imports' ? (
            <ImportView isLive={isLive} onImported={() => refreshLive(true)} />
          ) : activeModule === 'alerts' ? (
            <AlertsView isLive={isLive} role={session.role} onOpenModule={handleSelectModule} />
          ) : activeModule === 'gst' ? (
            <GstView isLive={isLive} role={session.role} />
          ) : activeModule === 'scanner' ? (
            <ScannerView isLive={isLive} role={session.role} dataset={dataset} onChanged={() => refreshLive(true)} incoming={scanned} onIncomingUsed={clearScanned} onOpenModule={handleSelectModule} />
          ) : activeModule === 'group' ? (
            <GroupView isLive={isLive} from={dateBounds.from} to={dateBounds.to} onSwitch={switchBusiness} currentId={authProfile?.activeMembership?.businessId} />
          ) : activeModule === 'team' && authProfile ? (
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
                if (isLive) return setPayFor(id);
                return mutate((ds) => {
                  const target = ds.invoices.find((i) => i.id === id);
                  if (!target) return ds;
                  const remaining = Math.max(0, target.total - target.paidAmount);
                  return {
                    ...ds,
                    invoices: ds.invoices.map((i) => (i.id === id ? { ...i, paidAmount: i.total, status: 'Paid' } : i)),
                    payments: [{ id: `pay-${Date.now()}`, ref: `RCPT-${420 + ds.payments.length}`, date: localDate(), partyName: target.customerName, type: 'Incoming', method: 'Bank Transfer', amount: remaining, allocation: target.number, status: 'Completed' }, ...ds.payments],
                  };
                });
              }}
            />
          ) : (
            <ModulesView
              module={activeModule}
              dataset={dataset}
              role={session.role}
              isLive={isLive}
              theme={theme}
              onThemeChange={setTheme}
              globalSearch={search}
              onOpenAction={(k) => {
                setEditingCustomer(null);
                setActionModal(k);
              }}
              onEditCustomer={(c) => {
                setEditingCustomer(c);
                setActionModal('customer');
              }}
              onArchiveCustomer={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.archiveCustomer(id), 'Customer archived.');
                return mutate((ds) => ({ ...ds, customers: ds.customers.map((c) => (c.id === id ? { ...c, archived: true } : c)) }));
              }}
              onRestoreCustomer={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.restoreCustomer(id), 'Customer restored.');
                return mutate((ds) => ({ ...ds, customers: ds.customers.map((c) => (c.id === id ? { ...c, archived: false } : c)) }));
              }}
              onAddSupplier={(s) => {
                if (isLive) return runLiveAction(() => workspaceApi.createSupplier(s), 'Supplier saved successfully.');
                return mutate((ds) => ({
                  ...ds,
                  suppliers: [
                    { id: `sup-${Date.now()}`, name: s.name || '', contact: s.contact || '', phone: s.phone || '', email: s.email || '', address: s.address || '', city: s.city || '', gstin: s.gstin || '', notes: s.notes || '', paymentTerms: s.paymentTerms || 'Net 30', openingBalance: s.openingBalance ?? 0, archived: false },
                    ...ds.suppliers,
                  ],
                }));
              }}
              onUpdateSupplier={(id, patch) => {
                if (isLive) return runLiveAction(() => workspaceApi.updateSupplier(id, patch), 'Supplier updated.');
                return mutate((ds) => ({ ...ds, suppliers: ds.suppliers.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
              }}
              onArchiveSupplier={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.archiveSupplier(id), 'Supplier archived.');
                return mutate((ds) => ({ ...ds, suppliers: ds.suppliers.map((s) => (s.id === id ? { ...s, archived: true } : s)) }));
              }}
              onRestoreSupplier={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.restoreSupplier(id), 'Supplier restored.');
                return mutate((ds) => ({ ...ds, suppliers: ds.suppliers.map((s) => (s.id === id ? { ...s, archived: false } : s)) }));
              }}
              onIssueInvoice={(id, warehouseId) => {
                if (isLive) return runLiveAction(() => workspaceApi.issueInvoice(id, warehouseId), 'Invoice issued and stock updated.');
                return mutate((ds) => ({ ...ds, invoices: ds.invoices.map((i) => (i.id === id ? { ...i, status: 'Unpaid' } : i)) }));
              }}
              onCancelInvoice={(id, reason) => {
                if (isLive) return runLiveAction(() => workspaceApi.cancelInvoice(id, reason), 'Invoice cancelled and stock restored.');
                return mutate((ds) => ({ ...ds, invoices: ds.invoices.map((i) => (i.id === id ? { ...i, status: 'Cancelled', cancelReason: reason || 'Cancelled' } : i)) }));
              }}
              onDeleteDraftInvoice={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.deleteDraftInvoice(id), 'Draft invoice deleted.');
                return mutate((ds) => ({ ...ds, invoices: ds.invoices.filter((i) => i.id !== id) }));
              }}
              onReceivePurchase={(id, mode, warehouseId) => {
                if (isLive) return runLiveAction(() => workspaceApi.receivePurchase(id, mode, warehouseId ? { warehouseId } : {}), `Purchase ${mode === 'full' ? 'fully' : 'partially'} received.`);
                return mutate((ds) => ({ ...ds, purchases: ds.purchases.map((p) => p.id !== id ? p : mode === 'full' ? { ...p, receivedQty: p.orderedQty, status: 'Received' } : { ...p, receivedQty: Math.min(p.orderedQty, Math.ceil(p.orderedQty / 2)), status: 'Partial' }) }));
              }}
              onOrderPurchase={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.orderPurchase(id), 'Purchase order confirmed.');
                return mutate((ds) => ({ ...ds, purchases: ds.purchases.map((p) => (p.id === id ? { ...p, status: 'Ordered' } : p)) }));
              }}
              onCancelPurchase={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.cancelPurchase(id), 'Purchase order cancelled.');
                return mutate((ds) => ({ ...ds, purchases: ds.purchases.map((p) => (p.id === id ? { ...p, status: 'Cancelled' } : p)) }));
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
                if (isLive) return setPayFor(id);
                return mutate((ds) => {
                  const target = ds.invoices.find((i) => i.id === id);
                  if (!target) return ds;
                  const remaining = Math.max(0, target.total - target.paidAmount);
                  return {
                    ...ds,
                    invoices: ds.invoices.map((i) => (i.id === id ? { ...i, paidAmount: i.total, status: 'Paid' } : i)),
                    payments: [{ id: `pay-${Date.now()}`, ref: `RCPT-${420 + ds.payments.length}`, date: localDate(), partyName: target.customerName, type: 'Incoming', method: 'Bank Transfer', amount: remaining, allocation: target.number, status: 'Completed' }, ...ds.payments],
                  };
                });
              }}
              onAdjustStock={(id, delta, reason, type, warehouseId) => {
                if (isLive) {
                  return runLiveAction(
                    () => workspaceApi.adjustStock(id, delta, reason || 'Quick stock adjustment', type || 'MANUAL_ADJUSTMENT', warehouseId),
                    'Stock updated.'
                  );
                }
                return mutate((ds) => ({ ...ds, products: ds.products.map((p) => (p.id === id ? { ...p, stock: ds.business.allowNegativeStock ? p.stock + delta : Math.max(0, p.stock + delta) } : p)) }));
              }}
              onToggleProductActive={(id, active) => {
                if (isLive) {
                  return runLiveAction(
                    () => workspaceApi.updateProduct(id, { active }),
                    active ? 'Product activated.' : 'Product deactivated.'
                  );
                }
                return mutate((ds) => ({ ...ds, products: ds.products.map((p) => (p.id === id ? { ...p, active } : p)) }));
              }}
              onUpdateBusiness={async (patch: Partial<Business>) => {
                if (isLive) {
                  await workspaceApi.updateBusiness(patch);
                  await refreshLive(true);
                  setApiNotice('Settings saved successfully.');
                  window.setTimeout(() => setApiNotice(''), 2200);
                  return;
                }
                mutate((ds) => ({ ...ds, business: { ...ds.business, ...patch } }));
              }}
              onRefreshWorkspace={() => refreshLive(true)}
              onAddMasterData={(kind, value) => {
                if (isLive) return runLiveAction(() => workspaceApi.addMasterData(kind, value), 'Option added.');
              }}
              onDeleteMasterData={(id) => {
                if (isLive) return runLiveAction(() => workspaceApi.deleteMasterData(id), 'Option removed.');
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
        editingCustomer={editingCustomer}
        onClose={() => {
          setActionModal(null);
          setEditingCustomer(null);
        }}
        onAddInvoice={(inv) => {
          if (isLive) {
            const it = inv.items[0];
            return runLiveAction(
              () =>
                workspaceApi.createInvoice({
                  customerId: inv.customerId,
                  items: [{ productId: it.productId, qty: it.qty, unitPrice: it.unitPrice, discount: it.discount || 0, taxRate: it.taxRate }],
                  discount: inv.discount || 0,
                  dueDate: inv.dueDate,
                  notes: inv.notes,
                  status: inv.status === 'Paid' ? 'Paid' : inv.status === 'Draft' ? 'Draft' : 'Unpaid',
                }),
              'Invoice saved successfully.'
            );
          }
          return mutate((ds) => ({ ...ds, invoices: [inv, ...ds.invoices] }));
        }}
        onAddCustomer={(c) => {
          if (isLive) {
            return runLiveAction(
              () =>
                workspaceApi.createCustomer({
                  name: c.name,
                  contact: c.contact,
                  phone: c.phone,
                  email: c.email,
                  address: c.address,
                  city: c.city,
                  gstin: c.gstin,
                  notes: c.notes,
                  creditLimit: c.creditLimit,
                  openingBalance: c.openingBalance ?? 0,
                }),
              'Customer saved successfully.'
            );
          }
          return mutate((ds) => ({ ...ds, customers: [c, ...ds.customers] }));
        }}
        onUpdateCustomer={(id, patch) => {
          if (isLive) {
            return runLiveAction(() => workspaceApi.updateCustomer(id, patch), 'Customer updated.');
          }
          return mutate((ds) => ({
            ...ds,
            customers: ds.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          }));
        }}
        onAddProduct={(p) => {
          if (isLive) return runLiveAction(() => workspaceApi.createProduct({ sku: p.sku, name: p.name, category: p.category, unit: p.unit, unitPrice: p.unitPrice, costPrice: p.costPrice, taxRate: p.taxRate, stock: p.stock, threshold: p.threshold, warehouseId: (p as any).warehouseId, active: p.active ?? true, imageUrl: p.imageUrl, qrCode: p.qrCode }), 'Product saved successfully.');
          return mutate((ds) => ({ ...ds, products: [p, ...ds.products] }));
        }}
        onAddPurchase={(po) => {
          if (isLive) return runLiveAction(() => workspaceApi.createPurchase({ supplierId: po.supplierId, productId: po.productId, orderedQty: po.orderedQty, total: po.total, summary: po.summary }), 'Purchase order saved.');
          return mutate((ds) => ({ ...ds, purchases: [po, ...ds.purchases] }));
        }}
        onAddPayment={(pay) => {
          if (isLive) {
            return runLiveAction(
              () =>
                workspaceApi.createPayment({
                  partyName: pay.partyName,
                  type: pay.type,
                  method: pay.method,
                  amount: pay.amount,
                  allocation: pay.allocation,
                  reference: pay.reference,
                  notes: pay.notes,
                  invoiceId: pay.invoiceId,
                  purchaseId: pay.purchaseId,
                }),
              'Payment saved successfully.'
            );
          }
          return mutate((ds) => ({ ...ds, payments: [pay, ...ds.payments] }));
        }}
        onAddExpense={(exp) => {
          if (isLive) {
            return runLiveAction(
              () =>
                workspaceApi.createExpense({
                  date: exp.date,
                  category: exp.category,
                  vendor: exp.vendor,
                  method: exp.method || 'Bank Transfer',
                  reference: exp.reference,
                  note: exp.note,
                  attachmentUrl: exp.attachmentUrl,
                  amount: exp.amount,
                  status: exp.status,
                }),
              'Expense saved successfully.'
            );
          }
          return mutate((ds) => ({ ...ds, expenses: [exp, ...ds.expenses] }));
        }}
        onAddTeamMember={(m) => mutate((ds) => ({ ...ds, team: [...ds.team, m] }))}
      />
      {isLive && allowedModules.includes('assistant') && activeModule !== 'assistant' && (
        <AssistantDock module={activeModule} moduleLabel={activeTitle} role={session.role} canOpen={canOpenModule} onOpenModule={handleSelectModule} />
      )}
      {payFor && (
        <Dialog title={`Payment for ${dataset.invoices.find((i) => i.id === payFor)?.number || 'invoice'}`} onClose={() => setPayFor(null)}>
          <p className="x-hint">This records the full remaining balance as received. How was it paid?</p>
          <div className="pay-methods">
            {[...new Set(['UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other', ...(dataset.masterItems || []).filter((m) => m.kind === 'PAYMENT_METHOD').map((m) => m.value)])].map((m) => (
              <button key={m} type="button" className="erp-btn" onClick={() => { const id = payFor; setPayFor(null); runLiveAction(() => workspaceApi.payInvoice(id, m), `Payment recorded by ${m}.`); }}>{m}</button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
    </AssistantProvider>
  );
}
