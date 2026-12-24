// CSV import rules. Rows arrive as { field: text }; validation is shared by the preview and the final save.
import { toPaise } from './calculations.js';
import { GSTIN_RE, STATES } from './gst.js';

export const MAX_ROWS = 2000;
const text = (max) => ({ max });
const money = { money: true };
const count = { int: true };
export const IMPORT_FIELDS = {
  customers: {
    name: { ...text(120), required: true }, contact: text(100), phone: text(40), email: text(120), address: text(300), city: text(80), stateCode: { state: true }, pincode: { pin: true }, gstin: { gstin: true }, creditLimit: money, openingBalance: money, notes: text(500),
  },
  suppliers: {
    name: { ...text(120), required: true }, contact: text(100), phone: text(40), email: text(120), address: text(300), city: text(80), gstin: { gstin: true }, paymentTerms: text(40), openingBalance: money, notes: text(500),
  },
  products: {
    sku: { ...text(60), required: true }, name: { ...text(140), required: true }, category: text(60), unit: text(20), unitPrice: { ...money, required: true }, costPrice: money, taxRate: { int: true, upTo: 28 }, stock: count, threshold: count, hsnCode: { hsn: true }, barcode: text(80),
  },
};
const STATE_BY_NAME = new Map(Object.entries(STATES).map(([code, name]) => [name.toLowerCase(), code]));

function readField(raw, rule) {
  const v = String(raw ?? '').trim();
  if (!v) return rule.required ? { error: 'is required' } : { value: undefined };
  if (rule.money || rule.int) {
    const n = Number(v.replace(/[₹,\s]/g, '').replace(/^(rs\.?|inr)/i, '').replace(/%$/, ''));
    if (!Number.isFinite(n) || n < 0 || n > 20_000_000) return { error: 'is not a valid number' };
    if (rule.int && !Number.isInteger(n)) return { error: 'must be a whole number' };
    if (rule.upTo !== undefined && n > rule.upTo) return { error: `must be ${rule.upTo} or less` };
    return { value: n };
  }
  if (rule.gstin) return GSTIN_RE.test(v.toUpperCase()) ? { value: v.toUpperCase() } : { error: 'is not a valid GSTIN' };
  if (rule.hsn) return /^\d{4,8}$/.test(v) ? { value: v } : { error: 'must be 4 to 8 digits' };
  if (rule.pin) return /^[1-9]\d{5}$/.test(v) ? { value: v } : { error: 'must be 6 digits' };
  if (rule.state) {
    const code = STATES[v.padStart(2, '0')] ? v.padStart(2, '0') : STATE_BY_NAME.get(v.toLowerCase());
    return code ? { value: code } : { error: 'is not an Indian state or GST state code' };
  }
  return v.length > rule.max ? { error: `is longer than ${rule.max} characters` } : { value: v };
}

const keyOf = (kind, r) => (kind === 'products' ? r.sku : r.name)?.trim().toLowerCase();

/** Returns one entry per row: { line, data, errors, action } where action is create, update, skip or error. */
export function checkRows(kind, rows, existingKeys, mode) {
  const fields = IMPORT_FIELDS[kind];
  const seen = new Map();
  return rows.map((row, i) => {
    const line = i + 2; // the header is line 1
    const data = {};
    const errors = [];
    for (const [f, rule] of Object.entries(fields)) {
      const r = readField(row[f], rule);
      if (r.error) errors.push(`${f} ${r.error}`);
      else if (r.value !== undefined) data[f] = r.value;
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push('email is not valid');
    if (data.name && data.name.length < 2) errors.push('name is too short');
    const key = keyOf(kind, data);
    if (key && seen.has(key)) errors.push(`repeats line ${seen.get(key)}`);
    else if (key) seen.set(key, line);
    const action = errors.length ? 'error' : existingKeys.has(key) ? (mode === 'update' ? 'update' : 'skip') : 'create';
    return { line, data, errors, action, key };
  });
}

/** Database columns for a checked row. Missing cells are left out, so an update never blanks existing data. */
export function toRecord(kind, d) {
  const out = {};
  for (const f of ['name', 'contact', 'phone', 'email', 'address', 'city', 'stateCode', 'pincode', 'gstin', 'notes', 'paymentTerms', 'sku', 'category', 'unit', 'taxRate', 'threshold', 'hsnCode']) if (d[f] !== undefined) out[f] = d[f];
  if (d.creditLimit !== undefined) out.creditLimitP = toPaise(d.creditLimit);
  if (d.openingBalance !== undefined) out.openingBalP = toPaise(d.openingBalance);
  if (d.unitPrice !== undefined) out.unitPriceP = toPaise(d.unitPrice);
  if (d.costPrice !== undefined) out.costPriceP = toPaise(d.costPrice);
  if (d.barcode !== undefined) out.qrCode = d.barcode;
  return out;
}
