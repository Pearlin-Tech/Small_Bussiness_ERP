// Outbound messages: email (Firebase "Trigger Email" extension or Resend), WhatsApp Cloud API, Twilio SMS.
import { getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { loadSettings } from './integrations.js';
import { smtpReason, smtpTransport } from './smtp.js';
import { templateByName, WA_TEMPLATES } from './whatsappTemplates.js';

export const GRAPH = `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v26.0'}`;

export const escapeHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Fills {{name}} placeholders. Unknown placeholders are left visible so a typo is noticed in preview. */
export const fillTemplate = (text, vars) =>
  String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (all, k) => (vars[k] === undefined || vars[k] === null ? all : String(vars[k])));

/** Indian 10-digit numbers get +91; anything already international is kept. Returns null if unusable. */
export function toE164(phone) {
  const raw = String(phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+') && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  if (/^0?[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(-10)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}

export function channelStatus({ values }) {
  const provider = values.EMAIL_PROVIDER || (values.SMTP_PASSWORD ? 'smtp' : values.RESEND_API_KEY ? 'resend' : null);
  const email = {
    smtp: Boolean(values.SMTP_HOST && values.SMTP_USER && values.SMTP_PASSWORD),
    firebase: getApps().length > 0,
    resend: Boolean(values.RESEND_API_KEY && values.EMAIL_FROM),
  }[provider] || false;
  const smsProvider = values.SMS_PROVIDER || (values.MSG91_AUTH_KEY ? 'msg91' : values.TWILIO_AUTH_TOKEN ? 'twilio' : null);
  const sms = {
    msg91: Boolean(values.MSG91_AUTH_KEY),
    twilio: Boolean(values.TWILIO_ACCOUNT_SID && values.TWILIO_AUTH_TOKEN && values.TWILIO_FROM),
  }[smsProvider] || false;
  return {
    EMAIL: email,
    WHATSAPP: Boolean(values.WHATSAPP_PHONE_NUMBER_ID && values.WHATSAPP_ACCESS_TOKEN),
    SMS: sms,
    emailProvider: provider,
    smsProvider,
  };
}

const layout = (businessName, text) => `<div style="background:#f4f6f9;padding:32px 16px;font-family:-apple-system,'Segoe UI',Inter,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:28px">
    <strong style="font-size:16px">${escapeHtml(businessName)}</strong>
    <div style="margin-top:16px;font-size:14px;line-height:1.65;color:#334155">${escapeHtml(text).replace(/\n/g, '<br>')}</div>
  </div></div>`;

async function post(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  if (res.ok) return;
  const data = await res.json().catch(() => ({}));
  throw new Error(data?.error?.message || data?.message || `Provider returned ${res.status}`);
}

const oneLine = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

/**
 * Sends one message. Throws with a readable reason on failure.
 * WhatsApp and MSG91 send approved templates, so they use `kind` and `vars`; email and Twilio send `text`.
 */
export async function deliver({ businessId, businessName, channel, to, subject, text, kind = 'CAMPAIGN', vars = {}, whatsappTemplate, settings }) {
  const s = settings || (await loadSettings(businessId));
  const v = s.values;
  const ready = channelStatus(s);
  if (!ready[channel]) throw new Error(`${channel === 'EMAIL' ? 'Email' : channel === 'SMS' ? 'SMS' : 'WhatsApp'} is not connected in the Setup centre.`);

  if (channel === 'EMAIL') {
    const html = layout(businessName, text);
    if (ready.emailProvider === 'smtp') {
      try {
        const t = await smtpTransport({ host: v.SMTP_HOST, port: v.SMTP_PORT, user: v.SMTP_USER, password: v.SMTP_PASSWORD });
        await t.sendMail({ from: { name: businessName, address: v.SMTP_USER }, to, subject, text, html });
      } catch (err) {
        throw new Error(smtpReason(err));
      }
      return;
    }
    if (ready.emailProvider === 'firebase') {
      // Queued in Firestore; the "Trigger Email from Firestore" extension performs the SMTP delivery.
      await getFirestore().collection('mail').add({ to: [to], message: { subject, text, html }, ...(v.EMAIL_FROM ? { from: v.EMAIL_FROM } : {}) });
      return;
    }
    return post('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${v.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: v.EMAIL_FROM, to: [to], subject, text, html }),
    });
  }

  const phone = toE164(to);
  if (!phone) throw new Error('Phone number is not valid.');

  if (channel === 'WHATSAPP') {
    // A business may only start a chat with a template Meta has approved.
    const known = whatsappTemplate ? templateByName(whatsappTemplate) : WA_TEMPLATES[kind];
    const values = { ...vars, business: vars.business || businessName, message: text };
    // A template we did not create is expected to have one variable: the whole message.
    const params = known ? known.vars.map((k) => values[k]) : [text];
    return post(`${GRAPH}/${encodeURIComponent(v.WHATSAPP_PHONE_NUMBER_ID)}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${v.WHATSAPP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: phone.slice(1), type: 'template',
        template: {
          name: known?.name || whatsappTemplate, language: { code: v.WHATSAPP_TEMPLATE_LANG || 'en' },
          components: [{ type: 'body', parameters: params.map((x) => ({ type: 'text', text: oneLine(x).slice(0, 900) || '-' })) }],
        },
      }),
    });
  }

  if (ready.smsProvider === 'msg91') {
    // Indian SMS rules (DLT) allow only registered templates, so each message type has its own template ID.
    const templateId = v[`MSG91_TEMPLATE_${kind}`];
    if (!templateId) throw new Error('Add the MSG91 template ID for this message in the Setup centre.');
    const fields = Object.fromEntries(Object.entries({ ...vars, business: vars.business || businessName, message: text }).map(([k, x]) => [k, oneLine(x)]));
    const res = await fetch('https://control.msg91.com/api/v5/flow', {
      method: 'POST', signal: AbortSignal.timeout(15_000),
      headers: { authkey: v.MSG91_AUTH_KEY, accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ template_id: templateId, short_url: '0', recipients: [{ ...fields, mobiles: phone.slice(1) }] }),
    });
    const data = await res.json().catch(() => ({}));
    // MSG91 can report a failure inside a 200 response.
    if (!res.ok || data.type === 'error') throw new Error(typeof data.message === 'string' ? data.message : `MSG91 returned ${res.status}`);
    return undefined;
  }

  return post(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(v.TWILIO_ACCOUNT_SID)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${v.TWILIO_ACCOUNT_SID}:${v.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: phone, From: v.TWILIO_FROM, Body: text }).toString(),
  });
}
