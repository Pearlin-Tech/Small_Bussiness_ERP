import React, { useEffect, useState } from 'react';
import { DashIcon } from '../components/IconsDash';
import { RiseHeading } from '../components/MotionPrimitives';
import { workspaceApi } from '../../lib/workspaceApi';
import { downloadCSV, formatINR } from '../utils/format';
import { printReportPdf } from '../utils/reportPdf';
import type { Business } from '../types';

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
  isSystem?: boolean;
  debit?: number;
  credit?: number;
  balance?: number;
}

interface JournalRow {
  id: string;
  number: string;
  date: string;
  memo: string;
  refType: string;
  createdByName: string;
  total: number;
  lines: { accountCode: string; accountName: string; debit: number; credit: number }[];
}

interface Props {
  business: Business;
  isLive: boolean;
}

export function AccountingView({ business, isLive }: Props) {
  const [tab, setTab] = useState<'trial' | 'pnl' | 'balance' | 'journals'>('trial');
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [trial, setTrial] = useState<AccountRow[]>([]);
  const [totals, setTotals] = useState({ totalDebit: 0, totalCredit: 0, balanced: true });
  const [pnl, setPnl] = useState<{ totalIncome: number; totalExpenses: number; netProfit: number; incomeRows: AccountRow[]; expenseRows: AccountRow[] }>({
    totalIncome: 0,
    totalExpenses: 0,
    netProfit: 0,
    incomeRows: [],
    expenseRows: [],
  });
  const [bs, setBs] = useState<{ totalAssets: number; totalLiabilities: number; totalEquity: number; assets: AccountRow[]; liabilities: AccountRow[]; equity: AccountRow[] }>({
    totalAssets: 0,
    totalLiabilities: 0,
    totalEquity: 0,
    assets: [],
    liabilities: [],
    equity: [],
  });
  const [journals, setJournals] = useState<JournalRow[]>([]);
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');

  // Journal Entry modal (multi-line double-entry)
  const [jeOpen, setJeOpen] = useState(false);
  const [jeMemo, setJeMemo] = useState('');
  const [jeDate, setJeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [jeLines, setJeLines] = useState<{ accountId: string; debit: string; credit: string }[]>([
    { accountId: '', debit: '1000', credit: '0' },
    { accountId: '', debit: '0', credit: '1000' },
  ]);

  // New Account modal
  const [accOpen, setAccOpen] = useState(false);
  const [accForm, setAccForm] = useState({ code: '', name: '', type: 'EXPENSE' as AccountRow['type'] });

  const load = React.useCallback(async () => {
    if (!isLive) return;
    try {
      const data = await workspaceApi.accountingOverview();
      const accs: AccountRow[] = data.accounts || [];
      setAccounts(accs);
      setTrial(data.trialBalance || []);
      setTotals(data.totals || { totalDebit: 0, totalCredit: 0, balanced: true });
      setPnl(data.pnl || { totalIncome: 0, totalExpenses: 0, netProfit: 0, incomeRows: [], expenseRows: [] });
      setBs(data.balanceSheet || { totalAssets: 0, totalLiabilities: 0, totalEquity: 0, assets: [], liabilities: [], equity: [] });
      setJournals(data.journals || []);
      if (accs.length) {
        setJeLines((prev) =>
          prev.map((ln, idx) => ({
            ...ln,
            accountId: ln.accountId || accs[Math.min(idx, accs.length - 1)]?.id || '',
          }))
        );
      }
      setErr('');
    } catch {
      setErr('Could not load accounting data. Please try again.');
    }
  }, [isLive]);

  useEffect(() => {
    load();
  }, [load]);

  const showOk = (m: string) => {
    setNotice(m);
    setErr('');
    window.setTimeout(() => setNotice(''), 2800);
  };

  const jeTotalDr = jeLines.reduce((s, l) => s + Math.max(0, Number(l.debit) || 0), 0);
  const jeTotalCr = jeLines.reduce((s, l) => s + Math.max(0, Number(l.credit) || 0), 0);
  const jeBalanced = jeTotalDr > 0 && Math.abs(jeTotalDr - jeTotalCr) < 0.01;

  const submitJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = jeLines.map((l) => ({
      accountId: l.accountId,
      debit: Math.max(0, Number(l.debit) || 0),
      credit: Math.max(0, Number(l.credit) || 0),
    }));
    if (!jeMemo.trim() || cleaned.length < 2 || cleaned.some((l) => !l.accountId)) {
      setErr('Enter a memo and select an account for each line (minimum 2 lines).');
      return;
    }
    if (!jeBalanced) {
      setErr('Total debits must equal total credits and be greater than zero.');
      return;
    }
    try {
      await workspaceApi.postJournal({
        date: jeDate,
        memo: jeMemo.trim(),
        lines: cleaned,
      });
      setJeOpen(false);
      setJeMemo('');
      setJeLines([
        { accountId: accounts[0]?.id || '', debit: '1000', credit: '0' },
        { accountId: accounts[1]?.id || accounts[0]?.id || '', debit: '0', credit: '1000' },
      ]);
      await load();
      showOk('Journal entry posted.');
    } catch (ex: any) {
      setErr(ex?.message || 'Could not post journal entry.');
    }
  };

  const submitAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accForm.code.trim() || accForm.name.trim().length < 2) {
      setErr('Enter an account code and name.');
      return;
    }
    try {
      await workspaceApi.addAccount({ code: accForm.code.trim(), name: accForm.name.trim(), type: accForm.type });
      setAccOpen(false);
      setAccForm({ code: '', name: '', type: 'EXPENSE' });
      await load();
      showOk('Account added to Chart of Accounts.');
    } catch (ex: any) {
      setErr(ex?.message || 'Could not add account.');
    }
  };

  const exportTrial = (format: 'csv' | 'pdf') => {
    const cols = ['Code', 'Account', 'Type', 'Debit', 'Credit', 'Balance'];
    const rows = trial.map((a) => [a.code, a.name, a.type, a.debit || 0, a.credit || 0, a.balance || 0]);
    if (format === 'csv') downloadCSV(`${business.id}-trial-balance.csv`, cols, rows);
    else printReportPdf({ title: 'Trial Balance', business, columns: cols, rows: rows.map((r) => [r[0], r[1], r[2], formatINR(Number(r[3])), formatINR(Number(r[4])), formatINR(Number(r[5]))]) });
  };

  const exportPnl = (format: 'csv' | 'pdf') => {
    const cols = ['Section', 'Code', 'Account', 'Amount'];
    const rows = [
      ...pnl.incomeRows.map((a) => ['Income', a.code, a.name, a.balance || 0]),
      ...pnl.expenseRows.map((a) => ['Expense', a.code, a.name, a.balance || 0]),
      ['Summary', '', 'Net Profit', pnl.netProfit],
    ];
    if (format === 'csv') downloadCSV(`${business.id}-profit-loss.csv`, cols, rows);
    else printReportPdf({ title: 'Profit & Loss Statement', business, columns: cols, rows: rows.map((r) => [r[0], r[1], r[2], formatINR(Number(r[3]))]) });
  };

  const exportBalanceSheet = (format: 'csv' | 'pdf') => {
    const cols = ['Section', 'Code', 'Account', 'Balance'];
    const rows = [
      ...bs.assets.map((a) => ['Asset', a.code, a.name, a.balance || 0]),
      ...bs.liabilities.map((a) => ['Liability', a.code, a.name, a.balance || 0]),
      ...bs.equity.map((a) => ['Equity', a.code, a.name, a.balance || 0]),
      ['Equity', '', 'Current Net Profit', pnl.netProfit],
    ];
    if (format === 'csv') downloadCSV(`${business.id}-balance-sheet.csv`, cols, rows);
    else printReportPdf({ title: 'Balance Sheet', business, columns: cols, rows: rows.map((r) => [r[0], r[1], r[2], formatINR(Number(r[3]))]) });
  };

  const handleHeaderExport = (format: 'csv' | 'pdf') => {
    if (tab === 'pnl') return exportPnl(format);
    if (tab === 'balance') return exportBalanceSheet(format);
    return exportTrial(format);
  };

  return (
    <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
      <div className="erp-page-head">
        <div>
          <RiseHeading text="Accounting & General Ledger" />
          <p>Owner &amp; Manager only · Chart of Accounts, double-entry Journals, Trial Balance, P&amp;L, and Balance Sheet.</p>
        </div>
        <div className="erp-actions-row">
          <button type="button" className="erp-btn erp-btn--sm" onClick={() => handleHeaderExport('csv')} title="Export current statement as CSV">{DashIcon.download(13)} CSV</button>
          <button type="button" className="erp-btn erp-btn--sm" onClick={() => handleHeaderExport('pdf')} title="Export current statement as PDF">{DashIcon.printer(13)} PDF</button>
          <button type="button" className="erp-btn erp-btn--sm" onClick={() => setAccOpen(true)}>{DashIcon.plus(13)} Account</button>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => setJeOpen(true)}>{DashIcon.plus(15)} Journal entry</button>
        </div>
      </div>

      {notice && <div className="erp-card" role="status" style={{ background: '#f0fdfa', borderColor: '#99f6e4', fontSize: 13, color: '#0f766e', padding: '10px 14px' }}>{notice}</div>}
      {err && <div className="erp-card" role="alert" style={{ background: '#fef2f2', borderColor: '#fecaca', fontSize: 13, color: '#b91c1c', padding: '10px 14px' }}>{err}</div>}

      <section className="erp-summary-strip">
        <div className="erp-mini-stat"><span>Total assets</span><strong className="erp-tabular">{formatINR(bs.totalAssets)}</strong><small>Cash, AR &amp; inventory</small></div>
        <div className="erp-mini-stat"><span>Total liabilities</span><strong className="erp-tabular" style={{ color: '#b45309' }}>{formatINR(bs.totalLiabilities)}</strong><small>AP &amp; taxes</small></div>
        <div className="erp-mini-stat"><span>Net profit (P&amp;L)</span><strong className="erp-tabular" style={{ color: pnl.netProfit >= 0 ? '#047857' : '#b91c1c' }}>{formatINR(pnl.netProfit)}</strong><small>Income − expenses</small></div>
        <div className="erp-mini-stat"><span>Journal entries</span><strong className="erp-tabular">{journals.length}</strong><small>{accounts.length} active accounts</small></div>
      </section>

      <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
        {[
          { id: 'trial', label: 'Trial Balance' },
          { id: 'pnl', label: 'Profit & Loss' },
          { id: 'balance', label: 'Balance Sheet' },
          { id: 'journals', label: `Journals (${journals.length})` },
        ].map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`erp-seg-btn ${tab === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setTab(t.id as typeof tab)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'trial' && (
        <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Code</th><th>Account</th><th>Type</th><th className="erp-num">Debit</th><th className="erp-num">Credit</th><th className="erp-num">Balance</th></tr></thead>
              <tbody>
                {trial.map((a) => (
                  <tr key={a.id} className="erp-hover-row">
                    <td><code>{a.code}</code></td>
                    <td>
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {a.name}
                        {a.isSystem && <span className="erp-badge erp-badge--info" style={{ fontSize: 10 }}>System</span>}
                      </strong>
                    </td>
                    <td><span className="erp-badge erp-badge--muted">{a.type}</span></td>
                    <td className="erp-num">{formatINR(a.debit || 0)}</td>
                    <td className="erp-num">{formatINR(a.credit || 0)}</td>
                    <td className="erp-num"><strong>{formatINR(a.balance || 0)}</strong></td>
                  </tr>
                ))}
                <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
                  <td colSpan={3}>Totals</td>
                  <td className="erp-num">{formatINR(totals.totalDebit)}</td>
                  <td className="erp-num">{formatINR(totals.totalCredit)}</td>
                  <td className="erp-num">
                    <span className={`erp-badge ${totals.balanced ? 'erp-badge--ok' : 'erp-badge--warn'}`}>
                      {totals.balanced ? 'Balanced' : 'Diff ' + formatINR(Math.abs(totals.totalDebit - totals.totalCredit))}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'pnl' && (
        <div className="erp-settings-grid">
          <section className="erp-card">
            <div className="erp-card__head"><div><h2>Income</h2><p>Revenue accounts</p></div><strong style={{ color: '#047857' }}>{formatINR(pnl.totalIncome)}</strong></div>
            {pnl.incomeRows.map((a) => (
              <div key={a.id} className="erp-list-row"><span>{a.code} · {a.name}</span><strong>{formatINR(a.balance || 0)}</strong></div>
            ))}
          </section>
          <section className="erp-card">
            <div className="erp-card__head"><div><h2>Expenses</h2><p>COGS, operating &amp; payroll</p></div><strong style={{ color: '#b91c1c' }}>{formatINR(pnl.totalExpenses)}</strong></div>
            {pnl.expenseRows.map((a) => (
              <div key={a.id} className="erp-list-row"><span>{a.code} · {a.name}</span><strong>{formatINR(a.balance || 0)}</strong></div>
            ))}
          </section>
        </div>
      )}

      {tab === 'balance' && (
        <div className="erp-settings-grid">
          <section className="erp-card">
            <div className="erp-card__head"><div><h2>Assets</h2></div><strong>{formatINR(bs.totalAssets)}</strong></div>
            {bs.assets.map((a) => (
              <div key={a.id} className="erp-list-row"><span>{a.code} · {a.name}</span><strong>{formatINR(a.balance || 0)}</strong></div>
            ))}
          </section>
          <section className="erp-card">
            <div className="erp-card__head"><div><h2>Liabilities &amp; Equity</h2></div><strong>{formatINR(bs.totalLiabilities + bs.totalEquity)}</strong></div>
            {bs.liabilities.map((a) => (
              <div key={a.id} className="erp-list-row"><span>{a.code} · {a.name}</span><strong>{formatINR(a.balance || 0)}</strong></div>
            ))}
            {bs.equity.map((a) => (
              <div key={a.id} className="erp-list-row"><span>{a.code} · {a.name}</span><strong>{formatINR(a.balance || 0)}</strong></div>
            ))}
            <div className="erp-list-row" style={{ borderTop: '1px solid #e2e8f0', marginTop: 6 }}>
              <strong>Current Net Profit</strong>
              <strong style={{ color: pnl.netProfit >= 0 ? '#047857' : '#b91c1c' }}>{formatINR(pnl.netProfit)}</strong>
            </div>
          </section>
        </div>
      )}

      {tab === 'journals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {journals.map((j) => (
            <section key={j.id} className="erp-card erp-row-enter">
              <div className="erp-card__head">
                <div><h2>{j.number} · {j.memo}</h2><p>{j.date} · Posted by {j.createdByName}</p></div>
                <strong>{formatINR(j.total)}</strong>
              </div>
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead><tr><th>Account</th><th className="erp-num">Debit</th><th className="erp-num">Credit</th></tr></thead>
                  <tbody>
                    {j.lines.map((l, idx) => (
                      <tr key={idx}>
                        <td><code>{l.accountCode}</code> {l.accountName}</td>
                        <td className="erp-num">{l.debit > 0 ? formatINR(l.debit) : '—'}</td>
                        <td className="erp-num">{l.credit > 0 ? formatINR(l.credit) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          {!journals.length && <section className="erp-card"><div className="erp-empty-box"><span>No manual journal entries posted yet. Click <strong>Journal entry</strong> to add one.</span></div></section>}
        </div>
      )}

      {jeOpen && (
        <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setJeOpen(false)}>
          <form className="erp-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()} onSubmit={submitJournal}>
            <div className="erp-modal__head">
              <h2>Post double-entry journal</h2>
              <button type="button" className="erp-icon-btn" onClick={() => setJeOpen(false)} aria-label="Close">{DashIcon.x(18)}</button>
            </div>
            <div className="erp-form-grid">
              <div className="erp-field"><label htmlFor="je-date">Date</label><input id="je-date" type="date" className="erp-input" value={jeDate} onChange={(e) => setJeDate(e.target.value)} /></div>
              <div className="erp-field"><label htmlFor="je-memo">Memo *</label><input id="je-memo" className="erp-input" placeholder="e.g. Owner capital infusion" value={jeMemo} onChange={(e) => setJeMemo(e.target.value)} /></div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 110px 36px', gap: 8, fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                <span>Account</span><span>Debit (₹)</span><span>Credit (₹)</span><span />
              </div>
              {jeLines.map((ln, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 110px 36px', gap: 8, alignItems: 'center' }}>
                  <select
                    className="erp-input"
                    value={ln.accountId}
                    onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, accountId: e.target.value } : x)))}
                    aria-label={`Line ${idx + 1} account`}
                  >
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="erp-input"
                    value={ln.debit}
                    onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, debit: e.target.value } : x)))}
                    aria-label={`Line ${idx + 1} debit`}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="erp-input"
                    value={ln.credit}
                    onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, credit: e.target.value } : x)))}
                    aria-label={`Line ${idx + 1} credit`}
                  />
                  <button
                    type="button"
                    className="erp-icon-btn"
                    disabled={jeLines.length <= 2}
                    onClick={() => setJeLines((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove line"
                  >
                    {DashIcon.x(15)}
                  </button>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  onClick={() => setJeLines((prev) => [...prev, { accountId: accounts[0]?.id || '', debit: '0', credit: '0' }])}
                >
                  {DashIcon.plus(13)} Add line
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                  <span>Dr: <strong>{formatINR(jeTotalDr)}</strong></span>
                  <span>Cr: <strong>{formatINR(jeTotalCr)}</strong></span>
                  <span className={`erp-badge ${jeBalanced ? 'erp-badge--ok' : 'erp-badge--warn'}`}>
                    {jeBalanced ? 'Balanced' : `Diff ${formatINR(Math.abs(jeTotalDr - jeTotalCr))}`}
                  </span>
                </div>
              </div>
            </div>
            <div className="erp-modal__foot">
              <button type="button" className="erp-btn" onClick={() => setJeOpen(false)}>Cancel</button>
              <button type="submit" className="erp-btn erp-btn--primary" disabled={!jeBalanced}>Post balanced entry</button>
            </div>
          </form>
        </div>
      )}

      {accOpen && (
        <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setAccOpen(false)}>
          <form className="erp-modal" onClick={(e) => e.stopPropagation()} onSubmit={submitAccount}>
            <div className="erp-modal__head">
              <h2>Add account to Chart of Accounts</h2>
              <button type="button" className="erp-icon-btn" onClick={() => setAccOpen(false)} aria-label="Close">{DashIcon.x(18)}</button>
            </div>
            <div className="erp-form-grid">
              <div className="erp-field"><label htmlFor="ac-code">Code *</label><input id="ac-code" className="erp-input" placeholder="5300" value={accForm.code} onChange={(e) => setAccForm((f) => ({ ...f, code: e.target.value }))} /></div>
              <div className="erp-field">
                <label htmlFor="ac-type">Type</label>
                <select id="ac-type" className="erp-input" value={accForm.type} onChange={(e) => setAccForm((f) => ({ ...f, type: e.target.value as AccountRow['type'] }))}>
                  <option value="ASSET">Asset</option>
                  <option value="LIABILITY">Liability</option>
                  <option value="EQUITY">Equity</option>
                  <option value="INCOME">Income</option>
                  <option value="EXPENSE">Expense</option>
                </select>
              </div>
              <div className="erp-field erp-field--full"><label htmlFor="ac-name">Account name *</label><input id="ac-name" className="erp-input" placeholder="Marketing Expenses" value={accForm.name} onChange={(e) => setAccForm((f) => ({ ...f, name: e.target.value }))} /></div>
            </div>
            <div className="erp-modal__foot">
              <button type="button" className="erp-btn" onClick={() => setAccOpen(false)}>Cancel</button>
              <button type="submit" className="erp-btn erp-btn--primary">Add account</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
