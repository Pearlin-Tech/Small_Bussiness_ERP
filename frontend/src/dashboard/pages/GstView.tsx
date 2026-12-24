import React, { useState } from 'react';
import { workspaceApi } from '../../lib/workspaceApi';
import { Dialog, Field, useAction, useLoad, View } from '../components/ViewKit';
import { formatINR, formatShortDate } from '../utils/format';
import type { RoleKey } from '../types';

type Party = { gstin: string; address: string; city: string; stateCode: string; pincode: string };
type Issue = { scope: 'business' | 'product' | 'customer'; id?: string; name?: string; message: string };
type Inv = { id: string; number: string; date: string; customer: string; customerId: string; registered: boolean; total: number; irn: string; ewayBillNo: string };
type Tax = { igst: number; cgst: number; sgst: number };
type Summary = {
  business: Party; states: { code: string; name: string }[]; gstr1: { b2b: number; b2cl: number; b2cs: number; hsn: number };
  gstr3b: { outwardTaxable: Tax & { taxableValue: number }; nilRated: number; estimatedItc: Tax; totalTax: number; totalItc: number }; issues: Issue[]; invoices: Inv[];
};
type Editing = { scope: 'business' | 'customer'; id?: string; name: string; form: Party };

export function GstView({ isLive, role }: { isLive: boolean; role: RoleKey }) {
  // Returns are filed for the month that has ended.
  const [period, setPeriod] = useState(() => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth() - 1, 1)).toISOString().slice(0, 7); });
  const { data, error, reload } = useLoad<Summary>(() => workspaceApi.gstSummary(period), [period], isLive);
  const { note, busy, run } = useAction();
  const [party, setParty] = useState<Editing | null>(null);
  const [hsn, setHsn] = useState<Record<string, string>>({});
  const [eway, setEway] = useState<{ inv: Inv; distanceKm: string; vehicleNo: string; transporterId: string } | null>(null);
  const [refs, setRefs] = useState<{ inv: Inv; irn: string; ewayBillNo: string } | null>(null);

  const editCustomer = (id: string) => run(`c-${id}`, async () => { const { name, ...form } = await workspaceApi.gstCustomer(id); setParty({ scope: 'customer', id, name, form }); });
  const g = data?.gstr3b;
  const bad = note?.tone === 'bad' && <div className="x-note x-note--bad" role="alert">{note.text}</div>;

  return (
    <View title="GST & e-invoice" intro="Prepare the files for the GST portal. Bizora does not file anything for you." isLive={isLive} loading={!data} error={error} onRetry={reload} note={note}
      actions={<button type="button" className="erp-btn erp-btn--primary" disabled={!data || busy === 'g1'} onClick={() => run('g1', () => workspaceApi.downloadGstr1(period), 'GSTR-1 file downloaded. Check it in the GST offline tool before uploading.')}>{busy === 'g1' ? 'Preparing…' : 'Download GSTR-1 JSON'}</button>}>
      <div className="x-row x-between">
        <Field label="Month"><input className="erp-input" type="month" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} /></Field>
        {role === 'owner' && data && <button type="button" className="erp-btn" onClick={() => setParty({ scope: 'business', name: 'Your business', form: { ...data.business } })}>Edit business GST details</button>}
      </div>
      {data && g && (
        <>
          {data.issues.length > 0 ? (
            <section className="erp-card">
              <div className="erp-card__head"><div><h2>Fix before you file ({data.issues.length})</h2><p>The portal rejects files with these gaps.</p></div></div>
              {data.issues.slice(0, 30).map((i) => (
                <div key={`${i.scope}-${i.id || i.message}`} className="x-row x-between" style={{ padding: '10px 0', borderTop: '1px solid var(--e-border)' }}>
                  <span style={{ fontSize: 13.5 }}>{i.name && <strong>{i.name}: </strong>}{i.message}</span>
                  {i.scope === 'product' && (
                    <form className="x-row" onSubmit={(e) => { e.preventDefault(); run(i.id!, async () => { await workspaceApi.saveGstDetails('product', i.id!, { hsnCode: hsn[i.id!] }); await reload(); }, 'HSN code saved.'); }}>
                      <input className="erp-input" style={{ width: 130 }} required inputMode="numeric" pattern="\d{4,8}" title="4 to 8 digits" aria-label={`HSN code for ${i.name}`} placeholder="HSN code" value={hsn[i.id!] || ''} onChange={(e) => setHsn({ ...hsn, [i.id!]: e.target.value })} />
                      <button type="submit" className="erp-btn" disabled={busy === i.id}>Save</button>
                    </form>)}
                  {i.scope === 'customer' && <button type="button" className="erp-btn erp-btn--sm" onClick={() => editCustomer(i.id!)}>Add details</button>}
                  {i.scope === 'business' && (role === 'owner' ? <button type="button" className="erp-btn erp-btn--sm" onClick={() => setParty({ scope: 'business', name: 'Your business', form: { ...data.business } })}>Add details</button> : <span className="x-hint">Ask the owner</span>)}
                </div>))}
              {data.issues.length > 30 && <p className="x-hint">And {data.issues.length - 30} more after these.</p>}
            </section>
          ) : data.invoices.length > 0 && <div className="x-note">All details needed for this month are filled in.</div>}

          <div className="x-cols">
            <section className="erp-card">
              <div className="erp-card__head"><div><h2>GSTR-3B summary</h2><p>Figures to enter on the portal.</p></div></div>
              <div className="erp-table-wrap"><table className="erp-table"><thead><tr><th /><th className="erp-num">IGST</th><th className="erp-num">CGST</th><th className="erp-num">SGST</th></tr></thead>
                <tbody>
                  <tr><td>Tax on sales</td>{(['igst', 'cgst', 'sgst'] as const).map((k) => <td key={k} className="erp-num">{formatINR(g.outwardTaxable[k])}</td>)}</tr>
                  <tr><td>Input credit (estimate)</td>{(['igst', 'cgst', 'sgst'] as const).map((k) => <td key={k} className="erp-num">{formatINR(g.estimatedItc[k])}</td>)}</tr>
                </tbody></table></div>
              <p className="x-hint" style={{ marginTop: 10 }}>Taxable sales {formatINR(g.outwardTaxable.taxableValue)}. Zero-rated or exempt {formatINR(g.nilRated)}. Input credit comes from received purchase orders; claim only what matches your GSTR-2B.</p>
            </section>
            <section className="erp-card">
              <div className="erp-card__head"><div><h2>In the GSTR-1 file</h2><p>How this month’s invoices are grouped.</p></div></div>
              {([['Invoices to registered customers', data.gstr1.b2b], ['Large inter-state invoices to others', data.gstr1.b2cl], ['Other sales, by state and rate', data.gstr1.b2cs], ['HSN summary rows', data.gstr1.hsn]] as const).map(([l, v]) => <div key={l} className="erp-list-row"><span>{l}</span><strong className="erp-tabular">{v}</strong></div>)}
            </section>
          </div>

          <section className="erp-card">
            <div className="erp-card__head"><div><h2>E-invoice and e-way bill</h2><p>Download the file, upload it on the portal, then save the number you receive.</p></div></div>
            {data.invoices.length ? (
              <div className="erp-table-wrap"><table className="erp-table"><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th className="erp-num">Total</th><th>IRN</th><th>E-way bill</th><th /></tr></thead>
                <tbody>{data.invoices.map((i) => (
                  <tr key={i.id}><td><strong>{i.number}</strong></td><td>{formatShortDate(i.date)}</td><td>{i.customer}</td><td className="erp-num">{formatINR(i.total)}</td>
                    <td>{i.irn ? <span className="erp-badge erp-badge--ok" title={i.irn}>Saved</span> : i.registered ? 'Not added' : 'Not needed'}</td><td>{i.ewayBillNo || 'Not added'}</td>
                    <td><div className="x-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      {i.registered && <button type="button" className="erp-btn erp-btn--sm" disabled={busy === i.id} onClick={() => run(i.id, () => workspaceApi.downloadEInvoice(i.id, i.number), 'E-invoice file downloaded.')}>E-invoice</button>}
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => setEway({ inv: i, distanceKm: '', vehicleNo: '', transporterId: '' })}>E-way bill</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => setRefs({ inv: i, irn: i.irn, ewayBillNo: i.ewayBillNo })}>Save numbers</button>
                    </div></td></tr>))}</tbody></table></div>
            ) : <div className="erp-empty-box"><strong>No issued invoices in this month</strong><span>Choose another month above.</span></div>}
          </section>

          {party && (
            <Dialog title={`GST details: ${party.name}`} onClose={() => setParty(null)}>
              <form className="x-stack" onSubmit={async (e) => { e.preventDefault(); if (await run('party', async () => { await workspaceApi.saveGstDetails(party.scope, party.id, party.form); await reload(); }, 'GST details saved.')) setParty(null); }}>
                <Field label="GSTIN" hint={party.scope === 'customer' ? 'Leave empty if the customer is not registered.' : undefined}><input className="erp-input" maxLength={15} value={party.form.gstin} onChange={(e) => setParty({ ...party, form: { ...party.form, gstin: e.target.value.toUpperCase() } })} /></Field>
                <Field label="Address"><input className="erp-input" maxLength={240} value={party.form.address} onChange={(e) => setParty({ ...party, form: { ...party.form, address: e.target.value } })} /></Field>
                <div className="erp-form-grid">
                  <Field label="City"><input className="erp-input" maxLength={80} value={party.form.city} onChange={(e) => setParty({ ...party, form: { ...party.form, city: e.target.value } })} /></Field>
                  <Field label="PIN code"><input className="erp-input" inputMode="numeric" maxLength={6} value={party.form.pincode} onChange={(e) => setParty({ ...party, form: { ...party.form, pincode: e.target.value } })} /></Field>
                </div>
                <Field label="State" hint="A GSTIN already carries the state, and it takes priority."><select className="erp-input" value={party.form.stateCode} onChange={(e) => setParty({ ...party, form: { ...party.form, stateCode: e.target.value } })}><option value="">Choose a state</option>{data.states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></Field>
                {bad}
                <div><button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'party'}>Save details</button></div>
              </form>
            </Dialog>)}
          {eway && (
            <Dialog title={`E-way bill for ${eway.inv.number}`} onClose={() => setEway(null)}>
              <form className="x-stack" onSubmit={async (e) => { e.preventDefault(); const { inv, ...t } = eway; if (await run('eway', () => workspaceApi.downloadEway(inv.id, inv.number, t), 'E-way bill file downloaded.')) setEway(null); }}>
                <Field label="Distance in km"><input className="erp-input" type="number" min={1} max={4000} required value={eway.distanceKm} onChange={(e) => setEway({ ...eway, distanceKm: e.target.value })} /></Field>
                <Field label="Vehicle number" hint="Road transport, for example GJ01AB1234"><input className="erp-input" value={eway.vehicleNo} onChange={(e) => setEway({ ...eway, vehicleNo: e.target.value.toUpperCase() })} /></Field>
                <Field label="Transporter GSTIN" hint="Needed only if you do not have the vehicle number."><input className="erp-input" maxLength={15} value={eway.transporterId} onChange={(e) => setEway({ ...eway, transporterId: e.target.value.toUpperCase() })} /></Field>
                {bad}
                <div><button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'eway'}>Download file</button></div>
              </form>
            </Dialog>)}
          {refs && (
            <Dialog title={`Portal numbers for ${refs.inv.number}`} onClose={() => setRefs(null)}>
              <form className="x-stack" onSubmit={async (e) => { e.preventDefault(); if (await run('refs', async () => { await workspaceApi.saveGstRefs(refs.inv.id, { irn: refs.irn, ewayBillNo: refs.ewayBillNo }); await reload(); }, 'Numbers saved.')) setRefs(null); }}>
                <Field label="IRN" hint="64 characters, from the e-invoice portal"><input className="erp-input" maxLength={64} value={refs.irn} onChange={(e) => setRefs({ ...refs, irn: e.target.value.trim() })} /></Field>
                <Field label="E-way bill number" hint="12 digits"><input className="erp-input" inputMode="numeric" maxLength={12} value={refs.ewayBillNo} onChange={(e) => setRefs({ ...refs, ewayBillNo: e.target.value.trim() })} /></Field>
                {bad}
                <div><button type="submit" className="erp-btn erp-btn--primary" disabled={busy === 'refs'}>Save numbers</button></div>
              </form>
            </Dialog>)}
        </>
      )}
    </View>
  );
}
