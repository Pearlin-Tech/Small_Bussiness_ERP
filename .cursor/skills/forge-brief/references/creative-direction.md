# Creative Direction & Anti-Template Guide

Load this reference before implementing a new website, landing page, or major redesign.

## Break the Default Template

Never default every project to: *sticky header → left heading/buttons + right image/card → three equal boxed cards*. Choose a composition rooted in the project's purpose and references:

| Archetype | Catalog ID | Best For | Structural Signature |
| --- | --- | --- | --- |
| **Full-Bleed Cinematic Editorial** | `layout-fullbleed-cinematic-editorial` | Hospitality, residential, architecture | Transparent header over `100vh` full-bleed imagery, quiet lower headline + scroll cue, pinned chapter narrative, hairline suite index, calm inquiry drawer |
| **Circular Orbital Project Browser** | `layout-circular-orbital-gallery` | Creative portfolios, exhibitions | Corner-anchored chrome, interactive circular/arc ring of project plates orbiting a central active title & index, keyboard/button/wheel navigation, vertical mobile stack fallback |
| **Oversized Typographic Poster** | `layout-oversized-typographic-poster` | Agencies, studios, editorial | Viewport-width display typography with deliberate line breaks, asymmetric offset plate, hairline index list, unbroken negative space |
| **Pinned Visual Scroll Narrative** | `layout-pinned-scroll-narrative` | Hospitality, storytelling, product | Sticky full-height visual plate paired with scrolling chapters that cross-fade smoothly on desktop and stack cleanly on mobile |
| **Editorial Masthead** | `layout-editorial-image-led` | Hospitality, culture, print | Centered wordmark bar, wide calm headline above framed panoramic visual, horizontal stay strip, hairline alternating index |
| **Centered Manifesto + Workbench** | `layout-focused-landing-strip` | Developer SaaS, APIs, tools | Centered tight-tracked headline above a full-width dark/light interactive product console, connected pipeline rail, ledger pricing |
| **Visual Catalog Grid** | `layout-spec-comparison-grid` | E-commerce, collections | Compact merchandising bar, strong hero collection frame, tight unbordered photo grid with tabular prices and calm drawers |

## Required Pre-Build Creative Direction (8 Points)

Write a concise brief before coding:
1. **Core visual concept & distinctive identity** — what makes this brand unmistakable at a glance (not interchangeable by swapping text).
2. **Hero composition & focal point** — exact spatial balance, negative-space zone, and primary eye path.
3. **Typography scale & intentional line breaks** — contrasting display vs. label/mono voices, tight display tracking, italic accents where editorial, balanced headline rag.
4. **Image art direction, framing & crop** — generate or source images **matching the rendered container aspect ratio** (target `aspectDrift < 0.15`). Never stretch a `4:3` image across a `16:9` banner.
5. **Section-by-section composition** — vary layout cadence across consecutive bands (full-bleed → asymmetric index → contrasting dark/warm band → hairline list).
6. **Spatial rhythm & visual contrast** — alternate light/dark or paper/surface tones purposefully rather than repeating white boxes on gray.
7. **Interaction choreography** — subtle, unified easing and durations tied to project mood; every motion effect has a job.
8. **Responsive adaptation** — intentional mobile hierarchy (not merely squashed desktop columns), clean line breaks, and `>=44px` controls.

## Avoid Automatic Visual Habits

- Do **not** add numeric labels, chapter counters, decorative arrows, gradients, glass effects, card grids, or hover animations by default.
- Keep meaningful numbers (prices, measurements, dates, archive indexes) and use effects only when they communicate information or reinforce the chosen direction.

## Customer-Facing Copy Purity

- **Never** leak internal engineering or framework terms into customer-facing UI copy: no `.designforge/ASSETS.json`, `depictsRealSubject: false`, `SaaS profile`, `placeholder demo identity`, or schema/CLI names inside hero sections or primary body text.
- Keep honest disclosures natural and unobtrusive (e.g., discreet caption `"Editorial material study — room photography forthcoming"` or footer note `"Interactive client-side preview."`).