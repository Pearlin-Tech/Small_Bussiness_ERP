export type BusinessId = 'aarav' | 'mehta';

export type RoleKey = 'owner' | 'manager' | 'sales' | 'purchasing';

export type ModuleId =
  | 'dashboard'
  | 'invoices'
  | 'customers'
  | 'products'
  | 'inventory'
  | 'warehouses'
  | 'purchases'
  | 'suppliers'
  | 'payments'
  | 'expenses'
  | 'reports'
  | 'accounting'
  | 'payroll'
  | 'settings'
  | 'team'
  | 'activity'
  | 'assistant'
  | 'scanner'
  | 'gst'
  | 'alerts'
  | 'imports'
  | 'integrations'
  | 'group'
  | 'devices';

export type DateRangeKey = 'today' | 'week' | 'month' | 'quarter' | 'custom';
export type ChartMetric = 'both' | 'sales' | 'expenses';
export type InvoiceStatus = 'Paid' | 'Partial' | 'Unpaid' | 'Draft' | 'Cancelled';
export type PurchaseStatus = 'Draft' | 'Received' | 'Partial' | 'Ordered' | 'Cancelled';
export type ExpenseStatus = 'Posted' | 'Draft';
export type PaymentType = 'Incoming' | 'Outgoing';
export type PaymentStatus = 'Completed' | 'Reversed';

export interface Business {
  id: BusinessId;
  name: string;
  city: string;
  currency: 'INR' | string;
  timezone?: string;
  gstin: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  poPrefix?: string;
  paymentTerms?: string;
  invoicePrefix: string;
  invoiceNextNumber?: number;
  invoiceFooter?: string;
  defaultTaxRate: number;
  taxLabel?: string;
  defaultLowStockThreshold?: number;
  allowNegativeStock?: boolean;
  upiId?: string;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNo?: string;
  bankIfsc?: string;
  razorpayKeyId?: string;
  autoPayQrOnInvoice?: boolean;
  autoMarkPaidOnWebhook?: boolean;
  industry: string;
}

export interface UserSession {
  name: string;
  email: string;
  role: RoleKey;
  roleLabel: string;
  businessId: BusinessId;
  businessIds: BusinessId[];
}

export interface Customer {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address?: string;
  city: string;
  gstin?: string;
  notes?: string;
  creditLimit: number;
  openingBalance?: number;
  archived?: boolean;
  createdAt: string;
}

export interface CustomerTransaction {
  id: string;
  date: string;
  type: 'OPENING_BALANCE' | 'INVOICE' | 'RECEIPT' | 'REVERSAL';
  ref: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  status: string;
}

export interface CustomerProfilePayload {
  customer: Customer & {
    totalBilled: number;
    totalReceived: number;
    outstandingBalance: number;
    utilizationPct: number;
    invoiceCount: number;
    receiptCount: number;
  };
  invoices: (Invoice & { balanceDue: number })[];
  receipts: {
    id: string;
    ref: string;
    date: string;
    method: string;
    amount: number;
    allocation: string;
    status: string;
  }[];
  transactions: CustomerTransaction[];
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address?: string;
  city: string;
  gstin?: string;
  notes?: string;
  paymentTerms: string;
  openingBalance?: number;
  archived?: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitPrice: number;
  costPrice: number;
  taxRate: number;
  stock: number;
  threshold: number;
  unit: string;
  active?: boolean;
  imageUrl?: string;
  qrCode?: string;
}

export type InventoryMovementType =
  | 'PURCHASE_RECEIPT'
  | 'SALES_ISSUE'
  | 'MANUAL_ADJUSTMENT'
  | 'RETURN'
  | 'CORRECTION';

export interface InventoryMovement {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  type: InventoryMovementType;
  delta: number;
  balanceAfter: number | null;
  reason: string;
  refType?: string;
  userName: string;
  warehouseId?: string | null;
  warehouseName?: string | null;
  negativeOverride?: boolean;
  createdAt: string;
}

export interface InvoiceItem {
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
  discount?: number;
  taxRate: number;
}

export interface Invoice {
  id: string;
  number: string;
  customerId: string;
  customerName: string;
  date: string; // YYYY-MM-DD
  dueDate: string;
  items: InvoiceItem[];
  subtotal: number;
  discount?: number;
  tax: number;
  total: number;
  paidAmount: number;
  status: InvoiceStatus;
  isOverdue?: boolean;
  notes?: string;
  cancelReason?: string;
}

export interface Purchase {
  id: string;
  number: string;
  supplierId: string;
  supplierName: string;
  productId?: string;
  supplierRef?: string;
  date: string;
  subtotal?: number;
  discount?: number;
  tax?: number;
  total: number;
  paidAmount: number;
  orderedQty: number;
  receivedQty: number;
  status: PurchaseStatus;
  summary: string;
  notes?: string;
}

export interface Payment {
  id: string;
  customerId?: string;
  supplierId?: string;
  ref: string;
  date: string;
  partyName: string;
  type: PaymentType;
  method: string; // label from the business payment-method list
  amount: number;
  allocation: string;
  reference?: string;
  notes?: string;
  reverseReason?: string;
  status: PaymentStatus;
  invoiceId?: string;
  purchaseId?: string;
}

export interface Expense {
  id: string;
  number: string;
  date: string;
  category: string;
  vendor: string;
  method?: string;
  reference?: string;
  note: string;
  attachmentUrl?: string;
  amount: number;
  status: ExpenseStatus;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: RoleKey;
  modules: ModuleId[];
  status: 'Active' | 'Invited' | 'Suspended';
  lastActive: string;
}

export interface ActivityAlert {
  id: string;
  tone: 'warning' | 'danger' | 'info';
  title: string;
  detail: string;
  time: string;
  module: ModuleId;
  unread: boolean;
}

export interface BusinessDataset {
  business: Business;
  customers: Customer[];
  suppliers: Supplier[];
  products: Product[];
  invoices: Invoice[];
  purchases: Purchase[];
  payments: Payment[];
  expenses: Expense[];
  team: TeamMember[];
  masterItems?: { id: string; kind: string; value: string }[];
  alerts: ActivityAlert[];
}

export type QuickActionKind =
  | 'invoice'
  | 'customer'
  | 'product'
  | 'purchase'
  | 'payment'
  | 'expense'
  | 'team'
  | null;
