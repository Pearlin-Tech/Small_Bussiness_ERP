// Turns live records into short factual passages. All arithmetic happens here, in paise, so the model only words the result.
// Every query is limited to one business, and the gate has already removed topics the role may not see.
import { prisma } from '../prisma.js';
import { computeCustomerBalances, computeSupplierBalances, isInvoiceOverdue, isoDate, remainingP } from '../calculations.js';
import { tokenize } from './textSearch.js';

const inr = (p) => `₹${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const LIVE = { notIn: ['DRAFT', 'CANCELLED'] };
const within = (period) => ({ gte: period.from, lt: period.to });
const top = (rows, n = 8) => rows.slice(0, n);
const doc = (id, title, module, lines) => ({ id: `live:${id}`, title, module, kind: 'live', text: lines.filter(Boolean).join('\n') });
const total = (rows, f) => rows.reduce((s, r) => s + f(r), 0);
const tally = (rows, key, f) => {
  const m = new Map();
  for (const r of rows) m.set(key(r), (m.get(key(r)) || 0) + f(r));
  return [...m].sort((a, b) => b[1] - a[1]);
};

const customersWithBalances = async (businessId) => {
  const [customers, invoices, payments] = await Promise.all([
    prisma.customer.findMany({ where: { businessId, archived: false } }),
    prisma.invoice.findMany({ where: { businessId, status: LIVE }, select: { customerId: true, status: true, totalP: true, paidAmountP: true, dueDate: true, number: true } }),
    prisma.payment.findMany({ where: { businessId, type: 'INCOMING' }, select: { customerId: true, partyName: true, type: true, status: true, amountP: true } }),
  ]);
  return customers.map((c) => {
    const inv = invoices.filter((i) => i.customerId === c.id);
    const pay = payments.filter((p) => p.customerId === c.id || (!p.customerId && p.partyName === c.name));
    return { c, invoices: inv, ...computeCustomerBalances(c, inv, pay) };
  });
};
const suppliersWithBalances = async (businessId) => {
  const [suppliers, purchases, payments] = await Promise.all([
    prisma.supplier.findMany({ where: { businessId, archived: false } }),
    prisma.purchaseOrder.findMany({ where: { businessId, status: LIVE }, select: { supplierId: true, status: true, totalP: true } }),
    prisma.payment.findMany({ where: { businessId, type: 'OUTGOING' }, select: { supplierId: true, partyName: true, type: true, status: true, amountP: true } }),
  ]);
  return suppliers.map((s) => ({
    s, ...computeSupplierBalances(s, purchases.filter((p) => p.supplierId === s.id), payments.filter((p) => p.supplierId === s.id || (!p.supplierId && p.partyName === s.name))),
  }));
};
const soldItems = (businessId, period) =>
  prisma.invoiceItem.findMany({ where: { invoice: { businessId, status: LIVE, date: within(period) } }, include: { product: { select: { costPriceP: true, unit: true } } } });

const RETRIEVERS = {
  async sales({ businessId, period }) {
    const rows = await prisma.invoice.findMany({ where: { businessId, status: LIVE, date: within(period) }, include: { customer: { select: { name: true } } } });
    const billed = total(rows, (r) => r.totalP);
    return doc('sales', `Sales, ${period.label}`, 'invoices', [
      `Period: ${period.label}. Issued invoices only; drafts and cancelled invoices are left out.`,
      `Invoices issued: ${rows.length}. Total billed including tax: ${inr(billed)}. Tax: ${inr(total(rows, (r) => r.taxP))}. Paid so far on these invoices: ${inr(total(rows, (r) => r.paidAmountP))}. Still due on them: ${inr(total(rows, remainingP))}.`,
      rows.length ? `Average invoice: ${inr(Math.round(billed / rows.length))}.` : 'There were no issued invoices in this period.',
      rows.length ? `By customer: ${top(tally(rows, (r) => r.customer.name, (r) => r.totalP)).map(([n, v]) => `${n} ${inr(v)}`).join('; ')}.` : '',
    ]);
  },
  async receivables({ businessId }) {
    const [open, balances] = await Promise.all([
      prisma.invoice.findMany({ where: { businessId, status: { in: ['UNPAID', 'PARTIAL'] } }, include: { customer: { select: { name: true } } }, orderBy: { dueDate: 'asc' } }),
      customersWithBalances(businessId),
    ]);
    const overdue = open.filter((i) => isInvoiceOverdue(i));
    const due = balances.filter((b) => b.outstandingP > 0).sort((a, b) => b.outstandingP - a.outstandingP);
    return doc('receivables', 'Customer dues as of today', 'customers', [
      `Total customers owe, including opening balances: ${inr(total(due, (d) => d.outstandingP))} across ${due.length} ${due.length === 1 ? 'customer' : 'customers'}.`,
      due.length ? `Largest balances: ${top(due).map((d) => `${d.c.name} ${inr(d.outstandingP)}`).join('; ')}.` : '',
      `Open invoices: ${open.length}. Overdue invoices: ${overdue.length}, worth ${inr(total(overdue, remainingP))}.`,
      ...top(overdue, 10).map((i) => `Overdue: ${i.number}, ${i.customer.name}, ${inr(remainingP(i))} due since ${isoDate(i.dueDate)}.`),
    ]);
  },
  async payables({ businessId }) {
    const due = (await suppliersWithBalances(businessId)).filter((b) => b.payableP > 0).sort((a, b) => b.payableP - a.payableP);
    return doc('payables', 'Supplier dues as of today', 'suppliers', [
      `Total owed to suppliers, including opening balances: ${inr(total(due, (d) => d.payableP))} across ${due.length} ${due.length === 1 ? 'supplier' : 'suppliers'}.`,
      due.length ? `By supplier: ${top(due, 10).map((d) => `${d.s.name} ${inr(d.payableP)}`).join('; ')}.` : '',
    ]);
  },
  async stock({ businessId, role }) {
    const items = await prisma.product.findMany({ where: { businessId, active: true }, orderBy: { stock: 'asc' } });
    const out = items.filter((p) => p.stock <= 0);
    const low = items.filter((p) => p.stock > 0 && p.stock <= p.threshold);
    return doc('stock', 'Stock as of today', 'inventory', [
      `Active products: ${items.length}. Out of stock: ${out.length}. Low stock: ${low.length}.`,
      role !== 'SALES' ? `Stock value at cost price: ${inr(total(items, (p) => Math.max(0, p.stock) * p.costPriceP))}.` : '',
      out.length ? `Out of stock: ${top(out, 15).map((p) => `${p.name} (${p.sku})`).join('; ')}.` : '',
      low.length ? `Low stock: ${top(low, 15).map((p) => `${p.name} (${p.sku}) ${p.stock} ${p.unit} left, reorder level ${p.threshold}`).join('; ')}.` : '',
    ]);
  },
  async products({ businessId, period }) {
    const items = await soldItems(businessId, period);
    const value = tally(items, (i) => i.name, (i) => Math.max(0, i.qty * i.unitPriceP - i.discountP));
    const qty = new Map(tally(items, (i) => i.name, (i) => i.qty));
    return doc('products', `Product sales, ${period.label}`, 'products', [
      `Period: ${period.label}. Values are before tax and before any invoice-level discount.`,
      value.length ? `Ranked by value: ${top(value, 10).map(([n, v]) => `${n}: ${qty.get(n)} sold, ${inr(v)}`).join('; ')}.` : 'Nothing was sold in this period.',
    ]);
  },
  async customers({ businessId, period }) {
    const [count, added, rows] = await Promise.all([
      prisma.customer.count({ where: { businessId, archived: false } }),
      prisma.customer.count({ where: { businessId, createdAt: within(period) } }),
      prisma.invoice.findMany({ where: { businessId, status: LIVE, date: within(period) }, include: { customer: { select: { name: true } } } }),
    ]);
    return doc('customers', `Customers, ${period.label}`, 'customers', [
      `Active customers: ${count}. Added in ${period.label}: ${added}.`,
      rows.length ? `Top customers by billing in ${period.label}: ${top(tally(rows, (r) => r.customer.name, (r) => r.totalP)).map(([n, v]) => `${n} ${inr(v)}`).join('; ')}.` : `No customer was billed in ${period.label}.`,
    ]);
  },
  async purchases({ businessId, period }) {
    const [open, rows] = await Promise.all([
      prisma.purchaseOrder.findMany({ where: { businessId, status: { in: ['ORDERED', 'PARTIAL'] } }, include: { supplier: { select: { name: true } }, items: true }, orderBy: { date: 'asc' } }),
      prisma.purchaseOrder.findMany({ where: { businessId, status: LIVE, date: within(period) } }),
    ]);
    return doc('purchases', 'Purchase orders', 'purchases', [
      `Purchase orders placed in ${period.label}: ${rows.length}, worth ${inr(total(rows, (r) => r.totalP))}.`,
      `Orders still waiting for goods: ${open.length}.`,
      ...top(open, 10).map((p) => `Open: ${p.number}, ${p.supplier.name}, ordered ${isoDate(p.date)}, received ${total(p.items, (i) => i.receivedQty)} of ${total(p.items, (i) => i.orderedQty)}, value ${inr(p.totalP)}.`),
    ]);
  },
  async expenses({ businessId, period }) {
    const rows = await prisma.expense.findMany({ where: { businessId, status: 'POSTED', date: within(period) }, orderBy: { amountP: 'desc' } });
    return doc('expenses', `Expenses, ${period.label}`, 'expenses', [
      `Period: ${period.label}. Posted expenses: ${rows.length}, total ${inr(total(rows, (r) => r.amountP))}.`,
      rows.length ? `By category: ${tally(rows, (r) => r.category, (r) => r.amountP).map(([n, v]) => `${n} ${inr(v)}`).join('; ')}.` : '',
      rows.length ? `Largest: ${top(rows, 5).map((r) => `${r.vendor} (${r.category}) ${inr(r.amountP)} on ${isoDate(r.date)}`).join('; ')}.` : '',
    ]);
  },
  async profit({ businessId, period }) {
    const [invoices, items, expenses] = await Promise.all([
      prisma.invoice.findMany({ where: { businessId, status: LIVE, date: within(period) }, select: { subtotalP: true, discountP: true } }),
      soldItems(businessId, period),
      prisma.expense.findMany({ where: { businessId, status: 'POSTED', date: within(period) }, select: { amountP: true } }),
    ]);
    const net = total(invoices, (i) => i.subtotalP - i.discountP);
    const cost = total(items, (i) => i.qty * i.product.costPriceP);
    const spent = total(expenses, (e) => e.amountP);
    return doc('profit', `Profit estimate, ${period.label}`, 'accounting', [
      `Period: ${period.label}. This is an estimate: it uses each product's current cost price, not the cost on the day of sale.`,
      `Sales before tax: ${inr(net)}. Cost of goods sold: ${inr(cost)}. Gross profit: ${inr(net - cost)}. Expenses: ${inr(spent)}. Estimated net profit: ${inr(net - cost - spent)}.`,
    ]);
  },
  async payroll({ businessId }) {
    const [employees, runs] = await Promise.all([
      prisma.employee.count({ where: { businessId, active: true } }),
      prisma.payrollRun.findMany({ where: { businessId }, orderBy: { month: 'desc' }, take: 3 }),
    ]);
    // Totals only: individual salaries are not placed in the assistant's context.
    return doc('payroll', 'Payroll summary', 'payroll', [
      `Active employees: ${employees}.`,
      ...runs.map((r) => `Payroll ${r.month} (${r.status.toLowerCase()}): gross ${inr(r.totalGrossP)}, deductions ${inr(r.totalDeductP)}, net ${inr(r.totalNetP)}.`),
      runs.length ? '' : 'No payroll has been run yet.',
    ]);
  },
};

