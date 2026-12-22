---
name: forge-review
description: >-
  Perform focused functional code review covering correctness, readability,
  duplication, component boundaries, types, error handling, maintainability,
  dependencies, and accessibility with a bounded repair loop. Use after
  implementing frontend code or before verification completion.
license: MIT
metadata:
  version: "0.1.0"
---

# DESIGNFORGE — Functional Code Review (`forge-review`)

Review implementation code concisely for real defects and maintainability issues, fix findings within a bounded loop, and rerun relevant tests.

## CLI Command

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> review code --root <project-path>
```

## Workflow

1. **Run automated static review**  
   Run `review code --root <project-path>`. It checks JS syntax (`node --check`), CSS brace balance, `transition: all`, undefined `--df-*` tokens, missing `prefers-reduced-motion`, duplicate HTML IDs, unlabeled `<dialog>` elements, button `type` attributes inside forms, leftover `console.log`, unsafe `eval`/`new Function`, oversized files, and dependency counts.

2. **Perform focused manual review**  
   Read [references/rubric.md](./references/rubric.md) and inspect the changed files for:
   - Logic correctness and edge cases
   - Readability, unnecessary duplication, and clean component boundaries
   - Type safety and error handling
   - Unnecessary runtime dependencies or unused code

3. **Apply bounded repairs (max 3 rounds)**  
   Fix `error` findings first, then meaningful `warn` findings that affect correctness, accessibility, or maintainability. Prefer concise edits that preserve behavior. After editing, rerun `review code` plus relevant project tests (`typecheck`, `test`, `build`).

4. **Record outcomes**  
   Report findings fixed, remaining `info`/`warn` items, and exact test results. If an error persists after 3 rounds, stop and mark the phase `blocked`.

## Token Discipline

- Review only changed or active-phase files plus `review code` output.
- Avoid speculative refactors unrelated to the task.