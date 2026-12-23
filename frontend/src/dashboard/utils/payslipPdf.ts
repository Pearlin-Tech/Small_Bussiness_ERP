import { formatINR } from './format';
import type { Business } from '../types';

const esc = (v: unknown): string =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export function printPayslipPdf(opts: {
  business: Business;
  month: string;
  slip: {
    employeeName: string;
    roleTitle: string;
    presentDays: number;
    halfDays: number;
    absentDays: number;
    leaveDays: number;
    gross: number;
    deduction: number;
    net: number;
  };
}): boolean {
  const { business, month, slip } = opts;
  const safeLogo =
    business.logoUrl &&
    (business.logoUrl.startsWith('data:image/png;base64,') ||
      business.logoUrl.startsWith('data:image/jpeg;base64,') ||
      business.logoUrl.startsWith('data:image/webp;base64,'))
      ? `<img src="${esc(business.logoUrl)}" alt="${esc(business.name)} logo" class="logo" />`
      : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Payslip ${esc(month)} — ${esc(slip.employeeName)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; color: #0f172a; font-size: 12.5px; line-height: 1.5; }
    .sheet { max-width: 720px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; }
    .brand { display: flex; gap: 12px; align-items: center; }
    .logo { width: 44px; height: 44px; object-fit: contain; border-radius: 8px; border: 1px solid #e2e8f0; padding: 3px; }
    h1 { margin: 0; font-size: 19px; font-weight: 800; }
    .muted { color: #475569; font-size: 11.5px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #0f172a; color: #fff; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; padding: 8px 10px; text-align: left; }
    th.r, td.r { text-align: right; font-variant-numeric: tabular-nums; }
    td { padding: 9px 10px; border-bottom: 1px solid #e2e8f0; }
    .net { background: #0f172a; color: #fff; font-size: 15px; font-weight: 800; padding: 12px 14px; border-radius: 8px; display: flex; justify-content: space-between; margin-top: 14px; font-variant-numeric: tabular-nums; }
    .no-print { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px; }
    .no-print button { border: 1px solid #cbd5e1; background: #fff; padding: 6px 12px; border-radius: 7px; font-weight: 600; cursor: pointer; }
    .no-print button.primary { background: #0d9488; border-color: #0d9488; color: #fff; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button type="button" onclick="window.close()">Close</button>
    <button type="button" class="primary" onclick="window.print()">Download / Print PDF</button>
  </div>
  <div class="sheet">
    <div class="top">
      <div class="brand">
        ${safeLogo}
        <div>
          <h1>${esc(business.name)}</h1>
          <div class="muted">${esc(business.address || business.city || '')}</div>
        </div>
      </div>
      <div style="text-align:right">
        <strong style="font-size:16px">PAYSLIP</strong>
        <div class="muted">Period: <strong>${esc(month)}</strong></div>
      </div>
    </div>
    <div class="grid">
      <div class="box">
        <div class="muted">Employee</div>
        <strong style="font-size:14px">${esc(slip.employeeName)}</strong>
        <div class="muted">${esc(slip.roleTitle)}</div>
      </div>
      <div class="box">
        <div class="muted">Attendance Summary (26-day cycle)</div>
        <div>Present: <strong>${slip.presentDays}</strong> · Half: <strong>${slip.halfDays}</strong> · Absent: <strong>${slip.absentDays}</strong> · Leave: <strong>${slip.leaveDays}</strong></div>
      </div>
    </div>
    <table>
      <thead><tr><th>Component</th><th class="r">Amount</th></tr></thead>
      <tbody>
        <tr><td>Gross Earnings (Pro-rated by attendance)</td><td class="r">${esc(formatINR(slip.gross))}</td></tr>
        <tr><td>Deductions</td><td class="r" style="color:#b91c1c">-${esc(formatINR(slip.deduction))}</td></tr>
      </tbody>
    </table>
    <div class="net"><span>Net Payable Salary</span><span>${esc(formatINR(slip.net))}</span></div>
    <p class="muted" style="margin-top:26px;text-align:center">Computer-generated payslip from ${esc(business.name)}.</p>
  </div>
  <script>window.addEventListener('load', () => setTimeout(() => window.print(), 180));</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=860,height=760');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
