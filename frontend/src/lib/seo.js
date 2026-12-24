// Per-route document metadata. Only facts the product is sure of are used here: no addresses, ratings or domains.
const HOME_DESCRIPTION =
  'Bizora is small business ERP software for GST invoicing, stock, purchases, payments, expenses and reports, in one workspace built for Indian small businesses.';

const ROUTE_META = {
  '/': { title: 'Bizora: small business ERP for billing, GST, stock and payments', description: HOME_DESCRIPTION, robots: 'index,follow' },
  '/reviews': { title: 'Reviews — Bizora', description: 'Feedback about Bizora from the businesses that use it.', robots: 'index,follow' },
  '/login': { title: 'Sign in — Bizora', description: 'Sign in to your Bizora business workspace.', robots: 'noindex,follow' },
  '/register': { title: 'Create account — Bizora', description: 'Create a Bizora account for your business.', robots: 'noindex,follow' },
  '/reset-password': { title: 'Reset password — Bizora', description: 'Reset your Bizora password.', robots: 'noindex,follow' },
};

// The private workspace is never indexed.
const WORKSPACE_META = { title: 'Workspace — Bizora', description: 'Private Bizora business workspace.', robots: 'noindex,nofollow' };

function ensureTag(selector, build) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = build();
    document.head.appendChild(el);
  }
  return el;
}

function ensureNamedMeta(name) {
  return ensureTag(`meta[name="${name}"]`, () => {
    const el = document.createElement('meta');
    el.setAttribute('name', name);
    return el;
  });
}

function ensurePropertyMeta(property) {
  return ensureTag(`meta[property="${property}"]`, () => {
    const el = document.createElement('meta');
    el.setAttribute('property', property);
    return el;
  });
}

/** Applies title, description, robots and Open Graph tags for the current path. */
export function applySeo(pathname) {
  const isWorkspace = pathname === '/app' || pathname.startsWith('/app/');
  const meta = isWorkspace ? WORKSPACE_META : ROUTE_META[pathname] || ROUTE_META['/'];

  document.title = meta.title;
  ensureNamedMeta('description').setAttribute('content', meta.description);
  ensureNamedMeta('robots').setAttribute('content', meta.robots);
  ensurePropertyMeta('og:title').setAttribute('content', meta.title);
  ensurePropertyMeta('og:description').setAttribute('content', meta.description);
}
