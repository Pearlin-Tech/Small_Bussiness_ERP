# Visual Asset Schema & Provenance Reference

Load this file when creating or updating `.designforge/ASSETS.json` (`schemaVersion: 1`).

## Optional Top-Level Art Direction (`artDirection`)

Include before generating or commissioning imagery to keep every asset cohesive:

- `summary`: one-sentence visual direction tied to `BRIEF.json` and `REFERENCES.json`.
- `mood`: tonal keywords (e.g. `"quiet coastal daylight, linen, architectural stillness"`).
- `avoid[]`: explicit anti-patterns (e.g. `["fake property photos", "embedded text", "neon glow"]`).
- `providerStrategy`: provider-independent plan (e.g. `"optional nano-banana for abstract studies; real photography required for rooms; manual prompt fallback"`).

## Required & Optional Fields (`assets[]`)

Unknown keys are rejected on every object. Preserve `schemaVersion` and `createdAt` on updates; `updatedAt` must be ISO-8601 and never move backward.

Required:
- `id`: unique non-empty string (e.g. `asset-hero`).
- `slot`: page/section placement ID (e.g. `hero-visual`).
- `purpose`: why this visual exists (e.g. establish calm editorial mood).
- `subject`, `composition`, `lighting`: concrete art-direction guidance aligned with `DESIGN_SYSTEM.json` palette.
- `aspectRatio`: e.g. `"16:10"`, `"4:3"`, `"1:1"`.
- `crop`: focal-point rule (e.g. `"object-fit: cover; object-position: center"`).
- `placement`: where it renders (e.g. `"index.html hero right column"`).
- `altText`: concise descriptive text alternative.
- `status`: `"existing"` | `"licensed-stock"` | `"ai-generated"` | `"missing"`.
- `sourceType`: `"user-supplied"` | `"stock"` | `"ai-generated"` | `"pending"`.
- `locator`: file path/URL or `null`.
- `license`, `attributionNote`, `provenance`: non-empty strings.
- `prompt`: ready-to-use image-generation or photography brief prompt (string or `null`).
- `depictsRealSubject`: boolean.
- `referenceIds[]`: linked IDs from `.designforge/REFERENCES.json`.

Optional art-direction extensions (strictly validated when present):
- `visualConcept`: concept tying the visual to project type and narrative.
- `framing`: focal geometry / negative-space instruction.
- `materials`: tactile surfaces and textures (e.g. `"limestone, raw linen, matte glass"`).
- `colorPalette[]`: palette hex codes or color notes aligned with `DESIGN_SYSTEM.json`.
- `responsiveCrop`: viewport-specific crop rules (e.g. `"desktop 16:9 center; mobile 4:3 upper third"`).
- `provider`: generation/source provider (e.g. `"nano-banana"`, `"manual"`, `"stock"`, `"photography"`).

## Enforced Honesty Invariants

| `status` | `locator` | `prompt` | `sourceType` | `depictsRealSubject` |
| --- | --- | --- | --- | --- |
| `missing` | Must be `null` | **Required** (ready-to-use prompt) | Any valid (typically `"pending"`) | `true` or `false` |
| `ai-generated` | **Required** | **Required** | Must be `"ai-generated"` | **Must be `false`** |
| `existing` | **Required** | Optional (`null` allowed) | Any valid (typically `"user-supplied"`) | `true` or `false` |
| `licensed-stock` | **Required** | Optional (`null` allowed) | Any valid (typically `"stock"`) | `true` or `false` |
