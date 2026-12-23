# Bizora — Responsive Plan

## Breakpoint System

| Breakpoint | Target | Layout Behavior |
| --- | --- | --- |
| `320–479px` | Small mobile | 1-col KPIs, stacked date bar, bottom-sheet dialogs, compact Team cards, full-width primary actions |
| `480–640px` | Large mobile | 2-col KPIs where readable, full-width search bar inside topbar, touch-safe `40–44px` controls |
| `641–1023px` | Tablet | Off-canvas sidebar drawer (`min(280px, 84vw)`), stacked split panes/inspectors, 2-col grids |
| `1024–1279px` | Small desktop | Persistent sidebar, fluid `24px` gutters, 2–3 col KPI grids |
| `1280–1599px` | Desktop | Full 4–5 col KPIs, side-by-side split-pane inspectors |
| `1600px+` | Wide desktop | Centered `1600px` max content container with `32px` gutters |

## Implementation Phases
1. **Audit** — Documented all fixed widths, conflicting media queries, inline grids, and touch-target gaps (`RESPONSIVE-AUDIT.md`).
2. **Shared Foundation** — Updated `index.html`, `tokens.css`, `global.css` (`100dvh`, safe areas, `scroll-padding-top`, fluid `--sb-gutter`).
3. **Homepage, Reviews & Auth** — Polished `home.css`, `Header.jsx`, `ReviewsPage.jsx`, and `auth.css`.
4. **Dashboard Shell & Analytics** — Unified `dashboard.css` cascade, responsive `.erp-date-bar`, `max-width: 100%` SVG charts, and smooth `.erp-table-wrap` containment.
5. **Every Module & Modal** — Mobile bottom-sheet dialogs, sticky footers, `.erp-je-row`, `.erp-bom-row`, `.erp-upi-settings-grid`, and `.erp-team-cards` for Team Members.
6. **Performance** — Code-split vendor chunks in `vite.config.js` (`react-vendor`, `firebase-vendor`, app chunk).
7. **Verification & Docs** — Rebuilt frontend cleanly (`113ms`, zero warnings) and recorded honest test coverage in `RESPONSIVE-VERIFICATION.md`.
