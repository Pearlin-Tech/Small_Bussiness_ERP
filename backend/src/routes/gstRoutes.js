import express from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { fail, handle, parse } from '../lib/http.js';
import { buildEInvoice, buildEwayBill, buildGstr1, buildGstr3b, GSTIN_RE, gstIssues, STATES } from '../lib/gst.js';
import { isoDate, toRupees } from '../lib/calculations.js';

export const gstRouter = express.Router();
gstRouter.use(requireFirebaseAuth, requireActiveMembership, requireRole('OWNER', 'MANAGER'));

const FULL = { customer: true, items: { include: { product: { select: { hsnCode: true, unit: true } } } } };
const periodOf = (req) => {
  const p = String(req.query.period || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(p)) throw fail(400, 'Choose a month.');
  const start = new Date(`${p}-01T00:00:00Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  return { period: p, where: { gte: start, lt: end } };
};
const invoicesIn = (businessId, where) => prisma.invoice.findMany({ where: { businessId, date: where }, include: FULL, orderBy: { date: 'asc' } });
const download = (res, name, json) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name.replace(/[^\w.-]/g, '-')}"`);
  res.send(JSON.stringify(json, null, 2));
};

gstRouter.get('/summary', handle(async (req, res) => {
  const { period, where } = periodOf(req);
  const business = req.auth.membership.business;
  const [invoices, purchases] = await Promise.all([
    invoicesIn(business.id, where),
    prisma.purchaseOrder.findMany({ where: { businessId: business.id, date: where }, include: { supplier: true } }),
  ]);
  const live = invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'CANCELLED');
  const g1 = buildGstr1(business, invoices, period);
  res.json({
    period,
    business: { gstin: business.gstin || '', address: business.address || '', city: business.city || '', stateCode: business.stateCode || '', pincode: business.pincode || '' },
    states: Object.entries(STATES).map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name)),
    gstr1: { b2b: g1.b2b.reduce((s, x) => s + x.inv.length, 0), b2cl: g1.b2cl.reduce((s, x) => s + x.inv.length, 0), b2cs: g1.b2cs.length, hsn: g1.hsn.hsn_b2b.length + g1.hsn.hsn_b2c.length },
    gstr3b: buildGstr3b(business, invoices, purchases),
    issues: gstIssues(business, live),
    invoices: live.map((i) => ({ id: i.id, number: i.number, date: isoDate(i.date), customer: i.customer.name, customerId: i.customerId, registered: GSTIN_RE.test(i.customer.gstin || ''), total: toRupees(i.totalP), irn: i.irn || '', ewayBillNo: i.ewayBillNo || '' })),
  });
}));

gstRouter.get('/gstr1.json', handle(async (req, res) => {
  const { period, where } = periodOf(req);
  const business = req.auth.membership.business;
  if (!GSTIN_RE.test(business.gstin || '')) throw fail(422, 'Add your business GSTIN before downloading GSTR-1.');
  download(res, `GSTR1_${business.gstin}_${period}.json`, buildGstr1(business, await invoicesIn(business.id, where), period));
}));

const one = async (req) => {
  const inv = await prisma.invoice.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId }, include: FULL });
  if (!inv) throw fail(404, 'Invoice not found.');
  return inv;
};
const orMissing = (r) => {
  if (r.missing) throw fail(422, `Still needed: ${r.missing.join('; ')}.`, 'DETAILS_MISSING');
  return r.json;
};
gstRouter.get('/invoices/:id/einvoice.json', handle(async (req, res) => {
  const inv = await one(req);
  download(res, `einvoice-${inv.number}.json`, [orMissing(buildEInvoice(req.auth.membership.business, inv))]);
}));
gstRouter.get('/invoices/:id/eway.json', handle(async (req, res) => {
  const inv = await one(req);
  const t = { distanceKm: Number(req.query.distanceKm), vehicleNo: req.query.vehicleNo, transporterId: String(req.query.transporterId || '').toUpperCase(), mode: 1 };
  download(res, `ewaybill-${inv.number}.json`, orMissing(buildEwayBill(req.auth.membership.business, inv, t)));
}));

gstRouter.patch('/invoices/:id/references', handle(async (req, res) => {
  const d = parse(z.object({
    irn: z.string().trim().regex(/^([0-9a-fA-F]{64})?$/, 'An IRN has 64 characters.').optional(),
    ewayBillNo: z.string().trim().regex(/^(\d{12})?$/, 'An e-way bill number has 12 digits.').optional(),
  }), req.body);
  const r = await prisma.invoice.updateMany({ where: { id: req.params.id, businessId: req.auth.businessId }, data: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v || null])) });
  if (!r.count) throw fail(404, 'Invoice not found.');
  res.json({ ok: true });
}));

const state = z.string().refine((v) => v === '' || Boolean(STATES[v]), 'Choose a state.');
const pin = z.string().trim().regex(/^([1-9]\d{5})?$/, 'A PIN code has 6 digits.');
const gstin = z.string().trim().toUpperCase().refine((v) => v === '' || GSTIN_RE.test(v), 'That GSTIN is not valid.');
const partySchema = z.object({ gstin: gstin.optional(), stateCode: state.optional(), pincode: pin.optional(), address: z.string().trim().max(240).optional(), city: z.string().trim().max(80).optional() });
const clean = (d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== undefined && !(k === 'city' && !v)).map(([k, v]) => [k, v || null]));

gstRouter.patch('/details/business', requireRole('OWNER'), handle(async (req, res) => {
  await prisma.business.update({ where: { id: req.auth.businessId }, data: clean(parse(partySchema, req.body)) });
  res.json({ ok: true });
}));
gstRouter.get('/details/customer/:id', handle(async (req, res) => {
  const c = await prisma.customer.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
  if (!c) throw fail(404, 'Customer not found.');
  res.json({ name: c.name, gstin: c.gstin || '', stateCode: c.stateCode || '', pincode: c.pincode || '', address: c.address || '', city: c.city || '' });
}));
gstRouter.patch('/details/customer/:id', handle(async (req, res) => {
  const r = await prisma.customer.updateMany({ where: { id: req.params.id, businessId: req.auth.businessId }, data: clean(parse(partySchema, req.body)) });
  if (!r.count) throw fail(404, 'Customer not found.');
  res.json({ ok: true });
}));
gstRouter.patch('/details/product/:id', handle(async (req, res) => {
  const { hsnCode } = parse(z.object({ hsnCode: z.string().trim().regex(/^\d{4,8}$/, 'An HSN code has 4 to 8 digits.') }), req.body);
  const r = await prisma.product.updateMany({ where: { id: req.params.id, businessId: req.auth.businessId }, data: { hsnCode } });
  if (!r.count) throw fail(404, 'Product not found.');
  res.json({ ok: true });
}));
