// GST working papers and JSON builders. Pure functions: amounts come in as paise, JSON goes out in rupees.
import { isoDate, toRupees } from './calculations.js';

export const STATES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi',
  '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram',
  16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh',
  24: 'Gujarat', 26: 'Dadra and Nagar Haveli and Daman and Diu', 27: 'Maharashtra', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala',
  33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh', 97: 'Other Territory',
};
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
// Unregistered inter-state invoices above this value are listed one by one (Table 5, B2C Large).
export const B2CL_LIMIT_P = 100_000 * 100;

const cleanGstin = (g) => (GSTIN_RE.test(String(g || '').toUpperCase()) ? String(g).toUpperCase() : null);
export const stateOf = (party) => cleanGstin(party?.gstin)?.slice(0, 2) || (STATES[party?.stateCode] ? party.stateCode : null);
const ddmmyyyy = (d, sep) => isoDate(d).split('-').reverse().join(sep);

/**
 * Splits an invoice into taxable value and tax per line. The invoice-level discount is spread across lines by value,
 * and the last line absorbs rounding so the lines always add up to the stored invoice totals.
 */
export function invoiceTaxLines(inv, business) {
  const nets = inv.items.map((it) => Math.max(0, it.unitPriceP * it.qty - (it.discountP || 0)));
  const totalNet = nets.reduce((a, b) => a + b, 0);
  const taxableTotal = Math.max(0, inv.subtotalP - (inv.discountP || 0));
  const from = stateOf(business);
  const to = stateOf(inv.customer) || from;
  const interState = Boolean(from && to && from !== to);
  let usedTaxable = 0;
  let usedTax = 0;
  const lines = inv.items.map((it, i) => {
    const last = i === inv.items.length - 1;
    const taxableP = last ? taxableTotal - usedTaxable : totalNet ? Math.round((nets[i] * taxableTotal) / totalNet) : 0;
    const taxP = last ? inv.taxP - usedTax : Math.round((taxableP * it.taxRate) / 100);
    usedTaxable += taxableP;
    usedTax += taxP;
    const cgstP = interState ? 0 : Math.floor(taxP / 2);
    return {
      name: it.name, qty: it.qty, unitPriceP: it.unitPriceP, rate: it.taxRate, hsn: it.product?.hsnCode || null, unit: it.product?.unit || 'Pcs',
      taxableP, taxP, igstP: interState ? taxP : 0, cgstP, sgstP: interState ? 0 : taxP - cgstP,
    };
  });
  return { lines, interState, pos: to };
}

const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
function groupBy(rows, keyOf) {
  const m = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    m.set(k, [...(m.get(k) || []), r]);
  }
  return m;
}
const amounts = (rows) => ({
  txval: toRupees(sum(rows, 'taxableP')), iamt: toRupees(sum(rows, 'igstP')), camt: toRupees(sum(rows, 'cgstP')), samt: toRupees(sum(rows, 'sgstP')), csamt: 0,
});

const UQC = { pcs: 'PCS', nos: 'NOS', kg: 'KGS', kgs: 'KGS', box: 'BOX', set: 'SET', ltr: 'LTR', mtr: 'MTR', meter: 'MTR', bag: 'BAG', dozen: 'DOZ', roll: 'ROL', pack: 'PAC' };
const uqc = (u) => UQC[String(u || '').toLowerCase()] || 'OTH';

/** Issues that would make the government tools reject the file. Nothing is guessed to hide them. */
export function gstIssues(business, invoices) {
  const issues = [];
  if (!cleanGstin(business.gstin)) issues.push({ scope: 'business', message: 'Add a valid 15-character business GSTIN.' });
  const products = new Map();
  const customers = new Map();
  for (const inv of invoices) {
    for (const it of inv.items) if (!/^\d{4,8}$/.test(it.product?.hsnCode || '')) products.set(it.productId, it.name);
    const c = inv.customer;
    if (c?.gstin && !cleanGstin(c.gstin)) customers.set(c.id, { name: c.name, message: 'GSTIN is not valid' });
    else if (!stateOf(c)) customers.set(c.id, { name: c.name, message: 'State is missing, so sales are treated as within your state' });
  }
  for (const [id, name] of products) issues.push({ scope: 'product', id, name, message: 'HSN code is missing' });
  for (const [id, c] of customers) issues.push({ scope: 'customer', id, name: c.name, message: c.message });
  return issues;
}

