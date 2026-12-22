# Project state

- Stage 1 (Public Homepage `/` v4) implemented in React 19 + Vite, keeping the **Midnight Slate-Navy + Rich Petrol + Soft Porcelain + Jewel-Teal / Electric-Sky** theme and adding:
  - Unified fixed full-viewport **`ThinkingDotsBackground`** canvas (grid of dots swelling under three organically drifting soft clouds + vivid cursor-focus magnetic swell + subtle scroll drift) — replacing the old per-section `DotFieldBackground` canvases. (`@reactbits-starter/thinking-dots-tw` could not be installed because `components.json` and `REACTBITS_LICENSE_KEY` are unset.)
  - Redesigned SVG **favicon / browser-tab logo** (`frontend/public/favicon.svg`) matching `BrandMark`.
  - Site-wide **scroll choreography**: `SplitRevealText` hero entrance + scroll-exit lift, `ScrollScrubHeading` word-by-word illumination and vertical glide, `ScrollTextReveal` paragraph entrances, `.stagger-child` card reveals, **`ParallaxMedia`** scroll-linked motion on all three editorial photographs (`owner-desk.jpg`, `warehouse-ops.jpg`, `team-playbook.jpg`), perspective-tilt Command Center device settle, floating Porcelain light sheets over the continuous Thinking Dots canvas, and smooth FAQ accordion.
- Build and headless Chrome checks (`verify browser`) executed.
- Stage 2 (Authentication) and Stage 3 (Management Workspace + optional TypeScript/Tailwind v4 migration) remain unstarted — awaiting user approval.
