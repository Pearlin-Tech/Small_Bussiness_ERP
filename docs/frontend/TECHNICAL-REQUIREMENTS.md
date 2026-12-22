# Frontend technical requirements

## Stack
Existing frontend uses React, Vite and JavaScript with CSS. Technical scope proposes React with TypeScript and Tailwind CSS. Migrate incrementally to TypeScript and Tailwind while preserving existing working screens. Backend target is Node.js/Express and MongoDB/Mongoose. Keep API access behind a shared client and use versioned REST endpoints when available.

## Three experiences
1. Public homepage at /. Branded introduction, short optional loading transition, clear sign-in action and product preview.
2. Authentication at /login. Responsive form, validation, loading/error states, reset-link screen and sign-out/session-expiry handling. Prototype login must be clearly marked as demo until connected.
3. Management at /app. Persistent sidebar and header, responsive navigation, role-aware views, reusable tables/forms/dialogs, contextual actions and empty/loading/error states.

## Suggested route map
/ , /login , /reset-password
/app , /app/customers , /app/customers/:id , /app/suppliers , /app/suppliers/:id
/app/products , /app/inventory , /app/purchases , /app/purchases/:id
/app/sales , /app/sales/new , /app/sales/:id , /app/payments
/app/expenses , /app/reports/:type , /app/settings , /app/users , /app/activity
Use create/edit dialogs or dedicated routes according to complexity. Preserve deep links and browser back behavior.

## Design system
Use a calm light workspace, deep ink text, cool neutrals, teal/cyan accents, restrained borders and soft shadows. Define shared tokens for spacing, type, colors, radii and motion. Use a readable sans-serif and consistent outline icons. Desktop sidebar 240px approximately, collapsible at tablet, drawer on mobile. Use actual labels, keyboard focus, sufficient contrast and responsive tables.

## Motion
First-load brand reveal 350–600ms maximum, once per session, immediately dismiss on readiness. Never hold the user for decorative animation. Homepage hero text enters with 8px movement and opacity over 300–450ms. Preview cards enter in a restrained stagger. Use 150–220ms hover/focus transitions, subtle chart reveals only when appropriate, and stable layout. Navigation transitions 120–180ms. Honor reduced-motion preferences and avoid continuous motion in operational screens.

## Integration
Keep typed fixtures and API adapters separate. Centralize money/date formatting. Define loading, empty, success and failure states. Preserve drafts on recoverable errors. Display server-calculated values after posting. Backend is authoritative for business rules. Include tests for calculations and workflow transitions once connected.

## Acceptance
Build passes. Home leads to login and demo workspace. All visible actions work or clearly indicate unavailable functionality. Responsive checks at 375, 768 and 1440px. Keyboard navigation and reduced motion work. No invented operational modules from reference images.
