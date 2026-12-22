# DESIGNFORGE Verification & Completion Gate

Load this reference before reporting a task done or transitioning a phase to `completed`.

## Verification Order (Fast Before Slow)

Run only checks that apply to the changed scope and are available in the project:

1. **Automated code checks** (from `inspect` `scripts`): `typecheck`, `lint`, `build`, `test`.
2. **Static structure & content sanity**:
   - Semantic HTML landmarks, heading hierarchy, labels/alt text, working internal links.
   - No accidental placeholder text, broken asset paths, or leftover debug code.
3. **Visual & responsive checks** (for UI changes when browser tools are available):
   - Inspect both desktop (e.g. ~1440px) and mobile (e.g. ~390px) output.
   - Check overflow/clipping, spacing rhythm, text readability, contrast, and key interactive states.
4. **Freshness check**:
   - Any check run *before* a subsequent edit affecting that area is stale and must be rerun.

Never claim a visual, runtime, or browser check ran without actually viewing the output.

## Criterion Status Rules

| Status | Meaning | Required Evidence | Allowed in `completed` Phase? |
| --- | --- | --- | --- |
| `PASS` | Executed after final edits and met the criterion. | Concrete command output, test summary, or visual observation. | Yes |
| `FAIL` | Executed and did not meet the criterion. | Error summary or observed defect. | No |
| `PENDING` | Not yet run. | Optional. | No |
| `UNVERIFIED` | Cannot be run in this environment (e.g. no browser tool). | Specific reason explaining why. | No |

If a phase still has any `FAIL`, `PENDING`, or `UNVERIFIED` criterion:
- Do **not** mark the phase `completed`.
- Keep it `in_progress` (if actionable) or `blocked` (if waiting on an external tool/decision).
- Record any `UNVERIFIED` check in `outstandingChecks` with its reason and `phaseId`.

A `completed` phase must also have **at least one** acceptance criterion.

## Bounded Repair Loop

- Allow up to **3 repair rounds** for a failing check.
- Never repeat the exact same failing command without changing the code, inputs, or diagnosis first.
- If still failing after 3 rounds, stop, record the failure honestly (`FAIL` with evidence), set the phase to `blocked`, and report the blocker clearly.

## Final Report Format

Keep reports concise and factual:

- **Mode:** `direct` | `compact` | `phased` (plus active/completed phase IDs if phased)
- **Changes:** bullet list of files created or edited
- **Verification:** each check with `PASS`, `FAIL`, or `UNVERIFIED` and concrete evidence/reason
- **Remaining / Unverified:** open items or blockers (or "None")
- **Next action:** single clear next step (for phased/resumable work)
