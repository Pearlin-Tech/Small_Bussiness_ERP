# Reference Extraction & Schema Reference

Load this file when analyzing supplied references or writing `.designforge/REFERENCES.json` (`schemaVersion: 1`).

## Observation Aspect Checklist

Inspect only aspects relevant to `governs[]` and visible with the available tool:

- **navigation** — single-row vs. stacked, sticky behavior (only if stated/observed), link count, primary CTA placement.
- **layout** — hero composition, column grid, section rhythm, visual anchor, image-to-text balance.
- **typography** — serif vs. sans character, apparent scale contrast, weight rhythm, alignment (exact font family names are usually **assumptions** from a PNG).
- **spacing** — relative breathing room (tight / balanced / airy), gutter estimates marked `medium`/`low` confidence unless measured.
- **color** — background/surface/ink/accent roles, light vs. dark polarity, rough hex estimates clearly flagged if eyeballed.
- **photography** — subject type, framing, crop ratio, authentic vs. abstract/editorial imagery.
- **art-direction** — lighting mood, texture, negative space, visual cohesion across hero and cards.
- **scroll** — scroll progress indicators, reveal cadence, sticky/parallax behavior (**only** if observed via video/live browser or user notes).
- **motion** — text arrival, easing feel, container transitions (**only** from video frames, live playback, or explicit user notes; mark `unavailable[]` for static images).
- **interaction** — hover, focus, drawer, card filter, or modal behavior (only if observed or supplied).
- **responsive** — tablet/mobile breakpoints, column stacking, nav collapse (mark `unavailable[]` if only desktop shown).
- **reduced-motion** — fallback behavior under `prefers-reduced-motion: reduce`.
- **copy** — tone, headline length, content density, CTA phrasing style.
- **components** — cards, tables, forms, badges, tabs.
- **overall** — high-level mood or visual polarity.

## Source Type ↔ Inspection Method Compatibility

The CLI enforces these exact rules:

| `sourceType` | Allowed `inspectionMethod` |
| --- | --- |
| `screenshot` | `image-read`, `user-notes`, `none` |
| `url` | `browser`, `image-read`, `user-notes`, `none` |
| `video` | `video-frames`, `user-notes`, `none` |
| `description` | `user-notes`, `none` |

## Honesty Rules (`accessStatus`)

| `accessStatus` | `inspectionMethod` | `observations[]` | `unavailable[]` |
| --- | --- | --- | --- |
| `unavailable` | Must be `"none"` | Must be empty `[]` | Must have ≥1 reason |
| `partial` | Cannot be `"none"` | Must have ≥1 entry | Must have ≥1 reason |
| `inspected` | Cannot be `"none"` | Must have ≥1 entry | Optional (still list unseen motion/states!) |

## `REFERENCES.json` Schema (`schemaVersion: 1`)

Unknown keys are rejected on every object. Preserve `schemaVersion` and `createdAt` on updates; `updatedAt` must be ISO-8601 and never move backward.

```json
{
  "schemaVersion": 1,
  "references": [
    {
      "id": "ref-header",
      "sourceType": "screenshot",
      "locator": "references/header-desktop.png",
      "governs": ["navigation", "spacing"],
      "accessStatus": "inspected",
      "inspectionMethod": "image-read",
      "attribution": {
        "title": "Coastal editorial header mockup",
        "creator": null,
        "sourceUrl": null,
        "usageNote": "User-supplied layout reference; extract principles only, do not copy brand marks"
      },
      "observations": [
        {
          "aspect": "navigation",
          "detail": "Single-row header: brand left, 4 centered links, 1 CTA button right",
          "confidence": "high"
        }
      ],
      "assumptions": [
        "Font family cannot be verified from a static PNG"
      ],
      "unavailable": [
        "Mobile layout and menu behavior (desktop image only)",
        "Hover and scroll animation timing (static image)"
      ],
      "recordedAt": "2026-12-19T16:40:00.000Z"
    }
  ],
  "conflicts": [],
  "createdAt": "2026-12-19T16:40:00.000Z",
  "updatedAt": "2026-12-19T16:40:00.000Z"
}
```

## Conflict Entry Rules

- `id`: unique non-empty string.
- `aspect`: valid aspect from the checklist above.
- `referenceIds`: ≥2 distinct IDs existing in `references[]`.
- `resolvedBy`: `"pending"` (resolution may be `""`) or `"user"` (resolution must be a non-empty string).

## Cross-File Sync With `BRIEF.json`

- Use stable reference IDs (`ref-*`) and matching `governs[]` lists in both files.
- `reference update` warns if a `draft` brief disagrees, and **rejects** updates that break a `confirmed` brief (deleted ID, changed `governs[]`, or new `pending` conflict affecting a brief-referenced ID).
- Do not overwrite a corrupt `REFERENCES.json` — report the validation error to the developer.
