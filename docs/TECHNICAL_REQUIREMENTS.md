# Frontend requirements

## Public home
Brand navigation, product introduction, sign-in action, illustrative dashboard preview, module overview and responsive layout. Preview data is illustrative. No claims of live business data.

## Authentication journey
Sign-in leads to the workspace. Administrator-assisted reset and expired-session screens are required by the milestone plan. Owner is represented by the Administrator role in the scope. Staff see permitted modules and actions. The milestone plan adds configurable permissions. User management belongs in Settings for administrators. Avoid self-registration unless approved.

## Workspace
- Dashboard: date-filtered sales, receivables, payables, stock status, low-stock alerts, recent activity and shortcuts.
- Customers and suppliers: create, view, edit, search, archive, opening balances and profile histories.
- Products: code, name, category, unit, cost, price, tax, active status and reorder level.
- Inventory: stock on hand, low/out-of-stock views, movement history and reasoned adjustments.
- Purchases: draft/order, partial or full receipt, supplier reference, quantities, costs, discounts and tax.
- Sales: draft and issue invoices, customer/product selection, quantities, prices, discount, tax, totals, due date, PDF, cancellation and credit notes.
- Payments: customer receipts, supplier payments, allocation, credit balances, reversals and statements.
- Expenses: draft/post, category, method, amount, reference and filters.
- Reports: sales, purchases, inventory, receivables, payables and expenses, with CSV export.
- Settings: business profile, invoice numbering, taxes, units, categories, payment methods and user management.

## Behavioral rules
Use INR and Asia/Kolkata as proposed defaults. Store money in paise when implementing persistence. Low stock means quantity at or below threshold, and zero or below means out of stock. Confirmed receipts increase stock and issued sales reduce it. Drafts do not change stock. Posted records retain history. Payment allocations determine outstanding balances. Keep sample screens clearly marked until connected.

## Acceptance
Check forms, empty/loading/error states, keyboard navigation, mobile layouts, consistent filters and totals. Verify the complete purchase → receipt → sale → payment → report journey against saved records when backend integration is available.
