import { prisma } from '../lib/prisma.js';

// Audit trail: every successful create / update / delete under /api is recorded with the acting user.
// Requests without an authenticated business (login, public, webhooks) are not recorded.
export function auditMutations(req, res, next) {
  // Asking the assistant and previewing an import change nothing, so they are not part of the trail.
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) || /^\/(assistant\/ask|alerts\/tick|integrations\/verify\/\w+|imports\/\w+\/preview)$/.test(req.path)) return next();
  res.on('finish', () => {
    if (res.statusCode >= 400 || !req.auth?.businessId) return;
    const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : req.originalUrl.split('?')[0];
    prisma.auditEvent
      .create({
        data: {
          businessId: req.auth.businessId,
          userId: req.auth.user?.id || null,
          userName: req.auth.user?.name || req.auth.user?.email || null,
          method: req.method,
          route,
          path: req.originalUrl.split('?')[0],
          status: res.statusCode,
        },
      })
      .catch((err) => console.error('Audit write failed:', err.message));
  });
  next();
}