/** Finds a customer or supplier named in the question. Requires a distinctive word of the name, not just "Traders". */
const GENERIC = new Set(['trader', 'enterprise', 'store', 'company', 'industry', 'pvt', 'ltd', 'limited', 'private', 'co', 'and', 'sons', 'son', 'works', 'work', 'india', 'customer', 'supplier', 'test', 'new', 'shop', 'agency', 'service', 'hub']);
export function matchParty(query, parties) {
  const words = new Set(tokenize(query));
  return parties
    .map((p) => {
      const name = tokenize(p.name);
      const distinctive = name.filter((t) => !GENERIC.has(t) && t.length > 2);
      const hits = name.filter((t) => words.has(t)).length;
      return { p, ok: distinctive.length > 0 && distinctive.some((t) => words.has(t)) && hits / name.length >= 0.5, hits };
    })
    .filter((x) => x.ok)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 2)
    .map((x) => x.p);
}

async function partyDocs({ businessId, role, query }) {
  const out = [];
  if (role !== 'PURCHASING') {
    const names = await prisma.customer.findMany({ where: { businessId, archived: false }, select: { id: true, name: true } });
    const hits = matchParty(query, names);
    if (hits.length) {
      const all = await customersWithBalances(businessId);
      for (const h of hits) {
        const b = all.find((x) => x.c.id === h.id);
        const open = b.invoices.filter((i) => remainingP(i) > 0);
        out.push(doc(`customer:${h.id}`, `Customer: ${h.name}`, 'customers', [
          `${h.name}. Contact: ${b.c.contact || 'not recorded'}. Phone: ${b.c.phone || 'not recorded'}. City: ${b.c.city || 'not recorded'}.`,
          `Billed in total: ${inr(b.totalBilledP)}. Received: ${inr(b.totalReceivedP)}. Opening balance: ${inr(b.openingBalP)}. Owes now: ${inr(b.outstandingP)}. Credit limit: ${inr(b.c.creditLimitP)}.`,
          open.length ? `Open invoices: ${top(open).map((i) => `${i.number} ${inr(remainingP(i))} due ${isoDate(i.dueDate)}${isInvoiceOverdue(i) ? ' (overdue)' : ''}`).join('; ')}.` : 'No open invoices.',
        ]));
      }
    }
  }
  const products = await prisma.product.findMany({ where: { businessId, active: true } });
  for (const p of matchParty(query, products)) {
    out.push(doc(`product:${p.id}`, `Product: ${p.name}`, 'products', [
      `${p.name} (${p.sku}). In stock: ${p.stock} ${p.unit}. Reorder level: ${p.threshold}. Status: ${p.stock <= 0 ? 'out of stock' : p.stock <= p.threshold ? 'low stock' : 'in stock'}.`,
      `Selling price before tax: ${inr(p.unitPriceP)}. Tax: ${p.taxRate}%.${role === 'SALES' ? '' : ` Cost price: ${inr(p.costPriceP)}.`}`,
    ]));
  }
  if (role !== 'SALES') {
    const names = await prisma.supplier.findMany({ where: { businessId, archived: false }, select: { id: true, name: true } });
    const hits = matchParty(query, names);
    if (hits.length) {
      const all = await suppliersWithBalances(businessId);
      for (const h of hits) {
        const b = all.find((x) => x.s.id === h.id);
        out.push(doc(`supplier:${h.id}`, `Supplier: ${h.name}`, 'suppliers', [
          `${h.name}. Contact: ${b.s.contact || 'not recorded'}. Phone: ${b.s.phone || 'not recorded'}. Terms: ${b.s.paymentTerms}.`,
          `Purchased in total: ${inr(b.totalPurchasedP)}. Paid: ${inr(b.totalPaidP)}. We owe now: ${inr(b.payableP)}.`,
        ]));
      }
    }
  }
  return out;
}

