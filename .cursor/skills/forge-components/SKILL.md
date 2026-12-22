---
name: forge-components
description: >-
  Select, evaluate, and adapt compatible UI components from existing project
  code or the curated local registry (shadcn/ui, Radix, React Bits, Skiper UI,
  Vengeance UI, original CSS/HTML patterns) using BRIEF.json, REFERENCES.json,
  and DESIGN_SYSTEM.json. Use when picking or integrating buttons, cards,
  galleries, navigation drawers, or animated UI blocks.
license: MIT
metadata:
  version: "0.1.0"
---

# DESIGNFORGE — Component Integration (`forge-components`)

Choose the simplest compatible, properly licensed component for each UI need and adapt it strictly to the project's `--df-*` design tokens.

## CLI Command

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> components select --root <project-path> [--category <cat>] [--query <text>] [--limit 2] [--budget <low|standard>] [--allow-paid]
```

Categories: `animated-headline`, `scroll-reveal`, `button-hover-press`, `navigation-transition`, `card-gallery`, `page-transition`.

## Workflow

1. **Read project context first**  
   Run `inspect --root <project-path>` and review `installedDependencies`, `framework`, `BRIEF.json`, `REFERENCES.json`, and `DESIGN_SYSTEM.json`. Always check whether an existing project component already solves the need before adding a dependency.

2. **Query the local registry**  
   Run `components select --root <project-path>` (add `--budget low` for mobile/perf-sensitive sites). Read [references/registry.md](./references/registry.md) for license tiers, `verified_component` vs. `source_pointer` rules, and install paths.

3. **Respect compatibility, budget, and licensing**  
   - Prefer `reusesExistingDep: true` or zero-dependency original CSS/HTML patterns when suitable.
   - Check `entryType`: `verified_component` has a documented install command/URL; `source_pointer` requires verifying the exact item page, license, and dependencies before use.
   - **Never** install paid components (`accessTier: "paid"`) without established developer entitlement — use the returned free/original `fallback`. Never ask for license keys in chat.
   - Respect `existingBrand` overrides: replace library defaults with `--df-*` tokens.

4. **Install or implement cleanly**  
   When authorized by the task and compatible with the project stack, use the source's documented CLI (`npx shadcn@latest add ...`, `npm install ...`) or write the original accessible HTML/CSS/JS pattern. Ensure keyboard navigation, visible `:focus-visible` states, `>=44px` tap targets, and touch alternatives.

5. **Record decisions**  
   Document selected component IDs, why each effect fits the project type and brief, linked `referenceIds[]`, added dependencies, license/attribution notes (including React Bits, Skiper UI, Vengeance UI, Animmaster compatibility checks), and any deferred/fallback choices in `.designforge/STATE.json` or the final report. Avoid adding effects solely because they are available.

## Token Discipline

- Open [references/registry.md](./references/registry.md) only when evaluating external installs or attribution requirements.
- Reuse `components select` output directly rather than scanning third-party docs repeatedly.
