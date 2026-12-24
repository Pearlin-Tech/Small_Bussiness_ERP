import express from 'express';
import { guardAction } from '../lib/permissions.js';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { renderInvoicePdf } from '../lib/invoicePdf.js';
import { nextDocumentNumber } from '../lib/sequence.js';
import { loadSettings, razorpayCredentials } from '../lib/integrations.js';
import {
  toPaise,
  toRupees,
  isoDate,
  isInvoiceOverdue,
  priceInvoiceLines,
  computeCustomerBalances,
  computeSupplierBalances,
} from '../lib/calculations.js';

export const erpRouter = express.Router();

// Every ERP route requires a verified Firebase token + active DB membership.
erpRouter.use(requireFirebaseAuth, requireActiveMembership);

// GET /api/activity — latest recorded changes for this business (OWNER / MANAGER)
erpRouter.get('/activity', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  try {
    const rows = await prisma.auditEvent.findMany({
      where: { businessId: req.auth.businessId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return res.json({
      events: rows.map((r) => ({
        id: r.id,
        userName: r.userName || 'System',
        method: r.method,
        route: r.route,
        path: r.path,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Activity load error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load activity.' });
  }
});

// Row-locks the business inside a transaction so document numbers and allocations are serialized per business.
const lockBusiness = (tx, businessId) =>
  tx.business.update({ where: { id: businessId }, data: { updatedAt: new Date() }, select: { id: true } });

const invStatusLabel = { DRAFT: 'Draft', UNPAID: 'Unpaid', PARTIAL: 'Partial', PAID: 'Paid', CANCELLED: 'Cancelled' };
const poStatusLabel = { DRAFT: 'Draft', ORDERED: 'Ordered', PARTIAL: 'Partial', RECEIVED: 'Received', CANCELLED: 'Cancelled' };
const payTypeLabel = { INCOMING: 'Incoming', OUTGOING: 'Outgoing' };
// Defaults every business can use; Owners can add more under Settings > Master data (stored as MasterDataItem).
const DEFAULT_PAYMENT_METHODS = ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other'];
const DEFAULT_EXPENSE_CATEGORIES = ['Logistics', 'Utilities', 'Rent', 'Payroll', 'Maintenance', 'Marketing', 'Supplies'];
// Allowed values for a master list: defaults plus the business's own entries.
async function allowedMasterValues(db, businessId, kind, defaults) {
  const items = await db.masterDataItem.findMany({ where: { businessId, kind }, select: { value: true } });
  return new Set([...defaults, ...items.map((i) => i.value)]);
}
const payStatusLabel = { COMPLETED: 'Completed', REVERSED: 'Reversed' };
const expStatusLabel = { DRAFT: 'Draft', POSTED: 'Posted' };

export function mapWorkspacePayload({ role, business, customers, suppliers, products, invoices, purchases, payments, expenses, team, masterItems }) {
  const activeProducts = products.filter((p) => p.active !== false);
  const lowCount = activeProducts.filter((p) => p.stock > 0 && p.stock <= p.threshold).length;
  const outCount = activeProducts.filter((p) => p.stock <= 0).length;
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
      timezone: business.timezone || 'Asia/Kolkata',
      gstin: business.gstin || '',
      logoUrl: business.logoUrl || '',
      invoicePrefix: business.invoicePrefix,
      invoiceNextNumber: business.invoiceNextNumber ?? 1,
      invoiceFooter: business.invoiceFooter || '',
      poPrefix: business.poPrefix || 'PO-26',
      paymentTerms: business.paymentTerms || 'Net 15',
      defaultTaxRate: business.defaultTaxRate,
      taxLabel: business.taxLabel || 'GST',
      defaultLowStockThreshold: business.defaultLowStockThreshold ?? 5,
      allowNegativeStock: Boolean(business.allowNegativeStock),
      upiId: business.upiId || '',
      bankName: business.bankName || '',
      bankAccountName: business.bankAccountName || '',
      bankAccountNo: business.bankAccountNo || '',
      bankIfsc: business.bankIfsc || '',
      ...(role === 'OWNER' ? { razorpayKeyId: business.razorpayKeyId || '' } : {}),
      autoPayQrOnInvoice: business.autoPayQrOnInvoice !== false,
      autoMarkPaidOnWebhook: Boolean(business.autoMarkPaidOnWebhook),
      industry: 'Business Operations',
    },
    customers: customers.map((c) => ({
      id: c.id,
      name: c.name,
      contact: c.contact,
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      city: c.city || '',
      gstin: c.gstin || '',
      notes: c.notes || '',
      creditLimit: toRupees(c.creditLimitP),
      openingBalance: toRupees(c.openingBalP),
      archived: Boolean(c.archived),
      createdAt: isoDate(c.createdAt),
    })),
    suppliers: suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      contact: s.contact,
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      city: s.city || '',
      gstin: s.gstin || '',
      notes: s.notes || '',
      paymentTerms: s.paymentTerms || 'Net 30',
      openingBalance: toRupees(s.openingBalP),
      archived: Boolean(s.archived),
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
      active: p.active !== false,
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
        discount: toRupees(it.discountP || 0),
        taxRate: it.taxRate,
      })),
      subtotal: toRupees(inv.subtotalP),
      discount: toRupees(inv.discountP || 0),
      tax: toRupees(inv.taxP),
      total: toRupees(inv.totalP),
      paidAmount: toRupees(inv.paidAmountP),
      status: invStatusLabel[inv.status] || 'Draft',
      isOverdue: isInvoiceOverdue(inv),
      notes: inv.notes || '',
      cancelReason: inv.cancelReason || '',
    })),
    purchases: purchases.map((po) => {
      const orderedQty = (po.items || []).reduce((s, it) => s + it.orderedQty, 0);
      const receivedQty = (po.items || []).reduce((s, it) => s + it.receivedQty, 0);
      return {
        id: po.id,
        number: po.number,
        supplierId: po.supplierId,
        supplierName: po.supplier?.name || 'Supplier',
        supplierRef: po.supplierRef || '',
        date: isoDate(po.date),
        subtotal: toRupees(po.subtotalP || po.totalP),
        discount: toRupees(po.discountP || 0),
        tax: toRupees(po.taxP || 0),
        total: toRupees(po.totalP),
        paidAmount: toRupees(po.paidAmountP),
        orderedQty,
        receivedQty,
        status: poStatusLabel[po.status] || 'Ordered',
        summary: po.summary || 'Purchase order',
        notes: po.notes || '',
      };
    }),
    payments: payments.map((p) => ({
      id: p.id,
      customerId: p.customerId || undefined,
      supplierId: p.supplierId || undefined,
      ref: p.ref,
      date: isoDate(p.date),
      partyName: p.partyName,
      type: payTypeLabel[p.type] || 'Incoming',
      method: p.method || 'Bank Transfer',
      amount: toRupees(p.amountP),
      allocation: p.allocation || 'Direct entry',
      reference: p.reference || '',
      notes: p.notes || '',
      reverseReason: p.reverseReason || '',
      status: payStatusLabel[p.status] || 'Completed',
    })),
    expenses: expenses.map((e) => ({
      id: e.id,
      number: e.number,
      date: isoDate(e.date),
      category: e.category,
      vendor: e.vendor,
      method: e.method || 'Bank Transfer',
      reference: e.reference || '',
      note: e.note || '',
      attachmentUrl: e.attachmentUrl || undefined,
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

const parseDateBound = (raw, endOfDay = false) => {
  if (!raw || typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const d = new Date(`${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

function parsePagingAndDates(query = {}) {
  const from = parseDateBound(query.from, false);
  const to = parseDateBound(query.to, true);
  const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
  const pageSize = Math.min(100, Math.max(5, parseInt(String(query.pageSize || '20'), 10) || 20));
  const dateFilter = from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined;
  return { from, to, page, pageSize, skip: (page - 1) * pageSize, take: pageSize, dateFilter };
}

function buildPagination(total, page, pageSize) {
  return {
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

// GET /api/workspace — role-scoped snapshot of the active business (supports ?from=&to= date filtering)
erpRouter.get('/workspace', async (req, res) => {
  const businessId = req.auth.businessId;
  const role = req.auth.role;
  const canSeeSuppliers = role !== 'SALES';
  const canSeeInvoices = role !== 'PURCHASING';
  const canSeeExpenses = role !== 'SALES';
  const canSeeTeam = role === 'OWNER';
  const canSeeCustomersAndPayments = role !== 'PURCHASING';
  const { dateFilter } = parsePagingAndDates(req.query);
  const dateWhere = dateFilter ? { date: dateFilter } : {};

  try {
    const [customers, suppliers, products, invoices, purchases, payments, expenses, team, masterItems] =
      await Promise.all([
        canSeeCustomersAndPayments ? prisma.customer.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' } }) : [],
        canSeeSuppliers ? prisma.supplier.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' } }) : [],
        prisma.product.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' } }),
        canSeeInvoices ? prisma.invoice.findMany({ where: { businessId, ...dateWhere }, include: { customer: true, items: true }, orderBy: { createdAt: 'desc' } }) : [],
        canSeeSuppliers ? prisma.purchaseOrder.findMany({ where: { businessId, ...dateWhere }, include: { supplier: true, items: true }, orderBy: { createdAt: 'desc' } }) : [],
        canSeeCustomersAndPayments ? prisma.payment.findMany({ where: { businessId, ...dateWhere }, orderBy: { createdAt: 'desc' } }) : [],
        canSeeExpenses ? prisma.expense.findMany({ where: { businessId, ...dateWhere }, orderBy: { createdAt: 'desc' } }) : [],
        canSeeTeam ? prisma.businessMembership.findMany({ where: { businessId }, include: { user: true }, orderBy: { createdAt: 'asc' } }) : [],
        prisma.masterDataItem.findMany({ where: { businessId }, orderBy: { value: 'asc' } }),
      ]);

    return res.json(
      mapWorkspacePayload({
        role,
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
const GSTIN_REGEX = /^[0-9A-Z]{15}$/;
const PHONE_REGEX = /^[+\d][\d\s\-()]{6,22}$/;

const optionalEmail = z
  .string()
  .trim()
  .max(120)
  .optional()
  .transform((v) => v || '')
  .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address.');

const optionalPhone = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((v) => v || '')
  .refine((v) => v === '' || PHONE_REGEX.test(v), 'Enter a valid phone number.');

const optionalGstin = z
  .string()
  .trim()
  .max(15)
  .optional()
  .transform((v) => (v ? v.toUpperCase() : ''))
  .refine((v) => v === '' || GSTIN_REGEX.test(v), 'GSTIN must be exactly 15 alphanumeric characters.');

const SAFE_IMAGE = z.string().max(400000).refine((v) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || /^https:\/\/[^\s]+$/.test(v), 'Image must be a PNG, JPEG or WebP picture.');

const customerSchema = z.object({
  name: z.string().trim().min(2, 'Customer or business name must be at least 2 characters.').max(120),
  contact: z.string().trim().min(1, 'Contact person is required.').max(100),
  phone: optionalPhone,
  email: optionalEmail,
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  gstin: optionalGstin,
  notes: z.string().trim().max(500).optional(),
  creditLimit: z.number().finite().min(0, 'Credit limit cannot be negative.').optional(),
  openingBalance: z.number().finite().min(0, 'Opening balance cannot be negative.').optional(),
});

const customerPatchSchema = customerSchema.partial();

function computeCustomerSummary(customer, invoices, payments) {
  const { validInvoices, completedReceipts, totalBilledP, totalReceivedP, openingBalP, outstandingP } = computeCustomerBalances(customer, invoices, payments);
  const utilizationPct =
    customer.creditLimitP > 0 ? Math.min(100, Math.round((outstandingP / customer.creditLimitP) * 100)) : 0;
  return {
    id: customer.id,
    name: customer.name,
    contact: customer.contact,
    phone: customer.phone || '',
    email: customer.email || '',
    address: customer.address || '',
    city: customer.city || '',
    gstin: customer.gstin || '',
    notes: customer.notes || '',
    creditLimit: toRupees(customer.creditLimitP),
    openingBalance: toRupees(openingBalP),
    totalBilled: toRupees(totalBilledP),
    totalReceived: toRupees(totalReceivedP),
    outstandingBalance: toRupees(outstandingP),
    utilizationPct,
    invoiceCount: validInvoices.length,
    receiptCount: completedReceipts.length,
    archived: Boolean(customer.archived),
    createdAt: isoDate(customer.createdAt),
    updatedAt: isoDate(customer.updatedAt),
  };
}

// GET /api/customers — searchable, filterable customer directory with computed balances
erpRouter.get('/customers', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const businessId = req.auth.businessId;
  const search = String(req.query.search || '').trim().toLowerCase();
  const status = String(req.query.status || 'active').toLowerCase();
  const city = String(req.query.city || '').trim().toLowerCase();

  try {
    const [customers, invoices, payments] = await Promise.all([
      prisma.customer.findMany({
        where: {
          businessId,
          ...(status === 'archived' ? { archived: true } : status === 'all' ? {} : { archived: false }),
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoice.findMany({ where: { businessId } }),
      prisma.payment.findMany({ where: { businessId, type: 'INCOMING' } }),
    ]);

    const summaries = customers
      .map((c) => {
        const cInvs = invoices.filter((i) => i.customerId === c.id);
        const cPays = payments.filter((p) => p.customerId === c.id || (!p.customerId && p.partyName === c.name));
        return computeCustomerSummary(c, cInvs, cPays);
      })
      .filter((c) => {
        if (city && (c.city || '').toLowerCase() !== city) return false;
        if (search) {
          const hay = `${c.name} ${c.contact} ${c.phone} ${c.email} ${c.city} ${c.gstin}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        if (status === 'due') return !c.archived && c.outstandingBalance > 0;
        if (status === 'settled') return !c.archived && c.outstandingBalance === 0;
        return true;
      });

    const { page, pageSize, skip, take } = parsePagingAndDates(req.query);
    // Paginate only when ?page= is sent; without it the full list is returned as before.
    const paged = req.query.page ? summaries.slice(skip, skip + take) : summaries;
    return res.json({ customers: paged, pagination: buildPagination(summaries.length, page, pageSize) });
  } catch (err) {
    console.error('List customers error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load customers.' });
  }
});

// GET /api/customers/:id — full customer profile, invoices, receipts, and unified chronological ledger
erpRouter.get('/customers/:id', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const businessId = req.auth.businessId;
  try {
    const customer = await prisma.customer.findFirst({
      where: { id: req.params.id, businessId },
    });
    if (!customer) return res.status(404).json({ error: 'NOT_FOUND', message: 'Customer not found.' });

    const [invoices, payments] = await Promise.all([
      prisma.invoice.findMany({
        where: { businessId, customerId: customer.id },
        include: { items: true },
        orderBy: { date: 'desc' },
      }),
      prisma.payment.findMany({
        where: {
          businessId,
          OR: [{ customerId: customer.id }, { customerId: null, partyName: customer.name, type: 'INCOMING' }],
        },
        include: { allocations: true },
        orderBy: { date: 'desc' },
      }),
    ]);

    const summary = computeCustomerSummary(customer, invoices, payments);

    // Build chronological ledger (oldest → newest) to compute accurate running balance
    const events = [];
    if (customer.openingBalP > 0) {
      events.push({
        id: `opening-${customer.id}`,
        date: customer.createdAt,
        isoDate: isoDate(customer.createdAt),
        type: 'OPENING_BALANCE',
        ref: 'OPENING',
        description: 'Opening receivable balance',
        debitP: customer.openingBalP,
        creditP: 0,
        status: 'Posted',
      });
    }
    for (const inv of invoices) {
      if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') continue;
      events.push({
        id: `inv-${inv.id}`,
        date: inv.date,
        isoDate: isoDate(inv.date),
        type: 'INVOICE',
        ref: inv.number,
        description: `Sales invoice (${inv.items?.length || 0} item(s))`,
        debitP: inv.totalP,
        creditP: 0,
        status: invStatusLabel[inv.status] || 'Unpaid',
      });
    }
    for (const p of payments) {
      if (p.type !== 'INCOMING') continue;
      if (p.status === 'COMPLETED') {
        events.push({
          id: `pay-${p.id}`,
          date: p.date,
          isoDate: isoDate(p.date),
          type: 'RECEIPT',
          ref: p.ref,
          description: `${p.method || 'Payment'} receipt${p.allocation ? ` · ${p.allocation}` : ''}`,
          debitP: 0,
          creditP: p.amountP,
          status: 'Completed',
        });
      } else {
        events.push({
          id: `rev-${p.id}`,
          date: p.updatedAt || p.date,
          isoDate: isoDate(p.updatedAt || p.date),
          type: 'REVERSAL',
          ref: p.ref,
          description: `Reversed receipt · ${p.allocation || 'Unallocated'}`,
          debitP: 0,
          creditP: 0,
          status: 'Reversed',
        });
      }
    }

    events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    let runningP = 0;
    const transactions = events.map((ev) => {
      runningP += ev.debitP - ev.creditP;
      return {
        id: ev.id,
        date: ev.isoDate,
        type: ev.type,
        ref: ev.ref,
        description: ev.description,
        debit: toRupees(ev.debitP),
        credit: toRupees(ev.creditP),
        runningBalance: toRupees(runningP),
        status: ev.status,
      };
    });

    return res.json({
      customer: summary,
      invoices: invoices.map((inv) => ({
        id: inv.id,
        number: inv.number,
        customerId: inv.customerId,
        customerName: customer.name,
        date: isoDate(inv.date),
        dueDate: isoDate(inv.dueDate),
        subtotal: toRupees(inv.subtotalP),
        tax: toRupees(inv.taxP),
        total: toRupees(inv.totalP),
        paidAmount: toRupees(inv.paidAmountP),
        balanceDue: toRupees(Math.max(0, inv.totalP - inv.paidAmountP)),
        status: invStatusLabel[inv.status] || 'Draft',
        items: (inv.items || []).map((it) => ({
          productId: it.productId,
          productName: it.name,
          qty: it.qty,
          unitPrice: toRupees(it.unitPriceP),
          taxRate: it.taxRate,
        })),
      })),
      receipts: payments.map((p) => ({
        id: p.id,
        ref: p.ref,
        date: isoDate(p.date),
        method: p.method || 'Bank Transfer',
        amount: toRupees(p.amountP),
        allocation: p.allocation || 'Direct entry',
        status: payStatusLabel[p.status] || 'Completed',
      })),
      transactions: transactions.reverse(), // newest first for UI display
    });
  } catch (err) {
    console.error('Customer profile error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load customer profile.' });
  }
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
        address: parsed.data.address || null,
        city: parsed.data.city || null,
        gstin: parsed.data.gstin || null,
        notes: parsed.data.notes || null,
        creditLimitP: toPaise(parsed.data.creditLimit ?? 200000),
        openingBalP: toPaise(parsed.data.openingBalance ?? 0),
      },
    });
    return res.status(201).json({ id: c.id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create customer.' });
  }
});

