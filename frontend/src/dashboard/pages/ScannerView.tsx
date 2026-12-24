import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { Field, useAction, View } from '../components/ViewKit';
import { formatINR } from '../utils/format';
import { printReceipt, useDevices, type Receipt } from '../utils/devices';
import type { BusinessDataset, Product, RoleKey } from '../types';

const METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque', 'Other'];
// Same rounding as the server: tax is rounded to the paisa on each line.
const lineTotal = (p: Product, qty: number) => { const net = Math.round(p.unitPrice * 100) * qty; return (net + Math.round((net * p.taxRate) / 100)) / 100; };

/** Camera scanning. The reader is loaded only when the camera is switched on. */
function Camera({ deviceId, onCode, onError }: { deviceId: string; onCode: (c: string) => void; onError: (m: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onCode, onError });
  cb.current = { onCode, onError };
  useEffect(() => {
    let stop: (() => void) | null = null;
    let gone = false;
    let last = { code: '', at: 0 };
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (gone || !video.current) return;
        const controls = await new BrowserMultiFormatReader().decodeFromConstraints({ video: deviceId ? { deviceId: { ideal: deviceId } } : { facingMode: { ideal: 'environment' } } }, video.current, (result) => {
          if (!result) return;
          const code = result.getText();
          const now = Date.now();
          // The camera reads the same label many times a second; count it again only after a pause.
          if (code === last.code && now - last.at < 1800) { last.at = now; return; }
          last = { code, at: now };
          cb.current.onCode(code);
        });
        if (gone) controls.stop();
        else stop = () => controls.stop();
      } catch (e: any) {
        if (!gone) cb.current.onError(e?.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser settings, or type the code.' : 'The camera could not start. You can type the code or use a USB scanner.');
      }
    })();
    return () => { gone = true; stop?.(); };
  }, []);
  return <><video ref={video} muted playsInline aria-label="Camera view" /><span className="scan__line" aria-hidden="true" /></>;
}

