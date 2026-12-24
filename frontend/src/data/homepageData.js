/**
 * Illustrative sample data and scope definitions for the Small Business ERP
 * public homepage.
 * Aligned strictly with Small_Business_ERP_Technical_Scope.docx and
 * Small_Business_ERP_Milestone_Plan_Updated.docx.
 *
 * NOTE: Every numeric figure below is illustrative sample data only —
 * not connected to live business records.
 */

export const NAV_LINKS = [
  { label: 'Overview', href: '#standards' },
  { label: 'Workflow', href: '#workflow' },
  { label: 'Command Center', href: '#command-center' },
  { label: 'Modules', href: '#modules' },
  { label: 'Roles', href: '#roles' },
  { label: 'Reports', href: '#reports' },
  { label: 'Guides', href: '/articles/' },
  { label: 'Reviews', href: '/reviews' },
];

export const STANDARDS_ITEMS = [
  { label: 'INR (₹) Currency', detail: 'Proposed default locale' },
  { label: 'Asia/Kolkata', detail: 'Default timezone' },
  { label: '15-Day Terms', detail: 'Standard invoice due date' },
  { label: 'Tax-Exclusive', detail: 'Explicit line tax math' },
  { label: 'Reorder Min: 5', detail: 'Configurable per SKU' },
  { label: 'Single Location', detail: 'Clear stock ledger' },
];

export const VALUE_PILLARS = [
  {
    id: 'pillar-stock',
    icon: 'package',
    title: 'Connect purchasing directly to stock',
    body:
      'Create purchase orders and confirm full or partial goods receipts. Inventory rises only when receipts are confirmed—drafts never alter quantities.',
  },
  {
    id: 'pillar-billing',
    icon: 'receipt',
    title: 'Bill customers with fewer mistakes',
    body:
      'Build draft invoices, apply discounts and tax rules, issue sequential numbers, and generate printable PDFs. Finalized invoices remain auditable via credit notes.',
  },
  {
    id: 'pillar-trace',
    icon: 'shield',
    title: 'Trace every payment and adjustment',
    body:
      'Allocate full or partial receipts and supplier payments across cash, UPI, bank transfer, or cheque. Corrections are recorded as reversals rather than silent deletes.',
  },
];

export const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Purchases & Receiving',
    summary: 'Record supplier orders with cost, discount, tax, and supplier reference.',
    rule: 'Stock updates only on confirmed receipt.',
  },
  {
    step: '02',
    title: 'Inventory Control',
    summary: 'Monitor stock on hand, low/out-of-stock status, and manual adjustments.',
    rule: 'Negative stock prevented by default.',
  },
  {
    step: '03',
    title: 'Sales & Invoicing',
    summary: 'Draft, finalize, and issue sequential invoices with due dates and PDF export.',
    rule: 'Stock deducts when an invoice is issued.',
  },
  {
    step: '04',
    title: 'Payments & Ledgers',
    summary: 'Allocate customer receipts and supplier payments against open balances.',
    rule: 'Posted records keep full audit trail.',
  },
  {
    step: '05',
    title: 'Reports & CSV Export',
    summary: 'Review sales, purchases, stock, receivables, payables, and expenses.',
    rule: 'Six tabular reports export to CSV.',
  },
];

export const MODULE_FILTERS = [
  { id: 'all', label: 'All modules', count: 10 },
  { id: 'operations', label: 'Operations', count: 4 },
  { id: 'finance', label: 'Finance', count: 3 },
  { id: 'control', label: 'Control & Data', count: 3 },
];