erpRouter.patch('/customers/:id', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const parsed = customerPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid customer update.' });
  const d = parsed.data;
  try {
    const updated = await prisma.customer.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.contact !== undefined ? { contact: d.contact } : {}),
        ...(d.phone !== undefined ? { phone: d.phone || null } : {}),
        ...(d.email !== undefined ? { email: d.email || null } : {}),
        ...(d.address !== undefined ? { address: d.address || null } : {}),
        ...(d.city !== undefined ? { city: d.city || null } : {}),
        ...(d.gstin !== undefined ? { gstin: d.gstin || null } : {}),
        ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
        ...(d.creditLimit !== undefined ? { creditLimitP: toPaise(d.creditLimit) } : {}),
        ...(d.openingBalance !== undefined ? { openingBalP: toPaise(d.openingBalance) } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Customer not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not update customer.' });
  }
});

erpRouter.post('/customers/:id/restore', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  try {
    const updated = await prisma.customer.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId, archived: true },
      data: { archived: false },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Archived customer not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'RESTORE_FAILED', message: 'Could not restore customer.' });
  }
});

// ---- PRODUCTS & ATOMIC STOCK ADJUSTMENT ----
const MOVEMENT_TYPES = ['PURCHASE_RECEIPT', 'SALES_ISSUE', 'MANUAL_ADJUSTMENT', 'RETURN', 'CORRECTION'];

const productSchema = z.object({
  sku: z.string().trim().min(1, 'SKU / code is required.').max(40),
  name: z.string().trim().min(2, 'Product name must be at least 2 characters.').max(140),
  category: z.string().trim().min(1, 'Category is required.').max(60),
  unit: z.string().trim().min(1).max(20).default('Pcs'),
  unitPrice: z.number().finite().positive('Selling price must be greater than zero.'),
  costPrice: z.number().finite().min(0, 'Purchase cost cannot be negative.').optional(),
  taxRate: z.number().int().min(0).max(28).default(18),
  stock: z.number().int().min(0, 'Opening stock cannot be negative.').default(0),
  threshold: z.number().int().min(0, 'Reorder threshold cannot be negative.').optional(),
  warehouseId: z.string().optional(),
  active: z.boolean().default(true),
  imageUrl: SAFE_IMAGE.optional(),
  qrCode: z.string().max(120).optional(),
});

async function applyStockDelta(tx, { businessId, productId, warehouseId, delta, type, reason, refType, refId, user, allowNegativeStock }) {
  // Atomic conditional update prevents race-condition negative stock unless policy explicitly allows it.
  const updated = await tx.product.updateMany({
    where: {
      id: productId,
      businessId,
      ...(delta < 0 && !allowNegativeStock ? { stock: { gte: Math.abs(delta) } } : {}),
    },
    data: { stock: { increment: delta } },
  });
  if (updated.count === 0) {
    const existing = await tx.product.findFirst({ where: { id: productId, businessId }, select: { name: true, stock: true } });
    if (!existing) throw Object.assign(new Error('Product not found in this business.'), { status: 404 });
    throw Object.assign(
      new Error(`Insufficient stock for ${existing.name} (${existing.stock} available). Enable negative stock in Settings if required.`),
      { status: 409 }
    );
  }
  let targetWh = null;
  if (warehouseId) {
    targetWh = await tx.warehouse.findFirst({ where: { id: warehouseId, businessId } });
  } else {
    targetWh = await tx.warehouse.findFirst({ where: { businessId, isDefault: true } });
  }
  if (targetWh) {
    await tx.warehouseStock.upsert({
      where: { warehouseId_productId: { warehouseId: targetWh.id, productId } },
      update: { quantity: { increment: delta } },
      create: { businessId, warehouseId: targetWh.id, productId, quantity: delta },
    });
  }
  const after = await tx.product.findUnique({ where: { id: productId }, select: { stock: true } });
  const balanceAfter = after?.stock ?? 0;
  const negativeOverride = balanceAfter < 0;
  await tx.inventoryMovement.create({
    data: {
      businessId,
      productId,
      warehouseId: targetWh?.id || null,
      warehouseName: targetWh?.name || null,
      type: MOVEMENT_TYPES.includes(type) ? type : 'MANUAL_ADJUSTMENT',
      delta,
      balanceAfter,
      reason: negativeOverride ? `${reason} [Negative stock override]` : reason,
      refType: refType || 'ADJUSTMENT',
      refId: refId || productId,
      userId: user?.id || null,
      userName: user?.name || user?.email || 'System',
      negativeOverride,
    },
  });
  return { balanceAfter, negativeOverride };
}

