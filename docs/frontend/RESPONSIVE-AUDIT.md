# Bizora — Responsive Audit

**Scope:** Entire `frontend/` application (`tokens.css`, `global.css`, `home.css`, `auth.css`, `dashboard.css`, `Header.jsx`, `ReviewsPage.jsx`, `DashboardApp.tsx`, `ModulesView.tsx`, `AccountingView.tsx`, `WarehousesView.tsx`, `PayrollView.tsx`, `LiveTeamPanel.jsx`, `index.html`, `vite.config.js`).

## Issues Found Before Editing

| Area | Severity | Defect Identified | Resolution Applied |
| --- | --- | --- | --- |
| Viewport / Safe areas | High | `index.html` lacked `viewport-fit=cover`; styles used `100vh` instead of `100dvh` | Added `viewport-fit=cover`, `100dvh`, and `env(safe-area-inset-*)` padding across header, drawer, auth, sidebar, modals, and floating CTA |
| `Header.jsx` mobile drawer | High | `/reviews` inside mobile drawer closed drawer without calling `onNavigate` | Wired `handleRouteClick` for `/`-prefixed links in the mobile drawer |
| `home.css` breakpoints | Medium | Jumped from `900px` straight to `600px`; no `1024px`, `768px`, `480px`, `360px` polish or coarse-pointer overrides | Added fluid tablet/mobile/small-mobile breakpoints and disabled decorative 3D hover transforms on touch devices |
| `ReviewsPage.jsx` | Medium | Fixed `minmax(290px, 1fr)` grid and non-wrapping rating summary pill overflowed `320px` screens | Switched to `minmax(min(100%, 260px), 1fr)`, fluid padding, and wrapping pill |
| `auth.css` | Medium | Tight touch targets on `.pine-back`/`.pine-eye`, non-wrapping `.pine-session > div` on small phones | Added `100dvh`, safe-area padding, `44px` controls, and stacked session rows below `480px` |
| `dashboard.css` conflict | Critical | Two conflicting `@media (max-width: 640px)` blocks contradicted each other on `.erp-topbar` and `.erp-search` | Appended unified single-source-of-truth responsive cascade (1600+, 1279, 1023, 640, 479, coarse pointer) |
| Modals & popovers | High | Centered modals could get obscured by mobile soft keyboards; popovers clipped on narrow headers | Converted mobile modals to bottom sheets (`border-radius: 20px 20px 0 0`, `92dvh`, sticky footer, safe-area padding) and anchored popovers cleanly |
| Inline fixed grids | High | `AccountingView.tsx` (`1fr 110px 110px 36px`), `WarehousesView.tsx` (`1fr 68px 28px`), and `ModulesView.tsx` (`1fr auto` UPI QR preview) overflowed narrow screens | Replaced with responsive classes (`.erp-je-row`, `.erp-bom-row`, `.erp-upi-settings-grid`) |
| Team Members mobile | Medium | Dense 5-column table squeezed buttons on phones | Added dedicated `.erp-team-cards` compact card layout below `640px` while preserving desktop/tablet table |
| Performance / bundle | Medium | Single `776 kB` JS bundle triggered Vite >500 kB warning | Configured `rolldownOptions.output.codeSplitting` into `react-vendor`, `firebase-vendor`, and app chunk (`439 kB`, zero warnings) |