/** GSTR-1 in the offline-tool JSON layout. `period` is YYYY-MM. */
export function buildGstr1(business, invoices, period) {
  const posted = invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'CANCELLED').map((inv) => ({ inv, ...invoiceTaxLines(inv, business) }));
  const itemsOf = (x) => [...groupBy(x.lines, (l) => l.rate)].map(([rate, rows], i) => {
    const a = amounts(rows);
    return { num: i + 1, itm_det: x.interState ? { rt: rate, txval: a.txval, iamt: a.iamt, csamt: 0 } : { rt: rate, txval: a.txval, camt: a.camt, samt: a.samt, csamt: 0 } };
  });
  const head = (x) => ({ inum: x.inv.number, idt: ddmmyyyy(x.inv.date, '-'), val: toRupees(x.inv.totalP) });
  const registered = posted.filter((x) => cleanGstin(x.inv.customer?.gstin));
  const others = posted.filter((x) => !cleanGstin(x.inv.customer?.gstin));
  const large = others.filter((x) => x.interState && x.inv.totalP > B2CL_LIMIT_P);
  const small = others.filter((x) => !large.includes(x));

  const b2b = [...groupBy(registered, (x) => cleanGstin(x.inv.customer.gstin))].map(([ctin, xs]) => ({
    ctin, inv: xs.map((x) => ({ ...head(x), pos: x.pos, rchrg: 'N', inv_typ: 'R', itms: itemsOf(x) })),
  }));
  const b2cl = [...groupBy(large, (x) => x.pos)].map(([pos, xs]) => ({ pos, inv: xs.map((x) => ({ ...head(x), itms: itemsOf(x) })) }));
  const b2cs = [...groupBy(small.flatMap((x) => x.lines.map((l) => ({ ...l, pos: x.pos, interState: x.interState }))), (l) => `${l.pos}|${l.rate}`)].map(([, rows]) => {
    const a = amounts(rows);
    const base = { sply_ty: rows[0].interState ? 'INTER' : 'INTRA', pos: rows[0].pos, typ: 'OE', rt: rows[0].rate, txval: a.txval, csamt: 0 };
    return rows[0].interState ? { ...base, iamt: a.iamt } : { ...base, camt: a.camt, samt: a.samt };
  });
  const hsnRows = (xs) => [...groupBy(xs.flatMap((x) => x.lines), (l) => `${l.hsn}|${l.rate}|${uqc(l.unit)}`)].map(([, rows], i) => ({
    num: i + 1, hsn_sc: rows[0].hsn || '', uqc: uqc(rows[0].unit), qty: sum(rows, 'qty'), rt: rows[0].rate, ...amounts(rows),
  }));
  const all = invoices.filter((i) => i.status !== 'DRAFT').map((i) => i.number).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const cancelled = invoices.filter((i) => i.status === 'CANCELLED').length;
  const [y, m] = period.split('-');
  return {
    gstin: cleanGstin(business.gstin) || '',
    fp: `${m}${y}`,
    b2b, b2cl, b2cs,
    hsn: { hsn_b2b: hsnRows(registered), hsn_b2c: hsnRows(others) },
    doc_issue: all.length ? { doc_det: [{ doc_num: 1, docs: [{ num: 1, from: all[0], to: all.at(-1), totnum: all.length, cancel: cancelled, net_issue: all.length - cancelled }] }] } : { doc_det: [] },
  };
}

/** GSTR-3B working summary. Input credit is an estimate from purchase orders; it must be matched with GSTR-2B. */
export function buildGstr3b(business, invoices, purchases) {
  const rows = invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'CANCELLED').flatMap((i) => invoiceTaxLines(i, business).lines);
  const taxed = amounts(rows.filter((r) => r.rate > 0));
  const nil = amounts(rows.filter((r) => r.rate === 0));
  const from = stateOf(business);
  const itc = { igst: 0, cgst: 0, sgst: 0 };
  for (const p of purchases.filter((x) => x.status === 'RECEIVED' && cleanGstin(x.supplier?.gstin))) {
    if (from && stateOf(p.supplier) !== from) itc.igst += p.taxP;
    else {
      const half = Math.floor(p.taxP / 2);
      itc.cgst += half;
      itc.sgst += p.taxP - half;
    }
  }
  return {
    outwardTaxable: { taxableValue: taxed.txval, igst: taxed.iamt, cgst: taxed.camt, sgst: taxed.samt },
    nilRated: nil.txval,
    estimatedItc: { igst: toRupees(itc.igst), cgst: toRupees(itc.cgst), sgst: toRupees(itc.sgst) },
    totalTax: toRupees(sum(rows, 'taxP')),
    totalItc: toRupees(itc.igst + itc.cgst + itc.sgst),
  };
}

const partyIssues = (label, p, needGstin) => {
  const out = [];
  if (needGstin && !cleanGstin(p.gstin)) out.push(`${label}: valid GSTIN`);
  if (!p.address || String(p.address).trim().length < 3) out.push(`${label}: address`);
  if (!p.city) out.push(`${label}: city`);
  if (!/^[1-9]\d{5}$/.test(p.pincode || '')) out.push(`${label}: 6-digit PIN code`);
  if (!stateOf(p)) out.push(`${label}: state`);
  return out;
};
const missingHsn = (lines) => lines.filter((l) => !/^\d{4,8}$/.test(l.hsn || '')).map((l) => `HSN code for ${l.name}`);

