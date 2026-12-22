# Frontend delivery plan

## Direction
Three experiences share one design system. Working brand is **Small Business ERP** until a brand name is approved.

1. Public home and brief loading transition. Explain the product, show a dashboard preview, and link to sign in.
2. Authentication pages. Sign in, sign out, expired session and administrator-assisted password reset screens. No public registration in the scope.
3. Management workspace. Responsive sidebar, dashboard and module screens, with actions appropriate to each user's assigned permissions.

## Stack
React + TypeScript + Tailwind CSS on Vite. Existing starter currently uses React and Vite with JSX and plain CSS. Migrate incrementally to the target stack. Node.js, Express and MongoDB with Mongoose are planned backend components. Use sample data for the first frontend pass and connect modules as APIs become available.

## Suggested 10-day timebox
This is a proposed prioritization, subject to actual progress and availability. The milestone document estimates 29 working days plus contingency. Full scope in ten days is not established.
- Day 1: public home, shared visual tokens, responsive layout and transition.
- Day 2: sign-in and reset screens, workspace shell, sample roles and navigation.
- Days 3–4: customers, suppliers, products, stock and settings screens.
- Days 5–6: purchases, receiving, invoice drafts and invoice details.
- Day 7: receipts, supplier payments, balances and expenses.
- Day 8: dashboard, six reports and exports.
- Day 9: connect available workflows, verify calculations and transaction behavior.
- Day 10: end-to-end business walkthrough, responsive checks, fixes and handover notes.

Prioritize the core purchase → stock → sale → payment flow. Track unfinished requirements explicitly. Defer optional attachments and convenience shortcuts first. Production readiness requires separate verification of all acceptance criteria.

## Design references
- https://premiercs.com — public ERP presentation, product previews and clear calls to action.
- https://dribbble.com/shots/26719764-ERP-Dashboard-Redesign-VANTUS — workspace hierarchy, cards, sidebar and blue/cyan charts.
- User-provided dashboard image — reference for the management workspace. Use only modules in the technical scope.
