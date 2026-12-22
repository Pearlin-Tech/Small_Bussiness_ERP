# Frontend delivery plan

## Delivery approach
Work in vertical slices. Ten days is a planning target, with the full technical scope subject to integration capacity. Start with the homepage and approve its visual direction before expanding. Track every requirement against PROJECT-CONTEXT.md.

| Day | Work | Exit check |
| --- | --- | --- |
| 1 | Homepage, tokens, loading and hero motion | Responsive homepage and working login entry |
| 2 | Login, reset screens, workspace shell, demo identities | Owner and staff can navigate demo views |
| 3 | Customers, suppliers, settings and user screens | Forms, search, archive and role assignment flows |
| 4 | Products, inventory, stock movements and alerts | Threshold and adjustment examples |
| 5 | Purchases and receiving | Partial and full receipt UI with stock effects |
| 6 | Sales drafts, calculation preview, issue/detail/print | Invoice flow and stock hints |
| 7 | Payments, allocations, statements, expenses | Partial/full and reversal examples |
| 8 | Dashboard and six reports, CSV | Figures match shared fixture data |
| 9 | API integration and end-to-end business flow | Replace fixtures where backend is ready; verify persistence |
| 10 | Regression, responsive checks, fixes and handover | Build and acceptance checklist recorded |

Backend work is a dependency for real persistence, posting and real sign-in. If integration is unavailable, label the delivery as a prototype and track remaining work. Defer attachments, yearly numbering reset, and convenience shortcuts first. Do not silently remove core business rules.

## Review loop
For each slice, read relevant scope, implement the smallest complete flow, run the build and relevant tests, inspect desktop/mobile, fix issues and update STATE.md. Stop repeating when acceptance passes. Record blockers and decisions. No automatic commits or deployment.

## Current stage
Homepage planning. Existing React/Vite scaffold contains a homepage preview and placeholder navigation. Inspect it before editing. Next implementation starts with the homepage only.
