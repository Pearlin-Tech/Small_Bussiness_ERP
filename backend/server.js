import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { prisma } from './src/lib/prisma.js';
import { firebaseAuth, isFirebaseAdminConfigured } from './src/lib/firebaseAdmin.js';
import { requireFirebaseAuth } from './src/middleware/auth.js';
import { requireActiveMembership, requireRole, ROLE_MODULES } from './src/middleware/rbac.js';
import { erpRouter } from './src/routes/erpRoutes.js';
import { buildInviteEmailHtml, sendMail } from './src/lib/mailer.js';
import { createRateLimiter } from './src/middleware/rateLimit.js';

const app = express();
app.disable('x-powered-by');

const allowedOrigin = process.env.CORS_ORIGIN || (process.env.VERCEL ? true : 'http://localhost:5173');
app.use(
  cors({
    origin: allowedOrigin,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Business-Id'],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })
);
app.use(express.json({ limit: '1mb' }));

// Security headers (no stack traces, clickjacking, or MIME sniffing)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Rate limiting across all /api routes (120 req/min per IP)
app.use('/api', createRateLimiter({ windowMs: 60_000, max: 120 }));
// Tighter limit on sensitive OTP deletion routes (10 req / 15 min per IP)
app.use('/api/danger', createRateLimiter({ windowMs: 15 * 60_000, max: 10, message: 'Too many verification attempts. Wait 15 minutes.' }));

const PORT = Number(process.env.PORT) || 5001;
const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

// Public health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'bizora-api',
    database: {
      provider: 'postgresql',
      orm: 'prisma',
      configured: hasDatabaseUrl,
    },
    firebaseAdmin: {
      configured: isFirebaseAdminConfigured,
    },
  });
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
    currency: b.currency,
    timezone: b.timezone,
    invoicePrefix: b.invoicePrefix,
    poPrefix: b.poPrefix,
    defaultTaxRate: b.defaultTaxRate,
    paymentTerms: b.paymentTerms,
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
  invoicePrefix: z.string().trim().min(1).max(16).optional(),
  poPrefix: z.string().trim().min(1).max(16).optional(),
  defaultTaxRate: z.number().int().min(0).max(28).optional(),
  paymentTerms: z.string().trim().max(40).optional(),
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

// POST /api/team/invite — OWNER only
const inviteSchema = z.object({
  name: z.string().trim().min(2, 'Employee name is required.').max(100),
  email: z.string().trim().email('Valid work email is required.').max(160),
  role: z.enum(['MANAGER', 'SALES', 'PURCHASING']),
  modules: z.array(z.string()).optional(),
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

        return tx.businessMembership.create({
          data: {
            userId: user.id,
            businessId: req.auth.businessId,
            role,
            status: 'INVITED',
            modules: assignedModules,
          },
          include: { user: { select: { id: true, name: true, email: true } } },
        });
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
app.use('/api', erpRouter);

// Final error handler (hides internal stack traces from responses)
app.use((err, _req, res, _next) => {
  console.error('Unhandled API error:', err?.message || err);
  res.status(err?.status || 500).json({
    error: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred.',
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
