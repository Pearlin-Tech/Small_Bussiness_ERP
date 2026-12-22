import express from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';

export const erpRouter = express.Router();

// Every ERP route requires a verified Firebase token + active DB membership.
erpRouter.use(requireFirebaseAuth, requireActiveMembership);

const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
const toRupees = (paise) => Math.round(Number(paise || 0)) / 100;
const isoDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '2026-12-22');

const invStatusLabel = { DRAFT: 'Draft', UNPAID: 'Unpaid', PARTIAL: 'Partial', PAID: 'Paid', CANCELLED: 'Draft' };
const poStatusLabel = { DRAFT: 'Ordered', ORDERED: 'Ordered', PARTIAL: 'Partial', RECEIVED: 'Received', CANCELLED: 'Ordered' };
const payTypeLabel = { INCOMING: 'Incoming', OUTGOING: 'Outgoing' };
const payMethodLabel = { UPI: 'UPI', BANK_TRANSFER: 'Bank Transfer', CASH: 'Cash', CARD: 'Card' };
const payMethodEnum = { UPI: 'UPI', 'Bank Transfer': 'BANK_TRANSFER', Cash: 'CASH', Card: 'CARD' };
const payStatusLabel = { COMPLETED: 'Completed', REVERSED: 'Reversed' };
const expStatusLabel = { DRAFT: 'Draft', POSTED: 'Posted' };

function mapWorkspacePayload({ business, customers, suppliers, products, invoices, purchases, payments, expenses, team, masterItems }) {
  const lowCount = products.filter((p) => p.stock > 0 && p.stock <= p.threshold).length;
  const outCount = products.filter((p) => p.stock === 0).length;
  const draftCount = invoices.filter((i) => i.status === 'DRAFT').length;
  const alerts = [];
  if (outCount > 0) alerts.push({ id: 'al-out', tone: 'danger', title: `${outCount} product(s) out of stock`, detail: 'Restock items at 0 units via purchase orders.', time: 'Live', module: 'inventory', unread: true });
  if (lowCount > 0) alerts.push({ id: 'al-low', tone: 'warning', title: `${lowCount} item(s) below reorder level`, detail: 'Check Inventory to avoid stockouts.', time: 'Live', module: 'inventory', unread: true });
  if (draftCount > 0) alerts.push({ id: 'al-drf', tone: 'info', title: `${draftCount} draft invoice(s) pending`, detail: 'Issue drafts to update stock and receivables.', time: 'Live', module: 'invoices', unread: false });

  return {
    business: {
      id: business.id,
      name: business.name,
      city: business.city,
      address: business.address || '',
      phone: business.phone || '',
      currency: business.currency || 'INR',
      gstin: business.gstin || '',
      invoicePrefix: business.invoicePrefix,
      poPrefix: business.poPrefix || 'PO-26',
      paymentTerms: business.paymentTerms || 'Net 15',
      defaultTaxRate: business.defaultTaxRate,
      industry: 'Business Operations',
    },
    customers: customers.map((c) => ({
      id: c.id,
      name: c.name,
      contact: c.contact,
      phone: c.phone || '',
      email: c.email || '',
      city: c.city || '',
      creditLimit: toRupees(c.creditLimitP),
      createdAt: isoDate(c.createdAt),
    })),
    suppliers: suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      contact: s.contact,
      phone: s.phone || '',
      email: s.email || '',
      city: s.city || '',
      paymentTerms: s.paymentTerms || 'Net 30',
    })),
    products: products.map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      unitPrice: toRupees(p.unitPriceP),
      costPrice: toRupees(p.costPriceP),
      taxRate: p.taxRate,
      stock: p.stock,
      threshold: p.threshold,
      unit: p.unit,
      imageUrl: p.imageUrl || undefined,
      qrCode: p.qrCode || p.sku,
    })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      number: inv.number,
      customerId: inv.customerId,
      customerName: inv.customer?.name || 'Customer',
      date: isoDate(inv.date),
      dueDate: isoDate(inv.dueDate),
      items: (inv.items || []).map((it) => ({
        productId: it.productId,
        productName: it.name,
        qty: it.qty,
        unitPrice: toRupees(it.unitPriceP),
        taxRate: it.taxRate,
      })),
      subtotal: toRupees(inv.subtotalP),
      tax: toRupees(inv.taxP),
      total: toRupees(inv.totalP),
      paidAmount: toRupees(inv.paidAmountP),
      status: invStatusLabel[inv.status] || 'Draft',
    })),
    purchases: purchases.map((po) => {
      const orderedQty = (po.items || []).reduce((s, it) => s + it.orderedQty, 0);
      const receivedQty = (po.items || []).reduce((s, it) => s + it.receivedQty, 0);
      return {
        id: po.id,
        number: po.number,
        supplierId: po.supplierId,
        supplierName: po.supplier?.name || 'Supplier',
        date: isoDate(po.date),
        total: toRupees(po.totalP),
        paidAmount: toRupees(po.paidAmountP),
        orderedQty,
        receivedQty,
        status: poStatusLabel[po.status] || 'Ordered',
        summary: po.summary || 'Purchase order',
      };
    }),
    payments: payments.map((p) => ({
      id: p.id,
      ref: p.ref,
      date: isoDate(p.date),
      partyName: p.partyName,
      type: payTypeLabel[p.type] || 'Incoming',
      method: payMethodLabel[p.method] || 'Bank Transfer',
      amount: toRupees(p.amountP),
      allocation: p.allocation || 'Direct entry',
      status: payStatusLabel[p.status] || 'Completed',
    })),
    expenses: expenses.map((e) => ({
      id: e.id,
      number: e.number,
      date: isoDate(e.date),
      category: e.category,
      vendor: e.vendor,
      note: e.note || '',
      amount: toRupees(e.amountP),
      status: expStatusLabel[e.status] || 'Draft',
    })),
    team: team.map((m) => ({
      id: m.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role.toLowerCase(),
      modules: m.modules,
      status: m.status === 'ACTIVE' ? 'Active' : m.status === 'INVITED' ? 'Invited' : 'Suspended',
      lastActive: m.lastActiveAt ? isoDate(m.lastActiveAt) : 'Pending',
    })),
    masterItems: masterItems.map((m) => ({ id: m.id, kind: m.kind, value: m.value })),
    alerts,
  };
}

