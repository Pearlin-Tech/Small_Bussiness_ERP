// Builds the public search landing pages as complete HTML, so search engines and link previews read the
// full text without running the app. Only facts the product really has are written here: no prices,
// ratings, customer numbers or addresses. Run with: node scripts/seo-pages.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARTICLES } from './articles-content.mjs';

const ORIGIN = 'https://smallbussinesserp.vercel.app';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

const PAGES = [
  {
    slug: 'small-business-erp-software',
    title: 'Small Business ERP Software for India | Bizora',
    description: 'Bizora is small business ERP software for sales, invoicing, stock, purchases, payments, expenses and reports, in one workspace built for Indian small businesses.',
    h1: 'Small business ERP software for India',
    intro: 'Bizora brings the daily work of a small business into one workspace: customers, invoices, stock, purchases, payments, expenses and reports. Every record is linked to the others, so a sale reduces stock once, a payment updates the customer balance, and the numbers on the dashboard match the records behind them.',
    features: [
      'Sales and invoices with sequential numbering, tax, discounts and printable PDF bills',
      'Customer and supplier ledgers with receivables, payables and payment allocation',
      'Product stock with reorder levels, low-stock and out-of-stock alerts, and a full movement history',
      'Purchase orders with full or part goods receipt, so stock rises only for what arrived',
      'Expenses by category, reports exported as CSV, and a dashboard for each period',
      'Roles for owners, managers, sales staff and purchasing staff, with protected actions and emailed approval',
      'Several businesses under one sign-in, Indian rupees and Indian financial dates',
    ],
    steps: [
      ['Set up your business', 'Add your business details, GSTIN, invoice footer and UPI or bank details. Choose the invoice numbering.'],
      ['Add customers, suppliers and products', 'Enter them one by one or import a CSV from Excel. Set a reorder level for each product.'],
      ['Sell, buy and get paid', 'Issue invoices and purchase orders, receive goods, record payments and watch the dashboard.'],
    ],
    faq: [
      ['Is Bizora made for Indian small businesses?', 'Yes. Amounts are shown in Indian rupees, dates follow the Indian calendar, and the invoice can show your GSTIN and tax details.'],
      ['Can several people use the same business?', 'Yes. The owner invites team members and chooses their role. Each role sees only the screens it needs.'],
      ['Does it work on a phone?', 'Yes. Bizora works on phones and tablets and can be installed from the browser. The app opens without internet; saving records needs a connection.'],
    ],
  },
  {
    slug: 'gst-invoicing-software',
    title: 'GST Invoicing Software for Small Business | Bizora',
    description: 'Create GST invoices with GSTIN, HSN and tax, print PDF bills, track payments, and export GSTR-1 and e-invoice data. Bizora invoicing for Indian small businesses.',
    h1: 'GST invoicing software for small business',
    intro: 'Make GST invoices from the same records that hold your stock and payments. Each invoice shows your GSTIN, the customer details, the HSN code and tax for every line, and the total. Bizora then helps you prepare the GST data for the month, so the figures in your returns match the invoices you issued.',
    features: [
      'Invoices with GSTIN, HSN code, tax rate, discount and the place of supply',
      'Printable and downloadable PDF invoices with your UPI or bank details',
      'Sequential invoice numbers that never repeat, even when an invoice is cancelled',
      'GST summary for the month with a check for missing HSN codes, states or GSTINs',
      'Download GSTR-1 JSON, and e-invoice and e-way bill JSON for a single invoice, ready to upload on the government portal',
      'Cancelled invoices and their stock restores are recorded, so the history stays complete',
    ],
    steps: [
      ['Add your GSTIN and product HSN codes', 'Your business GSTIN and each product HSN code appear on every invoice.'],
      ['Issue the invoice', 'Pick the customer and products. Tax is calculated for each line and the invoice is numbered in sequence.'],
      ['Prepare the month’s GST data', 'Open GST & e-invoice, fix anything it lists, and download the JSON to upload on the portal.'],
    ],
    faq: [
      ['Does Bizora file my GST return?', 'No. Bizora prepares the JSON for GSTR-1 and the e-invoice or e-way bill data. You upload it on the government portal yourself.'],
      ['Can I print a GST invoice as PDF?', 'Yes. Open an invoice and download or print it. The PDF includes your GSTIN, the tax breakup and your payment details.'],
      ['What happens if I cancel an invoice?', 'The invoice stays in the history with its number, and the stock it reduced is restored. Only an owner or manager can cancel.'],
    ],
  },
  {
    slug: 'inventory-management-software',
    title: 'Inventory Management Software for Small Business | Bizora',
    description: 'Track stock levels, reorder alerts and every stock movement, linked to sales and purchases. Simple inventory management software for small businesses.',
    h1: 'Inventory management software for small business',
    intro: 'Know what you have, what is running low and what you need to buy. Stock changes only through recorded events: an invoice reduces it, goods received increase it, and each adjustment needs a reason. That keeps the stock count honest and easy to trace.',
    features: [
      'Stock on hand for every product, updated by sales, purchases and adjustments',
      'Reorder level per product, with low-stock and out-of-stock alerts on the dashboard',
      'Create a purchase order straight from a low-stock alert',
      'Goods receipt in full or in part, so the stock matches what actually arrived',
      'Adjustments for returns, damage and counting corrections, each with a reason',
      'Movement history for every product, and negative stock blocked unless the owner allows it',
    ],
    steps: [
      ['Add products with a reorder level', 'Each product gets a level, 5 by default, below which it is marked low stock.'],
      ['Let sales and purchases move stock', 'Issuing an invoice reduces stock. Receiving a purchase order increases it.'],
      ['Act on the alerts', 'Reorder from the alert, count and correct when needed, and review the movement history.'],
    ],
    faq: [
      ['Does stock go down when I issue an invoice?', 'Yes, once per invoice. Cancelling the invoice restores it.'],
      ['Can I track stock in more than one place?', 'Yes. Warehouses let you keep stock in several locations and move it between them.'],
      ['Can I stop stock from going negative?', 'Yes. Negative stock is blocked by default, and only the owner can allow it in Settings.'],
    ],
  },
  {
    slug: 'payment-tracking-software',
    title: 'Payment Tracking and Receivables Software | Bizora',
    description: 'Record customer receipts and supplier payments, allocate them to invoices, see overdue dues and send reminders. Payment tracking for small businesses.',
    h1: 'Payment tracking and receivables software',
    intro: 'See who owes you, what you owe suppliers, and which invoices are overdue, without a separate ledger. Each payment is allocated to the invoice or purchase it settles, and every reversal stays in the history instead of being deleted.',
    features: [
      'Customer receipts and supplier payments with date, method and reference',
      'Partial and full allocation to specific invoices and purchase orders',
      'Receivables and payables for each customer and supplier, with overdue invoices shown first',
      'Payment methods including cash, UPI, bank transfer, cheque and any method you add',
      'Reversals keep the record; the balance goes back up and nothing is erased',
      'Optional reminders for overdue invoices, sent by email, WhatsApp or SMS once connected',
    ],
    steps: [
      ['Issue invoices', 'Each invoice shows its due date and balance as soon as it is issued.'],
      ['Record the payment', 'Choose the customer, the amount and the method, then allocate it to the invoice it pays.'],
      ['Check the dues', 'Open receivables or payables to see what is still owed, and send a reminder if needed.'],
    ],
    faq: [
      ['Can a payment be more than the balance?', 'No. A payment is limited to the outstanding amount of the invoice or purchase it is allocated to.'],
      ['Can I delete a wrong payment?', 'Posted payments are not deleted. Reverse it instead, so the history shows what happened.'],
      ['Do reminders go out automatically?', 'Only when the owner turns them on and connects an email, WhatsApp or SMS service.'],
    ],
  },
];

