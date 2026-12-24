import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { requireRole, requireActiveMembership } from '../src/middleware/rbac.js';

function run(mw, req) {
  let status = null;
  let body = null;
  let nextCalled = false;
  const res = {
    status(s) { status = s; return this; },
    json(b) { body = b; return this; },
  };
  mw(req, res, () => { nextCalled = true; });
  return { status, body, nextCalled };
}

test('requireRole lets listed roles through and blocks everyone else', () => {
  const mw = requireRole('OWNER', 'MANAGER');
  assert.equal(run(mw, { auth: { role: 'OWNER' } }).nextCalled, true);
  assert.equal(run(mw, { auth: { role: 'MANAGER' } }).nextCalled, true);
  const sales = run(mw, { auth: { role: 'SALES' } });
  assert.equal(sales.nextCalled, false);
  assert.equal(sales.status, 403);
  assert.equal(run(mw, {}).status, 403);
});

test('requireActiveMembership rejects users with no workspace', () => {
  const r = run(requireActiveMembership, { auth: {} });
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'NO_BUSINESS_MEMBERSHIP');
});

test('requireActiveMembership blocks suspended members', () => {
  const r = run(requireActiveMembership, {
    auth: { businessId: 'b1', membership: { status: 'SUSPENDED' }, memberships: [] },
  });
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'MEMBERSHIP_SUSPENDED');
});

test('every mutating ERP route declares a role check', () => {
  const src = fs.readFileSync(new URL('../src/routes/erpRoutes.js', import.meta.url), 'utf8');
  const routes = [...src.matchAll(/erpRouter\.(post|patch|delete)\('([^']+)',([^\n]*)/g)];
  assert.ok(routes.length > 20, 'expected to find the ERP mutating routes');
  const unguarded = routes.filter((m) => !m[3].includes('requireRole(') && !m[3].includes('guardAction(')).map((m) => `${m[1].toUpperCase()} ${m[2]}`);
  // Danger-zone OTP routes are guarded by their own verification flow.
  const allowed = new Set(['POST /danger/request-delete-otp', 'POST /danger/confirm-delete']);
  assert.deepEqual(unguarded.filter((r) => !allowed.has(r)), []);
});

test('report endpoints never expose data to roles outside their scope', () => {
  const src = fs.readFileSync(new URL('../src/routes/erpRoutes.js', import.meta.url), 'utf8');
  // Purchasing cannot read sales or receivables; sales cannot read purchases or payables.
  assert.match(src, /kind === 'sales'[\s\S]*?role === 'PURCHASING'/);
  assert.match(src, /kind === 'receivables'[\s\S]*?role === 'PURCHASING'/);
  assert.match(src, /kind === 'purchases'[\s\S]*?role === 'SALES'/);
  assert.match(src, /kind === 'payables'[\s\S]*?role === 'SALES'/);
});
