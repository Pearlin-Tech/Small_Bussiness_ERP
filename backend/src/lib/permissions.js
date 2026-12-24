// Per-business permissions for protected actions. The owner edits these in Settings; each business has its own copy.
// Defaults match the built-in role rules, so nothing changes until the owner edits them.
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from './prisma.js';
import { buildActionCodeHtml, sendMail } from './mailer.js';

export const ROLES = ['OWNER', 'MANAGER', 'SALES', 'PURCHASING'];
export const ROLE_LABELS = { OWNER: 'Owner', MANAGER: 'Manager', SALES: 'Sales Staff', PURCHASING: 'Purchasing Staff' };

export const ACTIONS = {
  'customer.delete': { label: 'Delete or archive a customer', allowed: ['OWNER', 'MANAGER'], confirm: true, confirmBy: ['OWNER'] },
  'supplier.delete': { label: 'Delete or archive a supplier', allowed: ['OWNER', 'MANAGER'], confirm: true, confirmBy: ['OWNER'] },
  'invoice.delete': { label: 'Delete a draft invoice', allowed: ['OWNER', 'MANAGER', 'SALES'], confirm: true, confirmBy: ['OWNER', 'MANAGER'] },
  'invoice.cancel': { label: 'Cancel an invoice', allowed: ['OWNER', 'MANAGER'], confirm: false, confirmBy: ['OWNER', 'MANAGER'] },
  'purchase.cancel': { label: 'Cancel a purchase order', allowed: ['OWNER', 'MANAGER'], confirm: false, confirmBy: ['OWNER', 'MANAGER'] },
  'payment.reverse': { label: 'Reverse a payment', allowed: ['OWNER', 'MANAGER'], confirm: false, confirmBy: ['OWNER'] },
  'expense.delete': { label: 'Delete an expense', allowed: ['OWNER', 'MANAGER'], confirm: true, confirmBy: ['OWNER'] },
  'master.delete': { label: 'Delete a master-data item', allowed: ['OWNER'], confirm: true, confirmBy: ['OWNER'] },
};

const POLICY_KEY = 'PERMISSION_POLICY';
const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;

/** Keeps the owner in every list, so the owner can never be locked out. */
function sanitizeRule(def, input) {
  const roles = (list, fallback) => {
    const picked = Array.isArray(list) ? list.filter((r) => ROLES.includes(r)) : fallback;
    return [...new Set(['OWNER', ...picked])];
  };
  const allowed = roles(input?.allowed, def.allowed);
  const confirm = typeof input?.confirm === 'boolean' ? input.confirm : def.confirm;
  const confirmBy = roles(input?.confirmBy, def.confirmBy);
  return { label: def.label, allowed, confirm, confirmBy };
}

export async function loadPolicy(businessId) {
  const row = await prisma.integrationSetting.findUnique({ where: { businessId_key: { businessId, key: POLICY_KEY } } });
  let stored = {};
  try {
    stored = row ? JSON.parse(row.value) : {};
  } catch {
    stored = {};
  }
  return Object.fromEntries(Object.entries(ACTIONS).map(([id, def]) => [id, sanitizeRule(def, stored[id])]));
}

const ruleSchema = z.object({
  allowed: z.array(z.enum(ROLES)).max(4),
  confirm: z.boolean(),
  confirmBy: z.array(z.enum(ROLES)).max(4),
});
const saveSchema = z.object({
  actions: z.record(z.string(), ruleSchema),
});

export async function savePolicy(businessId, input) {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) throw Object.assign(new Error('Check the permission choices and try again.'), { status: 400 });
  const clean = {};
  for (const [id, rule] of Object.entries(parsed.data.actions)) {
    if (!ACTIONS[id]) continue;
    clean[id] = sanitizeRule(ACTIONS[id], rule);
  }
  const value = JSON.stringify(clean);
  await prisma.integrationSetting.upsert({
    where: { businessId_key: { businessId, key: POLICY_KEY } },
    update: { value, secret: false },
    create: { businessId, key: POLICY_KEY, value, secret: false },
  });
  return loadPolicy(businessId);
}

const hashCode = (salt, code) => crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');

