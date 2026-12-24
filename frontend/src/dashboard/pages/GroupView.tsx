import React from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { useLoad, View } from '../components/ViewKit';

type Row = { id: string; name: string; city: string; currency: string; invoices: number; sales: number; expenses: number; receivable: number; payable: number; stockValue: number; lowStock: number };
type Totals = Record<string, { sales: number; expenses: number; receivable: number; payable: number; stockValue: number }>;
const money = (v: number, currency: string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(v);

export function GroupView({ isLive, from, to, currentId, onSwitch }: { isLive: boolean; from?: string; to?: string; currentId?: string; onSwitch: (id: string) => void }) {
  const { data, error, reload } = useLoad<{ businesses: Row[]; totals: Totals }>(() => workspaceApi.groupOverview({ from, to }), [from, to], isLive);
  // One scale per currency, so bar lengths can be compared.
  const max = (cur: string) => Math.max(1, ...(data?.businesses || []).filter((b) => b.currency === cur).flatMap((b) => [b.sales, b.expenses]));
  return (
    <View title="All businesses" intro="Every business you own, side by side. Sales and expenses follow the dates above; dues and stock are as of today." isLive={isLive} loading={!data} error={error} onRetry={reload}>
      {data && (
        <>
          {Object.entries(data.totals).map(([cur, t]) => (
            <section key={cur} className="erp-summary-strip" aria-label={`Totals in ${cur}`}>
              {([['Sales', t.sales], ['Expenses', t.expenses], ['Customers owe', t.receivable], ['Owed to suppliers', t.payable], ['Stock at cost', t.stockValue]] as const).map(([l, v]) => <div key={l} className="erp-mini-stat"><span>{l}</span><strong className="erp-tabular">{money(v, cur)}</strong><small>{cur}, all businesses</small></div>)}
            </section>))}
          {data.businesses.length === 1 && <div className="x-note">You own one business, so there is nothing to compare yet. Others you own will appear here.</div>}
          <section className="erp-card">
            <div className="erp-table-wrap"><table className="erp-table"><thead><tr><th>Business</th><th style={{ minWidth: 190 }}>Sales and expenses</th><th className="erp-num">Customers owe</th><th className="erp-num">Owed to suppliers</th><th className="erp-num">Stock at cost</th><th className="erp-num">Low stock</th><th /></tr></thead>
              <tbody>{data.businesses.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.name}</strong><div className="x-hint">{b.city}</div></td>
                  <td><div className="x-stack" style={{ gap: 6 }}>
                    <div><div className="grp-bar" style={{ width: `${(b.sales / max(b.currency)) * 100}%` }} /><span className="x-hint">Sales {money(b.sales, b.currency)}, {b.invoices} invoices</span></div>
                    <div><div className="grp-bar grp-bar--b" style={{ width: `${(b.expenses / max(b.currency)) * 100}%` }} /><span className="x-hint">Expenses {money(b.expenses, b.currency)}</span></div>
                  </div></td>
                  <td className="erp-num">{money(b.receivable, b.currency)}</td><td className="erp-num">{money(b.payable, b.currency)}</td><td className="erp-num">{money(b.stockValue, b.currency)}</td><td className="erp-num">{b.lowStock}</td>
                  <td>{b.id === currentId ? <span className="erp-badge erp-badge--info">Open now</span> : <button type="button" className="erp-btn erp-btn--sm" onClick={() => onSwitch(b.id)}>Open</button>}</td>
                </tr>))}</tbody></table></div>
          </section>
        </>
      )}
    </View>
  );
}