// GET /api/workspace — role-scoped snapshot of the active business
erpRouter.get('/workspace', async (req, res) => {
  const businessId = req.auth.businessId;
  const role = req.auth.role;
  const canSeeSuppliers = role !== 'SALES';
  const canSeeInvoices = role !== 'PURCHASING';
  const canSeeExpenses = role !== 'SALES';
  const canSeeTeam = role === 'OWNER';

  try {
    const [customers, suppliers, products, invoices, purchases, payments, expenses, team, masterItems] =
      await Promise.all([
        prisma.customer.findMany({ where: { businessId, archived: false }, orderBy: { createdAt: 'desc' } }),
        canSeeSuppliers ? prisma.supplier.findMany({ where: { businessId, archived: false }, orderBy: { createdAt: 'desc' } }) : [],
        prisma.product.findMany({ where: { businessId, active: true }, orderBy: { createdAt: 'desc' } }),
        canSeeInvoices ? prisma.invoice.findMany({ where: { businessId }, include: { customer: true, items: true }, orderBy: { createdAt: 'desc' } }) : [],
        canSeeSuppliers ? prisma.purchaseOrder.findMany({ where: { businessId }, include: { supplier: true, items: true }, orderBy: { createdAt: 'desc' } }) : [],
        prisma.payment.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' } }),
        canSeeExpenses ? prisma.expense.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' } }) : [],
        canSeeTeam ? prisma.businessMembership.findMany({ where: { businessId }, include: { user: true }, orderBy: { createdAt: 'asc' } }) : [],
        prisma.masterDataItem.findMany({ where: { businessId }, orderBy: { value: 'asc' } }),
      ]);

    return res.json(
      mapWorkspacePayload({
        business: req.auth.membership.business,
        customers,
        suppliers,
        products,
        invoices,
        purchases,
        payments,
        expenses,
        team,
        masterItems,
      })
    );
  } catch (err) {
    console.error('Workspace load error:', err);
    return res.status(500).json({ error: 'WORKSPACE_LOAD_FAILED', message: 'Failed to load workspace data.' });
  }
});

// ---- CUSTOMERS ----
const customerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contact: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  creditLimit: z.number().min(0).optional(),
});

