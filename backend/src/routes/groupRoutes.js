import express from 'express';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { handle } from '../lib/http.js';
import { computeCustomerBalances, computeSupplierBalances, toRupees } from '../lib/calculations.js';

export const groupRouter = express.Router();
groupRouter.use(requireFirebaseAuth, requireActiveMembership, requireRole('OWNER'));

// Consolidates only businesses this person owns and is active in; memberships come from the database, not the request.
groupRouter.get('/overview', handle(async (req, res) => {
  const owned = req.auth.memberships.filter((m) => m.role === 'OWNER' && m.status === 'ACTIVE').map((m) => m.business);
  const bound = (v, end) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? new Date(`${v}T${end ? '23:59:59.999' : '00:00:00'}Z`) : null);
  const from = bound(req.query.from, false);
  const to = bound(req.query.to, true);
  const date = from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {};
  const rows = await Promise.all(owned.map(async (b) => {
    const where = { businessId: b.id };
    const live = { status: { notIn: ['DRAFT', 'CANCELLED'] } };
    const [sales, expenses, customers, invoices, suppliers, purchases, payments, products] = await Promise.all([
      prisma.invoice.aggregate({ where: { ...where, ...live, ...date }, _sum: { totalP: true, taxP: true }, _count: true }),
      prisma.expense.aggregate({ where: { ...where, status: 'POSTED', ...date }, _sum: { amountP: true } }),
      prisma.customer.findMany({ where: { ...where, archived: false }, select: { id: true, name: true, openingBalP: true } }),
      prisma.invoice.findMany({ where: { ...where, ...live }, select: { customerId: true, status: true, totalP: true } }),
      prisma.supplier.findMany({ where: { ...where, archived: false }, select: { id: true, name: true, openingBalP: true } }),
      prisma.purchaseOrder.findMany({ where: { ...where, ...live }, select: { supplierId: true, status: true, totalP: true } }),
      prisma.payment.findMany({ where, select: { customerId: true, supplierId: true, partyName: true, type: true, status: true, amountP: true } }),
      prisma.product.findMany({ where: { ...where, active: true }, select: { stock: true, costPriceP: true, threshold: true } }),
    ]);
    const receivableP = customers.reduce((s, c) => s + computeCustomerBalances(c, invoices.filter((i) => i.customerId === c.id), payments.filter((p) => p.customerId === c.id || (!p.customerId && p.partyName === c.name))).outstandingP, 0);
    const payableP = suppliers.reduce((s, x) => s + computeSupplierBalances(x, purchases.filter((i) => i.supplierId === x.id), payments.filter((p) => p.supplierId === x.id || (!p.supplierId && p.partyName === x.name))).payableP, 0);
    return {
      id: b.id, name: b.name, city: b.city, currency: b.currency || 'INR', invoices: sales._count,
      sales: toRupees(sales._sum.totalP), tax: toRupees(sales._sum.taxP), expenses: toRupees(expenses._sum.amountP),
      receivable: toRupees(receivableP), payable: toRupees(payableP),
      stockValue: toRupees(products.reduce((s, p) => s + Math.max(0, p.stock) * p.costPriceP, 0)), lowStock: products.filter((p) => p.stock <= p.threshold).length,
    };
  }));
  // Different currencies are never added together.
  const totals = {};
  for (const r of rows) {
    const t = (totals[r.currency] ||= { sales: 0, expenses: 0, receivable: 0, payable: 0, stockValue: 0 });
    for (const k of Object.keys(t)) t[k] = Math.round((t[k] + r[k]) * 100) / 100;
  }
  res.json({ businesses: rows, totals });
}));
