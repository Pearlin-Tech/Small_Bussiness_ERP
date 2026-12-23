import { downloadCSV } from './format';
import { printReportPdf } from './reportPdf';
import type { BusinessDataset, ModuleId } from '../types';

export function buildModuleExport(module: ModuleId, dataset: BusinessDataset): {
  slug: string;
  title: string;
  columns: string[];
  rows: (string | number)[][];
} {
  if (module === 'invoices') {
    return {
      slug: 'invoices',
      title: 'Sales & Invoices Report',
      columns: ['Invoice #', 'Customer', 'Date', 'Due Date', 'Status', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Balance'],
      rows: dataset.invoices.map((i) => [
        i.number,
        i.customerName,
        i.date,
        i.dueDate,
        i.isOverdue ? 'Overdue' : i.status,
        i.subtotal,
        i.discount || 0,
        i.tax,
        i.total,
        i.paidAmount,
        Math.max(0, i.total - i.paidAmount),
      ]),
    };
  }

  if (module === 'customers') {
    return {
      slug: 'customers',
      title: 'Customers & Receivables Report',
      columns: ['Customer', 'Contact', 'Phone', 'Email', 'City', 'GSTIN', 'Opening Bal', 'Total Billed', 'Received', 'Outstanding', 'Status'],
      rows: dataset.customers.map((c) => {
        const billed = dataset.invoices
          .filter((i) => i.customerId === c.id && i.status !== 'Draft' && i.status !== 'Cancelled')
          .reduce((s, i) => s + i.total, 0);
        const received = dataset.payments
          .filter((p) => p.type === 'Incoming' && p.status === 'Completed' && (p.customerId === c.id || (!p.customerId && p.partyName === c.name)))
          .reduce((s, p) => s + p.amount, 0);
        const opening = c.openingBalance || 0;
        const due = Math.max(0, opening + billed - received);
        return [
          c.name,
          c.contact,
          c.phone,
          c.email,
          c.city,
          c.gstin || '',
          opening,
          billed,
          received,
          due,
          c.archived ? 'Archived' : 'Active',
        ];
      }),
    };
  }

  if (module === 'products' || module === 'inventory') {
    return {
      slug: module,
      title: module === 'inventory' ? 'Inventory Stock Report' : 'Products Catalog Report',
      columns: ['SKU', 'Product', 'Category', 'Unit', 'Stock', 'Threshold', 'Status', 'Cost Price', 'Selling Price', 'Tax %', 'Stock Value'],
      rows: dataset.products.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.unit,
        p.stock,
        p.threshold,
        p.active === false ? 'Inactive' : p.stock <= 0 ? 'Out of stock' : p.stock <= p.threshold ? 'Low stock' : 'In stock',
        p.costPrice,
        p.unitPrice,
        p.taxRate,
        Math.max(0, p.stock) * p.costPrice,
      ]),
    };
  }

  if (module === 'purchases') {
    return {
      slug: 'purchases',
      title: 'Purchases & Receiving Report',
      columns: ['PO #', 'Supplier', 'Supplier Ref', 'Date', 'Ordered Qty', 'Received Qty', 'Status', 'Total', 'Paid', 'Balance'],
      rows: dataset.purchases.map((p) => [
        p.number,
        p.supplierName,
        p.supplierRef || '',
        p.date,
        p.orderedQty,
        p.receivedQty,
        p.status,
        p.total,
        p.paidAmount,
        Math.max(0, p.total - p.paidAmount),
      ]),
    };
  }

  if (module === 'suppliers') {
    return {
      slug: 'suppliers',
      title: 'Suppliers & Payables Report',
      columns: ['Supplier', 'Contact', 'Phone', 'Email', 'City', 'GSTIN', 'Terms', 'Opening Bal', 'Purchased', 'Paid', 'Payable', 'Status'],
      rows: dataset.suppliers.map((s) => {
        const purchased = dataset.purchases
          .filter((p) => p.supplierId === s.id && p.status !== 'Draft' && p.status !== 'Cancelled')
          .reduce((sum, p) => sum + p.total, 0);
        const paid = dataset.payments
          .filter((p) => p.type === 'Outgoing' && p.status === 'Completed' && (p.supplierId === s.id || (!p.supplierId && p.partyName === s.name)))
          .reduce((sum, p) => sum + p.amount, 0);
        const opening = s.openingBalance || 0;
        const due = Math.max(0, opening + purchased - paid);
        return [
          s.name,
          s.contact,
          s.phone,
          s.email,
          s.city,
          s.gstin || '',
          s.paymentTerms,
          opening,
          purchased,
          paid,
          due,
          s.archived ? 'Archived' : 'Active',
        ];
      }),
    };
  }

  if (module === 'payments') {
    return {
      slug: 'payments',
      title: 'Payments & Ledger Report',
      columns: ['Ref', 'Date', 'Party', 'Type', 'Method', 'Reference', 'Allocation', 'Status', 'Amount'],
      rows: dataset.payments.map((p) => [
        p.ref,
        p.date,
        p.partyName,
        p.type,
        p.method,
        p.reference || '',
        p.allocation,
        p.status,
        p.amount,
      ]),
    };
  }

  if (module === 'expenses') {
    return {
      slug: 'expenses',
      title: 'Expenses Report',
      columns: ['Voucher #', 'Date', 'Category', 'Vendor', 'Method', 'Reference', 'Status', 'Amount', 'Note'],
      rows: dataset.expenses.map((e) => [
        e.number,
        e.date,
        e.category,
        e.vendor,
        e.method || 'Bank Transfer',
        e.reference || '',
        e.status,
        e.amount,
        e.note || '',
      ]),
    };
  }

  // Dashboard / Reports summary fallback — period KPIs snapshot
  const issuedSales = dataset.invoices.filter((i) => i.status !== 'Draft' && i.status !== 'Cancelled');
  const totalSales = issuedSales.reduce((s, i) => s + i.total, 0);
  const postedExp = dataset.expenses.filter((e) => e.status === 'Posted').reduce((s, e) => s + e.amount, 0);
  const openRec =
    issuedSales.reduce((s, i) => s + Math.max(0, i.total - i.paidAmount), 0) +
    dataset.customers.filter((c) => !c.archived).reduce((s, c) => s + (c.openingBalance || 0), 0);
  const openPay =
    dataset.purchases.filter((p) => p.status !== 'Draft' && p.status !== 'Cancelled').reduce((s, p) => s + Math.max(0, p.total - p.paidAmount), 0) +
    dataset.suppliers.filter((s) => !s.archived).reduce((sum, s) => sum + (s.openingBalance || 0), 0);
  const activeProds = dataset.products.filter((p) => p.active !== false);
  const lowCount = activeProds.filter((p) => p.stock > 0 && p.stock <= p.threshold).length;
  const outCount = activeProds.filter((p) => p.stock <= 0).length;

  return {
    slug: 'dashboard-summary',
    title: 'Business Period Summary',
    columns: ['Metric', 'Value', 'Notes'],
    rows: [
      ['Total Sales (Issued)', totalSales, `${issuedSales.length} issued invoices`],
      ['Posted Expenses', postedExp, `${dataset.expenses.filter((e) => e.status === 'Posted').length} vouchers`],
      ['Net Operating Surplus', Math.max(0, totalSales - postedExp), 'Sales minus posted expenses'],
      ['Customer Receivables', openRec, 'Includes active opening balances'],
      ['Supplier Payables', openPay, 'Includes active opening balances'],
      ['Active Products', activeProds.length, `${lowCount} low stock · ${outCount} out of stock`],
      ['Payments Recorded', dataset.payments.filter((p) => p.status === 'Completed').length, 'Completed entries in period'],
    ],
  };
}

export function exportModuleData(
  module: ModuleId,
  dataset: BusinessDataset,
  periodLabel: string,
  format: 'csv' | 'pdf'
) {
  const safeSlug = periodLabel.replace(/[^0-9a-zA-Z]+/g, '-').replace(/^-|-$/g, '');
  const exp = buildModuleExport(module, dataset);
  if (format === 'csv') {
    downloadCSV(`${dataset.business.id}-${exp.slug}-${safeSlug}.csv`, exp.columns, exp.rows);
    return;
  }
  printReportPdf({
    title: exp.title,
    subtitle: `Period: ${periodLabel}`,
    business: dataset.business,
    columns: exp.columns,
    rows: exp.rows,
  });
}
