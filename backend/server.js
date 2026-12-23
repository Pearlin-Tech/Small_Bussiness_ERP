import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { prisma } from './src/lib/prisma.js';
import { firebaseAuth, isFirebaseAdminConfigured } from './src/lib/firebaseAdmin.js';
import { requireFirebaseAuth } from './src/middleware/auth.js';
import { requireActiveMembership, requireRole, ROLE_MODULES } from './src/middleware/rbac.js';
import { erpRouter } from './src/routes/erpRoutes.js';
import { payrollRouter } from './src/routes/payrollRoutes.js';
import { warehouseRouter } from './src/routes/warehouseRoutes.js';
import { accountingRouter } from './src/routes/accountingRoutes.js';
import { buildInviteEmailHtml, sendMail } from './src/lib/mailer.js';
import { createRateLimiter } from './src/middleware/rateLimit.js';

const app = express();
app.disable('x-powered-by');

const allowedOrigin = process.env.CORS_ORIGIN || (process.env.VERCEL ? true : 'http://localhost:5173');
app.use(
  cors({
    origin: allowedOrigin,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Business-Id', 'Idempotency-Key'],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })
);
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (req.originalUrl?.startsWith('/api/payments/razorpay/webhook')) {
        req.rawBody = buf;
      }
    },
  })
);

// Security headers (no stack traces, clickjacking, MIME sniffing, or proxy caching of tenant data)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  if (req.path === '/api/public/reviews') {
    res.setHeader('Cache-Control', 'public, max-age=30');
  } else {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
  }
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Rate limiting across all /api routes (120 req/min per IP)
app.use('/api', createRateLimiter({ windowMs: 60_000, max: 120 }));
// Tighter limit on sensitive OTP deletion routes (10 req / 15 min per IP)
app.use('/api/danger', createRateLimiter({ windowMs: 15 * 60_000, max: 10, message: 'Too many verification attempts. Wait 15 minutes.' }));

// Structured request timing & error logging (no secrets or request bodies logged)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    if (res.statusCode >= 500 || ms > 2000) {
      console.warn(`[bizora-api] ${req.method} ${req.originalUrl.split('?')[0]} -> ${res.statusCode} (${ms}ms)`);
    }
  });
  next();
});

const PORT = Number(process.env.PORT) || 5001;
const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

// Public health & DB readiness check (no secrets exposed)
app.get('/api/health', async (_req, res) => {
  let dbReachable = false;
  let dbLatencyMs = null;
  if (hasDatabaseUrl) {
    const t0 = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbReachable = true;
      dbLatencyMs = Date.now() - t0;
    } catch (err) {
      console.error('[health] DB ping failed:', err?.code || err?.message);
    }
  }
  const ok = !hasDatabaseUrl || dbReachable;
  res.status(ok ? 200 : 503).json({
    ok,
    service: 'bizora-api',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      provider: 'postgresql',
      orm: 'prisma',
      configured: hasDatabaseUrl,
      reachable: dbReachable,
      latencyMs: dbLatencyMs,
    },
    firebaseAdmin: {
      configured: isFirebaseAdminConfigured,
    },
  });
});

// Public customer reviews for the homepage (never exposes emails or internal IDs)
app.get('/api/public/reviews', async (_req, res) => {
  try {
    const rows = await prisma.feedback.findMany({
      where: { kind: 'REVIEW' },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: {
        id: true,
        businessName: true,
        userName: true,
        rating: true,
        message: true,
        createdAt: true,
      },
    });
    return res.json({ reviews: rows });
  } catch (err) {
    console.error('Public reviews error:', err?.message);
    return res.json({ reviews: [] });
  }
});

// Authenticated review / complaint submission from Settings
const feedbackSchema = z.object({
  kind: z.enum(['REVIEW', 'COMPLAINT']),
  rating: z.number().int().min(1).max(5).optional(),
  subject: z.string().trim().max(120).optional(),
  message: z.string().trim().min(5, 'Please write at least 5 characters.').max(1000),
});

