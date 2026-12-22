# Functional Code Review Rubric

Load this file when reviewing changed code in `forge-review`.

## Severity Levels

- `error`: breaks correctness, syntax, accessibility contract, or token resolution — must fix before `completed`.
- `warn`: risks bugs, jank, leaks, debug leftovers, or poor UX — fix when in scope or document honestly.
- `info`: maintainability suggestion (file size, inline styles, dependency audit).

## Review Checklist

1. **Correctness:** event handlers wired cleanly, form validation accurate, edge cases guarded (`null`/empty/invalid dates).
2. **Readability & duplication:** concise functions, no dead code, repeated constants/styles extracted to `--df-*` tokens.
3. **Component boundaries:** clean separation between structure (HTML), tokens (`tokens.css`), layout/skin (`styles.css`), and behavior (`script.js`).
4. **Types & error handling:** strict TypeScript where used, no swallowed exceptions, safe JSON parsing, clear user-facing errors.
5. **Dependencies:** prefer zero-dependency browser/CSS primitives when equivalent; never keep unused packages.
6. **Bounded repair rule:** at most 3 fix-and-retest iterations per failing issue before blocking and reporting.