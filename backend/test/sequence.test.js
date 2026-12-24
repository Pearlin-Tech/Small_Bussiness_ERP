import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDocumentNumber } from '../src/lib/sequence.js';

// Minimal in-memory stand-in for a Prisma model with count({ where }).
function fakeDb(rows) {
  return {
    invoice: {
      count: async ({ where }) =>
        rows.filter((r) => r.businessId === where.businessId && (where.number === undefined || r.number === where.number)).length,
    },
  };
}

test('first number follows the row count', async () => {
  const db = fakeDb([{ businessId: 'b1', number: 'INV-0001' }, { businessId: 'b1', number: 'INV-0002' }]);
  const r = await nextDocumentNumber(db, { businessId: 'b1', model: 'invoice', field: 'number', prefix: 'INV-' });
  assert.equal(r.number, 'INV-0003');
  assert.equal(r.seq, 3);
});

test('skips numbers already in use (legacy gaps cannot cause a duplicate)', async () => {
  // Count is 2, but INV-0003 already exists from an older numbering scheme.
  const db = fakeDb([
    { businessId: 'b1', number: 'INV-0001' },
    { businessId: 'b1', number: 'INV-0003' },
  ]);
  const r = await nextDocumentNumber(db, { businessId: 'b1', model: 'invoice', field: 'number', prefix: 'INV-' });
  assert.equal(r.number, 'INV-0004');
});

test('respects the configured minimum counter', async () => {
  const db = fakeDb([]);
  const r = await nextDocumentNumber(db, { businessId: 'b1', model: 'invoice', field: 'number', prefix: 'INV-', minSeq: 150 });
  assert.equal(r.number, 'INV-0150');
});

test('numbers are scoped to the business', async () => {
  const db = fakeDb([{ businessId: 'other', number: 'INV-0001' }]);
  const r = await nextDocumentNumber(db, { businessId: 'b1', model: 'invoice', field: 'number', prefix: 'INV-' });
  assert.equal(r.number, 'INV-0001');
});
