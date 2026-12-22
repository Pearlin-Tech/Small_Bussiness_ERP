# Incremental Migration Plan (TypeScript + Tailwind CSS) & Next Stages

## Status
- **Stage 1 — Public Homepage (`/`):** Implemented in existing React 19 + Vite (JSX + modular CSS custom properties) and verified with build + headless Chrome checks.
- **Stage 2 — Authentication (`/login`, `/reset-password`):** Planned only. Placeholder route exists at `/login`. **Awaiting approval.**
- **Stage 3 — Management Workspace (`/app/*`):** Planned only. **Awaiting approval.**

## Incremental TypeScript & Tailwind CSS Migration Plan
Keep the existing Vite project and migrate incrementally without breaking working screens:

1. **Install tooling (requires network access):**
   - `typescript`, `@types/react`, `@types/react-dom`
   - `tailwindcss`, `@tailwindcss/vite` (v4, zero separate PostCSS config required)
2. **Add `tsconfig.json`:**
   - Enable `"allowJs": true` and `"checkJs": false` initially so existing `.jsx`/`.js` files compile cleanly alongside `.tsx`/`.ts`.
   - Set `"strict": true` for all new Stage 2 & Stage 3 files.
3. **Wire Tailwind v4 into `frontend/vite.config.ts` & `frontend/src/styles/tokens.css`:**
   - Import `@import "tailwindcss";` in the entry stylesheet.
   - Map every `--sb-*` CSS custom property inside `frontend/src/styles/tokens.css` 1:1 into a Tailwind `@theme` block (`--color-hero-bg`, `--color-teal-300`, `--color-surface`, `--radius-lg`, etc.).
4. **Add shared domain types (`frontend/src/types/erp.ts`):**
   - Define `Role` (`'administrator' | 'staff'`), `InvoiceStatus`, `PurchaseStatus`, `PaymentMethod`, `MoneyPaise` (integer paise for persistence), `Customer`, `Supplier`, `Product`, `StockMovement`, `Invoice`, `Purchase`, `Payment`, `Expense`, `ReportType`, and `BusinessSettings`.
5. **Convert incrementally by slice:**
   - Rename `data/homepageData.js` → `data/homepageData.ts`, `components/UseReveal.js` → `hooks/useReveal.ts`.
   - Convert Stage 1 components (`Icons`, `SplitButton`, `Header`, `DashboardPreview`, `ModuleExplorer`, `RoleCarousel`) only if touched, or build all new Stage 2 & Stage 3 modules directly in `.tsx` with Tailwind utility classes backed by the shared `@theme` tokens.
   - Run `tsc --noEmit` alongside `npm run build` in CI/verification.

## Stage 2 Plan — Authentication (Awaiting Approval)
- **Routes:** `/login`, `/reset-password` (administrator-assisted), `/session-expired`.
- **No public self-registration** (excluded by technical scope).
- **Behaviors:** accessible labels, password visibility toggle, inline validation + error summary, loading/disabled states, clear demo/prototype notice until backend connects, and role-aware redirect into `/app`.
- **Administrator** maps to business owner. **Staff** sign in with Administrator-provisioned credentials.

## Stage 3 Plan — Management Workspace (Awaiting Approval)
- **Visual Direction:** Light VANTUS-inspired workspace (`#f4f8fa` canvas, white cards, crisp borders, teal/cyan charts, ~240px collapsible desktop sidebar, mobile drawer).
- **Routes covering all 10 documented modules:**
  1. `/app` — Dashboard (date filters, sales, receivables, payables, stock status, low-stock alerts `≤ 5`, recent activity, shortcuts)
  2. `/app/customers` & `/app/customers/:id` — Customer Management (profile, GSTIN optional, opening balance, archive, invoice/receipt history)
  3. `/app/products` & `/app/inventory` — Product & Inventory (SKU, category, unit, cost, price, tax, threshold default 5, movements, reasoned adjustments, no negative stock by default)
  4. `/app/sales`, `/app/sales/new`, `/app/sales/:id` — Sales & Invoicing (drafts, sequential numbers, discount/tax/rounding, due date default 15 days, PDF, cancellation, credit notes)
  5. `/app/suppliers` & `/app/suppliers/:id` — Supplier Management (contacts, GSTIN optional, opening balance, archive, purchases/payables)
  6. `/app/purchases` & `/app/purchases/:id` — Purchases & Receiving (draft/order, partial or full confirmed receipt, supplier ref, cost/discount/tax)
  7. `/app/payments` — Payments & Ledger Views (customer receipts, supplier payments, cash/UPI/bank transfer/cheque/other, full/partial allocation, credits, traceable reversals)
  8. `/app/expenses` — Expenses (draft/post, configurable category, method, reference, date/category filters)
  9. `/app/reports/:type` — Reports & Exports (Sales, Purchases, Inventory, Receivables, Payables, Expenses — CSV export)
  10. `/app/settings` & `/app/users` — Settings & Master Data (Administrator only: business profile, numbering, taxes, units, categories, payment methods, thresholds, user accounts & Staff permissions)
- **Shared defaults:** INR (`₹`), `Asia/Kolkata`, 15-day payment terms, tax-exclusive prices, single stock location, reorder threshold `5`.
- **Persistence convention:** Store monetary amounts as integer **paise** when connecting the Node.js/Express + MongoDB/Mongoose backend.
- **Explicit exclusions:** Payroll, manufacturing, multi-warehouse, statutory tax filing, payment gateways, native mobile apps.
