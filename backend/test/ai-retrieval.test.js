// Retrieval quality: each question should bring back the article that answers it near the top.
// Measured as recall at 3 across the cases below. Add a case whenever a real question is missed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retrieve, helpIndex } from '../src/lib/ai/retrieval.js';

const CASES = [
  ['how do I make an invoice for a customer', 'invoice-create'],
  ['how do I print the bill as pdf', 'invoice-pdf'],
  ['can I cancel an invoice I made by mistake', 'invoice-cancel'],
  ['how do I delete a draft bill', 'invoice-delete'],
  ['how to record payment received from a customer', 'payment-record'],
  ['I want to undo a wrong payment', 'payment-reverse'],
  ['who owes us money right now', 'receivables'],
  ['which customers have overdue udhaar', 'receivables'],
  ['how much do we owe suppliers', 'payables'],
  ['what is running low on stock', 'stock-levels'],
  ['which products are out of stock', 'stock-levels'],
  ['how do I correct the stock count', 'stock-adjust'],
  ['how do I create a purchase order to buy goods', 'purchase-order'],
  ['goods arrived from supplier how do I receive them', 'goods-receive'],
  ['how do I add a new customer', 'customers'],
  ['can I archive a supplier', 'suppliers'],
  ['how do I record an expense like rent', 'expenses'],
  ['how do I invite a staff member', 'team'],
  ['what can the sales role see', 'roles'],
  ['who can delete records in the app', 'permissions'],
  ['someone asked me for a confirmation code to delete', 'confirmation-code'],
  ['how do I connect razorpay', 'setup-centre'],
  ['how do I import products from excel', 'import-csv'],
  ['how do GST returns and e-way bill work', 'gst'],
  ['how do I scan a barcode at the counter', 'scanner'],
  ['connect a receipt printer', 'devices'],
  ['how do I run payroll', 'payroll'],
  ['where do I see the trial balance', 'accounting'],
  ['how do I send a campaign to customers', 'campaign'],
  ['I forgot my password', 'sign-in'],
  ['can I use the app on my phone without internet', 'offline'],
  ['how are invoice numbers made', 'settings-numbering'],
  ['how do I change the business address on invoices', 'settings-profile'],
  ['can I move stock between godowns', 'warehouses'],
  ['what can you help me with', 'what-assistant-does'],
];

test('the right help article is among the top three results for each question', () => {
  const index = helpIndex();
  const misses = [];
  for (const [question, expected] of CASES) {
    const top = retrieve(question, index, { k: 3 });
    const ids = top.map((p) => p.id.split(':')[1]);
    if (!ids.includes(expected)) misses.push(`${question} -> got ${ids.join(', ') || 'nothing'}, wanted ${expected}`);
  }
  const recall = (CASES.length - misses.length) / CASES.length;
  assert.ok(recall >= 0.85, `recall ${recall.toFixed(2)}; misses:\n${misses.join('\n')}`);
});

test('a question about something outside the app finds nothing', () => {
  for (const q of ['what is the capital of france', 'write me a poem about the sea', 'who won the cricket match yesterday']) {
    assert.deepEqual(retrieve(q, helpIndex()), [], q);
  }
});
