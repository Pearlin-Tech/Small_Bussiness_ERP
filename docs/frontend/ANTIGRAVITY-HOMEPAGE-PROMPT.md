# Antigravity prompt — Phase 1 homepage

Build the public homepage for the Small Business ERP in this existing repository. Read docs/frontend/PROJECT-CONTEXT.md, TECHNICAL-REQUIREMENTS.md, PLAN.md, STATE.md and REFERENCES.md first, along with both original DOCX files if needed. Inspect the current frontend before changing it. Preserve existing work. Implement the homepage now. Plan the login and management experiences for later phases.

## Product and audience

This is a browser-based ERP for a small business owner and their staff. The owner needs a clear view of sales, outstanding money and inventory. Staff need quick access to their assigned work. The homepage introduces the product and provides a direct sign-in path. Use the working brand Small Business ERP until a final brand is provided. Avoid unverified customer counts, testimonials, claims or pricing.

## Visual references

Visit https://premiercs.com for the product-led homepage hierarchy, large product visual and clear calls to action. Adapt the approach to our small-business workflows.
Visit https://dribbble.com/shots/26719764-ERP-Dashboard-Redesign-VANTUS for the light dashboard visual language. The supplied screenshot shows a sidebar, compact KPI cards, teal/cyan charts and spacious modular panels. Use those principles in the preview. Do not reproduce unrelated manufacturing, HR, accounting or logistics modules.
Use https://ui.shadcn.com/ for component pattern inspiration and https://motion.dev/ for motion references. Create original composition and artwork.

## Stack and boundaries

Use React and Vite. The technical scope specifies TypeScript and Tailwind CSS. Inspect existing JavaScript and CSS and migrate incrementally where needed. Keep the app runnable throughout. Prefer shared tokens and reusable components. Use the existing project structure. Avoid unnecessary dependencies. Backend is planned as Node/Express with MongoDB/Mongoose. Homepage needs no live backend. Keep preview data in a separate typed fixture file.

## Homepage composition

1. A brief optional first-visit loading reveal with a simple original mark. Dismiss immediately when ready, maximum 600ms. Do not replay on every navigation. Content must remain accessible if animation fails.
2. A compact header with brand, anchors for Overview and Features, and a prominent Sign in button leading to /login. Mobile header must fit small screens.
3. A hero with a short eyebrow identifying the small-business workspace, a strong headline about managing sales and stock, a concise explanatory paragraph, a primary Sign in action and a secondary Explore features anchor. Use an original, responsive dashboard preview beside the text on desktop.
4. Preview content should include sample sales, receivables and low-stock metrics, a small sales chart, and a compact recent activity or stock panel. Mark it as a preview. Use INR amounts and coherent sample values. Make the chart understandable with a text summary. Keep numbers legible.
5. A feature section with Sales & billing, Inventory, Purchasing, Customers & suppliers, Payments & expenses, and Reports. Each card explains a concrete action. Keep cards consistent and link the primary action to sign-in.
6. A short workflow section showing purchase receipt, stock update, invoice and payment. Avoid promising automation beyond the scope.
7. A final sign-in call to action and a simple footer. Every navigation link must lead somewhere meaningful.

## Art direction

Use a light, refined product surface with deep ink text, cool gray backgrounds, teal and cyan accents, thin borders and restrained shadows. A darker hero treatment is acceptable if the preview remains clearly readable. Use generous spacing, strong typographic hierarchy and a consistent sans-serif. Avoid busy gradients, excessive glass effects and decorative elements that obscure content. Make the preview feel like a real application, with a clear sidebar and aligned data cards.

## Motion direction

Use a short logo reveal on first visit, then a 300–450ms opacity and 8px translation entrance for the hero. Stagger preview elements by roughly 50ms, keeping the complete sequence short. On hover or focus use 150–220ms transitions and small elevation changes. Avoid constant floating, flashing, scroll hijacking and artificial loading delays. Honor prefers-reduced-motion with immediate visibility and no decorative motion. Keep layout stable during transitions. Use CSS motion where sufficient.

## Responsive behavior

At 1440px use a balanced two-column hero and a readable dashboard preview. At 768px stack the hero when necessary and use two feature columns. At 375px use one column, compact navigation and a simplified preview. Prevent horizontal page overflow. Use semantic landmarks, real buttons and links, visible keyboard focus, accessible names and sufficient contrast.

## Subsequent phases

Phase 2 will implement /login, /reset-password and the workspace shell. The administrator can add staff and assign module access in the management system. Demo identities must be labeled as such until backend integration. Include form validation and loading/error states. Sign-out returns to login. Session expiry should preserve draft work.

Phase 3 will implement /app and module routes for dashboard, customers, suppliers, products, inventory, purchases, sales, payments, expenses, reports, settings, users and activity. Use searchable lists, detail views, forms and contextual actions. Cover stock movements, low-stock thresholds, purchase receiving, invoice drafting and posting, partial payments, reversals and statements. Keep real posting and persistence dependent on backend integration. Provide six report types and CSV export when connected.

## Engineering process

Use UI/UX Pro Max principles for hierarchy, responsiveness and interaction. Apply GSD-style small deliverables and maintain the plan and state files. Follow Gravitas-style evidence-based verification. Use a Ralph-style bounded review loop: inspect, implement, run checks, fix observed issues, repeat until acceptance passes or a concrete blocker is recorded. Do not assume these tools are installed. Use available equivalents and report what ran. Avoid adding unrelated features.

## Acceptance for this task

- Homepage renders at / and sign-in links reach /login.
- Preview uses consistent sample data and original styling.
- No placeholder buttons or broken anchors.
- No horizontal overflow at 375, 768 and 1440px.
- Reduced motion and keyboard navigation work.
- Run the frontend build and inspect the rendered page at desktop and mobile sizes.
- Record changes, checks and remaining work in STATE.md.
- Stop after the homepage. Do not claim the complete ERP is implemented.
