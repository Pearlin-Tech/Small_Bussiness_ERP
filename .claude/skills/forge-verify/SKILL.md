---
name: forge-verify
description: >-
  Run real headless browser verification (desktop, tablet, mobile screenshots,
  overflow, typography, image loading, interactions, scroll/reduced motion),
  reference-fidelity comparison, and Lighthouse checks with honest PASS, FAIL,
  or UNVERIFIED evidence. Use when verifying built websites before completion.
license: MIT
metadata:
  version: "0.1.0"
---

# DESIGNFORGE — Browser Verification & Reference Fidelity (`forge-verify`)

Verify rendered output with real browser tooling, compare assigned reference aspects without inventing evidence, and capture Lighthouse + payload measurements honestly.

## CLI Commands

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> verify browser --root <project-path> [--entry index.html] [--out-dir <shots-dir>] [--chrome <path>] [--skip-browser]
node <cli> reference compare --root <project-path> [--verify-report <report.json>]
node <cli> verify lighthouse --root <project-path> [--entry index.html] [--out <lh.json>] [--baseline <prev.json>] [--chrome <path>]
node <cli> metrics summary --root <project-path>
```

## Workflow

1. **Run real browser verification**  
   Execute `verify browser --root <project-path> --out-dir <shots-dir>` (or use host browser DevTools tools when available). Read [references/checklist.md](./references/checklist.md) for the viewport matrix and interaction checklist.
   - Check desktop (`1440x900`), tablet (`768x1024`), and mobile (`390x844`).
   - Open captured PNG screenshots with the host image-reading tool and run the visual critique pass in [references/visual-critique.md](./references/visual-critique.md) (evaluating distinctiveness, hierarchy, composition, typography/line breaks, image crop drift, and customer-copy purity). Fix top defects and re-capture screenshots.
   - Verify loaded images (`naturalWidth > 0`), aspect drift, overflow, broken anchors, dialogs/filters/motion toggles, scroll-reveal visibility, and `prefers-reduced-motion: reduce`.
   - If Chrome/CDP is unavailable or blocked, mark live visual checks `UNVERIFIED` with the exact reason — never fake `PASS`.

2. **Compare against developer references**  
   Run `reference compare --root <project-path>` (passing `--verify-report <report.json>` when available). Compare **only** the aspects assigned in `REFERENCES.json` `governs[]`.
   - Report matches, differences, why each matters, suggested corrections, and evidence.
   - Keep `unavailable` URLs and static-screenshot motion timing strictly `UNVERIFIED`.

3. **Measure Lighthouse & payload**  
   Run `verify lighthouse --root <project-path>` against the local preview. Record real scores when Lighthouse is installed; otherwise report `status: "UNVERIFIED"` alongside measured disk payload bytes (HTML/CSS/JS/images/fonts). Compare against `--baseline` for before/after improvements.

4. **Record efficiency honestly**  
   Run `metrics summary --root <project-path>` to track `.designforge/` state footprint. Record host token/duration telemetry only when exposed by the host runtime.

## Token Discipline

- Open [references/checklist.md](./references/checklist.md) only when executing verification checks.
- Inspect screenshots at low resolution first, zooming in only when checking a specific visual defect.