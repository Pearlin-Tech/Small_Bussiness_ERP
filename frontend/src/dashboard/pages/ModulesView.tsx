import React, { useMemo, useState } from 'react';
import { DashIcon } from '../components/IconsDash';
import { RiseHeading, SplitStatusBar, StockRing, ExpenseBars, SalesAreaChart } from '../components/MotionPrimitives';
import { ScrollSection } from '../components/ScrollReveal';
import { ProductThumb, QrCodeSvg } from '../components/ProductVisual';
import { DangerZonePanel } from '../../pages/DangerZonePanel';
import { ALL_MODULES, ROLE_LABEL, ROLE_MODULES } from '../data/demoData';
import { downloadCSV, formatINR, formatShortDate, getInitials } from '../utils/format';
import type {
  Business,
  BusinessDataset,
  Invoice,
  ModuleId,
  QuickActionKind,
  RoleKey,
} from '../types';

interface Props {
  module: Exclude<ModuleId, 'dashboard'>;
  dataset: BusinessDataset;
  role: RoleKey;
  globalSearch: string;
  onOpenAction: (kind: QuickActionKind) => void;
  onIssueInvoice: (id: string) => void;
  onQuickPayInvoice?: (id: string) => void;
  onAdjustStock?: (id: string, delta: number) => void;
  onReceivePurchase: (id: string, mode: 'partial' | 'full') => void;
  onPostExpense: (id: string) => void;
  onReversePayment: (id: string) => void;
  onToggleMemberStatus: (id: string) => void;
  onUpdateBusiness: (patch: Partial<Business>) => void;
  onAddMasterData?: (kind: 'CATEGORY' | 'UNIT', value: string) => void;
  onDeleteMasterData?: (id: string) => void;
}

const badgeClass = (s: string) => {
  if (['Paid', 'Received', 'Completed', 'Posted', 'Active'].includes(s)) return 'erp-badge--ok';
  if (['Partial', 'Ordered', 'Invited'].includes(s)) return 'erp-badge--warn';
  if (['Unpaid', 'Reversed', 'Suspended', 'Out of stock'].includes(s)) return 'erp-badge--bad';
  return 'erp-badge--muted';
};

const stampClass = (s: string) => {
  if (s === 'Paid') return 'erp-paper__stamp--ok';
  if (s === 'Partial') return 'erp-paper__stamp--warn';
  if (s === 'Unpaid') return 'erp-paper__stamp--bad';
  return 'erp-paper__stamp--muted';
};

