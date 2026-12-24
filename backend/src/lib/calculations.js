// Pure business calculations: money, invoice pricing, stock rules, balances and dates.
// Kept free of database access so they can be unit tested directly (see backend/test).

// Money is stored as integer paise (100 paise = ₹1).
export const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
export const toRupees = (paise) => Math.round(Number(paise || 0)) / 100;

// Returns YYYY-MM-DD in UTC, or '' when there is no date (never a made-up date).
export const isoDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export const isInvoiceOverdue = (inv, today = new Date()) => {
  if (inv.status !== 'UNPAID' && inv.status !== 'PARTIAL') return false;
  if (!inv.dueDate) return false;
  return isoDate(inv.dueDate) < isoDate(today);
};

/**
 * Prices invoice lines in integer paise.
 * @param rawLines  [{ productId, qty, unitPrice?(rupees), discount?(rupees), taxRate? }]
 * @param products  Map productId -> { id, name, unitPriceP, taxRate }
 * @param invoiceDiscountRupees  invoice-level discount in rupees
 */
export function priceInvoiceLines(rawLines, products, invoiceDiscountRupees = 0) {
  let subtotalP = 0;
  let lineDiscountSumP = 0;
  let taxP = 0;
  const resolved = [];

  for (const line of rawLines) {
    const product = products.get(line.productId);
    if (!product) throw Object.assign(new Error('Selected product was not found in this business.'), { status: 404 });
    const unitPriceP = line.unitPrice !== undefined ? toPaise(line.unitPrice) : product.unitPriceP;
    const taxRate = line.taxRate !== undefined ? line.taxRate : product.taxRate;
    const grossP = unitPriceP * line.qty;
    const discountP = Math.min(grossP, toPaise(line.discount ?? 0));
    const netP = Math.max(0, grossP - discountP);
    const lineTaxP = Math.round((netP * taxRate) / 100);

    subtotalP += grossP;
    lineDiscountSumP += discountP;
    taxP += lineTaxP;
    resolved.push({ productId: product.id, name: product.name, qty: line.qty, unitPriceP, discountP, taxRate });
  }

  const maxExtraDiscountP = Math.max(0, subtotalP - lineDiscountSumP);
  const extraDiscountP = Math.min(maxExtraDiscountP, toPaise(invoiceDiscountRupees));
  const discountP = lineDiscountSumP + extraDiscountP;
  // Invoice-level discount reduces tax proportionally, in integer paise.
  if (extraDiscountP > 0 && maxExtraDiscountP > 0) {
    taxP = Math.round((taxP * (maxExtraDiscountP - extraDiscountP)) / maxExtraDiscountP);
  }
  const totalP = Math.max(0, subtotalP - discountP + taxP);

  return { resolved, subtotalP, discountP, taxP, totalP };
}

/**
 * Applies a stock movement to the current quantity.
 * Negative results are refused unless the business allows negative stock.
 */
export function stockAfterMovement(current, delta, allowNegative) {
  const next = current + delta;
  if (delta < 0 && !allowNegative && next < 0) {
    return { ok: false, next: current };
  }
  return { ok: true, next };
}

/** Stock status used by alerts: 'out' at zero or below, 'low' at or under threshold, otherwise 'in'. */
export function stockStatus(stock, threshold) {
  if (stock <= 0) return 'out';
  if (stock <= threshold) return 'low';
  return 'in';
}

/** Customer balances: billed (non-draft, non-cancelled) plus opening, minus completed receipts. */
export function computeCustomerBalances(customer, invoices, payments) {
  const validInvoices = invoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'CANCELLED');
  const totalBilledP = validInvoices.reduce((s, i) => s + i.totalP, 0);
  const completedReceipts = payments.filter((p) => p.type === 'INCOMING' && p.status === 'COMPLETED');
  const totalReceivedP = completedReceipts.reduce((s, p) => s + p.amountP, 0);
  const openingBalP = customer.openingBalP || 0;
  const outstandingP = Math.max(0, openingBalP + totalBilledP - totalReceivedP);
  return { validInvoices, completedReceipts, totalBilledP, totalReceivedP, openingBalP, outstandingP };
}

/** Supplier balances: purchased (non-draft, non-cancelled) plus opening, minus completed payments out. */
export function computeSupplierBalances(supplier, purchases, payments) {
  const validPos = purchases.filter((po) => po.status !== 'DRAFT' && po.status !== 'CANCELLED');
  const totalPurchasedP = validPos.reduce((s, po) => s + po.totalP, 0);
  const completedPayments = payments.filter((p) => p.type === 'OUTGOING' && p.status === 'COMPLETED');
  const totalPaidP = completedPayments.reduce((s, p) => s + p.amountP, 0);
  const openingBalP = supplier.openingBalP || 0;
  const payableP = Math.max(0, openingBalP + totalPurchasedP - totalPaidP);
  return { validPos, completedPayments, totalPurchasedP, totalPaidP, openingBalP, payableP };
}

/** Remaining amount on an invoice or purchase order in paise. */
export const remainingP = (doc) => Math.max(0, doc.totalP - doc.paidAmountP);
