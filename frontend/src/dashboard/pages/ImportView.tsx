import React, { useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { Field, useAction, useLoad, View } from '../components/ViewKit';
import { downloadCSV, formatShortDate } from '../utils/format';
import { parseCsv } from '../utils/csv';

type Kind = 'customers' | 'suppliers' | 'products';
// key, label, required, other headings people commonly use
const FIELDS: Record<Kind, [string, string, boolean, string[]][]> = {
  customers: [['name', 'Name', true, ['customer', 'customername', 'businessname', 'partyname', 'company']], ['contact', 'Contact person', false, ['contactperson', 'contactname']], ['phone', 'Phone', false, ['mobile', 'phoneno', 'mobileno', 'phonenumber']], ['email', 'Email', false, ['emailid', 'emailaddress']], ['address', 'Address', false, []], ['city', 'City', false, []], ['stateCode', 'State', false, ['state', 'statecode']], ['pincode', 'PIN code', false, ['pin', 'zip', 'zipcode', 'postalcode']], ['gstin', 'GSTIN', false, ['gst', 'gstno', 'gstnumber']], ['creditLimit', 'Credit limit', false, []], ['openingBalance', 'Opening balance', false, ['balance', 'opening']], ['notes', 'Notes', false, ['remarks']]],
  suppliers: [['name', 'Name', true, ['supplier', 'suppliername', 'vendor', 'vendorname', 'company']], ['contact', 'Contact person', false, ['contactperson', 'contactname']], ['phone', 'Phone', false, ['mobile', 'phoneno', 'mobileno']], ['email', 'Email', false, ['emailid']], ['address', 'Address', false, []], ['city', 'City', false, []], ['gstin', 'GSTIN', false, ['gst', 'gstno', 'gstnumber']], ['paymentTerms', 'Payment terms', false, ['terms']], ['openingBalance', 'Opening balance', false, ['balance', 'opening']], ['notes', 'Notes', false, ['remarks']]],
  products: [['sku', 'SKU / code', true, ['code', 'itemcode', 'productcode', 'skucode']], ['name', 'Name', true, ['product', 'productname', 'item', 'itemname']], ['category', 'Category', false, ['group']], ['unit', 'Unit', false, ['uom']], ['unitPrice', 'Selling price', true, ['price', 'sellingprice', 'saleprice', 'mrp', 'rate']], ['costPrice', 'Cost price', false, ['cost', 'purchaseprice', 'purchasecost']], ['taxRate', 'Tax %', false, ['tax', 'gst', 'gstrate', 'taxrate']], ['stock', 'Opening stock', false, ['quantity', 'qty', 'openingstock', 'stockqty']], ['threshold', 'Reorder level', false, ['reorder', 'reorderlevel', 'minstock']], ['hsnCode', 'HSN code', false, ['hsn', 'hsnsac', 'sac']], ['barcode', 'Barcode', false, ['ean', 'upc']]],
};
const SAMPLE: Record<Kind, string[]> = {
  customers: ['Example Stores', 'Contact name', '9800000000', 'name@example.com', '12 Main Road', 'Ahmedabad', 'Gujarat', '380001', '', '50000', '0', ''],
  suppliers: ['Example Supplies', 'Contact name', '9800000000', 'name@example.com', '12 Main Road', 'Ahmedabad', '', 'Net 30', '0', ''],
  products: ['ITEM-001', 'Example item', 'General', 'Pcs', '120', '90', '18', '25', '5', '8481', ''],
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
type Preview = { counts: { create: number; update: number; skip: number; error: number }; rows: { line: number; data: Record<string, unknown>; errors: string[]; action: string }[] };

export function ImportView({ isLive, onImported }: { isLive: boolean; onImported: () => void }) {
  const history = useLoad<{ jobs: any[] }>(() => workspaceApi.importHistory(), [], isLive);
  const { note, setNote, busy, run } = useAction();
  const [kind, setKind] = useState<Kind>('customers');
  const [file, setFile] = useState<{ name: string; head: string[]; body: string[][] } | null>(null);
  const [map, setMap] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<'skip' | 'update'>('skip');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [over, setOver] = useState(false);
  const fields = FIELDS[kind];

  const autoMap = (head: string[], k: Kind) => {
    const heads = head.map(norm);
    const used = new Set<number>();
    const out: Record<string, number> = {};
    for (const [key, label, , aliases] of FIELDS[k]) {
      const i = heads.findIndex((h, n) => !used.has(n) && (h === norm(key) || h === norm(label) || aliases.includes(h)));
      if (i >= 0) { used.add(i); out[key] = i; }
    }
    return out;
  };
  const read = async (f?: File) => {
    if (!f) return;
    setNote(null);
    setPreview(null);
    if (/\.(xlsx?|ods|numbers)$/i.test(f.name)) return setNote({ tone: 'bad', text: 'That is a spreadsheet file. In Excel or Google Sheets, save it as CSV and choose that file.' });
    if (f.size > 900_000) return setNote({ tone: 'bad', text: 'That file is too large. Split it into files of up to 2,000 rows.' });
    const [head, ...body] = parseCsv(await f.text());
    if (!head || !body.length) return setNote({ tone: 'bad', text: 'No rows found. The first line should be headings, with records below.' });
    if (body.length > 2000) return setNote({ tone: 'bad', text: `This file has ${body.length} rows. Import up to 2,000 at a time.` });
    setFile({ name: f.name, head, body });
    setMap(autoMap(head, kind));
    return undefined;
  };
  const payload = () => ({
    mode, fileName: file!.name.slice(0, 160),
    rows: file!.body.map((r) => Object.fromEntries(Object.entries(map).map(([k, i]) => [k, (r[i] ?? '').slice(0, 1000)]))),
  });
  const reset = () => { setFile(null); setPreview(null); };
  const missing = fields.filter(([k, , req]) => req && map[k] === undefined).map(([, l]) => l);

  return (
    <View title="Data import" intro="Bring in customers, suppliers and products from a CSV file. Nothing is saved until you confirm." isLive={isLive} note={note}
      actions={<button type="button" className="erp-btn" onClick={() => downloadCSV(`bizora-${kind}-template.csv`, fields.map(([, l]) => l), [SAMPLE[kind]])}>Download template</button>}>
      <div className="erp-seg-group" role="group" aria-label="What to import" style={{ width: 'fit-content' }}>
        {(['customers', 'suppliers', 'products'] as Kind[]).map((k) => <button key={k} type="button" aria-pressed={kind === k} className={`erp-seg-btn ${kind === k ? 'erp-seg-btn--active' : ''}`} onClick={() => { setKind(k); setPreview(null); if (file) setMap(autoMap(file.head, k)); }}>{k[0].toUpperCase() + k.slice(1)}</button>)}
      </div>

      {!file && (
        <label className={`imp-drop ${over ? 'imp-drop--over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files[0]); }}>
          <input type="file" accept=".csv,text/csv,.tsv,.txt" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
          <strong>Choose a CSV file, or drop it here</strong>
          <span className="x-hint">Up to 2,000 rows. The first line must be headings.</span>
        </label>
      )}

      {file && !preview && (
        <section className="erp-card x-stack">
          <div className="x-row x-between"><div><strong>{file.name}</strong><div className="x-hint">{file.body.length} rows. Match each Bizora field to a column in your file.</div></div><button type="button" className="erp-btn erp-btn--sm" onClick={reset}>Choose another file</button></div>
          <div className="imp-map">
            {fields.map(([k, label, req]) => (
              <Field key={k} label={req ? `${label} (required)` : label}>
                <select className="erp-input" value={map[k] ?? ''} onChange={(e) => setMap((m) => { const n = { ...m }; if (e.target.value === '') delete n[k]; else n[k] = Number(e.target.value); return n; })}>
                  <option value="">Not in my file</option>
                  {file.head.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                </select>
              </Field>
            ))}
          </div>
          <Field label={`If ${kind === 'products' ? 'the SKU' : 'the name'} already exists`} hint={mode === 'update' && kind === 'products' ? 'Stock of existing products is not changed. Use Inventory for that.' : undefined}>
            <select className="erp-input" style={{ maxWidth: 320 }} value={mode} onChange={(e) => setMode(e.target.value as 'skip')}><option value="skip">Leave the existing record as it is</option><option value="update">Update it with the values in the file</option></select>
          </Field>
          {missing.length > 0 && <p className="x-hint">Still to match: {missing.join(', ')}.</p>}
          <div><button type="button" className="erp-btn erp-btn--primary" disabled={missing.length > 0 || busy === 'preview'} onClick={() => run('preview', async () => setPreview(await workspaceApi.previewImport(kind, payload())))}>{busy === 'preview' ? 'Checking…' : 'Check the file'}</button></div>
        </section>
      )}

      {file && preview && (
        <section className="erp-card x-stack">
          <div className="x-row">
            <span className="erp-badge erp-badge--ok">{preview.counts.create} new</span>
            {preview.counts.update > 0 && <span className="erp-badge erp-badge--info">{preview.counts.update} updated</span>}
            {preview.counts.skip > 0 && <span className="erp-badge erp-badge--muted">{preview.counts.skip} already exist</span>}
            {preview.counts.error > 0 && <span className="erp-badge erp-badge--bad">{preview.counts.error} with errors</span>}
          </div>
          {preview.counts.error > 0 && <div className="x-note x-note--bad">Fix these lines in your file, then choose it again. Nothing has been imported.</div>}
          <div className="erp-table-wrap" style={{ maxHeight: 420, overflow: 'auto' }}>
            <table className="erp-table">
              <thead><tr><th>Line</th><th>Result</th>{fields.filter(([k]) => map[k] !== undefined).map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
              <tbody>
                {[...preview.rows].sort((a, b) => Number(b.action === 'error') - Number(a.action === 'error')).slice(0, 100).map((r) => (
                  <tr key={r.line} className={r.errors.length ? 'imp-bad' : ''}>
                    <td>{r.line}</td>
                    <td>{r.errors.length ? r.errors.join(', ') : { create: 'New', update: 'Update', skip: 'Skip' }[r.action]}</td>
                    {fields.filter(([k]) => map[k] !== undefined).map(([k]) => <td key={k}>{String(r.data[k] ?? file.body[r.line - 2]?.[map[k]] ?? '')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.rows.length > 100 && <p className="x-hint">Showing the first 100 of {preview.rows.length} rows, errors first.</p>}
          <div className="x-row">
            <button type="button" className="erp-btn erp-btn--primary" disabled={preview.counts.error > 0 || preview.counts.create + preview.counts.update === 0 || busy === 'commit'}
              onClick={async () => { const { create, update } = preview.counts; if (await run('commit', () => workspaceApi.commitImport(kind, payload()), `Imported: ${create} added, ${update} updated.`)) { reset(); history.reload(); onImported(); } }}>
              {busy === 'commit' ? 'Importing…' : `Import ${preview.counts.create + preview.counts.update} ${kind}`}
            </button>
            <button type="button" className="erp-btn" onClick={() => setPreview(null)}>Back to columns</button>
            <button type="button" className="erp-btn" onClick={reset}>Choose another file</button>
          </div>
        </section>
      )}

      {!!history.data?.jobs.length && (
        <section className="erp-card">
          <div className="erp-card__head"><h2>Previous imports</h2></div>
          <div className="erp-table-wrap"><table className="erp-table"><thead><tr><th>Date</th><th>File</th><th>Type</th><th className="erp-num">Added</th><th className="erp-num">Updated</th><th>By</th></tr></thead>
            <tbody>{history.data.jobs.map((j) => <tr key={j.id}><td>{formatShortDate(String(j.createdAt).slice(0, 10))}</td><td>{j.fileName || 'CSV file'}</td><td>{j.kind}</td><td className="erp-num">{j.created}</td><td className="erp-num">{j.updated}</td><td>{j.createdByName}</td></tr>)}</tbody></table></div>
        </section>
      )}
    </View>
  );
}