// GET /api/products — searchable, filterable product & stock-on-hand directory
erpRouter.get('/products', requireRole('OWNER', 'MANAGER', 'SALES', 'PURCHASING'), async (req, res) => {
  const businessId = req.auth.businessId;
  const search = String(req.query.search || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim().toLowerCase();
  const status = String(req.query.status || 'all').toLowerCase();

  try {
    const rows = await prisma.product.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' } });
    const filtered = rows
      .filter((p) => {
        if (category && category !== 'all' && p.category.toLowerCase() !== category) return false;
        if (search) {
          const hay = `${p.name} ${p.sku} ${p.category} ${p.qrCode || ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        if (status === 'active') return p.active;
        if (status === 'inactive') return !p.active;
        if (status === 'in_stock') return p.active && p.stock > p.threshold;
        if (status === 'low_stock') return p.active && p.stock > 0 && p.stock <= p.threshold;
        if (status === 'out_of_stock') return p.active && p.stock <= 0;
        return true;
      })
      .map((p) => ({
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
        active: p.active,
        imageUrl: p.imageUrl || undefined,
        qrCode: p.qrCode || p.sku,
      }));
    const { page, pageSize, skip, take } = parsePagingAndDates(req.query);
    const paged = req.query.page ? filtered.slice(skip, skip + take) : filtered;
    return res.json({ products: paged, pagination: buildPagination(filtered.length, page, pageSize) });
  } catch (err) {
    console.error('List products error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load products.' });
  }
});

// GET /api/inventory/summary — stock-on-hand, low-stock, and out-of-stock snapshot
erpRouter.get('/inventory/summary', requireRole('OWNER', 'MANAGER', 'SALES', 'PURCHASING'), async (req, res) => {
  try {
    const products = await prisma.product.findMany({ where: { businessId: req.auth.businessId, active: true } });
    const inStockItems = products.filter((p) => p.stock > p.threshold);
    const lowStockItems = products.filter((p) => p.stock > 0 && p.stock <= p.threshold);
    const outOfStockItems = products.filter((p) => p.stock <= 0);
    const totalValueCostP = products.reduce((s, p) => s + Math.max(0, p.stock) * p.costPriceP, 0);
    const mapItem = (p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      stock: p.stock,
      threshold: p.threshold,
      unit: p.unit,
      costPrice: toRupees(p.costPriceP),
    });
    return res.json({
      allowNegativeStock: Boolean(req.auth.membership.business.allowNegativeStock),
      inStockCount: inStockItems.length,
      lowStockCount: lowStockItems.length,
      outOfStockCount: outOfStockItems.length,
      negativeStockCount: products.filter((p) => p.stock < 0).length,
      totalValueCost: toRupees(totalValueCostP),
      lowStockItems: lowStockItems.map(mapItem),
      outOfStockItems: outOfStockItems.map(mapItem),
    });
  } catch (err) {
    console.error('Inventory summary error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load inventory summary.' });
  }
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
          threshold: parsed.data.threshold ?? req.auth.membership.business.defaultLowStockThreshold ?? 5,
          active: parsed.data.active,
          imageUrl: parsed.data.imageUrl || null,
          qrCode: parsed.data.qrCode || parsed.data.sku,
        },
      });
      if (parsed.data.stock > 0) {
        let targetWh = parsed.data.warehouseId
          ? await tx.warehouse.findFirst({ where: { id: parsed.data.warehouseId, businessId: req.auth.businessId } })
          : await tx.warehouse.findFirst({ where: { businessId: req.auth.businessId, isDefault: true } });
        if (!targetWh) {
          targetWh = await tx.warehouse.create({
            data: { businessId: req.auth.businessId, code: 'MAIN', name: 'Main Warehouse', city: req.auth.membership.business.city || null, isDefault: true },
          });
        }
        await tx.warehouseStock.upsert({
          where: { warehouseId_productId: { warehouseId: targetWh.id, productId: created.id } },
          update: { quantity: parsed.data.stock },
          create: { businessId: req.auth.businessId, warehouseId: targetWh.id, productId: created.id, quantity: parsed.data.stock },
        });
        await tx.inventoryMovement.create({
          data: {
            businessId: req.auth.businessId,
            productId: created.id,
            warehouseId: targetWh.id,
            warehouseName: targetWh.name,
            type: 'MANUAL_ADJUSTMENT',
            delta: parsed.data.stock,
            balanceAfter: parsed.data.stock,
            reason: 'Opening stock balance',
            refType: 'ADJUSTMENT',
            refId: created.id,
            userId: req.auth.user.id,
            userName: req.auth.user.name,
            negativeOverride: false,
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

const adjustSchema = z.object({
  delta: z.number().int().refine((v) => v !== 0, 'Adjustment cannot be zero.'),
  // Purchase receipts and sales issues are created only by their own workflows, never by a manual adjustment.
  type: z.enum(['MANUAL_ADJUSTMENT', 'RETURN', 'CORRECTION']).default('MANUAL_ADJUSTMENT'),
  reason: z.string().trim().min(1, 'Reason is required for audit trail.').max(180).optional(),
  warehouseId: z.string().optional(),
});

erpRouter.post('/products/:id/adjust', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = adjustSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid adjustment.' });
  const { delta, type, reason, warehouseId } = parsed.data;
  const allowNegativeStock = Boolean(req.auth.membership.business.allowNegativeStock);
  try {
    const result = await prisma.$transaction((tx) =>
      applyStockDelta(tx, {
        businessId: req.auth.businessId,
        productId: req.params.id,
        warehouseId: warehouseId || undefined,
        delta,
        type,
        reason: reason || `Stock ${type.toLowerCase().replace('_', ' ')}`,
        refType: type === 'RETURN' ? 'RETURN' : type === 'CORRECTION' ? 'CORRECTION' : 'ADJUSTMENT',
        refId: req.params.id,
        user: req.auth.user,
        allowNegativeStock,
      })
    );
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'ADJUST_FAILED', message: err.message || 'Could not adjust stock.' });
  }
});

// ---- PURCHASES & IDEMPOTENT RECEIVING ----
const purchaseSchema = z.object({
  supplierId: z.string().min(1, 'Select a supplier.'),
  productId: z.string().min(1, 'Select a product for this purchase.'),
  orderedQty: z.number().int().positive('Ordered quantity must be at least 1.'),
  unitCost: z.number().finite().positive().optional(),
  discount: z.number().finite().min(0).optional(),
  taxRate: z.number().int().min(0).max(28).optional(),
  total: z.number().finite().positive().optional(),
  supplierRef: z.string().trim().max(80).optional(),
  summary: z.string().trim().max(180).optional(),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(['Draft', 'Ordered']).default('Ordered'),
});

erpRouter.post('/purchases', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = purchaseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid purchase order.' });
  try {
    const supplier = await prisma.supplier.findFirst({ where: { id: parsed.data.supplierId, businessId: req.auth.businessId } });
    if (!supplier) return res.status(404).json({ error: 'NOT_FOUND', message: 'Supplier not found in this business.' });
    const prod = parsed.data.productId
      ? await prisma.product.findFirst({ where: { id: parsed.data.productId, businessId: req.auth.businessId } })
      : null;
    if (!prod) return res.status(404).json({ error: 'NOT_FOUND', message: 'Selected product not found in this business.' });

    const taxRate = parsed.data.taxRate ?? prod?.taxRate ?? req.auth.membership.business.defaultTaxRate ?? 18;
    const unitCostP = parsed.data.unitCost !== undefined
      ? toPaise(parsed.data.unitCost)
      : parsed.data.total !== undefined
        ? toPaise(parsed.data.total / parsed.data.orderedQty)
        : prod?.costPriceP || 0;
    const subtotalP = unitCostP * parsed.data.orderedQty;
    const discountP = Math.min(subtotalP, toPaise(parsed.data.discount ?? 0));
    const netP = Math.max(0, subtotalP - discountP);
    const taxP = parsed.data.unitCost !== undefined ? Math.round((netP * taxRate) / 100) : 0;
    const totalP = parsed.data.total !== undefined && parsed.data.unitCost === undefined
      ? toPaise(parsed.data.total)
      : netP + taxP;

    const po = await prisma.$transaction(async (tx) => {
      // Lock the business row so concurrent purchase creations are serialized and cannot share a PO number.
      await tx.business.update({ where: { id: req.auth.businessId }, data: { updatedAt: new Date() }, select: { id: true } });
      const { number } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'purchaseOrder', field: 'number', prefix: `${req.auth.membership.business.poPrefix}-` });
      return tx.purchaseOrder.create({
      data: {
        businessId: req.auth.businessId,
        number,
        supplierId: supplier.id,
        supplierRef: parsed.data.supplierRef || null,
        subtotalP,
        discountP,
        taxP,
        totalP,
        status: parsed.data.status === 'Draft' ? 'DRAFT' : 'ORDERED',
        summary: parsed.data.summary || (prod ? prod.name : 'Stock replenishment order'),
        notes: parsed.data.notes || null,
        createdById: req.auth.user.id,
        createdByName: req.auth.user.name,
        ...(prod
          ? {
              items: {
                create: {
                  productId: prod.id,
                  orderedQty: parsed.data.orderedQty,
                  receivedQty: 0,
                  unitCostP,
                  discountP,
                  taxRate,
                },
              },
            }
          : {}),
      },
      });
    });
    return res.status(201).json({ id: po.id, number: po.number });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create purchase order.' });
  }
});

// Confirm a Draft PO → Ordered (no stock change until received)
erpRouter.post('/purchases/:id/order', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  try {
    const updated = await prisma.purchaseOrder.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId, status: 'DRAFT' },
      data: { status: 'ORDERED' },
    });
    if (updated.count === 0) return res.status(409).json({ error: 'ORDER_FAILED', message: 'Only draft purchase orders can be confirmed.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'ORDER_FAILED', message: 'Could not confirm purchase order.' });
  }
});

// Cancel a PO only if nothing has been received yet (keeps stock & audit integrity intact)
erpRouter.post('/purchases/:id/cancel', guardAction('purchase.cancel'), async (req, res) => {
  try {
    const po = await prisma.purchaseOrder.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId }, include: { items: true } });
    if (!po) return res.status(404).json({ error: 'NOT_FOUND', message: 'Purchase order not found.' });
    if (po.status !== 'DRAFT' && po.status !== 'ORDERED') {
      return res.status(409).json({ error: 'CANCEL_BLOCKED', message: 'Cannot cancel a purchase order that has received stock.' });
    }
    await prisma.purchaseOrder.update({ where: { id: po.id }, data: { status: 'CANCELLED' } });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CANCEL_FAILED', message: 'Could not cancel purchase order.' });
  }
});

erpRouter.post('/purchases/:id/receive', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const mode = req.body?.mode === 'partial' ? 'partial' : 'full';
  const customQty = req.body?.qty !== undefined ? Number(req.body.qty) : null;
  if (customQty !== null && (!Number.isInteger(customQty) || customQty <= 0 || customQty > 1_000_000)) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Received quantity must be a whole number above zero.' });
  }
  const supplierRef = typeof req.body?.supplierRef === 'string' ? req.body.supplierRef.trim().slice(0, 80) : undefined;
  const warehouseId = typeof req.body?.warehouseId === 'string' && req.body.warehouseId ? req.body.warehouseId : undefined;
  try {
    await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: req.params.id, businessId: req.auth.businessId },
        include: { items: true },
      });
      if (!po) throw Object.assign(new Error('Purchase order not found.'), { status: 404 });
      if (po.status === 'DRAFT' || po.status === 'CANCELLED') {
        throw Object.assign(new Error(`Cannot receive a ${po.status.toLowerCase()} purchase order.`), { status: 409 });
      }
      if (po.status === 'RECEIVED') {
        throw Object.assign(new Error('Purchase order is already fully received.'), { status: 409 });
      }

      let allReceived = true;
      for (const item of po.items) {
        const remaining = Math.max(0, item.orderedQty - item.receivedQty);
        const addQty = customQty && Number.isFinite(customQty) && customQty > 0
          ? Math.min(remaining, Math.floor(customQty))
          : mode === 'full'
            ? remaining
            : Math.min(remaining, Math.max(1, Math.ceil(item.orderedQty / 2) - item.receivedQty));
        if (addQty > 0) {
          await tx.purchaseOrderItem.update({
            where: { id: item.id },
            data: { receivedQty: { increment: addQty } },
          });
          await applyStockDelta(tx, {
            businessId: req.auth.businessId,
            productId: item.productId,
            warehouseId,
            delta: addQty,
            type: 'PURCHASE_RECEIPT',
            reason: `Received against ${po.number}${supplierRef || po.supplierRef ? ` (${supplierRef || po.supplierRef})` : ''}`,
            refType: 'PURCHASE',
            refId: po.id,
            user: req.auth.user,
            allowNegativeStock: Boolean(req.auth.membership.business.allowNegativeStock),
          });
        }
        if (item.receivedQty + addQty < item.orderedQty) allReceived = false;
      }

      const nextStatus = allReceived ? 'RECEIVED' : 'PARTIAL';
      const guard = await tx.purchaseOrder.updateMany({
        where: { id: po.id, businessId: req.auth.businessId, status: po.status },
        data: { status: nextStatus, ...(supplierRef ? { supplierRef } : {}) },
      });
      if (guard.count === 0) {
        throw Object.assign(new Error('Purchase order was already updated. Refresh and try again.'), { status: 409 });
      }
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'RECEIVE_FAILED', message: err.message || 'Could not receive purchase.' });
  }
});

// ---- INVOICES (MULTI-ITEM, ROUNDING, DRAFT EDIT, SEQUENTIAL NUMBERING & ATOMIC STOCK) ----
const invoiceLineSchema = z.object({
  productId: z.string().min(1),
  qty: z.number().int().positive('Quantity must be at least 1.'),
  unitPrice: z.number().finite().positive('Unit price must be positive.').optional(),
  discount: z.number().finite().min(0, 'Discount cannot be negative.').optional(),
  taxRate: z.number().int().min(0).max(28).optional(),
});

const invoiceSchema = z.object({
  customerId: z.string().min(1),
  // Supports multi-line `items` or legacy single-product `{ productId, qty }`
  items: z.array(invoiceLineSchema).min(1).optional(),
  productId: z.string().min(1).optional(),
  qty: z.number().int().positive().optional(),
  discount: z.number().finite().min(0).optional(),
  dueDate: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(['Draft', 'Unpaid', 'Issued', 'Paid']).default('Unpaid'),
});

const invoiceDraftPatchSchema = z.object({
  customerId: z.string().min(1).optional(),
  items: z.array(invoiceLineSchema).min(1).optional(),
  discount: z.number().finite().min(0).optional(),
  dueDate: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
});

async function resolveInvoiceLines(tx, businessId, rawLines, invoiceDiscountRupees = 0) {
  const ids = [...new Set(rawLines.map((l) => l.productId))];
  const rows = await tx.product.findMany({ where: { businessId, id: { in: ids } } });
  const products = new Map(rows.map((r) => [r.id, r]));
  return priceInvoiceLines(rawLines, products, invoiceDiscountRupees);
}

// GET /api/invoices/:id/upi-link — generate exact UPI deep-link for an invoice balance
erpRouter.get('/invoices/:id/upi-link', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  try {
    const inv = await prisma.invoice.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
    if (!inv) return res.status(404).json({ error: 'NOT_FOUND', message: 'Invoice not found.' });
    const biz = req.auth.membership.business;
    if (!biz.upiId) {
      return res.status(400).json({ error: 'UPI_NOT_CONFIGURED', message: 'Add your UPI ID in Settings → Payments & Auto-Collection first.' });
    }
    const due = Math.max(0, inv.totalP - inv.paidAmountP) / 100;
    const handle = (biz.upiId.split('@')[1] || '').toLowerCase();
    const provider =
      ['ybl', 'ibl', 'axl'].includes(handle) ? 'PhonePe' :
      handle.startsWith('ok') ? 'Google Pay' :
      handle.includes('paytm') || handle.startsWith('pt') ? 'Paytm' :
      handle === 'upi' ? 'BHIM' :
      handle === 'apl' || handle === 'yapl' ? 'Amazon Pay' :
      'UPI';
    const params = new URLSearchParams({
      pa: biz.upiId,
      pn: biz.name,
      am: due.toFixed(2),
      cu: biz.currency || 'INR',
      tn: `Invoice ${inv.number}`,
    });
    return res.json({
      upiId: biz.upiId,
      provider,
      payeeName: biz.name,
      invoiceNumber: inv.number,
      amount: Number(due.toFixed(2)),
      currency: biz.currency || 'INR',
      note: `Invoice ${inv.number}`,
      upiUri: `upi://pay?${params.toString()}`,
    });
  } catch (err) {
    console.error('UPI link error:', err?.message);
    return res.status(500).json({ error: 'UPI_FAILED', message: 'Could not generate payment link.' });
  }
});

// POST /api/invoices/:id/upi-confirm — record a confirmed PhonePe/GPay/Paytm/UPI payment & auto-settle invoice atomically
const upiConfirmSchema = z.object({
  amount: z.number().finite().positive('Amount must be greater than zero.').optional(),
  utr: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(240).optional(),
});

erpRouter.post('/invoices/:id/upi-confirm', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const parsed = upiConfirmSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid payment details.' });
  }
  const businessId = req.auth.businessId;
  const utr = parsed.data.utr?.trim() || '';
  const idemKey = utr ? `upi:${req.params.id}:${utr.toUpperCase()}` : null;

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockBusiness(tx, req.auth.businessId);
      if (idemKey) {
        const dup = await tx.payment.findFirst({ where: { businessId, idempotencyKey: idemKey } });
        if (dup) throw Object.assign(new Error(`UTR "${utr}" was already recorded (${dup.ref}).`), { status: 409 });
      }
      const inv = await tx.invoice.findFirst({
        where: { id: req.params.id, businessId },
        include: { customer: true },
      });
      if (!inv) throw Object.assign(new Error('Invoice not found.'), { status: 404 });
      if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') {
        throw Object.assign(new Error('Only issued invoices can accept UPI payments.'), { status: 409 });
      }
      const remainingP = Math.max(0, inv.totalP - inv.paidAmountP);
      if (remainingP <= 0 || inv.status === 'PAID') {
        throw Object.assign(new Error('This invoice is already fully paid.'), { status: 409 });
      }

      const amountP = parsed.data.amount !== undefined ? Math.min(remainingP, toPaise(parsed.data.amount)) : remainingP;
      if (amountP <= 0) throw Object.assign(new Error('Payment amount must be greater than zero.'), { status: 400 });

      const { number: payRef } = await nextDocumentNumber(tx, { businessId: businessId, model: 'payment', field: 'ref', prefix: 'RCPT-' });
      const payment = await tx.payment.create({
        data: {
          businessId,
          customerId: inv.customerId,
          ref: payRef,
          partyName: inv.customer?.name || 'Customer',
          type: 'INCOMING',
          method: 'UPI',
          amountP,
          allocation: inv.number,
          reference: utr || null,
          notes: parsed.data.notes || `UPI payment confirmed${req.auth.membership.business.upiId ? ` (${req.auth.membership.business.upiId})` : ''}`,
          idempotencyKey: idemKey,
          createdById: req.auth.user.id,
          createdByName: req.auth.user.name,
          status: 'COMPLETED',
        },
      });

      await tx.paymentAllocation.create({
        data: { businessId, paymentId: payment.id, invoiceId: inv.id, amountP },
      });

      const nextPaidP = inv.paidAmountP + amountP;
      const nextStatus = nextPaidP >= inv.totalP ? 'PAID' : 'PARTIAL';
      await tx.invoice.update({
        where: { id: inv.id },
        data: { paidAmountP: nextPaidP, status: nextStatus },
      });

      return {
        paymentId: payment.id,
        ref: payment.ref,
        amount: toRupees(amountP),
        invoiceStatus: nextStatus === 'PAID' ? 'Paid' : 'Partial',
        balanceDue: toRupees(Math.max(0, inv.totalP - nextPaidP)),
      };
    });
    return res.status(201).json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'UPI_CONFIRM_FAILED', message: err.message || 'Could not confirm UPI payment.' });
  }
});