erpRouter.post('/customers', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const parsed = customerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid customer.' });
  try {
    const c = await prisma.customer.create({
      data: {
        businessId: req.auth.businessId,
        name: parsed.data.name,
        contact: parsed.data.contact,
        phone: parsed.data.phone || null,
        email: parsed.data.email || null,
        city: parsed.data.city || null,
        creditLimitP: toPaise(parsed.data.creditLimit ?? 200000),
      },
    });
    return res.status(201).json({ id: c.id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create customer.' });
  }
});

// ---- PRODUCTS & ATOMIC STOCK ADJUSTMENT ----
const productSchema = z.object({
  sku: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(140),
  category: z.string().trim().min(1).max(60),
  unit: z.string().trim().min(1).max(20).default('Pcs'),
  unitPrice: z.number().positive(),
  costPrice: z.number().min(0).optional(),
  taxRate: z.number().int().min(0).max(28).default(18),
  stock: z.number().int().min(0).default(0),
  threshold: z.number().int().min(0).default(10),
  imageUrl: z.string().max(400000).optional(),
  qrCode: z.string().max(120).optional(),
});

erpRouter.post('/products', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid product.' });
  try {
    const p = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          businessId: req.auth.businessId,
          sku: parsed.data.sku,
          name: parsed.data.name,
          category: parsed.data.category,
          unit: parsed.data.unit,
          unitPriceP: toPaise(parsed.data.unitPrice),
          costPriceP: toPaise(parsed.data.costPrice ?? parsed.data.unitPrice * 0.72),
          taxRate: parsed.data.taxRate,
          stock: parsed.data.stock,
          threshold: parsed.data.threshold,
          imageUrl: parsed.data.imageUrl || null,
          qrCode: parsed.data.qrCode || parsed.data.sku,
        },
      });
      if (parsed.data.stock > 0) {
        await tx.inventoryMovement.create({
          data: {
            businessId: req.auth.businessId,
            productId: created.id,
            delta: parsed.data.stock,
            reason: 'Opening stock',
            refType: 'ADJUSTMENT',
            refId: created.id,
          },
        });
      }
      return created;
    });
    return res.status(201).json({ id: p.id });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'DUPLICATE_SKU', message: 'A product with this SKU already exists.' });
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create product.' });
  }
});

const adjustSchema = z.object({ delta: z.number().int().refine((v) => v !== 0, 'Adjustment cannot be zero'), reason: z.string().trim().max(120).optional() });

erpRouter.post('/products/:id/adjust', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = adjustSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid adjustment.' });
  const { delta, reason } = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      // Atomic conditional update prevents stock from ever dropping below zero
      const updated = await tx.product.updateMany({
        where: {
          id: req.params.id,
          businessId: req.auth.businessId,
          ...(delta < 0 ? { stock: { gte: Math.abs(delta) } } : {}),
        },
        data: { stock: { increment: delta } },
      });
      if (updated.count === 0) {
        const err = new Error(delta < 0 ? 'Insufficient stock — cannot go below zero.' : 'Product not found.');
        err.status = delta < 0 ? 409 : 404;
        throw err;
      }
      await tx.inventoryMovement.create({
        data: {
          businessId: req.auth.businessId,
          productId: req.params.id,
          delta,
          reason: reason || 'Manual stock adjustment',
          refType: 'ADJUSTMENT',
          refId: req.params.id,
        },
      });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'ADJUST_FAILED', message: err.message || 'Could not adjust stock.' });
  }
});

// ---- PURCHASES & IDEMPOTENT RECEIVING ----
const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  orderedQty: z.number().int().positive(),
  total: z.number().positive(),
  summary: z.string().trim().max(180).optional(),
  productId: z.string().optional(),
});

