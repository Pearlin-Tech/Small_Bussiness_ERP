// Authorization: each role must get 403 for actions reserved to other roles.
// Role checks run before any database access, so these tests need no database.
import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

const BIZ = { id: 'biz-auth-test', name: 'Auth Test', allowNegativeStock: false, defaultLowStockThreshold: 5, invoicePrefix: 'INV', poPrefix: 'PO' };
let currentRole = 'OWNER';
let server;
let base;

before(async () => {
  // Identity is replaced per request; membership and role come from the test, as they would from the database.
  const fakeAuth = (req, _res, next) => {
    req.auth = {
      businessId: BIZ.id,
      role: currentRole,
      user: { id: `user-${currentRole}`, name: currentRole, email: `${currentRole.toLowerCase()}@test.local` },
      membership: { role: currentRole, status: 'ACTIVE', business: BIZ },
      memberships: [],
    };
    next();
  };
  mock.module(new URL('../src/middleware/auth.js', import.meta.url).href, { namedExports: { requireFirebaseAuth: fakeAuth } });
  mock.module(new URL('../src/lib/firebaseAdmin.js', import.meta.url).href, { namedExports: { firebaseAuth: null, isFirebaseAdminConfigured: false } });

  const { erpRouter } = await import('../src/routes/erpRoutes.js');
  const { payrollRouter } = await import('../src/routes/payrollRoutes.js');
  const { accountingRouter } = await import('../src/routes/accountingRoutes.js');
  const { warehouseRouter } = await import('../src/routes/warehouseRoutes.js');

  const app = express();
  app.use(express.json());
  app.use('/api/payroll', payrollRouter);
  app.use('/api/accounting', accountingRouter);
  app.use('/api/warehouses', warehouseRouter);
  app.use('/api', erpRouter);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => server?.close());

async function status(role, method, path, body) {
  currentRole = role;
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.status;
}

// [method, path, body, roles that must be refused]
const OWNER_ONLY_OR_BELOW = [
  ['POST', '/master-data', { kind: 'CATEGORY', value: 'X' }, ['SALES', 'PURCHASING', 'MANAGER']],
  ['POST', '/danger/request-delete-otp', { scope: 'BUSINESS' }, ['SALES', 'PURCHASING', 'MANAGER']],
  ['POST', '/danger/confirm-delete', { scope: 'BUSINESS', otp: '000000' }, ['SALES', 'PURCHASING', 'MANAGER']],
];

for (const [method, path, body, roles] of OWNER_ONLY_OR_BELOW) {
  test(`${method} ${path} is refused for ${roles.join(', ')}`, async () => {
    for (const role of roles) {
      const code = await status(role, method, path, body);
      assert.equal(code, 403, `${role} should be refused, got ${code}`);
    }
  });
}

test('sales cannot read purchasing, supplier, expense, payroll, accounting or activity data', async () => {
  const cases = [
    ['GET', '/suppliers'],
    ['GET', '/purchases'],
    ['GET', '/expenses'],
    ['GET', '/reports/purchases'],
    ['GET', '/reports/payables'],
    ['GET', '/activity'],
    ['GET', '/payroll/overview'],
    ['GET', '/accounting/overview'],
  ];
  for (const [method, path] of cases) {
    assert.equal(await status('SALES', method, path), 403, `SALES ${method} ${path}`);
  }
});

test('purchasing cannot read customers, payments, receivables or sales reports', async () => {
  const cases = [
    ['GET', '/customers'],
    ['GET', '/payments'],
    ['GET', '/reports/sales'],
    ['GET', '/reports/receivables'],
    ['POST', '/invoices', { customerId: 'x', items: [{ productId: 'y', qty: 1 }] }],
  ];
  for (const [method, path, body] of cases) {
    assert.equal(await status('PURCHASING', method, path, body), 403, `PURCHASING ${method} ${path}`);
  }
});

test('sales cannot cancel invoices, delete customers, or record expenses', async () => {
  assert.equal(await status('SALES', 'POST', '/invoices/inv-1/cancel', { reason: 'x' }), 403);
  assert.equal(await status('SALES', 'DELETE', '/customers/cust-1'), 403);
  assert.equal(await status('SALES', 'POST', '/expenses', { category: 'Rent', vendor: 'x', amount: 1 }), 403);
});

test('manager cannot delete the business', async () => {
  assert.equal(await status('MANAGER', 'POST', '/danger/confirm-delete', { scope: 'BUSINESS', otp: '000000' }), 403);
});

// Owner-only routes defined directly in server.js (team, business settings, gateway status) are checked
// from source, since that file starts the server when imported.
test('owner-only routes in server.js declare requireRole(OWNER)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  const routes = [
    ['get', '/api/team'],
    ['post', '/api/team/invite'],
    ['patch', '/api/team/:membershipId'],
    ['patch', '/api/business/profile'],
    ['get', '/api/payments/gateway-status'],
  ];
  for (const [verb, route] of routes) {
    const re = new RegExp(`app\\.${verb}\\(\\s*'${route.replace(/[/:]/g, (c) => `\\${c}`)}'`);
    const m = re.exec(src);
    assert.ok(m, `${verb.toUpperCase()} ${route} should exist`);
    const block = src.slice(m.index, m.index + 400);
    assert.ok(block.includes("requireRole('OWNER')"), `${verb.toUpperCase()} ${route} must be OWNER only`);
  }
});

test('warehouse creation and transfers are refused for sales', async () => {
  assert.equal(await status('SALES', 'POST', '/warehouses', { code: 'W1', name: 'W' }), 403);
  assert.equal(await status('SALES', 'POST', '/warehouses/transfer', {}), 403);
});
