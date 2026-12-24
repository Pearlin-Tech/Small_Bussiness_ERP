import express from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { fail, handle, parse } from '../lib/http.js';
import crypto from 'node:crypto';
import { getApps } from 'firebase-admin/app';
import { assistantConfig, loadSettings, razorpayCredentials, saveSettings, setInternal } from '../lib/integrations.js';
import { canEncrypt, usesDedicatedKey } from '../lib/secretBox.js';
import { channelStatus, deliver, GRAPH } from '../lib/messaging.js';
import { checkRazorpay, createPaymentLink } from '../lib/razorpay.js';
import { checkAssistant, describeAiError } from '../lib/ai/assistant.js';
import { listGeminiModels } from '../lib/ai/gemini.js';
import { smtpReason, smtpTransport } from '../lib/smtp.js';
import { WA_TEMPLATES } from '../lib/whatsappTemplates.js';
import { GSTIN_RE } from '../lib/gst.js';

export const integrationRouter = express.Router();
integrationRouter.use(requireFirebaseAuth, requireActiveMembership);

const overview = async (req) => {
  const settings = await loadSettings(req.auth.businessId);
  const biz = req.auth.membership.business;
  return {
    settings: settings.status,
    channels: channelStatus(settings),
    ready: { payments: Boolean(razorpayCredentials(settings, biz.razorpayKeyId)), webhook: Boolean(settings.values.RAZORPAY_WEBHOOK_SECRET), assistant: Boolean(assistantConfig(settings)), upi: Boolean(biz.upiId || biz.bankAccountNo), gst: Boolean(GSTIN_RE.test(biz.gstin || '') && biz.address && biz.pincode) },
    verified: { payments: settings.internal.VERIFIED_PAYMENTS, email: settings.internal.VERIFIED_EMAIL, whatsapp: settings.internal.VERIFIED_WHATSAPP, sms: settings.internal.VERIFIED_SMS, assistant: settings.internal.VERIFIED_ASSISTANT },
    lastPaymentEvent: settings.internal.RAZORPAY_LAST_EVENT,
    autoSend: settings.internal.AUTO_SEND === 'on',
    autoSendLast: settings.internal.AUTO_SEND_LAST,
    assistantProvider: assistantConfig(settings)?.provider || null,
    firebaseReady: getApps().length > 0,
    smsVars: Object.fromEntries(Object.entries(WA_TEMPLATES).map(([k, t]) => [k, t.vars])),
    webhookPath: `/api/payments/razorpay/webhook/${biz.id}`,
    autoSettle: Boolean(biz.autoMarkPaidOnWebhook),
    canSaveSecrets: canEncrypt(),
    dedicatedKey: usesDedicatedKey(),
    schedulerReady: process.env.VERCEL ? Boolean(process.env.CRON_SECRET) : process.env.ENABLE_SCHEDULER === 'true',
  };
};

integrationRouter.get('/', requireRole('OWNER'), handle(async (req, res) => res.json(await overview(req))));

integrationRouter.patch('/', requireRole('OWNER'), handle(async (req, res) => {
  // zod 4 records with enum keys are exhaustive, so validate only the keys that were sent.
  const body = parse(z.object({ values: z.record(z.string(), z.string().max(400, 'That value is too long.')).default({}), autoSettle: z.boolean().optional(), autoSend: z.boolean().optional(), newWebhookSecret: z.boolean().optional() }), req.body);
  let webhookSecret;
  if (body.newWebhookSecret) body.values.RAZORPAY_WEBHOOK_SECRET = webhookSecret = crypto.randomBytes(24).toString('base64url');
  await prisma.$transaction((tx) => saveSettings(req.auth.businessId, body.values, tx));
  if (body.autoSend !== undefined) await setInternal(req.auth.businessId, 'AUTO_SEND', body.autoSend ? 'on' : 'off');
  if (body.autoSettle !== undefined) {
    req.auth.membership.business = await prisma.business.update({ where: { id: req.auth.businessId }, data: { autoMarkPaidOnWebhook: body.autoSettle } });
  }
  // A generated webhook secret is returned this once so it can be pasted into Razorpay.
  res.json({ ...(await overview(req)), ...(webhookSecret ? { webhookSecret } : {}) });
}));

