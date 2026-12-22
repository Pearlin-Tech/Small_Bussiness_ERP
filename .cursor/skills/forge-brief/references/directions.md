# Vision Briefing & Direction Reference

Load this file when offering design directions or writing `.designforge/BRIEF.json` (`schemaVersion: 1`).

## Plain-Language Direction Options

When no firm visual direction is specified, offer **2–3 genuinely distinct** options (not minor color swaps). For each option describe:

- **Name & summary** — grounded in the subject matter (not generic buzzwords).
- **Layout** — hero shape, navigation style, section rhythm.
- **Typography** — display/body pairing character (1–2 families max).
- **Palette** — ground, ink, and accent mood (preserve existing brand colors when locked).
- **Motion** — restrained vs. expressive feel, honoring reduced motion.
- **Trade-off** — honest limitation (e.g., needs real photography, less suited to dense tables).

Use `design recommend` output as traceable starting candidates (`typography`, `layouts`, `palettes`, `motion`), not final decisions. Reject generic candidates when `existingBrand.preserveColors` or `preserveFonts` is `true`.

## `BRIEF.json` Schema (`schemaVersion: 1`)

Unknown keys are rejected on every object. Preserve `schemaVersion` and `createdAt` on updates; `updatedAt` must be ISO-8601 and never move backward.

```json
{
  "schemaVersion": 1,
  "status": "draft",
  "project": {
    "goal": "Launch a booking-focused site for a boutique coastal hotel",
    "audience": "Weekend travelers booking from mobile and desktop",
    "primaryAction": "Check room availability and start a direct reservation",
    "constraints": ["Fast mobile load", "No fabricated reviews"],
    "existingBrand": {
      "preserveColors": false,
      "preserveFonts": false,
      "notes": "No prior CSS tokens"
    }
  },
  "scope": {
    "mode": "phased",
    "pages": ["home", "rooms", "contact"]
  },
  "voiceAndTone": ["warm", "grounded", "concise"],
  "motionPreference": "subtle",
  "densityPreference": "spacious",
  "directionsOffered": [
    {
      "id": "dir-editorial",
      "name": "Coastal Editorial",
      "summary": "Calm, image-led hospitality layout with serif display headings",
      "layout": "Sticky single-row nav, asymmetric hero, open room strips",
      "typography": "High-contrast serif display + humanist sans body",
      "palette": "Warm limestone ground, deep slate ink, sea-slate accent",
      "motion": "Subtle fade reveal; instant under reduced motion",
      "tradeoffs": "Needs authentic high-resolution photography"
    }
  ],
  "chosenDirection": null,
  "references": [
    { "id": "ref-header", "governs": ["navigation", "spacing"] }
  ],
  "missingAssets": [
    {
      "id": "asset-rooms",
      "item": "High-resolution photos for 3 room types",
      "impact": "Blocks final hero and gallery visual verification",
      "blocking": true
    }
  ],
  "assumptions": [
    {
      "id": "a1",
      "statement": "Booking CTA links to an external reservation engine until confirmed",
      "revisable": true
    }
  ],
  "decisions": [
    {
      "id": "d1",
      "question": "Which primary action should lead the hero?",
      "answer": "Check room availability",
      "source": "user",
      "recordedAt": "2026-12-19T16:45:00.000Z"
    }
  ],
  "createdAt": "2026-12-19T16:45:00.000Z",
  "updatedAt": "2026-12-19T16:45:00.000Z"
}
```

## Valid Enums & Rules

- `status`: `"draft"` | `"confirmed"` (confirmed requires non-null `audience`, `primaryAction`, and `chosenDirection`).
- `scope.mode`: `"direct"` | `"compact"` | `"phased"`.
- `motionPreference`: `"none"` | `"subtle"` | `"standard"` | `"expressive"` | `"unspecified"`.
- `densityPreference`: `"spacious"` | `"standard"` | `"dense"` | `"unspecified"`.
- `chosenDirection`: `null`, or `{ id, summary, rationale, selectedBy }`:
  - `id`: `null` or an existing ID from `directionsOffered`.
  - `selectedBy`: `"user"` | `"existing-brand"` | `"default-assumption"`.
- `decisions[].source`: `"user"` | `"codebase"` | `"assumption"`.
- `references[].governs`: non-empty unique subset of `layout`, `navigation`, `typography`, `spacing`, `color`, `motion`, `copy`, `interaction`, `components`, `overall`.

## Cross-File Order With `REFERENCES.json`

1. If references are supplied, save `.designforge/REFERENCES.json` **first** via `forge-reference`.
2. Copy the exact `id` and `governs[]` array for each linked reference into `BRIEF.json`.
3. `draft` briefs allow unresolved IDs, missing `REFERENCES.json`, `governs_mismatch`, or `pending_conflict` with warnings.
4. `confirmed` briefs reject any cross-file mismatch or pending conflict until resolved.
5. Do not overwrite a corrupt `BRIEF.json` — report the validation error to the developer.