erpRouter.post('/purchases', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = purchaseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid purchase order.' });
  try {
    const supplier = await prisma.supplier.findFirst({ where: { id: parsed.data.supplierId, businessId: req.auth.businessId } });
    if (!supplier) return res.status(404).json({ error: 'NOT_FOUND', message: 'Supplier not found in this business.' });
    const count = await prisma.purchaseOrder.count({ where: { businessId: req.auth.businessId } });
    const number = `${req.auth.membership.business.poPrefix}-${String(count + 1).padStart(4, '0')}`;
    const prod = parsed.data.productId
      ? await prisma.product.findFirst({ where: { id: parsed.data.productId, businessId: req.auth.businessId } })
      : await prisma.product.findFirst({ where: { businessId: req.auth.businessId } });
    const po = await prisma.purchaseOrder.create({
      data: {
        businessId: req.auth.businessId,
        number,
        supplierId: supplier.id,
        totalP: toPaise(parsed.data.total),
        status: 'ORDERED',
        summary: parsed.data.summary || 'Stock replenishment order',
        ...(prod
          ? {
              items: {
                create: {
                  productId: prod.id,
                  orderedQty: parsed.data.orderedQty,
                  receivedQty: 0,
                  unitCostP: toPaise(parsed.data.total / parsed.data.orderedQty),
                  taxRate: prod.taxRate,
                },
              },
            }
          : {}),
      },
    });
    return res.status(201).json({ id: po.id, number: po.number });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create purchase order.' });
  }
});

erpRouter.post('/purchases/:id/receive', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const mode = req.body?.mode === 'partial' ? 'partial' : 'full';
  try {
    await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: req.params.id, businessId: req.auth.businessId },
        include: { items: true },
      });
      if (!po) throw Object.assign(new Error('Purchase order not found.'), { status: 404 });
      if (po.status === 'RECEIVED') {
        throw Object.assign(new Error('Purchase order is already fully received.'), { status: 409 });
      }
      if (mode === 'partial' && po.status === 'PARTIAL') {
        throw Object.assign(new Error('Already partially received. Use Receive full to finish.'), { status: 409 });
      }

      // Guard status atomically to block concurrent double-receiving
      const nextStatus = mode === 'full' ? 'RECEIVED' : 'PARTIAL';
      const guard = await tx.purchaseOrder.updateMany({
        where: { id: po.id, businessId: req.auth.businessId, status: po.status },
        data: { status: nextStatus },
      });
      if (guard.count === 0) {
        throw Object.assign(new Error('Purchase order was already updated. Refresh and try again.'), { status: 409 });
      }

      for (const item of po.items) {
        const remaining = Math.max(0, item.orderedQty - item.receivedQty);
        const addQty = mode === 'full' ? remaining : Math.min(remaining, Math.max(1, Math.ceil(item.orderedQty / 2) - item.receivedQty));
        if (addQty > 0) {
          await tx.purchaseOrderItem.update({
            where: { id: item.id },
            data: { receivedQty: { increment: addQty } },
          });
          await tx.product.updateMany({
            where: { id: item.productId, businessId: req.auth.businessId },
            data: { stock: { increment: addQty } },
          });
          await tx.inventoryMovement.create({
            data: {
              businessId: req.auth.businessId,
              productId: item.productId,
              delta: addQty,
              reason: `Received against ${po.number}`,
              refType: 'PURCHASE',
              refId: po.id,
            },
          });
        }
      }
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'RECEIVE_FAILED', message: err.message || 'Could not receive purchase.' });
  }
});

// ---- INVOICES (ATOMIC STOCK DEDUCTION & IDEMPOTENT ISSUE/PAY) ----
const invoiceSchema = z.object({
  customerId: z.string().min(1),
  productId: z.string().min(1),
  qty: z.number().int().positive(),
  status: z.enum(['Draft', 'Unpaid', 'Paid']).default('Unpaid'),
});

