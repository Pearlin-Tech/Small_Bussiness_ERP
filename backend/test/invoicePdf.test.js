import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderInvoicePdf } from '../src/lib/invoicePdf.js';

test('renders a PDF buffer for a sample invoice', async () => {
  const buf = await renderInvoicePdf({
    business: { name: 'Test Traders', taxLabel: 'GST', invoiceFooter: 'Thank you' },
    invoice: {
      number: 'INV-26-0001', status: 'UNPAID', date: new Date(), dueDate: new Date(),
      subtotalP: 25000, discountP: 1000, taxP: 4320, totalP: 28320, paidAmountP: 0,
      items: [{ name: 'Widget', qty: 2, unitPriceP: 10000, discountP: 0, taxRate: 18 }],
    },
    customer: { name: 'Acme' },
  });
  assert.ok(Buffer.isBuffer(buf));
  assert.equal(buf.slice(0, 5).toString(), '%PDF-');
  assert.ok(buf.length > 500);
});
