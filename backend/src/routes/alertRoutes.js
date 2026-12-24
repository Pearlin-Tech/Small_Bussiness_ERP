import express from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { fail, handle, parse } from '../lib/http.js';
import { autoSendTick, campaignAudience, RULE_DEFAULTS, runAlerts, sendCampaign } from '../lib/alerts.js';
import { loadSettings } from '../lib/integrations.js';
import { channelStatus, deliver, fillTemplate } from '../lib/messaging.js';

export const alertRouter = express.Router();
alertRouter.use(requireFirebaseAuth, requireActiveMembership, requireRole('OWNER', 'MANAGER'));

const CHANNEL = z.enum(['EMAIL', 'WHATSAPP', 'SMS']);
const template = z.string().trim().max(100).regex(/^[a-z0-9_]*$/, 'WhatsApp template names use lowercase letters, numbers and underscores.').nullish();

alertRouter.get('/', handle(async (req, res) => {
  const businessId = req.auth.businessId;
  const [saved, logs, campaigns, customers, settings] = await Promise.all([
    prisma.alertRule.findMany({ where: { businessId } }),
    prisma.messageLog.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.campaign.findMany({ where: { businessId }, orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.customer.findMany({ where: { businessId, archived: false }, orderBy: { name: 'asc' }, select: { id: true, name: true, email: true, phone: true, marketingOptIn: true } }),
    loadSettings(businessId),
  ]);
  const rules = Object.entries(RULE_DEFAULTS).map(([kind, d]) => {
    const r = saved.find((x) => x.kind === kind);
    return { kind, label: d.label, audience: d.audience, vars: d.vars, enabled: r?.enabled ?? false, channels: r?.channels ?? ['EMAIL'], subject: r?.subject ?? d.subject, body: r?.body ?? d.body, repeatDays: r?.repeatDays ?? d.repeatDays, whatsappTemplate: r?.whatsappTemplate ?? '' };
  });
  res.json({ rules, logs, campaigns, customers, channels: channelStatus(settings) });
}));

const ruleSchema = z.object({ enabled: z.boolean(), channels: z.array(CHANNEL).min(1, 'Choose at least one channel.'), subject: z.string().trim().min(1, 'Add a subject.').max(160), body: z.string().trim().min(1, 'Add a message.').max(2000), repeatDays: z.number().int().min(1).max(60), whatsappTemplate: template });
alertRouter.put('/rules/:kind', handle(async (req, res) => {
  const { kind } = req.params;
  if (!Object.hasOwn(RULE_DEFAULTS, kind)) throw fail(404, 'Unknown alert.');
  const data = parse(ruleSchema, req.body);
  await prisma.alertRule.upsert({ where: { businessId_kind: { businessId: req.auth.businessId, kind } }, update: data, create: { businessId: req.auth.businessId, kind, ...data } });
  res.json({ ok: true });
}));

alertRouter.post('/run', handle(async (req, res) => res.json(await runAlerts(req.auth.membership.business))));

alertRouter.post('/tick', handle(async (req, res) => res.json(await autoSendTick(req.auth.membership.business))));

alertRouter.patch('/consent/:customerId', handle(async (req, res) => {
  const { optIn } = parse(z.object({ optIn: z.boolean() }), req.body);
  const r = await prisma.customer.updateMany({ where: { id: req.params.customerId, businessId: req.auth.businessId }, data: { marketingOptIn: optIn } });
  if (!r.count) throw fail(404, 'Customer not found.');
  res.json({ ok: true });
}));

const campaignSchema = z.object({
  name: z.string().trim().min(2, 'Name the campaign.').max(80), channel: CHANNEL, audience: z.enum(['OPTED_IN', 'OPTED_IN_DUE']), subject: z.string().trim().max(160).optional(), body: z.string().trim().min(5, 'Write the message.').max(2000), whatsappTemplate: template,
  scheduledAt: z.iso.datetime().nullish(),
});
alertRouter.post('/campaigns', handle(async (req, res) => {
  const d = parse(campaignSchema, req.body);
  if (d.channel === 'EMAIL' && !d.subject) throw fail(400, 'Add an email subject.');
  const scheduledAt = d.scheduledAt ? new Date(d.scheduledAt) : null;
  if (scheduledAt && scheduledAt <= new Date()) throw fail(400, 'Choose a time in the future.');
  const c = await prisma.campaign.create({ data: { ...d, scheduledAt, status: scheduledAt ? 'SCHEDULED' : 'DRAFT', businessId: req.auth.businessId, createdByName: req.auth.user.name } });
  res.status(201).json({ id: c.id });
}));

const own = async (req) => {
  const c = await prisma.campaign.findFirst({ where: { id: req.params.id, businessId: req.auth.businessId } });
  if (!c) throw fail(404, 'Campaign not found.');
  return c;
};
alertRouter.get('/campaigns/:id/audience', handle(async (req, res) => {
  const c = await own(req);
  const people = (await campaignAudience(req.auth.businessId, c.audience)).filter((p) => (c.channel === 'EMAIL' ? p.email : p.phone));
  res.json({ count: people.length, sample: people.slice(0, 5).map((p) => p.name) });
}));
alertRouter.post('/campaigns/:id/test', handle(async (req, res) => {
  const c = await own(req);
  const { to } = parse(z.object({ to: z.string().trim().min(3).max(120) }), req.body);
  const business = req.auth.membership.business;
  const vars = { name: req.auth.user.name, business: business.name };
  try {
    await deliver({ businessId: business.id, businessName: business.name, channel: c.channel, to, subject: fillTemplate(c.subject || business.name, vars), text: fillTemplate(c.body, vars), kind: 'CAMPAIGN', vars, whatsappTemplate: c.whatsappTemplate });
  } catch (err) {
    throw fail(422, err.message, 'TEST_FAILED');
  }
  res.json({ ok: true });
}));
alertRouter.post('/campaigns/:id/send', handle(async (req, res) => {
  const c = await own(req);
  if (!channelStatus(await loadSettings(req.auth.businessId))[c.channel]) throw fail(409, 'Connect this channel in the Setup centre first.');
  res.json(await sendCampaign(c, req.auth.membership.business));
}));
alertRouter.delete('/campaigns/:id', handle(async (req, res) => {
  const r = await prisma.campaign.deleteMany({ where: { id: req.params.id, businessId: req.auth.businessId, status: { in: ['DRAFT', 'SCHEDULED'] } } });
  if (!r.count) throw fail(409, 'Only a campaign that has not been sent can be deleted.');
  res.json({ ok: true });
}));