erpRouter.post('/invoices', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const parsed = invoiceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid invoice.' });

  try {
    const created = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({ where: { id: parsed.data.customerId, businessId: req.auth.businessId } });
      const product = await tx.product.findFirst({ where: { id: parsed.data.productId, businessId: req.auth.businessId } });
      if (!customer || !product) throw Object.assign(new Error('Customer or product not found in this business.'), { status: 404 });

      const statusMap = { Draft: 'DRAFT', Unpaid: 'UNPAID', Paid: 'PAID' };
      const dbStatus = statusMap[parsed.data.status];
      const subtotalP = product.unitPriceP * parsed.data.qty;
      const taxP = Math.round((subtotalP * product.taxRate) / 100);
      const totalP = subtotalP + taxP;
      const count = await tx.invoice.count({ where: { businessId: req.auth.businessId } });
      const number = `${req.auth.membership.business.invoicePrefix}-${String(count + 1).padStart(4, '0')}`;

      // Non-draft invoices deduct stock atomically with gte guard (never below zero)
      if (dbStatus !== 'DRAFT') {
        const dec = await tx.product.updateMany({
          where: { id: product.id, businessId: req.auth.businessId, stock: { gte: parsed.data.qty } },
          data: { stock: { decrement: parsed.data.qty } },
        });
        if (dec.count === 0) {
          throw Object.assign(new Error(`Insufficient stock for ${product.name} (${product.stock} available).`), { status: 409 });
        }
      }

      const inv = await tx.invoice.create({
        data: {
          businessId: req.auth.businessId,
          number,
          customerId: customer.id,
          dueDate: new Date(Date.now() + 15 * 86400000),
          subtotalP,
          taxP,
          totalP,
          paidAmountP: dbStatus === 'PAID' ? totalP : 0,
          status: dbStatus,
          items: {
            create: {
              productId: product.id,
              name: product.name,
              qty: parsed.data.qty,
              unitPriceP: product.unitPriceP,
              taxRate: product.taxRate,
            },
          },
        },
      });

      if (dbStatus !== 'DRAFT') {
        await tx.inventoryMovement.create({
          data: {
            businessId: req.auth.businessId,
            productId: product.id,
            delta: -parsed.data.qty,
            reason: `Issued ${number}`,
            refType: 'INVOICE',
            refId: inv.id,
          },
        });
      }

      if (dbStatus === 'PAID') {
        const payCount = await tx.payment.count({ where: { businessId: req.auth.businessId } });
        await tx.payment.create({
          data: {
            businessId: req.auth.businessId,
            ref: `RCPT-${String(payCount + 1).padStart(4, '0')}`,
            partyName: customer.name,
            type: 'INCOMING',
            method: 'BANK_TRANSFER',
            amountP: totalP,
            allocation: number,
            status: 'COMPLETED',
          },
        });
      }

      return inv;
    });

    return res.status(201).json({ id: created.id, number: created.number });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'INVOICE_FAILED', message: err.message || 'Could not create invoice.' });
  }
});

erpRouter.post('/invoices/:id/issue', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId }, include: { items: true } });
      if (!inv) throw Object.assign(new Error('Invoice not found.'), { status: 404 });
      const guard = await tx.invoice.updateMany({
        where: { id: inv.id, businessId: req.auth.businessId, status: 'DRAFT' },
        data: { status: 'UNPAID' },
      });
      if (guard.count === 0) throw Object.assign(new Error('Only draft invoices can be issued.'), { status: 409 });

      for (const item of inv.items) {
        const dec = await tx.product.updateMany({
          where: { id: item.productId, businessId: req.auth.businessId, stock: { gte: item.qty } },
          data: { stock: { decrement: item.qty } },
        });
        if (dec.count === 0) {
          throw Object.assign(new Error(`Insufficient stock for ${item.name}.`), { status: 409 });
        }
        await tx.inventoryMovement.create({
          data: {
            businessId: req.auth.businessId,
            productId: item.productId,
            delta: -item.qty,
            reason: `Issued ${inv.number}`,
            refType: 'INVOICE',
            refId: inv.id,
          },
        });
      }
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'ISSUE_FAILED', message: err.message || 'Could not issue invoice.' });
  }
});

erpRouter.post('/invoices/:id/pay', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findFirst({
        where: { id: req.params.id, businessId: req.auth.businessId },
        include: { customer: true },
      });
      if (!inv) throw Object.assign(new Error('Invoice not found.'), { status: 404 });
      const remaining = Math.max(0, inv.totalP - inv.paidAmountP);
      if (inv.status === 'PAID' || remaining <= 0) {
        throw Object.assign(new Error('Invoice is already paid.'), { status: 409 });
      }
      const guard = await tx.invoice.updateMany({
        where: { id: inv.id, businessId: req.auth.businessId, status: { in: ['UNPAID', 'PARTIAL'] } },
        data: { paidAmountP: inv.totalP, status: 'PAID' },
      });
      if (guard.count === 0) throw Object.assign(new Error('Invoice was already settled.'), { status: 409 });

      const payCount = await tx.payment.count({ where: { businessId: req.auth.businessId } });
      await tx.payment.create({
        data: {
          businessId: req.auth.businessId,
          ref: `RCPT-${String(payCount + 1).padStart(4, '0')}`,
          partyName: inv.customer?.name || 'Customer',
          type: 'INCOMING',
          method: 'BANK_TRANSFER',
          amountP: remaining,
          allocation: inv.number,
          status: 'COMPLETED',
        },
      });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'PAY_FAILED', message: err.message || 'Could not record payment.' });
  }
});

