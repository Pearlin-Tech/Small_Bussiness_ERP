# Bizora — Progressive Web App (PWA) Guide

## Architecture Decision: Native Service Worker vs `vite-plugin-pwa`
Bizora uses a lean, zero-dependency **native Web App Manifest + Service Worker** (`frontend/public/manifest.webmanifest` + `frontend/public/sw.js`) instead of `vite-plugin-pwa`.
- **Why:** Avoids plugin compatibility issues with **Vite 8.4.5 / Rolldown**, guarantees **zero caching of financial/inventory API calls**, and provides exact control over **non-intrusive update prompts** (never interrupting an active invoice or expense form).

## What Is Included
- **Icons (`frontend/public/icons/`):** Crisp PNGs rendered directly from `favicon.svg`:
  - `icon-192.png` (192×192, `any`)
  - `icon-512.png` (512×512, `any`)
  - `icon-512-maskable.png` (512×512, `maskable` with `#09090d` full-bleed background & safe inner padding)
  - `apple-touch-icon.png` (180×180 for iOS Home Screen)
- **Web Manifest (`frontend/public/manifest.webmanifest`):** Name `Bizora`, `display: standalone`, `orientation: any`, `theme_color: #09090d`, `background_color: #09090d`, and shortcuts (`/app`, `/login`, `/reviews`).
- **Offline Page (`frontend/public/offline.html`):** Branded standalone dark screen with auto-reload on reconnect.
- **Service Worker (`frontend/public/sw.js`):**
  - App shell & static assets cached for offline launch (`bizora-shell-v1`).
  - **All `/api/*`, Firebase/third-party origins, and non-GET requests bypass cache (strictly network-only).**
  - Updates wait for explicit `SKIP_WAITING` confirmation (`Refresh when ready`).
- **UI Controls (`frontend/src/components/PwaControls.jsx`):**
  - **`OfflineBanner`**: Shows clear amber status bar when disconnected.
  - **`UpdateBanner`**: Non-intrusive toast that disables immediate refresh while a form dialog is open.
  - **`InstallPwaButton`**: Native Chromium install prompt on desktop/Android; concise Share → Add to Home Screen guide on iOS Safari; automatically hidden when already installed/standalone.
- **Draft Preservation (`frontend/src/lib/pwa.js` + `ActionModals.tsx`):** Preserves unsaved Invoice & Expense form drafts locally across disconnects/refreshes, clears drafts on successful save, and disables financial/inventory submission while offline.

## Verification Performed
- `node --check frontend/public/sw.js`: **PASS**
- `manifest.webmanifest` JSON parse & icon entries check: **PASS** (4 icons)
- `cd frontend && npm run build`: **PASS** — confirmed `dist/manifest.webmanifest`, `dist/sw.js`, `dist/offline.html`, and all 4 PNG icons copied into `dist/`.

## Browser Limitations & Remaining Live Tests
- **iOS Safari:** Does not fire `beforeinstallprompt`; users install manually via Share → Add to Home Screen (handled by our built-in iOS guide sheet).
- **Firefox Desktop:** Limited PWA install support compared to Chromium/Edge.
- **First release offline scope:** Financial posting, invoice issuance, payments, and stock mutations intentionally remain **online-only** to prevent ledger/inventory conflicts across multi-user businesses.
- **Still to verify on real deployed HTTPS devices:** Installing on Android Chrome / desktop Chrome / iOS Safari, standalone launch, offline launch after first visit, reconnecting, and triggering a live version update across two Vercel deployments.
