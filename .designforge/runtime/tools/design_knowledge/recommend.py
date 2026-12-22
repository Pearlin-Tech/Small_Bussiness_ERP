"""Assemble explainable design and motion recommendations from brief & reference records."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.design_knowledge import SCHEMA_VERSION
from tools.design_knowledge.profiles import resolve_project_profile
from tools.design_knowledge.search import (
    DEFAULT_DATA_DIR,
    MOTION_LEVEL_ORDER,
    load_catalogs,
    search_catalogs,
)


def _extract_query(
    explicit_query: str | None,
    brief: dict[str, Any] | None,
    references: dict[str, Any] | None,
) -> str:
    parts: list[str] = []
    if explicit_query and explicit_query.strip():
        parts.append(explicit_query.strip())

    if isinstance(brief, dict):
        project = brief.get("project")
        if isinstance(project, dict):
            for key in ("goal", "audience", "primaryAction"):
                val = project.get(key)
                if isinstance(val, str) and val.strip():
                    parts.append(val.strip())
        voice = brief.get("voiceAndTone")
        if isinstance(voice, list):
            parts.extend(str(v) for v in voice if isinstance(v, str))
        chosen = brief.get("chosenDirection")
        if isinstance(chosen, dict):
            summary = chosen.get("summary")
            if isinstance(summary, str) and summary.strip():
                parts.append(summary.strip())

    if isinstance(references, dict):
        for ref in references.get("references", []):
            if not isinstance(ref, dict):
                continue
            for obs in ref.get("observations", []):
                if not isinstance(obs, dict):
                    continue
                if obs.get("aspect") in ("motion", "interaction", "layout", "typography", "color"):
                    detail = obs.get("detail")
                    if isinstance(detail, str) and detail.strip():
                        parts.append(detail.strip())

    combined = " ".join(parts).strip()
    if not combined:
        raise ValueError("Provide a non-empty query or a brief with project.goal")
    return combined


def _collect_reference_context(
    references: dict[str, Any] | None,
) -> tuple[dict[str, list[str]], list[dict[str, str]]]:
    """Return aspect -> ref IDs map and explicit unobserved motion notes."""
    aspect_refs: dict[str, list[str]] = {}
    unobserved_motion: list[dict[str, str]] = []

    if not isinstance(references, dict):
        return aspect_refs, unobserved_motion

    for ref in references.get("references", []):
        if not isinstance(ref, dict):
            continue
        ref_id = str(ref.get("id", "unknown"))
        governs = ref.get("governs", [])
        if isinstance(governs, list):
            for aspect in governs:
                if isinstance(aspect, str):
                    aspect_refs.setdefault(aspect, []).append(ref_id)

        source_type = ref.get("sourceType")
        access_status = ref.get("accessStatus")
        method = ref.get("inspectionMethod")
        if isinstance(governs, list) and ("motion" in governs or "interaction" in governs):
            if access_status == "unavailable":
                reasons = ref.get("unavailable", [])
                reason = "; ".join(str(r) for r in reasons) if isinstance(reasons, list) and reasons else "Source unavailable"
                unobserved_motion.append(
                    {
                        "referenceId": ref_id,
                        "status": "unavailable",
                        "reason": f"{reason}. Do not invent timing or easing; request a clip or use restrained motion.",
                    }
                )
            elif source_type == "screenshot":
                unobserved_motion.append(
                    {
                        "referenceId": ref_id,
                        "status": "static_reference",
                        "reason": "Static screenshot cannot establish animation timing, easing, or scroll triggers.",
                    }
                )
            elif method == "user-notes":
                unobserved_motion.append(
                    {
                        "referenceId": ref_id,
                        "status": "user_notes_only",
                        "reason": "Motion described via user notes only; timing and easing remain unverified.",
                    }
                )

    return aspect_refs, unobserved_motion


def _build_observed_vs_inferred(
    entry: dict[str, Any],
    matching_ref_ids: list[str],
    unobserved_motion: list[dict[str, str]],
    references: dict[str, Any] | None = None,
) -> str:
    if not matching_ref_ids:
        return "inferred-from-brief (no motion/interaction reference supplied)"
    unobserved_ids = {item["referenceId"] for item in unobserved_motion}
    if any(rid not in unobserved_ids for rid in matching_ref_ids):
        has_video_frames = False
        if isinstance(references, dict):
            for ref in references.get("references", []):
                if (
                    isinstance(ref, dict)
                    and str(ref.get("id")) in matching_ref_ids
                    and ref.get("sourceType") == "video"
                    and ref.get("inspectionMethod") == "video-frames"
                    and ref.get("accessStatus") == "inspected"
                ):
                    has_video_frames = True
                    break
        if has_video_frames:
            return "aligned-with-observed-reference (video-frames inspected; verify exact easing/timing in target implementation)"
        return "aligned-with-observed-reference (exact timing/easing still requires implementation check)"
    return "restrained-default (motion reference was static, unavailable, or notes-only; no timing inferred)"


def _decision_meta(
    ref_ids: list[str],
    project_types: list[str],
    *,
    domain: str,
    brand_locked: bool = False,
    existing_design_files: list[str] | None = None,
) -> dict[str, Any]:
    if brand_locked:
        return {
            "precedenceTier": 1,
            "overridesGeneric": True,
            "rationale": f"Tier 1: Explicit developer brand lock preserves existing {domain} over generic suggestions.",
        }
    if ref_ids:
        return {
            "precedenceTier": 2,
            "overridesGeneric": True,
            "rationale": f"Tier 2: Guided by developer-supplied reference(s) {', '.join(ref_ids)}, overriding generic {domain} defaults.",
        }
    if existing_design_files:
        return {
            "precedenceTier": 3,
            "overridesGeneric": False,
            "rationale": f"Tier 3/5: Align with existing project file(s) {', '.join(existing_design_files[:3])}; supplemented by {', '.join(project_types)} profile.",
        }
    return {
        "precedenceTier": 5,
        "overridesGeneric": False,
        "rationale": f"Tier 5: Original catalog suggestion matched to {', '.join(project_types)} project profile and brief.",
    }


def _free_motion_fallback(motion_entries: list[dict[str, Any]], exclude_id: str) -> dict[str, str] | None:
    for candidate in sorted(motion_entries, key=lambda e: (MOTION_LEVEL_ORDER.get(str(e.get("motionLevel")), 9), str(e["id"]))):
        cid = str(candidate["id"])
        source = candidate.get("source", {})
        tier = source.get("accessTier") if isinstance(source, dict) else None
        if cid != exclude_id and tier in ("original", "free") and not candidate.get("requiresGpu"):
            return {
                "id": cid,
                "name": str(candidate.get("name", cid)),
                "license": str(source.get("license", "verify")),
            }
    return None


def recommend_design(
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

    framework = request.get("framework")
    if framework is not None and not isinstance(framework, str):
        raise ValueError("request.framework must be a string or null")

    allow_paid = bool(request.get("allowPaid", False))
    performance_budget = request.get("performanceBudget", "standard")
    if performance_budget not in ("low", "standard"):
        raise ValueError('request.performanceBudget must be "low" or "standard"')

    max_per_domain = request.get("maxPerDomain", 2)
    if (
        not isinstance(max_per_domain, int)
        or isinstance(max_per_domain, bool)
        or max_per_domain < 1
        or max_per_domain > 10
    ):
        raise ValueError("request.maxPerDomain must be an integer between 1 and 10")

    motion_preference = request.get("motionPreference")
    density_preference = request.get("densityPreference")
    preserve_colors = False
    preserve_fonts = False
    brand_notes = ""
    missing_assets: list[dict[str, Any]] = []

    if isinstance(brief, dict):
        if motion_preference is None:
            motion_preference = brief.get("motionPreference")
        if density_preference is None:
            density_preference = brief.get("densityPreference")
        project = brief.get("project")
        if isinstance(project, dict):
            existing_brand = project.get("existingBrand")
            if isinstance(existing_brand, dict):
                preserve_colors = bool(existing_brand.get("preserveColors", False))
                preserve_fonts = bool(existing_brand.get("preserveFonts", False))
                notes = existing_brand.get("notes")
                if isinstance(notes, str):
                    brand_notes = notes
        raw_assets = brief.get("missingAssets")
        if isinstance(raw_assets, list):
            missing_assets = [a for a in raw_assets if isinstance(a, dict)]

    # Default unspecified motion to profile default (or subtle/restrained fallback).
    project_types_req = request.get("projectTypes")
    existing_design_files_raw = request.get("existingDesignFiles", [])
    existing_design_files = (
        [str(f) for f in existing_design_files_raw if isinstance(f, str)]
        if isinstance(existing_design_files_raw, list)
        else []
    )
    installed_deps_raw = request.get("installedDependencies", [])
    installed_deps = (
        [str(d) for d in installed_deps_raw if isinstance(d, str)]
        if isinstance(installed_deps_raw, list)
        else []
    )

    query = _extract_query(request.get("query"), brief, references)
    profile = resolve_project_profile(
        {
            "schemaVersion": SCHEMA_VERSION,
            "query": request.get("query") or query,
            "brief": brief,
            **({"projectTypes": project_types_req} if project_types_req is not None else {}),
        },
        data_dir=data_dir,
    )
    profile_motion_default = str(profile["guidance"]["motion"].get("defaultLevel", "subtle"))
    effective_motion = (
        motion_preference
        if isinstance(motion_preference, str) and motion_preference != "unspecified"
        else profile_motion_default
    )
    effective_density = density_preference if isinstance(density_preference, str) else "unspecified"
    aspect_refs, unobserved_motion = _collect_reference_context(references)

    search_resp = search_catalogs(
        {
            "schemaVersion": SCHEMA_VERSION,
            "query": query,
            "framework": framework,
            "motionPreference": effective_motion,
            "densityPreference": effective_density,
            "allowPaid": allow_paid,
            "performanceBudget": performance_budget,
            "maxResults": max(max_per_domain, 8),
        },
        data_dir=data_dir,
    )

    all_catalogs = load_catalogs(data_dir)
    warnings: list[str] = []

    brand_overrides = {
        "colors": "preserve_existing" if preserve_colors else "recommend",
        "typography": "preserve_existing" if preserve_fonts else "recommend",
        "notes": brand_notes,
    }

    project_types = profile["projectTypes"]
    if preserve_fonts:
        typography_recs: list[dict[str, Any]] = []
        warnings.append("Existing brand fonts are locked (preserveFonts=true); generic typography recommendations suppressed.")
    else:
        t_refs = sorted(set(aspect_refs.get("typography", [])))
        typography_recs = [
            {
                **item,
                "referenceIds": t_refs,
                **_decision_meta(t_refs, project_types, domain="typography", existing_design_files=existing_design_files),
            }
            for item in search_resp["results"]["typography"][:max_per_domain]
        ]

    if preserve_colors:
        palette_recs: list[dict[str, Any]] = []
        warnings.append("Existing brand colors are locked (preserveColors=true); generic palette recommendations suppressed.")
    else:
        p_refs = sorted(set(aspect_refs.get("color", [])))
        palette_recs = [
            {
                **item,
                "referenceIds": p_refs,
                **_decision_meta(p_refs, project_types, domain="palette", existing_design_files=existing_design_files),
            }
            for item in search_resp["results"]["palettes"][:max_per_domain]
        ]

    layout_ref_ids = sorted(set(aspect_refs.get("layout", []) + aspect_refs.get("navigation", []) + aspect_refs.get("spacing", [])))
    layout_recs = [
        {
            **item,
            "referenceIds": layout_ref_ids,
            **_decision_meta(layout_ref_ids, project_types, domain="layout", existing_design_files=existing_design_files),
        }
        for item in search_resp["results"]["layouts"][:max_per_domain]
    ]

    motion_ref_ids = sorted(set(aspect_refs.get("motion", []) + aspect_refs.get("interaction", [])))
    motion_recs: list[dict[str, Any]] = []
    deferred_motion: list[dict[str, Any]] = []

    for candidate in search_resp["results"]["motion"]:
        source = candidate.get("source", {})
        tier = source.get("accessTier") if isinstance(source, dict) else "original"
        is_heavy = candidate.get("performanceCost") == "high" or bool(candidate.get("requiresGpu"))
        entry_level = str(candidate.get("motionLevel", "subtle"))

        if effective_motion == "none" and entry_level != "none":
            deferred_motion.append({
                "id": candidate["id"],
                "name": candidate["name"],
                "reason": "Deferred because the brief requests no motion.",
                "fallback": _free_motion_fallback(all_catalogs["motion"], str(candidate["id"])),
            })
            continue

        supported = candidate.get("frameworks", [])
        if framework not in (None, "unknown", "node", "vite") and supported and framework not in supported:
            deferred_motion.append({
                "id": candidate["id"],
                "name": candidate["name"],
                "reason": f"Framework {framework} is not listed as supported.",
                "fallback": _free_motion_fallback(all_catalogs["motion"], str(candidate["id"])),
            })
            continue

        if is_heavy and (performance_budget == "low" or effective_motion in ("none", "subtle")):
            deferred_motion.append(
                {
                    "id": candidate["id"],
                    "name": candidate["name"],
                    "reason": "Deferred heavy WebGL/GPU effect due to low performance budget or restrained motion preference.",
                    "fallback": _free_motion_fallback(all_catalogs["motion"], str(candidate["id"])),
                }
            )
            continue

        if tier == "paid" and not allow_paid:
            deferred_motion.append(
                {
                    "id": candidate["id"],
                    "name": candidate["name"],
                    "reason": "Paid-only source requires developer entitlement; suggesting free/original fallback instead.",
                    "fallback": _free_motion_fallback(all_catalogs["motion"], str(candidate["id"])),
                }
            )
            continue

        if len(motion_recs) < max_per_domain:
            motion_recs.append(
                {
                    **candidate,
                    "referenceIds": motion_ref_ids,
                    **_decision_meta(motion_ref_ids, project_types, domain="motion", existing_design_files=existing_design_files),
                    "observedVsInferred": _build_observed_vs_inferred(candidate, motion_ref_ids, unobserved_motion, references),
                    "entitlementNote": (
                        "Verify individual free attribution or paid license terms before installing."
                        if tier == "mixed"
                        else "Paid pack requires developer rights before use."
                        if tier == "paid"
                        else "Verify individual item license before installing."
                    ),
                }
            )
        elif entry_level == "none":
            # Ensure a static/restrained fallback is always represented below.
            continue

    # Always ensure at least one restrained or static motion option is included.
    if not any(m.get("motionLevel") in ("none", "subtle") for m in motion_recs):
        static_entry = next(
            (e for e in all_catalogs["motion"] if e.get("id") == "motion-static-restrained"),
            None,
        )
        if static_entry:
            motion_recs.append(
                {
                    **static_entry,
                    "score": 0,
                    "matchedTerms": [],
                    "entitlementRequired": False,
                    "deferredForBudget": False,
                    "referenceIds": motion_ref_ids,
                    "observedVsInferred": "restrained-safety-fallback",
                    "entitlementNote": "Original CSS pattern; zero external dependencies.",
                }
            )

    if unobserved_motion:
        warnings.append(
            "One or more motion/interaction references were static, unavailable, or notes-only; no timing or easing was inferred."
        )

    decision_precedence = [
        {
            "tier": 1,
            "source": "developer-requirements",
            "active": preserve_colors or preserve_fonts or bool(brand_notes),
            "summary": "Explicit brand locks and brief constraints take highest priority.",
        },
        {
            "tier": 2,
            "source": "developer-references",
            "active": bool(aspect_refs),
            "summary": f"Supplied reference aspects: {', '.join(sorted(aspect_refs.keys()))}" if aspect_refs else "No supplied references recorded yet.",
        },
        {
            "tier": 3,
            "source": "existing-conventions",
            "active": bool(existing_design_files or installed_deps),
            "summary": (
                f"Detected design files: {', '.join(existing_design_files[:5]) or 'none'}; deps: {len(installed_deps)}."
            ),
        },
        {
            "tier": 4,
            "source": "discovered-inspiration",
            "active": False,
            "summary": "Use `reference discover` for curated links (always uninspected until viewed or supplied manually).",
        },
        {
            "tier": 5,
            "source": "original-recommendations",
            "active": True,
            "summary": f"Project profile ({', '.join(project_types)}) and local catalog defaults fill remaining gaps.",
        },
    ]

    return {
        "schemaVersion": SCHEMA_VERSION,
        "query": query,
        "context": {
            "framework": framework,
            "projectTypes": project_types,
            "motionPreference": effective_motion,
            "densityPreference": effective_density,
            "performanceBudget": performance_budget,
            "allowPaid": allow_paid,
            "existingDesignFiles": existing_design_files,
        },
        "projectProfile": profile,
        "decisionPrecedence": decision_precedence,
        "brandOverrides": brand_overrides,
        "recommendations": {
            "typography": typography_recs,
            "layouts": layout_recs,
            "palettes": palette_recs,
            "motion": motion_recs,
        },
        "deferredMotion": deferred_motion,
        "missingAssets": missing_assets,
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
        response = recommend_design(request)
    except (json.JSONDecodeError, ValueError) as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
        return 1

    sys.stdout.write(json.dumps(response, indent=2, sort_keys=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_run_cli())
