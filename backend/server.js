import 'dotenv/config';
import express from 'express';

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT) || 5001;
const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

// Health check for frontend connection detection
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'bizora-api',
    database: {
      provider: 'postgresql',
      orm: 'prisma',
      configured: hasDatabaseUrl,
      mode: hasDatabaseUrl ? 'env-ready-pending-prisma-client' : 'demo-fallback',
    },
  });
});

// Pending Auth & Tenant-Isolated API Routes (implement after backend engineer review)
const pending = (feature) => (_req, res) => {
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    feature,
    message: 'Pending backend integration with Prisma + approved authentication provider.',
  });
};

// Auth & Account Recovery
app.post('/api/auth/register-business', pending('register-business'));
app.post('/api/auth/login', pending('login'));
app.post('/api/auth/logout', pending('logout'));
app.post('/api/auth/forgot-password', pending('forgot-password'));
app.post('/api/auth/reset-password', pending('reset-password'));
app.get('/api/auth/me', pending('current-user-and-memberships'));

// Business-Scoped ERP Routes (require verified session + businessId membership check)
app.get('/api/businesses/:businessId/settings', pending('business-settings-read'));
app.patch('/api/businesses/:businessId/settings', pending('business-settings-update'));
app.get('/api/businesses/:businessId/team', pending('team-members-list'));
app.post('/api/businesses/:businessId/team/invite', pending('team-member-invite'));
app.get('/api/businesses/:businessId/customers', pending('customers-list'));
app.get('/api/businesses/:businessId/suppliers', pending('suppliers-list'));
app.get('/api/businesses/:businessId/products', pending('products-list'));
app.get('/api/businesses/:businessId/inventory', pending('inventory-list'));
app.get('/api/businesses/:businessId/purchases', pending('purchases-list'));
app.get('/api/businesses/:businessId/invoices', pending('invoices-list'));
app.get('/api/businesses/:businessId/payments', pending('payments-list'));
app.get('/api/businesses/:businessId/expenses', pending('expenses-list'));
app.get('/api/businesses/:businessId/reports', pending('reports-export'));

app.listen(PORT, () => {
  console.log(`Bizora API listening on http://localhost:${PORT}`);
  console.log(`DATABASE_URL configured: ${hasDatabaseUrl ? 'YES' : 'NO (add it to backend/.env)'}`);
});
