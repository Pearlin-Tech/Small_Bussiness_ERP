import crypto from 'node:crypto';
import { prisma } from './prisma.js';
import { nextDocumentNumber } from './sequence.js';

export function validSignature(raw, signature, secret) {
  if (!raw || !secret || typeof signature !== 'string') return false;
  const a = Buffer.from(signature);
  const b = Buffer.from(crypto.createHmac('sha256', secret).update(raw).digest('hex'));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Records a verified Razorpay payment once. `expectedBusinessId` is set for per-business webhooks, so a business
 * holding a valid secret can only ever settle its own invoices.
 */
export async function settleRazorpayEvent(body, expectedBusinessId = null) {
  if (!['payment.captured', 'payment_link.paid'].includes(body?.event)) return { ignored: true };
  const entity = body.payload?.payment?.entity;
  const notes = { ...(body.payload?.payment_link?.entity?.notes || {}), ...(entity?.notes || {}) };
  const { invoiceId, businessId } = notes;
  const amountP = Number(entity?.amount || 0);
  const paymentId = String(entity?.id || '');
  if (!invoiceId || !businessId || !paymentId || amountP <= 0) return { skipped: 'Missing invoice metadata' };
  if (expectedBusinessId && businessId !== expectedBusinessId) return { skipped: 'Business does not match' };

  return prisma.$transaction(async (tx) => {
    await tx.business.update({ where: { id: businessId }, data: { updatedAt: new Date() }, select: { id: true } });
    const biz = await tx.business.findUnique({ where: { id: businessId } });
    if (!biz?.autoMarkPaidOnWebhook) return { skipped: 'Automatic settlement is off' };
    const idempotencyKey = `rzp:${paymentId}`;
    if (await tx.payment.findFirst({ where: { businessId, idempotencyKey } })) return { deduplicated: true };
    const inv = await tx.invoice.findFirst({ where: { id: invoiceId, businessId }, include: { customer: true } });
    if (!inv || inv.status === 'CANCELLED' || inv.status === 'DRAFT') return { skipped: 'Invoice ineligible' };

    const allocP = Math.min(amountP, Math.max(0, inv.totalP - inv.paidAmountP));
    const { number: ref } = await nextDocumentNumber(tx, { businessId, model: 'payment', field: 'ref', prefix: 'RCPT-' });
    const payment = await tx.payment.create({
      data: {
        businessId, customerId: inv.customerId, ref, partyName: inv.customer?.name || 'Customer', type: 'INCOMING',
        method: entity.method === 'card' ? 'Card' : entity.method === 'netbanking' ? 'Bank Transfer' : entity.method === 'upi' ? 'UPI' : 'Other',
        amountP, allocation: inv.number, reference: paymentId, notes: 'Recorded from a verified Razorpay payment', idempotencyKey, createdByName: 'Razorpay', status: 'COMPLETED',
      },
    });
    if (allocP > 0) {
      await tx.paymentAllocation.create({ data: { businessId, paymentId: payment.id, invoiceId: inv.id, amountP: allocP } });
      const paid = inv.paidAmountP + allocP;
      await tx.invoice.update({ where: { id: inv.id }, data: { paidAmountP: paid, status: paid >= inv.totalP ? 'PAID' : 'PARTIAL' } });
    }
    return { paymentId: payment.id };
  });
}

export async function createPaymentLink({ credentials, business, invoice }) {
  const c = invoice.customer;
  const digits = String(c.phone || '').replace(/\D/g, '');
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: invoice.totalP - invoice.paidAmountP,
      currency: business.currency || 'INR',
      reference_id: `${invoice.number}-${Date.now().toString(36)}`.slice(-40),
      description: `Invoice ${invoice.number} from ${business.name}`,
      customer: { name: c.name, ...(c.email ? { email: c.email } : {}), ...(digits.length >= 10 ? { contact: `+91${digits.slice(-10)}` } : {}) },
      notify: { sms: false, email: false },
      notes: { businessId: business.id, invoiceId: invoice.id, invoiceNumber: invoice.number },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.short_url) throw Object.assign(new Error(data?.error?.description || 'Razorpay could not create the link.'), { status: 502 });
  return { url: data.short_url, amount: data.amount / 100 };
}

/** Checks a key pair with a read-only call. */
export async function checkRazorpay({ keyId, keySecret }) {
  const res = await fetch('https://api.razorpay.com/v1/payments?count=1', { headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}` }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 401) throw new Error('Razorpay did not accept this key ID and secret. Copy both again from the same key.');
  if (!res.ok) throw new Error(`Razorpay returned ${res.status}. Try again in a minute.`);
  return { live: keyId.startsWith('rzp_live_') };
}
