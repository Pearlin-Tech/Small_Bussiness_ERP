# Bizora — Motion System

Shared motion tokens live in `frontend/src/styles/tokens.css`. All animations favor GPU-composited `transform` and `opacity` and strictly respect `prefers-reduced-motion: reduce`.

## Timing Tokens

| Token | Duration | Usage |
| --- | --- | --- |
| `--sb-duration-fast` | `160ms` | Button press, hover tint, focus transitions |
| `--sb-duration-dropdown` | `180ms` | Menus, popovers, GlideSelect |
| `--sb-duration-page` | `180ms` | Dashboard module switch reveal |
| `--sb-duration-dialog` | `220ms` | Modal / bottom-sheet entrance |
| `--sb-duration-sidebar` | `240ms` | Sidebar collapse & mobile drawer slide |
| `--sb-duration-enter` | `420ms` | Section reveal (opacity + subtle `8px` rise) |
| `--sb-duration-kpi` | `460ms` | KPI numeric count transition (`AnimatedValue`) |
| `--sb-duration-chart` | `620ms` | Initial chart line draw / area fade |

## Easing Curves
- `--sb-ease-expo`: `cubic-bezier(0.16, 1, 0.3, 1)` — tactile UI entrances
- `--sb-ease-out`: `cubic-bezier(0.22, 1, 0.36, 1)` — restrained exits and reveals

## Touch & Accessibility Safeguards
- `@media (hover: none), (pointer: coarse)` disables decorative 3D tilts and card lift hovers on touch devices.
- `@media (prefers-reduced-motion: reduce)` forces instant transitions and full opacity (`opacity: 1; transform: none`).
- `@media (scripting: none)` ensures reveal blocks remain visible even if JS fails to initialize.
- Native scrolling is preserved everywhere (`scroll-padding-top: 84px` keeps anchor targets clear of sticky headers).
