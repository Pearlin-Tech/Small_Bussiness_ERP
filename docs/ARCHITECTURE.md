# Bizora: system design

This document is for the people who build and run Bizora. It explains how the system is put together, why, and
what happens when something fails. The product overview is in the root README.

## 1. Goals and constraints

- **Several businesses, one platform.** Every record belongs to one business, and every query is scoped to it.
- **Money must be exact.** Amounts are integers in paise. Totals are computed on the server.
- **Stock and money must agree with the records.** Each change happens in one database transaction.
- **Small teams, small budgets.** Serverless hosting for the API and static hosting for the web app, one
  PostgreSQL database, and no extra services a small company would have to run.
- **Secrets stay secret.** Integration keys are encrypted at rest and shown once, at entry.

## 2. Components

```
 Browser (React, installable PWA)           Scheduler (GitHub Actions, daily)
        |  HTTPS                                   |  encrypted backup
        v                                          v
 +-----------------+   /api/*   +---------------------------+   +----------------+
 | Static web app |  -------->  | API (Express, serverless) |-->| PostgreSQL     |
 | (Vercel)        |            |  auth, RBAC, validation,  |   | (Prisma)       |
 +-----------------+            |  transactions, assistant  |   +----------------+
                                +---------------------------+
                                   |           |          |
                         Firebase Auth   Email / WhatsApp /   Gemini or Claude
                         (sign-in)       SMS / Razorpay       (assistant, optional)
```

- **Web app** is a single-page React application. It is cached by a service worker so the shell opens offline.
- **API** is one Express application. Each request is authenticated with a Firebase ID token, then the business
  and the caller's role are resolved from the database, never from the client.
- **Database** is PostgreSQL. All business tables have a `businessId` and are indexed with it.
- **Background work** (scheduled reminders, alerts) runs through a daily cron endpoint protected by a shared
  secret, not a long-running worker.

## 3. Request lifecycle

1. The app attaches the sign-in token and the active business to the request.
2. Authentication verifies the token. Membership is looked up for that business. Suspended members stop here.
3. Role checks run before the handler. Protected actions also check the business's permission rules, and may
   require a confirmation code (see section 6).
4. Input is validated with schemas before any database work.
5. Writes run in a transaction. Document numbers are allocated under a row lock on the business, so two invoices
   can never receive the same number.
6. Requests that may be retried (invoice creation, payments) accept an `Idempotency-Key`, so a repeated request
   returns the first result instead of recording twice.
7. An audit record is written for each change that alters data.

## 4. Data model (summary)

- **Tenancy:** `Business`, `BusinessMembership` (user, business, role, status).
- **Master data:** customers, suppliers, products, warehouses, master items (categories, units, payment methods).
- **Transactions:** invoices and their lines, purchase orders and their lines, payments and their allocations,
  expenses, stock movements (append-only), journal entries.
- **Operational:** audit events, message logs, alert rules, campaigns, import jobs, assistant queries, notes.
- **Security:** integration settings (encrypted when secret), confirmation requests (only a salted hash of the code).

Money is stored as integers in paise. Stock is changed only through movements, so the balance is always
explainable from its history.

## 5. The assistant: retrieval-augmented answers

The assistant does not guess from a model's memory. It answers from documents chosen for each question.

```
question
  -> scope gate        small talk gets a direct reply; questions outside the app are declined without a search
  -> topic + role      which records the question is about, and whether this role may read them
  -> retrieval         (a) live records, read through role-scoped queries
                       (b) help articles and the business's own notes, split into passages
  -> ranking           BM25 over passages, with synonym expansion and a coverage rule
  -> generation        the model sees only the passages, with citations back to them
  -> logging           each question, outcome and source is recorded for review
```

Design points:

- **Passages, not pages.** Help articles are split into passages of about 420 characters with the article title,
  so a short answer can be cited precisely.
- **Synonyms, not embeddings (for now).** Words such as "dues", "udhaar" and "owe" map to the terms used in the
  articles. This is cheap, explainable and has no extra service to run.
- **Coverage rule.** A passage is returned only if it covers most of the question's own words. Weak matches are
  dropped, so the assistant says "I could not find that" rather than answering from an unrelated article.
- **Measured.** `backend/test/ai-retrieval.test.js` holds realistic questions with the article that should answer
  each one. It is run with the rest of the test suite. Add a case whenever a real question is missed.
- **Roles.** Live records are fetched only for topics the caller's role may see. Notes can be limited to roles.
- **Read-only.** The assistant names the screen for an action; it never changes a record.
- **Limits.** A daily cap on written answers per business, and a per-minute cap per user.

Known next steps: embedding-based retrieval when a model key is configured, a regression set built from logged
questions, and caching of frequent answers.

## 6. Protected actions and confirmation codes

Deletes, cancellations and reversals are checked against the business's rules. The owner chooses which roles may
perform each action and whether a six-digit code sent by email must approve it. A code belongs to one request,
expires after ten minutes, is stored only as a salted hash, and is refused after five wrong attempts. A confirmed
request can be used once, for one record.

## 7. Reliability and data safety

| Concern | Approach |
| --- | --- |
| Consistent posting | Transactions per business; row lock for document numbers |
| Duplicate submissions | Idempotency keys on invoice and payment creation |
| Lost data from mistakes | Soft archive for master data; cancellation and reversal instead of delete for transactions |
| Database backups | Daily, read-only snapshot; compressed and encrypted with a separate key; retention of 30 days (minimum 7 copies); verification on creation |
| Restore | `backup.mjs --verify` decrypts a file and prints row counts before a restore is planned |
| Recovery targets | Recovery point: up to 24 hours (one daily backup). Recovery time: restore into a new database and repoint the API, typically under an hour; test it before go-live |
| Health | `/api/health` reports database reachability and latency |
| Failure isolation | One business's data never reaches another's queries; the assistant degrades to plain records when the model is unavailable |
| Configuration | Missing settings are reported in logs and in the Setup centre; a missing optional key does not stop the API |

## 8. Security

- Role checks on every route, and suspended memberships are rejected before any handler runs.
- Passwords are never stored by Bizora (managed by the sign-in provider).
- Integration keys are encrypted at rest with a key kept in the server environment, and shown once.
- Security headers, content security policy and HSTS are set by the hosting configuration.
- Browser error reports contain the page and the first lines of the error only, and are rate limited.

## 9. Scaling and limits

- Serverless API: scales per request. Database connections should be pooled before traffic grows.
- Rate limits are kept per instance. A shared store (for example Redis) is needed for a strict global limit.
- Reads for the dashboard are computed per request and per period; caching can be added per business later.
- Single database region. A read replica is the first step if reporting slows writes.

## 10. Observability

- Structured server logs for failures and slow requests, without request bodies or secrets.
- Browser errors sent to the server log through a rate-limited endpoint.
- Recommended next step: an external error tracker and uptime check on `/api/health`.

## 11. Decisions

- **PostgreSQL over a document database:** transactions and joins across invoices, payments and stock need them.
- **Integer paise:** no floating-point money.
- **Serverless hosting:** lowest running cost for a small business; the trade-off is per-instance state.
- **BM25 before embeddings:** explainable, no extra cost, enough for a bounded help corpus.
- **Encrypted, verified backups from a scheduled job:** recovery should not depend on a person remembering to run it.
