// Server-side invoice PDF rendering (PDFKit). Input amounts are integer paise; output is a Buffer.
import PDFDocument from 'pdfkit';
import { toRupees } from './calculations.js';

// Standard PDF fonts lack the ₹ glyph, so amounts are printed with an "INR" prefix.
const money = (paise) =>
  `INR ${Number(toRupees(paise)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Dates follow the business timezone (Asia/Kolkata by default); an unknown timezone falls back safely.
const fmtDate = (d, tz) => {
  if (!d) return '-';
  const opts = { day: '2-digit', month: 'short', year: 'numeric' };
  try {
    return new Date(d).toLocaleDateString('en-IN', { ...opts, timeZone: tz || 'Asia/Kolkata' });
  } catch {
    return new Date(d).toLocaleDateString('en-IN', { ...opts, timeZone: 'Asia/Kolkata' });
  }
};

/**
 * @param {object} data
 *  business: { name, address, city, phone, gstin, invoiceFooter, upiId, bankName, bankAccountName, bankAccountNo, bankIfsc, taxLabel, currency }
 *  invoice:  { number, status, date, dueDate, subtotalP, discountP, taxP, totalP, paidAmountP, notes, cancelReason, items: [{ name, qty, unitPriceP, discountP, taxRate }] }
 *  customer: { name, contact, phone, email, address, city, gstin }
 */
export function renderInvoicePdf({ business, invoice, customer }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const taxLabel = business.taxLabel || 'GST';
    const left = 40;
    const right = 555;

    // Header
    doc.font('Helvetica-Bold').fontSize(18).text(business.name || 'Business', left, 40);
    doc.font('Helvetica').fontSize(9).fillColor('#475569');
    const addr = [business.address, business.city].filter(Boolean).join(', ');
    if (addr) doc.text(addr, left);
    const contact = [business.phone, business.gstin ? `GSTIN: ${business.gstin}` : null].filter(Boolean).join('  |  ');
    if (contact) doc.text(contact, left);

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14).text('TAX INVOICE', right - 200, 40, { width: 200, align: 'right' });
    doc.font('Helvetica').fontSize(9).fillColor('#475569');
    doc.text(`Invoice No: ${invoice.number}`, right - 200, 60, { width: 200, align: 'right' });
    doc.text(`Date: ${fmtDate(invoice.date, business.timezone)}`, right - 200, doc.y, { width: 200, align: 'right' });
    doc.text(`Due: ${fmtDate(invoice.dueDate, business.timezone)}`, right - 200, doc.y, { width: 200, align: 'right' });
    doc.text(`Status: ${invoice.status}`, right - 200, doc.y, { width: 200, align: 'right' });

    // Bill to
    doc.moveDown(1.5);
    const billY = doc.y;
    doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(10).text('Bill to', left, billY);
    doc.font('Helvetica').fontSize(9).fillColor('#334155');
    doc.text(customer.name || 'Customer');
    if (customer.contact) doc.text(customer.contact);
    const custAddr = [customer.address, customer.city].filter(Boolean).join(', ');
    if (custAddr) doc.text(custAddr);
    if (customer.gstin) doc.text(`GSTIN: ${customer.gstin}`);
    if (customer.phone) doc.text(`Phone: ${customer.phone}`);

    // Items table
    const top = Math.max(doc.y + 18, billY + 90);
    const cols = { no: left, item: left + 25, qty: 300, rate: 350, disc: 420, tax: 470, amt: 500 };
    doc.rect(left, top, right - left, 20).fill('#0f766e');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5);
    doc.text('#', cols.no + 4, top + 6, { width: 20 });
    doc.text('Item', cols.item, top + 6, { width: 260 });
    doc.text('Qty', cols.qty, top + 6, { width: 45, align: 'right' });
    doc.text('Rate', cols.rate, top + 6, { width: 65, align: 'right' });
    doc.text('Discount', cols.disc, top + 6, { width: 45, align: 'right' });
    doc.text('Tax', cols.tax, top + 6, { width: 25, align: 'right' });
    doc.text('Amount', cols.amt, top + 6, { width: 55, align: 'right' });

    let y = top + 26;
    doc.font('Helvetica').fillColor('#0f172a').fontSize(8.5);
    invoice.items.forEach((it, idx) => {
      const gross = it.unitPriceP * it.qty;
      const net = Math.max(0, gross - (it.discountP || 0));
      const lineTax = Math.round((net * it.taxRate) / 100);
      const rowH = 18;
      if (idx % 2 === 1) doc.rect(left, y - 4, right - left, rowH).fill('#f1f5f9').fillColor('#0f172a');
      doc.text(String(idx + 1), cols.no + 4, y, { width: 20 });
      doc.text(it.name, cols.item, y, { width: 260 });
      doc.text(String(it.qty), cols.qty, y, { width: 45, align: 'right' });
      doc.text(money(it.unitPriceP), cols.rate, y, { width: 65, align: 'right' });
      doc.text(money(it.discountP || 0), cols.disc, y, { width: 45, align: 'right' });
      doc.text(`${it.taxRate}%`, cols.tax, y, { width: 25, align: 'right' });
      doc.text(money(net + lineTax), cols.amt, y, { width: 55, align: 'right' });
      y += rowH;
      if (y > 720) {
        doc.addPage();
        y = 40;
      }
    });

    // Totals (stored values, so the PDF matches the persisted invoice)
    y += 10;
    const totals = [
      ['Subtotal', money(invoice.subtotalP)],
      ['Discount', `- ${money(invoice.discountP || 0)}`],
      [taxLabel, money(invoice.taxP)],
      ['Grand total', money(invoice.totalP)],
      ['Paid', money(invoice.paidAmountP || 0)],
      ['Balance due', money(Math.max(0, invoice.totalP - (invoice.paidAmountP || 0)))],
    ];
    totals.forEach(([label, value], i) => {
      const bold = i === 3 || i === 5;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor('#0f172a');
      doc.text(label, 360, y, { width: 130, align: 'left' });
      doc.text(value, 440, y, { width: 115, align: 'right' });
      y += 15;
    });

    // Payment details
    y += 12;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Payment details', left, y);
    doc.font('Helvetica').fontSize(8.5).fillColor('#334155');
    const payLines = [];
    if (business.upiId) payLines.push(`UPI: ${business.upiId}`);
    if (business.bankName) payLines.push(`Bank: ${business.bankName}`);
    if (business.bankAccountName) payLines.push(`Account name: ${business.bankAccountName}`);
    if (business.bankAccountNo) payLines.push(`Account no: ${business.bankAccountNo}`);
    if (business.bankIfsc) payLines.push(`IFSC: ${business.bankIfsc}`);
    if (!payLines.length) payLines.push('Contact the business for payment details.');
    payLines.forEach((l) => doc.text(l, left));

    if (invoice.notes) {
      doc.moveDown(0.8);
      doc.font('Helvetica-Bold').fillColor('#0f172a').text('Notes');
      doc.font('Helvetica').fillColor('#334155').text(invoice.notes, { width: right - left });
    }
    if (invoice.status === 'CANCELLED') {
      doc.moveDown(0.8);
      doc.font('Helvetica-Bold').fillColor('#b91c1c').text(`CANCELLED${invoice.cancelReason ? `: ${invoice.cancelReason}` : ''}`);
    }
    if (business.invoiceFooter) {
      doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(business.invoiceFooter, left, 780, { width: right - left, align: 'center' });
    }

    doc.end();
  });
}
