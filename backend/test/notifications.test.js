// Notification engine checks against a real database. Runs only when TEST_DATABASE_URL is set
// (use a dedicated test database, never production). No channel is configured in these tests,
// so nothing is ever sent to a real address: deliveries are recorded as FAILED.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = !TEST_DB ? 'set TEST_DATABASE_URL to run notification tests' : false;

let prisma;
let alerts;
let biz;

before(async () => {
  if (skip) return;
  process.env.DATABASE_URL = TEST_DB;
  ({ prisma } = await import('../src/lib/prisma.js'));
  alerts = await import('../src/lib/alerts.js');
  biz = await prisma.business.create({ data: { name: `Notify ${Date.now()}`, invoicePrefix: 'NT', poPrefix: 'NTPO' } });
});

after(async () => {
  if (skip || !biz) return;
  await prisma.messageLog.deleteMany({ where: { businessId: biz.id } });
  await prisma.customer.deleteMany({ where: { businessId: biz.id } });
  await prisma.business.delete({ where: { id: biz.id } });
  await prisma.$disconnect();
});

test('the same reminder is never recorded twice for one customer and channel', { skip }, async () => {
  const party = { id: 'x', name: 'Repeat Customer', email: 'repeat@example.test' };
  const args = { business: { id: biz.id, name: biz.name }, settings: {}, kind: 'OVERDUE_REMINDER', channel: 'EMAIL', party, subject: 'Due', body: 'Pay', dedupeKey: 'repeat-key-1' };
  const first = await alerts.sendOnce(args);
  const second = await alerts.sendOnce(args);
  assert.notEqual(first, null);
  assert.equal(second, null, 'a repeat must be skipped');
  const logs = await prisma.messageLog.count({ where: { businessId: biz.id, dedupeKey: 'repeat-key-1:EMAIL' } });
  assert.equal(logs, 1);
});

test('a customer without the chosen contact detail is skipped, not logged', { skip }, async () => {
  const result = await alerts.sendOnce({ business: { id: biz.id, name: biz.name }, settings: {}, kind: 'OVERDUE_REMINDER', channel: 'SMS', party: { id: 'y', name: 'No Phone', email: 'x@example.test', phone: null }, subject: 's', body: 'b', dedupeKey: 'no-phone-1' });
  assert.equal(result, null);
  assert.equal(await prisma.messageLog.count({ where: { businessId: biz.id, dedupeKey: 'no-phone-1:SMS' } }), 0);
});

test('campaigns reach only customers who opted in to marketing', { skip }, async () => {
  await prisma.customer.create({ data: { businessId: biz.id, contact: 'Ravi', name: 'Opted In', email: 'in@example.test', marketingOptIn: true } });
  await prisma.customer.create({ data: { businessId: biz.id, contact: 'Ravi', name: 'Not Opted In', email: 'out@example.test', marketingOptIn: false } });
  await prisma.customer.create({ data: { businessId: biz.id, contact: 'Ravi', name: 'Archived Opted In', email: 'gone@example.test', marketingOptIn: true, archived: true } });
  const audience = await alerts.campaignAudience(biz.id, 'ALL_OPTED_IN');
  const names = audience.map((c) => c.name);
  assert.deepEqual(names, ['Opted In']);
});
