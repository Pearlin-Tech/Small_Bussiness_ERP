# Motion Implementation & Accessibility Rules

Load this file when implementing animations or reviewing motion references.

## Effect-Family Selection

| Effect Family | Restrained (`subtle`) | Expressive (`standard` / `expressive`) | Touch Alternative |
| --- | --- | --- | --- |
| **Animated headline** | One-shot CSS opacity + small `translateY` | React Bits `BlurText`/`SplitText` (React) or controlled CSS replayable reveal | Auto-play once on mount; never hover-triggered |
| **Scroll reveal** | Progressive `IntersectionObserver` + gentle fade | Staggered reveal (`AnimatedContent` or CSS classes) | Native vertical scroll; low-amplitude offsets |
| **Button hover & press** | Color/border transition (`120–180ms`) + `1px` active press | Tactile spring/lift or Vengeance UI candidate | `:active` tint swap; `>=44px` tap target; no hidden labels |
| **Navigation transition** | Transform underline + `aria-current` highlight | Skiper `skiper40` CssLink or Radix Drawer | Persistent active indicator on touch |
| **Cards & galleries** | Hairline accent shift + native `<dialog>` | Filterable grid, swipe carousel (`skiper48`) with prev/next buttons | Single-column tap grid + button controls |
| **Page / view transition** | Instant or short View Transition crossfade | Motion `AnimatePresence` + `MotionConfig` | Preserve scroll position; short `<=260ms` swap |

## Required Motion Choreography Spec

For every purposeful animation (especially `standard` and `expressive` projects), specify:
- **Trigger:** exact event (`mount`, `scroll` / `IntersectionObserver`, `click`, `ArrowLeft`/`ArrowRight`, `pointerdrag`).
- **Targets:** selector or component role affected.
- **Sequence:** concise order of visual changes (e.g., `rotate orbital ring -> cross-fade active index -> update focus caption`).
- **Duration (inferred if static/notes):** e.g., `480ms` marked `inferred-default` unless observed in video frames.
- **Easing:** explicit cubic-bezier curve consistent across the site.
- **Reduced-motion fallback:** instant state swap with `opacity: 1` and zero rotational/parallax travel.
- **Touch alternative:** accessible buttons/taps and clean narrow-viewport stacking when hover/wheel/drag is unavailable.

## Hard Engineering Rules

1. **No `transition: all`** — list explicit properties (`color`, `background-color`, `border-color`, `opacity`, `transform`).
2. **Progressive enhancement** — elements must remain visible (`opacity: 1`) if JavaScript is disabled or throws.
3. **Reduced motion** — wrap CSS animations/transforms in `@media (prefers-reduced-motion: reduce)` or guard JS calls with `window.matchMedia('(prefers-reduced-motion: reduce)')`. In Motion/React, wrap the root in `<MotionConfig reducedMotion="user">`.
4. **Performance budget** — defer WebGL shaders, large animated `filter: blur(...)`, or continuous scroll-scrub loops when `performanceBudget: "low"`. Provide a static CSS gradient or poster fallback.
5. **User controls for expressive showcases** — expose a clear reduced-motion toggle or replay button without hijacking scrolling or keyboard focus.
6. **Honesty check** — if a reference is a static screenshot, record `"observed-video"` nowhere; mark `timingSource: "inferred-default"` and document chosen durations as design-system assumptions.