// ---- PAYMENTS ----
const paymentSchema = z.object({
  partyName: z.string().trim().min(1).max(120),
  type: z.enum(['Incoming', 'Outgoing']),
  method: z.enum(['UPI', 'Bank Transfer', 'Cash', 'Card']),
  amount: z.number().positive(),
  allocation: z.string().trim().max(120).optional(),
});

erpRouter.post('/payments', requireRole('OWNER', 'MANAGER', 'SALES', 'PURCHASING'), async (req, res) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid payment.' });
  try {
    const count = await prisma.payment.count({ where: { businessId: req.auth.businessId } });
    const prefix = parsed.data.type === 'Incoming' ? 'RCPT' : 'PYMT';
    const p = await prisma.payment.create({
      data: {
        businessId: req.auth.businessId,
        ref: `${prefix}-${String(count + 1).padStart(4, '0')}`,
        partyName: parsed.data.partyName,
        type: parsed.data.type === 'Incoming' ? 'INCOMING' : 'OUTGOING',
        method: payMethodEnum[parsed.data.method] || 'BANK_TRANSFER',
        amountP: toPaise(parsed.data.amount),
        allocation: parsed.data.allocation || 'Manual entry',
        status: 'COMPLETED',
      },
    });
    return res.status(201).json({ id: p.id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not record payment.' });
  }
});

erpRouter.post('/payments/:id/reverse', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  try {
    const updated = await prisma.payment.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId, status: 'COMPLETED' },
      data: { status: 'REVERSED' },
    });
    if (updated.count === 0) return res.status(409).json({ error: 'ALREADY_REVERSED', message: 'Payment is already reversed or not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'REVERSE_FAILED', message: 'Could not reverse payment.' });
  }
});

// ---- EXPENSES ----
const expenseSchema = z.object({
  category: z.string().trim().min(1).max(60),
  vendor: z.string().trim().min(1).max(120),
  note: z.string().trim().max(240).optional(),
  amount: z.number().positive(),
  status: z.enum(['Draft', 'Posted']).default('Posted'),
});

erpRouter.post('/expenses', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid expense.' });
  try {
    const count = await prisma.expense.count({ where: { businessId: req.auth.businessId } });
    const e = await prisma.expense.create({
      data: {
        businessId: req.auth.businessId,
        number: `EXP-${String(count + 1).padStart(4, '0')}`,
        category: parsed.data.category,
        vendor: parsed.data.vendor,
        note: parsed.data.note || null,
        amountP: toPaise(parsed.data.amount),
        status: parsed.data.status === 'Draft' ? 'DRAFT' : 'POSTED',
      },
    });
    return res.status(201).json({ id: e.id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create expense.' });
  }
});

erpRouter.post('/expenses/:id/post', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  try {
    const updated = await prisma.expense.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId, status: 'DRAFT' },
      data: { status: 'POSTED' },
    });
    if (updated.count === 0) return res.status(409).json({ error: 'POST_FAILED', message: 'Expense is already posted or not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'POST_FAILED', message: 'Could not post expense.' });
  }
});

// ---- PHASE 3: SUPPLIERS, ARCHIVE, PRODUCT EDIT, INVOICE CANCEL, MOVEMENTS & MASTER DATA ----

const supplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contact: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  paymentTerms: z.string().trim().max(40).optional(),
});

erpRouter.post('/suppliers', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid supplier.' });
  try {
    const s = await prisma.supplier.create({
      data: {
        businessId: req.auth.businessId,
        name: parsed.data.name,
        contact: parsed.data.contact,
        phone: parsed.data.phone || null,
        email: parsed.data.email || null,
        city: parsed.data.city || null,
        paymentTerms: parsed.data.paymentTerms || 'Net 30',
      },
    });
    return res.status(201).json({ id: s.id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create supplier.' });
  }
});

// Soft-archive customer (preserves invoice history)
erpRouter.delete('/customers/:id', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  try {
    const updated = await prisma.customer.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId, archived: false },
      data: { archived: true },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Customer not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'ARCHIVE_FAILED', message: 'Could not archive customer.' });
  }
});

