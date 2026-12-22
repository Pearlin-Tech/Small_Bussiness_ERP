"""Deterministic component & motion selector consuming BRIEF, REFERENCES, and DESIGN_SYSTEM."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.design_knowledge import SCHEMA_VERSION
from tools.design_knowledge.recommend import _collect_reference_context, _extract_query
from tools.design_knowledge.search import DEFAULT_DATA_DIR, MOTION_LEVEL_ORDER, tokenize

COMPONENT_CATEGORIES = (
    "animated-headline",
    "scroll-reveal",
    "button-hover-press",
    "navigation-transition",
    "card-gallery",
    "page-transition",
)

TOKEN_RE = re.compile(r"[a-z0-9]+")


def load_component_catalog(data_dir: Path = DEFAULT_DATA_DIR) -> list[dict[str, Any]]:
    path = data_dir / "components.json"
    if not path.is_file():
        raise ValueError(f"Missing component catalog file: {path}")
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in component catalog {path}: {exc}") from exc
    if not isinstance(payload, dict) or payload.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError(f"Unsupported catalog schemaVersion in {path}")
    entries = payload.get("entries")
    if not isinstance(entries, list):
        raise ValueError(f"Component catalog {path} must contain an entries array")
    return entries


def _effective_motion_level(
    explicit: str | None,
    brief: dict[str, Any] | None,
    design_system: dict[str, Any] | None,
) -> str:
    if isinstance(explicit, str) and explicit in MOTION_LEVEL_ORDER:
        return explicit
    if isinstance(design_system, dict):
        motion = design_system.get("motion")
        if isinstance(motion, dict) and motion.get("level") in MOTION_LEVEL_ORDER:
            return str(motion["level"])
    if isinstance(brief, dict):
        pref = brief.get("motionPreference")
        if isinstance(pref, str) and pref in MOTION_LEVEL_ORDER:
            return pref
    return "subtle"


def _find_fallback(
    entries: list[dict[str, Any]],
    category: str,
    framework: str | None,
    exclude_id: str,
) -> dict[str, Any] | None:
    candidates = [
        e
        for e in entries
        if e.get("category") == category
        and str(e.get("id")) != exclude_id
        and isinstance(e.get("source"), dict)
        and e["source"].get("accessTier") in ("original", "free")
        and not e.get("requiresGpu")
    ]
    # Prefer compatible framework, original CSS/HTML, verified_component, lowest motion cost.
    candidates.sort(
        key=lambda e: (
            0 if (not framework or framework in e.get("frameworks", []) or "html" in e.get("frameworks", [])) else 1,
            0 if e["source"].get("accessTier") == "original" else 1,
            0 if e.get("entryType") == "verified_component" else 1,
            MOTION_LEVEL_ORDER.get(str(e.get("motionLevel")), 9),
            str(e["id"]),
        )
    )
    if not candidates:
        return None
    pick = candidates[0]
    return {
        "id": pick["id"],
        "name": pick["name"],
        "entryType": pick["entryType"],
        "license": pick["source"].get("license", "verify"),
        "installCommand": pick.get("installCommand"),
    }


def _category_reference_ids(category: str, aspect_refs: dict[str, list[str]]) -> list[str]:
    mapping = {
        "animated-headline": ("typography", "motion", "copy"),
        "scroll-reveal": ("motion", "layout", "interaction"),
        "button-hover-press": ("interaction", "motion", "components"),
        "navigation-transition": ("navigation", "interaction", "motion"),
        "card-gallery": ("components", "layout", "interaction"),
        "page-transition": ("motion", "interaction", "overall"),
    }
    ids: set[str] = set()
    for aspect in mapping.get(category, ("motion",)):
        ids.update(aspect_refs.get(aspect, []))
    return sorted(ids)


def _score_component(
    entry: dict[str, Any],
    query_tokens: list[str],
    *,
    framework: str | None,
    installed_deps: set[str],
    motion_level: str,
) -> tuple[int, list[str], list[str]]:
    tags = {t.lower() for t in entry.get("tags", []) if isinstance(t, str)}
    contexts = {c.lower() for c in entry.get("contexts", []) if isinstance(c, str)}
    text_blob = " ".join(
        str(entry.get(field, ""))
        for field in ("id", "name", "category", "summary", "reason")
    ).lower()
    text_tokens = set(TOKEN_RE.findall(text_blob))

    score = 0
    matched: list[str] = []
    reasons: list[str] = []

    for token in query_tokens:
        if token in tags:
            score += 4
            matched.append(token)
        elif token in contexts:
            score += 3
            matched.append(token)
        elif token in text_tokens:
            score += 1
            matched.append(token)

    entry_level = str(entry.get("motionLevel", "subtle"))
    pref_rank = MOTION_LEVEL_ORDER.get(motion_level, 1)
    entry_rank = MOTION_LEVEL_ORDER.get(entry_level, 1)
    if entry_rank == pref_rank:
        score += 5
        reasons.append(f"matches motion level '{motion_level}'")
    elif entry_rank < pref_rank:
        score += 2
        reasons.append(f"restrained alternative under '{motion_level}' motion")
    else:
        score -= 3 * (entry_rank - pref_rank)

    if framework and framework not in ("unknown", "node", "vite"):
        if framework in entry.get("frameworks", []):
            score += 3
            reasons.append(f"compatible with {framework}")

    dep_matches = [d for d in entry.get("existingDepMatches", []) if d in installed_deps]
    if dep_matches:
        score += 4
        reasons.append(f"reuses installed dependencies: {', '.join(sorted(dep_matches))}")
    elif not entry.get("dependencies"):
        score += 2
        reasons.append("zero external dependencies")

    if entry.get("entryType") == "verified_component":
        score += 2
        reasons.append("verified documented component entry")

    return score, matched, reasons


def select_components(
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

    references = request.get("references")
    if references is not None and not isinstance(references, dict):
        raise ValueError("request.references must be an object or null")

    design_system = request.get("designSystem")
    if design_system is not None and not isinstance(design_system, dict):
        raise ValueError("request.designSystem must be an object or null")

    framework = request.get("framework")
    if framework is not None and not isinstance(framework, str):
        raise ValueError("request.framework must be a string or null")

    raw_deps = request.get("installedDependencies", [])
    if not isinstance(raw_deps, list) or not all(isinstance(d, str) for d in raw_deps):
        raise ValueError("request.installedDependencies must be an array of strings")
    installed_deps = {d.strip() for d in raw_deps if d.strip()}

    category = request.get("category")
    if category is not None:
        if not isinstance(category, str) or category not in COMPONENT_CATEGORIES:
            raise ValueError(
                f"request.category must be one of: {', '.join(COMPONENT_CATEGORIES)}"
            )

    allow_paid = bool(request.get("allowPaid", False))
    performance_budget = request.get("performanceBudget", "standard")
    if performance_budget not in ("low", "standard"):
        raise ValueError('request.performanceBudget must be "low" or "standard"')

    max_results = request.get("maxResults", 2)
    if (
        not isinstance(max_results, int)
        or isinstance(max_results, bool)
        or max_results < 1
        or max_results > 10
    ):
        raise ValueError("request.maxResults must be an integer between 1 and 10")

    motion_level = _effective_motion_level(request.get("motionLevel"), brief, design_system)
    query = _extract_query(request.get("query"), brief, references)
    query_tokens = tokenize(query)
    aspect_refs, unobserved_motion = _collect_reference_context(references)
    unobserved_ids = {item["referenceId"] for item in unobserved_motion}

    catalog = load_component_catalog(data_dir)
    target_categories = [category] if category else list(COMPONENT_CATEGORIES)

    selections: dict[str, list[dict[str, Any]]] = {}
    deferred: list[dict[str, Any]] = []
    warnings: list[str] = []

    for cat in target_categories:
        cat_entries = [e for e in catalog if e.get("category") == cat]
        eligible: list[tuple[int, int, str, dict[str, Any]]] = []
        ref_ids = _category_reference_ids(cat, aspect_refs)

        for entry in cat_entries:
            eid = str(entry["id"])
            source = entry.get("source", {})
            tier = source.get("accessTier") if isinstance(source, dict) else "original"
            supported = entry.get("frameworks", [])
            entry_level = str(entry.get("motionLevel", "subtle"))
            is_heavy = entry.get("performanceCost") == "high" or bool(entry.get("requiresGpu"))

            defer_reason: str | None = None
            if framework not in (None, "unknown", "node", "vite") and supported and framework not in supported:
                defer_reason = f"Incompatible with detected framework '{framework}' (supports: {', '.join(supported)})."
            elif tier == "paid" and not allow_paid:
                defer_reason = "Paid-only source requires established developer entitlement (allowPaid=false)."
            elif is_heavy and (performance_budget == "low" or motion_level in ("none", "subtle")):
                defer_reason = "Deferred heavy WebGL/GPU component due to performance budget or restrained motion preference."
            elif motion_level == "none" and entry_level not in ("none", "subtle"):
                defer_reason = "Deferred because brief/design system requests no motion."
            elif motion_level == "none" and entry_level == "subtle" and cat == "button-hover-press":
                # Prefer the zero-motion button when motion_level == none
                defer_reason = "Deferred subtle transition in favor of static zero-motion button."

            if defer_reason:
                deferred.append(
                    {
                        "id": eid,
                        "name": entry["name"],
                        "category": cat,
                        "entryType": entry["entryType"],
                        "reason": defer_reason,
                        "fallback": _find_fallback(catalog, cat, framework, eid),
                    }
                )
                continue

            score, matched, score_reasons = _score_component(
                entry,
                query_tokens,
                framework=framework,
                installed_deps=installed_deps,
                motion_level=motion_level,
            )

            observed_status = "inferred-from-brief (no matching reference)"
            if ref_ids:
                if any(rid not in unobserved_ids for rid in ref_ids):
                    observed_status = "aligned-with-observed-reference (verify exact timing during implementation)"
                else:
                    observed_status = "restrained-default (reference was static/unavailable/notes-only; no timing inferred)"

            dep_matches = sorted(
                d for d in entry.get("existingDepMatches", []) if d in installed_deps
            )
            fit_parts = score_reasons[:]
            if matched:
                fit_parts.insert(0, f"matched brief/reference terms: {', '.join(matched[:5])}")

            eligible.append(
                (
                    score,
                    0 if entry.get("entryType") == "verified_component" else 1,
                    eid,
                    {
                        **entry,
                        "score": score,
                        "matchedTerms": matched,
                        "reusesExistingDep": bool(dep_matches),
                        "matchedDependencies": dep_matches,
                        "referenceIds": ref_ids,
                        "observedVsInferred": observed_status,
                        "fitExplanation": "; ".join(fit_parts) if fit_parts else "General compatible option",
                        "entitlementRequired": tier == "paid" or (tier == "mixed" and not allow_paid),
                    },
                )
            )

        eligible.sort(key=lambda t: (-t[0], t[1], t[2]))
        selections[cat] = [t[3] for t in eligible[:max_results]]

    if unobserved_motion:
        warnings.append(
            "One or more motion/interaction references were static, unavailable, or notes-only; exact timing was not inferred."
        )

    brand_notes = ""
    if isinstance(brief, dict):
        proj = brief.get("project")
        if isinstance(proj, dict) and isinstance(proj.get("existingBrand"), dict):
            brand = proj["existingBrand"]
            if brand.get("preserveColors") or brand.get("preserveFonts"):
                warnings.append(
                    "Existing brand colors/fonts are locked; adapt every selected component to project --df-* tokens."
                )
            if isinstance(brand.get("notes"), str):
                brand_notes = brand["notes"]

    ds_motion_timing = None
    if isinstance(design_system, dict) and isinstance(design_system.get("motion"), dict):
        ds_motion_timing = design_system["motion"].get("timingSource")

    return {
        "schemaVersion": SCHEMA_VERSION,
        "query": query,
        "context": {
            "framework": framework,
            "motionLevel": motion_level,
            "designSystemTimingSource": ds_motion_timing,
            "performanceBudget": performance_budget,
            "allowPaid": allow_paid,
            "installedDependencies": sorted(installed_deps),
            "brandNotes": brand_notes,
        },
        "selections": selections,
        "deferred": deferred,
        "unobservedMotion": unobserved_motion,
        "warnings": warnings,
    }


def _run_cli() -> int:
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stderr.write(json.dumps({"error": "Expected JSON request on stdin"}) + "\n")
        return 1
    try:
        request = json.loads(raw)
        response = select_components(request)
    except (json.JSONDecodeError, ValueError) as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
        return 1

    sys.stdout.write(json.dumps(response, indent=2, sort_keys=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_run_cli())
