# Multi-Business Scope Additions & Architecture Plan

> **Scope Distinction:** The original `Small_Business_ERP_Technical_Scope.docx` assumes **one business** with **Administrator** and **Staff** roles and planned MongoDB/Mongoose storage. The items below are **new scope additions** requested after Stage 1 & Stage 2 review and must be tracked separately from the original MVP baseline.

## New Scope Additions
1. **Public Business Registration (`/register`)**
   - Collects **business name**, **owner name**, and **work email**.
   - Displays clear onboarding progress and confirmation state (demo preview until backend connects).
2. **Multiple Business Workspaces & Data Isolation**
   - One user may belong to one or more businesses.
   - Shared sign-in automatically routes single-business users into their assigned workspace and displays a **Business Selector** when a user belongs to multiple businesses.
   - Each business's records (customers, suppliers, products, stock, invoices, purchases, payments, expenses, reports, team members) remain strictly isolated per business.
3. **Google Sign-In (Future Option)**
   - Shown on `/login` as an inactive future option until OAuth provider configuration and backend verification are approved.
4. **Expanded Role & Team Management Model**
   - **Business Owner** (Administrator access within their business): manages business settings, taxes, numbering, and **Settings → Team members**.
   - **Manager**: sees the operational modules assigned by the owner.
   - **Sales Staff**: sees assigned sales and customer functions.
   - **Purchasing Staff**: sees assigned purchasing and inventory functions.
   - Team member provisioning collects employee name, work email, role, and module permissions; tracks invitation & account-setup status; supports access changes and owner-initiated password recovery.
5. **Complete Password Recovery States**
   - `/reset-password` → Recovery request + **neutral confirmation message** (does not leak whether an email exists).
   - `/reset-link` → New password + confirm reset screen → completed-reset confirmation returning to `/login`.
   - `/reset-expired` → Expired-link screen with retry path to `/reset-password`.
6. **Updated Backend Stack Direction**
   - Frontend: **React + TypeScript + Tailwind CSS on Vite** (incremental migration plan remains in `docs/frontend/MIGRATION_AND_STAGES.md`).
   - Planned Backend: **Node.js + PostgreSQL + Prisma** (PostgreSQL database already exists).
   - Current state: **Frontend demo data only**. Real authentication, session handling, business membership, and tenant isolation are **separate pending backend work** and must be reviewed by a qualified backend engineer before production use.

## Pending Backend / Integration Checklist
- [ ] Real password hashing, secure HTTP-only session tokens, and session expiry
- [ ] Row/query-level `businessId` tenant isolation enforced on every API endpoint and Prisma query
- [ ] Business membership lookup and active-workspace switching
- [ ] Employee invitation tokens, account setup flow, and role/permission enforcement
- [ ] Real email delivery for password recovery and single-use expiring reset tokens
- [ ] Optional Google OAuth sign-in verification and account linking