app.post('/api/feedback', requireFirebaseAuth, requireActiveMembership, async (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Please check your message.' });
  }
  try {
    const saved = await prisma.feedback.create({
      data: {
        businessId: req.auth.businessId,
        businessName: req.auth.membership.business.name,
        userId: req.auth.user.id,
        userName: req.auth.user.name,
        userEmail: req.auth.user.email,
        kind: parsed.data.kind,
        rating: parsed.data.kind === 'REVIEW' ? (parsed.data.rating ?? 5) : null,
        subject: parsed.data.subject || null,
        message: parsed.data.message,
      },
    });
    if (parsed.data.kind === 'COMPLAINT') {
      const notifyTo = process.env.SUPPORT_EMAIL || process.env.MAIL_FROM;
      if (notifyTo) {
        const safeSubj = (parsed.data.subject || 'New issue report').replace(/[<>]/g, '');
        const safeMsg = parsed.data.message.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        await sendMail({
          to: notifyTo,
          subject: `[Bizora Support] ${safeSubj} — ${req.auth.membership.business.name}`,
          html: `<p><strong>Business:</strong> ${req.auth.membership.business.name}</p>
                 <p><strong>From:</strong> ${req.auth.user.name} (${req.auth.user.email})</p>
                 <p><strong>Subject:</strong> ${safeSubj}</p>
                 <p style="white-space:pre-wrap">${safeMsg}</p>`,
        }).catch((e) => console.error('Support mail warning:', e?.message));
      }
      console.warn(`[bizora-support] Issue from ${req.auth.user.email} (${req.auth.membership.business.name}): ${parsed.data.subject || 'No subject'}`);
    }

    return res.status(201).json({
      ok: true,
      id: saved.id,
      message: parsed.data.kind === 'REVIEW'
        ? 'Thank you for your review! It is now visible on the homepage.'
        : 'Your report has been saved and sent to our support team.',
    });
  } catch (err) {
    console.error('Feedback save error:', err?.message);
    return res.status(500).json({ error: 'SAVE_FAILED', message: 'Something went wrong while sending your message. Please contact your administrator.' });
  }
});

// Explicitly disable legacy password / Google / reset-token login routes.
// Firebase Authentication is the sole sign-in provider.
const legacyAuthDisabled = (_req, res) => {
  res.status(410).json({
    error: 'LEGACY_AUTH_DISABLED',
    message: 'Password and token login routes are disabled. Use Firebase Authentication.',
  });
};
app.all('/api/auth/login', legacyAuthDisabled);
app.all('/api/auth/register-business', legacyAuthDisabled);
app.all('/api/auth/forgot-password', legacyAuthDisabled);
app.all('/api/auth/reset-password', legacyAuthDisabled);
app.all('/api/auth/logout', legacyAuthDisabled);
app.all('/api/auth/google', legacyAuthDisabled);

// ---------------------------------------------------------------------------
// PHASE 1: Identity, Onboarding, Business Profile & Team Members
// ---------------------------------------------------------------------------

function formatBusinessBasic(b) {
  return {
    id: b.id,
    name: b.name,
    city: b.city,
    address: b.address || '',
    phone: b.phone || '',
    gstin: b.gstin || '',
    logoUrl: b.logoUrl || '',
    currency: b.currency,
    timezone: b.timezone,
    invoicePrefix: b.invoicePrefix,
    invoiceNextNumber: b.invoiceNextNumber ?? 1,
    invoiceFooter: b.invoiceFooter || '',
    poPrefix: b.poPrefix,
    defaultTaxRate: b.defaultTaxRate,
    taxLabel: b.taxLabel || 'GST',
    paymentTerms: b.paymentTerms,
    defaultLowStockThreshold: b.defaultLowStockThreshold ?? 5,
    allowNegativeStock: Boolean(b.allowNegativeStock),
    upiId: b.upiId || '',
    bankName: b.bankName || '',
    bankAccountName: b.bankAccountName || '',
    bankAccountNo: b.bankAccountNo || '',
    bankIfsc: b.bankIfsc || '',
    razorpayKeyId: b.razorpayKeyId || '',
    autoPayQrOnInvoice: b.autoPayQrOnInvoice !== false,
    autoMarkPaidOnWebhook: Boolean(b.autoMarkPaidOnWebhook),
  };
}

