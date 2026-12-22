# Browser Verification & Reference-Fidelity Checklist

Load this file when running `verify browser`, `reference compare`, or `verify lighthouse`.

## Viewport Matrix

| Viewport | Dimensions | Focus |
| --- | --- | --- |
| Desktop | `1440x900` | Layout balance, hero framing, typography scale, nav alignment, hover/focus |
| Tablet | `768x1024` | Grid collapse, header wrapping, modal padding, image crops |
| Mobile | `390x844` | Zero horizontal overflow, `>=40-44px` tap targets, readable body measure, dialog fit |

## Runtime Checks

1. Zero uncaught JS errors or `console.error` entries.
2. Zero horizontal overflow (`scrollWidth <= clientWidth + 1`).
3. Every `<img>` loads (`complete && naturalWidth > 0`) without excessive aspect-ratio distortion.
4. No broken internal `#anchor` links or missing local files.
5. Scroll reveals never leave visible sections trapped at `opacity: 0`.
6. Dialogs, filters, tabs, and motion toggles operate via click, touch, and keyboard (`Enter` / `Escape`).
7. Emulated `prefers-reduced-motion: reduce` collapses animations and smooth scrolling.

## Reference-Fidelity Status Rules

- Compare **only** aspects listed in `REFERENCES.json` `governs[]`.
- `unavailable` URL/video → `UNVERIFIED`.
- `screenshot` assigned to `motion` / `scroll` / `interaction` / `page-transition` → `UNVERIFIED` for timing.
- `video` without `inspectionMethod: "video-frames"` → `UNVERIFIED` for timing.

## Lighthouse & Payload Notes

- Always record `testedUrl`, browser/Node environment, and limitations.
- Flag large uncompressed images, missing font subsets, excessive JS bundles, layout shifts (CLS), and GPU-heavy effects.
- If `lighthouse` CLI is absent, report `status: "UNVERIFIED"` with real disk payload bytes instead of estimated scores.