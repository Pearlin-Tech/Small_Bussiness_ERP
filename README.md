<p align="center">
  <img src="frontend/public/icons/icon-192.png" width="88" alt="Bizora logo" />
</p>

<h1 align="center">Bizora</h1>

<p align="center">
  <strong>One calm workspace for the daily work of a small business.</strong><br />
  Sales, stock, purchasing, payments, expenses and reports, kept in step with each other.
</p>

<p align="center">
  <a href="https://smallbussinesserp.vercel.app/"><strong>Visit the website</strong></a> · <a href="https://smallbussinesserp.vercel.app/gst-invoicing-software/">GST invoicing</a> · <a href="https://smallbussinesserp.vercel.app/inventory-management-software/">Inventory</a> · <a href="https://smallbussinesserp.vercel.app/payment-tracking-software/">Payments</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/license-Apache%202.0-0f766e.svg" /></a>
  <img alt="Installable web app" src="https://img.shields.io/badge/web%20app-installable-0f766e.svg" />
  <img alt="Multi-business" src="https://img.shields.io/badge/workspaces-multi--business-0f766e.svg" />
</p>

---

<p align="center">
  <a href="docs/assets/bizora-showcase.mp4">
    <img src="docs/assets/bizora-showcase-preview.gif" width="860" alt="Bizora showcase film: a loading sequence, then a narrated tour of the website and the workspace. Click to watch the full film with narration and music." />
  </a>
  <br />
  <sub>Showcase film, about 76 seconds, with narration and music. <a href="docs/assets/bizora-showcase.mp4">Watch the full film</a>.</sub>
</p>

---

## Contents