/** Creates a request and emails the code to every active member who may confirm this action. */
export async function createConfirmation({ businessId, action, targetId, requester, production }) {
  const policy = await loadPolicy(businessId);
  const rule = policy[action];
  if (!rule) throw Object.assign(new Error('Unknown action.'), { status: 400 });
  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(12).toString('hex');
  const expiresAt = new Date(Date.now() + CODE_MINUTES * 60 * 1000);
  const request = await prisma.confirmationRequest.create({
    data: { businessId, action, targetId, requesterId: requester.id, codeHash: `${salt}$${hashCode(salt, code)}`, expiresAt },
  });

  const business = await prisma.business.findUnique({ where: { id: businessId }, select: { name: true } });
  const confirmers = await prisma.businessMembership.findMany({
    where: { businessId, status: 'ACTIVE', role: { in: rule.confirmBy } },
    include: { user: { select: { name: true, email: true } } },
  });
  let sent = 0;
  for (const m of confirmers) {
    if (!m.user?.email) continue;
    const result = await sendMail({
      to: m.user.email,
      subject: `Bizora code to ${rule.label.toLowerCase()}`,
      html: buildActionCodeHtml({
        name: m.user.name || 'there',
        actionLabel: rule.label,
        businessName: business?.name || 'your business',
        code,
        requesterName: requester.name || requester.email || 'a team member',
        minutes: CODE_MINUTES,
      }),
    });
    if (result.sent) sent += 1;
  }
  if (sent === 0) {
    // Production never accepts a code nobody received. Development keeps the request and shows the code instead.
    if (production) {
      await prisma.confirmationRequest.delete({ where: { id: request.id } });
      throw Object.assign(new Error('No confirmer could be emailed. Check the email settings, then try again.'), { status: 503, code: 'CONFIRMATION_UNAVAILABLE' });
    }
    return { id: request.id, emailedTo: 0, expiresAt, devCode: code, confirmBy: rule.confirmBy };
  }
  return { id: request.id, emailedTo: sent, expiresAt, confirmBy: rule.confirmBy };
}

/** Checks the code entered by a confirmer. Success marks the request CONFIRMED for one retry of the action. */
export async function confirmRequest({ businessId, requestId, code, confirmer }) {
  const request = await prisma.confirmationRequest.findFirst({ where: { id: requestId, businessId } });
  if (!request || request.status !== 'PENDING' || request.expiresAt < new Date()) {
    throw Object.assign(new Error('This code has expired. Request a new one.'), { status: 400, code: 'CONFIRMATION_EXPIRED' });
  }
  const policy = await loadPolicy(businessId);
  const rule = policy[request.action];
  if (!rule || !rule.confirmBy.includes(confirmer.role)) {
    throw Object.assign(new Error(`Only ${(rule?.confirmBy || []).map((r) => ROLE_LABELS[r]).join(' or ')} can confirm this.`), { status: 403, code: 'FORBIDDEN' });
  }
  if (request.attempts >= MAX_ATTEMPTS) {
    await prisma.confirmationRequest.update({ where: { id: request.id }, data: { status: 'EXPIRED' } });
    throw Object.assign(new Error('Too many wrong codes. Request a new one.'), { status: 429, code: 'TOO_MANY_ATTEMPTS' });
  }
  const [salt, expected] = request.codeHash.split('$');
  const given = Buffer.from(hashCode(salt, String(code)));
  const want = Buffer.from(expected || '');
  const ok = want.length === given.length && crypto.timingSafeEqual(given, want);
  if (!ok) {
    await prisma.confirmationRequest.update({ where: { id: request.id }, data: { attempts: { increment: 1 } } });
    throw Object.assign(new Error('That code is not right.'), { status: 400, code: 'INVALID_CODE' });
  }
  await prisma.confirmationRequest.update({
    where: { id: request.id },
    data: { status: 'CONFIRMED', confirmedById: confirmer.id },
  });
  return { id: request.id, action: request.action, targetId: request.targetId };
}

/**
 * Route guard for protected actions. Checks the business's rule for the acting role, then, if the action
 * needs email confirmation, requires a confirmed request for this exact action and record (used once).
 */
export function guardAction(action) {
  return async (req, res, next) => {
    try {
      const policy = await loadPolicy(req.auth.businessId);
      const rule = policy[action];
      if (!rule.allowed.includes(req.auth.role)) {
        return res.status(403).json({ error: 'FORBIDDEN', message: `Your role cannot ${rule.label.toLowerCase()}.` });
      }
      if (!rule.confirm) return next();

      const confirmationId = req.get('X-Confirmation-Id');
      if (!confirmationId) {
        return res.status(428).json({
          error: 'CONFIRMATION_REQUIRED',
          action,
          label: rule.label,
          confirmBy: rule.confirmBy,
          message: `Confirm with the code emailed to ${rule.confirmBy.map((r) => ROLE_LABELS[r]).join(' or ')}.`,
        });
      }
      const used = await prisma.confirmationRequest.updateMany({
        where: {
          id: confirmationId,
          businessId: req.auth.businessId,
          action,
          targetId: String(req.params.id || ''),
          status: 'CONFIRMED',
          expiresAt: { gt: new Date() },
        },
        data: { status: 'USED', usedAt: new Date() },
      });
      if (used.count !== 1) {
        return res.status(403).json({ error: 'CONFIRMATION_INVALID', message: 'This confirmation does not match this action. Request a new code.' });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