const nav = PAGES.map((p) => `<a href="/${p.slug}/">${p.h1.replace(/ (software|for).*$/i, '')}</a>`).join('');

function page(p) {
  const url = `${ORIGIN}/${p.slug}/`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Bizora', applicationCategory: 'BusinessApplication', operatingSystem: 'Web browser, Android, iOS (installable web app)', description: p.description, url, license: 'https://www.apache.org/licenses/LICENSE-2.0', featureList: p.features },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Bizora', item: `${ORIGIN}/` }, { '@type': 'ListItem', position: 2, name: p.h1, item: url }] },
  ];
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${p.title}</title>
  <meta name="description" content="${p.description}" />
  <meta name="robots" content="index,follow,max-image-preview:large" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Bizora" />
  <meta property="og:title" content="${p.title}" />
  <meta property="og:description" content="${p.description}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${ORIGIN}/icons/icon-512.png" />
  <meta name="twitter:card" content="summary" />
  <meta name="theme-color" content="#0f766e" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=5" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <script type="application/ld+json">${JSON.stringify(jsonld)}</script>
  <style>
    :root { --ink:#17211d; --muted:#4f5d57; --paper:#f6f2e9; --card:#fffdf8; --line:#dcd4c3; --accent:#1e5b49; }
    * { box-sizing: border-box; }
    body { margin:0; font: 16px/1.65 Inter, system-ui, -apple-system, sans-serif; color:var(--ink); background:var(--paper); }
    header, main, footer { width:min(980px, 100% - 40px); margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:center; gap:16px; padding:22px 0; flex-wrap:wrap; }
    .brand { font-weight:800; color:var(--ink); text-decoration:none; font-size:18px; }
    .cta, .btn { display:inline-block; background:var(--accent); color:#fff; padding:12px 22px; border-radius:999px; text-decoration:none; font-weight:600; }
    h1 { font:800 clamp(30px,4.6vw,46px)/1.12 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing:-0.02em; margin:14px 0 14px; }
    h2 { font:700 24px/1.25 'Plus Jakarta Sans', Inter, sans-serif; margin:40px 0 12px; }
    h3 { font:700 18px/1.3 'Plus Jakarta Sans', Inter, sans-serif; margin:0 0 6px; }
    .lead { font-size:18px; color:var(--muted); max-width:70ch; }
    ul.features { padding:0; list-style:none; display:grid; gap:10px; }
    ul.features li { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:14px 18px; position:relative; padding-left:40px; }
    ul.features li::before { content:""; position:absolute; left:18px; top:22px; width:9px; height:9px; border-radius:50%; background:var(--accent); }
    ol.steps { padding:0; list-style:none; display:grid; gap:12px; counter-reset:s; }
    ol.steps li { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px 18px 16px 62px; position:relative; }
    ol.steps li::before { counter-increment:s; content:counter(s); position:absolute; left:18px; top:16px; width:30px; height:30px; border-radius:50%; background:#dcebe4; color:var(--accent); font-weight:700; display:grid; place-items:center; }
    .faq dt { font-weight:700; margin-top:14px; }
    .faq dd { margin:4px 0 0; color:var(--muted); }
    .band { background:var(--accent); color:#f3f8f5; border-radius:22px; padding:30px; margin:44px 0; }
    .band h2 { color:#fff; margin-top:0; }
    .band .btn { background:#fff; color:var(--accent); }
    nav.links { display:flex; flex-wrap:wrap; gap:8px 18px; margin:10px 0 0; }
    nav.links a { color:var(--muted); text-decoration:none; font-size:14px; }
    footer { border-top:1px solid var(--line); padding:26px 0 40px; margin-top:40px; color:var(--muted); font-size:14px; }
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">Bizora</a>
    <a class="cta" href="/login">Sign in</a>
  </header>
  <main>
    <p class="lead" style="margin:0">Bizora · Business operations for small businesses</p>
    <h1>${p.h1}</h1>
    <p class="lead">${p.intro}</p>
    <a class="cta" href="/login">Open your workspace</a>

    <h2>What you can do</h2>
    <ul class="features">
      ${p.features.map((f) => `<li>${f}</li>`).join('\n      ')}
    </ul>

    <h2>How it works</h2>
    <ol class="steps">
      ${p.steps.map(([t, d]) => `<li><h3>${t}</h3><span>${d}</span></li>`).join('\n      ')}
    </ol>

    <h2>Questions people ask</h2>
    <dl class="faq">
      ${p.faq.map(([q, a]) => `<dt>${q}</dt><dd>${a}</dd>`).join('\n      ')}
    </dl>

    <section class="band">
      <h2>Start with the business you have today</h2>
      <p>Sign in to Bizora, or register a business from the sign-in page, and add your first customer in minutes.</p>
      <a class="btn" href="/login">Sign in or register</a>
    </section>

    <h2>Explore Bizora</h2>
    <nav class="links">
      <a href="/">Home</a>
      ${nav}
      <a href="/articles/">Guides</a>
      <a href="/reviews">Reviews</a>
    </nav>
  </main>
  <footer>
    <div>Bizora is open source under the Apache 2.0 licence. Amounts are in Indian rupees; dates follow the Indian calendar.</div>
  </footer>
</body>
</html>
`;
}


function articlePage(a) {
  const url = `${ORIGIN}/${a.slug}/`;
  const published = new Date().toISOString().slice(0, 10);
  const jsonld = { '@context': 'https://schema.org', '@type': 'Article', headline: a.h1, description: a.description, mainEntityOfPage: url, dateModified: published, author: { '@type': 'Organization', name: 'Bizora' }, publisher: { '@type': 'Organization', name: 'Bizora', logo: { '@type': 'ImageObject', url: `${ORIGIN}/icons/icon-512.png` } } };
  const body = a.sections.map((sec) => `<h2>${sec.h}</h2>${sec.p.map((t) => `<p>${t}</p>`).join('')}${sec.list ? `<ul>${sec.list.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}`).join('\n    ');
  const related = a.links.map(([href, text]) => `<a class="btn" href="${href}">${text}</a>`).join(' ');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${a.title} | Bizora</title>
  <meta name="description" content="${a.description}" />
  <meta name="robots" content="index,follow,max-image-preview:large" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Bizora" />
  <meta property="og:title" content="${a.title}" />
  <meta property="og:description" content="${a.description}" />
  <meta property="og:url" content="${url}" />
  <meta name="theme-color" content="#0f766e" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=5" />
  <script type="application/ld+json">${JSON.stringify(jsonld)}</script>
  <style>
    :root { --ink:#17211d; --muted:#4f5d57; --paper:#f6f2e9; --line:#dcd4c3; --accent:#1e5b49; }
    body { margin:0; font:17px/1.7 Inter, system-ui, sans-serif; color:var(--ink); background:var(--paper); }
    .wrap { width:min(760px, 100% - 40px); margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:center; padding:22px 0; }
    a { color:var(--accent); }
    .brand { font-weight:800; color:var(--ink); text-decoration:none; }
    h1 { font:800 clamp(28px,4.4vw,42px)/1.15 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing:-0.02em; margin:12px 0 16px; }
    h2 { font:700 23px/1.3 'Plus Jakarta Sans', Inter, sans-serif; margin:36px 0 10px; }
    .intro { font-size:19px; color:var(--muted); }
    ul { padding-left:20px; }
    li { margin:4px 0; }
    .btn { display:inline-block; background:var(--accent); color:#fff !important; padding:11px 20px; border-radius:999px; text-decoration:none; font-weight:600; margin:6px 6px 6px 0; }
    .note { font-size:14px; color:var(--muted); border-top:1px solid var(--line); margin-top:40px; padding-top:16px; }
    footer { padding:30px 0 50px; font-size:14px; color:var(--muted); }
  </style>
</head>
<body>
  <div class="wrap">
    <header><a class="brand" href="/">Bizora</a><a href="/articles/">All guides</a></header>
    <main>
      <p class="intro" style="margin:0 0 4px">Guide</p>
      <h1>${a.h1}</h1>
      <p class="intro">${a.intro}</p>
    ${body}
      <h2>Next step</h2>
      <p>${related}</p>
      <p class="note">General guidance for small businesses. Rules can change, so check the current requirements with your accountant. Bizora is open source under the Apache 2.0 licence.</p>
    </main>
    <footer><a href="/">Bizora home</a> · <a href="/articles/">More guides</a> · <a href="/small-business-erp-software/">Small business ERP</a></footer>
  </div>
</body>
</html>
`;
}

function articlesIndex() {
  const url = `${ORIGIN}/articles/`;
  const items = ARTICLES.map((a) => `<li><a href="/${a.slug}/">${a.h1}</a><br><span>${a.description}</span></li>`).join('\n    ');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Guides for small business owners | Bizora</title>
  <meta name="description" content="Practical guides on GST invoices, payments and dues, reorder levels and stock counts, written for small business owners." />
  <meta name="robots" content="index,follow" />
  <link rel="canonical" href="${url}" />
  <meta property="og:title" content="Guides for small business owners | Bizora" />
  <meta property="og:url" content="${url}" />
  <style>body{margin:0;font:17px/1.6 Inter,system-ui,sans-serif;color:#17211d;background:#f6f2e9}.wrap{width:min(760px,100% - 40px);margin:0 auto;padding:30px 0}a{color:#1e5b49}ul{list-style:none;padding:0}li{background:#fffdf8;border:1px solid #dcd4c3;border-radius:14px;padding:16px 18px;margin:12px 0}span{color:#4f5d57;font-size:15px}</style>
</head>
<body><div class="wrap">
  <p><a href="/">Bizora</a></p>
  <h1 style="font-size:32px">Guides for small business owners</h1>
  <ul>
    ${items}
  </ul>
</div></body></html>
`;
}

for (const p of PAGES) {
  const dir = path.join(root, p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(p));
  console.log('wrote', `${p.slug}/index.html`);
}

// Sitemap: every public page, with the last change date of this build.
const today = new Date().toISOString().slice(0, 10);
const urls = [['/', '1.0', 'weekly'], ['/articles/', '0.8', 'weekly'], ['/reviews', '0.6', 'weekly'], ...PAGES.map((p) => [`/${p.slug}/`, '0.9', 'monthly']), ...ARTICLES.map((a) => [`/${a.slug}/`, '0.7', 'monthly'])];
fs.writeFileSync(path.join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, pr, cf]) => `  <url><loc>${ORIGIN}${u}</loc><lastmod>${today}</lastmod><changefreq>${cf}</changefreq><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`);
for (const a of ARTICLES) {
  const dir = path.join(root, a.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), articlePage(a));
  console.log('wrote', `${a.slug}/index.html`);
}
fs.mkdirSync(path.join(root, 'articles'), { recursive: true });
fs.writeFileSync(path.join(root, 'articles', 'index.html'), articlesIndex());
console.log('wrote articles/index.html');
console.log('wrote sitemap.xml with', urls.length, 'pages');
