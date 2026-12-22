# DESIGNFORGE Workflow & State Reference

Load this reference when choosing `compact` vs `phased` planning, creating or updating `.designforge/STATE.json`, or resuming a saved plan.

## Planning Mode Selection

| Mode | When to Use | State File |
| --- | --- | --- |
| `direct` | Isolated, low-risk edit (spacing tweak, copy fix, single CSS/HTML/component change). | Do not create `.designforge/STATE.json`. |
| `compact` | Short task with 2–4 dependent steps doable in one session. | Optional; keep checklist inline unless work must survive a session reset. |
| `phased` | New site, multi-page feature, major redesign, or multi-session project. | Required: initialize and maintain `.designforge/STATE.json`. |

If unsure between two modes, pick the lighter one unless cross-session resumption or risk justifies phasing.

## Resuming a Saved Plan (Fresh Session)

1. Run `node <cli> inspect --root <project-path>` to confirm project facts and the validity of `state`, `brief`, `references`, `designSystem`, and `assets`.
2. Load only the records that exist:
   - `state get --root <project-path>` — `activePhase`, `phases`, `decisions`, and `outstandingChecks`.
   - `brief get --root <project-path>` — goal, constraints, `chosenDirection`, `missingAssets`, and cross-file warnings.
   - `reference get --root <project-path>` — attributed observations, `assumptions`, `unavailable`, and `conflicts`.
   - `system get --root <project-path>` — semantic tokens, `catalogIds`, `brandPreservation`, `contrast`, and `pageOverrides`.
   - `assets get --root <project-path>` — planned/generated/missing imagery, crops, alt text, rights, and prompts.
3. Inspect only the files listed in the active phase's `scope` to confirm they still match the recorded state. Do not re-scan the whole repository.
4. Check status before acting:
   - If `references`, `brief`, or `designSystem` warnings report unresolved IDs, `governs_mismatch`, `brand_mismatch`, or `pending_conflict`, resolve them before starting implementation.
   - If `activePhase` is `in_progress`, continue executing its remaining acceptance criteria.
   - If `activePhase` is `blocked`, address the blocker or ask the user for the missing input.
   - If `activePhase` is `null`, choose the next `pending` phase, move it to `in_progress`, and set `activePhase` to its ID.
   - If a later edit invalidates a `completed` phase's scope, reopen it (`completed` → `in_progress`) and re-verify.

## Recommended Artifact Sequence (Phased Work)

1. `.designforge/REFERENCES.json` (via `forge-reference`) — when references are supplied.
2. `.designforge/BRIEF.json` (via `forge-brief`) — links `references[].id` and matching `governs[]`. Drafts may precede references with warnings; `confirmed` briefs enforce exact cross-file consistency.
3. `design recommend --root <project-path>` — reads `BRIEF.json`, `REFERENCES.json`, and detected framework to suggest original catalog candidates (optional Python 3.10+ bridge).
4. `.designforge/DESIGN_SYSTEM.json` (via `forge-system`) — semantic tokens, reference-linked decisions, brand preservation, contrast checks, and CSS export (`system css --out`).
5. `components select --root <project-path>` (via `forge-components` / `forge-motion`) — selects compatible components and motion fallbacks tied to reference IDs and project dependencies (optional Python 3.10+ bridge).
6. `.designforge/STATE.json` — records the chosen direction, ordered phases, acceptance criteria, and honest verification evidence.

If `design recommend` fails because Python is unavailable, report that clearly and continue using `BRIEF.json` and `REFERENCES.json` directly.

## State Schema (`schemaVersion: 1`)

The CLI rejects unknown keys on every object. Keep entries concise.

```json
{
  "schemaVersion": 1,
  "project": {
    "name": "my-site",
    "framework": "html",
    "packageManager": null,
    "summary": "Responsive portfolio site"
  },
  "mode": "phased",
  "activePhase": "p1-layout",
  "phases": [
    {
      "id": "p1-layout",
      "title": "Structure and responsive layout",
      "scope": ["index.html", "styles.css"],
      "status": "in_progress",
      "acceptanceCriteria": [
        {
          "id": "c1",
          "description": "Semantic HTML structure with header, main, and footer",
          "status": "PENDING"
        },
        {
          "id": "c2",
          "description": "Desktop and mobile layouts have no horizontal overflow",
          "status": "UNVERIFIED",
          "evidence": "Browser tool unavailable in current environment"
        }
      ],
      "evidence": []
    }
  ],
  "decisions": [
    {
      "id": "d1",
      "summary": "Use plain HTML and CSS with CSS custom properties",
      "reason": "Matches existing zero-dependency project",
      "recordedAt": "2026-01-01T00:00:00.000Z"
    }
  ],
  "outstandingChecks": [
    {
      "id": "k1",
      "description": "Desktop and mobile visual inspection",
      "reason": "Browser tool unavailable in current environment",
      "phaseId": "p1-layout"
    }
  ],
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

## Valid Lifecycle & Transition Rules

- **New phases** added during `state update` must start with status `pending` or `in_progress` (never `completed` or `blocked`).
- **Allowed status transitions** (same-status updates are allowed):
  - `pending` → `in_progress` | `blocked`
  - `in_progress` → `pending` | `blocked` | `completed`
  - `blocked` → `pending` | `in_progress`
  - `completed` → `in_progress`
- **Completed phase requirements**:
  - Must have **at least 1** acceptance criterion.
  - **Every** criterion must have status `PASS` with non-empty `evidence`.
  - `FAIL`, `PENDING`, and `UNVERIFIED` are rejected on `completed` phases.
- **Unverified checks**:
  - Allowed only on non-completed phases (`pending`, `in_progress`, `blocked`).
  - Must include a non-empty `evidence` string explaining why it could not be verified.
  - Also record it in `outstandingChecks` so a fresh session immediately sees what remains.
- **Timestamps & IDs**:
  - `schemaVersion` and `createdAt` cannot change on update.
  - `updatedAt` must be an ISO-8601 timestamp and cannot move backward.
  - IDs must be unique within `phases`, `decisions`, `outstandingChecks`, and within each phase's `acceptanceCriteria`.
  - `activePhase` and `outstandingChecks[].phaseId` (when set) must match an existing phase ID.

## Safe Update Recipe

1. Run `node <cli> state get --root <project-path>` and write the JSON to a temporary file outside `.designforge/`.
2. Modify only the needed fields and set `updatedAt` to the current ISO-8601 timestamp.
3. Run `node <cli> state update --root <project-path> --file <tmp-file>`.
4. If the command exits nonzero, read stderr, fix the validation/transition issue (never bypass by editing `.designforge/STATE.json` directly), and retry. The previous saved state remains unchanged on any error.
5. Delete `<tmp-file>` after the update succeeds.

If `state get` reports that existing `.designforge/STATE.json` is corrupt, do **not** overwrite it with `init` or `state update`. Report the validation error to the user and ask how to recover.
