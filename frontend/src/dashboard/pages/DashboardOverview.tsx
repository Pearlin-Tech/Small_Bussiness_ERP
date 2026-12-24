import React, { useMemo, useState } from 'react';
import { DashIcon } from '../components/IconsDash';
import {
  AnimatedValue,
  BarcodeMeter,
  ExpenseBars,
  OrderFunnel,
  RadialRankingGauge,
  RankedProgressList,
  RiseHeading,
  SalesAreaChart,
  Sparkline,
  SplitStatusBar,
  StockRing,
  ThresholdTrack,
  type SeriesPoint,
} from '../components/MotionPrimitives';
import { getRangeLabel, getRangeStart } from '../data/demoData';
import { formatINR, formatShortDate, getGreeting } from '../utils/format';
import type {
  BusinessDataset,
  ChartMetric,
  DateRangeKey,
  InvoiceStatus,
  ModuleId,
  QuickActionKind,
  UserSession,
} from '../types';

interface Props {
  dataset: BusinessDataset;
  session: UserSession;
  dateRange: DateRangeKey;
  customStart: string;
  loading: boolean;
  onNavigateModule: (mod: ModuleId) => void;
  onOpenAction: (kind: QuickActionKind) => void;
  onResetFilters: () => void;
  onQuickPayInvoice?: (id: string) => void;
}

