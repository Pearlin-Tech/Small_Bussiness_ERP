"""Deterministic project-type profile classifier and guidance merger."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.design_knowledge import SCHEMA_VERSION
from tools.design_knowledge.search import DEFAULT_DATA_DIR, MOTION_LEVEL_ORDER, tokenize


def load_project_profiles(data_dir: Path = DEFAULT_DATA_DIR) -> dict[str, Any]:
    path = data_dir / "project_profiles.json"
    if not path.is_file():
        raise ValueError(f"Missing project profiles catalog file: {path}")
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in project profiles catalog {path}: {exc}") from exc
    if not isinstance(payload, dict) or payload.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError(f"Unsupported catalog schemaVersion in {path}")
    if not isinstance(payload.get("entries"), list):
        raise ValueError(f"Project profiles catalog {path} must contain an entries array")
    return payload


def _extract_profile_text(query: str | None, brief: dict[str, Any] | None) -> str:
    parts: list[str] = []
    if query and query.strip():
        parts.append(query.strip())
    if isinstance(brief, dict):
        project = brief.get("project")
        if isinstance(project, dict):
            for key in ("goal", "audience", "primaryAction"):
                val = project.get(key)
                if isinstance(val, str) and val.strip():
                    parts.append(val.strip())
        scope = brief.get("scope")
        if isinstance(scope, dict):
            pages = scope.get("pages")
            if isinstance(pages, list):
                parts.extend(str(p) for p in pages if isinstance(p, str))
        chosen = brief.get("chosenDirection")
        if isinstance(chosen, dict):
            summary = chosen.get("summary")
            if isinstance(summary, str) and summary.strip():
                parts.append(summary.strip())
    return " ".join(parts).strip()


def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def _merge_entries(selected: list[dict[str, Any]]) -> dict[str, Any]:
    if len(selected) == 1:
        e = selected[0]
        return {
            "userGoals": list(e["userGoals"]),
            "primaryActions": list(e["primaryActions"]),
            "visualHierarchy": e["visualHierarchy"],
            "pageStructure": list(e["pageStructure"]),
            "typographyAndCopy": e["typographyAndCopy"],
            "photographyAndIllustration": e["photographyAndIllustration"],
            "colorAndSpacing": e["colorAndSpacing"],
            "motion": dict(e["motion"]),
            "responsiveAndAccessibility": e["responsiveAndAccessibility"],
            "recommendedDiscoveryAspects": list(e["recommendedDiscoveryAspects"]),
            "recommendedDiscoveryStyles": list(e["recommendedDiscoveryStyles"]),
        }

    # Mixed profile: primary leads hierarchy/structure; secondary enriches goals, copy, motion, and discovery.
    primary = selected[0]
    secondary_labels = ", ".join(e["label"] for e in selected[1:])
    best_motion = max(
        (e["motion"] for e in selected),
        key=lambda m: MOTION_LEVEL_ORDER.get(str(m.get("defaultLevel", "subtle")), 1),
    )
    return {
        "userGoals": _dedupe([g for e in selected for g in e["userGoals"]]),
        "primaryActions": _dedupe([a for e in selected for a in e["primaryActions"]]),
        "visualHierarchy": f"{primary['visualHierarchy']} Blend secondary emphasis from: {secondary_labels}.",
        "pageStructure": _dedupe([s for e in selected for s in e["pageStructure"]]),
        "typographyAndCopy": " | ".join(_dedupe([e["typographyAndCopy"] for e in selected])),
        "photographyAndIllustration": " | ".join(_dedupe([e["photographyAndIllustration"] for e in selected])),
        "colorAndSpacing": " | ".join(_dedupe([e["colorAndSpacing"] for e in selected])),
        "motion": {
            "defaultLevel": best_motion["defaultLevel"],
            "scroll": " | ".join(_dedupe([e["motion"]["scroll"] for e in selected])),
            "text": " | ".join(_dedupe([e["motion"]["text"] for e in selected])),
            "container": " | ".join(_dedupe([e["motion"]["container"] for e in selected])),
            "page": " | ".join(_dedupe([e["motion"]["page"] for e in selected])),
        },
        "responsiveAndAccessibility": " | ".join(_dedupe([e["responsiveAndAccessibility"] for e in selected])),
        "recommendedDiscoveryAspects": _dedupe([a for e in selected for a in e["recommendedDiscoveryAspects"]]),
        "recommendedDiscoveryStyles": _dedupe([s for e in selected for s in e["recommendedDiscoveryStyles"]]),
    }


def resolve_project_profile(
    request: dict[str, Any],
    data_dir: Path = DEFAULT_DATA_DIR,
) -> dict[str, Any]:
    if not isinstance(request, dict):
        raise ValueError("Request must be a JSON object")
    if request.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError(f"request.schemaVersion must be {SCHEMA_VERSION}")

    brief = request.get("brief")
    if brief is not None and not isinstance(brief, dict):
        raise ValueError("request.brief must be an object or null")

    explicit_types = request.get("projectTypes")
    if explicit_types is not None:
        if not isinstance(explicit_types, list) or not all(isinstance(t, str) for t in explicit_types):
            raise ValueError("request.projectTypes must be an array of strings")
        explicit_types = [t.strip().lower() for t in explicit_types if t.strip()]

    catalog = load_project_profiles(data_dir)
    entries = catalog["entries"]
    by_id = {str(e["id"]): e for e in entries}
    custom_fallback = catalog["customFallback"]
    precedence_tiers = catalog.get("precedenceTiers", [])

    text = _extract_profile_text(request.get("query"), brief)
    tokens = tokenize(text)
    raw_lower = text.lower()

    selected: list[dict[str, Any]] = []
    match_reasons: dict[str, list[str]] = {}
    ambiguous = False
    unknown_types: list[str] = []

    if explicit_types:
        for t in explicit_types:
            if t == "custom":
                selected.append(custom_fallback)
                match_reasons["custom"] = ["explicitly requested custom direction"]
            elif t in by_id:
                if by_id[t] not in selected:
                    selected.append(by_id[t])
                    match_reasons[t] = [f"explicitly requested project type '{t}'"]
            else:
                unknown_types.append(t)
        if not selected:
            ambiguous = True
            selected = [custom_fallback]
            match_reasons["custom"] = [f"no built-in profile matched: {', '.join(unknown_types)}"]
    else:
        scored: list[tuple[int, str, list[str], dict[str, Any]]] = []
        for entry in entries:
            eid = str(entry["id"])
            kws = [str(k).lower() for k in entry.get("keywords", [])]
            hits: list[str] = []
            score = 0
            for kw in kws:
                if "-" in kw:
                    if kw in raw_lower:
                        score += 4
                        hits.append(kw)
                elif kw in tokens:
                    score += 4 if kw == eid else 2
                    hits.append(kw)
            if score > 0:
                scored.append((score, eid, _dedupe(hits), entry))

        scored.sort(key=lambda item: (-item[0], item[1]))
        if not scored:
            ambiguous = True
            selected = [custom_fallback]
            match_reasons["custom"] = ["no clear project-type signal found in query or brief"]
        else:
            top_score = scored[0][0]
            # Treat a second category within >=60% of the top score (and >=4) as a genuine mixed project.
            chosen = [scored[0]]
            for cand in scored[1:]:
                if cand[0] >= 4 and cand[0] >= top_score * 0.6 and len(chosen) < 3:
                    chosen.append(cand)
            selected = [c[3] for c in chosen]
            for _, eid, hits, _ in chosen:
                match_reasons[eid] = [f"matched terms: {', '.join(hits)}"]
            if top_score <= 2 and not brief:
                ambiguous = True

    ids = [str(e["id"]) for e in selected]
    is_mixed = len(selected) > 1
    is_custom = ids == ["custom"] or "custom" in ids

    clarifying_questions: list[str] = []
    if is_custom or ambiguous:
        clarifying_questions = list(custom_fallback.get("clarifyingQuestions", []))

    return {
        "schemaVersion": SCHEMA_VERSION,
        "query": text,
        "projectTypes": ids,
        "isMixed": is_mixed,
        "isCustom": is_custom,
        "ambiguous": ambiguous,
        "unknownRequestedTypes": unknown_types,
        "labels": [str(e["label"]) for e in selected],
        "matchReasons": match_reasons,
        "guidance": _merge_entries(selected),
        "clarifyingQuestions": clarifying_questions,
        "precedenceTiers": precedence_tiers,
    }


def _run_cli() -> int:
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stderr.write(json.dumps({"error": "Expected JSON request on stdin"}) + "\n")
        return 1
    try:
        request = json.loads(raw)
        response = resolve_project_profile(request)
    except (json.JSONDecodeError, ValueError) as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
        return 1

    sys.stdout.write(json.dumps(response, indent=2, sort_keys=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_run_cli())
