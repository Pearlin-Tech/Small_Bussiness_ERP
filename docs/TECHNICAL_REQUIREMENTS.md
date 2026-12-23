2. User Roles & Access Control
•	Administrator: full access to configuration, users, master data, transactions, reports, and audit history.
•	Staff: access to permitted operational modules based on assigned permissions.
•	Authentication: secure sign-in, password reset flow, session expiry, and logout.
•	Authorization: enforce role/permission checks on both UI and API endpoints.
•	Record the acting user and timestamp for important actions and transaction changes.
3. Functional Modules
3.1 Dashboard
•	Display sales totals for selected periods, receivables, payables, inventory status, low-stock alerts, and recent transactions.
•	Provide shortcuts to create a sale/invoice, customer, product, purchase, or expense.
•	Allow relevant date-range filtering.
3.2 Customer Management
•	Create, view, edit, search, filter, and archive customer records.
•	Fields: customer/person or business name, phone, email, address, GSTIN (optional), notes, and optional opening balance.
•	Display customer profile, transaction history, invoices, receipts, and outstanding balance.
3.3 Product & Inventory
•	Create and maintain product records: SKU/code, name, category, unit of measure, purchase cost, selling price, tax setting, and active status.
•	Maintain current stock quantity and configurable minimum/reorder threshold per product; default threshold may be 5 units.
•	Track stock movements as purchase receipt, sales issue, manual adjustment, return, or correction with reason, timestamp, and user.
•	Automatically increase stock when a purchase receipt is confirmed and decrease stock when a sale is finalized.
•	Provide stock-on-hand, low-stock, out-of-stock, and movement-history views.
•	Prevent negative stock by default; if business rules require it, make the behavior configurable and auditable.
3.4 Sales & Invoicing
•	Create draft invoices, edit drafts, finalize invoices, and view invoice details.
•	Select customer and products; enter quantity, unit price, discount, tax, and notes.
•	Calculate line totals, subtotal, discounts, taxes, and grand total using approved rounding rules.
•	Generate sequential invoice numbers using configurable prefix/sequence rules.
•	Support invoice states such as Draft, Issued, Partially Paid, Paid, Cancelled, and Overdue (where applicable).
•	Generate printable/downloadable invoice PDF.
•	Finalized invoices should not be silently edited or deleted; use cancellation/credit-note or adjustment workflow as configured.
3.5 Supplier Management
•	Create, view, edit, search, and archive supplier records.
•	Store supplier/business name, contact person, phone, email, address, GSTIN (optional), notes, and optional opening balance.
•	Display supplier purchases, payments, and payable balance.
3.6 Purchases & Receiving
•	Create purchase orders or purchase entries linked to suppliers.
•	Capture item, ordered/received quantity, unit cost, discount, tax, supplier reference, and status.
•	Support order/receipt states appropriate to MVP, such as Draft, Ordered, Partially Received, Received, and Cancelled.
•	Update stock only for quantities received and confirmed.
•	Record supplier invoice reference and amount due.
3.7 Payments & Ledger Views
•	Record customer receipts and supplier payments with date, amount, method, reference, and notes.
•	Support partial and full payment allocation to invoices or purchases.
•	Show transaction-level payment history and calculated outstanding balances.
•	Payment methods may include cash, UPI, bank transfer, cheque, and configurable Other.
•	Maintain traceable reversals/adjustments rather than deleting posted payment records.
3.8 Expenses
•	Create, view, edit draft, and post expense entries.
•	Capture date, category, amount, payment method, reference, description, and optional attachment if file storage is approved.
•	Support search and date/category filters; expense categories should be configurable.
3.9 Reports & Exports
•	Sales report by date range and invoice status.
•	Purchase report by date range and supplier.
•	Inventory report showing stock quantity and low/out-of-stock items.
•	Customer receivables and supplier payables reports.
•	Expense summary by date/category.
•	Export agreed tabular reports to CSV.
3.10 Settings & Master Data
•	Business profile, logo, address, contact details, invoice footer, currency, and timezone.
•	Configurable invoice numbering, tax rates/labels, payment methods, product categories, units, expense categories, and stock thresholds.
•	Default locale/currency may be INR and Asia/Kolkata, subject to confirmation.
4. Low-Stock Alert Logic
•	Each active product has a minimum stock threshold (reorder level), configurable by an authorized user.
•	When available quantity is less than or equal to the threshold, the product is flagged Low Stock and surfaced in dashboard alerts.
•	When available quantity is zero or below, show Out of Stock; negative stock should be blocked by default.
•	Alert status is recalculated after confirmed stock movements and adjustments.
•	Provide an in-app alert/list in MVP. Email or WhatsApp notifications are optional integrations and not assumed in core scope.
•	Include an optional quick action to create a purchase order from an alert.
5. Core Business Rules & Data Integrity
•	Use unique identifiers for customers, suppliers, products, invoices, purchases, and payment records.
•	Use consistent decimal precision and rounding rules for monetary values and quantities as defined during discovery.
•	Transaction posting must be atomic: invoice finalization and stock deduction should succeed or fail together.
•	Maintain stock movement records rather than relying only on manually editable quantity fields.
•	Prevent duplicate invoice/payment posting through idempotency or equivalent safeguards.
•	Use soft archive for master records referenced by transactions; preserve historical records.
•	Validate required fields and business constraints at both client and server layers.
•	Maintain timestamps and user attribution for created/updated/posted transactions.
6. Proposed Technical Architecture
•	Frontend: React with TypeScript and Tailwind CSS; responsive web application.
•	Backend: Node.js with Express REST API.
•	Database: MongoDB with Mongoose or equivalent schema/validation layer.
•	Authentication: secure token/session handling, password hashing, and role-based authorization.
•	API: versioned REST endpoints with consistent error responses and input validation.
•	PDF generation: server-side invoice rendering.
•	Deployment: one agreed staging and production environment; environment variables/secrets managed outside source code.
•	File uploads, if enabled, must use controlled storage, file type/size validation, and access authorization.
7. Suggested Core Data Entities
•	User, Role/Permission, BusinessSettings
•	Customer, Supplier
•	Product, Category, UnitOfMeasure, StockMovement
•	SalesInvoice, SalesInvoiceLine, CustomerReceipt, ReceiptAllocation
•	PurchaseOrder/Purchase, PurchaseLine, GoodsReceipt, SupplierPayment, PaymentAllocation
•	Expense, ExpenseCategory
•	AuditEvent/ActivityLog
8. Non-Functional Requirements
•	Responsive usability for desktop, tablet, and common mobile screen widths.
•	Secure password storage, authorization checks, input sanitization, and protection against common web vulnerabilities.
•	HTTPS in deployed environments and secure handling of secrets.
•	Database backup and restore strategy to be defined for selected hosting.
•	Performance target: common list/detail and save actions should normally respond within 2 seconds under agreed MVP data volume and hosting conditions, excluding external services.
•	Search, filtering, sorting, and pagination for large record lists.
•	Error logging and basic application health monitoring.
•	Accessibility: keyboard-operable forms and controls, visible focus, and sufficient contrast.
9. Testing & Technical Validation
•	Unit tests for calculations, stock threshold rules, payment allocation, and invoice numbering.
•	Integration tests for invoice posting, stock movements, purchase receiving, and payment posting.
•	Role/permission tests for protected UI and API operations.
•	Validation of invoice totals, taxes, partial payments, and outstanding balances against approved examples.
•	Regression and user-acceptance testing against agreed scenarios.
•	Verify backup/restore procedure in the selected deployment environment.
10. Technical Deliverables
•	Requirements/workflow specification and approved core data fields.
•	Responsive UI screens for included modules.
•	Frontend application and backend REST API.
•	Database schemas/models and indexes for key lookups.
•	Inventory movement and low-stock alert logic.
•	Invoice PDF generation and agreed CSV report exports.
•	Automated tests for core calculations and workflows.
•	Deployment configuration for one agreed environment.
•	Source code repository and concise setup/deployment/user handover documentation, subject to project agreement.
11. Explicit Technical Exclusions
•	Payroll, HRMS, attendance, manufacturing/BOM, advanced accounting/general ledger, multi-warehouse, batch/serial/expiry tracking.
•	Native Android/iOS applications and offline-first synchronization.
•	Payment gateway, bank feed, barcode hardware, POS devices, e-commerce, or external accounting integrations.
•	GST portal filing, e-invoice IRP, e-way bill, or statutory submissions.
•	Automated WhatsApp/SMS/email campaigns or alerts unless separately specified.
•	Advanced audit/compliance certification, BI warehouse, custom AI features, and multi-company consolidation.
•	Historical data migration beyond a separately agreed import format and mapping.
12. Technical Acceptance Checklist
•	Users can authenticate and are restricted to assigned permissions.
•	Master records can be created, updated, searched, and archived without breaking transaction history.
•	Sales finalization correctly posts invoice totals and deducts stock exactly once.
•	Purchase receipt correctly increases stock for received quantities.
•	Low-stock/out-of-stock status is correct at threshold boundaries and after stock movements.
•	Partial/full receipts and supplier payments update allocated and outstanding amounts correctly.
•	Invoice PDF and agreed reports match persisted transaction values.
•	Critical workflows have automated or documented test cases, and no open critical defects remain at technical handover.
13. Items to Confirm During Discovery
•	Business category and whether stock is managed by one location or multiple locations.
•	GST/tax behavior, invoice format, numbering, credit notes, and return policies.
•	Whether sales can be made on credit and whether customer/vendor opening balances are needed.
•	Whether purchase orders are required or simple purchase-entry/receiving is sufficient.
•	Whether stock can go negative, and whether product variants/barcodes are required.
•	Required notification channels and whether external provider integration is desired.
•	Expected number of users, products, transactions, and data-import requirements.

