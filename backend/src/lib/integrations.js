// Integration settings: what can be configured, and how a value is resolved (business setting, then server .env).
import { prisma } from './prisma.js';
import { decryptSecret, encryptSecret } from './secretBox.js';

export const SETTING_DEFS = {
  RAZORPAY_KEY_ID: { group: 'payments', label: 'Key ID', env: 'RAZORPAY_KEY_ID' },
  RAZORPAY_KEY_SECRET: { group: 'payments', label: 'Key secret', secret: true, env: 'RAZORPAY_KEY_SECRET' },
  // The webhook secret has no .env fallback here: a shared secret must not authenticate another tenant's events.
  RAZORPAY_WEBHOOK_SECRET: { group: 'payments', label: 'Webhook secret', secret: true },
  EMAIL_PROVIDER: { group: 'email', label: 'Provider', options: ['smtp', 'firebase', 'resend'] },
  SMTP_HOST: { group: 'email', label: 'Mail server' },
  SMTP_PORT: { group: 'email', label: 'Port', options: ['465', '587', '2525'] },
  SMTP_USER: { group: 'email', label: 'Mailbox address' },
  SMTP_PASSWORD: { group: 'email', label: 'App password', secret: true },
  EMAIL_FROM: { group: 'email', label: 'From address', env: 'MAIL_FROM' },
  RESEND_API_KEY: { group: 'email', label: 'Resend API key', secret: true, env: 'RESEND_API_KEY' },
  WHATSAPP_PHONE_NUMBER_ID: { group: 'whatsapp', label: 'Phone number ID', env: 'WHATSAPP_PHONE_NUMBER_ID' },
  WHATSAPP_ACCESS_TOKEN: { group: 'whatsapp', label: 'Access token', secret: true, env: 'WHATSAPP_ACCESS_TOKEN' },
  WHATSAPP_BUSINESS_ACCOUNT_ID: { group: 'whatsapp', label: 'WhatsApp Business Account ID' },
  WHATSAPP_TEMPLATE_LANG: { group: 'whatsapp', label: 'Template language' },
  SMS_PROVIDER: { group: 'sms', label: 'Provider', options: ['msg91', 'twilio'] },
  MSG91_AUTH_KEY: { group: 'sms', label: 'MSG91 auth key', secret: true },
  MSG91_TEMPLATE_OVERDUE_REMINDER: { group: 'sms', label: 'Template ID: overdue reminder' },
  MSG91_TEMPLATE_PAYMENT_CONFIRMATION: { group: 'sms', label: 'Template ID: payment confirmation' },
  MSG91_TEMPLATE_LOW_STOCK_DIGEST: { group: 'sms', label: 'Template ID: low stock summary' },
  MSG91_TEMPLATE_CAMPAIGN: { group: 'sms', label: 'Template ID: campaign' },
  TWILIO_ACCOUNT_SID: { group: 'sms', label: 'Account SID', env: 'TWILIO_ACCOUNT_SID' },
  TWILIO_AUTH_TOKEN: { group: 'sms', label: 'Auth token', secret: true, env: 'TWILIO_AUTH_TOKEN' },
  TWILIO_FROM: { group: 'sms', label: 'Sender number', env: 'TWILIO_FROM' },
  ASSISTANT_PROVIDER: { group: 'assistant', label: 'Answers written by', options: ['gemini', 'claude'] },
  GEMINI_API_KEY: { group: 'assistant', label: 'Gemini API key', secret: true, env: 'GEMINI_API_KEY' },
  GEMINI_MODEL: { group: 'assistant', label: 'Gemini model', env: 'GEMINI_MODEL' },
  ANTHROPIC_API_KEY: { group: 'assistant', label: 'Claude API key', secret: true, env: 'ANTHROPIC_API_KEY' },
};

// Written by the server, never by the settings form.
export const INTERNAL_KEYS = ['VERIFIED_PAYMENTS', 'VERIFIED_EMAIL', 'VERIFIED_WHATSAPP', 'VERIFIED_SMS', 'VERIFIED_ASSISTANT', 'RAZORPAY_LAST_EVENT', 'AUTO_SEND', 'AUTO_SEND_LAST'];

