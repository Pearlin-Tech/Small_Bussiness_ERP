---
name: forge-assets
description: >-
  Plan visual assets, art direction, crops, alt text, usage rights, and AI
  image-generation prompts saved in .designforge/ASSETS.json. Use when a site
  needs photography, editorial artwork, stock imagery, or asset provenance
  tracking.
license: MIT
metadata:
  version: "0.1.0"
---

# DESIGNFORGE — Visual Asset Planning (`forge-assets`)

Plan cohesive imagery aligned with the brief and references while keeping source, license, generation provenance, and honesty guarantees explicit.

## CLI Commands

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> assets get --root <project-path>
node <cli> assets update --root <project-path> --file <tmp-assets.json>
```

Keep `<tmp-assets.json>` outside `.designforge/` and delete it after success.

## Workflow

1. **Inspect existing assets and references**  
   Read `BRIEF.json` (`missingAssets`, tone, constraints), `REFERENCES.json` (`photography`, `art-direction`, `color`, `layout`), `DESIGN_SYSTEM.json` (palette, radii, card/hero ratios), and any existing project images.

2. **Write a structured art-direction brief before generating images**  
   Read [references/asset-schema.md](./references/asset-schema.md) for the exact `ASSETS.json` v1 schema and invariants. Define optional top-level `artDirection` (`summary`, `mood`, `avoid[]`, `providerStrategy`), then for each image slot specify:
   - `slot`, `purpose`, `subject`, `visualConcept`, `composition`, `framing`, `lighting`, `materials`, `colorPalette[]`
   - `aspectRatio`, `crop`, `responsiveCrop`, `placement`, `altText`
   - `status`, `sourceType`, `locator`, `license`, `attributionNote`, `prompt`, `provenance`, `provider`, `depictsRealSubject`, `referenceIds[]`

3. **Respect truthfulness & provider-independent generation**  
   - **Never** fabricate photographs of real products, real people, or real properties and present them as real (`ai-generated` requires `depictsRealSubject: false`!).
   - Use **AI-generated** visuals only for non-deceptive artwork, editorial studies, abstract compositions, or explicitly labeled concept visuals.
   - Use **licensed stock** only with verified license/attribution terms.
   - Keep generation **provider-independent**: record `provider` (e.g. `"nano-banana"` when authorized/available, `"manual"`, `"stock"`, or `"photography"`).
   - When an image-generation tool (including optional Nano Banana integration) is available and authorized, generate the image and save its exact path, prompt, provider, and provenance.
   - When generation is unavailable or real photography is required, set `status: "missing"`, `locator: null`, and include a complete ready-to-use `prompt` for manual generation or photography.

4. **Persist & hand off**  
   Run `assets update --root <project-path> --file <tmp-assets.json>`, check `warnings` (unresolved `referenceIds`), and reserve explicit `aspect-ratio` containers in CSS to prevent layout shift (CLS).

## Token Discipline

- Open [references/asset-schema.md](./references/asset-schema.md) only when creating or updating `ASSETS.json`.