export function DashboardOverview({
  dataset,
  session,
  dateRange,
  customStart,
  loading,
  onNavigateModule,
  onOpenAction,
  onResetFilters,
  onQuickPayInvoice,
}: Props) {
  const [chartMetric, setChartMetric] = useState<ChartMetric>('both');
  const [invTab, setInvTab] = useState<'All' | InvoiceStatus>('All');
  const [expenseCategory, setExpenseCategory] = useState<string>('All');
  const [infoTip, setInfoTip] = useState<string | null>(null);

  const rangeStart = useMemo(() => getRangeStart(dateRange, customStart), [dateRange, customStart]);

  const periodInvoices = useMemo(
    () => dataset.invoices.filter((i) => i.date >= rangeStart),
    [dataset.invoices, rangeStart]
  );

  const issuedInvoices = useMemo(
    () => periodInvoices.filter((i) => i.status !== 'Draft' && i.status !== 'Cancelled'),
    [periodInvoices]
  );

  const filteredExpenses = useMemo(
    () =>
      dataset.expenses.filter(
        (e) => e.date >= rangeStart && e.status === 'Posted' && (expenseCategory === 'All' || e.category === expenseCategory)
      ),
    [dataset.expenses, rangeStart, expenseCategory]
  );

  // Consistent KPIs computed live from records
  const totalSales = useMemo(() => issuedInvoices.reduce((s, i) => s + i.total, 0), [issuedInvoices]);
  const totalExpenses = useMemo(() => filteredExpenses.reduce((s, e) => s + e.amount, 0), [filteredExpenses]);
  const grossProfit = Math.max(0, totalSales - totalExpenses);
  const grossMargin = totalSales > 0 ? Math.round((grossProfit / totalSales) * 1000) / 10 : 0;

  const receivables = useMemo(() => {
    const invoiceDue = dataset.invoices
      .filter((i) => i.status !== 'Draft' && i.status !== 'Cancelled')
      .reduce((s, i) => s + Math.max(0, i.total - i.paidAmount), 0);
    const openingDue = dataset.customers
      .filter((c) => !c.archived)
      .reduce((s, c) => s + (c.openingBalance || 0), 0);
    return invoiceDue + openingDue;
  }, [dataset.invoices, dataset.customers]);
  const payables = useMemo(() => {
    const poDue = dataset.purchases
      .filter((p) => p.status !== 'Draft' && p.status !== 'Cancelled')
      .reduce((s, p) => s + Math.max(0, p.total - p.paidAmount), 0);
    const openingDue = dataset.suppliers
      .filter((sup) => !sup.archived)
      .reduce((s, sup) => s + (sup.openingBalance || 0), 0);
    return poDue + openingDue;
  }, [dataset.purchases, dataset.suppliers]);

  // Invoice split totals for Sypher 3-color bar
  const invSplit = useMemo(() => {
    const paid = dataset.invoices.filter((i) => i.status === 'Paid').reduce((s, i) => s + i.total, 0);
    const partial = dataset.invoices.filter((i) => i.status === 'Partial').reduce((s, i) => s + i.total, 0);
    const unpaid = dataset.invoices.filter((i) => i.status === 'Unpaid').reduce((s, i) => s + i.total, 0);
    const total = Math.max(paid + partial + unpaid, 1);
    return {
      paid,
      partial,
      unpaid,
      collectionPct: Math.round(((paid + partial * 0.5) / total) * 100),
    };
  }, [dataset.invoices]);

  const tabInvoices = useMemo(
    () => periodInvoices.filter((i) => invTab === 'All' || i.status === invTab),
    [periodInvoices, invTab]
  );

  const activeProducts = useMemo(
    () => dataset.products.filter((p) => p.active !== false),
    [dataset.products]
  );

  const stockCounts = useMemo(() => {
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const p of activeProducts) {
      if (p.stock <= 0) outOfStock += 1;
      else if (p.stock <= p.threshold) lowStock += 1;
      else inStock += 1;
    }
    const healthPct = activeProducts.length ? Math.round((inStock / activeProducts.length) * 100) : 0;
    return { inStock, lowStock, outOfStock, healthPct };
  }, [activeProducts]);

  const lowStockItems = useMemo(
    () => activeProducts.filter((p) => p.stock <= p.threshold).sort((a, b) => a.stock - b.stock),
    [activeProducts]
  );

  const chartSeries: SeriesPoint[] = useMemo(() => {
    const map = new Map<string, { sales: number; expenses: number }>();
    for (const inv of issuedInvoices) {
      const cur = map.get(inv.date) || { sales: 0, expenses: 0 };
      cur.sales += inv.total;
      map.set(inv.date, cur);
    }
    for (const exp of filteredExpenses) {
      const cur = map.get(exp.date) || { sales: 0, expenses: 0 };
      cur.expenses += exp.amount;
      map.set(exp.date, cur);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, vals]) => ({
        label: formatShortDate(date),
        sales: vals.sales,
        expenses: vals.expenses,
      }));
  }, [issuedInvoices, filteredExpenses]);

  const overdueCount = dataset.invoices.filter((i) => i.isOverdue).length;
  const salesSpark = useMemo(() => chartSeries.map((d) => d.sales), [chartSeries]);

  const expenseBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    for (const exp of dataset.expenses.filter((e) => e.date >= rangeStart && e.status === 'Posted')) {
      totals.set(exp.category, (totals.get(exp.category) || 0) + exp.amount);
    }
    return Array.from(totals.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [dataset.expenses, rangeStart]);

  const topCustomers = useMemo(() => {
    const totals = new Map<string, number>();
    for (const inv of issuedInvoices) {
      totals.set(inv.customerName, (totals.get(inv.customerName) || 0) + inv.total);
    }
    return Array.from(totals.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [issuedInvoices]);

  const topProducts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const inv of issuedInvoices) {
      for (const item of inv.items) {
        totals.set(item.productName, (totals.get(item.productName) || 0) + item.qty * item.unitPrice);
      }
    }
    return Array.from(totals.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [issuedInvoices]);

  // Real 5-stage invoice pipeline derived strictly from actual records
  // Stages are cumulative: each one is a subset of the stage before it, so the funnel only narrows.
  const funnelStages = useMemo(() => {
    const active = dataset.invoices.filter((i) => i.status !== 'Cancelled');
    const created = active.length;
    const issued = active.filter((i) => i.status !== 'Draft').length;
    const collected = active.filter((i) => i.status === 'Partial' || i.status === 'Paid').length;
    const settled = active.filter((i) => i.status === 'Paid').length;
    const share = (n: number) => (created ? Math.round((n / created) * 100) : 0);
    return [
      { label: 'Created', count: created, pct: share(created) },
      { label: 'Issued', count: issued, pct: share(issued) },
      { label: 'Collected', count: collected, pct: share(collected) },
      { label: 'Settled', count: settled, pct: share(settled) },
    ];
  }, [dataset.invoices]);

  // Sales total of issued invoices: the base for each customer's share in the ranking.
  const issuedTotal = useMemo(() => issuedInvoices.reduce((sum, inv) => sum + inv.total, 0), [issuedInvoices]);

  const firstName = session.name.split(' ')[0];

  const statusTone = (status: string) => {
    if (status === 'Paid' || status === 'Received' || status === 'Completed') return 'erp-badge--ok';
    if (status === 'Partial' || status === 'Ordered') return 'erp-badge--warn';
    if (status === 'Unpaid' || status === 'Reversed') return 'erp-badge--bad';
    return 'erp-badge--muted';
  };

  return (
    <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
      {/* Header Row */}
      <div className="erp-page-head">
        <div>
          <RiseHeading text={`${getGreeting()}, ${firstName}`} />
          <p>
            {dataset.business.name} · {getRangeLabel(dateRange)} overview
          </p>
        </div>
        <div className="erp-actions-row">
          {expenseCategory !== 'All' && (
            <button
              type="button"
              className="erp-btn erp-btn--sm"
              onClick={() => {
                setExpenseCategory('All');
                onResetFilters();
              }}
            >
              {DashIcon.refresh(13)} Reset
            </button>
          )}
          <button type="button" className="erp-btn erp-btn--sm" onClick={() => onOpenAction('product')}>
            {DashIcon.plus(13)} Product
          </button>
          <button type="button" className="erp-btn erp-btn--sm" onClick={() => onOpenAction('customer')}>
            {DashIcon.plus(13)} Customer
          </button>
          <button type="button" className="erp-btn erp-btn--sm" onClick={() => onOpenAction('expense')}>
            {DashIcon.plus(13)} Expense
          </button>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('invoice')}>
            {DashIcon.plus(15)} Create invoice
          </button>
        </div>
      </div>

      {/* Row 1: VANTUS 4 Balanced KPI Cards */}
      <section className="erp-kpi-grid erp-kpi-grid--4" aria-label="Core financial metrics">
        {[
          {
            id: 'sales',
            label: 'Total sales',
            value: totalSales,
            currency: true,
            sub: `${issuedInvoices.length} issued invoices`,
            delta: totalSales > 0 ? `${Math.round((issuedInvoices.reduce((s, i) => s + Math.min(i.paidAmount, i.total), 0) / totalSales) * 100)}% collected` : 'No sales yet',
            tone: totalSales > 0 ? 'erp-delta--up' : 'erp-delta--warn',
            info: 'Total value of issued invoices (excluding drafts) in the selected date range.',
          },
          {
            id: 'profit',
            label: 'Net operating surplus',
            value: grossProfit,
            currency: true,
            sub: `Margin ${grossMargin}%`,
            delta: grossProfit >= 0 ? 'Surplus' : 'Loss',
            tone: grossProfit >= 0 ? 'erp-delta--up' : 'erp-delta--warn',
            info: 'Issued sales minus posted operating expenses in the selected period.',
          },
          {
            id: 'receivables',
            label: 'Customer receivables',
            value: receivables,
            currency: true,
            sub: `${dataset.invoices.filter((i) => i.status === 'Unpaid' || i.status === 'Partial').length} open invoices`,
            delta: overdueCount ? `${overdueCount} overdue` : receivables > 0 ? 'Not yet due' : 'All clear',
            tone: overdueCount ? 'erp-delta--warn' : 'erp-delta--up',
            info: 'Total unpaid balance across issued customer invoices.',
          },
          {
            id: 'payables',
            label: 'Supplier payables',
            value: payables,
            currency: true,
            sub: `${dataset.purchases.filter((p) => p.total > p.paidAmount).length} open POs`,
            delta: payables > 0 ? 'To pay' : 'All clear',
            tone: payables > 0 ? 'erp-delta--warn' : 'erp-delta--up',
            info: 'Remaining balance owed to suppliers on open purchase orders.',
          },
        ].map((card, idx) => (
          <article key={card.id} className="erp-card erp-card--hover erp-kpi" style={{ animationDelay: `${idx * 45}ms` }}>
            {loading ? (
              <>
                <div className="erp-skeleton" style={{ height: 13, width: '50%' }} />
                <div className="erp-skeleton" style={{ height: 26, width: '70%' }} />
                <div className="erp-skeleton" style={{ height: 14, width: '100%' }} />
              </>
            ) : (
              <>
                <div className="erp-kpi__top">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        display: 'inline-grid',
                        placeItems: 'center',
                        flexShrink: 0,
                        background:
                          card.id === 'sales' ? '#f0fdfa' : card.id === 'profit' ? '#ecfdf5' : card.id === 'receivables' ? '#fffbeb' : '#fef2f2',
                        color:
                          card.id === 'sales' ? '#0d9488' : card.id === 'profit' ? '#059669' : card.id === 'receivables' ? '#d97706' : '#dc2626',
                      }}
                    >
                      {card.id === 'sales'
                        ? DashIcon.trendingUp(15)
                        : card.id === 'profit'
                          ? DashIcon.wallet(15)
                          : card.id === 'receivables'
                            ? DashIcon.customers(15)
                            : DashIcon.suppliers(15)}
                    </span>
                    <span className="erp-kpi__label">{card.label}</span>
                  </div>
                  <button type="button" className="erp-kpi__info" aria-label={card.info} onClick={() => setInfoTip(infoTip === card.id ? null : card.id)}>
                    {DashIcon.info(14)}
                  </button>
                </div>
                <div className="erp-kpi__value">
                  <AnimatedValue value={card.value} currency={card.currency} />
                </div>
                <div className="erp-kpi__foot">
                  <span style={{ fontSize: 12, color: '#64748b' }}>{card.sub}</span>
                  <span className={`erp-delta ${card.tone}`}>{card.delta}</span>
                </div>
                {infoTip === card.id && (
                  <p style={{ fontSize: 11.5, color: '#475569', background: '#f8fafc', padding: '6px 8px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    {card.info}
                  </p>
                )}
              </>
            )}
          </article>
        ))}
      </section>

      {/* Row 2: Sypher Operational Split (Left 7: Micro-Gauges + Compact Chart + Costs | Right 5: Live Invoices Panel) */}
      <div className="erp-grid-12">
        <section className="erp-card erp-col-7" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Sypher 3 Micro-Gauges Strip */}
          <div className="erp-micro-strip">
            <div className="erp-micro-gauge">
              <span className="erp-micro-gauge__label">Collection Rate</span>
              <span className="erp-micro-gauge__val erp-tabular">{invSplit.collectionPct}%</span>
              <BarcodeMeter pct={invSplit.collectionPct} />
            </div>
            <div className="erp-micro-gauge">
              <span className="erp-micro-gauge__label">Stock Health</span>
              <span className="erp-micro-gauge__val erp-tabular">
                {stockCounts.healthPct}%
                <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>
                  {stockCounts.inStock}/{dataset.products.length}
                </span>
              </span>
              <ThresholdTrack pct={stockCounts.healthPct} />
            </div>
            <div className="erp-micro-gauge">
              <span className="erp-micro-gauge__label">Period Invoices</span>
              <span className="erp-micro-gauge__val erp-tabular">
                {issuedInvoices.length}
                <span className="erp-delta erp-delta--up" style={{ fontSize: 10.5 }}>Active</span>
              </span>
              <Sparkline data={salesSpark.length ? salesSpark : [1, 3, 2, 4]} color="#10B981" width={120} height={24} />
            </div>
          </div>

          {/* Compact Revenue & Costs Chart */}
          <div>
            <div className="erp-card__head" style={{ marginBottom: 8 }}>
              <div>
                <h2>Revenue & costs</h2>
                <p>Hover or use arrow keys · Compact pulse view</p>
              </div>
              <div className="erp-seg-group" role="tablist" aria-label="Chart metric">
                {(['both', 'sales', 'expenses'] as ChartMetric[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={chartMetric === m}
                    className={`erp-seg-btn ${chartMetric === m ? 'erp-seg-btn--active' : ''}`}
                    onClick={() => setChartMetric(m)}
                  >
                    {m === 'both' ? 'All' : m === 'sales' ? 'Sales' : 'Costs'}
                  </button>
                ))}
              </div>
            </div>

            <SalesAreaChart key={`${chartMetric}-${dateRange}`} data={chartSeries} metric={chartMetric} loading={loading} />

            <div className="erp-legend">
              <span><i style={{ background: '#10B981' }} />Revenue</span>
              <span><i style={{ background: '#E11D48' }} />Costs</span>
              {chartMetric === 'both' && <span><i style={{ background: '#0F172A' }} />Net surplus</span>}
            </div>
          </div>

          {/* Compact Costs by Category (Sypher) */}
          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
            <div className="erp-card__head" style={{ marginBottom: 8 }}>
              <h2>Costs by category</h2>
              {expenseCategory !== 'All' && (
                <button type="button" className="erp-btn erp-btn--sm" onClick={() => setExpenseCategory('All')}>
                  Clear
                </button>
              )}
            </div>
            <ExpenseBars items={expenseBreakdown} selected={expenseCategory} onSelect={setExpenseCategory} />
          </div>
        </section>

        {/* Right 5: Sypher Live Invoices Panel */}
        <section className="erp-card erp-col-5" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="erp-card__head" style={{ marginBottom: 0 }}>
            <div>
              <h2>Invoices</h2>
              <p>Live collection split & inline actions</p>
            </div>
            <button type="button" className="erp-btn erp-btn--sm" onClick={() => onNavigateModule('invoices')}>
              View all
            </button>
          </div>

          <div className="erp-inv-summary">
            <div className="erp-inv-stat">
              <span>Paid</span>
              <strong className="erp-tabular">{formatINR(invSplit.paid)}</strong>
            </div>
            <div className="erp-inv-stat">
              <span>Partial</span>
              <strong className="erp-tabular">{formatINR(invSplit.partial)}</strong>
            </div>
            <div className="erp-inv-stat">
              <span>Unpaid</span>
              <strong className="erp-tabular">{formatINR(invSplit.unpaid)}</strong>
            </div>
          </div>

          <SplitStatusBar
            segments={[
              { label: 'Paid', value: invSplit.paid, color: '#10B981' },
              { label: 'Partial', value: invSplit.partial, color: '#F59E0B' },
              { label: 'Unpaid', value: invSplit.unpaid, color: '#E11D48' },
            ]}
          />

          {/* Animated Status Tabs */}
          <div className="erp-seg-group" role="tablist" aria-label="Invoice status filter" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
            {(['All', 'Unpaid', 'Partial', 'Paid', 'Draft'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={invTab === tab}
                className={`erp-seg-btn ${invTab === tab ? 'erp-seg-btn--active' : ''}`}
                onClick={() => setInvTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          <div key={invTab} className="erp-list">
            {tabInvoices.slice(0, 6).map((inv, idx) => (
              <div key={inv.id} className="erp-list-row erp-row-enter" style={{ animationDelay: `${idx * 30}ms` }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {inv.customerName}
                  </strong>
                  <span>{inv.number} · {formatShortDate(inv.date)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                  <strong className="erp-tabular" style={{ fontSize: 12.5 }}>{formatINR(inv.total)}</strong>
                  {(inv.status === 'Unpaid' || inv.status === 'Partial') && onQuickPayInvoice ? (
                    <button
                      type="button"
                      className="erp-btn erp-btn--sm"
                      onClick={() => onQuickPayInvoice(inv.id)}
                      title="Mark paid and record payment"
                    >
                      Pay
                    </button>
                  ) : (
                    <span className={`erp-badge ${statusTone(inv.status)}`}>{inv.status}</span>
                  )}
                </div>
              </div>
            ))}
            {!tabInvoices.length && (
              <div className="erp-empty-box">
                <span>No {invTab.toLowerCase()} invoices in this period.</span>
              </div>
            )}
          </div>

          {/* Inline Stock Alert Mini Strip */}
          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 12, marginTop: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <StockRing inStock={stockCounts.inStock} lowStock={stockCounts.lowStock} outOfStock={stockCounts.outOfStock} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <strong style={{ fontSize: 13 }}>Low stock alerts ({lowStockItems.length})</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  {lowStockItems.slice(0, 2).map((i) => i.name).join(', ') || 'All SKUs healthy'}
                </span>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  <button type="button" className="erp-btn erp-btn--sm" onClick={() => onNavigateModule('inventory')}>
                    Inventory
                  </button>
                  <button type="button" className="erp-btn erp-btn--sm" onClick={() => onOpenAction('purchase')}>
                    Reorder
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: VANTUS Ranking Gauge + Pipeline Funnel */}
      <div className="erp-grid-12">
        <section className="erp-card erp-col-4">
          <div className="erp-card__head">
            <h2>Customer ranking</h2>
          </div>
          <RadialRankingGauge items={topCustomers} total={issuedTotal} />
        </section>

        <section className="erp-card erp-col-8">
          <div className="erp-card__head">
            <div>
              <h2>Sales pipeline funnel</h2>
              <p>From customer inquiries to settled invoices</p>
            </div>
            <button type="button" className="erp-btn erp-btn--sm" onClick={() => onOpenAction('purchase')}>
              {DashIcon.plus(13)} Purchase order
            </button>
          </div>
          <OrderFunnel stages={funnelStages} />
        </section>
      </div>

      {/* Row 4: VANTUS Top 5 Customers & Top 5 Products Diagonal Ranked Bars */}
      <div className="erp-grid-12">
        <section className="erp-card erp-col-6">
          <div className="erp-card__head">
            <h2>Top 5 customers</h2>
            <button type="button" className="erp-btn erp-btn--sm" onClick={() => onNavigateModule('customers')}>
              Directory
            </button>
          </div>
          <RankedProgressList items={topCustomers} accent="cyan" />
        </section>

        <section className="erp-card erp-col-6">
          <div className="erp-card__head">
            <h2>Top 5 products</h2>
            <button type="button" className="erp-btn erp-btn--sm" onClick={() => onNavigateModule('products')}>
              Catalog
            </button>
          </div>
          <RankedProgressList items={topProducts} accent="teal" />
        </section>
      </div>
    </div>
  );
}
