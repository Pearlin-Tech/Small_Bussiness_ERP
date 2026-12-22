# Small Business ERP — frontend context

## Sources
- Small_Business_ERP_Technical_Scope.docx is the functional baseline.
- Small_Business_ERP_Milestone_Plan_Updated.docx supplies detailed workflows and defaults. Its 29–34 working day estimate is not the project schedule.
- Target is approximately 10 days. Treat that as a delivery constraint and validate scope against working features daily.

## Product
A browser-based ERP for one small business and one stock location. Default INR, Asia/Kolkata, DD/MM/YYYY. Configurable business settings. The home introduces the product, sign-in opens the workspace, and the management system runs day-to-day operations.

## People and navigation
Administrator/owner manages settings, users, master records, transactions and reports. Staff use assigned modules. A manager can be represented by a staff account with broader assigned permissions until a distinct role is confirmed. Provide a user-management screen for the administrator to add users and assign access. Show role-appropriate navigation and actions. Actual access enforcement and account creation require backend integration. Prototype identities are explicitly sample identities.

## Functional map
| Module | Required screens and behavior |
| --- | --- |
| Dashboard | Date range, sales, receivables, payables, stock status, low-stock alerts, recent activity, shortcuts |
| Customers | Search/filter/list, create/edit/archive, profile, opening balance, invoices, receipts, outstanding |
| Suppliers | Equivalent master records, contact person, purchases, payments, payable balance |
| Products | SKU, name, category, unit, cost, selling price, tax, threshold, active status |
| Inventory | On hand, low/out of stock, movement history, opening stock and reasoned adjustments |
| Purchases | Draft/order, partial/full receiving, supplier reference, tax/discount, received quantity, history; simple create-and-receive shortcut |
| Sales | Draft/edit, customer and product search, quantity, price, discount, tax, notes, totals, due date, issue, detail, print/PDF, cancel/credit note |
| Payments | Customer receipts and supplier payments, allocation across documents, partial/full/overpayment, account credit, linked reversal, statements |
| Expenses | Draft/edit/post, date, category, amount, method, reference, description, filters and reversal |
| Reports | Sales, purchases, inventory, receivables, payables, expenses; date/status/category filters where relevant and CSV |
| Settings | Business profile, invoice footer, tax rates, number series, units, categories, payment methods, stock defaults |
| Users | Administrator adds and manages staff and assigned module access; activity history |
| Authentication | Sign-in, sign-out, expired session, administrator-generated reset link flow |

## Rules
- Stock increases on confirmed receipt and decreases on issued sale. Low means quantity at or below threshold (default 5); zero is out of stock. Negative stock is blocked by default.
- Preserve movement history and posted records. Use cancellation, credit notes and linked reversals. Sales with allocated payments require allocation resolution before cancellation.
- Calculate money in paise; line rounding to two decimals and invoice round-off to nearest rupee per milestone assumptions. Store issued tax and price snapshots.
- Posting, stock changes and allocations must remain consistent and resist duplicate submissions. Production implementation depends on backend transactions.
- Archive referenced master records without breaking history. Record actor and time for changes.
- One payment may cover multiple documents; surplus stays as account credit.
- Exclusions include payroll, manufacturing, multi-warehouse, payment gateways, statutory filing, native apps, external notifications and hardware integrations. Attachments are optional.
- Confirm business-specific tax rules, numbering and return policy before production release.
