// Integration tests against a real PostgreSQL database.
// Runs only when TEST_DATABASE_URL is set (use a dedicated test database, never production).
//   TEST_DATABASE_URL=postgresql://... npm test
// Firebase auth is replaced with a fixed OWNER identity; everything else (routes, Prisma, transactions) is real.
import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = !TEST_DB ? 'set TEST_DATABASE_URL to run integration tests' : false;

let server;
let base;
let prisma;
let biz;
let customer;
let product;
let supplier;
const OWNER = { id: 'test-owner', name: 'Test Owner', email: 'owner@test.local' };

async function call(method, path, body, headers = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

before(async () => {
  if (skip) return;
  process.env.DATABASE_URL = TEST_DB;

  const fakeAuth = (req, _res, next) => {
    req.auth = {
      businessId: biz.id,
      role: 'OWNER',
      user: OWNER,
      membership: { role: 'OWNER', status: 'ACTIVE', business: biz },
      memberships: [],
    };
    next();
  };
  mock.module(new URL('../src/middleware/auth.js', import.meta.url).href, { namedExports: { requireFirebaseAuth: fakeAuth } });
  mock.module(new URL('../src/lib/firebaseAdmin.js', import.meta.url).href, { namedExports: { firebaseAuth: null, isFirebaseAdminConfigured: false } });

  const { prisma: db } = await import('../src/lib/prisma.js');
  prisma = db;
  const { erpRouter } = await import('../src/routes/erpRoutes.js');

  biz = await prisma.business.create({ data: { name: `Integration ${Date.now()}`, invoicePrefix: 'INV-IT', poPrefix: 'PO-IT' } });
  customer = await prisma.customer.create({ data: { businessId: biz.id, name: 'Test Customer', contact: 'Ravi' } });
  supplier = await prisma.supplier.create({ data: { businessId: biz.id, name: 'Test Supplier', contact: 'Asha' } });
  product = await prisma.product.create({
    data: { businessId: biz.id, sku: 'SKU-1', name: 'Widget', category: 'General', unitPriceP: 10000, costPriceP: 6000, taxRate: 18, stock: 10, threshold: 5 },
  });

  const app = express();
  app.use(express.json());
  app.use('/api', erpRouter);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (skip) return;
  server?.close();
  if (biz) {
    // Products are referenced by order and invoice lines with RESTRICT, so remove those lines first.
    await prisma.purchaseOrderItem.deleteMany({ where: { purchase: { businessId: biz.id } } }).catch(() => {});
    await prisma.invoiceItem.deleteMany({ where: { invoice: { businessId: biz.id } } }).catch(() => {});
    await prisma.business.delete({ where: { id: biz.id } }).catch(() => {});
  }
  await prisma?.$disconnect();
});

const stockOf = async () => (await prisma.product.findUnique({ where: { id: product.id } })).stock;

test('issuing an invoice deducts stock once, cancelling restores it', { skip }, async () => {
  const before = await stockOf();
  const created = await call('POST', '/invoices', { customerId: customer.id, items: [{ productId: product.id, qty: 2 }], status: 'Unpaid' });
  assert.equal(created.status, 201);
  assert.equal(await stockOf(), before - 2);

  // Issuing a non-draft invoice again must be refused and must not deduct again.
  const again = await call('POST', `/invoices/${created.data.id}/issue`, {});
  assert.equal(again.status, 409);
  assert.equal(await stockOf(), before - 2);

  const cancelled = await call('POST', `/invoices/${created.data.id}/cancel`, { reason: 'test' });
  assert.equal(cancelled.status, 200);
  assert.equal(await stockOf(), before);
});

test('cancelling an invoice that has payments is refused', { skip }, async () => {
  const inv = await call('POST', '/invoices', { customerId: customer.id, items: [{ productId: product.id, qty: 1 }], status: 'Unpaid' });
  const pay = await call('POST', '/payments', { customerId: customer.id, partyName: 'Test Customer', type: 'Incoming', method: 'Cash', amount: 100, invoiceId: inv.data.id });
  assert.equal(pay.status, 201);
  const cancel = await call('POST', `/invoices/${inv.data.id}/cancel`, { reason: 'test' });
  assert.equal(cancel.status, 409);
});

test('payments over the outstanding balance are refused', { skip }, async () => {
  const inv = await call('POST', '/invoices', { customerId: customer.id, items: [{ productId: product.id, qty: 1 }], status: 'Unpaid' });
  const over = await call('POST', '/payments', { partyName: 'Test Customer', type: 'Incoming', method: 'Cash', amount: 999999, invoiceId: inv.data.id });
  assert.equal(over.status, 409);
});

test('payment methods must come from the business list', { skip }, async () => {
  const bad = await call('POST', '/payments', { partyName: 'Test Customer', type: 'Incoming', method: 'Bitcoin', amount: 10 });
  assert.equal(bad.status, 400);
});

test('a purchase order must name a real product and receiving raises stock', { skip }, async () => {
  const noProduct = await call('POST', '/purchases', { supplierId: supplier.id, orderedQty: 3, total: 300 });
  assert.equal(noProduct.status, 400);

  const po = await call('POST', '/purchases', { supplierId: supplier.id, productId: product.id, orderedQty: 3, total: 300, status: 'Ordered' });
  assert.equal(po.status, 201);
  const before = await stockOf();
  const received = await call('POST', `/purchases/${po.data.id}/receive`, { mode: 'full' });
  assert.equal(received.status, 200);
  assert.equal(await stockOf(), before + 3);
});

test('concurrent invoice creation never produces duplicate numbers', { skip }, async () => {
  const results = await Promise.all(
    Array.from({ length: 5 }, () => call('POST', '/invoices', { customerId: customer.id, items: [{ productId: product.id, qty: 1 }], status: 'Draft' }))
  );
  const numbers = results.map((r) => {
    assert.equal(r.status, 201);
    return r.data.number;
  });
  assert.equal(new Set(numbers).size, numbers.length);
});
