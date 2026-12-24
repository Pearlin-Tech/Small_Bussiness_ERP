# Section 11: requirements, status and what each part needs

The technical scope lists these as exclusions. The owner has asked for them to be built, so this file replaces that list as the plan.

## The setup flow

Every connection follows the same path in **Setup centre** (owner): where to get the key, where to paste it, a real check against the service, then a test. Nothing shows as Ready until its check or test has succeeded. Equipment is set up in **Devices**, on each computer or phone that uses it.

| # | Connection | What the owner enters | How it is proved | Outside requirement |
|---|---|---|---|---|
| 1 | Ask Bizora | Gemini or Claude API key | A short real request; picks a model the key can use | Paid Gemini key advised for real data |
| 2 | Online payments | Razorpay key ID and secret; Bizora creates the webhook secret | Read-only call to Razorpay, then the time of the last webhook | Webhook needs the live website |
| 3 | UPI and bank | UPI ID, bank details | Shown on invoices | None |
| 4 | Email | Own mailbox (SMTP), Firebase extension or Resend | Sign-in to the mailbox, then a test email | App password |
| 5 | WhatsApp | Phone number ID, business account ID, token | Number looked up at Meta, then a test | Meta approval of the four templates Bizora submits |
| 6 | SMS | MSG91 or Twilio details | Test message | DLT registration in India |
| 7 | Automatic reminders | On or off | Time of the last check | None while Bizora is open; `CRON_SECRET` to run all the time |
| 8 | GST details | GSTIN, address, PIN, HSN codes | Missing details are listed | None |
| 9 | Camera and scanner | Choice of camera; scan test | Live preview or a real scan | Scanner in keyboard mode, sending Enter |
| 10 | Receipt printer | Print window, USB or serial; paper width | Test receipt | Chrome or Edge for direct printing |
| 11 | Install the app | Nothing | Opens in its own window | None |

Also built: data import, alerts and campaigns, GST files, scan and sell, all businesses. Payroll, warehouses, manufacturing and the ledger were already in the app.

## How the assistant decides

1. Greetings, very short text, requests for keys or prompts, and "do this for me" commands are declined with no lookup.
2. The question is matched to live topics (sales, dues, stock and so on). A topic the role cannot see is declined.
3. Help articles and notes are ranked. With no topic, no named customer or supplier, no document number and no relevant passage, it is off-topic and declined.
4. Only then are records read, for this business only. Totals are calculated in code, not by the model.
5. Gemini or Claude words the answer from those passages and cites them. If neither is connected, over the daily limit or unavailable, the passages are shown as they are.

## Not built, and why

- Native Android and iOS apps: separate projects with store accounts. The web app installs to the home screen.
- Saving while offline: stock and invoice numbers must be checked by the server, so posting offline could oversell or duplicate.
- Live GST, e-invoice and e-way bill submission: needs a contract with a GST Suvidha Provider. The files are uploaded by hand.
- Weighing scales: quantities are whole numbers throughout the app, so a weight could not be stored.
- Bank feed, online store, POS terminals, BI warehouse, compliance certification: each needs an outside provider or is a separate product.

## To test at the end

- Database update file on a copy of the real database, then on the real one after a backup.
- `npm test` in `backend/`, then again with `TEST_DATABASE_URL` set.
- Sign-in, dashboard and every module as each of the four roles.
- Razorpay in test mode: link, payment, webhook, invoice marked paid once.
- One real message on each channel; run reminders twice and confirm nobody is messaged twice.
- GSTR-1 JSON in the GST offline tool; e-invoice and e-way JSON in the government validators.
- Assistant with a real key: role limits, off-topic questions, follow-ups, Hindi or Gujarati questions.
- Camera scanning on iPhone Safari and Android Chrome; a real USB scanner and receipt printer.
- Importing a real customer list, including one with errors.
- Responsive layout, keyboard use, Lighthouse, sign-in animation.
- Deleting a business that has records.
