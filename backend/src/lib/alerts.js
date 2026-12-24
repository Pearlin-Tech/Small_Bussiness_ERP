// Scheduled reminders and campaigns. Each message has a dedupe key, claimed in the database before sending,
// so overlapping runs (cron plus a manual "Run now") can never message the same person twice.
import { prisma } from './prisma.js';
import { isInvoiceOverdue, isoDate, remainingP, toRupees } from './calculations.js';
import { loadSettings, setInternal } from './integrations.js';
import { channelStatus, deliver, fillTemplate } from './messaging.js';

export const RULE_DEFAULTS = {
  OVERDUE_REMINDER: {
    label: 'Overdue payment reminder', audience: 'Customers with an overdue invoice', repeatDays: 7,
    subject: 'Payment reminder: {{invoice}}',
    body: 'Hello {{name}},\n\nInvoice {{invoice}} for {{amount}} was due on {{dueDate}}. Please arrange the payment, or reply if you have already paid.\n\nThank you,\n{{business}}',
    vars: ['name', 'invoice', 'amount', 'dueDate', 'business'],
  },
  LOW_STOCK_DIGEST: {
    label: 'Low stock summary', audience: 'Owners of this business', repeatDays: 1,
    subject: '{{count}} products need restocking',
    body: 'Hello {{name}},\n\nThese products are at or below their reorder level:\n\n{{items}}\n\n{{business}}',
    vars: ['name', 'count', 'items', 'business'],
  },
  PAYMENT_CONFIRMATION: {
    label: 'Payment confirmation', audience: 'Customers, after a payment is recorded', repeatDays: 1,
    subject: 'Payment received: {{ref}}',
    body: 'Hello {{name}},\n\nWe received {{amount}} on {{date}} (reference {{ref}}). Thank you.\n\n{{business}}',
    vars: ['name', 'amount', 'date', 'ref', 'business'],
  },
};

const inr = (p) => `₹${toRupees(p).toLocaleString('en-IN')}`;
const contactFor = (channel, party) => (channel === 'EMAIL' ? party.email : party.phone) || null;

/** Claims the dedupe key, sends, then records the outcome. Returns SENT, FAILED or null when already handled. */
export async function sendOnce({ business, settings, kind, channel, party, subject, body, vars, whatsappTemplate, dedupeKey, campaignId = null }) {
  const to = contactFor(channel, party);
  if (!to) return null;
  let log;
  try {
    log = await prisma.messageLog.create({
      data: { businessId: business.id, campaignId, kind, channel, recipient: to, partyName: party.name, subject, body, dedupeKey: `${dedupeKey}:${channel}` },
    });
  } catch (err) {
    if (err.code === 'P2002') return null;
    throw err;
  }
  try {
    await deliver({ businessId: business.id, businessName: business.name, channel, to, subject, text: body, kind, vars, whatsappTemplate, settings });
    await prisma.messageLog.update({ where: { id: log.id }, data: { status: 'SENT' } });
    return 'SENT';
  } catch (err) {
    await prisma.messageLog.update({ where: { id: log.id }, data: { status: 'FAILED', error: String(err.message).slice(0, 300) } });
    return 'FAILED';
  }
}

async function messagesFor(rule, business, now) {
  const day = Math.floor(now.getTime() / 86_400_000);
  const slot = Math.floor(day / Math.max(1, rule.repeatDays));
  if (rule.kind === 'OVERDUE_REMINDER') {
    const invoices = await prisma.invoice.findMany({ where: { businessId: business.id, status: { in: ['UNPAID', 'PARTIAL'] }, dueDate: { lt: now } }, include: { customer: true } });
    return invoices.filter((i) => isInvoiceOverdue(i, now) && remainingP(i) > 0 && !i.customer.archived).map((i) => {
      // Counted from the due date, so each invoice gets its own steady rhythm.
      const n = Math.floor((day - Math.floor(i.dueDate.getTime() / 86_400_000) - 1) / Math.max(1, rule.repeatDays));
      return { party: i.customer, key: `overdue:${i.id}:${n}`, vars: { name: i.customer.contact || i.customer.name, invoice: i.number, amount: inr(remainingP(i)), dueDate: isoDate(i.dueDate), business: business.name } };
    });
  }
  if (rule.kind === 'LOW_STOCK_DIGEST') {
    const [products, owners] = await Promise.all([
      prisma.product.findMany({ where: { businessId: business.id, active: true }, orderBy: { stock: 'asc' } }),
      prisma.businessMembership.findMany({ where: { businessId: business.id, role: 'OWNER', status: 'ACTIVE' }, include: { user: true } }),
    ]);
    const low = products.filter((p) => p.stock <= p.threshold);
    if (!low.length) return [];
    const items = low.slice(0, 40).map((p) => `• ${p.name} (${p.sku}): ${p.stock} ${p.unit} left`).join('\n') + (low.length > 40 ? `\n• and ${low.length - 40} more` : '');
    return owners.map((o) => ({ party: { name: o.user.name, email: o.user.email, phone: business.phone }, key: `lowstock:${o.userId}:${slot}`, vars: { name: o.user.name, count: low.length, items, business: business.name } }));
  }
  // Confirmations cover the last two days only, so turning the rule on never messages old payments.
  const payments = await prisma.payment.findMany({
    where: { businessId: business.id, type: 'INCOMING', status: 'COMPLETED', customerId: { not: null }, createdAt: { gte: new Date(Math.max(now.getTime() - 2 * 86_400_000, rule.updatedAt.getTime())) } },
    include: { customer: true },
  });
  return payments.map((p) => ({ party: p.customer, key: `payment:${p.id}`, vars: { name: p.customer.contact || p.customer.name, amount: inr(p.amountP), date: isoDate(p.date), ref: p.ref, business: business.name } }));
}