// Soft-archive supplier (preserves PO history)
erpRouter.delete('/suppliers/:id', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  try {
    const updated = await prisma.supplier.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId, archived: false },
      data: { archived: true },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Supplier not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'ARCHIVE_FAILED', message: 'Could not archive supplier.' });
  }
});

// Edit product details
const productPatchSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  unitPrice: z.number().positive().optional(),
  costPrice: z.number().min(0).optional(),
  taxRate: z.number().int().min(0).max(28).optional(),
  threshold: z.number().int().min(0).optional(),
  imageUrl: z.string().max(400000).nullable().optional(),
  qrCode: z.string().max(120).optional(),
});

erpRouter.patch('/products/:id', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = productPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid product update.' });
  const d = parsed.data;
  try {
    const updated = await prisma.product.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.unit !== undefined ? { unit: d.unit } : {}),
        ...(d.unitPrice !== undefined ? { unitPriceP: toPaise(d.unitPrice) } : {}),
        ...(d.costPrice !== undefined ? { costPriceP: toPaise(d.costPrice) } : {}),
        ...(d.taxRate !== undefined ? { taxRate: d.taxRate } : {}),
        ...(d.threshold !== undefined ? { threshold: d.threshold } : {}),
        ...(d.imageUrl !== undefined ? { imageUrl: d.imageUrl } : {}),
        ...(d.qrCode !== undefined ? { qrCode: d.qrCode } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not update product.' });
  }
});

// Inventory movement audit log
erpRouter.get('/inventory/movements', requireRole('OWNER', 'MANAGER', 'PURCHASING', 'SALES'), async (req, res) => {
  try {
    const rows = await prisma.inventoryMovement.findMany({
      where: { businessId: req.auth.businessId },
      include: { product: { select: { sku: true, name: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return res.json({
      movements: rows.map((m) => ({
        id: m.id,
        productId: m.productId,
        sku: m.product.sku,
        productName: m.product.name,
        unit: m.product.unit,
        delta: m.delta,
        reason: m.reason,
        refType: m.refType,
        createdAt: m.createdAt,
      })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'MOVEMENTS_FAILED', message: 'Could not load inventory movements.' });
  }
});

// Cancel an invoice atomically & restore stock if it was already issued (never if already paid/cancelled)
erpRouter.post('/invoices/:id/cancel', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findFirst({
        where: { id: req.params.id, businessId: req.auth.businessId },
        include: { items: true },
      });
      if (!inv) throw Object.assign(new Error('Invoice not found.'), { status: 404 });
      if (inv.status === 'PAID' || inv.status === 'CANCELLED') {
        throw Object.assign(new Error(`Cannot cancel a ${inv.status.toLowerCase()} invoice.`), { status: 409 });
      }
      const guard = await tx.invoice.updateMany({
        where: { id: inv.id, businessId: req.auth.businessId, status: inv.status },
        data: { status: 'CANCELLED' },
      });
      if (guard.count === 0) throw Object.assign(new Error('Invoice was already updated.'), { status: 409 });

      if (inv.status !== 'DRAFT') {
        for (const item of inv.items) {
          await tx.product.updateMany({
            where: { id: item.productId, businessId: req.auth.businessId },
            data: { stock: { increment: item.qty } },
          });
          await tx.inventoryMovement.create({
            data: {
              businessId: req.auth.businessId,
              productId: item.productId,
              delta: item.qty,
              reason: `Cancelled ${inv.number}`,
              refType: 'INVOICE',
              refId: inv.id,
            },
          });
        }
      }
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'CANCEL_FAILED', message: err.message || 'Could not cancel invoice.' });
  }
});

// Master data (categories / units / payment methods) — OWNER writes, all active roles read
const masterSchema = z.object({
  kind: z.enum(['CATEGORY', 'UNIT', 'PAYMENT_METHOD']),
  value: z.string().trim().min(1).max(60),
});

erpRouter.post('/master-data', requireRole('OWNER'), async (req, res) => {
  const parsed = masterSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid item.' });
  try {
    const item = await prisma.masterDataItem.create({
      data: { businessId: req.auth.businessId, kind: parsed.data.kind, value: parsed.data.value },
    });
    return res.status(201).json({ item: { id: item.id, kind: item.kind, value: item.value } });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'DUPLICATE_ITEM', message: 'Item already exists.' });
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not save master data item.' });
  }
});

