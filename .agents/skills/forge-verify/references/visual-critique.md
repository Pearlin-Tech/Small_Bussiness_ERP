# Visual Critique Loop

Load this file after `verify browser` captures desktop (`1440x900`) and mobile (`390x844`) PNG screenshots.

## Inspect Screenshots Like an Art Director

Open both desktop and mobile PNGs with the host image-reading tool and score each lens honestly:

1. **Identity & Distinctiveness:** Could this page belong to *any* template if the logo changed? If two examples share the same hero + 3-card skeleton, redesign the composition.
2. **Hierarchy & Focal Point:** Is there one unmistakable primary focal point above the fold? Are eyebrow, display title, body, and CTA clearly separated in scale and weight?
3. **Composition & Whitespace:** Check visual balance, alignment to an underlying grid, edge breathing room, and section-to-section rhythm (avoid boxed-card fatigue).
4. **Typography & Line Breaks:** Check headline rag, orphan words, mid-word wraps on mobile, contrast between display/body/mono roles, and comfortable line measure.
5. **Image Integration & Cropping:** Verify images feel integrated into the canvas (not pasted boxes), match their container ratio (`aspectDrift < 0.15`), and leave text legible.
6. **Copy Purity:** Flag any leaked internal framework terms (`ASSETS.json`, `depictsRealSubject`, `profile`, `schema`) on customer-facing surfaces.

## Critique → Repair → Re-verify

1. Optionally run `design audit --root <project-path>` for contextual source-level signals (`gradient`, `rainbow-palette`, `glass`, `grid`, `bento-grid`, `excessive-radius`, `decorative-symbols`, `marketing-cliche`, `fake-product-proof`, `pricing-template`, `purposeless-hover`). Treat every finding as a review prompt grounded in `BRIEF.json` and `REFERENCES.json`, never as a score.
2. List the **top 2–4 concrete visual defects** observed in the screenshots (cite viewport and exact element).
3. Apply targeted CSS/HTML/asset fixes preserving all functional requirements and accessibility rules.
4. Rerun `verify browser --out-dir <shots>`, reopen the updated PNGs, and record exact before/after changes plus any remaining weaknesses honestly.