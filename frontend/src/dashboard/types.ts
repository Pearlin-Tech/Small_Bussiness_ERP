export type BusinessId = 'aarav' | 'mehta';

export type RoleKey = 'owner' | 'manager' | 'sales' | 'purchasing';

export type ModuleId =
  | 'dashboard'
  | 'invoices'
  | 'customers'
  | 'products'
  | 'inventory'
  | 'purchases'
  | 'suppliers'
  | 'payments'
  | 'expenses'
  | 'reports'
  | 'settings'
  | 'team';

export type DateRangeKey = 'today' | 'week' | 'month' | 'quarter' | 'custom';
export type ChartMetric = 'both' | 'sales' | 'expenses';
export type InvoiceStatus = 'Paid' | 'Partial' | 'Unpaid' | 'Draft';
export type PurchaseStatus = 'Received' | 'Partial' | 'Ordered';
export type ExpenseStatus = 'Posted' | 'Draft';
export type PaymentType = 'Incoming' | 'Outgoing';
export type PaymentStatus = 'Completed' | 'Reversed';

export interface Business {
  id: BusinessId;
  name: string;
  city: string;
  currency: 'INR';
  gstin: string;
  address?: string;
  phone?: string;
  poPrefix?: string;
  paymentTerms?: string;
  invoicePrefix: string;
  defaultTaxRate: number;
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
  city: string;
  creditLimit: number;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  city: string;
  paymentTerms: string;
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
  imageUrl?: string;
  qrCode?: string;
}

export interface InvoiceItem {
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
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
  tax: number;
  total: number;
  paidAmount: number;
  status: InvoiceStatus;
}

export interface Purchase {
  id: string;
  number: string;
  supplierId: string;
  supplierName: string;
  date: string;
  total: number;
  paidAmount: number;
  orderedQty: number;
  receivedQty: number;
  status: PurchaseStatus;
  summary: string;
}

export interface Payment {
  id: string;
  ref: string;
  date: string;
  partyName: string;
  type: PaymentType;
  method: 'UPI' | 'Bank Transfer' | 'Cash' | 'Card';
  amount: number;
  allocation: string;
  status: PaymentStatus;
}

export interface Expense {
  id: string;
  number: string;
  date: string;
  category: 'Rent' | 'Utilities' | 'Payroll' | 'Logistics' | 'Marketing' | 'Maintenance' | 'Supplies';
  vendor: string;
  note: string;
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
