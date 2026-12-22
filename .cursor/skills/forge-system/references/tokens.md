# Design System Schema & Token Reference

Load this file when creating or updating `.designforge/DESIGN_SYSTEM.json` (`schemaVersion: 1`).

## Required Token Groups

Unknown keys are rejected on every object. Preserve `schemaVersion` and `createdAt` on updates; `updatedAt` must be ISO-8601 and never move backward.

- `status`: `"draft"` | `"confirmed"` (confirmed requires ≥1 `decisions[]` entry and clean cross-file checks; blocking `missing_asset` warnings remain allowed so tokens can be finalized while photography is pending).
- `catalogIds`: `{ typography, layout, palette, motion }` (each string or `null`).
- `brandPreservation`: `{ colorsPreserved, fontsPreserved, existingStyleFiles[], notes }`.
- `colors`: `{ background, surface, foreground, muted, accent, accentForeground, border, focus }` (valid CSS colors; `#RGB`/`#RRGGBB` enables automated WCAG `≥4.5:1` contrast checking).
- `typography`: `{ display, heading, body (+ measure), label }` — each with `{ family, size, lineHeight, weight, letterSpacing }`.
- `spacing`: `{ baseUnit, scale: { ... } }` (keys matching `/^[a-z0-9-]+$/`).
- `layout`: `{ containerMaxWidth, gutter, columns (1–24), sectionGap }`.
- `radii`: `{ ... }` (non-empty map of lowercase/hyphen keys).
- `borders`: `{ hairline, width, style }`.
- `shadows`: `{ ... }` (non-empty map of lowercase/hyphen keys).
- `components`: `{ button: { paddingY, paddingX, radius, minHeight, fontWeight, background, color, border }, card: { padding, radius, background, border, shadow } }`. Keep mobile button `minHeight` ≥ `2.75rem` / `44px`.
- `breakpoints`: `{ mobile, tablet, desktop, wide }`.
- `motion`:
  - `level`: `"none"` | `"subtle"` | `"standard"` | `"expressive"`
  - `durationFast`, `durationBase`, `durationSlow`: CSS time values (`"150ms"`, `"0.2s"`, `"0"`)
  - `easing`: CSS easing curve
  - `reducedMotion`: `{ disableMovement: boolean, disableTransitions: boolean, note: string }`
  - `touchAlternative`: non-empty description of touch/mobile behavior
  - `timingSource`: `"observed-video"` | `"user-specified"` | `"inferred-default"`
- `decisions[]`: `{ id, tokenGroup, summary, basis ("brief" | "reference" | "existing-brand" | "catalog" | "assumption"), rationale, referenceIds[], observedTraits[], inferredChoices[] }`.
  - `basis: "reference"` requires non-empty `referenceIds[]`.
- `pageOverrides[]`: `{ id, page (/^[a-z0-9-]+$/), description, colorOverrides: {}, spacingOverrides: {}, layoutNotes }` (exported as `[data-page="<page>"]` CSS blocks).

## Reference Fidelity & Honesty Rules

- Never set `motion.timingSource: "observed-video"` unless `REFERENCES.json` contains a `video` reference with `inspectionMethod: "video-frames"` (`inspected` or `partial`).
- Never mark inferred hexes, pixel estimates, or guessed font families as `observedTraits[]` from a static wireframe or PNG — place them under `inferredChoices[]`.
- Always respect `BRIEF.json` `existingBrand.preserveColors` / `preserveFonts`.
- Exported CSS prefixes all custom properties with `--df-` and emits a `@media (prefers-reduced-motion: reduce)` block reflecting `motion.reducedMotion`.

## Preparing Future `forge-motion` & `forge-components`

Future specialists read `.designforge/DESIGN_SYSTEM.json` directly:
- Reuse `--df-*` tokens instead of hardcoding colors/spacing/durations.
- Honor `motion.level`, `reducedMotion`, and `touchAlternative` when evaluating React Bits, Skiper UI, Vengeance UI, Animmaster Lib, or existing project components.
- Verify compatibility, dependencies, and per-item licenses before installing external packages.