// GET /api/me — returns verified user, all memberships, active business & role
app.get('/api/me', requireFirebaseAuth, (req, res) => {
  const { user, memberships, membership } = req.auth;
  res.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      firebaseUid: user.firebaseUid,
    },
    memberships: memberships.map((m) => ({
      id: m.id,
      businessId: m.businessId,
      businessName: m.business.name,
      city: m.business.city,
      role: m.role,
      status: m.status,
      modules: m.modules.length ? m.modules : ROLE_MODULES[m.role] || [],
      lastActiveAt: m.lastActiveAt,
    })),
    activeMembership: membership
      ? {
          id: membership.id,
          businessId: membership.businessId,
          role: membership.role,
          status: membership.status,
          modules: membership.modules.length ? membership.modules : ROLE_MODULES[membership.role] || [],
          business: formatBusinessBasic(membership.business),
        }
      : null,
  });
});

// POST /api/businesses/setup — Owner onboarding (one atomic transaction)
// Blocked if the user already has ANY membership (invited employees never create an unintended business).
const setupSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name must be at least 2 characters').max(120),
  city: z.string().trim().min(2).max(80).optional(),
  ownerName: z.string().trim().min(2).max(100).optional(),
});

app.post('/api/businesses/setup', requireFirebaseAuth, async (req, res) => {
  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: parsed.error.issues[0]?.message || 'Invalid business details.',
    });
  }

  const { user } = req.auth;
  const { businessName, city, ownerName } = parsed.data;

  try {
    // Re-check inside a transaction to prevent duplicates from double clicks or retries
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.businessMembership.findFirst({
        where: { userId: user.id },
        include: { business: true },
      });

      if (existing) {
        return { duplicate: true, membership: existing };
      }

      if (ownerName && ownerName !== user.name) {
        await tx.user.update({ where: { id: user.id }, data: { name: ownerName } });
      }

      const business = await tx.business.create({
        data: {
          name: businessName,
          city: city || 'Ahmedabad',
          currency: 'INR',
          timezone: 'Asia/Kolkata',
        },
      });

      const membership = await tx.businessMembership.create({
        data: {
          userId: user.id,
          businessId: business.id,
          role: 'OWNER',
          status: 'ACTIVE',
          modules: ROLE_MODULES.OWNER,
          lastActiveAt: new Date(),
        },
        include: { business: true },
      });

      return { duplicate: false, membership };
    });

    if (result.duplicate) {
      return res.status(409).json({
        error: 'MEMBERSHIP_ALREADY_EXISTS',
        message: 'This account already belongs to a business workspace.',
      });
    }

    return res.status(201).json({
      business: formatBusinessBasic(result.membership.business),
      membership: {
        id: result.membership.id,
        businessId: result.membership.businessId,
        role: result.membership.role,
        status: result.membership.status,
        modules: result.membership.modules,
      },
    });
  } catch (err) {
    console.error('Business setup error:', err);
    return res.status(500).json({
      error: 'SETUP_FAILED',
      message: 'Failed to create business workspace.',
    });
  }
});

// Basic Business Profile: readable by ALL active roles (needed for invoices & POs), editable by OWNER only.
app.get('/api/business/profile', requireFirebaseAuth, requireActiveMembership, (req, res) => {
  res.json({ business: formatBusinessBasic(req.auth.membership.business) });
});

const businessPatchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
  gstin: z.string().trim().max(30).optional(),
  logoUrl: z
    .string()
    .max(400000, 'Logo file is too large (keep under 250 KB).')
    .refine(
      (v) => v === '' || v.startsWith('data:image/png;base64,') || v.startsWith('data:image/jpeg;base64,') || v.startsWith('data:image/webp;base64,'),
      'Logo must be a PNG, JPG, or WebP image.'
    )
    .optional(),
  currency: z.string().trim().min(3).max(6).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  invoicePrefix: z.string().trim().min(1).max(16).optional(),
  invoiceNextNumber: z.number().int().min(1).max(999999).optional(),
  invoiceFooter: z.string().trim().max(240).optional(),
  poPrefix: z.string().trim().min(1).max(16).optional(),
  defaultTaxRate: z.number().int().min(0).max(28).optional(),
  taxLabel: z.string().trim().min(1).max(24).optional(),
  paymentTerms: z.string().trim().max(40).optional(),
  defaultLowStockThreshold: z.number().int().min(0).max(100000).optional(),
  allowNegativeStock: z.boolean().optional(),
  upiId: z
    .string()
    .trim()
    .max(80)
    .refine((v) => v === '' || /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9.\-_]{2,32}$/.test(v), 'Enter a valid UPI ID (e.g. merchant@okaxis).')
    .optional(),
  bankName: z.string().trim().max(100).optional(),
  bankAccountName: z.string().trim().max(120).optional(),
  bankAccountNo: z.string().trim().max(40).optional(),
  bankIfsc: z
    .string()
    .trim()
    .max(15)
    .transform((v) => v.toUpperCase())
    .refine((v) => v === '' || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), 'Enter a valid 11-character IFSC code.')
    .optional(),
  razorpayKeyId: z.string().trim().max(80).optional(),
  autoPayQrOnInvoice: z.boolean().optional(),
  autoMarkPaidOnWebhook: z.boolean().optional(),
});

// Gateway status endpoint (OWNER only) — reports YES/NO only, never secret values
app.get('/api/payments/gateway-status', requireFirebaseAuth, requireActiveMembership, requireRole('OWNER'), (_req, res) => {
  res.json({
    razorpayKeyIdEnvConfigured: Boolean(process.env.RAZORPAY_KEY_ID),
    razorpayKeySecretConfigured: Boolean(process.env.RAZORPAY_KEY_SECRET),
    razorpayWebhookSecretConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
    supportEmailConfigured: Boolean(process.env.SUPPORT_EMAIL || process.env.MAIL_FROM),
    emailProviderConfigured: Boolean(process.env.RESEND_API_KEY),
    webhookPath: '/api/payments/razorpay/webhook',
  });
});

// Server-to-server Razorpay webhook (HMAC-SHA256 verified, idempotent auto-settlement)
app.post('/api/payments/razorpay/webhook', async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(503).json({ error: 'WEBHOOK_NOT_CONFIGURED', message: 'Payment webhook secret is not configured.' });
  }
  const sig = req.headers['x-razorpay-signature'];
  const raw = req.rawBody;
  if (typeof sig !== 'string' || !raw) {
    return res.status(400).json({ error: 'MISSING_SIGNATURE', message: 'Missing webhook signature.' });
  }
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'INVALID_SIGNATURE', message: 'Invalid webhook signature.' });
  }

  try {
    const event = req.body?.event;
    if (event !== 'payment.captured' && event !== 'payment_link.paid') {
      return res.json({ ok: true, ignored: true });
    }
    const entity = req.body?.payload?.payment?.entity;
    const invoiceId = entity?.notes?.invoiceId;
    const businessId = entity?.notes?.businessId;
    const amountP = Number(entity?.amount || 0);
    const rzpPaymentId = String(entity?.id || '');
    if (!invoiceId || !businessId || !rzpPaymentId || amountP <= 0) {
      return res.json({ ok: true, skipped: 'Missing invoice metadata' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const biz = await tx.business.findUnique({ where: { id: businessId } });
      if (!biz || !biz.autoMarkPaidOnWebhook) return { skipped: 'Auto-settle disabled' };

      const existing = await tx.payment.findFirst({ where: { businessId, idempotencyKey: `rzp:${rzpPaymentId}` } });
      if (existing) return { deduplicated: true };

      const inv = await tx.invoice.findFirst({ where: { id: invoiceId, businessId }, include: { customer: true } });
      if (!inv || inv.status === 'CANCELLED' || inv.status === 'DRAFT') return { skipped: 'Invoice ineligible' };

      const remaining = Math.max(0, inv.totalP - inv.paidAmountP);
      const allocP = Math.min(amountP, remaining);
      const count = await tx.payment.count({ where: { businessId } });
      const payment = await tx.payment.create({
        data: {
          businessId,
          customerId: inv.customerId,
          ref: `RCPT-${String(count + 1).padStart(4, '0')}`,
          partyName: inv.customer?.name || 'Customer',
          type: 'INCOMING',
          method: 'UPI',
          amountP,
          allocation: inv.number,
          reference: rzpPaymentId,
          notes: 'Auto-recorded via verified payment webhook',
          idempotencyKey: `rzp:${rzpPaymentId}`,
          createdByName: 'Payment Webhook',
          status: 'COMPLETED',
        },
      });
      if (allocP > 0) {
        await tx.paymentAllocation.create({ data: { businessId, paymentId: payment.id, invoiceId: inv.id, amountP: allocP } });
        const nextPaid = inv.paidAmountP + allocP;
        await tx.invoice.update({
          where: { id: inv.id },
          data: { paidAmountP: nextPaid, status: nextPaid >= inv.totalP ? 'PAID' : 'PARTIAL' },
        });
      }
      return { ok: true, paymentId: payment.id };
    });

    return res.json({ ok: true, ...result });
  } catch (err) {
    console.error('Razorpay webhook error:', err?.message);
    return res.status(500).json({ error: 'WEBHOOK_FAILED', message: 'Could not process webhook event.' });
  }
});