erpRouter.delete('/master-data/:id', requireRole('OWNER'), async (req, res) => {
  try {
    const deleted = await prisma.masterDataItem.deleteMany({
      where: { id: req.params.id, businessId: req.auth.businessId },
    });
    if (deleted.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Item not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'DELETE_FAILED', message: 'Could not delete master data item.' });
  }
});

// ---- OTP-VERIFIED DELETE (BUSINESS ORGANIZATION OR USER ACCOUNT) ----
import crypto from 'node:crypto';
import { buildDeleteOtpHtml, sendMail } from '../lib/mailer.js';
import { firebaseAuth } from '../lib/firebaseAdmin.js';

const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

const reqDeleteOtpSchema = z.object({
  scope: z.enum(['BUSINESS', 'ACCOUNT']),
});

erpRouter.post('/danger/request-delete-otp', async (req, res) => {
  const parsed = reqDeleteOtpSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid deletion scope.' });

  const { scope } = parsed.data;
  if (scope === 'BUSINESS' && req.auth.role !== 'OWNER') {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Only the Business Owner can delete the organization.' });
  }

  try {
    const otp = String(crypto.randomInt(100000, 999999));
    const tokenHash = hashOtp(`${req.auth.user.id}:${scope}:${otp}`);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.passwordResetToken.create({
      data: { userId: req.auth.user.id, tokenHash, expiresAt },
    });

    const targetLabel = scope === 'BUSINESS' ? req.auth.membership.business.name : `your account (${req.auth.email})`;
    const mailResult = await sendMail({
      to: req.auth.email,
      subject: `Bizora verification code to delete ${scope === 'BUSINESS' ? 'organization' : 'account'}`,
      html: buildDeleteOtpHtml({ name: req.auth.user.name, targetLabel, otp }),
    });

    return res.json({
      ok: true,
      emailSent: mailResult.sent,
      message: mailResult.sent
        ? `A 6-digit verification code was sent to ${req.auth.email}.`
        : 'Email provider (RESEND_API_KEY) is not configured yet — dev code provided below.',
      ...(process.env.NODE_ENV !== 'production' && !mailResult.sent ? { devOtp: otp } : {}),
    });
  } catch (err) {
    console.error('Request delete OTP error:', err);
    return res.status(500).json({ error: 'OTP_FAILED', message: 'Could not generate verification code.' });
  }
});

const confirmDeleteSchema = z.object({
  scope: z.enum(['BUSINESS', 'ACCOUNT']),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
});

erpRouter.post('/danger/confirm-delete', async (req, res) => {
  const parsed = confirmDeleteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid code.' });

  const { scope, otp } = parsed.data;
  if (scope === 'BUSINESS' && req.auth.role !== 'OWNER') {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Only the Business Owner can delete the organization.' });
  }

  try {
    const tokenHash = hashOtp(`${req.auth.user.id}:${scope}:${otp}`);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.userId !== req.auth.user.id || record.usedAt || record.expiresAt < new Date()) {
      return res.status(400).json({ error: 'INVALID_OTP', message: 'Verification code is invalid or expired.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });

      if (scope === 'BUSINESS') {
        await tx.business.delete({ where: { id: req.auth.businessId } });
      } else {
        // Delete user from PostgreSQL (memberships & tokens cascade)
        await tx.user.delete({ where: { id: req.auth.user.id } });
      }
    });

    if (scope === 'ACCOUNT' && firebaseAuth && req.auth.uid) {
      await firebaseAuth.deleteUser(req.auth.uid).catch((e) => console.error('Firebase deleteUser warning:', e.message));
    }

    return res.json({ ok: true, scope });
  } catch (err) {
    console.error('Confirm delete error:', err);
    return res.status(500).json({ error: 'DELETE_FAILED', message: 'Could not complete deletion.' });
  }
});