/** Which AI service answers for this business: the chosen one, or whichever has a key. */
export function assistantConfig({ values: v }) {
  const has = { gemini: v.GEMINI_API_KEY, claude: v.ANTHROPIC_API_KEY };
  const provider = v.ASSISTANT_PROVIDER || (has.gemini ? 'gemini' : has.claude ? 'claude' : null);
  return provider && has[provider] ? { provider, apiKey: has[provider], model: provider === 'gemini' ? v.GEMINI_MODEL : null } : null;
}

export const setInternal = (businessId, key, value, db = prisma) =>
  db.integrationSetting.upsert({ where: { businessId_key: { businessId, key } }, update: { value }, create: { businessId, key, value } });

const ctx = (businessId, key) => `${businessId}:${key}`;

export async function loadSettings(businessId, db = prisma) {
  const rows = await db.integrationSetting.findMany({ where: { businessId } });
  const saved = new Map(rows.map((r) => [r.key, r]));
  const values = {};
  const status = {};
  for (const [key, def] of Object.entries(SETTING_DEFS)) {
    const row = saved.get(key);
    const own = row ? (row.secret ? decryptSecret(row.value, ctx(businessId, key)) : row.value) : null;
    const env = def.env ? process.env[def.env] || null : null;
    values[key] = own || env || null;
    status[key] = {
      label: def.label,
      group: def.group,
      secret: Boolean(def.secret),
      options: def.options,
      configured: Boolean(values[key]),
      source: own ? 'workspace' : env ? 'server' : null,
      unreadable: Boolean(row?.secret && !own),
      // Secrets only ever expose their last four characters.
      value: def.secret ? (own && row.hint ? `••••${row.hint}` : '') : values[key] || '',
    };
  }
  const internal = Object.fromEntries(INTERNAL_KEYS.map((k) => [k, saved.get(k)?.value || null]));
  return { values, status, internal };
}

/** The Razorpay pair must come from one account: never a workspace key ID with the server's secret. */
export function razorpayCredentials(settings, businessKeyId) {
  const { values, status } = settings;
  if (status.RAZORPAY_KEY_SECRET.source === 'workspace') {
    const keyId = status.RAZORPAY_KEY_ID.source === 'workspace' ? values.RAZORPAY_KEY_ID : businessKeyId;
    return keyId ? { keyId, keySecret: values.RAZORPAY_KEY_SECRET } : null;
  }
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  return keyId && keySecret ? { keyId, keySecret } : null;
}

export async function saveSettings(businessId, patch, db = prisma) {
  const touched = new Set(Object.keys(patch).map((k) => SETTING_DEFS[k]?.group).filter(Boolean));
  // A changed key has not been checked yet, so the old "working" mark no longer applies.
  if (touched.size) await db.integrationSetting.deleteMany({ where: { businessId, key: { in: [...touched].map((g) => `VERIFIED_${g.toUpperCase()}`) } } });
  for (const [key, raw] of Object.entries(patch)) {
    const def = SETTING_DEFS[key];
    if (!def) throw Object.assign(new Error(`Unknown setting ${key}.`), { status: 400 });
    const value = String(raw ?? '').trim();
    if (!value) {
      await db.integrationSetting.deleteMany({ where: { businessId, key } });
      continue;
    }
    if (def.options && !def.options.includes(value)) throw Object.assign(new Error(`Choose a valid ${def.label.toLowerCase()}.`), { status: 400 });
    const data = {
      value: def.secret ? encryptSecret(value, ctx(businessId, key)) : value,
      secret: Boolean(def.secret),
      hint: def.secret && value.length >= 12 ? value.slice(-4) : null,
    };
    await db.integrationSetting.upsert({ where: { businessId_key: { businessId, key } }, update: data, create: { businessId, key, ...data } });
  }
}
