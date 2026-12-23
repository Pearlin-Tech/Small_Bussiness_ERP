import React, { useEffect, useState } from 'react';
import { DashIcon } from '../components/IconsDash';
import { RiseHeading } from '../components/MotionPrimitives';
import { workspaceApi } from '../../lib/workspaceApi';
import type { Product } from '../types';

interface WarehouseRow {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  isDefault: boolean;
  active: boolean;
  totalUnits: number;
  skuCount: number;
}

interface StockRow {
  id: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  threshold: number;
}

interface BatchRow {
  id: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  sku: string;
  productName: string;
  batchNo: string;
  expiryDate: string | null;
  quantity: number;
  expiringSoon: boolean;
  expired: boolean;
}

interface BomRow {
  id: string;
  name: string;
  finishedProductId: string;
  finishedProductName: string;
  yieldQty: number;
  items: { rawProductId: string; rawProductName: string; qtyRequired: number }[];
}

interface Props {
  products: Product[];
  isLive: boolean;
  onStockChanged?: () => void;
}

export function WarehousesView({ products, isLive, onStockChanged }: Props) {
  const [tab, setTab] = useState<'warehouses' | 'transfer' | 'batches' | 'bom'>('warehouses');
  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [stocks, setStocks] = useState<StockRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [recipes, setRecipes] = useState<BomRow[]>([]);
  const [selectedWh, setSelectedWh] = useState<string>('ALL');
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');

  // Create warehouse modal
  const [whOpen, setWhOpen] = useState(false);
  const [whForm, setWhForm] = useState({ code: '', name: '', city: '', address: '', isDefault: false });

  // Transfer form
  const [trProd, setTrProd] = useState('');
  const [trFrom, setTrFrom] = useState('');
  const [trTo, setTrTo] = useState('');
  const [trQty, setTrQty] = useState('5');
  const [trNote, setTrNote] = useState('');

  // Batch form
  const [btWh, setBtWh] = useState('');
  const [btProd, setBtProd] = useState('');
  const [btNo, setBtNo] = useState('');
  const [btExp, setBtExp] = useState('');
  const [btQty, setBtQty] = useState('10');

  // BOM form (supports multiple raw materials + per-recipe produce options)
  const [bomName, setBomName] = useState('');
  const [bomFinished, setBomFinished] = useState('');
  const [bomYield, setBomYield] = useState('1');
  const [bomItems, setBomItems] = useState<{ rawProductId: string; qtyRequired: string }[]>([
    { rawProductId: '', qtyRequired: '2' },
  ]);
  const [produceWh, setProduceWh] = useState<Record<string, string>>({});
  const [produceQty, setProduceQty] = useState<Record<string, string>>({});

  const load = React.useCallback(async () => {
    if (!isLive) return;
    try {
      const data = await workspaceApi.warehousesOverview();
      const whs: WarehouseRow[] = data.warehouses || [];
      setWarehouses(whs);
      setStocks(data.stocks || []);
      setBatches(data.batches || []);
      setRecipes(data.recipes || []);
      if (whs.length && !trFrom) setTrFrom(whs[0].id);
      if (whs.length > 1 && !trTo) setTrTo(whs[1].id);
      if (whs.length && !btWh) setBtWh(whs[0].id);
      if (products.length && !trProd) setTrProd(products[0].id);
      if (products.length && !btProd) setBtProd(products[0].id);
      if (products.length && !bomFinished) setBomFinished(products[0].id);
      if (products.length) {
        setBomItems((prev) =>
          prev.map((it, idx) => ({
            ...it,
            rawProductId: it.rawProductId || products[Math.min(idx + 1, products.length - 1)]?.id || products[0].id,
          }))
        );
      }
      setErr('');
    } catch {
      setErr('Could not load warehouse data. Please try again.');
    }
  }, [isLive, products, trFrom, trTo, btWh, trProd, btProd, bomFinished]);

  useEffect(() => {
    load();
  }, [load]);

  const showOk = (m: string) => {
    setNotice(m);
    setErr('');
    window.setTimeout(() => setNotice(''), 2800);
  };

  const handleCreateWh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whForm.code.trim() || whForm.name.trim().length < 2) {
      setErr('Warehouse code and name are required.');
      return;
    }
    try {
      await workspaceApi.createWarehouse({
        code: whForm.code.trim().toUpperCase(),
        name: whForm.name.trim(),
        city: whForm.city.trim(),
        address: whForm.address.trim(),
        isDefault: whForm.isDefault,
      });
      setWhOpen(false);
      setWhForm({ code: '', name: '', city: '', address: '', isDefault: false });
      await load();
      showOk('Warehouse created.');
    } catch (ex: any) {
      setErr(ex?.message || 'Could not create warehouse.');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await workspaceApi.transferStock({
        productId: trProd || products[0]?.id,
        fromWarehouseId: trFrom || warehouses[0]?.id,
        toWarehouseId: trTo || warehouses[1]?.id,
        quantity: Math.max(1, Number(trQty) || 1),
        note: trNote.trim() || undefined,
      });
      setTrNote('');
      await load();
      onStockChanged?.();
      showOk('Stock transferred successfully.');
    } catch (ex: any) {
      setErr(ex?.message || 'Transfer failed.');
    }
  };

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!btNo.trim()) {
      setErr('Batch or serial number is required.');
      return;
    }
    try {
      await workspaceApi.addBatch({
        warehouseId: btWh || warehouses[0]?.id,
        productId: btProd || products[0]?.id,
        batchNo: btNo.trim(),
        expiryDate: btExp || undefined,
        quantity: Math.max(0, Number(btQty) || 0),
      });
      setBtNo('');
      await load();
      showOk('Batch saved.');
    } catch (ex: any) {
      setErr(ex?.message || 'Could not save batch.');
    }
  };

  const handleCreateBom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bomName.trim().length < 2) {
      setErr('Enter a recipe name.');
      return;
    }
    const items = bomItems
      .map((it) => ({
        rawProductId: it.rawProductId || products[0]?.id,
        qtyRequired: Math.max(1, Number(it.qtyRequired) || 1),
      }))
      .filter((it) => Boolean(it.rawProductId));
    if (!items.length) {
      setErr('Add at least one raw material.');
      return;
    }
    try {
      await workspaceApi.createBom({
        name: bomName.trim(),
        finishedProductId: bomFinished || products[0]?.id,
        yieldQty: Math.max(1, Number(bomYield) || 1),
        items,
      });
      setBomName('');
      setBomItems([{ rawProductId: products[1]?.id || products[0]?.id || '', qtyRequired: '2' }]);
      await load();
      showOk('BOM recipe created.');
    } catch (ex: any) {
      setErr(ex?.message || 'Could not create recipe.');
    }
  };

  const handleProduce = async (recipeId: string) => {
    const whId = produceWh[recipeId] || warehouses.find((w) => w.isDefault)?.id || warehouses[0]?.id;
    const batchesCount = Math.max(1, parseInt(produceQty[recipeId] || '1', 10) || 1);
    try {
      await workspaceApi.produceBom(recipeId, { batches: batchesCount, warehouseId: whId });
      await load();
      onStockChanged?.();
      showOk(`Produced ${batchesCount} batch(es) and updated warehouse stock.`);
    } catch (ex: any) {
      setErr(ex?.message || 'Could not produce batch.');
    }
  };

  const visibleStocks = selectedWh === 'ALL' ? stocks : stocks.filter((s) => s.warehouseId === selectedWh);
  const expiringCount = batches.filter((b) => b.expiringSoon || b.expired).length;

  return (
    <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
      <div className="erp-page-head">
        <div>
          <RiseHeading text="Warehouses & BOM" />
          <p>Per-warehouse stock locations, inter-warehouse transfers, batch/expiry tracking, and manufacturing recipes.</p>
        </div>
        <button type="button" className="erp-btn erp-btn--primary" onClick={() => setWhOpen(true)}>
          {DashIcon.plus(15)} Add warehouse
        </button>
      </div>

      {notice && <div className="erp-card" role="status" style={{ background: '#f0fdfa', borderColor: '#99f6e4', fontSize: 13, color: '#0f766e', padding: '10px 14px' }}>{notice}</div>}
      {err && <div className="erp-card" role="alert" style={{ background: '#fef2f2', borderColor: '#fecaca', fontSize: 13, color: '#b91c1c', padding: '10px 14px' }}>{err}</div>}

      <section className="erp-summary-strip">
        <div className="erp-mini-stat"><span>Warehouses</span><strong className="erp-tabular">{warehouses.length}</strong><small>Active locations</small></div>
        <div className="erp-mini-stat"><span>Total units</span><strong className="erp-tabular">{warehouses.reduce((s, w) => s + w.totalUnits, 0)}</strong><small>Across all sites</small></div>
        <div className="erp-mini-stat"><span>Batch / expiry alerts</span><strong className="erp-tabular" style={{ color: expiringCount ? '#b45309' : '#047857' }}>{expiringCount}</strong><small>Expiring within 30d</small></div>
        <div className="erp-mini-stat"><span>BOM recipes</span><strong className="erp-tabular">{recipes.length}</strong><small>Manufacturing ready</small></div>
      </section>

      <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
        {[
          { id: 'warehouses', label: 'Warehouses & Stock' },
          { id: 'transfer', label: 'Stock Transfer' },
          { id: 'batches', label: `Batches & Expiry (${batches.length})` },
          { id: 'bom', label: `Manufacturing BOM (${recipes.length})` },
        ].map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`erp-seg-btn ${tab === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setTab(t.id as typeof tab)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'warehouses' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {warehouses.length > 0 && (
            <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
              <div className="erp-card__head" style={{ padding: '10px 12px 6px' }}>
                <div>
                  <h2>Warehouse directory</h2>
                  <p>Configured storage locations, default routing, and SKU counts</p>
                </div>
              </div>
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead><tr><th>Code</th><th>Warehouse</th><th>City</th><th>Address</th><th className="erp-num">SKUs</th><th className="erp-num">Total Units</th><th>Status</th></tr></thead>
                  <tbody>
                    {warehouses.map((w) => (
                      <tr key={w.id} className="erp-hover-row">
                        <td><code>{w.code}</code></td>
                        <td>
                          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {w.name}
                            {w.isDefault && <span className="erp-badge erp-badge--info" style={{ fontSize: 10 }}>Default</span>}
                          </strong>
                        </td>
                        <td>{w.city || '—'}</td>
                        <td style={{ fontSize: 12.5, color: '#64748b' }}>{w.address || '—'}</td>
                        <td className="erp-num">{w.skuCount}</td>
                        <td className="erp-num"><strong>{w.totalUnits}</strong></td>
                        <td><span className={`erp-badge ${w.active ? 'erp-badge--ok' : 'erp-badge--muted'}`}>{w.active ? 'Active' : 'Inactive'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="erp-chip-row">
            <button type="button" className={`erp-chip ${selectedWh === 'ALL' ? 'erp-chip--active' : ''}`} onClick={() => setSelectedWh('ALL')}>
              All Warehouses
            </button>
            {warehouses.map((w) => (
              <button key={w.id} type="button" className={`erp-chip ${selectedWh === w.id ? 'erp-chip--active' : ''}`} onClick={() => setSelectedWh(w.id)}>
                {w.name} ({w.totalUnits})
              </button>
            ))}
          </div>

          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Warehouse</th><th>SKU / Product</th><th className="erp-num">Qty on hand</th><th>Status</th></tr></thead>
                <tbody>
                  {visibleStocks.map((s) => (
                    <tr key={s.id} className="erp-hover-row">
                      <td><strong>{s.warehouseName}</strong></td>
                      <td><strong>{s.productName}</strong><br /><code style={{ fontSize: 11, color: '#64748b' }}>{s.sku}</code></td>
                      <td className="erp-num"><strong>{s.quantity} {s.unit}</strong></td>
                      <td>
                        <span className={`erp-badge ${s.quantity <= 0 ? 'erp-badge--bad' : s.quantity <= s.threshold ? 'erp-badge--warn' : 'erp-badge--ok'}`}>
                          {s.quantity <= 0 ? 'Out' : s.quantity <= s.threshold ? 'Low' : 'In stock'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!visibleStocks.length && <tr><td colSpan={4}><div className="erp-empty-box"><span>No warehouse stock rows yet.</span></div></td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'transfer' && (
        <section className="erp-card erp-row-enter" style={{ maxWidth: 680 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Transfer stock between warehouses</h2>
          <form onSubmit={handleTransfer} className="erp-form-grid">
            <div className="erp-field erp-field--full">
              <label htmlFor="tr-prod">Product</label>
              <select id="tr-prod" className="erp-input" value={trProd} onChange={(e) => setTrProd(e.target.value)}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
              </select>
            </div>
            <div className="erp-field">
              <label htmlFor="tr-from">From warehouse</label>
              <select id="tr-from" className="erp-input" value={trFrom} onChange={(e) => setTrFrom(e.target.value)}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div className="erp-field">
              <label htmlFor="tr-to">To warehouse</label>
              <select id="tr-to" className="erp-input" value={trTo} onChange={(e) => setTrTo(e.target.value)}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div className="erp-field">
              <label htmlFor="tr-qty">Quantity</label>
              <input id="tr-qty" type="number" min="1" className="erp-input" value={trQty} onChange={(e) => setTrQty(e.target.value)} />
            </div>
            <div className="erp-field">
              <label htmlFor="tr-note">Note (optional)</label>
              <input id="tr-note" className="erp-input" value={trNote} onChange={(e) => setTrNote(e.target.value)} placeholder="Restock branch" />
            </div>
            <div className="erp-field erp-field--full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="erp-btn erp-btn--primary" disabled={warehouses.length < 2}>
                {warehouses.length < 2 ? 'Add a 2nd warehouse to transfer' : 'Transfer stock'}
              </button>
            </div>
          </form>
        </section>
      )}

      {tab === 'batches' && (
        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Batch / Serial</th><th>Product</th><th>Warehouse</th><th>Expiry</th><th className="erp-num">Qty</th></tr></thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id} className="erp-hover-row">
                      <td><code>{b.batchNo}</code></td>
                      <td><strong>{b.productName}</strong></td>
                      <td>{b.warehouseName}</td>
                      <td>
                        {b.expiryDate ? (
                          <span className={`erp-badge ${b.expired ? 'erp-badge--bad' : b.expiringSoon ? 'erp-badge--warn' : 'erp-badge--ok'}`}>
                            {b.expiryDate}{b.expired ? ' · Expired' : b.expiringSoon ? ' · Soon' : ''}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="erp-num"><strong>{b.quantity}</strong></td>
                    </tr>
                  ))}
                  {!batches.length && <tr><td colSpan={5}><div className="erp-empty-box"><span>No batches logged yet.</span></div></td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          <aside className="erp-inspector">
            <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Log batch / expiry</h3>
            <form onSubmit={handleAddBatch} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <select className="erp-input" value={btWh} onChange={(e) => setBtWh(e.target.value)}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
              <select className="erp-input" value={btProd} onChange={(e) => setBtProd(e.target.value)}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="erp-input" placeholder="Batch / Serial # *" value={btNo} onChange={(e) => setBtNo(e.target.value)} />
              <input type="date" className="erp-input" value={btExp} onChange={(e) => setBtExp(e.target.value)} />
              <input type="number" min="0" className="erp-input" placeholder="Quantity" value={btQty} onChange={(e) => setBtQty(e.target.value)} />
              <button type="submit" className="erp-btn erp-btn--primary">Save batch</button>
            </form>
          </aside>
        </div>
      )}

      {tab === 'bom' && (
        <div className="erp-split-pane">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {recipes.map((r) => (
              <section key={r.id} className="erp-card erp-row-enter">
                <div className="erp-card__head">
                  <div>
                    <h2>{r.name}</h2>
                    <p>Yields <strong>{r.yieldQty}</strong> × {r.finishedProductName}</p>
                  </div>
                </div>
                <div style={{ fontSize: 13, color: '#475569', marginBottom: 12 }}>
                  Uses: {r.items.map((it) => `${it.qtyRequired} × ${it.rawProductName}`).join(', ')}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    className="erp-input"
                    style={{ height: 34, fontSize: 12.5, width: 'auto', minWidth: 160 }}
                    value={produceWh[r.id] || warehouses.find((w) => w.isDefault)?.id || warehouses[0]?.id || ''}
                    onChange={(e) => setProduceWh((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    aria-label={`Target warehouse for ${r.name}`}
                  >
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                  <input
                    type="number"
                    min="1"
                    className="erp-input"
                    style={{ height: 34, fontSize: 12.5, width: 92 }}
                    value={produceQty[r.id] || '1'}
                    onChange={(e) => setProduceQty((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    aria-label={`Number of batches for ${r.name}`}
                    title="Number of batches"
                  />
                  <button type="button" className="erp-btn erp-btn--primary erp-btn--sm" style={{ height: 34 }} onClick={() => handleProduce(r.id)}>
                    Produce {Math.max(1, parseInt(produceQty[r.id] || '1', 10) || 1)} batch
                  </button>
                </div>
              </section>
            ))}
            {!recipes.length && <section className="erp-card"><div className="erp-empty-box"><span>No BOM recipes yet. Create one on the right.</span></div></section>}
          </div>
          <aside className="erp-inspector">
            <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>New BOM recipe</h3>
            <form onSubmit={handleCreateBom} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="erp-input" placeholder="Recipe name *" value={bomName} onChange={(e) => setBomName(e.target.value)} />
              <label style={{ fontSize: 11.5, color: '#64748b' }}>Finished product</label>
              <select className="erp-input" value={bomFinished} onChange={(e) => setBomFinished(e.target.value)}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input type="number" min="1" className="erp-input" placeholder="Output yield qty" value={bomYield} onChange={(e) => setBomYield(e.target.value)} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Raw materials consumed</label>
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 24, fontSize: 11, padding: '0 8px' }}
                  onClick={() => setBomItems((prev) => [...prev, { rawProductId: products[0]?.id || '', qtyRequired: '1' }])}
                >
                  {DashIcon.plus(11)} Add
                </button>
              </div>
              {bomItems.map((it, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 68px 28px', gap: 6, alignItems: 'center' }}>
                  <select
                    className="erp-input"
                    style={{ height: 34, fontSize: 12 }}
                    value={it.rawProductId}
                    onChange={(e) => setBomItems((prev) => prev.map((x, i) => (i === idx ? { ...x, rawProductId: e.target.value } : x)))}
                    aria-label={`Raw material ${idx + 1}`}
                  >
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <input
                    type="number"
                    min="1"
                    className="erp-input"
                    style={{ height: 34, fontSize: 12 }}
                    value={it.qtyRequired}
                    onChange={(e) => setBomItems((prev) => prev.map((x, i) => (i === idx ? { ...x, qtyRequired: e.target.value } : x)))}
                    aria-label={`Raw material ${idx + 1} quantity`}
                  />
                  <button
                    type="button"
                    className="erp-icon-btn"
                    style={{ width: 28, height: 28 }}
                    disabled={bomItems.length <= 1}
                    onClick={() => setBomItems((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove material"
                  >
                    {DashIcon.x(13)}
                  </button>
                </div>
              ))}
              <button type="submit" className="erp-btn erp-btn--primary">Save recipe</button>
            </form>
          </aside>
        </div>
      )}

      {whOpen && (
        <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setWhOpen(false)}>
          <form className="erp-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateWh}>
            <div className="erp-modal__head">
              <h2>Add warehouse</h2>
              <button type="button" className="erp-icon-btn" onClick={() => setWhOpen(false)} aria-label="Close">{DashIcon.x(18)}</button>
            </div>
            <div className="erp-form-grid">
              <div className="erp-field"><label htmlFor="wh-code">Code *</label><input id="wh-code" className="erp-input" placeholder="WH-02" value={whForm.code} onChange={(e) => setWhForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} /></div>
              <div className="erp-field"><label htmlFor="wh-name">Name *</label><input id="wh-name" className="erp-input" placeholder="Surat Depot" value={whForm.name} onChange={(e) => setWhForm((f) => ({ ...f, name: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="wh-city">City</label><input id="wh-city" className="erp-input" value={whForm.city} onChange={(e) => setWhForm((f) => ({ ...f, city: e.target.value }))} /></div>
              <div className="erp-field"><label htmlFor="wh-addr">Address</label><input id="wh-addr" className="erp-input" value={whForm.address} onChange={(e) => setWhForm((f) => ({ ...f, address: e.target.value }))} /></div>
              <div className="erp-field erp-field--full">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                  <input type="checkbox" checked={whForm.isDefault} onChange={(e) => setWhForm((f) => ({ ...f, isDefault: e.target.checked }))} />
                  <span>Set as default warehouse for new products, purchases, and invoices</span>
                </label>
              </div>
            </div>
            <div className="erp-modal__foot">
              <button type="button" className="erp-btn" onClick={() => setWhOpen(false)}>Cancel</button>
              <button type="submit" className="erp-btn erp-btn--primary">Create warehouse</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