app.patch(
  '/api/business/profile',
  requireFirebaseAuth,
  requireActiveMembership,
  requireRole('OWNER'),
  async (req, res) => {
    const parsed = businessPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid business profile fields.',
      });
    }
    try {
      const updated = await prisma.business.update({
        where: { id: req.auth.businessId },
        data: parsed.data,
      });
      return res.json({ business: formatBusinessBasic(updated) });
    } catch (err) {
      console.error('Business update error:', err);
      return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not save business settings.' });
    }
  }
);

// GET /api/team — OWNER only
app.get(
  '/api/team',
  requireFirebaseAuth,
  requireActiveMembership,
  requireRole('OWNER'),
  async (req, res) => {
    try {
      const rows = await prisma.businessMembership.findMany({
        where: { businessId: req.auth.businessId },
        include: { user: { select: { id: true, name: true, email: true, firebaseUid: true } } },
        orderBy: { createdAt: 'asc' },
      });
      res.json({
        members: rows.map((m) => ({
          id: m.id,
          userId: m.userId,
          name: m.user.name,
          email: m.user.email,
          role: m.role,
          status: m.status,
          modules: m.modules.length ? m.modules : ROLE_MODULES[m.role] || [],
          lastActiveAt: m.lastActiveAt,
          createdAt: m.createdAt,
        })),
      });
    } catch (err) {
      console.error('List team error:', err);
      res.status(500).json({ error: 'TEAM_LOAD_FAILED', message: 'Could not load team members.' });
    }
  }
);

// POST /api/team/invite — OWNER only (also optionally creates linked HR & Payroll Employee record)
const inviteSchema = z.object({
  name: z.string().trim().min(2, 'Employee name is required.').max(100),
  email: z.string().trim().email('Valid work email is required.').max(160),
  role: z.enum(['MANAGER', 'SALES', 'PURCHASING']),
  modules: z.array(z.string()).optional(),
  addToPayroll: z.boolean().optional(),
  department: z.string().trim().max(60).optional(),
  roleTitle: z.string().trim().max(80).optional(),
  baseSalary: z.number().finite().min(0).optional(),
  allowance: z.number().finite().min(0).optional(),
  deduction: z.number().finite().min(0).optional(),
});

