# Bizora ERP — Full-Stack Integration Status (Phases 1–3 Complete)

## Architecture
- **Frontend:** React 19 + Vite (`.js`/`.jsx` + existing `.tsx` dashboard modules) + Firebase Web SDK (`frontend/src/lib/firebase.js`).
- **Backend:** Node.js + Express 5 + Firebase Admin SDK + Zod + Prisma 6 + PostgreSQL (`backend/`).
- **Security:** `Authorization: Bearer <idToken>` verified on every request, `email_verified === true` required, `X-Business-Id` validated against PostgreSQL `BusinessMembership`, server-side RBAC, security headers, non-negative atomic stock transactions, and legacy password/token login routes disabled (`410`).

## Environment Files (Both Ignored in `.gitignore`)
- **`frontend/.env`:** `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`.
- **`backend/.env`:** `DATABASE_URL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, optional `PORT=5001`, `CORS_ORIGIN=http://localhost:5173`.

## Screen-by-Screen Status
| Module | Data Source | Key Endpoints |
| --- | --- | --- |
| Public Homepage (`/`) | Illustrative preview | Static by design |
| Sign-In / Register / Reset | Live Firebase Auth | Hosted reset email, verification gate |
| Owner Onboarding / Suspended | Live PostgreSQL | `GET /api/me`, `POST /api/businesses/setup` |
| Team Members | Live PostgreSQL | `GET /api/team`, `POST /api/team/invite`, `PATCH /api/team/:id` |
| Dashboard Analytics | Live PostgreSQL (`15s` + focus refresh) | `GET /api/workspace` |
| Customers & Suppliers | Live PostgreSQL | `POST`, `DELETE` (soft archive) |
| Products & Inventory | Live PostgreSQL | `POST`, `PATCH`, `POST /:id/adjust`, `GET /inventory/movements` |
| Purchases & Receiving | Live PostgreSQL (atomic) | `POST`, `POST /:id/receive` (double-receive safe) |
| Sales & Invoices | Live PostgreSQL (atomic) | `POST`, `POST /:id/issue`, `POST /:id/pay`, `POST /:id/cancel` |
| Payments & Expenses | Live PostgreSQL | `POST`, `POST /:id/reverse`, `POST /:id/post` |
| Settings & Master Data | Live PostgreSQL (`OWNER` write) | `GET/PATCH /api/business/profile`, `POST/DELETE /api/master-data` |

## Pre-Production Security Checklist
- [ ] Rotate Firebase service account private key and PostgreSQL password before going live with real customer data.
- [ ] Have a qualified backend engineer review authentication, RBAC, and tenant isolation before production launch.
- [ ] Enable HTTPS, rate limiting, and automated PostgreSQL backups in production.
- [ ] Restrict `CORS_ORIGIN` to your production domain.
