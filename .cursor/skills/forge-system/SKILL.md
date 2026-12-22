---
name: forge-system
description: >-
  Build, validate, and export a reusable semantic design system
  (.designforge/DESIGN_SYSTEM.json and CSS custom properties) from BRIEF.json,
  REFERENCES.json, existing project styles, and design recommendations. Use when
  defining tokens, typography, spacing, motion rules, or page overrides.
license: MIT
metadata:
  version: "0.1.0"
---

# DESIGNFORGE — Design System (`forge-system`)

Translate the brief, analyzed references, existing brand styles, and local recommendations into a validated `.designforge/DESIGN_SYSTEM.json` and generated CSS custom properties.

## CLI Commands

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> system get --root <project-path>
node <cli> system update --root <project-path> --file <tmp-system.json>
node <cli> system css --root <project-path> [--out <tokens.css>] [--force]
```

Keep `<tmp-system.json>` outside `.designforge/` and delete it after success. `system css --out` refuses to overwrite existing stylesheets unless `--force` is passed after inspecting them.

## Workflow

1. **Read inputs before proposing tokens**  
   Run `inspect --root <project-path>` and read existing `BRIEF.json`, `REFERENCES.json`, `DESIGN_SYSTEM.json` (if present), and any top-level stylesheets or `tailwind.config.*` listed in `inspect.designFiles`. Never overwrite existing brand styles blindly.

2. **Preserve existing brand constraints**  
   If `BRIEF.json` sets `existingBrand.preserveColors: true` or `preserveFonts: true`, keep those values verbatim and set matching `brandPreservation.colorsPreserved` / `fontsPreserved` flags. Record inspected files in `brandPreservation.existingStyleFiles[]`.

3. **Consult local recommendations**  
   Run `design recommend --root <project-path>` (adding `--budget low` when performance-constrained). Record selected `catalogIds` (`typography`, `layout`, `palette`, `motion`) so decisions stay traceable. If Python is unavailable, note it honestly and derive tokens from `BRIEF.json`, `REFERENCES.json`, and existing styles.

4. **Link decisions to references & mark assumptions**  
   Read [references/tokens.md](./references/tokens.md) for the exact `DESIGN_SYSTEM.json` v1 schema, reference-linkage rules, motion honesty rules, and contrast guidelines.
   - Keep `observedTraits[]` separate from `inferredChoices[]` on every decision.
   - Set `motion.timingSource` to `"inferred-default"` when references are static PNGs or unavailable clips (only `"observed-video"` is allowed when `REFERENCES.json` has a `video` inspected via `video-frames`).
   - Record page-specific tweaks in `pageOverrides[]` rather than duplicating the whole system.

5. **Save, inspect contrast, and export CSS**  
   - Run `system update --root <project-path> --file <tmp-system.json>`.
   - Review `contrast` ratios (fix any `FAIL` `<4.5:1` pairs on normal text/buttons before confirming) and `warnings` (`missing_asset`, `pending_conflict`, `brand_mismatch`).
   - Export custom properties with `system css --root <project-path> --out <path>/tokens.css` (without clobbering existing stylesheets).

6. **Hand off cleanly**  
   Report status (`draft` vs. `confirmed`), catalog & reference IDs used, contrast results, missing assets, and the generated CSS path.

## Token Discipline

- Open [references/tokens.md](./references/tokens.md) only when authoring or revising `DESIGN_SYSTEM.json`.
- Keep decisions concise and cite exact `referenceIds[]`.
