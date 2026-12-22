import { prisma } from '../lib/prisma.js';
import { firebaseAuth, isFirebaseAdminConfigured } from '../lib/firebaseAdmin.js';

/**
 * Verifies the Firebase ID token from `Authorization: Bearer <token>`,
 * enforces `email_verified === true`, syncs the User record with the verified email,
 * activates any INVITED membership on first verified sign-in, and resolves the
 * active business strictly from PostgreSQL (never trusting role from the request).
 */
export async function requireFirebaseAuth(req, res, next) {
  if (!isFirebaseAdminConfigured || !firebaseAuth) {
    return res.status(503).json({
      error: 'FIREBASE_ADMIN_NOT_CONFIGURED',
      message: 'Firebase Admin credentials are missing in backend/.env.',
    });
  }

  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Missing Authorization Bearer token.',
    });
  }

  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Empty Authorization Bearer token.',
    });
  }

  let decoded;
  try {
    decoded = await firebaseAuth.verifyIdToken(idToken, true);
  } catch (err) {
    return res.status(401).json({
      error: 'INVALID_TOKEN',
      message: 'Your session is invalid or expired. Please sign in again.',
    });
  }

  if (!decoded.email) {
    return res.status(403).json({
      error: 'EMAIL_MISSING',
      message: 'Your account must have a verified email address.',
    });
  }

  if (decoded.email_verified !== true) {
    return res.status(403).json({
      error: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email address before accessing business data.',
    });
  }

  const normalizedEmail = decoded.email.trim().toLowerCase();
  const displayName = (decoded.name || normalizedEmail.split('@')[0] || 'User').trim();

  try {
    // 1. Find existing user by firebaseUid, or fall back to email (links invited employee records)
    let user = await prisma.user.findUnique({ where: { firebaseUid: decoded.uid } });
    if (!user) {
      const byEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (byEmail) {
        user = await prisma.user.update({
          where: { id: byEmail.id },
          data: {
            firebaseUid: decoded.uid,
            email: normalizedEmail,
            name: byEmail.name || displayName,
          },
        });
      } else {
        user = await prisma.user.create({
          data: {
            firebaseUid: decoded.uid,
            email: normalizedEmail,
            name: displayName,
          },
        });
      }
    } else if (user.email !== normalizedEmail) {
      // Keep stored email in sync with the verified Firebase token
      user = await prisma.user.update({
        where: { id: user.id },
        data: { email: normalizedEmail },
      });
    }

    // 2. Load ALL memberships for this user from PostgreSQL
    let memberships = await prisma.businessMembership.findMany({
      where: { userId: user.id },
      include: { business: true },
      orderBy: { createdAt: 'asc' },
    });

    // 3. On first verified sign-in, transition INVITED memberships -> ACTIVE
    const invitedIds = memberships.filter((m) => m.status === 'INVITED').map((m) => m.id);
    if (invitedIds.length > 0) {
      await prisma.businessMembership.updateMany({
        where: { id: { in: invitedIds } },
        data: { status: 'ACTIVE', lastActiveAt: new Date() },
      });
      memberships = await prisma.businessMembership.findMany({
        where: { userId: user.id },
        include: { business: true },
        orderBy: { createdAt: 'asc' },
      });
    }

    // 4. Resolve active business from X-Business-Id (validated against PostgreSQL!)
    const requestedBusinessId = typeof req.headers['x-business-id'] === 'string'
      ? req.headers['x-business-id'].trim()
      : '';

    let membership = null;
    if (requestedBusinessId) {
      membership = memberships.find((m) => m.businessId === requestedBusinessId) || null;
      if (!membership) {
        return res.status(403).json({
          error: 'BUSINESS_ACCESS_DENIED',
          message: 'You do not belong to the requested business workspace.',
        });
      }
    } else {
      // Default to first ACTIVE membership, else first membership (even if SUSPENDED so UI can show switch/block)
      membership = memberships.find((m) => m.status === 'ACTIVE') || memberships[0] || null;
    }

    // Update lastActiveAt softly for active membership
    if (membership && membership.status === 'ACTIVE') {
      prisma.businessMembership
        .update({
          where: { id: membership.id },
          data: { lastActiveAt: new Date() },
        })
        .catch(() => {});
    }

    req.auth = {
      uid: decoded.uid,
      email: normalizedEmail,
      user,
      memberships,
      membership,
      businessId: membership?.businessId || null,
      role: membership?.role || null,
    };

    return next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    return res.status(500).json({
      error: 'AUTH_LOOKUP_FAILED',
      message: 'Could not verify your workspace membership right now.',
    });
  }
}
