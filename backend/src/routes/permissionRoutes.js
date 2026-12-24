import express from 'express';
import { z } from 'zod';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { handle, parse } from '../lib/http.js';
import { ACTIONS, ROLE_LABELS, createConfirmation, confirmRequest, loadPolicy, savePolicy } from '../lib/permissions.js';

export const permissionRouter = express.Router();
permissionRouter.use(requireFirebaseAuth, requireActiveMembership);

// Anyone in the business can read the rules that apply to them.
permissionRouter.get('/', handle(async (req, res) => {
  const policy = await loadPolicy(req.auth.businessId);
  res.json({
    roles: ROLE_LABELS,
    actions: Object.entries(policy).map(([id, rule]) => ({ id, ...rule })),
  });
}));

// Only the owner edits the rules, and the owner always keeps access.
permissionRouter.put('/', requireRole('OWNER'), handle(async (req, res) => {
  const policy = await savePolicy(req.auth.businessId, req.body);
  res.json({ ok: true, actions: Object.entries(policy).map(([id, rule]) => ({ id, ...rule })) });
}));

const requestSchema = z.object({
  action: z.string().refine((a) => Object.hasOwn(ACTIONS, a), 'Unknown action.'),
  targetId: z.string().trim().min(1).max(64),
});

// Starts an email confirmation for one record. Returns required:false when the action needs no code.
permissionRouter.post('/confirmations', handle(async (req, res) => {
  const { action, targetId } = parse(requestSchema, req.body);
  const policy = await loadPolicy(req.auth.businessId);
  const rule = policy[action];
  if (!rule.allowed.includes(req.auth.role)) {
    return res.status(403).json({ error: 'FORBIDDEN', message: `Your role cannot ${rule.label.toLowerCase()}.` });
  }
  if (!rule.confirm) return res.json({ required: false });

  const created = await createConfirmation({
    businessId: req.auth.businessId,
    action,
    targetId,
    requester: { id: req.auth.user.id, name: req.auth.user.name, email: req.auth.user.email },
    production: process.env.NODE_ENV === 'production',
  });
  res.json({
    required: true,
    requestId: created.id,
    expiresAt: created.expiresAt,
    emailedTo: created.emailedTo,
    confirmBy: created.confirmBy.map((r) => ROLE_LABELS[r]),
    message: created.emailedTo > 0
      ? `A 6-digit code was emailed to ${created.emailedTo} ${created.emailedTo === 1 ? 'person' : 'people'} who can confirm this.`
      : 'Email is not set up yet, so no code was sent.',
    ...(created.devCode ? { devCode: created.devCode } : {}),
  });
}));

const confirmSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.') });

permissionRouter.post('/confirmations/:id/confirm', handle(async (req, res) => {
  const { code } = parse(confirmSchema, req.body);
  const confirmed = await confirmRequest({
    businessId: req.auth.businessId,
    requestId: req.params.id,
    code,
    confirmer: { id: req.auth.user.id, role: req.auth.role },
  });
  res.json({ ok: true, requestId: confirmed.id });
}));
