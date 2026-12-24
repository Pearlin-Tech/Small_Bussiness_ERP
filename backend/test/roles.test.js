// Role restrictions checked against the real routes, one request per role.
// Runs only when TEST_DATABASE_URL is set (use a dedicated test database, never production).
// The role comes from an X-Test-Role header that only this test file sets; production uses Firebase tokens.
import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = !TEST_DB ? 'set TEST_DATABASE_URL to run role tests' : false;

let server;
let base;
let prisma;
let biz;

const ROLES = ['OWNER', 'MANAGER', 'SALES', 'PURCHASING'];

async function call(role, method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-test-role': role },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.status;
}

before(async () => {
  if (skip) return;
  process.env.DATABASE_URL = TEST_DB;
  const fakeAuth = (req, _res, next) => {
    const role = String(req.headers['x-test-role'] || '');
    if (!ROLES.includes(role)) return _res.status(401).json({ error: 'UNAUTHENTICATED' });
    req.auth = {
      businessId: biz.id,
      role,
      user: { id: `test-${role}`, name: role, email: `${role.toLowerCase()}@test.local` },
      membership: { role, status: 'ACTIVE', business: biz },
      memberships: [],
    };
    return next();
  };
  mock.module(new URL('../src/middleware/auth.js', import.meta.url).href, { namedExports: { requireFirebaseAuth: fakeAuth } });
  mock.module(new URL('../src/lib/firebaseAdmin.js', import.meta.url).href, { namedExports: { firebaseAuth: null, isFirebaseAdminConfigured: false } });

  const { prisma: db } = await import('../src/lib/prisma.js');
  prisma = db;
  const { erpRouter } = await import('../src/routes/erpRoutes.js');
  const { warehouseRouter } = await import('../src/routes/warehouseRoutes.js');
  const { payrollRouter } = await import('../src/routes/payrollRoutes.js');
  const { accountingRouter } = await import('../src/routes/accountingRoutes.js');

  biz = await prisma.business.create({ data: { name: `Roles ${Date.now()}`, invoicePrefix: 'RL', poPrefix: 'RLPO' } });

  const app = express();
  app.use(express.json());
  app.use('/api/warehouses', warehouseRouter);
  app.use('/api/payroll', payrollRouter);
  app.use('/api/accounting', accountingRouter);
  app.use('/api', erpRouter);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (skip) return;
  server?.close();
  if (biz) {
    await prisma.business.delete({ where: { id: biz.id } }).catch(() => {});
    await prisma.$disconnect();
  }
});

// [method, path, allowed roles]
const MATRIX = [
  ['GET', '/customers', ['OWNER', 'MANAGER', 'SALES']],
  ['GET', '/payments', ['OWNER', 'MANAGER', 'SALES']],
  ['GET', '/invoices', ['OWNER', 'MANAGER', 'SALES']],
  ['GET', '/suppliers', ['OWNER', 'MANAGER', 'PURCHASING']],
  ['GET', '/purchases', ['OWNER', 'MANAGER', 'PURCHASING']],
  ['GET', '/expenses', ['OWNER', 'MANAGER', 'PURCHASING']],
  ['GET', '/products', ['OWNER', 'MANAGER', 'SALES', 'PURCHASING']],
  ['GET', '/inventory/movements', ['OWNER', 'MANAGER', 'PURCHASING']],
  ['GET', '/warehouses/overview', ['OWNER', 'MANAGER', 'PURCHASING']],
  ['GET', '/activity', ['OWNER', 'MANAGER']],
  ['GET', '/payroll/overview', ['OWNER', 'MANAGER']],
  ['GET', '/accounting/overview', ['OWNER', 'MANAGER']],
  ['POST', '/expenses', ['OWNER', 'MANAGER', 'PURCHASING']],
  ['POST', '/payments/nope/reverse', ['OWNER', 'MANAGER']],
  ['POST', '/invoices/nope/cancel', ['OWNER', 'MANAGER']],
  ['DELETE', '/master-data/nope', ['OWNER']],
];

for (const [method, path, allowed] of MATRIX) {
  test(`${method} ${path} is allowed only for ${allowed.join(', ')}`, { skip }, async () => {
    for (const role of ROLES) {
      const status = await call(role, method, path, method === 'POST' ? {} : undefined);
      if (allowed.includes(role)) {
        assert.notEqual(status, 403, `${role} should be allowed on ${method} ${path} (got ${status})`);
      } else {
        assert.equal(status, 403, `${role} must be refused on ${method} ${path} (got ${status})`);
      }
    }
  });
}

test('an unknown or missing role never reaches workspace data', { skip }, async () => {
  const res = await fetch(`${base}/customers`, { headers: { 'x-test-role': 'GUEST' } });
  assert.equal(res.status, 401);
});