export const ERP_MODULES = [
  {
    id: 'dashboard',
    category: 'control',
    icon: 'dashboard',
    title: 'Dashboard',
    shortLabel: 'Dashboard',
    summary:
      'Date-filtered sales totals, receivables, payables, stock status, low-stock alerts, recent activity, and quick-create shortcuts.',
    highlights: ['Period filters', 'Low-stock alerts', 'Quick-create shortcuts'],
    rule: 'All summary cards derive from posted operational records inside the selected period.',
    previewMetric: { label: 'Sample Sales (Jun)', value: '₹1,18,400', note: 'Illustrative preview' },
    previewRows: [
      { left: 'Open receivables', right: '₹84,200', tone: 'info' },
      { left: 'Supplier payables', right: '₹32,600', tone: 'warning' },
      { left: 'Low-stock items (≤ 5)', right: '7 SKUs', tone: 'warning' },
    ],
  },
  {
    id: 'customers',
    category: 'operations',
    icon: 'users',
    title: 'Customer Management',
    shortLabel: 'Customers',
    summary:
      'Create, search, edit, and archive customer records with contact details, optional GSTIN, opening balance, and ledger history.',
    highlights: ['Profile ledger', 'Opening balances', 'Archive support'],
    rule: 'Customer profiles retain invoice, receipt, and outstanding balance history even after archiving.',
    previewMetric: { label: 'Sample Active Customers', value: '64', note: 'Illustrative preview' },
    previewRows: [
      { left: 'Aarav Traders', right: '₹0 due', tone: 'success' },
      { left: 'Nirma Retail', right: '₹14,000 due', tone: 'info' },
      { left: 'Kiran Hardware', right: 'Opening: ₹8,500', tone: 'neutral' },
    ],
  },
  {
    id: 'products',
    category: 'operations',
    icon: 'package',
    title: 'Product & Inventory',
    shortLabel: 'Inventory',
    summary:
      'Maintain SKU, category, unit of measure, cost, selling price, tax, and reorder threshold alongside movement history and adjustments.',
    highlights: ['Reorder alerts (min 5)', 'Movement history', 'Reasoned adjustments'],
    rule: 'Low stock means quantity at or below threshold; zero or below is flagged out of stock.',
    previewMetric: { label: 'Sample Active SKUs', value: '128', note: 'Single location' },
    previewRows: [
      { left: 'Packing Tape 48mm', right: '4 left · Low', tone: 'warning' },
      { left: 'Thermal Roll 80mm', right: '0 left · Out', tone: 'danger' },
      { left: 'Kraft Box Medium', right: '46 left · OK', tone: 'success' },
    ],
  },
  {
    id: 'sales',
    category: 'operations',
    icon: 'receipt',
    title: 'Sales & Invoicing',
    shortLabel: 'Sales',
    summary:
      'Draft, edit drafts, and finalize sequential invoices with customer/product selection, discounts, tax, due dates, PDF, and credit notes.',
    highlights: ['Draft to Paid', 'Printable PDF', 'Cancellation & credit notes'],
    rule: 'Finalized invoices are never silently edited or deleted—use cancellation or credit notes.',
    previewMetric: { label: 'Sample Issued Invoices', value: '34', note: 'Illustrative preview' },
    previewRows: [
      { left: 'INV-1042 · Aarav Traders', right: 'Paid · ₹28,500', tone: 'success' },
      { left: 'INV-1041 · Nirma Retail', right: 'Partial · ₹14,000 due', tone: 'info' },
      { left: 'INV-1040 · Kiran Hardware', right: 'Draft · ₹11,800', tone: 'neutral' },
    ],
  },
  {
    id: 'suppliers',
    category: 'operations',
    icon: 'truck',
    title: 'Supplier Management',
    shortLabel: 'Suppliers',
    summary:
      'Create, search, edit, and archive suppliers with contact person, optional GSTIN, opening balance, purchases, and payable totals.',
    highlights: ['Vendor directory', 'Purchase history', 'Payable balance'],
    rule: 'Every purchase order and supplier payment links cleanly to a traceable vendor profile.',
    previewMetric: { label: 'Sample Active Suppliers', value: '21', note: 'Illustrative preview' },
    previewRows: [
      { left: 'Mehta Supplies', right: '₹19,200 due', tone: 'warning' },
      { left: 'Patel Packaging', right: '₹13,400 due', tone: 'warning' },
      { left: 'Solanki Plastics', right: 'Settled', tone: 'success' },
    ],
  },
  {
    id: 'purchases',
    category: 'finance',
    icon: 'shoppingBag',
    title: 'Purchases & Receiving',
    shortLabel: 'Purchases',
    summary:
      'Capture draft or ordered supplier purchases with quantities, unit cost, discounts, tax, supplier reference, and partial/full receipts.',
    highlights: ['Partial receipts', 'Supplier references', 'Cost & tax capture'],
    rule: 'Draft and ordered states never change stock; only confirmed received quantities add inventory.',
    previewMetric: { label: 'Sample Open POs', value: '6', note: 'Illustrative preview' },
    previewRows: [
      { left: 'PO-0218 · Mehta Supplies', right: 'Received', tone: 'success' },
      { left: 'PO-0217 · Patel Packaging', right: 'Part received', tone: 'info' },
      { left: 'PO-0216 · Solanki Plastics', right: 'Draft', tone: 'neutral' },
    ],
  },
  {
    id: 'payments',
    category: 'finance',
    icon: 'creditCard',
    title: 'Payments & Ledger Views',
    shortLabel: 'Payments',
    summary:
      'Record customer receipts and supplier payments across cash, UPI, bank transfer, cheque, or custom methods with allocations and reversals.',
    highlights: ['Full/partial allocation', 'Credit balances', 'Traceable reversals'],
    rule: 'Outstanding balances are calculated from allocations; posted payments are reversed, never deleted.',
    previewMetric: { label: 'Sample Collected (Jun)', value: '₹94,600', note: 'Illustrative preview' },
    previewRows: [
      { left: 'RCPT-310 · UPI', right: '₹28,500 allocated', tone: 'success' },
      { left: 'PAY-118 · Bank transfer', right: '₹16,000 paid', tone: 'info' },
      { left: 'RCPT-307 · Cheque', right: 'Reversed · Logged', tone: 'danger' },
    ],
  },
  {
    id: 'expenses',
    category: 'finance',
    icon: 'wallet',
    title: 'Expenses',
    shortLabel: 'Expenses',
    summary:
      'Create, edit drafts, and post expense entries with date, configurable category, payment method, reference, and notes.',
    highlights: ['Draft to Posted', 'Category filters', 'Method tracking'],
    rule: 'Optional file attachments remain deferred unless dedicated storage is approved.',
    previewMetric: { label: 'Sample Posted (Jun)', value: '₹24,850', note: 'Illustrative preview' },
    previewRows: [
      { left: 'Warehouse rent', right: '₹15,000 · Posted', tone: 'neutral' },
      { left: 'Local courier', right: '₹4,250 · Posted', tone: 'neutral' },
      { left: 'Office utilities', right: '₹5,600 · Draft', tone: 'warning' },
    ],
  },
  {
    id: 'reports',
    category: 'control',
    icon: 'barChart',
    title: 'Reports & Exports',
    shortLabel: 'Reports',
    summary:
      'Six core operational reports — sales, purchases, inventory, receivables, payables, and expenses — with consistent filtering and CSV export.',
    highlights: ['6 core reports', 'Date & status filters', 'CSV export'],
    rule: 'Report totals reconcile directly against posted invoices, receipts, purchases, and expenses.',
    previewMetric: { label: 'Core Reports Included', value: '6', note: 'All CSV-exportable' },
    previewRows: [
      { left: 'Sales & Purchase reports', right: 'CSV ready', tone: 'success' },
      { left: 'Inventory & low-stock', right: 'CSV ready', tone: 'success' },
      { left: 'Receivables, payables, expenses', right: 'CSV ready', tone: 'success' },
    ],
  },
  {
    id: 'settings',
    category: 'control',
    icon: 'settings',
    title: 'Settings & Master Data',
    shortLabel: 'Settings',
    summary:
      'Manage business profile, logo, invoice footer, numbering rules, tax rates, units, categories, payment methods, thresholds, and user access.',
    highlights: ['Numbering rules', 'Tax, units & categories', 'User management'],
    rule: 'Accessible to Administrators only; Staff accounts cannot modify system defaults or users.',
    previewMetric: { label: 'Access Control', value: 'Admin only', note: 'Owner maps to Admin' },
    previewRows: [
      { left: 'Currency & timezone', right: 'INR · Asia/Kolkata', tone: 'info' },
      { left: 'Default invoice terms', right: '15 days', tone: 'neutral' },
      { left: 'User & role management', right: 'Admin + Staff', tone: 'success' },
    ],
  },
];

