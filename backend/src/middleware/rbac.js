export const ROLE_MODULES = {
  OWNER: ['dashboard', 'invoices', 'customers', 'products', 'inventory', 'purchases', 'suppliers', 'payments', 'expenses', 'reports', 'settings', 'team', 'activity', 'assistant', 'scanner', 'devices', 'gst', 'alerts', 'imports', 'integrations', 'group'],
  MANAGER: ['dashboard', 'invoices', 'customers', 'products', 'inventory', 'purchases', 'suppliers', 'payments', 'expenses', 'reports', 'activity', 'assistant', 'scanner', 'devices', 'gst', 'alerts', 'imports'],
  SALES: ['dashboard', 'invoices', 'customers', 'products', 'payments', 'assistant', 'scanner', 'devices'],
  PURCHASING: ['dashboard', 'products', 'inventory', 'purchases', 'suppliers', 'expenses', 'assistant', 'scanner', 'devices'],
};

/**
 * Requires req.auth.membership to exist with status ACTIVE and an allowed role.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const role = req.auth?.role;
    if (!role || !allowedRoles.includes(role)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Your role does not have permission to perform this action.',
      });
    }
    return next();
  };
}

export function requireActiveMembership(req, res, next) {
  if (!req.auth?.businessId || !req.auth?.membership) {
    return res.status(403).json({
      error: 'NO_BUSINESS_MEMBERSHIP',
      message: 'No active business workspace is assigned to this account.',
    });
  }
  if (req.auth.membership.status === 'SUSPENDED') {
    return res.status(403).json({
      error: 'MEMBERSHIP_SUSPENDED',
      message: 'Your access to this business has been suspended by the owner.',
      businessId: req.auth.businessId,
      otherBusinesses: req.auth.memberships
        .filter((m) => m.status !== 'SUSPENDED')
        .map((m) => ({
          id: m.business.id,
          name: m.business.name,
          role: m.role,
          status: m.status,
        })),
    });
  }
  return next();
}