1. [Why Bizora](#why-bizora)
2. [What it covers](#what-it-covers)
3. [How the pieces fit together](#how-the-pieces-fit-together)
4. [Everyday workflows](#everyday-workflows)
5. [Roles and access](#roles-and-access)
6. [Protected actions and email confirmation](#protected-actions-and-email-confirmation)
7. [Alerts and notifications](#alerts-and-notifications)
8. [Works on any device](#works-on-any-device)
9. [Trust and privacy](#trust-and-privacy)
10. [Getting started](#getting-started)
11. [License and contributing](#license-and-contributing)

---

## Why Bizora

Most small businesses run on several disconnected tools: a spreadsheet for stock, a notebook for credit, a separate app for invoices, and a bank app for payments. Bizora replaces that patchwork with one workspace in which every record is connected to the others.

- **One source of truth.** A sale reduces stock once. A receipt updates the customer's balance. A reversal is recorded, never erased.
- **Built for daily use.** Large, plain screens for counting, billing and checking. No training manual needed for the first day.
- **Several businesses, one sign-in.** Owners who run more than one business can move between them without signing out.
- **Yours to control.** Choose who can delete, cancel or reverse anything, and whether a code sent by email must approve it.

---

## What it covers

| Area | What you can do |
| --- | --- |
| **Dashboard** | See sales, receivables, payables and stock status for any period, with quick actions to create a sale, customer, product, purchase or expense. |
| **Customers** | Keep contact details, GST numbers, notes and opening balances. Search, filter, archive and restore. View each customer's invoices and receipts. |
| **Products and stock** | Maintain products, categories, units and reorder levels. Every change is recorded with a reason, time and user. |
| **Sales and invoices** | Draft, edit, issue and print professional invoices, with sequential numbering and clear status: draft, issued, part-paid, paid, overdue or cancelled. |
| **Suppliers and purchasing** | Order from suppliers, record full or partial deliveries, and track what you owe. Stock rises only when goods are received. |
| **Payments** | Record receipts and supplier payments, allocate them to invoices or purchases, and reverse them with a traceable note. |
| **Expenses** | Record and post expenses by category and payment method, with search and date filters. |
| **Reports** | Sales, purchases, inventory, receivables, payables and expense summaries, exportable to CSV. |
| **Settings** | Business profile, logo, invoice footer, currency, timezone, numbering, tax rates, payment methods and categories. |
| **Team** | Invite managers, sales staff and purchasing staff. Each person sees only the work that is theirs. |
| **Assistant** | Ask plain questions about your own records, and get answers scoped to what your role may see. |

---

## How the pieces fit together

Bizora is one product with three kinds of connection: the people who use it, the workspace itself, and the outside services it can work with when you switch them on.

```mermaid
flowchart LR
    subgraph PPL ["People"]
        O[Owner]
        M[Manager]
        S[Sales staff]
        P[Purchasing staff]
    end

    subgraph DEV ["Devices"]
        D1[Computer]
        D2[Tablet]
        D3[Phone]
        D4[Scanner / receipt printer]
    end

    W{{Bizora workspace}}

    subgraph OUT ["Outside services (optional)"]
        PAY[Online payments]
        MSG[Email, WhatsApp and SMS]
        AI[Assistant model]
    end

    O --> D1
    M --> D2
    S --> D3
    P --> D1
    D1 --> W
    D2 --> W
    D3 --> W
    D4 --> W
    W -. payment links .-> PAY
    W -. reminders and updates .-> MSG
    W -. questions .-> AI
```

Everything your business records lives in the workspace. Outside services only receive what you choose to send them, and each one is switched on from Settings.

---

## Everyday workflows

### Selling

```mermaid
flowchart LR
    A[Create draft invoice] --> B{Ready?}
    B -- Not yet --> A
    B -- Yes --> C[Issue invoice]
    C --> D[Stock reduced once]
    C --> E[Customer balance updated]
    E --> F[Record payment]
    F --> G{Fully paid?}
    G -- No --> H[Shown as part-paid or overdue]
    G -- Yes --> I[Marked as paid]
```

### Buying

```mermaid
flowchart LR
    A[Create purchase order] --> B[Send to supplier]
    B --> C[Goods arrive]
    C --> D{All received?}
    D -- Part --> E[Stock rises for what arrived]
    E --> C
    D -- All --> F[Purchase completed]
    F --> G[Supplier balance updated]
    G --> H[Record supplier payment]
```

### Looking after stock

```mermaid
flowchart TB
    S[Stock level changes] --> Q{Below reorder level?}
    Q -- No --> OK[No action]
    Q -- Yes --> L[Low-stock alert]
    S --> Z{Zero left?}
    Z -- Yes --> O[Out-of-stock alert]
    L --> PO[Create purchase order from the alert]
    O --> PO
```

---

## Roles and access

Each person is given one role. The owner can change what each role may do in **Settings**. The table below shows the standard setup.

| Area | Owner | Manager | Sales staff | Purchasing staff |
| --- | :---: | :---: | :---: | :---: |
| Dashboard | Yes | Yes | Yes | Yes |
| Customers and invoices | Yes | Yes | Yes | No |
| Payments | Yes | Yes | Yes | No |
| Products and stock | Yes | Yes | View | Yes |
| Suppliers and purchases | Yes | Yes | No | Yes |
| Expenses | Yes | Yes | No | Yes |
| Reports | Yes | Yes | Sales | Purchasing |
| Activity history | Yes | Yes | No | No |
| Payroll and accounts | Yes | Yes | No | No |
| Team, settings and integrations | Yes | No | No | No |

The owner always keeps full access, so no workspace can be locked out.

---

## Protected actions and email confirmation

Some actions are hard to undo: deleting a customer, removing a draft, reversing a payment. Bizora treats these as **protected actions**.

```mermaid
sequenceDiagram
    autonumber
    participant U as Team member
    participant B as Bizora
    participant C as Confirmer (chosen by the owner)
    U->>B: Asks to delete a record
    B->>B: Checks the role is allowed for this action
    B->>C: Emails a six-digit code (valid 10 minutes)
    C->>B: Enters the code
    B->>B: Checks the code, for this record only, once only
    B-->>U: Action completed and recorded in the activity history
```

- **Owner-controlled.** In **Settings → Who can do what, and who confirms**, the owner decides who may perform each protected action, whether a code is needed, and who receives and enters it.
- **Specific.** A code approves one action on one record. It cannot be reused or applied to another record.
- **Recorded.** Each request, confirmation and action is written to the activity history.
- **Scoped to one business.** Rules and codes belong to the business they were made in.

---

## Alerts and notifications

- **In-app alerts** flag out-of-stock items, low stock, and overdue invoices. Marking an alert as read is remembered on that device.
- **Payment reminders** can go out automatically by email, WhatsApp or SMS, once per customer and channel, when the owner switches them on.
- **Marketing messages** reach only customers who have agreed to receive them.

---

## Works on any device

- **Installable.** Add Bizora to the home screen of a phone, tablet or computer for a full-screen, app-like experience.
- **Stays usable when the connection drops.** The workspace shell opens offline and tells you when you are working offline. Anything that changes money or stock waits for a connection, so nothing is recorded twice or guessed.
- **Responsive.** Layouts adapt from large desktop screens to phones.
- **Accessible.** Keyboard-friendly controls, visible focus, clear contrast, and motion that can be reduced in your device settings.

---

## Trust and privacy

- **Your data stays with your business.** Records are separated by business, and each person sees only what their role allows.
- **Passwords are never stored by Bizora.** Sign-in is handled by a dedicated, trusted identity service.
- **Secure by default.** Connections are encrypted, and sensitive settings are stored encrypted.
- **Clear activity history.** Important changes record who did what, and when.
- **You decide what leaves the workspace.** Each outside service is optional and switched on by the owner.

---

## Getting started

1. **Create your business.** Register from the sign-in page with your work email.
2. **Set up your details.** Add your business profile, GST details, invoice footer and bank or UPI details in **Settings**.
3. **Invite your team.** Add managers and staff, and choose their roles.
4. **Set who can do what.** Review the protected actions and decide who confirms them.
5. **Start with stock and customers.** Add products and customers, then create your first invoice.

For installation, hosting and operations, please contact the maintainers.

---

## License and contributing

Bizora is released under the **Apache License, Version 2.0**. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Suggestions and bug reports are welcome. Please describe the business situation you were in, what you expected, and what happened.

<p align="center"><sub>Calm software for everyday business.</sub></p>