export const REPORT_ITEMS = [
  {
    name: 'Sales Report',
    meta: 'Date range · Status',
    detail: 'Track Draft, Issued, Partially Paid, Paid, Overdue, and Cancelled invoices.',
  },
  {
    name: 'Purchase Report',
    meta: 'Date range · Supplier',
    detail: 'Summarize ordered and received purchases across supplier accounts.',
  },
  {
    name: 'Inventory Report',
    meta: 'Stock on hand · Threshold',
    detail: 'List active SKUs with low-stock and out-of-stock status clearly highlighted.',
  },
  {
    name: 'Customer Receivables',
    meta: 'Open balances',
    detail: 'Outstanding customer dues calculated from finalized invoices and allocations.',
  },
  {
    name: 'Supplier Payables',
    meta: 'Amounts due',
    detail: 'Remaining vendor obligations after confirmed receipts and posted payments.',
  },
  {
    name: 'Expense Summary',
    meta: 'Date range · Category',
    detail: 'Review posted business spending grouped by configurable expense category.',
  },
];

export const ROLE_SLIDES = [
  {
    id: 'administrator',
    tabLabel: 'Administrator',
    roleTag: 'Owner / Administrator Role',
    title: 'Administrator',
    icon: 'shield',
    summary:
      'Full control over business settings, master data, user accounts, operational transactions, reports, and complete audit history.',
    highlights: [
      'Manage business profile, INR/Asia-Kolkata defaults, taxes, and invoice numbering',
      'Create, update, and deactivate Staff accounts and assign module permissions',
      'Approve reversals, credit notes, stock adjustments, and view all six reports',
    ],
    panelRows: [
      { label: 'Settings & master data', value: 'Full access' },
      { label: 'User & role management', value: 'Full access' },
      { label: 'Transactions & reversals', value: 'Full access' },
      { label: 'Reports & CSV exports', value: 'All 6 reports' },
    ],
  },
  {
    id: 'staff',
    tabLabel: 'Staff',
    roleTag: 'Assigned Operations Role',
    title: 'Staff',
    icon: 'userCheck',
    summary:
      'Focused daily access strictly limited to permitted operational modules—keeping configuration, users, and destructive edits protected.',
    highlights: [
      'Work only inside modules explicitly enabled by an Administrator',
      'Handle everyday sales drafts, customer lookups, receiving, and stock checks',
      'Posted invoices and payments cannot be silently edited or deleted',
    ],
    panelRows: [
      { label: 'Settings & master data', value: 'Restricted' },
      { label: 'User & role management', value: 'Restricted' },
      { label: 'Assigned operations', value: 'By permission' },
      { label: 'Audit trail logging', value: 'Always recorded' },
    ],
  },
  {
    id: 'audit',
    tabLabel: 'Audit & Controls',
    roleTag: 'Permission View (Admin / Staff)',
    title: 'Traceable Controls',
    icon: 'lock',
    summary:
      'Not a separate third role—built directly into Administrator and Staff workflows so every key action records who acted and when.',
    highlights: [
      'Acting user and timestamp captured on important state changes',
      'Password reset is administrator-assisted; no public self-registration',
      'UI and future API enforce matching role and permission checks',
    ],
    panelRows: [
      { label: 'Sign-in & session expiry', value: 'Required (Stage 2)' },
      { label: 'Public registration', value: 'Disabled by scope' },
      { label: 'Negative stock', value: 'Blocked by default' },
      { label: 'Posted record history', value: 'Immutable' },
    ],
  },
];