/** E-invoice (INV-01, version 1.1) JSON for upload to the IRP. Returns { missing } instead of an invalid file. */
export function buildEInvoice(business, inv) {
  const { lines, interState, pos } = invoiceTaxLines(inv, business);
  const missing = [...partyIssues('Your business', business, true), ...partyIssues('Customer', inv.customer, true), ...missingHsn(lines)];
  if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') missing.unshift('An issued invoice');
  if (inv.number.length > 16) missing.push('Invoice number of 16 characters or fewer');
  if (missing.length) return { missing: [...new Set(missing)] };
  const party = (p) => ({ Gstin: cleanGstin(p.gstin), LglNm: p.name, Addr1: String(p.address).slice(0, 100), Loc: p.city, Pin: Number(p.pincode), Stcd: stateOf(p) });
  const itemList = lines.map((l, i) => {
    const gross = l.unitPriceP * l.qty;
    return {
      SlNo: String(i + 1), PrdDesc: l.name, IsServc: l.hsn.startsWith('99') ? 'Y' : 'N', HsnCd: l.hsn, Qty: l.qty, Unit: uqc(l.unit), UnitPrice: toRupees(l.unitPriceP),
      TotAmt: toRupees(gross), Discount: toRupees(gross - l.taxableP), AssAmt: toRupees(l.taxableP), GstRt: l.rate,
      IgstAmt: toRupees(l.igstP), CgstAmt: toRupees(l.cgstP), SgstAmt: toRupees(l.sgstP), TotItemVal: toRupees(l.taxableP + l.taxP),
    };
  });
  return {
    json: {
      Version: '1.1',
      TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: 'N', IgstOnIntra: 'N' },
      DocDtls: { Typ: 'INV', No: inv.number, Dt: ddmmyyyy(inv.date, '/') },
      SellerDtls: party(business),
      BuyerDtls: { ...party(inv.customer), Pos: pos },
      ItemList: itemList,
      ValDtls: {
        AssVal: toRupees(sum(lines, 'taxableP')), IgstVal: toRupees(sum(lines, 'igstP')), CgstVal: toRupees(sum(lines, 'cgstP')), SgstVal: toRupees(sum(lines, 'sgstP')), TotInvVal: toRupees(inv.totalP),
      },
    },
    interState,
  };
}

/** E-way bill bulk-upload JSON. transport: { distanceKm, vehicleNo, transporterId, mode } */
export function buildEwayBill(business, inv, transport) {
  const { lines, interState, pos } = invoiceTaxLines(inv, business);
  const vehicle = String(transport.vehicleNo || '').replace(/[\s-]/g, '').toUpperCase();
  const missing = [...partyIssues('Your business', business, true), ...partyIssues('Customer', inv.customer, false), ...missingHsn(lines)];
  if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') missing.unshift('An issued invoice');
  if (!(transport.distanceKm > 0 && transport.distanceKm <= 4000)) missing.push('Distance in km (1 to 4000)');
  if (!/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(vehicle) && !cleanGstin(transport.transporterId)) missing.push('Vehicle number or transporter GSTIN');
  if (missing.length) return { missing: [...new Set(missing)] };
  return {
    json: {
      version: '1.0.0621',
      billLists: [{
        userGstin: cleanGstin(business.gstin), supplyType: 'O', subSupplyType: 1, docType: 'INV', docNo: inv.number, docDate: ddmmyyyy(inv.date, '/'), transType: 1,
        fromGstin: cleanGstin(business.gstin), fromTrdName: business.name, fromAddr1: business.address, fromPlace: business.city, fromPincode: Number(business.pincode), fromStateCode: Number(stateOf(business)), actualFromStateCode: Number(stateOf(business)),
        toGstin: cleanGstin(inv.customer.gstin) || 'URP', toTrdName: inv.customer.name, toAddr1: inv.customer.address, toPlace: inv.customer.city, toPincode: Number(inv.customer.pincode), toStateCode: Number(pos), actualToStateCode: Number(pos),
        totalValue: toRupees(sum(lines, 'taxableP')), cgstValue: toRupees(sum(lines, 'cgstP')), sgstValue: toRupees(sum(lines, 'sgstP')), igstValue: toRupees(sum(lines, 'igstP')), cessValue: 0, totInvValue: toRupees(inv.totalP),
        transMode: Number(transport.mode || 1), transDistance: Math.round(transport.distanceKm), transporterId: cleanGstin(transport.transporterId) || '', vehicleNo: vehicle, vehicleType: 'R',
        itemList: lines.map((l, i) => ({
          itemNo: i + 1, productName: l.name, hsnCode: Number(l.hsn), quantity: l.qty, qtyUnit: uqc(l.unit), taxableAmount: toRupees(l.taxableP),
          cgstRate: interState ? 0 : l.rate / 2, sgstRate: interState ? 0 : l.rate / 2, igstRate: interState ? l.rate : 0, cessRate: 0,
        })),
      }],
    },
  };
}
