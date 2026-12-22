---
name: forge-reference
description: >-
  Analyze user-supplied screenshots, URLs, videos, or descriptions using
  available host tools and persist attributed observations, assumptions,
  conflicts, and unknowns in .designforge/REFERENCES.json. Use whenever the
  developer supplies visual or motion references.
license: MIT
metadata:
  version: "0.1.0"
---

# DESIGNFORGE — Reference Intelligence (`forge-reference`)

Extract grounded design traits from user-supplied references while keeping observed facts, assumptions, attribution, and missing evidence strictly separated.

## CLI Commands

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> reference get --root <project-path>
node <cli> reference update --root <project-path> --file <tmp-references.json>
node <cli> reference discover --industry <text> [--audience <text>] [--style <text>] [--aspects <csv>] [--limit 4]
```

Keep `<tmp-references.json>` outside `.designforge/` and delete it after the update succeeds.

## Workflow

1. **Check existing records**  
   If `inspect` shows `references.exists` is `true`, read `.designforge/REFERENCES.json` with `reference get` first and preserve existing stable reference IDs.

2. **Inspect honestly with available host tools**  
   - **Screenshot / local image:** open with the host image-reading tool. Never claim animation timing, easing, scroll triggers, or unseen mobile/hover states from a still image.
   - **URL:** inspect only via permitted browser/fetch tools. If blocked, auth-gated, CAPTCHA-gated, or unreachable, set `accessStatus: "unavailable"`, `inspectionMethod: "none"`, `observations: []`, add the reason in `unavailable[]`, and ask for screenshots. Never guess page contents.
   - **Video / clip:** inspect only if the host supports video/frame reading. Without video tooling, record `accessStatus: "unavailable"` (or `"partial"` with `inspectionMethod: "user-notes"` only when the user describes it) and never invent timing or easing.
   - **Text description:** record `sourceType: "description"`, `inspectionMethod: "user-notes"`.

3. **Separate observations, assumptions, and gaps**  
   Read [references/extraction.md](./references/extraction.md) for the aspect checklist, source/method rules, conflict format, and exact `REFERENCES.json` v1 schema.

4. **Discover links honestly (when developer has no references yet)**  
   Run `reference discover --industry <text> --style <text> --aspects <csv>` to return curated category URLs from Awwwards, Godly, Land-book, Dribbble, Behance, or Mobbin with reasons, API/ToS limits, attribution rules, and manual fallback steps. Discovery links return `inspected: false` — never record observations until inspected via permitted browsing or user-supplied screenshots/clips.

5. **Record attribution, precedence & conflicts**  
   Every reference requires `attribution.usageNote` (e.g., extract layout principles only; do not copy third-party brand marks, photography, or proprietary code). Never scrape Dribbble, Behance, Awwwards, Godly, Land-book, or Mobbin in violation of platform terms. Apply the precedence order: explicit developer/brand locks (Tier 1) > supplied references (Tier 2) > existing project conventions (Tier 3) > discovered inspiration (Tier 4) > generic recommendations (Tier 5).

6. **Flag conflicts explicitly**  
   When two references govern the same aspect differently, never blend them silently. Add a `conflicts[]` entry with `resolvedBy: "pending"` and ask the developer which governs.

7. **Save via CLI & respect `BRIEF.json`**  
   - Run `reference update --root <project-path> --file <tmp-references.json>`.
   - If a `confirmed` `BRIEF.json` already links a reference ID, removing that ID, changing its `governs[]`, or introducing a `pending` conflict affecting it is rejected until the brief is revised or downgraded to `draft`.
   - Delete `<tmp-references.json>` after success.

## Token Discipline

- Open [references/extraction.md](./references/extraction.md) only when analyzing or writing `REFERENCES.json`.
- Record concise, testable observations rather than prose essays.