export const PROPOSED_DEFAULTS = [
  { label: 'Currency', value: 'INR (₹)' },
  { label: 'Timezone', value: 'Asia/Kolkata' },
  { label: 'Payment terms', value: '15 days' },
  { label: 'Pricing basis', value: 'Tax-exclusive' },
  { label: 'Reorder threshold', value: '5 units' },
  { label: 'Stock location', value: 'Single site' },
];

export const OUT_OF_SCOPE_ITEMS = [
  'Payroll & HR',
  'Manufacturing / BOM',
  'Multi-warehouse stock',
  'Statutory tax filing',
  'Payment gateways',
  'Native mobile apps',
];

export const PREVIEW_TABS = [
  {
    id: 'overview',
    label: 'Overview',
    breadcrumb: 'Workspace / Overview',
    heading: 'Business overview',
    period: 'Sample: Jan–Jun',
    kpis: [
      { label: 'Sales (Sample)', value: '₹4,82,400', meta: '34 issued invoices', tone: 'neutral' },
      { label: 'Receivables', value: '₹84,200', meta: '6 awaiting payment', tone: 'info' },
      { label: 'Payables', value: '₹32,600', meta: '2 supplier dues', tone: 'warning' },
    ],
    chartTitle: 'Sales vs Purchases',
    chartSub: 'Illustrative monthly trend (INR)',
    bars: [
      { label: 'Jan', sales: 54, purchases: 38 },
      { label: 'Feb', sales: 68, purchases: 44 },
      { label: 'Mar', sales: 61, purchases: 49 },
      { label: 'Apr', sales: 82, purchases: 52 },
      { label: 'May', sales: 76, purchases: 48 },
      { label: 'Jun', sales: 94, purchases: 58 },
    ],
    rowsTitle: 'Recent sample activity',
    rows: [
      { id: 'INV-1042', label: 'Aarav Traders', status: 'Paid', tone: 'success', amount: '₹28,500' },
      { id: 'PO-0218', label: 'Mehta Supplies', status: 'Received', tone: 'info', amount: '₹19,200' },
      { id: 'SKU-409', label: 'Packing Tape 48mm', status: 'Low stock (4)', tone: 'warning', amount: 'Min: 5' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    breadcrumb: 'Workspace / Inventory',
    heading: 'Stock status',
    period: 'Default min: 5 units',
    kpis: [
      { label: 'Active SKUs', value: '128', meta: 'Single location', tone: 'neutral' },
      { label: 'Low Stock', value: '7', meta: 'At or below 5', tone: 'warning' },
      { label: 'Out of Stock', value: '2', meta: 'Blocked from issue', tone: 'danger' },
    ],
    chartTitle: 'Stock Movements',
    chartSub: 'Receipts vs sales issues',
    bars: [
      { label: 'Jan', sales: 42, purchases: 60 },
      { label: 'Feb', sales: 58, purchases: 52 },
      { label: 'Mar', sales: 64, purchases: 70 },
      { label: 'Apr', sales: 51, purchases: 62 },
      { label: 'May', sales: 72, purchases: 68 },
      { label: 'Jun', sales: 60, purchases: 78 },
    ],
    rowsTitle: 'Sample stock alerts',
    rows: [
      { id: 'SKU-409', label: 'Packing Tape 48mm', status: 'Low stock', tone: 'warning', amount: '4 left' },
      { id: 'SKU-112', label: 'Thermal Roll 80mm', status: 'Out of stock', tone: 'danger', amount: '0 left' },
      { id: 'SKU-204', label: 'Kraft Box Medium', status: 'In stock', tone: 'success', amount: '46 left' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    breadcrumb: 'Workspace / Sales & Invoicing',
    heading: 'Invoice queue',
    period: '15-day default terms',
    kpis: [
      { label: 'Drafts', value: '5', meta: 'No stock deducted', tone: 'neutral' },
      { label: 'Open / Partial', value: '9', meta: '₹84,200 open', tone: 'info' },
      { label: 'Paid', value: '25', meta: '₹3,98,200 settled', tone: 'success' },
    ],
    chartTitle: 'Collection Pace',
    chartSub: 'Issued vs collected',
    bars: [
      { label: 'Jan', sales: 66, purchases: 58 },
      { label: 'Feb', sales: 70, purchases: 63 },
      { label: 'Mar', sales: 75, purchases: 68 },
      { label: 'Apr', sales: 80, purchases: 71 },
      { label: 'May', sales: 86, purchases: 74 },
      { label: 'Jun', sales: 92, purchases: 84 },
    ],
    rowsTitle: 'Sample invoices',
    rows: [
      { id: 'INV-1042', label: 'Aarav Traders', status: 'Paid', tone: 'success', amount: '₹28,500' },
      { id: 'INV-1041', label: 'Nirma Retail', status: 'Partially Paid', tone: 'info', amount: '₹14,000 due' },
      { id: 'INV-1040', label: 'Kiran Hardware', status: 'Draft', tone: 'neutral', amount: '₹11,800' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    breadcrumb: 'Workspace / Reports & Exports',
    heading: 'Operational reports',
    period: '6 CSV-ready summaries',
    kpis: [
      { label: 'Core Reports', value: '6', meta: 'Reconciled totals', tone: 'neutral' },
      { label: 'Expenses (Sample)', value: '₹24,850', meta: 'Jun posted spend', tone: 'info' },
      { label: 'Exports', value: 'CSV', meta: 'Tabular format', tone: 'success' },
    ],
    chartTitle: 'Expense Mix',
    chartSub: 'Sample monthly spend',
    bars: [
      { label: 'Jan', sales: 34, purchases: 28 },
      { label: 'Feb', sales: 41, purchases: 30 },
      { label: 'Mar', sales: 39, purchases: 33 },
      { label: 'Apr', sales: 46, purchases: 35 },
      { label: 'May', sales: 43, purchases: 32 },
      { label: 'Jun', sales: 48, purchases: 36 },
    ],
    rowsTitle: 'Available report views',
    rows: [
      { id: 'RPT-01', label: 'Sales & Purchases', status: 'Ready', tone: 'success', amount: 'CSV' },
      { id: 'RPT-02', label: 'Inventory & Alerts', status: 'Ready', tone: 'success', amount: 'CSV' },
      { id: 'RPT-03', label: 'Receivables, Payables, Expenses', status: 'Ready', tone: 'success', amount: 'CSV' },
    ],
  },
];

export const TOUR_STEPS = [
  {
    tab: 'overview',
    title: 'This is your operational overview',
    body: 'Track sales, receivables, payables, and recent transactions in INR (Asia/Kolkata). All figures shown here are illustrative sample values.',
  },
  {
    tab: 'inventory',
    title: 'Clear stock thresholds by default',
    body: 'Items at or below the threshold (default: 5 units) surface as Low Stock; zero or below blocks issue unless configured otherwise.',
  },
  {
    tab: 'sales',
    title: 'Drafts never alter live stock',
    body: 'Edit drafts freely, then issue sequential invoices with discounts, tax, and 15-day due dates. Posted records stay auditable via credit notes.',
  },
];

export const MASONRY_COLUMNS = [
  [
    {
      label: 'Opening Balances',
      category: 'Customers & Suppliers',
      detail: 'Capture optional opening receivable or payable balances when onboarding accounts.',
    },
    {
      label: 'Optional GSTIN',
      category: 'Party Master Data',
      detail: 'Store GSTIN only where applicable alongside address, phone, email, and notes.',
    },
    {
      label: 'Sequential Numbering',
      category: 'Sales & Invoicing',
      detail: 'Generate clean sequential invoice numbers using configurable prefix rules.',
    },
  ],
  [
    {
      label: 'Partial & Full Receipts',
      category: 'Purchases & Receiving',
      detail: 'Update stock strictly for confirmed received quantities—never drafts.',
    },
    {
      label: 'Reversible Ledger',
      category: 'Payments',
      detail: 'Allocate across cash, UPI, bank transfer, or cheque with traceable reversals.',
      isCenterHero: true,
    },
    {
      label: 'Reasoned Adjustments',
      category: 'Inventory Control',
      detail: 'Log manual stock corrections with acting user, timestamp, and reason.',
    },
  ],
  [
    {
      label: 'Printable Invoice PDF',
      category: 'Billing Output',
      detail: 'Generate crisp downloadable invoices alongside cancellation and credit-note flows.',
    },
    {
      label: 'Archive, Never Lose',
      category: 'Record Integrity',
      detail: 'Archive inactive parties and products while keeping transaction histories intact.',
    },
    {
      label: 'CSV Exports',
      category: 'Reporting',
      detail: 'Export sales, purchases, inventory, receivables, payables, and expenses cleanly.',
    },
  ],
];

export const DIFFERENCE_POINTS = [
  {
    title: 'Built for one business, not enterprise bloat',
    body: 'No payroll, manufacturing, multi-warehouse complexity, or statutory filing sprawl—just the ten modules small operations actually run daily.',
  },
  {
    title: 'Auditability designed into the core',
    body: 'Drafts remain flexible while issued invoices, confirmed receipts, and posted payments preserve history through credit notes and reversals.',
  },
  {
    title: 'Role-aware from the ground up',
    body: 'Administrators configure settings, taxes, and user accounts; Staff work strictly inside assigned operational modules.',
  },
];

export const EDITORIAL_ROWS = [
  {
    id: 'ed-purpose',
    title: 'Purpose-built for small businesses',
    body: 'Every workflow addresses real everyday needs—customers, products, stock, billing, purchasing, payments, expenses, and reporting.',
  },
  {
    id: 'ed-simple',
    title: 'Calm, fast, and uncluttered',
    body: 'Clean light workspace hierarchy inside Stage 3, predictable totals, keyboard-friendly controls, and zero noisy dashboards.',
  },
  {
    id: 'ed-traceable',
    title: 'Traceable stock and money rules',
    body: 'Confirmed receipts add stock, issued sales deduct stock, and reversals replace silent deletions across posted financial entries.',
  },
  {
    id: 'ed-roles',
    title: 'Clear Administrator and Staff separation',
    body: 'Business settings, taxes, numbering, and user provisioning stay under Administrator control while Staff focus on assigned tasks.',
  },
];

export const STAT_TILES = [
  {
    id: 'stat-modules',
    target: 10,
    suffix: '',
    label: 'MVP Modules',
    sub: 'All technical scope areas covered',
    tone: 'light',
  },
  {
    id: 'stat-reports',
    target: 6,
    suffix: '',
    label: 'CSV Reports',
    sub: 'Sales, purchases, stock, dues, spend',
    tone: 'dark',
  },
  {
    id: 'stat-threshold',
    target: 5,
    suffix: '',
    label: 'Default Min Stock',
    sub: 'Configurable reorder threshold per SKU',
    tone: 'light',
  },
  {
    id: 'stat-roles',
    target: 2,
    suffix: '',
    label: 'Defined Roles',
    sub: 'Administrator & Staff access control',
    tone: 'dark',
  },
];

export const FAQ_ITEMS = [
  {
    id: 'faq-modules',
    question: 'What can I manage inside Bizora?',
    answer:
      'Everything for daily business operations: Dashboard analytics, Customers, Suppliers, Products, Inventory with low-stock alerts, Purchases & Receiving, Sales & Invoicing (with printable A4 PDFs), Payments & Ledgers, Expenses, CSV Reports, and Team Management.',
  },
  {
    id: 'faq-multi',
    question: 'Can I register my business and invite my team?',
    answer:
      'Yes. Register your business from the sign-in page, then invite Managers, Sales Staff, or Purchasing Staff from Team Members. You can also switch between multiple businesses from the header if your account belongs to more than one.',
  },
  {
    id: 'faq-roles',
    question: 'How do roles and permissions work?',
    answer:
      'Business Owners have full access including Settings, taxes, master data, and Team Members. Managers, Sales Staff, and Purchasing Staff see only the modules and actions assigned to their role.',
  },
  {
    id: 'faq-stock',
    question: 'When does inventory actually increase or decrease?',
    answer:
      'Draft invoices and draft purchase orders never change stock. Stock increases only when you confirm received quantities on a purchase order, and decreases when you finalize an invoice. Negative stock is blocked by default and auditable if enabled in Settings.',
  },
  {
    id: 'faq-pdf',
    question: 'Can I customize my invoices and download PDFs?',
    answer:
      'Yes. Upload your business logo, configure your invoice prefix, starting number, tax label, payment terms, and footer note in Settings. Every invoice generates a clean, single-page A4 Tax Invoice PDF ready to print or save.',
  },
  {
    id: 'faq-currency',
    question: 'Which currencies, tax labels, and themes are supported?',
    answer:
      'Bizora defaults to INR (₹) and Asia/Kolkata with GST, and lets you configure USD, EUR, or GBP, custom timezones, tax labels (GST/VAT), and switch cleanly between Light mode and Dark mode in Settings.',
  },
  {
    id: 'faq-exports',
    question: 'Can I filter records by date and export reports?',
    answer:
      'Yes. Every operational tab includes a From → To date filter and pagination for large datasets. Reports export formula-safe CSV files for Sales, Purchases, Inventory, Receivables, Payables, and Expenses.',
  },
  {
    id: 'faq-support',
    question: 'How do I report an issue or share a review?',
    answer:
      'Sign in and open Settings → Feedback & support. Public reviews appear in the Reviews section above, while reported issues are saved and forwarded to our support team.',
  },
];