app.post(
  '/api/team/invite',
  requireFirebaseAuth,
  requireActiveMembership,
  requireRole('OWNER'),
  async (req, res) => {
    const parsed = inviteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid invitation details.',
      });
    }

    const email = parsed.data.email.toLowerCase();
    const { name, role } = parsed.data;
    const assignedModules = parsed.data.modules?.length ? parsed.data.modules : ROLE_MODULES[role];

    try {
      // 1. Find or create Firebase Auth user via Admin SDK
      let fbUser;
      let shouldSendPasswordSetup = false;
      try {
        fbUser = await firebaseAuth.getUserByEmail(email);
        shouldSendPasswordSetup = !fbUser.emailVerified;
      } catch (err) {
        if (err.code === 'auth/user-not-found') {
          fbUser = await firebaseAuth.createUser({
            email,
            displayName: name,
            emailVerified: false,
            disabled: false,
          });
          shouldSendPasswordSetup = true;
        } else {
          throw err;
        }
      }

      // 2. Create/find User + BusinessMembership (INVITED) atomically, preventing duplicates
      const membership = await prisma.$transaction(async (tx) => {
        let user = await tx.user.findUnique({ where: { email } });
        if (!user) {
          user = await tx.user.create({
            data: { email, name, firebaseUid: fbUser.uid },
          });
        } else if (!user.firebaseUid) {
          user = await tx.user.update({
            where: { id: user.id },
            data: { firebaseUid: fbUser.uid },
          });
        }

        const existing = await tx.businessMembership.findUnique({
          where: { userId_businessId: { userId: user.id, businessId: req.auth.businessId } },
        });
        if (existing) {
          const dupErr = new Error('DUPLICATE_MEMBERSHIP');
          dupErr.code = 'DUPLICATE_MEMBERSHIP';
          throw dupErr;
        }

        const createdMem = await tx.businessMembership.create({
          data: {
            userId: user.id,
            businessId: req.auth.businessId,
            role,
            status: 'INVITED',
            modules: assignedModules,
          },
          include: { user: { select: { id: true, name: true, email: true } } },
        });

        // Auto-link into HR & Payroll inside the same transaction
        if (parsed.data.addToPayroll !== false) {
          const roleLabelsMap = { MANAGER: 'Manager', SALES: 'Sales Staff', PURCHASING: 'Purchasing Staff' };
          const defaultDept = role === 'SALES' ? 'Sales' : role === 'PURCHASING' ? 'Operations' : 'Management';
          await tx.employee.upsert({
            where: { businessId_userId: { businessId: req.auth.businessId, userId: user.id } },
            update: {
              name,
              email,
              active: true,
              ...(parsed.data.roleTitle ? { roleTitle: parsed.data.roleTitle } : {}),
              ...(parsed.data.department ? { department: parsed.data.department } : {}),
              ...(parsed.data.baseSalary !== undefined ? { baseSalaryP: Math.round(parsed.data.baseSalary * 100) } : {}),
              ...(parsed.data.allowance !== undefined ? { allowanceP: Math.round(parsed.data.allowance * 100) } : {}),
              ...(parsed.data.deduction !== undefined ? { deductionP: Math.round(parsed.data.deduction * 100) } : {}),
            },
            create: {
              businessId: req.auth.businessId,
              userId: user.id,
              name,
              email,
              roleTitle: parsed.data.roleTitle || roleLabelsMap[role] || role,
              department: parsed.data.department || defaultDept,
              baseSalaryP: Math.round((parsed.data.baseSalary ?? 0) * 100),
              allowanceP: Math.round((parsed.data.allowance ?? 0) * 100),
              deductionP: Math.round((parsed.data.deduction ?? 0) * 100),
              active: true,
            },
          });
        }

        return createdMem;
      });

      // 3. Send branded invitation email with Firebase password setup link (if RESEND_API_KEY is set)
      const roleLabels = { MANAGER: 'Manager', SALES: 'Sales Staff', PURCHASING: 'Purchasing Staff' };
      let inviteMailSent = false;
      if (shouldSendPasswordSetup) {
        try {
          const setupLink = await firebaseAuth.generatePasswordResetLink(email);
          const sent = await sendMail({
            to: email,
            subject: `You're invited to ${req.auth.membership.business.name} on Bizora`,
            html: buildInviteEmailHtml({
              employeeName: name,
              businessName: req.auth.membership.business.name,
              roleLabel: roleLabels[role] || role,
              setupLink,
            }),
          });
          inviteMailSent = sent.sent;
        } catch (mailErr) {
          console.error('Branded invite email error:', mailErr.message);
        }
      }

      return res.status(201).json({
        member: {
          id: membership.id,
          userId: membership.userId,
          name: membership.user.name,
          email: membership.user.email,
          role: membership.role,
          status: membership.status,
          modules: membership.modules,
          lastActiveAt: membership.lastActiveAt,
        },
        inviteMailSent,
        shouldSendPasswordSetup: shouldSendPasswordSetup && !inviteMailSent,
      });
    } catch (err) {
      if (err.code === 'DUPLICATE_MEMBERSHIP') {
        return res.status(409).json({
          error: 'DUPLICATE_MEMBERSHIP',
          message: 'This email is already a member of this business.',
        });
      }
      console.error('Invite error:', err);
      return res.status(500).json({ error: 'INVITE_FAILED', message: 'Could not invite employee.' });
    }
  }
);