export async function runAlerts(business, { now = new Date() } = {}) {
  const result = { sent: 0, failed: 0, notes: [] };
  const rules = await prisma.alertRule.findMany({ where: { businessId: business.id, enabled: true } });
  if (!rules.length) return result;
  const settings = await loadSettings(business.id);
  const ready = channelStatus(settings);
  for (const rule of rules) {
    const channels = rule.channels.filter((c) => ready[c]);
    if (!channels.length) {
      result.notes.push(`${RULE_DEFAULTS[rule.kind].label}: no connected channel.`);
      continue;
    }
    for (const m of await messagesFor(rule, business, now)) {
      for (const channel of channels) {
        const outcome = await sendOnce({
          business, settings, kind: rule.kind, channel, party: m.party, subject: fillTemplate(rule.subject, m.vars), body: fillTemplate(rule.body, m.vars), vars: m.vars, whatsappTemplate: rule.whatsappTemplate, dedupeKey: m.key,
        });
        if (outcome === 'SENT') result.sent += 1;
        if (outcome === 'FAILED') result.failed += 1;
      }
    }
  }
  return result;
}

/** Only customers who gave marketing consent are ever included. */
export async function campaignAudience(businessId, audience) {
  const customers = await prisma.customer.findMany({ where: { businessId, archived: false, marketingOptIn: true }, orderBy: { name: 'asc' } });
  if (audience !== 'OPTED_IN_DUE') return customers;
  const open = await prisma.invoice.findMany({ where: { businessId, status: { in: ['UNPAID', 'PARTIAL'] } }, select: { customerId: true } });
  const due = new Set(open.map((i) => i.customerId));
  return customers.filter((c) => due.has(c.id));
}

export async function sendCampaign(campaign, business) {
  // Moving to SENDING is the lock: a second click or an overlapping cron run finds nothing to claim.
  const claimed = await prisma.campaign.updateMany({ where: { id: campaign.id, status: { in: ['DRAFT', 'SCHEDULED'] } }, data: { status: 'SENDING' } });
  if (!claimed.count) throw Object.assign(new Error('This campaign has already been sent.'), { status: 409 });
  const settings = await loadSettings(business.id);
  let sentCount = 0;
  let failedCount = 0;
  try {
    for (const c of await campaignAudience(business.id, campaign.audience)) {
      const vars = { name: c.contact || c.name, business: business.name };
      const outcome = await sendOnce({
        business, settings, kind: 'CAMPAIGN', channel: campaign.channel, party: c, campaignId: campaign.id,
        subject: fillTemplate(campaign.subject || business.name, vars), body: fillTemplate(campaign.body, vars), vars, whatsappTemplate: campaign.whatsappTemplate, dedupeKey: `campaign:${campaign.id}:${c.id}`,
      });
      if (outcome === 'SENT') sentCount += 1;
      if (outcome === 'FAILED') failedCount += 1;
    }
  } finally {
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'SENT', sentCount, failedCount } });
  }
  return { sent: sentCount, failed: failedCount };
}

/** One pass over every business: used by the cron endpoint and the local timer. */
export async function runScheduler(now = new Date()) {
  const totals = { businesses: 0, sent: 0, failed: 0 };
  const withRules = await prisma.business.findMany({ where: { alertRules: { some: { enabled: true } } } });
  for (const business of withRules) {
    try {
      const r = await runAlerts(business, { now });
      totals.businesses += 1;
      totals.sent += r.sent;
      totals.failed += r.failed;
    } catch (err) {
      console.error('Alert run failed for a business:', err.message);
    }
  }
  const due = await prisma.campaign.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: now } }, include: { business: true } });
  for (const c of due) {
    try {
      const r = await sendCampaign(c, c.business);
      totals.sent += r.sent;
      totals.failed += r.failed;
    } catch (err) {
      console.error('Scheduled campaign failed:', err.message);
    }
  }
  return totals;
}

/**
 * Automatic sending without server configuration: while an owner or manager has Bizora open, their browser asks for a
 * check every few minutes. The timestamp is claimed first, so several open tabs still produce one run per interval.
 */
export async function autoSendTick(business, now = new Date()) {
  const { internal } = await loadSettings(business.id);
  if (internal.AUTO_SEND !== 'on') return { ran: false };
  const cutoff = new Date(now.getTime() - 20 * 60_000).toISOString();
  if (!internal.AUTO_SEND_LAST) await setInternal(business.id, 'AUTO_SEND_LAST', new Date(0).toISOString());
  const claimed = await prisma.integrationSetting.updateMany({ where: { businessId: business.id, key: 'AUTO_SEND_LAST', value: { lt: cutoff } }, data: { value: now.toISOString() } });
  if (!claimed.count) return { ran: false };
  const alerts = await runAlerts(business, { now });
  for (const c of await prisma.campaign.findMany({ where: { businessId: business.id, status: 'SCHEDULED', scheduledAt: { lte: now } } })) {
    const r = await sendCampaign(c, business);
    alerts.sent += r.sent;
    alerts.failed += r.failed;
  }
  return { ran: true, sent: alerts.sent, failed: alerts.failed };
}
