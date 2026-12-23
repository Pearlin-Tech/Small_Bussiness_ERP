import { formatINR, formatShortDate } from './format';
import { buildUpiUri, detectUpiProvider, generateQrSvgString } from './upiQr';
import type { Business, Customer, Invoice } from '../types';

const esc = (v: unknown): string =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ''}`;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${h ? `${ONES[h]} Hundred${rest ? ' ' : ''}` : ''}${rest ? twoDigits(rest) : ''}`;
}

export function amountInWordsINR(amount: number): string {
  const num = Math.round(Math.max(0, amount));
  if (num === 0) return 'Rupees Zero Only';
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `Rupees ${parts.join(' ')} Only`;
}

export function printInvoicePdf(invoice: Invoice, business: Business, customer?: Customer | null): boolean {
  const taxLabel = business.taxLabel || 'GST';
  const statusLabel = invoice.isOverdue ? 'OVERDUE' : invoice.status.toUpperCase();
  const statusColor =
    invoice.status === 'Paid'
      ? '#047857'
      : invoice.status === 'Partial'
        ? '#b45309'
        : invoice.status === 'Draft'
          ? '#475569'
          : '#b91c1c';
  const statusBg =
    invoice.status === 'Paid'
      ? '#ecfdf5'
      : invoice.status === 'Partial'
        ? '#fffbeb'
        : invoice.status === 'Draft'
          ? '#f1f5f9'
          : '#fef2f2';

  const discount = invoice.discount || 0;
  const taxableValue = Math.max(0, invoice.subtotal - discount);
  const balanceDue = Math.max(0, invoice.total - invoice.paidAmount);

  const safeLogo =
    business.logoUrl &&
    (business.logoUrl.startsWith('data:image/png;base64,') ||
      business.logoUrl.startsWith('data:image/jpeg;base64,') ||
      business.logoUrl.startsWith('data:image/webp;base64,'))
      ? `<img src="${esc(business.logoUrl)}" alt="${esc(business.name)} logo" class="logo" />`
      : `<div class="logo-fallback">${esc(business.name.slice(0, 2).toUpperCase())}</div>`;

  const rowsHtml = invoice.items
    .map((it, idx) => {
      const gross = it.qty * it.unitPrice;
      const lineDisc = it.discount || 0;
      const net = Math.max(0, gross - lineDisc);
      const lineTax = Math.round((net * it.taxRate) / 100);
      const lineTotal = net + lineTax;
      return `
        <tr>
          <td class="c">${idx + 1}</td>
          <td>
            <div class="item-name">${esc(it.productName)}</div>
          </td>
          <td class="r">${it.qty}</td>
          <td class="r">${esc(formatINR(it.unitPrice))}</td>
          <td class="r">${lineDisc > 0 ? esc(formatINR(lineDisc)) : '—'}</td>
          <td class="r">${it.taxRate}%</td>
          <td class="r strong">${esc(formatINR(lineTotal))}</td>
        </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(invoice.number)} — ${esc(business.name)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #fff;
      font-size: 12px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet { max-width: 780px; margin: 0 auto; padding: 8px 4px; }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 18px;
      border-bottom: 2px solid #0f172a;
    }
    .brand { display: flex; gap: 14px; align-items: flex-start; }
    .logo {
      width: 58px; height: 58px; object-fit: contain;
      border-radius: 10px; border: 1px solid #e2e8f0; background: #fff; padding: 4px;
    }
    .logo-fallback {
      width: 52px; height: 52px; border-radius: 10px; background: #0f172a; color: #fff;
      display: grid; place-items: center; font-weight: 800; font-size: 17px; letter-spacing: -0.02em;
    }
    .biz-name { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; margin: 0 0 3px; }
    .muted { color: #475569; font-size: 11.5px; }
    .doc-side { text-align: right; }
    .doc-title { font-size: 22px; font-weight: 800; letter-spacing: 0.04em; color: #0f172a; margin: 0 0 6px; }
    .status {
      display: inline-block; padding: 3px 10px; border-radius: 999px;
      font-size: 10.5px; font-weight: 800; letter-spacing: 0.06em;
      color: ${statusColor}; background: ${statusBg}; border: 1px solid ${statusColor}44;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 18px;
      margin: 18px 0;
    }
    .box {
      border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; background: #f8fafc;
    }
    .box-label {
      font-size: 10px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.08em; color: #64748b; margin-bottom: 5px;
    }
    .box-name { font-size: 14px; font-weight: 700; margin-bottom: 2px; }
    .kv { display: flex; justify-content: space-between; font-size: 11.5px; padding: 2px 0; }
    .kv span { color: #64748b; }
    .kv strong { font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0 18px; }
    th {
      background: #0f172a; color: #fff; font-size: 10.5px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.05em; padding: 9px 10px; text-align: left;
    }
    th.r, td.r { text-align: right; font-variant-numeric: tabular-nums; }
    th.c, td.c { text-align: center; width: 34px; }
    td { padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
    .item-name { font-weight: 600; color: #0f172a; }
    .strong { font-weight: 700; }
    .bottom {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 20px;
      align-items: start;
      margin-top: 8px;
    }
    .totals {
      border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden;
    }
    .t-row {
      display: flex; justify-content: space-between; padding: 7px 12px;
      border-bottom: 1px solid #e2e8f0; font-size: 12px; font-variant-numeric: tabular-nums;
    }
    .t-row span { color: #475569; }
    .t-grand {
      display: flex; justify-content: space-between; padding: 10px 12px;
      background: #0f172a; color: #fff; font-size: 14px; font-weight: 800; font-variant-numeric: tabular-nums;
    }
    .t-due {
      display: flex; justify-content: space-between; padding: 8px 12px;
      background: #f8fafc; font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums;
      color: ${balanceDue > 0 ? '#b45309' : '#047857'};
    }
    .words {
      margin-bottom: 12px; padding: 9px 12px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #fcfcfd;
      font-size: 11.5px;
    }
    .notes { font-size: 11.5px; color: #334155; }
    .sign-row {
      display: flex; justify-content: space-between; align-items: flex-end;
      margin-top: 44px; padding-top: 14px; border-top: 1px solid #e2e8f0;
    }
    .sign-box { text-align: right; min-width: 190px; }
    .sign-line { border-top: 1px solid #0f172a; margin-top: 32px; padding-top: 5px; font-size: 11px; font-weight: 700; }
    .footer {
      margin-top: 18px; text-align: center; font-size: 10.5px; color: #64748b;
    }
    .no-print {
      display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px;
    }
    .no-print button {
      border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px;
      padding: 7px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer;
    }
    .no-print button.primary { background: #0f766e; border-color: #0f766e; color: #fff; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="no-print">
      <button type="button" onclick="window.close()">Close</button>
      <button type="button" class="primary" onclick="window.print()">Download / Print PDF</button>
    </div>

    <div class="top">
      <div class="brand">
        ${safeLogo}
        <div>
          <h1 class="biz-name">${esc(business.name)}</h1>
          ${business.address ? `<div class="muted">${esc(business.address)}</div>` : ''}
          ${business.city ? `<div class="muted">${esc(business.city)}</div>` : ''}
          ${business.phone ? `<div class="muted">Phone: ${esc(business.phone)}</div>` : ''}
          ${business.gstin ? `<div class="muted"><strong>GSTIN:</strong> ${esc(business.gstin)}</div>` : ''}
        </div>
      </div>
      <div class="doc-side">
        <div class="doc-title">TAX INVOICE</div>
        <span class="status">${esc(statusLabel)}</span>
      </div>
    </div>

    <div class="meta-grid">
      <div class="box">
        <div class="box-label">Bill To</div>
        <div class="box-name">${esc(customer?.name || invoice.customerName)}</div>
        ${customer?.contact ? `<div class="muted">Attn: ${esc(customer.contact)}</div>` : ''}
        ${customer?.address ? `<div class="muted">${esc(customer.address)}</div>` : ''}
        ${customer?.city ? `<div class="muted">${esc(customer.city)}</div>` : ''}
        ${customer?.phone ? `<div class="muted">Phone: ${esc(customer.phone)}</div>` : ''}
        ${customer?.email ? `<div class="muted">Email: ${esc(customer.email)}</div>` : ''}
        ${customer?.gstin ? `<div class="muted"><strong>GSTIN:</strong> ${esc(customer.gstin)}</div>` : ''}
      </div>
      <div class="box">
        <div class="box-label">Invoice Details</div>
        <div class="kv"><span>Invoice #</span><strong>${esc(invoice.number)}</strong></div>
        <div class="kv"><span>Issue date</span><strong>${esc(formatShortDate(invoice.date))}</strong></div>
        <div class="kv"><span>Due date</span><strong>${esc(formatShortDate(invoice.dueDate))}</strong></div>
        ${business.paymentTerms ? `<div class="kv"><span>Terms</span><strong>${esc(business.paymentTerms)}</strong></div>` : ''}
        <div class="kv"><span>Currency</span><strong>${esc(business.currency || 'INR')}</strong></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="c">#</th>
          <th>Item / Description</th>
          <th class="r">Qty</th>
          <th class="r">Unit Price</th>
          <th class="r">Discount</th>
          <th class="r">${esc(taxLabel)}</th>
          <th class="r">Line Total</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="bottom">
      <div>
        <div class="words">
          <div class="box-label" style="margin-bottom:2px">Amount in words</div>
          <strong>${esc(amountInWordsINR(invoice.total))}</strong>
        </div>
        ${invoice.notes ? `<div class="notes"><strong>Notes / Terms:</strong> ${esc(invoice.notes)}</div>` : ''}
        ${invoice.cancelReason ? `<div class="notes" style="color:#b91c1c;margin-top:6px"><strong>Cancellation reason:</strong> ${esc(invoice.cancelReason)}</div>` : ''}
        ${
          balanceDue > 0 && business.autoPayQrOnInvoice !== false && (business.upiId || business.bankAccountNo)
            ? (() => {
                const qrHtml = business.upiId
                  ? `<div style="flex:0 0 auto;text-align:center;">
                      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:4px;background:#fff;line-height:0;">
                        ${generateQrSvgString(buildUpiUri({ upiId: business.upiId, payeeName: business.name, amount: balanceDue, note: `Invoice ${invoice.number}`, currency: business.currency || 'INR' }), 92)}
                      </div>
                      <div style="font-size:9px;color:#475569;margin-top:3px;font-weight:600;">Scan to Pay (${esc(detectUpiProvider(business.upiId))})</div>
                    </div>`
                  : '';
                return `<div style="margin-top:12px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:11px;display:flex;gap:12px;align-items:center;">
                  ${qrHtml}
                  <div style="flex:1;min-width:0;">
                    <div class="box-label" style="margin-bottom:4px">Payment Instructions</div>
                    ${business.upiId ? `<div><strong>UPI ID:</strong> ${esc(business.upiId)} (${esc(formatINR(balanceDue))})</div>` : ''}
                    ${business.upiId ? `<div style="font-size:9.5px;color:#64748b;margin-top:2px;">PhonePe · Google Pay · Paytm · BHIM</div>` : ''}
                    ${business.bankName ? `<div style="margin-top:4px;"><strong>Bank:</strong> ${esc(business.bankName)}</div>` : ''}
                    ${business.bankAccountName ? `<div><strong>Account Name:</strong> ${esc(business.bankAccountName)}</div>` : ''}
                    ${business.bankAccountNo ? `<div><strong>Account #:</strong> ${esc(business.bankAccountNo)}${business.bankIfsc ? ` · <strong>IFSC:</strong> ${esc(business.bankIfsc)}` : ''}</div>` : ''}
                  </div>
                </div>`;
              })()
            : ''
        }
      </div>

      <div class="totals">
        <div class="t-row"><span>Subtotal</span><strong>${esc(formatINR(invoice.subtotal))}</strong></div>
        ${discount > 0 ? `<div class="t-row"><span>Discount</span><strong style="color:#047857">-${esc(formatINR(discount))}</strong></div>` : ''}
        <div class="t-row"><span>Taxable value</span><strong>${esc(formatINR(taxableValue))}</strong></div>
        <div class="t-row"><span>Total ${esc(taxLabel)}</span><strong>${esc(formatINR(invoice.tax))}</strong></div>
        <div class="t-grand"><span>Grand Total</span><span>${esc(formatINR(invoice.total))}</span></div>
        <div class="t-row"><span>Amount paid</span><strong style="color:#047857">${esc(formatINR(invoice.paidAmount))}</strong></div>
        <div class="t-due"><span>Balance Due</span><span>${esc(formatINR(balanceDue))}</span></div>
      </div>
    </div>

    <div class="sign-row">
      <div class="muted">
        Computer-generated invoice from <strong>${esc(business.name)}</strong>.<br />
        Please quote invoice number <strong>${esc(invoice.number)}</strong> with your payment.
      </div>
      <div class="sign-box">
        <div class="muted">For ${esc(business.name)}</div>
        <div class="sign-line">Authorized Signatory</div>
      </div>
    </div>

    ${business.invoiceFooter ? `<div class="footer">${esc(business.invoiceFooter)}</div>` : ''}
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 180);
    });
  </script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=980');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
