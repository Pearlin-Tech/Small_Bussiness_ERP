# Bizora ERP — Backend & PostgreSQL Integration Status

## 1. Where to Put Your Database Key (Safely)
1. Copy `backend/.env.example` to a new file named **`backend/.env`**.
2. Paste your PostgreSQL connection string into `DATABASE_URL`:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE_NAME?schema=public"
   PORT=5001
   ```
3. **Do NOT paste your database password or key into chat**, and never commit `backend/.env` to Git (it is now explicitly ignored in `.gitignore`).

## 2. Next Commands (Once Online / Outside Sandbox)
Run inside `backend/`:
```bash
npm install prisma @prisma/client
npx prisma generate
npx prisma db push
npm run dev
```
Then visit `http://localhost:5001/api/health` — it will report `database.configured: true`.

## 3. Data Status by Screen
| Screen / Module | Current Status | Notes |
| --- | --- | --- |
| Public Homepage (`/`) | Complete (illustrative sample preview) | Preserves Obsidian + White editorial design |
| Sign-In / Register / Reset (`/login`, `/register`, `/reset-*`) | Complete UI (demo auth) | Ready for auth provider + `/api/auth/*` |
| Dashboard Analytics (`/app`) | Complete UI (demo computed metrics) | Computed consistently from active business |
| Sales & Invoices | Complete UI (demo state) | Draft, Issue, Quick Pay, Print View |
| Customers & Suppliers | Complete UI (demo state) | Credit meters & account dossier |
| Products & Inventory | Complete UI (demo state) | Thumbnails, image upload, QR tags, stock adjust |
| Purchases & Receiving | Complete UI (demo state) | Partial & full receiving progress |
| Payments & Balances | Complete UI (demo state) | Confirmation modal reversal |
| Expenses | Complete UI (demo state) | Category chart + Draft/Post |
| Reports | Complete UI (demo state) | 6 report tabs + CSV export |
| Settings & Team Members | Complete UI (demo state) | Business/tax/prefix, master data, role matrix, Invite & Suspend modal |

## 4. Pending External Services & Security Review
- [ ] **PostgreSQL + Prisma Client:** Wire CRUD queries inside `backend/server.js` using `backend/prisma/schema.prisma` (all money stored in **paise** `Int`).
- [ ] **Authentication Provider:** Password hashing, HTTP-only secure sessions, CSRF protection, and rate limiting.
- [ ] **Tenant Isolation Review:** Have a qualified backend engineer review every route to guarantee `businessId` membership enforcement on every read/write query.
- [ ] **Email Provider (e.g., Resend / Postmark):** Real invitation links & single-use expiring password reset tokens.
- [ ] **Optional Google Sign-In:** OAuth client ID/secret and account-linking review.