// PATCH /api/team/:membershipId — OWNER only (role change, suspend, reactivate)
const patchMemberSchema = z.object({
  role: z.enum(['OWNER', 'MANAGER', 'SALES', 'PURCHASING']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  modules: z.array(z.string()).optional(),
});

app.patch(
  '/api/team/:membershipId',
  requireFirebaseAuth,
  requireActiveMembership,
  requireRole('OWNER'),
  async (req, res) => {
    const parsed = patchMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid member update.',
      });
    }

    const { membershipId } = req.params;
    try {
      const target = await prisma.businessMembership.findFirst({
        where: { id: membershipId, businessId: req.auth.businessId },
        include: { user: { select: { id: true, name: true, email: true } } },
      });

      if (!target) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Team member not found in this business.' });
      }

      // Owner cannot suspend themselves
      if (target.userId === req.auth.user.id && parsed.data.status === 'SUSPENDED') {
        return res.status(400).json({
          error: 'CANNOT_SUSPEND_SELF',
          message: 'You cannot suspend your own owner account.',
        });
      }

      // Protect the last active OWNER from demotion or suspension
      const demotingOwner =
        target.role === 'OWNER' &&
        ((parsed.data.role && parsed.data.role !== 'OWNER') || parsed.data.status === 'SUSPENDED');

      if (demotingOwner) {
        const activeOwners = await prisma.businessMembership.count({
          where: { businessId: req.auth.businessId, role: 'OWNER', status: 'ACTIVE' },
        });
        if (activeOwners <= 1) {
          return res.status(400).json({
            error: 'LAST_OWNER_PROTECTED',
            message: 'A business must keep at least one active owner.',
          });
        }
      }

      const updated = await prisma.businessMembership.update({
        where: { id: target.id },
        data: {
          ...(parsed.data.role ? { role: parsed.data.role, modules: parsed.data.modules || ROLE_MODULES[parsed.data.role] } : {}),
          ...(parsed.data.status ? { status: parsed.data.status } : {}),
          ...(parsed.data.modules && !parsed.data.role ? { modules: parsed.data.modules } : {}),
        },
        include: { user: { select: { id: true, name: true, email: true } } },
      });

      // Keep linked HR & Payroll Employee active state in sync with Team status
      if (parsed.data.status === 'SUSPENDED' || parsed.data.status === 'ACTIVE') {
        await prisma.employee.updateMany({
          where: { businessId: req.auth.businessId, userId: target.userId },
          data: { active: parsed.data.status === 'ACTIVE' },
        });
      }

      return res.json({
        member: {
          id: updated.id,
          userId: updated.userId,
          name: updated.user.name,
          email: updated.user.email,
          role: updated.role,
          status: updated.status,
          modules: updated.modules,
          lastActiveAt: updated.lastActiveAt,
        },
      });
    } catch (err) {
      console.error('Update member error:', err);
      return res.status(500).json({ error: 'UPDATE_FAILED', message: 'Could not update team member.' });
    }
  }
);

// PHASE 2 & 3: Persistent, tenant-isolated, transactional ERP module routes
app.use('/api/payroll', payrollRouter);
app.use('/api/warehouses', warehouseRouter);
app.use('/api/accounting', accountingRouter);
app.use('/api', erpRouter);

// Final error handler (hides internal stack traces from responses)
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'INVALID_JSON', message: 'Invalid request format.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'PAYLOAD_TOO_LARGE', message: 'Uploaded data is too large.' });
  }
  console.error('Unhandled API error:', err?.message || err);
  res.status(err?.status || 500).json({
    error: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred. Please contact your administrator.',
  });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Bizora API listening on http://localhost:${PORT}`);
    console.log(`DATABASE_URL configured: ${hasDatabaseUrl ? 'YES' : 'NO'}`);
    console.log(`Firebase Admin configured: ${isFirebaseAdminConfigured ? 'YES' : 'NO'}`);
  });
}

export default app;
