import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toPaise,
  toRupees,
  isoDate,
  isInvoiceOverdue,
  priceInvoiceLines,
  stockAfterMovement,
  stockStatus,
  computeCustomerBalances,
  computeSupplierBalances,
  remainingP,
} from '../src/lib/calculations.js';

const products = new Map([
  ['A', { id: 'A', name: 'Widget', unitPriceP: 10000, taxRate: 18 }],
  ['B', { id: 'B', name: 'Gadget', unitPriceP: 5000, taxRate: 18 }],
]);

test('money conversion uses integer paise without float drift', () => {
  assert.equal(toPaise(0.29), 29);
  assert.equal(toPaise(0.1 + 0.2), 30);
  assert.equal(toRupees(2950), 29.5);
  assert.equal(toPaise(undefined), 0);
});

test('isoDate returns empty string for a missing date instead of an invented one', () => {
  assert.equal(isoDate(null), '');
  assert.equal(isoDate('2026-03-05T10:00:00Z'), '2026-03-05');
});

test('invoice totals: line discount and tax, approved example', () => {
  // A: 2 x 100.00 at 18% => tax 36.00
  // B: 1 x 50.00, line discount 10.00 => net 40.00, tax 7.20
  const r = priceInvoiceLines(
    [
      { productId: 'A', qty: 2 },
      { productId: 'B', qty: 1, discount: 10 },
    ],
    products,
    0
  );
  assert.equal(r.subtotalP, 25000);
  assert.equal(r.discountP, 1000);
  assert.equal(r.taxP, 4320);
  assert.equal(r.totalP, 28320);
});

test('invoice-level discount reduces tax proportionally', () => {
  const r = priceInvoiceLines(
    [
      { productId: 'A', qty: 2 },
      { productId: 'B', qty: 1, discount: 10 },
    ],
    products,
    100
  );
  // Extra discount 100.00 of the 240.00 discountable base; tax 43.20 scaled to 25.20.
  assert.equal(r.discountP, 11000);
  assert.equal(r.taxP, 2520);
  assert.equal(r.totalP, 16520);
});

test('line discount cannot exceed gross and total never goes negative', () => {
  const r = priceInvoiceLines([{ productId: 'B', qty: 1, discount: 999 }], products, 0);
  assert.equal(r.discountP, 5000);
  assert.equal(r.totalP, 0);
});

test('custom unit price and tax override product defaults', () => {
  const r = priceInvoiceLines([{ productId: 'A', qty: 1, unitPrice: 80, taxRate: 5 }], products, 0);
  assert.equal(r.resolved[0].unitPriceP, 8000);
  assert.equal(r.taxP, 400);
});

test('unknown product in an invoice line is rejected with 404', () => {
  assert.throws(() => priceInvoiceLines([{ productId: 'ZZ', qty: 1 }], products, 0), { status: 404 });
});

test('stock cannot go negative unless the business allows it', () => {
  assert.deepEqual(stockAfterMovement(5, -5, false), { ok: true, next: 0 });
  assert.equal(stockAfterMovement(3, -5, false).ok, false);
  assert.deepEqual(stockAfterMovement(3, -5, true), { ok: true, next: -2 });
  assert.deepEqual(stockAfterMovement(3, 4, false), { ok: true, next: 7 });
});

test('low and out of stock flags at threshold boundaries', () => {
  assert.equal(stockStatus(0, 5), 'out');
  assert.equal(stockStatus(-2, 5), 'out');
  assert.equal(stockStatus(1, 5), 'low');
  assert.equal(stockStatus(5, 5), 'low');
  assert.equal(stockStatus(6, 5), 'in');
});

test('customer outstanding ignores drafts, cancelled invoices and reversed receipts', () => {
  const customer = { openingBalP: 0 };
  const invoices = [
    { status: 'UNPAID', totalP: 100000 },
    { status: 'DRAFT', totalP: 50000 },
    { status: 'CANCELLED', totalP: 70000 },
  ];
  const payments = [
    { type: 'INCOMING', status: 'COMPLETED', amountP: 40000 },
    { type: 'INCOMING', status: 'REVERSED', amountP: 99999 },
  ];
  const b = computeCustomerBalances(customer, invoices, payments);
  assert.equal(b.totalBilledP, 100000);
  assert.equal(b.totalReceivedP, 40000);
  assert.equal(b.outstandingP, 60000);
});

test('supplier payable includes opening balance and excludes reversed payments', () => {
  const supplier = { openingBalP: 10000 };
  const purchases = [
    { status: 'RECEIVED', totalP: 30000 },
    { status: 'CANCELLED', totalP: 90000 },
  ];
  const payments = [
    { type: 'OUTGOING', status: 'COMPLETED', amountP: 15000 },
    { type: 'OUTGOING', status: 'REVERSED', amountP: 5000 },
  ];
  const b = computeSupplierBalances(supplier, purchases, payments);
  assert.equal(b.payableP, 25000);
});

test('remaining balance never goes below zero', () => {
  assert.equal(remainingP({ totalP: 1000, paidAmountP: 400 }), 600);
  assert.equal(remainingP({ totalP: 1000, paidAmountP: 1200 }), 0);
});

test('overdue only for unpaid or partial invoices past due date', () => {
  const today = new Date('2026-06-10T00:00:00Z');
  assert.equal(isInvoiceOverdue({ status: 'UNPAID', dueDate: '2026-06-09T00:00:00Z' }, today), true);
  assert.equal(isInvoiceOverdue({ status: 'PARTIAL', dueDate: '2026-06-01T00:00:00Z' }, today), true);
  assert.equal(isInvoiceOverdue({ status: 'UNPAID', dueDate: '2026-06-10T00:00:00Z' }, today), false);
  assert.equal(isInvoiceOverdue({ status: 'PAID', dueDate: '2026-06-01T00:00:00Z' }, today), false);
  assert.equal(isInvoiceOverdue({ status: 'UNPAID', dueDate: null }, today), false);
});
