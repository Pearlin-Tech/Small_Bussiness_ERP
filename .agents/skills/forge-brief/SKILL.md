---
name: forge-brief
description: >-
  Capture and persist a developer's website vision, brand constraints, selective
  clarifying answers, design directions, assumptions, and missing assets in
  .designforge/BRIEF.json. Use for new sites, redesigns, open visual briefs, or
  brief revisions.
license: MIT
metadata:
  version: "0.2.0"
---

# DESIGNFORGE — Vision Briefing (`forge-brief`)

Turn a rough idea, codebase facts, and analyzed references into a concise, revisable `.designforge/BRIEF.json` before design tokens or full page code are built.

## CLI Commands

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> inspect --root <project-path>
node <cli> brief get --root <project-path>
node <cli> brief update --root <project-path> --file <tmp-brief.json>
```

Keep `<tmp-brief.json>` outside `.designforge/` and delete it after the update succeeds.

## Workflow

1. **Inspect existing context first**  
   Run `inspect --root <project-path>`. If `brief.exists` is `true`, read it with `brief get`. If `references.exists` is `true`, read it with `reference get` (or run `forge-reference` first when the user supplied new screenshots, URLs, or videos). Never re-ask facts already present in the prompt or codebase.

2. **Skip interviewing for small edits**  
   For `direct` tasks (spacing, copy fix, minor bug), reuse existing brief decisions and stop here. Do not create `BRIEF.json` unless requested.

3. **Classify project type & ask only high-impact missing questions**  
   Infer business type, audience, primary action, and existing brand constraints from the request and project files (`inspect`, `design profile`) first. Skip every question already answered. When key choices are genuinely missing, ask **up to 5 high-impact questions** in one batch:
   - Offer **3 meaningful choices plus a custom answer** per question.
   - Allow **multiple selections** when compatible (e.g., key sections, proof points, visual qualities).
   - Use **native interactive controls** (e.g., host multiple-choice prompt tools) when available; otherwise present concise **numbered options**.
   - High-impact slots: (1) primary visitor action, (2) visual direction / tone, (3) existing assets vs. concept imagery, (4) motion & density preference (`none`/`subtle`/`standard`/`expressive`; `spacious`/`standard`/`dense`), (5) resolving any `pending` reference conflict.

   If the developer delegates the choice (*"you pick"* / *"proceed with a draft"*), choose the strongest fit for the brief, record it explicitly in `assumptions[]` (`"revisable": true`, `"source": "assumption"`), and keep `status: "draft"`.

4. **Research references when none are supplied**  
   If no screenshots, URLs, or videos are supplied, run `reference discover` for the project type and inspect permitted external examples using available browsing tools. Record actually inspected evidence (`accessStatus`, `inspectionMethod`, observations) and map selected traits to concrete sections. Keep uninspected links marked `inspected: false` and inaccessible pages marked `accessStatus: "unavailable"`.

5. **Offer 2–3 distinct creative directions & connect downstream**  
   When the direction materially affects the outcome, present **2–3 genuinely distinct options** — each specifying **image treatment, typography, palette, layout, and motion**. Read [references/creative-direction.md](./references/creative-direction.md) to avoid repetitive templates and keep internal jargon out of customer-facing copy. Read [references/directions.md](./references/directions.md) for the exact `BRIEF.json` v1 schema. Once selected, connect `chosenDirection` directly to `ASSETS.json` prompts, `DESIGN_SYSTEM.json` tokens, and scroll/text/hover choreography.

6. **Persist, validate, and handle direction pivots**  
   - Use `status: "draft"` while `audience`, `primaryAction`, `chosenDirection`, or reference links/conflicts are still open (warnings are allowed on drafts).
   - Use `status: "confirmed"` only when `goal`, `audience`, `primaryAction`, and `chosenDirection` are finalized **and** all linked `REFERENCES.json` IDs, `governs[]` arrays, and conflicts match cleanly.
   - When the user **changes direction after seeing a draft**, preserve `createdAt`, locked brand constraints, and approved sections; update `chosenDirection`, `updatedAt`, and only affected `ASSETS.json` / `DESIGN_SYSTEM.json` / motion choices, recording why in `decisions[]`.
   - Always keep `decisions[].source` accurate: `"user"`, `"codebase"`, or `"assumption"`.
   - Record missing photography, copy, or brand marks in `missingAssets[]` instead of fabricating them.

7. **Hand off clearly**  
   Return the CLI's human-readable `summary`, any `warnings`, open `missingAssets`, and the recommended next step (`design recommend` → phased plan in `STATE.json`).

## Token Discipline

- Open [references/directions.md](./references/directions.md) only when proposing directions or writing/updating `BRIEF.json`.
- Keep decisions and assumptions to one crisp sentence each.