// POST /api/invoices/:id/razorpay-order — creates a Razorpay Order for online collection (requires API key in .env)
erpRouter.post('/invoices/:id/razorpay-order', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  try {
    const inv = await prisma.invoice.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
    if (!inv) return res.status(404).json({ error: 'NOT_FOUND', message: 'Invoice not found.' });
    if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') {
      return res.status(400).json({ error: 'INVALID_STATUS', message: 'Only issued invoices can generate a payment order.' });
    }
    const dueP = Math.max(0, inv.totalP - inv.paidAmountP);
    if (dueP <= 0) {
      return res.status(400).json({ error: 'ALREADY_PAID', message: 'This invoice is already fully paid.' });
    }
    const biz = req.auth.membership.business;
    const { keyId, keySecret } = razorpayCredentials(await loadSettings(req.auth.businessId), biz.razorpayKeyId) || {};
    if (!keyId || !keySecret) {
      return res.status(503).json({
        error: 'GATEWAY_NOT_CONFIGURED',
        message: 'Online payments are not set up. The owner can connect Razorpay in the Setup centre.',
      });
    }
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: dueP,
        currency: biz.currency || 'INR',
        receipt: inv.number,
        notes: { businessId: req.auth.businessId, invoiceId: inv.id, invoiceNumber: inv.number },
      }),
    });
    const order = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !order?.id) {
      return res.status(502).json({ error: 'GATEWAY_ERROR', message: order?.error?.description || 'Could not create payment gateway order.' });
    }
    return res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      receipt: order.receipt,
      invoiceNumber: inv.number,
      businessName: biz.name,
    });
  } catch (err) {
    console.error('Razorpay order error:', err?.message);
    return res.status(500).json({ error: 'GATEWAY_ERROR', message: 'Could not initialize payment order.' });
  }
});

// GET /api/invoices/:id — full invoice detail view
// GET /api/invoices/:id/pdf — server-rendered tax invoice (PDF) built from persisted values
erpRouter.get('/invoices/:id/pdf', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, businessId: req.auth.businessId },
      include: { items: true, customer: true },
    });
    if (!invoice) return res.status(404).json({ error: 'NOT_FOUND', message: 'Invoice not found.' });
    const business = await prisma.business.findUnique({ where: { id: req.auth.businessId } });
    const pdf = await renderInvoicePdf({
      business,
      invoice: { ...invoice, items: invoice.items },
      customer: invoice.customer,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.number}.pdf"`);
    return res.send(pdf);
  } catch (err) {
    console.error('Invoice PDF error:', err);
    return res.status(500).json({ error: 'PDF_FAILED', message: 'Could not generate invoice PDF.' });
  }
});

erpRouter.get('/invoices/:id', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  try {
    const inv = await prisma.invoice.findFirst({
      where: { id: req.params.id, businessId: req.auth.businessId },
      include: { customer: true, items: true, allocations: { include: { payment: true } } },
    });
    if (!inv) return res.status(404).json({ error: 'NOT_FOUND', message: 'Invoice not found.' });
    return res.json({
      invoice: {
        id: inv.id,
        number: inv.number,
        customerId: inv.customerId,
        customerName: inv.customer?.name || 'Customer',
        date: isoDate(inv.date),
        dueDate: isoDate(inv.dueDate),
        subtotal: toRupees(inv.subtotalP),
        discount: toRupees(inv.discountP || 0),
        tax: toRupees(inv.taxP),
        total: toRupees(inv.totalP),
        paidAmount: toRupees(inv.paidAmountP),
        balanceDue: toRupees(Math.max(0, inv.totalP - inv.paidAmountP)),
        status: invStatusLabel[inv.status] || 'Draft',
        isOverdue: isInvoiceOverdue(inv),
        notes: inv.notes || '',
        cancelReason: inv.cancelReason || '',
        items: inv.items.map((it) => ({
          productId: it.productId,
          productName: it.name,
          qty: it.qty,
          unitPrice: toRupees(it.unitPriceP),
          discount: toRupees(it.discountP || 0),
          taxRate: it.taxRate,
        })),
      },
    });
  } catch (err) {
    console.error('Invoice detail error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load invoice details.' });
  }
});

