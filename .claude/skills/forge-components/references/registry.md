# Component Registry & Licensing Reference

Load this file when selecting external UI components or verifying installation and attribution rules.

## Verified Libraries vs. Source Pointers

| Source | Typical Install Path | License / Attribution | Status in Registry |
| --- | --- | --- | --- |
| **DESIGNFORGE Original CSS/HTML** | Zero-dependency inline pattern | Project-owned (MIT-compatible) | `verified_component` |
| **shadcn/ui** | `npx shadcn@latest add <name>` | MIT (editable copied source) | `verified_component` (`button`, `card`) |
| **Radix Primitives** | `npm install @radix-ui/react-*` | MIT | `verified_component` (`navigation-menu`, `dialog`) |
| **Motion** | `npm install motion` (`motion/react`) | MIT (core `motion` package) | `verified_component` (`AnimatePresence` + `MotionConfig`) |
| **React Bits** | `npx shadcn@latest add @react-bits/<Name>-TS-Tailwind` | MIT + Commons Clause on free source; verify item; no redistribution as a library | `verified_component` (`SplitText`, `BlurText`, `AnimatedContent`) + `source_pointer` (WebGL backgrounds) |
| **Skiper UI** | `npx shadcn add @skiper-ui/<id>` | Free tier **requires attribution**; Pro requires paid license (no attribution) | `verified_component` (`skiper40`, `skiper16`, `skiper48`) + `source_pointer` (collection) |
| **Vengeance UI** | `npx shadcn@latest add @vengeanceui/<name>` (registry alias required) | Public repo lists MIT; confirm exact hosted item repo/URL & license (`rivonix/VengenceUI` vs `Ashutoshxx7/VengeanceUI` mismatch) | `source_pointer` |
| **Animmaster Lib** | One-time paid pack copy-paste (HTML/CSS/JS) | Commercial paid license; no redistribution | `source_pointer` (never install without entitlement) |

## Selection Checklist Before Installing

1. **Framework match:** Never pull React/Next.js components into plain HTML or incompatible stacks.
2. **Existing dependencies:** Prefer components whose `existingDepMatches` overlap `inspect.installedDependencies`.
3. **Budget gate:** Under `performanceBudget: "low"`, defer `requiresGpu: true` / `performanceCost: "high"` items and use the free/original `fallback`.
4. **Entitlement gate:** Never install `accessTier: "paid"` when `allowPaid` is `false`. For `mixed`, confirm whether the specific item is free (with attribution) or Pro.
5. **Token adaptation:** Replace default Tailwind/library colors, radii, fonts, and easing with `--df-*` tokens from `DESIGN_SYSTEM.json`.
6. **Accessibility check:** Keyboard traversal, `aria-current` / `aria-label`, Escape dismissal on dialogs/drawers, visible focus ring, `>=44px` tap targets, and touch alternative for hover effects.