const testSchema = z.object({ channel: z.enum(['EMAIL', 'WHATSAPP', 'SMS']), to: z.string().trim().min(3).max(120), kind: z.enum(Object.keys(WA_TEMPLATES)).default('PAYMENT_CONFIRMATION') });
integrationRouter.post('/test', requireRole('OWNER'), handle(async (req, res) => {
  const { channel, to, kind } = parse(testSchema, req.body);
  const business = req.auth.membership.business;
  try {
    await deliver({ businessId: business.id, businessName: business.name, channel, to, subject: `Test message from ${business.name}`, text: 'This is a test message from Bizora. Your connection works.', kind, vars: { ...Object.fromEntries(WA_TEMPLATES[kind].vars.map((v, i) => [v, WA_TEMPLATES[kind].example[i]])), business: business.name } });
    await setInternal(business.id, `VERIFIED_${channel}`, new Date().toISOString());
  } catch (err) {
    throw fail(422, err.message, 'TEST_FAILED');
  }
  res.json({ ok: true });
}));

const graph = async (settings, path, init) => {
  const res = await fetch(`${GRAPH}/${path}`, { ...init, headers: { Authorization: `Bearer ${settings.values.WHATSAPP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.error_user_msg || data?.error?.message || `Meta returned ${res.status}`);
  return data;
};

// Each check is a real call to the service with the saved values. None of them messages or charges anyone.
const CHECKS = {
  async payments(req, s) {
    const c = razorpayCredentials(s, req.auth.membership.business.razorpayKeyId);
    if (!c) throw new Error('Save the key ID and key secret first.');
    const { live } = await checkRazorpay(c);
    return live ? 'Connected to your live Razorpay account.' : 'Connected in test mode. No real money moves until you use live keys.';
  },
  async email(req, s) {
    const { emailProvider, EMAIL } = channelStatus(s);
    if (!EMAIL) throw new Error('Finish the email details first.');
    if (emailProvider !== 'smtp') return 'Details saved. Send yourself a test email to confirm delivery.';
    const t = await smtpTransport({ host: s.values.SMTP_HOST, port: s.values.SMTP_PORT, user: s.values.SMTP_USER, password: s.values.SMTP_PASSWORD });
    try {
      await t.verify();
    } catch (err) {
      throw new Error(smtpReason(err));
    } finally {
      t.close();
    }
    return `Signed in to ${s.values.SMTP_USER}.`;
  },
  async whatsapp(req, s) {
    if (!channelStatus(s).WHATSAPP) throw new Error('Save the phone number ID and access token first.');
    const d = await graph(s, `${encodeURIComponent(s.values.WHATSAPP_PHONE_NUMBER_ID)}?fields=display_phone_number,verified_name`);
    return `Connected to ${d.verified_name || 'your number'} (${d.display_phone_number}).`;
  },
  async sms(req, s) {
    const { smsProvider, SMS } = channelStatus(s);
    if (!SMS) throw new Error('Finish the SMS details first.');
    if (smsProvider === 'msg91') return 'Details saved. Send yourself a test message to confirm delivery.';
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(s.values.TWILIO_ACCOUNT_SID)}.json`, { headers: { Authorization: `Basic ${Buffer.from(`${s.values.TWILIO_ACCOUNT_SID}:${s.values.TWILIO_AUTH_TOKEN}`).toString('base64')}` }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error('Twilio did not accept this account SID and token.');
    return 'Connected to your Twilio account.';
  },
  async assistant(req, s) {
    const ai = assistantConfig(s);
    if (!ai) throw new Error('Save an API key first.');
    try {
      const { model } = await checkAssistant(ai);
      if (ai.provider === 'gemini' && model !== ai.model) await prisma.integrationSetting.upsert({ where: { businessId_key: { businessId: req.auth.businessId, key: 'GEMINI_MODEL' } }, update: { value: model }, create: { businessId: req.auth.businessId, key: 'GEMINI_MODEL', value: model } });
      return `Connected. Answers will be written by ${model}.`;
    } catch (err) {
      throw new Error(describeAiError(err));
    }
  },
};
// Checks that only confirm the details are filled in do not count as proof; a delivered test message does.
const PROVES = (service, s) => !(service === 'email' && channelStatus(s).emailProvider !== 'smtp') && !(service === 'sms' && channelStatus(s).smsProvider === 'msg91');

integrationRouter.post('/verify/:service', requireRole('OWNER'), handle(async (req, res) => {
  const { service } = req.params;
  if (!Object.hasOwn(CHECKS, service)) throw fail(404, 'Unknown service.');
  const settings = await loadSettings(req.auth.businessId);
  let message;
  try {
    message = await CHECKS[service](req, settings);
  } catch (err) {
    throw fail(422, err.name === 'TimeoutError' ? 'The service did not respond in time. Try again.' : err.message, 'CHECK_FAILED');
  }
  if (PROVES(service, settings)) await setInternal(req.auth.businessId, `VERIFIED_${service.toUpperCase()}`, new Date().toISOString());
  res.json({ message, ...(await overview(req)) });
}));

// Guided setup: the key is tried first and saved only if it works, so a mistyped key never replaces a good one.
integrationRouter.post('/assistant-key', requireRole('OWNER'), handle(async (req, res) => {
  const { provider, key } = parse(z.object({ provider: z.enum(['gemini', 'claude']), key: z.string().trim().min(20, 'That key looks too short. Copy the whole key and paste it again.').max(400).regex(/^\S+$/, 'A key has no spaces. Copy only the key.') }), req.body);
  if (!canEncrypt()) throw fail(503, 'Keys cannot be saved yet. Set APP_ENCRYPTION_KEY on the server first.');
  let model;
  try {
    ({ model } = await checkAssistant({ provider, apiKey: key }));
  } catch (err) {
    throw fail(422, ['TimeoutError', 'TypeError'].includes(err.name) ? 'Could not reach the AI service. Check the internet connection and try again.' : describeAiError(err), 'CHECK_FAILED');
  }
  const { businessId } = req.auth;
  await prisma.$transaction((tx) => saveSettings(businessId, { ASSISTANT_PROVIDER: provider, ...(provider === 'gemini' ? { GEMINI_API_KEY: key, GEMINI_MODEL: model } : { ANTHROPIC_API_KEY: key }) }, tx));
  await setInternal(businessId, 'VERIFIED_ASSISTANT', new Date().toISOString());
  res.json({ model });
}));

integrationRouter.get('/gemini-models', requireRole('OWNER'), handle(async (req, res) => {
  const { values } = await loadSettings(req.auth.businessId);
  if (!values.GEMINI_API_KEY) return res.json({ models: [] });
  try {
    return res.json({ models: await listGeminiModels(values.GEMINI_API_KEY) });
  } catch (err) {
    throw fail(422, describeAiError(err));
  }
}));

const waTemplates = async (settings) => {
  const { WHATSAPP_BUSINESS_ACCOUNT_ID: waba, WHATSAPP_TEMPLATE_LANG: lang } = settings.values;
  if (!waba || !channelStatus(settings).WHATSAPP) throw fail(409, 'Save the WhatsApp details, including the business account ID, first.');
  const { data = [] } = await graph(settings, `${encodeURIComponent(waba)}/message_templates?fields=name,status,language,rejected_reason&limit=200`).catch((err) => { throw fail(422, err.message); });
  return Object.entries(WA_TEMPLATES).map(([kind, t]) => {
    const found = data.find((d) => d.name === t.name && d.language === (lang || 'en'));
    return { kind, name: t.name, body: t.body, status: found?.status || 'NOT_SUBMITTED', reason: found?.rejected_reason && found.rejected_reason !== 'NONE' ? found.rejected_reason : null };
  });
};
integrationRouter.get('/whatsapp/templates', requireRole('OWNER'), handle(async (req, res) => res.json({ templates: await waTemplates(await loadSettings(req.auth.businessId)) })));
integrationRouter.post('/whatsapp/templates', requireRole('OWNER'), handle(async (req, res) => {
  const settings = await loadSettings(req.auth.businessId);
  const errors = [];
  for (const { kind, status } of await waTemplates(settings)) {
    if (status !== 'NOT_SUBMITTED') continue;
    const t = WA_TEMPLATES[kind];
    await graph(settings, `${encodeURIComponent(settings.values.WHATSAPP_BUSINESS_ACCOUNT_ID)}/message_templates`, {
      method: 'POST',
      body: JSON.stringify({ name: t.name, language: settings.values.WHATSAPP_TEMPLATE_LANG || 'en', category: t.category, parameter_format: 'positional', components: [{ type: 'BODY', text: t.body, example: { body_text: [t.example] } }] }),
    }).catch((err) => errors.push(`${t.name}: ${err.message}`));
  }
  if (errors.length) throw fail(422, errors.join(' '));
  res.status(201).json({ templates: await waTemplates(settings) });
}));

integrationRouter.post('/payment-link/:invoiceId', requireRole('OWNER', 'MANAGER', 'SALES'), handle(async (req, res) => {
  const business = req.auth.membership.business;
  const invoice = await prisma.invoice.findFirst({ where: { id: req.params.invoiceId, businessId: business.id }, include: { customer: true } });
  if (!invoice) throw fail(404, 'Invoice not found.');
  if (!['UNPAID', 'PARTIAL'].includes(invoice.status)) throw fail(409, 'Only an issued invoice with a balance can have a payment link.');
  const credentials = razorpayCredentials(await loadSettings(business.id), business.razorpayKeyId);
  if (!credentials) throw fail(409, 'Online payments are not set up. The owner can connect Razorpay in the Setup centre.', 'GATEWAY_NOT_CONFIGURED');
  res.json(await createPaymentLink({ credentials, business, invoice }));
}));