erpRouter.post('/invoices', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const parsed = invoiceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid invoice.' });

  const rawLines = parsed.data.items?.length
    ? parsed.data.items
    : parsed.data.productId && parsed.data.qty
      ? [{ productId: parsed.data.productId, qty: parsed.data.qty }]
      : null;

  if (!rawLines) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Add at least one invoice line item.' });
  }

  try {
    const idempotencyKey = typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key'].trim()
      ? req.headers['idempotency-key'].trim().slice(0, 120)
      : null;

    if (idempotencyKey) {
      const existing = await prisma.invoice.findFirst({
        where: { businessId: req.auth.businessId, idempotencyKey },
        select: { id: true, number: true },
      });
      if (existing) return res.status(200).json({ id: existing.id, number: existing.number, deduplicated: true });
    }

    const created = await prisma.$transaction(async (tx) => {
      // Lock the business row first so concurrent invoice creations are serialized and cannot pick the same number.
      const lockedBiz = await tx.business.update({
        where: { id: req.auth.businessId },
        data: { updatedAt: new Date() },
        select: { invoicePrefix: true, invoiceNextNumber: true },
      });
      const customer = await tx.customer.findFirst({ where: { id: parsed.data.customerId, businessId: req.auth.businessId } });
      if (!customer) throw Object.assign(new Error('Customer not found in this business.'), { status: 404 });

      const { resolved, subtotalP, discountP, taxP, totalP } = await resolveInvoiceLines(
        tx,
        req.auth.businessId,
        rawLines,
        parsed.data.discount || 0
      );

      const statusMap = { Draft: 'DRAFT', Unpaid: 'UNPAID', Issued: 'UNPAID', Paid: 'PAID' };
      const dbStatus = statusMap[parsed.data.status];
      const { seq, number } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'invoice', field: 'number', prefix: `${lockedBiz.invoicePrefix}-`, minSeq: lockedBiz.invoiceNextNumber || 1 });

      // Advance sequential counter atomically inside the transaction
      await tx.business.update({
        where: { id: req.auth.businessId },
        data: { invoiceNextNumber: seq + 1 },
      });

      const dueDate = parsed.data.dueDate && !Number.isNaN(Date.parse(parsed.data.dueDate))
        ? new Date(parsed.data.dueDate)
        : new Date(Date.now() + 15 * 86400000);

      const inv = await tx.invoice.create({
        data: {
          businessId: req.auth.businessId,
          number,
          customerId: customer.id,
          dueDate,
          subtotalP,
          discountP,
          taxP,
          totalP,
          paidAmountP: dbStatus === 'PAID' ? totalP : 0,
          status: dbStatus,
          notes: parsed.data.notes || null,
          idempotencyKey,
          createdById: req.auth.user.id,
          createdByName: req.auth.user.name,
          items: { create: resolved },
        },
      });

      // Finalized (non-draft) invoices deduct stock atomically via applyStockDelta (respects allowNegativeStock policy)
      if (dbStatus !== 'DRAFT') {
        for (const item of resolved) {
          await applyStockDelta(tx, {
            businessId: req.auth.businessId,
            productId: item.productId,
            delta: -item.qty,
            type: 'SALES_ISSUE',
            reason: `Issued ${number}`,
            refType: 'INVOICE',
            refId: inv.id,
            user: req.auth.user,
            allowNegativeStock: Boolean(req.auth.membership.business.allowNegativeStock),
          });
        }
      }

      if (dbStatus === 'PAID') {
        const { number: payRef } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'payment', field: 'ref', prefix: 'RCPT-' });
        const payment = await tx.payment.create({
          data: {
            businessId: req.auth.businessId,
            customerId: customer.id,
            ref: payRef,
            partyName: customer.name,
            type: 'INCOMING',
            method: 'Bank Transfer',
            amountP: totalP,
            allocation: number,
            status: 'COMPLETED',
          },
        });
        await tx.paymentAllocation.create({
          data: {
            businessId: req.auth.businessId,
            paymentId: payment.id,
            invoiceId: inv.id,
            amountP: totalP,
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

// PATCH /api/invoices/:id — Edit DRAFT invoices only (finalized invoices are locked)
erpRouter.patch('/invoices/:id', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const parsed = invoiceDraftPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid draft update.' });
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId }, include: { items: true } });
      if (!existing) throw Object.assign(new Error('Invoice not found.'), { status: 404 });
      if (existing.status !== 'DRAFT') {
        throw Object.assign(new Error('Finalized invoices cannot be edited. Cancel or issue an adjustment instead.'), { status: 409 });
      }
      const nextLines = parsed.data.items
        ? parsed.data.items
        : existing.items.map((it) => ({
            productId: it.productId,
            qty: it.qty,
            unitPrice: toRupees(it.unitPriceP),
            discount: toRupees(it.discountP || 0),
            taxRate: it.taxRate,
          }));
      const { resolved, subtotalP, discountP, taxP, totalP } = await resolveInvoiceLines(
        tx,
        req.auth.businessId,
        nextLines,
        parsed.data.discount ?? toRupees(existing.discountP || 0)
      );
      if (parsed.data.items) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
        await tx.invoiceItem.createMany({ data: resolved.map((r) => ({ ...r, invoiceId: existing.id })) });
      }
      await tx.invoice.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.customerId ? { customerId: parsed.data.customerId } : {}),
          ...(parsed.data.dueDate && !Number.isNaN(Date.parse(parsed.data.dueDate)) ? { dueDate: new Date(parsed.data.dueDate) } : {}),
          ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes || null } : {}),
          subtotalP,
          discountP,
          taxP,
          totalP,
        },
      });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'UPDATE_FAILED', message: err.message || 'Could not update draft invoice.' });
  }
});

// DELETE /api/invoices/:id — Delete DRAFT invoices only (finalized invoices must be cancelled)
erpRouter.delete('/invoices/:id', guardAction('invoice.delete'), async (req, res) => {
  try {
    const existing = await prisma.invoice.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
    if (!existing) return res.status(404).json({ error: 'NOT_FOUND', message: 'Invoice not found.' });
    if (existing.status !== 'DRAFT') {
      return res.status(409).json({ error: 'FINALIZED_LOCKED', message: 'Finalized invoices cannot be deleted. Use Cancel invoice instead.' });
    }
    await prisma.invoice.delete({ where: { id: existing.id } });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete draft invoice error:', err);
    return res.status(500).json({ error: 'DELETE_FAILED', message: 'Could not delete draft invoice.' });
  }
});

erpRouter.post('/invoices/:id/issue', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const warehouseId = typeof req.body?.warehouseId === 'string' && req.body.warehouseId ? req.body.warehouseId : undefined;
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
        await applyStockDelta(tx, {
          businessId: req.auth.businessId,
          productId: item.productId,
          warehouseId,
          delta: -item.qty,
          type: 'SALES_ISSUE',
          reason: `Issued ${inv.number}`,
          refType: 'INVOICE',
          refId: inv.id,
          user: req.auth.user,
          allowNegativeStock: Boolean(req.auth.membership.business.allowNegativeStock),
        });
      }
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'ISSUE_FAILED', message: err.message || 'Could not issue invoice.' });
  }
});

erpRouter.post('/invoices/:id/pay', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const method = String(req.body?.method || 'Bank Transfer').trim();
  try {
    if (!(await allowedMasterValues(prisma, req.auth.businessId, 'PAYMENT_METHOD', DEFAULT_PAYMENT_METHODS)).has(method)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Choose a payment method from your list.' });
    }
    await prisma.$transaction(async (tx) => {
      await lockBusiness(tx, req.auth.businessId);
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

      const { number: payRef } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'payment', field: 'ref', prefix: 'RCPT-' });
      const payment = await tx.payment.create({
        data: {
          businessId: req.auth.businessId,
          customerId: inv.customerId,
          ref: payRef,
          partyName: inv.customer?.name || 'Customer',
          type: 'INCOMING',
          method,
          amountP: remaining,
          allocation: inv.number,
          status: 'COMPLETED',
        },
      });
      await tx.paymentAllocation.create({
        data: {
          businessId: req.auth.businessId,
          paymentId: payment.id,
          invoiceId: inv.id,
          amountP: remaining,
        },
      });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'PAY_FAILED', message: err.message || 'Could not record payment.' });
  }
});

// ---- PAYMENTS (WITH PARTIAL/FULL ALLOCATION & TRACEABLE REVERSALS) ----
const paymentSchema = z.object({
  customerId: z.string().min(1).optional(),
  supplierId: z.string().min(1).optional(),
  invoiceId: z.string().min(1).optional(),
  purchaseId: z.string().min(1).optional(),
  partyName: z.string().trim().min(1, 'Party name is required.').max(120),
  type: z.enum(['Incoming', 'Outgoing']),
  method: z.string().trim().min(1, 'Select a payment method.').max(40),
  amount: z.number().finite().positive('Payment amount must be greater than zero.'),
  allocation: z.string().trim().max(120).optional(),
  reference: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(400).optional(),
});

erpRouter.post('/payments', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid payment.' });
  const d = parsed.data;
  try {
    const allowedMethods = await allowedMasterValues(prisma, req.auth.businessId, 'PAYMENT_METHOD', DEFAULT_PAYMENT_METHODS);
    if (!allowedMethods.has(d.method)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: `Payment method "${d.method}" is not in the business payment-method list.` });
    }
    const idempotencyKey = typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key'].trim()
      ? req.headers['idempotency-key'].trim().slice(0, 120)
      : null;

    if (idempotencyKey) {
      const existing = await prisma.payment.findFirst({
        where: { businessId: req.auth.businessId, idempotencyKey },
        select: { id: true, ref: true },
      });
      if (existing) return res.status(200).json({ id: existing.id, ref: existing.ref, deduplicated: true });
    }

    const created = await prisma.$transaction(async (tx) => {
      await lockBusiness(tx, req.auth.businessId);
      let resolvedCustomerId = null;
      let resolvedSupplierId = null;
      let allocationLabel = d.allocation || 'Direct entry';
      const amountP = toPaise(d.amount);

      let linkedInvoice = null;
      let linkedPurchase = null;

      if (d.type === 'Incoming' && d.invoiceId) {
        linkedInvoice = await tx.invoice.findFirst({ where: { id: d.invoiceId, businessId: req.auth.businessId }, include: { customer: true } });
        if (!linkedInvoice) throw Object.assign(new Error('Selected invoice not found.'), { status: 404 });
        if (linkedInvoice.status === 'DRAFT' || linkedInvoice.status === 'CANCELLED') {
          throw Object.assign(new Error('Cannot allocate payment to a draft or cancelled invoice.'), { status: 409 });
        }
        const invRemainingP = Math.max(0, linkedInvoice.totalP - linkedInvoice.paidAmountP);
        if (invRemainingP <= 0) throw Object.assign(new Error(`Invoice ${linkedInvoice.number} is already fully paid.`), { status: 409 });
        if (amountP > invRemainingP) {
          throw Object.assign(new Error(`Payment exceeds the outstanding balance of ${linkedInvoice.number}.`), { status: 409 });
        }
        resolvedCustomerId = linkedInvoice.customerId;
        allocationLabel = linkedInvoice.number;
      } else if (d.type === 'Outgoing' && d.purchaseId) {
        linkedPurchase = await tx.purchaseOrder.findFirst({ where: { id: d.purchaseId, businessId: req.auth.businessId }, include: { supplier: true } });
        if (!linkedPurchase) throw Object.assign(new Error('Selected purchase order not found.'), { status: 404 });
        if (linkedPurchase.status === 'DRAFT' || linkedPurchase.status === 'CANCELLED') {
          throw Object.assign(new Error('Cannot allocate payment to a draft or cancelled purchase order.'), { status: 409 });
        }
        const poRemainingP = Math.max(0, linkedPurchase.totalP - linkedPurchase.paidAmountP);
        if (poRemainingP <= 0) throw Object.assign(new Error(`${linkedPurchase.number} is already fully paid.`), { status: 409 });
        if (amountP > poRemainingP) {
          throw Object.assign(new Error(`Payment exceeds the outstanding balance of ${linkedPurchase.number}.`), { status: 409 });
        }
        resolvedSupplierId = linkedPurchase.supplierId;
        allocationLabel = linkedPurchase.number;
      } else if (d.customerId) {
        const c = await tx.customer.findFirst({ where: { id: d.customerId, businessId: req.auth.businessId } });
        if (!c) throw Object.assign(new Error('Customer not found in this business.'), { status: 404 });
        resolvedCustomerId = c.id;
      } else if (d.supplierId) {
        const s = await tx.supplier.findFirst({ where: { id: d.supplierId, businessId: req.auth.businessId } });
        if (!s) throw Object.assign(new Error('Supplier not found in this business.'), { status: 404 });
        resolvedSupplierId = s.id;
      } else if (d.type === 'Incoming') {
        const byName = await tx.customer.findFirst({ where: { businessId: req.auth.businessId, name: d.partyName } });
        if (byName) resolvedCustomerId = byName.id;
      } else if (d.type === 'Outgoing') {
        const byName = await tx.supplier.findFirst({ where: { businessId: req.auth.businessId, name: d.partyName } });
        if (byName) resolvedSupplierId = byName.id;
      }

      const prefix = d.type === 'Incoming' ? 'RCPT' : 'PYMT';
      const { number: payRef } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'payment', field: 'ref', prefix: `${prefix}-` });
      const payment = await tx.payment.create({
        data: {
          businessId: req.auth.businessId,
          customerId: resolvedCustomerId,
          supplierId: resolvedSupplierId,
          ref: payRef,
          partyName: d.partyName,
          type: d.type === 'Incoming' ? 'INCOMING' : 'OUTGOING',
          method: d.method,
          amountP,
          allocation: allocationLabel,
          reference: d.reference || null,
          notes: d.notes || null,
          idempotencyKey,
          createdById: req.auth.user.id,
          createdByName: req.auth.user.name,
          status: 'COMPLETED',
        },
      });

      if (linkedInvoice) {
        const remaining = Math.max(0, linkedInvoice.totalP - linkedInvoice.paidAmountP);
        const allocP = Math.min(amountP, remaining);
        if (allocP > 0) {
          await tx.paymentAllocation.create({
            data: { businessId: req.auth.businessId, paymentId: payment.id, invoiceId: linkedInvoice.id, amountP: allocP },
          });
          const nextPaid = linkedInvoice.paidAmountP + allocP;
          await tx.invoice.update({
            where: { id: linkedInvoice.id },
            data: { paidAmountP: nextPaid, status: nextPaid >= linkedInvoice.totalP ? 'PAID' : 'PARTIAL' },
          });
        }
      }

      if (linkedPurchase) {
        const remaining = Math.max(0, linkedPurchase.totalP - linkedPurchase.paidAmountP);
        const allocP = Math.min(amountP, remaining);
        if (allocP > 0) {
          await tx.paymentAllocation.create({
            data: { businessId: req.auth.businessId, paymentId: payment.id, purchaseId: linkedPurchase.id, amountP: allocP },
          });
          await tx.purchaseOrder.update({
            where: { id: linkedPurchase.id },
            data: { paidAmountP: { increment: allocP } },
          });
        }
      }

      return payment;
    });
    return res.status(201).json({ id: created.id, ref: created.ref });
  } catch (err) {
    console.error(err);
    return res.status(err.status || 500).json({ error: 'CREATE_FAILED', message: err.message || 'Could not record payment.' });
  }
});