export function ScannerView({ isLive, role, dataset, onChanged, incoming, onIncomingUsed, onOpenModule }: { isLive: boolean; role: RoleKey; dataset: BusinessDataset; onChanged: () => void; incoming: string | null; onIncomingUsed: () => void; onOpenModule: (m: 'devices') => void }) {
  const devices = useDevices();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const canSell = role !== 'purchasing';
  const canAdjust = role !== 'sales';
  const { note, setNote, busy, run } = useAction();
  const [mode, setMode] = useState<'sell' | 'stock'>(canSell ? 'sell' : 'stock');
  const [camera, setCamera] = useState(devices.cameraAuto);
  const [code, setCode] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [found, setFound] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState('');
  const [method, setMethod] = useState('Cash');
  const [count, setCount] = useState('');
  const saleKey = useRef(crypto.randomUUID());
  const [retrying, setRetrying] = useState(false);

  const byCode = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of dataset.products) if (p.active !== false) { m.set(p.sku.toLowerCase(), p); if (p.qrCode) m.set(p.qrCode.toLowerCase(), p); }
    return m;
  }, [dataset.products]);
  const customers = dataset.customers.filter((c) => !c.archived);
  const lines = Object.entries(cart).map(([id, qty]) => ({ p: dataset.products.find((x) => x.id === id)!, qty })).filter((l) => l.p);
  const total = lines.reduce((s, l) => s + lineTotal(l.p, l.qty), 0);
  const blocked = retrying ? [] : lines.filter((l) => !dataset.business.allowNegativeStock && l.qty > l.p.stock);
  const product = dataset.products.find((p) => p.id === found);
  const setQty = (id: string, qty: number) => { setRetrying(false); saleKey.current = crypto.randomUUID(); setCart((c) => { const n = { ...c }; if (qty <= 0) delete n[id]; else n[id] = qty; return n; }); };

  const onCode = useCallback((raw: string) => {
    const p = byCode.get(raw.trim().toLowerCase());
    if (!p) return setNote({ tone: 'bad', text: `No product has the code ${raw.trim()}. Add it to the product’s barcode field first.` });
    setNote({ tone: 'ok', text: `${p.name} scanned.` });
    if (mode === 'sell') { saleKey.current = crypto.randomUUID(); setCart((c) => ({ ...c, [p.id]: (c[p.id] || 0) + 1 })); } else { setFound(p.id); setCount(String(p.stock)); }
    return undefined;
  }, [byCode, mode, setNote]);

  // A code scanned on another screen, or while no field was selected, arrives here.
  useEffect(() => { if (incoming) { onCode(incoming); onIncomingUsed(); } }, [incoming, onCode, onIncomingUsed]);
  const print = (r: Receipt) => run('print', () => printReceipt(r));

  const sell = async () => {
    let paid: Receipt | null = null;
    let number = '';
    await run('sell', async () => {
      const key = saleKey.current;
      const inv = await workspaceApi.createInvoice({ customerId, items: lines.map((l) => ({ productId: l.p.id, qty: l.qty })), status: 'Unpaid', notes: 'Counter sale' }, key);
      number = inv.number;
      try {
        const full = await workspaceApi.getInvoice(inv.id);
        const due = full.invoice?.total ?? full.total;
        paid = { business: dataset.business.name, address: dataset.business.address, phone: dataset.business.phone, gstin: dataset.business.gstin, number, date: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), customer: customers.find((c) => c.id === customerId)?.name || 'Customer', items: lines.map((l) => ({ name: l.p.name, qty: l.qty, total: lineTotal(l.p, l.qty) })), total: due, method, footer: dataset.business.invoiceFooter };
        await workspaceApi.createPayment({ partyName: customers.find((c) => c.id === customerId)?.name || 'Customer', type: 'Incoming', method, amount: due, invoiceId: inv.id }, key);
      } catch (e: any) {
        setRetrying(true);
        throw new Error(`Invoice ${number} was created, but the payment was not recorded: ${e?.message || 'unknown reason'} Press the button again to retry; it will not create a second invoice.`);
      }
      setReceipt(paid);
      if (paid && devices.autoPrint && devices.printer !== 'none') printReceipt(paid).catch((e: Error) => setNote({ tone: 'bad', text: `The sale is saved, but the receipt did not print: ${e.message}` }));
      setCart({});
      setRetrying(false);
      saleKey.current = crypto.randomUUID();
      onChanged();
      setTimeout(() => setNote({ tone: 'ok', text: `Sale complete. Invoice ${number} is paid by ${method}.` }));
    });
  };

  return (
    <View title="Scan & sell" intro={canSell ? 'Scan products to make a counter sale, or check and count stock.' : 'Scan a product to check or count its stock.'} isLive={isLive} note={note}
      actions={<>{receipt && <button type="button" className="erp-btn erp-btn--primary" disabled={busy === 'print'} onClick={() => print(receipt)}>Print receipt {receipt.number}</button>}<button type="button" className="erp-btn" onClick={() => onOpenModule('devices')}>Devices</button></>}>
      {canSell && (
        <div className="erp-seg-group" role="group" aria-label="Mode" style={{ width: 'fit-content' }}>
          {([['sell', 'Counter sale'], ['stock', 'Check stock']] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={mode === id} className={`erp-seg-btn ${mode === id ? 'erp-seg-btn--active' : ''}`} onClick={() => setMode(id)}>{l}</button>)}
        </div>)}
      <div className="scan">
        <section className="erp-card x-stack">
          <div className="scan__cam">{camera ? <Camera deviceId={devices.cameraId} onCode={onCode} onError={(m) => { setCamera(false); setNote({ tone: 'bad', text: m }); }} /> : <button type="button" className="erp-btn erp-btn--primary" onClick={() => setCamera(true)}>Turn on camera</button>}</div>
          {camera && <button type="button" className="erp-btn" onClick={() => setCamera(false)}>Turn off camera</button>}
          <form className="x-row" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (code.trim()) onCode(code); setCode(''); }}>
            <div style={{ flex: 1 }}><Field label="Barcode or SKU" hint="A USB scanner types here by itself."><input className="erp-input" autoFocus autoComplete="off" list="scan-products" value={code} onChange={(e) => setCode(e.target.value)} /></Field></div>
            <button type="submit" className="erp-btn" style={{ height: 38, marginBottom: 24 }}>Add</button>
            <datalist id="scan-products">{dataset.products.filter((p) => p.active !== false).slice(0, 300).map((p) => <option key={p.id} value={p.sku}>{p.name}</option>)}</datalist>
          </form>
        </section>

        {mode === 'sell' ? (
          <section className="erp-card" aria-label="Current sale">
            <div className="erp-card__head"><div><h2>Current sale</h2><p>{lines.length ? `${lines.reduce((s, l) => s + l.qty, 0)} items` : 'Scan a product to start.'}</p></div>{lines.length > 0 && <button type="button" className="erp-btn erp-btn--sm" onClick={() => setCart({})}>Clear</button>}</div>
            {lines.map(({ p, qty }) => (
              <div key={p.id} className="scan__item">
                <div style={{ minWidth: 0 }}><strong>{p.name}</strong><div className="x-hint">{formatINR(p.unitPrice)} + {p.taxRate}% tax. {p.stock} in stock.</div></div>
                <div className="scan__qty"><button type="button" className="erp-btn" aria-label={`One less ${p.name}`} onClick={() => setQty(p.id, qty - 1)}>−</button><span>{qty}</span><button type="button" className="erp-btn" aria-label={`One more ${p.name}`} onClick={() => setQty(p.id, qty + 1)}>+</button></div>
                <strong className="erp-tabular">{formatINR(lineTotal(p, qty))}</strong>
              </div>))}
            <div className="scan__total"><span>Total with tax</span><strong>{formatINR(total)}</strong></div>
            <div className="erp-form-grid">
              <Field label="Customer"><select className="erp-input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">Choose a customer</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
              <Field label="Paid by"><select className="erp-input" value={method} onChange={(e) => setMethod(e.target.value)}>{[...new Set([...METHODS, ...(dataset.masterItems || []).filter((m) => m.kind === 'PAYMENT_METHOD').map((m) => m.value)])].map((m) => <option key={m}>{m}</option>)}</select></Field>
            </div>
            <p className="x-hint" style={{ margin: '8px 0 12px' }}>For walk-in buyers, add one customer named “Walk-in customer” and choose it here.</p>
            {blocked.length > 0 && <div className="x-note x-note--bad" style={{ marginBottom: 12 }}>Not enough stock: {blocked.map((l) => l.p.name).join(', ')}.</div>}
            <button type="button" className="erp-btn erp-btn--primary" style={{ width: '100%', height: 46 }} disabled={!lines.length || !customerId || blocked.length > 0 || busy === 'sell'} onClick={sell}>{busy === 'sell' ? 'Saving the sale…' : `Take payment of ${formatINR(total)}`}</button>
          </section>
        ) : (
          <section className="erp-card">
            {product ? (
              <div className="x-stack">
                <div className="erp-card__head"><div><h2>{product.name}</h2><p>{product.sku} · {product.category}</p></div><span className={`erp-badge ${product.stock <= 0 ? 'erp-badge--bad' : product.stock <= product.threshold ? 'erp-badge--warn' : 'erp-badge--ok'}`}>{product.stock <= 0 ? 'Out of stock' : product.stock <= product.threshold ? 'Low stock' : 'In stock'}</span></div>
                {([['In stock', `${product.stock} ${product.unit}`], ['Reorder level', product.threshold], ['Selling price', formatINR(product.unitPrice)]] as const).map(([l, v]) => <div key={l} className="erp-list-row"><span>{l}</span><strong>{v}</strong></div>)}
                {canAdjust && (
                  <form className="x-row" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); const delta = Number(count) - product.stock; run('count', async () => { await workspaceApi.adjustStock(product.id, delta, 'Counted by scan', 'CORRECTION'); onChanged(); }, `Stock of ${product.name} set to ${count}.`); }}>
                    <Field label="Counted quantity"><input className="erp-input" type="number" min={0} step={1} required value={count} onChange={(e) => setCount(e.target.value)} /></Field>
                    <button type="submit" className="erp-btn erp-btn--primary" style={{ height: 38 }} disabled={busy === 'count' || count === '' || Number(count) === product.stock}>Save count</button>
                  </form>)}
              </div>
            ) : <div className="erp-empty-box"><strong>No product scanned</strong><span>Scan or type a code to see its stock.</span></div>}
          </section>
        )}
      </div>
    </View>
  );
}
