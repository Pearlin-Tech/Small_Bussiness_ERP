// Owner-editable permissions and email confirmation for protected actions, against a real database.
// Runs only when TEST_DATABASE_URL is set (use a dedicated test database, never production).
import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = !TEST_DB ? 'set TEST_DATABASE_URL to run confirmation tests' : false;

let server;
let base;
let prisma;
let biz;
let customer;
let policy;
let confirm;
const ROLES = ['OWNER', 'MANAGER', 'SALES', 'PURCHASING'];

async function call(role, method, path, body, headers = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-test-role': role, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

before(async () => {
  if (skip) return;
  process.env.DATABASE_URL = TEST_DB;
  const fakeAuth = (req, res, next) => {
    const role = String(req.headers['x-test-role'] || '');
    if (!ROLES.includes(role)) return res.status(401).json({ error: 'UNAUTHENTICATED' });
    req.auth = {
      businessId: biz.id,
      role,
      user: { id: `conf-${role}`, name: role, email: `${role.toLowerCase()}@test.local` },
      membership: { role, status: 'ACTIVE', business: biz },
      memberships: [],
    };
    return next();
  };
  mock.module(new URL('../src/middleware/auth.js', import.meta.url).href, { namedExports: { requireFirebaseAuth: fakeAuth } });
  mock.module(new URL('../src/lib/firebaseAdmin.js', import.meta.url).href, { namedExports: { firebaseAuth: null, isFirebaseAdminConfigured: false } });

  const { prisma: db } = await import('../src/lib/prisma.js');
  prisma = db;
  policy = await import('../src/lib/permissions.js');
  const { permissionRouter } = await import('../src/routes/permissionRoutes.js');
  const { erpRouter } = await import('../src/routes/erpRoutes.js');

  biz = await prisma.business.create({ data: { name: `Confirm ${Date.now()}`, invoicePrefix: 'CF', poPrefix: 'CFPO' } });
  customer = await prisma.customer.create({ data: { businessId: biz.id, name: 'Doomed Customer', contact: 'Asha' } });
  // Users and memberships for the roles that receive codes.
  for (const role of ROLES) {
    const user = await prisma.user.upsert({
      where: { firebaseUid: `fb-conf-${role}` },
      update: {},
      create: { firebaseUid: `fb-conf-${role}`, email: `${role.toLowerCase()}@test.local`, name: role },
    });
    await prisma.businessMembership.create({ data: { userId: user.id, businessId: biz.id, role, status: 'ACTIVE' } });
  }

  const app = express();
  app.use(express.json());
  app.use('/api/permissions', permissionRouter);
  app.use('/api', erpRouter);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
  confirm = policy;
});

after(async () => {
  if (skip) return;
  server?.close();
  if (biz) {
    await prisma.business.delete({ where: { id: biz.id } }).catch(() => {});
    await prisma.$disconnect();
  }
});

test('the owner can never be removed from an action', { skip }, async () => {
  const saved = await call('OWNER', 'PUT', '/permissions', { actions: { 'customer.delete': { allowed: ['MANAGER'], confirm: true, confirmBy: ['MANAGER'] } } });
  assert.equal(saved.status, 200);
  const rule = saved.data.actions.find((a) => a.id === 'customer.delete');
  assert.ok(rule.allowed.includes('OWNER'));
  assert.ok(rule.confirmBy.includes('OWNER'));
});

test('only the owner can change permissions', { skip }, async () => {
  const body = { actions: {} };
  for (const role of ['MANAGER', 'SALES', 'PURCHASING']) {
    assert.equal((await call(role, 'PUT', '/permissions', body)).status, 403, `${role} must not edit permissions`);
  }
});

test('a delete needs a confirmation code, and a wrong code is refused', { skip }, async () => {
  // Owner sets delete to need email confirmation by the owner, and lets managers request it.
  await call('OWNER', 'PUT', '/permissions', { actions: { 'customer.delete': { allowed: ['OWNER', 'MANAGER'], confirm: true, confirmBy: ['OWNER'] } } });

  const blocked = await call('MANAGER', 'DELETE', `/customers/${customer.id}`);
  assert.equal(blocked.status, 428);
  assert.equal(blocked.data.error, 'CONFIRMATION_REQUIRED');

  const created = await call('MANAGER', 'POST', '/permissions/confirmations', { action: 'customer.delete', targetId: customer.id });
  assert.equal(created.status, 200);
  assert.equal(created.data.required, true);
  assert.ok(created.data.devCode, 'test runs without mail, so the code is returned in development');

  const wrong = await call('OWNER', 'POST', `/permissions/confirmations/${created.data.requestId}/confirm`, { code: '000000' === created.data.devCode ? '111111' : '000000' });
  assert.equal(wrong.status, 400);

  // A manager cannot confirm an action that only the owner confirms.
  const byManager = await call('MANAGER', 'POST', `/permissions/confirmations/${created.data.requestId}/confirm`, { code: created.data.devCode });
  assert.equal(byManager.status, 403);
});

test('a confirmed code works once, only for the record it was issued for', { skip }, async () => {
  const created = await call('MANAGER', 'POST', '/permissions/confirmations', { action: 'customer.delete', targetId: customer.id });
  const ok = await call('OWNER', 'POST', `/permissions/confirmations/${created.data.requestId}/confirm`, { code: created.data.devCode });
  assert.equal(ok.status, 200);

  const otherRecord = await call('MANAGER', 'DELETE', '/customers/someone-else', undefined, { 'X-Confirmation-Id': created.data.requestId });
  assert.equal(otherRecord.status, 403, 'the code must not work for another record');

  const deleted = await call('MANAGER', 'DELETE', `/customers/${customer.id}`, undefined, { 'X-Confirmation-Id': created.data.requestId });
  assert.notEqual(deleted.status, 428);
  assert.notEqual(deleted.status, 403);

  const reused = await call('MANAGER', 'DELETE', `/customers/${customer.id}`, undefined, { 'X-Confirmation-Id': created.data.requestId });
  assert.equal(reused.status, 403, 'a used code must not work again');
});

test('actions with confirmation off need no code', { skip }, async () => {
  const res = await call('MANAGER', 'POST', '/permissions/confirmations', { action: 'purchase.cancel', targetId: 'x' });
  assert.equal(res.status, 200);
  assert.equal(res.data.required, false);
});