// Traceable reversal — never deletes payment record; rolls back linked invoice/PO allocations atomically
erpRouter.post('/payments/:id/reverse', guardAction('payment.reverse'), async (req, res) => {
  const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
    ? req.body.reason.trim().slice(0, 240)
    : `Reversed by ${req.auth.user.name}`;
  try {
    await prisma.$transaction(async (tx) => {
      await lockBusiness(tx, req.auth.businessId);
      const payment = await tx.payment.findFirst({
        where: { id: req.params.id, businessId: req.auth.businessId },
        include: { allocations: true },
      });
      if (!payment) throw Object.assign(new Error('Payment not found.'), { status: 404 });
      if (payment.status !== 'COMPLETED') throw Object.assign(new Error('Payment is already reversed.'), { status: 409 });

      const guard = await tx.payment.updateMany({
        where: { id: payment.id, businessId: req.auth.businessId, status: 'COMPLETED' },
        data: { status: 'REVERSED', reverseReason: reason, reversedAt: new Date() },
      });
      if (guard.count === 0) throw Object.assign(new Error('Payment was already reversed.'), { status: 409 });

      for (const alloc of payment.allocations || []) {
        if (alloc.invoiceId) {
          const inv = await tx.invoice.findUnique({ where: { id: alloc.invoiceId } });
          if (inv && inv.status !== 'CANCELLED') {
            const nextPaid = Math.max(0, inv.paidAmountP - alloc.amountP);
            await tx.invoice.update({
              where: { id: inv.id },
              data: {
                paidAmountP: nextPaid,
                status: nextPaid === 0 ? 'UNPAID' : nextPaid >= inv.totalP ? 'PAID' : 'PARTIAL',
              },
            });
          }
        }
        if (alloc.purchaseId) {
          const po = await tx.purchaseOrder.findUnique({ where: { id: alloc.purchaseId } });
          if (po) {
            await tx.purchaseOrder.update({
              where: { id: po.id },
              data: { paidAmountP: Math.max(0, po.paidAmountP - alloc.amountP) },
            });
          }
        }
      }
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(err.status || 500).json({ error: 'REVERSE_FAILED', message: err.status ? err.message : 'Could not reverse payment.' });
  }
});

// ---- EXPENSES (DRAFT EDIT, POST, ATTACHMENT, PAYMENT METHOD & REFERENCE) ----
const safeAttachmentSchema = z
  .string()
  .max(400000, 'Attachment must be under 250 KB.')
  .refine(
    (v) =>
      v === '' ||
      v.startsWith('data:image/png;base64,') ||
      v.startsWith('data:image/jpeg;base64,') ||
      v.startsWith('data:image/webp;base64,'),
    'Attachment must be a PNG, JPG, or WebP image.'
  )
  .optional();

const expenseSchema = z.object({
  date: z.string().optional(),
  category: z.string().trim().min(1, 'Category is required.').max(60),
  vendor: z.string().trim().min(1, 'Vendor / payee is required.').max(120),
  method: z.string().trim().min(1).max(40).default('Bank Transfer'),
  reference: z.string().trim().max(80).optional(),
  note: z.string().trim().max(400).optional(),
  attachmentUrl: safeAttachmentSchema,
  amount: z.number().finite().positive('Amount must be greater than zero.'),
  status: z.enum(['Draft', 'Posted']).default('Posted'),
});

const expenseDraftPatchSchema = expenseSchema.omit({ status: true }).partial();

erpRouter.post('/expenses', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid expense.' });
  try {
    const [allowedCats, allowedMethods] = await Promise.all([
      allowedMasterValues(prisma, req.auth.businessId, 'EXPENSE_CATEGORY', DEFAULT_EXPENSE_CATEGORIES),
      allowedMasterValues(prisma, req.auth.businessId, 'PAYMENT_METHOD', DEFAULT_PAYMENT_METHODS),
    ]);
    if (!allowedCats.has(parsed.data.category)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: `Expense category "${parsed.data.category}" is not in the business category list.` });
    }
    if (!allowedMethods.has(parsed.data.method)) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: `Payment method "${parsed.data.method}" is not in the business payment-method list.` });
    }
    const expDate = parsed.data.date && !Number.isNaN(Date.parse(parsed.data.date)) ? new Date(parsed.data.date) : new Date();
    const e = await prisma.$transaction(async (tx) => {
      await lockBusiness(tx, req.auth.businessId);
      const { number: expNumber } = await nextDocumentNumber(tx, { businessId: req.auth.businessId, model: 'expense', field: 'number', prefix: 'EXP-' });
      return tx.expense.create({
      data: {
        businessId: req.auth.businessId,
        number: expNumber,
        date: expDate,
        category: parsed.data.category,
        vendor: parsed.data.vendor,
        method: parsed.data.method || 'Bank Transfer',
        reference: parsed.data.reference || null,
        note: parsed.data.note || null,
        attachmentUrl: parsed.data.attachmentUrl || null,
        amountP: toPaise(parsed.data.amount),
        status: parsed.data.status === 'Draft' ? 'DRAFT' : 'POSTED',
        createdById: req.auth.user.id,
        createdByName: req.auth.user.name,
      },
      });
    });
    return res.status(201).json({ id: e.id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create expense.' });
  }
});

// Edit DRAFT expense only (posted expenses are locked for audit integrity)
erpRouter.patch('/expenses/:id', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = expenseDraftPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid expense update.' });
  const d = parsed.data;
  try {
    const existing = await prisma.expense.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
    if (!existing) return res.status(404).json({ error: 'NOT_FOUND', message: 'Expense not found.' });
    if (existing.status !== 'DRAFT') {
      return res.status(409).json({ error: 'POSTED_LOCKED', message: 'Posted expenses cannot be edited. Only drafts are editable.' });
    }
    if (d.category !== undefined || d.method !== undefined) {
      const [allowedCats, allowedMethods] = await Promise.all([
        allowedMasterValues(prisma, req.auth.businessId, 'EXPENSE_CATEGORY', DEFAULT_EXPENSE_CATEGORIES),
        allowedMasterValues(prisma, req.auth.businessId, 'PAYMENT_METHOD', DEFAULT_PAYMENT_METHODS),
      ]);
      if (d.category !== undefined && !allowedCats.has(d.category)) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', message: `Expense category "${d.category}" is not in the business category list.` });
      }
      if (d.method !== undefined && !allowedMethods.has(d.method)) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', message: `Payment method "${d.method}" is not in the business payment-method list.` });
      }
    }
    await prisma.expense.update({
      where: { id: existing.id },
      data: {
        ...(d.date && !Number.isNaN(Date.parse(d.date)) ? { date: new Date(d.date) } : {}),
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.vendor !== undefined ? { vendor: d.vendor } : {}),
        ...(d.method !== undefined ? { method: d.method } : {}),
        ...(d.reference !== undefined ? { reference: d.reference || null } : {}),
        ...(d.note !== undefined ? { note: d.note || null } : {}),
        ...(d.attachmentUrl !== undefined ? { attachmentUrl: d.attachmentUrl || null } : {}),
        ...(d.amount !== undefined ? { amountP: toPaise(d.amount) } : {}),
      },
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not update draft expense.' });
  }
});

// Delete DRAFT expense only
erpRouter.delete('/expenses/:id', guardAction('expense.delete'), async (req, res) => {
  try {
    const existing = await prisma.expense.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
    if (!existing) return res.status(404).json({ error: 'NOT_FOUND', message: 'Expense not found.' });
    if (existing.status !== 'DRAFT') {
      return res.status(409).json({ error: 'POSTED_LOCKED', message: 'Posted expenses cannot be deleted.' });
    }
    await prisma.expense.delete({ where: { id: existing.id } });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'DELETE_FAILED', message: 'Could not delete draft expense.' });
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
  name: z.string().trim().min(2, 'Supplier or business name must be at least 2 characters.').max(120),
  contact: z.string().trim().min(1, 'Contact person is required.').max(100),
  phone: optionalPhone,
  email: optionalEmail,
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  gstin: optionalGstin,
  notes: z.string().trim().max(500).optional(),
  paymentTerms: z.string().trim().max(40).optional(),
  openingBalance: z.number().finite().min(0, 'Opening balance cannot be negative.').optional(),
});

const supplierPatchSchema = supplierSchema.partial();

function computeSupplierSummary(supplier, purchases, payments) {
  const { validPos, completedPayments, totalPurchasedP, totalPaidP, openingBalP, payableP } = computeSupplierBalances(supplier, purchases, payments);
  return {
    id: supplier.id,
    name: supplier.name,
    contact: supplier.contact,
    phone: supplier.phone || '',
    email: supplier.email || '',
    address: supplier.address || '',
    city: supplier.city || '',
    gstin: supplier.gstin || '',
    notes: supplier.notes || '',
    paymentTerms: supplier.paymentTerms || 'Net 30',
    openingBalance: toRupees(openingBalP),
    totalPurchased: toRupees(totalPurchasedP),
    totalPaid: toRupees(totalPaidP),
    payableBalance: toRupees(payableP),
    purchaseCount: validPos.length,
    paymentCount: completedPayments.length,
    archived: Boolean(supplier.archived),
    createdAt: isoDate(supplier.createdAt),
    updatedAt: isoDate(supplier.updatedAt),
  };
}