async function numberDoc({ businessId, role, number }) {
  if (role !== 'PURCHASING') {
    const i = await prisma.invoice.findFirst({ where: { businessId, number }, include: { customer: true, items: true } });
    if (i) {
      return doc(`invoice:${i.id}`, `Invoice ${i.number}`, 'invoices', [
        `${i.number} for ${i.customer.name}, dated ${isoDate(i.date)}, due ${isoDate(i.dueDate)}. Status: ${i.status.toLowerCase()}${isInvoiceOverdue(i) ? ', overdue' : ''}.`,
        `Total ${inr(i.totalP)} including tax ${inr(i.taxP)}. Paid ${inr(i.paidAmountP)}. Balance ${inr(remainingP(i))}.`,
        `Items: ${i.items.map((x) => `${x.name} × ${x.qty} at ${inr(x.unitPriceP)}`).join('; ')}.`,
      ]);
    }
  }
  if (role !== 'SALES') {
    const p = await prisma.purchaseOrder.findFirst({ where: { businessId, number }, include: { supplier: true, items: { include: { product: true } } } });
    if (p) {
      return doc(`purchase:${p.id}`, `Purchase order ${p.number}`, 'purchases', [
        `${p.number} from ${p.supplier.name}, dated ${isoDate(p.date)}. Status: ${p.status.toLowerCase()}. Total ${inr(p.totalP)}, paid ${inr(p.paidAmountP)}.`,
        `Items: ${p.items.map((x) => `${x.product.name}: received ${x.receivedQty} of ${x.orderedQty}`).join('; ')}.`,
      ]);
    }
  }
  return null;
}

export async function retrieveLive({ businessId, role, topics, query, invoiceNo, period, guide }) {
  const [byNumber, parties, ...byTopic] = await Promise.all([
    invoiceNo ? numberDoc({ businessId, role, number: invoiceNo }) : null,
    guide ? [] : partyDocs({ businessId, role, query }),
    ...topics.map((t) => RETRIEVERS[t]({ businessId, role, period })),
  ]);
  // A named customer, supplier or product answers the question itself; the full list would only distract.
  const named = (kind) => parties.some((d) => d.id.startsWith(`live:${kind}:`));
  const narrowed = byTopic.filter((d) => !(named('customer') && ['live:receivables', 'live:customers', 'live:sales'].includes(d.id)) && !(named('supplier') && d.id === 'live:payables') && !(named('product') && d.id === 'live:stock'));
  return [byNumber, ...parties, ...narrowed].filter(Boolean);
}
