# Feedback Refinement Workflow

Persist developer feedback across sessions inside the existing `.designforge/` records (`BRIEF.json`, `REFERENCES.json`, `DESIGN_SYSTEM.json`, `ASSETS.json`, `STATE.json`). Never claim global model learning; every refinement applies only to the current project's saved records.

## Step-by-Step Refinement Loop

1. **Record the feedback and its source**  
   Save the exact developer request in `STATE.json` (new decision entry or active phase note) and, if it introduces a new visual or motion constraint, append it to `BRIEF.json` or `REFERENCES.json` (`sourceType: "description"`, `inspectionMethod: "user-notes"`).

2. **Identify affected sections and decisions**  
   Map the request strictly to the touched section(s) and decision IDs (`DESIGN_SYSTEM.json` `decisions[]`, `ASSETS.json` `assets[]`, or `REFERENCES.json` `governs[]`). Examples:
   - *"Make the hero image full bleed"* → update hero layout/crop decision & `ASSETS.json` framing; leave typography and footer untouched.
   - *"Slow down the text reveal"* → update motion duration decision (keep `timingSource: "inferred-default"` unless backed by inspected video frames).
   - *"Remove repetitive hover effects"* → remove unnecessary hover rules in target component/CSS and record the override decision in `DESIGN_SYSTEM.json`.

3. **Preserve approved decisions**  
   Do not modify locked brand colors, locked fonts, unrelated sections, or previously passed decisions without explicit developer instruction.

4. **Record why changes were made**  
   Append a concise `rationale` linking the feedback quote to the updated token, layout, or motion value. Keep unresolved questions, missing assets, and conflicts explicit.

5. **Re-render and verify changed states**  
   Run the relevant browser check (`verify browser` or `verify-motion.mjs`) and inspect updated desktop, mobile, and affected interaction screenshots. Report traceability, functional verification, and human visual review **separately**. Keep unsupported visual or timing claims `UNVERIFIED`.