// GET /api/suppliers — searchable, filterable, paginated supplier directory
erpRouter.get('/suppliers', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const businessId = req.auth.businessId;
  const search = String(req.query.search || '').trim().toLowerCase();
  const status = String(req.query.status || 'active').toLowerCase();
  const city = String(req.query.city || '').trim().toLowerCase();
  const { page, pageSize, skip, take } = parsePagingAndDates(req.query);

  try {
    const [suppliers, purchases, payments] = await Promise.all([
      prisma.supplier.findMany({
        where: {
          businessId,
          ...(status === 'archived' ? { archived: true } : status === 'all' ? {} : { archived: false }),
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.purchaseOrder.findMany({ where: { businessId } }),
      prisma.payment.findMany({ where: { businessId, type: 'OUTGOING' } }),
    ]);

    const filtered = suppliers
      .map((s) => {
        const sPos = purchases.filter((p) => p.supplierId === s.id);
        const sPays = payments.filter((p) => p.supplierId === s.id || (!p.supplierId && p.partyName === s.name));
        return computeSupplierSummary(s, sPos, sPays);
      })
      .filter((s) => {
        if (city && (s.city || '').toLowerCase() !== city) return false;
        if (search) {
          const hay = `${s.name} ${s.contact} ${s.phone} ${s.email} ${s.city} ${s.gstin}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        if (status === 'due') return !s.archived && s.payableBalance > 0;
        if (status === 'settled') return !s.archived && s.payableBalance === 0;
        return true;
      });

    const sliced = req.query.page ? filtered.slice(skip, skip + take) : filtered;
    return res.json({
      suppliers: sliced,
      pagination: buildPagination(filtered.length, page, pageSize),
    });
  } catch (err) {
    console.error('List suppliers error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load suppliers.' });
  }
});

// GET /api/suppliers/:id — full supplier profile, purchases, payments & payable ledger
erpRouter.get('/suppliers/:id', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const businessId = req.auth.businessId;
  try {
    const supplier = await prisma.supplier.findFirst({ where: { id: req.params.id, businessId } });
    if (!supplier) return res.status(404).json({ error: 'NOT_FOUND', message: 'Supplier not found.' });

    const [purchases, payments] = await Promise.all([
      prisma.purchaseOrder.findMany({ where: { businessId, supplierId: supplier.id }, include: { items: true }, orderBy: { date: 'desc' } }),
      prisma.payment.findMany({
        where: { businessId, OR: [{ supplierId: supplier.id }, { supplierId: null, partyName: supplier.name, type: 'OUTGOING' }] },
        orderBy: { date: 'desc' },
      }),
    ]);

    return res.json({
      supplier: computeSupplierSummary(supplier, purchases, payments),
      purchases: purchases.map((po) => ({
        id: po.id,
        number: po.number,
        date: isoDate(po.date),
        total: toRupees(po.totalP),
        paidAmount: toRupees(po.paidAmountP),
        status: poStatusLabel[po.status] || 'Ordered',
        summary: po.summary || 'Purchase order',
      })),
      payments: payments.map((p) => ({
        id: p.id,
        ref: p.ref,
        date: isoDate(p.date),
        method: p.method || 'Bank Transfer',
        amount: toRupees(p.amountP),
        allocation: p.allocation || 'Direct entry',
        status: payStatusLabel[p.status] || 'Completed',
      })),
    });
  } catch (err) {
    console.error('Supplier profile error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load supplier profile.' });
  }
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
        address: parsed.data.address || null,
        city: parsed.data.city || null,
        gstin: parsed.data.gstin || null,
        notes: parsed.data.notes || null,
        paymentTerms: parsed.data.paymentTerms || 'Net 30',
        openingBalP: toPaise(parsed.data.openingBalance ?? 0),
      },
    });
    return res.status(201).json({ id: s.id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create supplier.' });
  }
});

erpRouter.patch('/suppliers/:id', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = supplierPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid supplier update.' });
  const d = parsed.data;
  try {
    const updated = await prisma.supplier.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.contact !== undefined ? { contact: d.contact } : {}),
        ...(d.phone !== undefined ? { phone: d.phone || null } : {}),
        ...(d.email !== undefined ? { email: d.email || null } : {}),
        ...(d.address !== undefined ? { address: d.address || null } : {}),
        ...(d.city !== undefined ? { city: d.city || null } : {}),
        ...(d.gstin !== undefined ? { gstin: d.gstin || null } : {}),
        ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
        ...(d.paymentTerms !== undefined ? { paymentTerms: d.paymentTerms || 'Net 30' } : {}),
        ...(d.openingBalance !== undefined ? { openingBalP: toPaise(d.openingBalance) } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Supplier not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not update supplier.' });
  }
});

erpRouter.post('/suppliers/:id/restore', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  try {
    const updated = await prisma.supplier.updateMany({
      where: { id: req.params.id, businessId: req.auth.businessId, archived: true },
      data: { archived: false },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Archived supplier not found.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'RESTORE_FAILED', message: 'Could not restore supplier.' });
  }
});

// Soft-archive customer (preserves invoice history)
erpRouter.delete('/customers/:id', guardAction('customer.delete'), async (req, res) => {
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
erpRouter.delete('/suppliers/:id', guardAction('supplier.delete'), async (req, res) => {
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

// Edit product details (including active status & reorder threshold)
const productPatchSchema = z.object({
  sku: z.string().trim().min(1).max(40).optional(),
  name: z.string().trim().min(2).max(140).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  unitPrice: z.number().finite().positive().optional(),
  costPrice: z.number().finite().min(0).optional(),
  taxRate: z.number().int().min(0).max(28).optional(),
  threshold: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
  imageUrl: SAFE_IMAGE.nullable().optional(),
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
        ...(d.sku !== undefined ? { sku: d.sku } : {}),
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.unit !== undefined ? { unit: d.unit } : {}),
        ...(d.unitPrice !== undefined ? { unitPriceP: toPaise(d.unitPrice) } : {}),
        ...(d.costPrice !== undefined ? { costPriceP: toPaise(d.costPrice) } : {}),
        ...(d.taxRate !== undefined ? { taxRate: d.taxRate } : {}),
        ...(d.threshold !== undefined ? { threshold: d.threshold } : {}),
        ...(d.active !== undefined ? { active: d.active } : {}),
        ...(d.imageUrl !== undefined ? { imageUrl: d.imageUrl } : {}),
        ...(d.qrCode !== undefined ? { qrCode: d.qrCode } : {}),
      },
    });
    if (updated.count === 0) return res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found.' });
    return res.json({ ok: true });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'DUPLICATE_SKU', message: 'Another product already uses this SKU.' });
    console.error(err);
    return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not update product.' });
  }
});

// Inventory movement audit log (filterable by productId, type, from/to date, and paginated)
erpRouter.get('/inventory/movements', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const productId = req.query.productId ? String(req.query.productId) : undefined;
  const typeParam = req.query.type ? String(req.query.type).toUpperCase() : undefined;
  const { page, pageSize, skip, take, dateFilter } = parsePagingAndDates(req.query);
  const where = {
    businessId: req.auth.businessId,
    ...(productId ? { productId } : {}),
    ...(typeParam && MOVEMENT_TYPES.includes(typeParam) ? { type: typeParam } : {}),
    ...(dateFilter ? { createdAt: dateFilter } : {}),
  };
  try {
    const [total, rows] = await Promise.all([
      prisma.inventoryMovement.count({ where }),
      prisma.inventoryMovement.findMany({
        where,
        include: { product: { select: { sku: true, name: true, unit: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);
    return res.json({
      movements: rows.map((m) => ({
        id: m.id,
        productId: m.productId,
        sku: m.product.sku,
        productName: m.product.name,
        unit: m.product.unit,
        type: m.type || 'MANUAL_ADJUSTMENT',
        delta: m.delta,
        balanceAfter: m.balanceAfter,
        reason: m.reason,
        refType: m.refType,
        userId: m.userId || null,
        userName: m.userName || 'System',
        warehouseId: m.warehouseId || null,
        warehouseName: m.warehouseName || null,
        negativeOverride: Boolean(m.negativeOverride),
        createdAt: m.createdAt,
      })),
      pagination: buildPagination(total, page, pageSize),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'MOVEMENTS_FAILED', message: 'Could not load inventory movements.' });
  }
});

// ---- PAGINATED, DATE-FILTERED LIST ENDPOINTS ----
erpRouter.get('/invoices', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const { page, pageSize, skip, take, dateFilter } = parsePagingAndDates(req.query);
  const status = String(req.query.status || '').toUpperCase();
  const search = String(req.query.search || '').trim();
  const where = {
    businessId: req.auth.businessId,
    ...(dateFilter ? { date: dateFilter } : {}),
    ...(status && ['DRAFT', 'UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'].includes(status) ? { status } : {}),
    ...(search
      ? {
          OR: [
            { number: { contains: search, mode: 'insensitive' } },
            { customer: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  try {
    const [total, rows] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({ where, include: { customer: true, items: true }, orderBy: { date: 'desc' }, skip, take }),
    ]);
    return res.json({
      invoices: rows.map((inv) => ({
        id: inv.id,
        number: inv.number,
        customerId: inv.customerId,
        customerName: inv.customer?.name || 'Customer',
        date: isoDate(inv.date),
        dueDate: isoDate(inv.dueDate),
        items: (inv.items || []).map((it) => ({ productId: it.productId, productName: it.name, qty: it.qty, unitPrice: toRupees(it.unitPriceP), discount: toRupees(it.discountP || 0), taxRate: it.taxRate })),
        subtotal: toRupees(inv.subtotalP),
        discount: toRupees(inv.discountP || 0),
        tax: toRupees(inv.taxP),
        total: toRupees(inv.totalP),
        paidAmount: toRupees(inv.paidAmountP),
        status: invStatusLabel[inv.status] || 'Draft',
        isOverdue: isInvoiceOverdue(inv),
        notes: inv.notes || '',
        cancelReason: inv.cancelReason || '',
      })),
      pagination: buildPagination(total, page, pageSize),
    });
  } catch (err) {
    console.error('List invoices error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load invoices.' });
  }
});

erpRouter.get('/purchases', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const { page, pageSize, skip, take, dateFilter } = parsePagingAndDates(req.query);
  const status = String(req.query.status || '').toUpperCase();
  const search = String(req.query.search || '').trim();
  const where = {
    businessId: req.auth.businessId,
    ...(dateFilter ? { date: dateFilter } : {}),
    ...(status && ['DRAFT', 'ORDERED', 'PARTIAL', 'RECEIVED', 'CANCELLED'].includes(status) ? { status } : {}),
    ...(search
      ? {
          OR: [
            { number: { contains: search, mode: 'insensitive' } },
            { supplier: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  try {
    const [total, rows] = await Promise.all([
      prisma.purchaseOrder.count({ where }),
      prisma.purchaseOrder.findMany({ where, include: { supplier: true, items: true }, orderBy: { date: 'desc' }, skip, take }),
    ]);
    return res.json({
      purchases: rows.map((po) => ({
        id: po.id,
        number: po.number,
        supplierId: po.supplierId,
        supplierName: po.supplier?.name || 'Supplier',
        date: isoDate(po.date),
        total: toRupees(po.totalP),
        paidAmount: toRupees(po.paidAmountP),
        orderedQty: (po.items || []).reduce((s, it) => s + it.orderedQty, 0),
        receivedQty: (po.items || []).reduce((s, it) => s + it.receivedQty, 0),
        status: poStatusLabel[po.status] || 'Ordered',
        summary: po.summary || 'Purchase order',
      })),
      pagination: buildPagination(total, page, pageSize),
    });
  } catch (err) {
    console.error('List purchases error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load purchases.' });
  }
});

erpRouter.get('/payments', requireRole('OWNER', 'MANAGER', 'SALES'), async (req, res) => {
  const { page, pageSize, skip, take, dateFilter } = parsePagingAndDates(req.query);
  const type = String(req.query.type || '').toUpperCase();
  const status = String(req.query.status || '').toUpperCase();
  const search = String(req.query.search || '').trim();
  const where = {
    businessId: req.auth.businessId,
    ...(dateFilter ? { date: dateFilter } : {}),
    ...(type && ['INCOMING', 'OUTGOING'].includes(type) ? { type } : {}),
    ...(status && ['COMPLETED', 'REVERSED'].includes(status) ? { status } : {}),
    ...(search
      ? {
          OR: [
            { ref: { contains: search, mode: 'insensitive' } },
            { partyName: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  try {
    const [total, rows] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({ where, orderBy: { date: 'desc' }, skip, take }),
    ]);
    return res.json({
      payments: rows.map((p) => ({
        id: p.id,
        customerId: p.customerId || undefined,
        ref: p.ref,
        date: isoDate(p.date),
        partyName: p.partyName,
        type: payTypeLabel[p.type] || 'Incoming',
        method: p.method || 'Bank Transfer',
        amount: toRupees(p.amountP),
        allocation: p.allocation || 'Direct entry',
        status: payStatusLabel[p.status] || 'Completed',
      })),
      pagination: buildPagination(total, page, pageSize),
    });
  } catch (err) {
    console.error('List payments error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load payments.' });
  }
});

erpRouter.get('/expenses', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const { page, pageSize, skip, take, dateFilter } = parsePagingAndDates(req.query);
  const status = String(req.query.status || '').toUpperCase();
  const category = String(req.query.category || '').trim();
  const search = String(req.query.search || '').trim();
  const where = {
    businessId: req.auth.businessId,
    ...(dateFilter ? { date: dateFilter } : {}),
    ...(status && ['DRAFT', 'POSTED'].includes(status) ? { status } : {}),
    ...(category && category !== 'All' ? { category } : {}),
    ...(search
      ? {
          OR: [
            { number: { contains: search, mode: 'insensitive' } },
            { vendor: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  try {
    const [total, rows] = await Promise.all([
      prisma.expense.count({ where }),
      prisma.expense.findMany({ where, orderBy: { date: 'desc' }, skip, take }),
    ]);
    return res.json({
      expenses: rows.map((e) => ({
        id: e.id,
        number: e.number,
        date: isoDate(e.date),
        category: e.category,
        vendor: e.vendor,
        method: e.method || 'Bank Transfer',
        reference: e.reference || '',
        note: e.note || '',
        attachmentUrl: e.attachmentUrl || undefined,
        amount: toRupees(e.amountP),
        status: expStatusLabel[e.status] || 'Draft',
      })),
      pagination: buildPagination(total, page, pageSize),
    });
  } catch (err) {
    console.error('List expenses error:', err);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load expenses.' });
  }
});

// Cancel an invoice atomically & restore stock if it was already issued (never if already paid/cancelled)
erpRouter.post('/invoices/:id/cancel', guardAction('invoice.cancel'), async (req, res) => {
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
      if (inv.paidAmountP > 0) {
        throw Object.assign(new Error('This invoice has recorded payments. Reverse those payments before cancelling.'), { status: 409 });
      }
      const cancelReason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 240) : '';
      const guard = await tx.invoice.updateMany({
        where: { id: inv.id, businessId: req.auth.businessId, status: inv.status },
        data: { status: 'CANCELLED', cancelReason: cancelReason || 'Cancelled by user' },
      });
      if (guard.count === 0) throw Object.assign(new Error('Invoice was already updated.'), { status: 409 });

      if (inv.status !== 'DRAFT') {
        for (const item of inv.items) {
          await applyStockDelta(tx, {
            businessId: req.auth.businessId,
            productId: item.productId,
            delta: item.qty,
            type: 'RETURN',
            reason: `Cancelled ${inv.number}`,
            refType: 'INVOICE',
            refId: inv.id,
            user: req.auth.user,
            allowNegativeStock: Boolean(req.auth.membership.business.allowNegativeStock),
          });
        }
      }
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'CANCEL_FAILED', message: err.message || 'Could not cancel invoice.' });
  }
});

// Master data (categories / units / payment methods / expense categories / tax rates) — OWNER writes, all active roles read
const masterSchema = z.object({
  kind: z.enum(['CATEGORY', 'UNIT', 'PAYMENT_METHOD', 'EXPENSE_CATEGORY', 'TAX_RATE']),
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

erpRouter.delete('/master-data/:id', guardAction('master.delete'), async (req, res) => {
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
        const bid = req.auth.businessId;
        // Relations that Prisma does not cascade (Restrict) must be cleared before the business row.
        await tx.paymentAllocation.deleteMany({ where: { businessId: bid } });
        await tx.payment.deleteMany({ where: { businessId: bid } });
        await tx.invoiceItem.deleteMany({ where: { invoice: { businessId: bid } } });
        await tx.invoice.deleteMany({ where: { businessId: bid } });
        await tx.purchaseOrderItem.deleteMany({ where: { purchase: { businessId: bid } } });
        await tx.purchaseOrder.deleteMany({ where: { businessId: bid } });
        await tx.journalLine.deleteMany({ where: { entry: { businessId: bid } } });
        await tx.payrollSlip.deleteMany({ where: { payrollRun: { businessId: bid } } });
        await tx.bomItem.deleteMany({ where: { recipe: { businessId: bid } } });
        await tx.business.delete({ where: { id: bid } });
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

// ---- 3.9 REPORTS & CSV EXPORTS ----
const csvCell = (v) => {
  const s = String(v ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // mitigate CSV formula injection
  return `"${safe.replaceAll('"', '""')}"`;
};

function sendReport(res, kind, columns, rows, format) {
  if (format === 'csv') {
    const csv = [columns.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bizora-${kind}-report.csv"`);
    return res.send(csv);
  }
  return res.json({ report: kind, columns, rows, totalRows: rows.length });
}

erpRouter.get('/reports/:kind', requireRole('OWNER', 'MANAGER', 'SALES', 'PURCHASING'), async (req, res) => {
  const kind = String(req.params.kind || '').toLowerCase();
  const format = String(req.query.format || 'json').toLowerCase();
  const businessId = req.auth.businessId;
  const { dateFilter } = parsePagingAndDates(req.query);
  const dateWhere = dateFilter ? { date: dateFilter } : {};

  try {
    if (kind === 'sales') {
      if (req.auth.role === 'PURCHASING') return res.status(403).json({ error: 'FORBIDDEN', message: 'Not permitted.' });
      const status = String(req.query.status || '').toUpperCase();
      const customerId = req.query.customerId ? String(req.query.customerId) : undefined;
      const rowsDb = await prisma.invoice.findMany({
        where: {
          businessId,
          ...dateWhere,
          ...(customerId ? { customerId } : {}),
          ...(status && ['DRAFT', 'UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'].includes(status) ? { status } : {}),
        },
        include: { customer: true },
        orderBy: { date: 'desc' },
      });
      const cols = ['Invoice #', 'Customer', 'Date', 'Due Date', 'Status', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Balance'];
      const rows = rowsDb.map((i) => [
        i.number, i.customer?.name || 'Customer', isoDate(i.date), isoDate(i.dueDate),
        isInvoiceOverdue(i) ? 'Overdue' : invStatusLabel[i.status] || i.status,
        toRupees(i.subtotalP), toRupees(i.discountP || 0), toRupees(i.taxP), toRupees(i.totalP), toRupees(i.paidAmountP), toRupees(Math.max(0, i.totalP - i.paidAmountP)),
      ]);
      return sendReport(res, 'sales', cols, rows, format);
    }

    if (kind === 'purchases') {
      if (req.auth.role === 'SALES') return res.status(403).json({ error: 'FORBIDDEN', message: 'Not permitted.' });
      const supplierId = req.query.supplierId ? String(req.query.supplierId) : undefined;
      const rowsDb = await prisma.purchaseOrder.findMany({
        where: { businessId, ...dateWhere, ...(supplierId ? { supplierId } : {}) },
        include: { supplier: true },
        orderBy: { date: 'desc' },
      });
      const cols = ['PO #', 'Supplier', 'Supplier Ref', 'Date', 'Status', 'Total', 'Paid', 'Balance'];
      const rows = rowsDb.map((p) => [
        p.number, p.supplier?.name || 'Supplier', p.supplierRef || '', isoDate(p.date),
        poStatusLabel[p.status] || p.status, toRupees(p.totalP), toRupees(p.paidAmountP), toRupees(Math.max(0, p.totalP - p.paidAmountP)),
      ]);
      return sendReport(res, 'purchases', cols, rows, format);
    }

    if (kind === 'inventory') {
      const status = String(req.query.status || 'all').toLowerCase();
      const rowsDb = await prisma.product.findMany({ where: { businessId, active: true }, orderBy: { name: 'asc' } });
      const filtered = rowsDb.filter((p) => {
        if (status === 'low') return p.stock > 0 && p.stock <= p.threshold;
        if (status === 'out') return p.stock <= 0;
        return true;
      });
      const cols = ['SKU', 'Product', 'Category', 'Unit', 'Stock On Hand', 'Reorder Threshold', 'Status', 'Cost Price', 'Selling Price', 'Stock Value'];
      const rows = filtered.map((p) => [
        p.sku, p.name, p.category, p.unit, p.stock, p.threshold,
        p.stock <= 0 ? 'Out of stock' : p.stock <= p.threshold ? 'Low stock' : 'In stock',
        toRupees(p.costPriceP), toRupees(p.unitPriceP), toRupees(Math.max(0, p.stock) * p.costPriceP),
      ]);
      return sendReport(res, 'inventory', cols, rows, format);
    }

    if (kind === 'receivables') {
      if (req.auth.role === 'PURCHASING') return res.status(403).json({ error: 'FORBIDDEN', message: 'Not permitted.' });
      const [customers, invoices, payments] = await Promise.all([
        prisma.customer.findMany({ where: { businessId, archived: false }, orderBy: { name: 'asc' } }),
        prisma.invoice.findMany({ where: { businessId } }),
        prisma.payment.findMany({ where: { businessId, type: 'INCOMING' } }),
      ]);
      const cols = ['Customer', 'Contact', 'Phone', 'Opening Balance', 'Total Billed', 'Total Received', 'Outstanding Balance'];
      const rows = customers
        .map((c) => computeCustomerSummary(c, invoices.filter((i) => i.customerId === c.id), payments.filter((p) => p.customerId === c.id || (!p.customerId && p.partyName === c.name))))
        .map((c) => [c.name, c.contact, c.phone, c.openingBalance, c.totalBilled, c.totalReceived, c.outstandingBalance]);
      return sendReport(res, 'receivables', cols, rows, format);
    }

    if (kind === 'payables') {
      if (req.auth.role === 'SALES') return res.status(403).json({ error: 'FORBIDDEN', message: 'Not permitted.' });
      const [suppliers, purchases, payments] = await Promise.all([
        prisma.supplier.findMany({ where: { businessId, archived: false }, orderBy: { name: 'asc' } }),
        prisma.purchaseOrder.findMany({ where: { businessId } }),
        prisma.payment.findMany({ where: { businessId, type: 'OUTGOING' } }),
      ]);
      const cols = ['Supplier', 'Contact', 'Phone', 'Opening Balance', 'Total Purchased', 'Total Paid', 'Payable Balance'];
      const rows = suppliers
        .map((s) => computeSupplierSummary(s, purchases.filter((p) => p.supplierId === s.id), payments.filter((p) => p.supplierId === s.id || (!p.supplierId && p.partyName === s.name))))
        .map((s) => [s.name, s.contact, s.phone, s.openingBalance, s.totalPurchased, s.totalPaid, s.payableBalance]);
      return sendReport(res, 'payables', cols, rows, format);
    }

    if (kind === 'expenses') {
      if (req.auth.role === 'SALES') return res.status(403).json({ error: 'FORBIDDEN', message: 'Not permitted.' });
      const category = req.query.category && req.query.category !== 'All' ? String(req.query.category) : undefined;
      const rowsDb = await prisma.expense.findMany({
        where: { businessId, ...dateWhere, ...(category ? { category } : {}) },
        orderBy: { date: 'desc' },
      });
      const cols = ['Voucher #', 'Date', 'Category', 'Vendor', 'Method', 'Reference', 'Status', 'Amount'];
      const rows = rowsDb.map((e) => [
        e.number, isoDate(e.date), e.category, e.vendor, e.method || 'Bank Transfer', e.reference || '',
        expStatusLabel[e.status] || e.status, toRupees(e.amountP),
      ]);
      return sendReport(res, 'expenses', cols, rows, format);
    }

    if (kind === 'payments') {
      const type = String(req.query.type || '').toUpperCase();
      const rowsDb = await prisma.payment.findMany({
        where: { businessId, ...dateWhere, ...(type === 'INCOMING' || type === 'OUTGOING' ? { type } : {}) },
        orderBy: { date: 'desc' },
      });
      const cols = ['Ref', 'Date', 'Party', 'Direction', 'Method', 'Allocation', 'Reference', 'Status', 'Amount'];
      const rows = rowsDb.map((p) => [
        p.ref, isoDate(p.date), p.partyName, payTypeLabel[p.type] || p.type, p.method, p.allocation || '', p.reference || '',
        payStatusLabel[p.status] || p.status, toRupees(p.amountP),
      ]);
      return sendReport(res, 'payments', cols, rows, format);
    }

    return res.status(400).json({ error: 'INVALID_REPORT', message: 'Unknown report type.' });
  } catch (err) {
    console.error('Report error:', err);
    return res.status(500).json({ error: 'REPORT_FAILED', message: 'Could not generate report.' });
  }
});