export function ModulesView({
  module,
  dataset,
  role,
  globalSearch,
  onOpenAction,
  onIssueInvoice,
  onQuickPayInvoice,
  onAdjustStock,
  onReceivePurchase,
  onPostExpense,
  onReversePayment,
  onToggleMemberStatus,
  onUpdateBusiness,
  onAddMasterData,
  onDeleteMasterData,
}: Props) {
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [reportTab, setReportTab] = useState<'sales' | 'purchases' | 'inventory' | 'receivables' | 'payables' | 'expenses'>('sales');
  const [printInv, setPrintInv] = useState<Invoice | null>(null);
  const [hoverInvId, setHoverInvId] = useState<string | null>(null);
  const [hoverCustId, setHoverCustId] = useState<string | null>(null);
  const [hoverProdId, setHoverProdId] = useState<string | null>(null);
  const [hoverPoId, setHoverPoId] = useState<string | null>(null);
  const [hoverPayId, setHoverPayId] = useState<string | null>(null);
  const [hoverExpId, setHoverExpId] = useState<string | null>(null);
  const [expCatFilter, setExpCatFilter] = useState<string>('All');

  const [bizNameDraft, setBizNameDraft] = useState(dataset.business.name);
  const [bizCityDraft, setBizCityDraft] = useState(dataset.business.city);
  const [bizGstinDraft, setBizGstinDraft] = useState(dataset.business.gstin || '');
  const [bizPrefixDraft, setBizPrefixDraft] = useState(dataset.business.invoicePrefix);
  const [bizTaxDraft, setBizTaxDraft] = useState(String(dataset.business.defaultTaxRate));
  const [poPrefixDraft, setPoPrefixDraft] = useState(dataset.business.poPrefix || 'PO-26');
  const [payTermsDraft, setPayTermsDraft] = useState(dataset.business.paymentTerms || 'Net 15');
  const [bizAddressDraft, setBizAddressDraft] = useState(dataset.business.address || '');
  const [bizPhoneDraft, setBizPhoneDraft] = useState(dataset.business.phone || '');
  const [newCat, setNewCat] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [bizSaved, setBizSaved] = useState(false);

  const masterCats = (dataset.masterItems || []).filter((m) => m.kind === 'CATEGORY');
  const masterUnits = (dataset.masterItems || []).filter((m) => m.kind === 'UNIT');
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'warning';
    onConfirm: () => void;
  } | null>(null);

  const q = globalSearch.trim().toLowerCase();
  const match = (s: string) => !q || s.toLowerCase().includes(q);

  const invoices = useMemo(
    () =>
      dataset.invoices.filter(
        (i) => (statusFilter === 'All' || i.status === statusFilter) && (match(i.number) || match(i.customerName))
      ),
    [dataset.invoices, statusFilter, q]
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(dataset.products.map((p) => p.category)))],
    [dataset.products]
  );

  const products = useMemo(
    () =>
      dataset.products.filter((p) => {
        if (!match(p.name) && !match(p.sku) && !match(p.category)) return false;
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        if (statusFilter === 'Low') return p.stock > 0 && p.stock <= p.threshold;
        if (statusFilter === 'Out') return p.stock === 0;
        if (statusFilter === 'OK') return p.stock > p.threshold;
        return true;
      }),
    [dataset.products, statusFilter, categoryFilter, q]
  );

  /* =====================================================================
   * 1. SALES & INVOICES — Split Pane + Live Paper Invoice Preview on Hover
   * ===================================================================== */
  if (module === 'invoices') {
    const totalBilled = dataset.invoices.filter((i) => i.status !== 'Draft').reduce((s, i) => s + i.total, 0);
    const totalPaid = dataset.invoices.filter((i) => i.status !== 'Draft').reduce((s, i) => s + i.paidAmount, 0);
    const totalDue = Math.max(0, totalBilled - totalPaid);
    const draftCount = dataset.invoices.filter((i) => i.status === 'Draft').length;
    const previewInv = invoices.find((i) => i.id === hoverInvId) || invoices[0] || null;
    const paidPart = dataset.invoices.filter((i) => i.status === 'Paid').reduce((s, i) => s + i.total, 0);
    const partialPart = dataset.invoices.filter((i) => i.status === 'Partial').reduce((s, i) => s + i.total, 0);
    const unpaidPart = dataset.invoices.filter((i) => i.status === 'Unpaid').reduce((s, i) => s + i.total, 0);

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text="Sales & Invoices" />
            <p>Hover any row to inspect the live formatted invoice sheet on the right.</p>
          </div>
          <div className="erp-actions-row">
            <span className="erp-hover-hint">Hover row → Live invoice</span>
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('invoice')}>
              {DashIcon.plus(15)} Create invoice
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <section className="erp-summary-strip" aria-label="Invoice totals">
          <div className="erp-mini-stat"><span>Total billed</span><strong className="erp-tabular">{formatINR(totalBilled)}</strong><small>{dataset.invoices.length - draftCount} issued</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '40ms' }}><span>Collected</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(totalPaid)}</strong><small>{totalBilled ? Math.round((totalPaid / totalBilled) * 100) : 0}% settled</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '80ms' }}><span>Outstanding</span><strong className="erp-tabular" style={{ color: '#b45309' }}>{formatINR(totalDue)}</strong><small>Receivable balance</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '120ms' }}><span>Drafts</span><strong className="erp-tabular">{draftCount}</strong><small>Ready to issue</small></div>
        </section>

        <SplitStatusBar
          segments={[
            { label: 'Paid', value: paidPart, color: '#10B981' },
            { label: 'Partial', value: partialPart, color: '#F59E0B' },
            { label: 'Unpaid', value: unpaidPart, color: '#E11D48' },
          ]}
        />

        <ScrollSection>
          <section className="erp-card" style={{ padding: '14px 16px' }}>
            <div className="erp-card__head" style={{ marginBottom: 6 }}>
              <div>
                <h2>Billing trend</h2>
                <p>Scrub or use arrow keys to inspect invoice totals</p>
              </div>
              <span className="erp-badge erp-badge--info">{dataset.invoices.length - draftCount} issued</span>
            </div>
            <SalesAreaChart
              data={[...dataset.invoices]
                .filter((i) => i.status !== 'Draft')
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((i) => ({ label: formatShortDate(i.date), sales: i.total, expenses: Math.max(0, i.total - i.paidAmount) }))}
              metric="sales"
            />
          </section>
        </ScrollSection>

        <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
          {['All', 'Unpaid', 'Partial', 'Paid', 'Draft'].map((tab) => (
            <button key={tab} type="button" role="tab" aria-selected={statusFilter === tab} className={`erp-seg-btn ${statusFilter === tab ? 'erp-seg-btn--active' : ''}`} onClick={() => setStatusFilter(tab)}>
              {tab}
            </button>
          ))}
        </div>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={statusFilter} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="erp-num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const active = previewInv?.id === inv.id;
                    return (
                      <tr
                        key={inv.id}
                        className={`erp-hover-row ${active ? 'erp-hover-row--selected' : ''}`}
                        onMouseEnter={() => setHoverInvId(inv.id)}
                        onClick={() => setHoverInvId(inv.id)}
                      >
                        <td><strong>{inv.number}</strong></td>
                        <td>{inv.customerName}</td>
                        <td>{formatShortDate(inv.date)}</td>
                        <td><span className={`erp-badge ${badgeClass(inv.status)}`}>{inv.status}</span></td>
                        <td className="erp-num"><strong>{formatINR(inv.total)}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Sticky Live Paper Invoice Preview */}
          <aside className="erp-inspector" aria-label="Invoice live preview">
            {previewInv ? (
              <div key={previewInv.id} className="erp-preview-swap">
                <div className="erp-paper">
                  <div className="erp-paper__top">
                    <div>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{dataset.business.name}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>GSTIN {dataset.business.gstin}</div>
                    </div>
                    <span className={`erp-paper__stamp ${stampClass(previewInv.status)}`}>{previewInv.status}</span>
                  </div>

                  <div className="erp-paper__meta">
                    <div><span>Invoice #</span><strong>{previewInv.number}</strong></div>
                    <div><span>Bill to</span><strong>{previewInv.customerName}</strong></div>
                    <div><span>Issue date</span><strong>{formatShortDate(previewInv.date)}</strong></div>
                    <div><span>Due date</span><strong>{formatShortDate(previewInv.dueDate)}</strong></div>
                  </div>

                  <div className="erp-paper__lines">
                    {previewInv.items.map((it, idx) => (
                      <div key={idx} className="erp-paper__line">
                        <div>
                          <strong style={{ fontSize: 12.5 }}>{it.productName}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{it.qty} × {formatINR(it.unitPrice)} · GST {it.taxRate}%</div>
                        </div>
                        <strong className="erp-tabular">{formatINR(it.qty * it.unitPrice)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="erp-paper__totals">
                    <div><span style={{ color: '#64748b' }}>Subtotal</span><span className="erp-tabular">{formatINR(previewInv.subtotal)}</span></div>
                    <div><span style={{ color: '#64748b' }}>Tax (GST)</span><span className="erp-tabular">{formatINR(previewInv.tax)}</span></div>
                    <div><span style={{ color: '#64748b' }}>Paid</span><span className="erp-tabular" style={{ color: '#047857' }}>{formatINR(previewInv.paidAmount)}</span></div>
                    <div className="erp-paper__grand">
                      <span>Balance due</span>
                      <span className="erp-tabular">{formatINR(Math.max(0, previewInv.total - previewInv.paidAmount))}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {previewInv.status === 'Draft' && (
                    <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onIssueInvoice(previewInv.id)}>
                      Issue invoice
                    </button>
                  )}
                  {(previewInv.status === 'Unpaid' || previewInv.status === 'Partial') && onQuickPayInvoice && (
                    <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onQuickPayInvoice(previewInv.id)}>
                      Mark paid
                    </button>
                  )}
                  <button type="button" className="erp-btn" onClick={() => setPrintInv(previewInv)}>
                    {DashIcon.printer(14)} Print view
                  </button>
                </div>
              </div>
            ) : (
              <div className="erp-empty-box"><span>Select or hover an invoice to preview it.</span></div>
            )}
          </aside>
        </div>

        {printInv && (
          <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setPrintInv(null)}>
            <div className="erp-modal" onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2>Print · {printInv.number}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setPrintInv(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <div className="erp-paper">
                <div className="erp-paper__top">
                  <div><strong>{dataset.business.name}</strong><div style={{ fontSize: 11, color: '#64748b' }}>GSTIN {dataset.business.gstin}</div></div>
                  <span className={`erp-paper__stamp ${stampClass(printInv.status)}`}>{printInv.status}</span>
                </div>
                <div className="erp-paper__meta">
                  <div><span>Customer</span><strong>{printInv.customerName}</strong></div>
                  <div><span>Date</span><strong>{formatShortDate(printInv.date)}</strong></div>
                </div>
                <div className="erp-paper__totals">
                  <div className="erp-paper__grand"><span>Total</span><span className="erp-tabular">{formatINR(printInv.total)}</span></div>
                </div>
              </div>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setPrintInv(null)}>Close</button>
                <button type="button" className="erp-btn erp-btn--primary" onClick={() => window.print()}>{DashIcon.printer(14)} Print</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* =====================================================================
   * 2. CUSTOMERS — Relationship Directory + Live Dossier & Credit Preview
   * ===================================================================== */
  if (module === 'customers') {
    const allRows = dataset.customers.map((c) => {
      const custInvoices = dataset.invoices.filter((i) => i.customerId === c.id && i.status !== 'Draft');
      const ltv = custInvoices.reduce((s, i) => s + i.total, 0);
      const due = custInvoices.reduce((s, i) => s + Math.max(0, i.total - i.paidAmount), 0);
      const utilPct = c.creditLimit > 0 ? Math.min(100, Math.round((due / c.creditLimit) * 100)) : 0;
      return { ...c, custInvoices, ltv, due, utilPct };
    });

    const rows = allRows.filter((c) => {
      if (!match(c.name) && !match(c.city) && !match(c.contact)) return false;
      if (statusFilter === 'Due') return c.due > 0;
      if (statusFilter === 'Settled') return c.due === 0;
      return true;
    });

    const previewCust = rows.find((c) => c.id === hoverCustId) || rows[0] || null;
    const totalReceivables = allRows.reduce((s, c) => s + c.due, 0);
    const totalLimit = allRows.reduce((s, c) => s + c.creditLimit, 0);

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text="Customers" />
            <p>Hover any customer to inspect credit utilization and invoice history.</p>
          </div>
          <div className="erp-actions-row">
            <span className="erp-hover-hint">Hover row → Account dossier</span>
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('customer')}>
              {DashIcon.plus(15)} Add customer
            </button>
          </div>
        </div>

        <section className="erp-summary-strip" aria-label="Customer metrics">
          <div className="erp-mini-stat"><span>Active accounts</span><strong className="erp-tabular">{dataset.customers.length}</strong><small>Across {new Set(dataset.customers.map((c) => c.city)).size} cities</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '40ms' }}><span>Open receivables</span><strong className="erp-tabular" style={{ color: '#b45309' }}>{formatINR(totalReceivables)}</strong><small>{allRows.filter((c) => c.due > 0).length} accounts due</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '80ms' }}><span>Credit capacity</span><strong className="erp-tabular">{formatINR(totalLimit)}</strong><small>Combined limit</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '120ms' }}><span>Utilization</span><strong className="erp-tabular">{totalLimit ? Math.round((totalReceivables / totalLimit) * 100) : 0}%</strong><small>Healthy exposure</small></div>
        </section>

        <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content' }}>
          {[{ id: 'All', label: 'All accounts' }, { id: 'Due', label: 'Balance due' }, { id: 'Settled', label: 'Settled' }].map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={statusFilter === t.id} className={`erp-seg-btn ${statusFilter === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setStatusFilter(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={statusFilter} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>City</th>
                    <th>Credit usage</th>
                    <th className="erp-num">Balance due</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => {
                    const active = previewCust?.id === c.id;
                    const barColor = c.utilPct > 65 ? '#EF4444' : c.utilPct > 25 ? '#F59E0B' : '#10B981';
                    return (
                      <tr
                        key={c.id}
                        className={`erp-hover-row ${active ? 'erp-hover-row--selected' : ''}`}
                        onMouseEnter={() => setHoverCustId(c.id)}
                        onClick={() => setHoverCustId(c.id)}
                      >
                        <td>
                          <div className="erp-cust-cell">
                            <span className="erp-cust-avatar">{getInitials(c.name)}</span>
                            <div>
                              <strong>{c.name}</strong>
                              <div style={{ fontSize: 11.5, color: '#64748b' }}>{c.contact}</div>
                            </div>
                          </div>
                        </td>
                        <td>{c.city}</td>
                        <td style={{ minWidth: 120 }}>
                          <div className="erp-meter-wrap">
                            <div className="erp-meter-track"><div className="erp-meter-fill" style={{ width: `${Math.max(4, c.utilPct)}%`, background: barColor }} /></div>
                            <span style={{ fontSize: 11, color: '#64748b' }}>{c.utilPct}% of {formatINR(c.creditLimit)}</span>
                          </div>
                        </td>
                        <td className="erp-num">
                          <span className={`erp-badge ${c.due > 0 ? 'erp-badge--warn' : 'erp-badge--ok'}`}>{formatINR(c.due)}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="erp-inspector" aria-label="Customer account dossier">
            {previewCust ? (
              <div key={previewCust.id} className="erp-preview-swap">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="erp-cust-avatar erp-cust-avatar--lg">{getInitials(previewCust.name)}</span>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700 }}>{previewCust.name}</h2>
                    <span style={{ fontSize: 12.5, color: '#64748b' }}>{previewCust.contact} · {previewCust.city}</span>
                  </div>
                </div>

                <div className="erp-spec-grid">
                  <div className="erp-spec-box"><span>Lifetime billed</span><strong className="erp-tabular">{formatINR(previewCust.ltv)}</strong></div>
                  <div className="erp-spec-box"><span>Balance due</span><strong className="erp-tabular" style={{ color: previewCust.due > 0 ? '#b45309' : '#047857' }}>{formatINR(previewCust.due)}</strong></div>
                  <div className="erp-spec-box"><span>Phone</span><strong style={{ fontSize: 12.5 }}>{previewCust.phone}</strong></div>
                  <div className="erp-spec-box"><span>Email</span><strong style={{ fontSize: 11.5, wordBreak: 'break-all' }}>{previewCust.email}</strong></div>
                </div>

                <div>
                  <strong style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b' }}>
                    Recent invoices ({previewCust.custInvoices.length})
                  </strong>
                  <div className="erp-list" style={{ marginTop: 8 }}>
                    {previewCust.custInvoices.slice(0, 4).map((inv) => (
                      <div key={inv.id} className="erp-list-row">
                        <div><strong>{inv.number}</strong><span>{formatShortDate(inv.date)}</span></div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong className="erp-tabular">{formatINR(inv.total)}</strong>
                          <span className={`erp-badge ${badgeClass(inv.status)}`}>{inv.status}</span>
                        </div>
                      </div>
                    ))}
                    {!previewCust.custInvoices.length && <div className="erp-empty-box"><span>No invoices yet.</span></div>}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onOpenAction('invoice')}>
                    + Create invoice
                  </button>
                  <button type="button" className="erp-btn" onClick={() => onOpenAction('payment')}>
                    Record payment
                  </button>
                </div>
              </div>
            ) : (
              <div className="erp-empty-box"><span>Hover a customer to inspect profile.</span></div>
            )}
          </aside>
        </div>
      </div>
    );
  }

  /* =====================================================================
   * 3. PRODUCTS & INVENTORY — Category Chips + Live SKU Margin & Stock Card
   * ===================================================================== */
  if (module === 'products' || module === 'inventory') {
    const inStock = dataset.products.filter((p) => p.stock > p.threshold).length;
    const lowStock = dataset.products.filter((p) => p.stock > 0 && p.stock <= p.threshold).length;
    const outStock = dataset.products.filter((p) => p.stock === 0).length;
    const stockValue = dataset.products.reduce((s, p) => s + p.stock * p.costPrice, 0);
    const previewProd = products.find((p) => p.id === hoverProdId) || products[0] || null;
    const marginRs = previewProd ? previewProd.unitPrice - previewProd.costPrice : 0;
    const marginPct = previewProd && previewProd.unitPrice > 0 ? Math.round((marginRs / previewProd.unitPrice) * 100) : 0;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text={module === 'inventory' ? 'Inventory Control' : 'Products Catalog'} />
            <p>Hover any SKU to inspect profit margin, stock threshold gauge, and adjust quantity live.</p>
          </div>
          <div className="erp-actions-row">
            <span className="erp-hover-hint">Hover row → SKU inspector</span>
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction(module === 'inventory' ? 'purchase' : 'product')}>
              {DashIcon.plus(15)} {module === 'inventory' ? 'Start purchase' : 'Add product'}
            </button>
          </div>
        </div>

        <section className="erp-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', padding: '14px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <StockRing inStock={inStock} lowStock={lowStock} outOfStock={outStock} />
            <div>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Inventory value at cost</span>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700 }} className="erp-tabular">{formatINR(stockValue)}</div>
              <span style={{ fontSize: 12, color: '#64748b' }}>{inStock} healthy · {lowStock} low · {outStock} out of stock</span>
            </div>
          </div>

          <div className="erp-seg-group" role="tablist">
            {[{ id: 'All', label: 'All' }, { id: 'OK', label: 'In stock' }, { id: 'Low', label: 'Low' }, { id: 'Out', label: 'Out' }].map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={statusFilter === t.id} className={`erp-seg-btn ${statusFilter === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setStatusFilter(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </section>

        <div className="erp-chip-row">
          {categories.map((cat) => (
            <button key={cat} type="button" className={`erp-chip ${categoryFilter === cat ? 'erp-chip--active' : ''}`} onClick={() => setCategoryFilter(cat)}>
              {cat}
            </button>
          ))}
        </div>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={`${categoryFilter}-${statusFilter}`} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>SKU / Product</th>
                    <th>Category</th>
                    <th className="erp-num">Price</th>
                    <th>Stock level</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const active = previewProd?.id === p.id;
                    const st = p.stock === 0 ? 'Out of stock' : p.stock <= p.threshold ? 'Low stock' : 'In stock';
                    const cls = p.stock === 0 ? 'erp-badge--bad' : p.stock <= p.threshold ? 'erp-badge--warn' : 'erp-badge--ok';
                    const barPct = Math.min(100, Math.round((p.stock / Math.max(p.threshold * 3, 1)) * 100));
                    const barColor = p.stock === 0 ? '#EF4444' : p.stock <= p.threshold ? '#F59E0B' : '#10B981';
                    return (
                      <tr
                        key={p.id}
                        className={`erp-hover-row ${active ? 'erp-hover-row--selected' : ''}`}
                        onMouseEnter={() => setHoverProdId(p.id)}
                        onClick={() => setHoverProdId(p.id)}
                      >
                        <td>
                          <div className="erp-cust-cell">
                            <ProductThumb product={p} size="sm" />
                            <div>
                              <strong>{p.name}</strong>
                              <div><code style={{ fontSize: 11, color: '#64748b' }}>{p.sku}</code></div>
                            </div>
                          </div>
                        </td>
                        <td>{p.category}</td>
                        <td className="erp-num"><strong>{formatINR(p.unitPrice)}</strong></td>
                        <td style={{ minWidth: 115 }}>
                          <div className="erp-meter-wrap">
                            <div className="erp-meter-track"><div className="erp-meter-fill" style={{ width: `${Math.max(4, barPct)}%`, background: barColor }} /></div>
                            <span style={{ fontSize: 11, color: '#64748b' }}>{p.stock} / min {p.threshold} {p.unit}</span>
                          </div>
                        </td>
                        <td><span className={`erp-badge ${cls}`}>{st}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="erp-inspector" aria-label="Product SKU preview">
            {previewProd ? (
              <div key={previewProd.id} className="erp-preview-swap">
                <ProductThumb product={previewProd} size="lg" />
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <code style={{ fontSize: 11.5, background: '#f1f5f9', padding: '2px 7px', borderRadius: 6 }}>{previewProd.sku}</code>
                    <span className="erp-badge erp-badge--info">{previewProd.category}</span>
                  </div>
                  <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 16.5, fontWeight: 700, lineHeight: 1.25 }}>{previewProd.name}</h2>
                </div>

                <div className="erp-qr-card">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 12.5 }}>QR / Asset Tag</strong>
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>Code: {previewProd.qrCode || previewProd.sku}</span>
                  </div>
                  <QrCodeSvg value={previewProd.qrCode || previewProd.sku} size={62} />
                </div>

                <div className="erp-spec-grid">
                  <div className="erp-spec-box"><span>Selling price</span><strong className="erp-tabular">{formatINR(previewProd.unitPrice)}</strong></div>
                  <div className="erp-spec-box"><span>Cost price</span><strong className="erp-tabular">{formatINR(previewProd.costPrice)}</strong></div>
                  <div className="erp-spec-box"><span>Gross margin</span><strong className="erp-tabular" style={{ color: '#047857' }}>{marginPct}% · {formatINR(marginRs)}</strong></div>
                  <div className="erp-spec-box"><span>GST Tax</span><strong>{previewProd.taxRate}%</strong></div>
                  <div className="erp-spec-box"><span>On hand</span><strong className="erp-tabular">{previewProd.stock} {previewProd.unit}</strong></div>
                  <div className="erp-spec-box"><span>Stock value</span><strong className="erp-tabular">{formatINR(previewProd.stock * previewProd.costPrice)}</strong></div>
                </div>

                {onAdjustStock && (
                  <div>
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b', marginBottom: 6 }}>
                      Quick stock adjust (demo)
                    </span>
                    <div className="erp-adjust-row">
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, -5)}>-5</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, 5)}>+5</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, 10)}>+10</button>
                    </div>
                  </div>
                )}

                <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('purchase')}>
                  Reorder via purchase order
                </button>
              </div>
            ) : (
              <div className="erp-empty-box"><span>Hover a product to inspect SKU details.</span></div>
            )}
          </aside>
        </div>
      </div>
    );
  }

  /* =====================================================================
   * Remaining Modules (Purchases, Suppliers, Payments, Expenses, Reports, Team, Settings)
   * ===================================================================== */
  if (module === 'purchases') {
    const rows = dataset.purchases.filter((po) => match(po.number) || match(po.supplierName) || match(po.summary));
    const totalPo = dataset.purchases.reduce((s, p) => s + p.total, 0);
    const totalPaidPo = dataset.purchases.reduce((s, p) => s + p.paidAmount, 0);
    const pendingQty = dataset.purchases.reduce((s, p) => s + Math.max(0, p.orderedQty - p.receivedQty), 0);
    const previewPo = rows.find((p) => p.id === hoverPoId) || rows[0] || null;
    const recvPct = previewPo ? Math.round((previewPo.receivedQty / Math.max(previewPo.orderedQty, 1)) * 100) : 0;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text="Purchases" />
            <p>Hover any purchase order to track receiving progress and record deliveries.</p>
          </div>
          <div className="erp-actions-row">
            <span className="erp-hover-hint">Hover row → Receiving card</span>
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('purchase')}>
              {DashIcon.plus(15)} Create purchase
            </button>
          </div>
        </div>

        <section className="erp-summary-strip">
          <div className="erp-mini-stat"><span>Total POs</span><strong className="erp-tabular">{dataset.purchases.length}</strong><small>Active orders</small></div>
          <div className="erp-mini-stat"><span>Ordered value</span><strong className="erp-tabular">{formatINR(totalPo)}</strong><small>Cumulative spend</small></div>
          <div className="erp-mini-stat"><span>Pending units</span><strong className="erp-tabular" style={{ color: '#b45309' }}>{pendingQty}</strong><small>Awaiting delivery</small></div>
          <div className="erp-mini-stat"><span>Open payables</span><strong className="erp-tabular" style={{ color: '#b91c1c' }}>{formatINR(Math.max(0, totalPo - totalPaidPo))}</strong><small>Due to suppliers</small></div>
        </section>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>PO #</th><th>Supplier</th><th>Received</th><th>Status</th><th className="erp-num">Total</th></tr></thead>
                <tbody>
                  {rows.map((po) => (
                    <tr
                      key={po.id}
                      className={`erp-hover-row ${previewPo?.id === po.id ? 'erp-hover-row--selected' : ''}`}
                      onMouseEnter={() => setHoverPoId(po.id)}
                      onClick={() => setHoverPoId(po.id)}
                    >
                      <td><strong>{po.number}</strong></td>
                      <td>{po.supplierName}</td>
                      <td className="erp-tabular">{po.receivedQty} / {po.orderedQty}</td>
                      <td><span className={`erp-badge ${badgeClass(po.status)}`}>{po.status}</span></td>
                      <td className="erp-num"><strong>{formatINR(po.total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="erp-inspector" aria-label="Purchase order inspector">
            {previewPo ? (
              <div key={previewPo.id} className="erp-preview-swap">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <code style={{ fontSize: 12, background: '#f1f5f9', padding: '2px 8px', borderRadius: 6 }}>{previewPo.number}</code>
                  <span className={`erp-badge ${badgeClass(previewPo.status)}`}>{previewPo.status}</span>
                </div>
                <div>
                  <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700 }}>{previewPo.supplierName}</h2>
                  <p style={{ fontSize: 12.5, color: '#64748b' }}>{previewPo.summary}</p>
                </div>
                <div className="erp-meter-wrap">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: '#64748b', fontWeight: 600 }}>Receiving progress</span>
                    <strong className="erp-tabular">{recvPct}% ({previewPo.receivedQty}/{previewPo.orderedQty})</strong>
                  </div>
                  <div className="erp-meter-track" style={{ height: 8 }}>
                    <div className="erp-meter-fill" style={{ width: `${Math.max(4, recvPct)}%`, background: recvPct === 100 ? '#10B981' : '#0284C7' }} />
                  </div>
                </div>
                <div className="erp-spec-grid">
                  <div className="erp-spec-box"><span>Total</span><strong className="erp-tabular">{formatINR(previewPo.total)}</strong></div>
                  <div className="erp-spec-box"><span>Paid</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(previewPo.paidAmount)}</strong></div>
                </div>
                {previewPo.status !== 'Received' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {previewPo.status === 'Ordered' && (
                      <button type="button" className="erp-btn" style={{ flex: 1 }} onClick={() => onReceivePurchase(previewPo.id, 'partial')}>Receive partial</button>
                    )}
                    <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onReceivePurchase(previewPo.id, 'full')}>Receive full</button>
                  </div>
                )}
              </div>
            ) : <div className="erp-empty-box"><span>Hover a purchase order to inspect.</span></div>}
          </aside>
        </div>
      </div>
    );
  }

  if (module === 'suppliers') {
    const rows = dataset.suppliers.filter((s) => match(s.name) || match(s.city) || match(s.contact));
    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Suppliers" /><p>Supplier contacts, terms, and open payable balances.</p></div>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('purchase')}>{DashIcon.plus(15)} Create purchase</button>
        </div>
        <section className="erp-card erp-row-enter">
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Supplier</th><th>Contact</th><th>City</th><th>Terms</th><th className="erp-num">Payable due</th></tr></thead>
              <tbody>
                {rows.map((s) => {
                  const due = dataset.purchases.filter((p) => p.supplierId === s.id).reduce((sum, p) => sum + Math.max(0, p.total - p.paidAmount), 0);
                  return (
                    <tr key={s.id} className="erp-hover-row">
                      <td><strong>{s.name}</strong></td>
                      <td>{s.contact}<br /><span style={{ fontSize: 12, color: '#64748b' }}>{s.phone}</span></td>
                      <td>{s.city}</td><td>{s.paymentTerms}</td>
                      <td className="erp-num"><span className={`erp-badge ${due > 0 ? 'erp-badge--warn' : 'erp-badge--ok'}`}>{formatINR(due)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (module === 'payments') {
    const rows = dataset.payments.filter((p) => match(p.ref) || match(p.partyName) || match(p.allocation));
    const incoming = dataset.payments.filter((p) => p.status === 'Completed' && p.type === 'Incoming').reduce((s, p) => s + p.amount, 0);
    const outgoing = dataset.payments.filter((p) => p.status === 'Completed' && p.type === 'Outgoing').reduce((s, p) => s + p.amount, 0);
    const previewPay = rows.find((p) => p.id === hoverPayId) || rows[0] || null;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Payments" /><p>Hover any entry to inspect the receipt voucher and allocation details.</p></div>
          <div className="erp-actions-row">
            <span className="erp-hover-hint">Hover row → Voucher preview</span>
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('payment')}>{DashIcon.plus(15)} Record payment</button>
          </div>
        </div>

        <section className="erp-summary-strip">
          <div className="erp-mini-stat"><span>Incoming</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(incoming)}</strong><small>Customer receipts</small></div>
          <div className="erp-mini-stat"><span>Outgoing</span><strong className="erp-tabular" style={{ color: '#7c3aed' }}>{formatINR(outgoing)}</strong><small>Supplier payouts</small></div>
          <div className="erp-mini-stat"><span>Net cashflow</span><strong className="erp-tabular">{formatINR(incoming - outgoing)}</strong><small>Completed entries</small></div>
          <div className="erp-mini-stat"><span>Reversed</span><strong className="erp-tabular">{dataset.payments.filter((p) => p.status === 'Reversed').length}</strong><small>Audited reversals</small></div>
        </section>

        <SplitStatusBar segments={[{ label: 'Incoming', value: incoming, color: '#10B981' }, { label: 'Outgoing', value: outgoing, color: '#7C3AED' }]} />

        <ScrollSection>
          <section className="erp-card" style={{ padding: '14px 16px' }}>
            <div className="erp-card__head" style={{ marginBottom: 6 }}>
              <div>
                <h2>Cashflow trend</h2>
                <p>Incoming customer receipts vs outgoing supplier payouts</p>
              </div>
              <span className="erp-badge erp-badge--ok">Net {formatINR(incoming - outgoing)}</span>
            </div>
            <SalesAreaChart
              data={[...dataset.payments]
                .filter((p) => p.status === 'Completed')
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((p) => ({
                  label: formatShortDate(p.date),
                  sales: p.type === 'Incoming' ? p.amount : 0,
                  expenses: p.type === 'Outgoing' ? p.amount : 0,
                }))}
              metric="both"
            />
          </section>
        </ScrollSection>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Reference</th><th>Party</th><th>Type</th><th>Status</th><th className="erp-num">Amount</th></tr></thead>
                <tbody>
                  {rows.map((pay) => (
                    <tr
                      key={pay.id}
                      className={`erp-hover-row ${previewPay?.id === pay.id ? 'erp-hover-row--selected' : ''}`}
                      onMouseEnter={() => setHoverPayId(pay.id)}
                      onClick={() => setHoverPayId(pay.id)}
                    >
                      <td><strong>{pay.ref}</strong></td>
                      <td>{pay.partyName}</td>
                      <td><span className={`erp-badge ${pay.type === 'Incoming' ? 'erp-badge--info' : 'erp-badge--violet'}`}>{pay.type}</span></td>
                      <td><span className={`erp-badge ${badgeClass(pay.status)}`}>{pay.status}</span></td>
                      <td className="erp-num"><strong>{formatINR(pay.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="erp-inspector" aria-label="Payment voucher preview">
            {previewPay ? (
              <div key={previewPay.id} className="erp-preview-swap">
                <div className="erp-paper">
                  <div className="erp-paper__top">
                    <div>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{previewPay.ref}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>{formatShortDate(previewPay.date)} · {previewPay.method}</div>
                    </div>
                    <span className={`erp-paper__stamp ${previewPay.status === 'Completed' ? 'erp-paper__stamp--ok' : 'erp-paper__stamp--bad'}`}>{previewPay.status}</span>
                  </div>
                  <div className="erp-paper__meta">
                    <div><span>Party</span><strong>{previewPay.partyName}</strong></div>
                    <div><span>Direction</span><strong>{previewPay.type}</strong></div>
                    <div><span>Allocation</span><strong>{previewPay.allocation}</strong></div>
                    <div><span>Amount</span><strong className="erp-tabular">{formatINR(previewPay.amount)}</strong></div>
                  </div>
                </div>
                {previewPay.status === 'Completed' && (
                  <button
                    type="button"
                    className="erp-btn erp-btn--danger"
                    onClick={() =>
                      setConfirmAction({
                        title: `Reverse ${previewPay.ref}?`,
                        message: `Are you sure you want to reverse this ${previewPay.type.toLowerCase()} payment of ${formatINR(previewPay.amount)} for ${previewPay.partyName}?`,
                        confirmLabel: 'Yes, reverse payment',
                        tone: 'danger',
                        onConfirm: () => onReversePayment(previewPay.id),
                      })
                    }
                  >
                    Reverse payment
                  </button>
                )}
              </div>
            ) : <div className="erp-empty-box"><span>Hover a payment to inspect voucher.</span></div>}
          </aside>
        </div>

        {confirmAction && (
          <div className="erp-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={() => setConfirmAction(null)}>
            <div className="erp-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2 id="confirm-title">{confirmAction.title}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setConfirmAction(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>{confirmAction.message}</p>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setConfirmAction(null)}>Cancel</button>
                <button
                  type="button"
                  className={`erp-btn ${confirmAction.tone === 'danger' ? 'erp-btn--danger-solid' : 'erp-btn--warn-solid'}`}
                  onClick={() => {
                    confirmAction.onConfirm();
                    setConfirmAction(null);
                  }}
                >
                  {confirmAction.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (module === 'expenses') {
    const breakdownMap = new Map<string, number>();
    for (const exp of dataset.expenses.filter((e) => e.status === 'Posted')) {
      breakdownMap.set(exp.category, (breakdownMap.get(exp.category) || 0) + exp.amount);
    }
    const breakdown = Array.from(breakdownMap.entries()).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
    const rows = dataset.expenses.filter(
      (e) => (expCatFilter === 'All' || e.category === expCatFilter) && (match(e.vendor) || match(e.category) || match(e.note))
    );
    const totalPosted = dataset.expenses.filter((e) => e.status === 'Posted').reduce((s, e) => s + e.amount, 0);
    const previewExp = rows.find((e) => e.id === hoverExpId) || rows[0] || null;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Expenses" /><p>Filter by category chart or hover any voucher to inspect and post drafts.</p></div>
          <div className="erp-actions-row">
            {expCatFilter !== 'All' && <button type="button" className="erp-btn erp-btn--sm" onClick={() => setExpCatFilter('All')}>Clear filter</button>}
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('expense')}>{DashIcon.plus(15)} Add expense</button>
          </div>
        </div>

        <section className="erp-card">
          <div className="erp-card__head" style={{ marginBottom: 8 }}>
            <h2>Spend by category</h2>
            <strong className="erp-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>{formatINR(totalPosted)}</strong>
          </div>
          <ExpenseBars items={breakdown} selected={expCatFilter} onSelect={setExpCatFilter} />
        </section>

        <ScrollSection>
          <section className="erp-card" style={{ padding: '14px 16px' }}>
            <div className="erp-card__head" style={{ marginBottom: 6 }}>
              <div>
                <h2>Expense trend</h2>
                <p>Daily posted vouchers over time</p>
              </div>
              <span className="erp-badge erp-badge--violet">{dataset.expenses.filter((e) => e.status === 'Posted').length} posted</span>
            </div>
            <SalesAreaChart
              data={[...dataset.expenses]
                .filter((e) => e.status === 'Posted')
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((e) => ({ label: formatShortDate(e.date), sales: 0, expenses: e.amount }))}
              metric="expenses"
            />
          </section>
        </ScrollSection>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={expCatFilter} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Voucher</th><th>Category</th><th>Vendor</th><th>Status</th><th className="erp-num">Amount</th></tr></thead>
                <tbody>
                  {rows.map((exp) => (
                    <tr
                      key={exp.id}
                      className={`erp-hover-row ${previewExp?.id === exp.id ? 'erp-hover-row--selected' : ''}`}
                      onMouseEnter={() => setHoverExpId(exp.id)}
                      onClick={() => setHoverExpId(exp.id)}
                    >
                      <td><strong>{exp.number}</strong></td>
                      <td>{exp.category}</td>
                      <td>{exp.vendor}</td>
                      <td><span className={`erp-badge ${badgeClass(exp.status)}`}>{exp.status}</span></td>
                      <td className="erp-num"><strong>{formatINR(exp.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="erp-inspector" aria-label="Expense voucher preview">
            {previewExp ? (
              <div key={previewExp.id} className="erp-preview-swap">
                <div className="erp-paper">
                  <div className="erp-paper__top">
                    <div>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{previewExp.number}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>{formatShortDate(previewExp.date)} · {previewExp.category}</div>
                    </div>
                    <span className={`erp-paper__stamp ${previewExp.status === 'Posted' ? 'erp-paper__stamp--ok' : 'erp-paper__stamp--muted'}`}>{previewExp.status}</span>
                  </div>
                  <div className="erp-paper__meta">
                    <div><span>Vendor</span><strong>{previewExp.vendor}</strong></div>
                    <div><span>Amount</span><strong className="erp-tabular">{formatINR(previewExp.amount)}</strong></div>
                  </div>
                  <p style={{ fontSize: 12.5, color: '#475569' }}>{previewExp.note}</p>
                </div>
                {previewExp.status === 'Draft' && (
                  <button type="button" className="erp-btn erp-btn--primary" onClick={() => onPostExpense(previewExp.id)}>Post expense</button>
                )}
              </div>
            ) : <div className="erp-empty-box"><span>Hover an expense to inspect voucher.</span></div>}
          </aside>
        </div>
      </div>
    );
  }

  if (module === 'reports') {
    const exportCurrent = () => {
      if (reportTab === 'sales' || reportTab === 'receivables') {
        const list = reportTab === 'receivables' ? dataset.invoices.filter((i) => i.total > i.paidAmount && i.status !== 'Draft') : dataset.invoices;
        downloadCSV(`${dataset.business.id}-${reportTab}.csv`, ['Invoice', 'Customer', 'Date', 'Status', 'Total', 'Paid'], list.map((i) => [i.number, i.customerName, i.date, i.status, i.total, i.paidAmount]));
      } else if (reportTab === 'purchases' || reportTab === 'payables') {
        const list = reportTab === 'payables' ? dataset.purchases.filter((p) => p.total > p.paidAmount) : dataset.purchases;
        downloadCSV(`${dataset.business.id}-${reportTab}.csv`, ['PO', 'Supplier', 'Date', 'Status', 'Total', 'Paid'], list.map((p) => [p.number, p.supplierName, p.date, p.status, p.total, p.paidAmount]));
      } else if (reportTab === 'inventory') {
        downloadCSV(`${dataset.business.id}-inventory.csv`, ['SKU', 'Product', 'Stock', 'Threshold', 'Price'], dataset.products.map((p) => [p.sku, p.name, p.stock, p.threshold, p.unitPrice]));
      } else {
        downloadCSV(`${dataset.business.id}-expenses.csv`, ['Voucher', 'Category', 'Vendor', 'Date', 'Status', 'Amount'], dataset.expenses.map((e) => [e.number, e.category, e.vendor, e.date, e.status, e.amount]));
      }
    };
    const tabs: { id: typeof reportTab; label: string }[] = [
      { id: 'sales', label: 'Sales' }, { id: 'purchases', label: 'Purchases' }, { id: 'inventory', label: 'Inventory' },
      { id: 'receivables', label: 'Receivables' }, { id: 'payables', label: 'Payables' }, { id: 'expenses', label: 'Expenses' },
    ];
    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Reports" /><p>Exportable operational reports computed from live workspace records.</p></div>
          <button type="button" className="erp-btn erp-btn--primary" onClick={exportCurrent}>{DashIcon.download(15)} Export CSV</button>
        </div>
        <div className="erp-seg-group" style={{ flexWrap: 'wrap', width: 'fit-content' }}>
          {tabs.map((t) => (
            <button key={t.id} type="button" className={`erp-seg-btn ${reportTab === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setReportTab(t.id)}>{t.label}</button>
          ))}
        </div>
        <section className="erp-card erp-row-enter" key={reportTab}>
          <div className="erp-table-wrap">
            {(reportTab === 'sales' || reportTab === 'receivables') && (
              <table className="erp-table">
                <thead><tr><th>Invoice</th><th>Customer</th><th>Status</th><th className="erp-num">Total</th><th className="erp-num">Balance</th></tr></thead>
                <tbody>
                  {dataset.invoices.filter((i) => reportTab === 'sales' || (i.status !== 'Draft' && i.total > i.paidAmount)).map((i) => (
                    <tr key={i.id}><td><strong>{i.number}</strong></td><td>{i.customerName}</td><td><span className={`erp-badge ${badgeClass(i.status)}`}>{i.status}</span></td><td className="erp-num">{formatINR(i.total)}</td><td className="erp-num"><strong>{formatINR(Math.max(0, i.total - i.paidAmount))}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {(reportTab === 'purchases' || reportTab === 'payables') && (
              <table className="erp-table">
                <thead><tr><th>PO #</th><th>Supplier</th><th>Status</th><th className="erp-num">Total</th><th className="erp-num">Balance</th></tr></thead>
                <tbody>
                  {dataset.purchases.filter((p) => reportTab === 'purchases' || p.total > p.paidAmount).map((p) => (
                    <tr key={p.id}><td><strong>{p.number}</strong></td><td>{p.supplierName}</td><td><span className={`erp-badge ${badgeClass(p.status)}`}>{p.status}</span></td><td className="erp-num">{formatINR(p.total)}</td><td className="erp-num"><strong>{formatINR(Math.max(0, p.total - p.paidAmount))}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {reportTab === 'inventory' && (
              <table className="erp-table">
                <thead><tr><th>SKU</th><th>Product</th><th className="erp-num">Stock</th><th className="erp-num">Stock Value</th></tr></thead>
                <tbody>
                  {dataset.products.map((p) => (
                    <tr key={p.id}><td><code>{p.sku}</code></td><td><strong>{p.name}</strong></td><td className="erp-num">{p.stock} {p.unit}</td><td className="erp-num"><strong>{formatINR(p.stock * p.costPrice)}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {reportTab === 'expenses' && (
              <table className="erp-table">
                <thead><tr><th>Voucher</th><th>Category</th><th>Vendor</th><th>Status</th><th className="erp-num">Amount</th></tr></thead>
                <tbody>
                  {dataset.expenses.map((e) => (
                    <tr key={e.id}><td><strong>{e.number}</strong></td><td>{e.category}</td><td>{e.vendor}</td><td><span className={`erp-badge ${badgeClass(e.status)}`}>{e.status}</span></td><td className="erp-num"><strong>{formatINR(e.amount)}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    );
  }

  if (module === 'team') {
    if (role !== 'owner') {
      return (
        <section className="erp-card">
          <div className="erp-empty-box"><strong>Owner access required</strong><span>Only the Business Owner can add employees or manage permissions.</span></div>
        </section>
      );
    }
    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Team Members" /><p>Add employees, assign roles and module permissions, and manage invitations.</p></div>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('team')}>{DashIcon.plus(15)} Invite employee</button>
        </div>
        {resetNotice && <div className="erp-card" style={{ background: '#f0fdfa', borderColor: '#99f6e4', fontSize: 13, color: '#0f766e', padding: '12px 16px' }}>{resetNotice}</div>}
        <section className="erp-card erp-row-enter">
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Employee</th><th>Role</th><th>Assigned Modules</th><th>Status</th><th>Last active</th><th className="erp-num">Actions</th></tr></thead>
              <tbody>
                {dataset.team.map((m) => (
                  <tr key={m.id} className="erp-hover-row">
                    <td><strong>{m.name}</strong><br /><span style={{ fontSize: 12, color: '#64748b' }}>{m.email}</span></td>
                    <td>{ROLE_LABEL[m.role]}</td><td>{m.modules.length} modules</td>
                    <td><span className={`erp-badge ${badgeClass(m.status)}`}>{m.status}</span></td><td>{m.lastActive}</td>
                    <td className="erp-num">
                      {m.role !== 'owner' && (
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" className="erp-btn erp-btn--sm" onClick={() => setResetNotice(`Demo password recovery link queued for ${m.email}.`)}>Reset pass</button>
                          {m.status === 'Suspended' ? (
                            <button type="button" className="erp-btn erp-btn--sm" onClick={() => onToggleMemberStatus(m.id)}>Reactivate</button>
                          ) : (
                            <button
                              type="button"
                              className="erp-btn erp-btn--sm erp-btn--danger"
                              onClick={() =>
                                setConfirmAction({
                                  title: `Suspend ${m.name}?`,
                                  message: `Are you sure you want to suspend ${m.name} (${m.email})? They will lose workspace access until reactivated.`,
                                  confirmLabel: 'Yes, suspend member',
                                  tone: 'warning',
                                  onConfirm: () => onToggleMemberStatus(m.id),
                                })
                              }
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {confirmAction && (
          <div className="erp-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={() => setConfirmAction(null)}>
            <div className="erp-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2 id="confirm-title">{confirmAction.title}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setConfirmAction(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>{confirmAction.message}</p>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setConfirmAction(null)}>Cancel</button>
                <button
                  type="button"
                  className={`erp-btn ${confirmAction.tone === 'danger' ? 'erp-btn--danger-solid' : 'erp-btn--warn-solid'}`}
                  onClick={() => {
                    confirmAction.onConfirm();
                    setConfirmAction(null);
                  }}
                >
                  {confirmAction.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (role !== 'owner') {
    return (
      <section className="erp-card">
        <div className="erp-empty-box">
          <strong>Owner access required</strong>
          <span>Only the Business Owner can edit business settings, taxes, and master data.</span>
        </div>
      </section>
    );
  }

  return (
    <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
      <div className="erp-page-head">
        <div>
          <RiseHeading text="Settings" />
          <p>Business profile, GST taxes, document numbering, master data, and role permissions for {dataset.business.name}.</p>
        </div>
        {bizSaved && <span className="erp-badge erp-badge--ok">Saved to demo session</span>}
      </div>

      <div className="erp-settings-grid">
        {/* 1. Business Profile & Tax */}
        <ScrollSection>
          <section className="erp-card">
            <div className="erp-card__head">
              <div>
                <h2>Business profile & tax</h2>
                <p>Shown on printed invoices and reports</p>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateBusiness({
                  name: bizNameDraft,
                  city: bizCityDraft,
                  address: bizAddressDraft,
                  phone: bizPhoneDraft,
                  gstin: bizGstinDraft,
                  invoicePrefix: bizPrefixDraft,
                  poPrefix: poPrefixDraft,
                  paymentTerms: payTermsDraft,
                  defaultTaxRate: Number(bizTaxDraft) || 18,
                });
                setBizSaved(true);
                window.setTimeout(() => setBizSaved(false), 2200);
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div className="erp-form-grid">
                <div className="erp-field"><label htmlFor="s-name">Business name</label><input id="s-name" className="erp-input" value={bizNameDraft} onChange={(e) => setBizNameDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-city">City</label><input id="s-city" className="erp-input" value={bizCityDraft} onChange={(e) => setBizCityDraft(e.target.value)} /></div>
                <div className="erp-field erp-field--full"><label htmlFor="s-addr">Business address</label><input id="s-addr" className="erp-input" placeholder="Enter your business address" value={bizAddressDraft} onChange={(e) => setBizAddressDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-phone">Phone</label><input id="s-phone" className="erp-input" placeholder="+91 ..." value={bizPhoneDraft} onChange={(e) => setBizPhoneDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-gst">GSTIN</label><input id="s-gst" className="erp-input" placeholder="24ABCDE1234F1Z5" value={bizGstinDraft} onChange={(e) => setBizGstinDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-prefix">Invoice prefix</label><input id="s-prefix" className="erp-input" value={bizPrefixDraft} onChange={(e) => setBizPrefixDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-po">PO prefix</label><input id="s-po" className="erp-input" value={poPrefixDraft} onChange={(e) => setPoPrefixDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-tax">Default GST %</label><input id="s-tax" type="number" min="0" max="28" className="erp-input" value={bizTaxDraft} onChange={(e) => setBizTaxDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-terms">Default payment terms</label><input id="s-terms" className="erp-input" value={payTermsDraft} onChange={(e) => setPayTermsDraft(e.target.value)} /></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="submit" className="erp-btn erp-btn--primary">Save business settings</button>
              </div>
            </form>
          </section>
        </ScrollSection>

        {/* 2. Configurable Master Data (PostgreSQL backed) */}
        <ScrollSection delay={60}>
          <section className="erp-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="erp-card__head" style={{ marginBottom: 0 }}>
              <div>
                <h2>Master data lists</h2>
                <p>Saved per business in PostgreSQL</p>
              </div>
            </div>

            <div>
              <strong style={{ display: 'block', fontSize: 12, color: '#475569', marginBottom: 8 }}>Product categories ({masterCats.length})</strong>
              <div className="erp-tag-list">
                {masterCats.map((cat) => (
                  <span key={cat.id} className="erp-tag-pill">
                    {cat.value}
                    <button type="button" aria-label={`Remove ${cat.value}`} onClick={() => onDeleteMasterData?.(cat.id)}>×</button>
                  </span>
                ))}
                {!masterCats.length && <span style={{ fontSize: 12, color: '#64748b' }}>No categories saved yet.</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input className="erp-input" style={{ flex: 1, height: 34 }} value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Add category..." />
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 34 }}
                  onClick={() => {
                    const v = newCat.trim();
                    if (!v) return;
                    onAddMasterData?.('CATEGORY', v);
                    setNewCat('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
              <strong style={{ display: 'block', fontSize: 12, color: '#475569', marginBottom: 8 }}>Units of measure ({masterUnits.length})</strong>
              <div className="erp-tag-list">
                {masterUnits.map((u) => (
                  <span key={u.id} className="erp-tag-pill">
                    {u.value}
                    <button type="button" aria-label={`Remove ${u.value}`} onClick={() => onDeleteMasterData?.(u.id)}>×</button>
                  </span>
                ))}
                {!masterUnits.length && <span style={{ fontSize: 12, color: '#64748b' }}>No units saved yet.</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input className="erp-input" style={{ flex: 1, height: 34 }} value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="Add unit..." />
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 34 }}
                  onClick={() => {
                    const v = newUnit.trim();
                    if (!v) return;
                    onAddMasterData?.('UNIT', v);
                    setNewUnit('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>
          </section>
        </ScrollSection>
      </div>

      {/* 3. Role & Permission Matrix */}
      <ScrollSection delay={90}>
        <section className="erp-card">
          <div className="erp-card__head">
            <div>
              <h2>Role permissions matrix</h2>
              <p>Exact workspace modules visible to each role (enforced server-side after backend integration)</p>
            </div>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Owner</th>
                  <th>Manager</th>
                  <th>Sales Staff</th>
                  <th>Purchasing Staff</th>
                </tr>
              </thead>
              <tbody>
                {ALL_MODULES.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.label}</strong></td>
                    {(['owner', 'manager', 'sales', 'purchasing'] as RoleKey[]).map((rk) => (
                      <td key={rk}>
                        <span className={`erp-badge ${ROLE_MODULES[rk].includes(m.id) ? 'erp-badge--ok' : 'erp-badge--muted'}`}>
                          {ROLE_MODULES[rk].includes(m.id) ? 'Allowed' : 'Hidden'}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </ScrollSection>
      {/* 4. Danger Zone — Delete Organization or Account via 6-digit OTP */}
      <ScrollSection delay={120}>
        <DangerZonePanel businessName={dataset.business.name} role={role} />
      </ScrollSection>
    </div>
  );
}
