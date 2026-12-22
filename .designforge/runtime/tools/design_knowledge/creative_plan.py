"""Compact, deterministic creative-plan generator (stdlib-only Python).

Combines existing project profiles, design recommendations, motion choreography,
and component selection into one token-efficient JSON plan so coding agents get
a cohesive blueprint in a single CLI call.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from tools.design_knowledge.components import select_components
from tools.design_knowledge.motion_plan import plan_motion_and_crops
from tools.design_knowledge.profiles import resolve_project_profile
from tools.design_knowledge.recommend import recommend_design

IMAGE_PROMPT_DEFAULTS = {
    "hospitality": {
        "subject": "Serene architectural courtyard or limestone threshold with natural textures",
        "lighting": "Soft diffused golden-hour or overcast morning daylight",
        "palette": "Warm bone, travertine limestone, olive shadow, muted dusk sky",
        "focalPoint": "Right-of-center architectural opening or material still life",
        "textSafeSpace": "Calm uncluttered lower-left or left third for editorial serif headline",
        "mobileCrop": "Center-right vertical crop preserving primary architectural opening",
        "authenticityNote": "Mark AI-generated mood studies clearly; never present as authentic client property photos.",
    },
    "portfolio": {
        "subject": "Minimalist sculptural artifact (anodized aluminum, optical glass, or basalt) on matte dark ground",
        "lighting": "Controlled diffused rim lighting with subtle warm-cool contrast",
        "palette": "Deep obsidian charcoal, slate indigo, restrained warm amber or pale silver highlight",
        "focalPoint": "Center-right object silhouette with crisp negative-space margin",
        "textSafeSpace": "Clean dark left third or top band for high-contrast display typography",
        "mobileCrop": "Centered square or 4:5 crop isolating object geometry",
        "authenticityNote": "Mark conceptual studio renders clearly as art studies.",
    },
    "saas": {
        "subject": "Tactile abstract product hardware or clean daylight workspace geometry",
        "lighting": "Even diffused studio lighting with gentle shadow falloff",
        "palette": "Neutral off-white or deep graphite canvas with single brand accent",
        "focalPoint": "Right-aligned focal frame matching UI aspect ratio",
        "textSafeSpace": "Uncluttered left column with >=7:1 ink contrast",
        "mobileCrop": "Top-aligned 16:10 crop keeping main subject legible above fold",
        "authenticityNote": "Never fabricate fake customer screenshots or dashboard metrics.",
    },
}


def _rank_references(references: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not isinstance(references, dict):
        return []
    items = references.get("references")
    if not isinstance(items, list):
        return []
    ranked: list[dict[str, Any]] = []
    for ref in items:
        if not isinstance(ref, dict):
            continue
        method = str(ref.get("inspectionMethod") or "")
        access = str(ref.get("accessStatus") or "unavailable")
        score = 0
        if access == "inspected":
            score += 4
        elif access == "partial":
            score += 2
        if method == "video-frames":
            score += 4
        elif method == "browser":
            score += 3
        elif method == "screenshot":
            score += 2
        elif method == "user-notes":
            score += 1
        governs = ref.get("governs") or []
        score += min(len(governs), 3)
        ranked.append(
            {
                "id": ref.get("id"),
                "sourceType": ref.get("sourceType"),
                "accessStatus": access,
                "inspectionMethod": method,
                "governs": governs,
                "priorityScore": score,
            }
        )
    ranked.sort(key=lambda r: (-r["priorityScore"], str(r["id"] or "")))
    return ranked


def _section_motion_plan(scroll_mode: str, motion_level: str) -> list[dict[str, str]]:
    if motion_level == "none":
        return [
            {"section": "all", "motion": "none", "fallback": "Static rendering; instant focus ring and color feedback only."}
        ]
    return [
        {
            "section": "hero",
            "motion": "One-shot headline rise + clamped <=6% background parallax" if scroll_mode != "viewport-triggered" else "Quiet fade/rise entrance",
            "mobile": "Reduced parallax offset; instant legible copy",
            "reducedMotion": "opacity: 1, transform: none immediately",
        },
        {
            "section": "narrative",
            "motion": "Continuous scroll-scrubbed clip-path text unmask + sticky image cross-fade" if scroll_mode == "continuous-scroll-scrubbed" else "One-shot viewport reveal on entry",
            "mobile": "Stack text cleanly; keep imagery legible without sticky trapping",
            "reducedMotion": "Full text visible with clip-path: none",
        },
        {
            "section": "gallery-cards",
            "motion": "Compositor-safe hover border/tint + keyboard :focus-visible ring",
            "mobile": ":active tap state with >=44px controls; never hide text behind hover",
            "reducedMotion": "Instant border/color swap",
        },
    ]


def _personalize_image_prompt(
    prompt_defaults: dict[str, str],
    query: str,
    brief: dict[str, Any] | None,
    references: dict[str, Any] | None,
) -> dict[str, Any]:
    chosen = (brief or {}).get("chosenDirection") if isinstance(brief, dict) else None
    project = (brief or {}).get("project") if isinstance(brief, dict) else None
    goal = (project or {}).get("goal") or query
    direction_name = (chosen or {}).get("summary") or (chosen or {}).get("id")
    ref_ids: list[str] = []
    observed_cues: list[str] = []
    if isinstance(references, dict):
        for ref in references.get("references") or []:
            if not isinstance(ref, dict):
                continue
            if ref.get("accessStatus") in ("inspected", "partial"):
                if ref.get("id"):
                    ref_ids.append(str(ref["id"]))
                for obs in ref.get("observations") or []:
                    if isinstance(obs, dict) and obs.get("aspect") in ("photography", "art-direction", "color", "layout"):
                        detail = str(obs.get("detail") or "").strip()
                        if detail and len(observed_cues) < 3:
                            observed_cues.append(detail)
    return {
        "aspectRatio": "16:9",
        "dimensions": "1344x756",
        **prompt_defaults,
        "projectContext": goal,
        "selectedDirection": direction_name,
        "referenceIds": ref_ids,
        "observedVisualCues": observed_cues,
        "instruction": "Adapt the subject to the actual brief, selected direction, and inspected reference cues; confirm image rights and authenticity before generation.",
    }


def build_creative_plan(request: dict[str, Any]) -> dict[str, Any]:
    query = str(request.get("query") or "").strip()
    requested_types = request.get("projectTypes") or []
    budget = str(request.get("budget") or "standard")
    allow_paid = bool(request.get("allowPaid", False))
    brief = request.get("brief") if isinstance(request.get("brief"), dict) else None
    references = request.get("references") if isinstance(request.get("references"), dict) else None
    installed_deps = request.get("installedDependencies") or []
    compact = request.get("compact") is True
    cache_dir_raw = request.get("cacheDir")
    cache_dir = Path(cache_dir_raw).expanduser().resolve() if isinstance(cache_dir_raw, str) and cache_dir_raw.strip() else None

    ranked_refs = _rank_references(references)
    existing_brand = ((brief or {}).get("project") or {}).get("existingBrand") if isinstance(brief, dict) else None
    obs_digest = [
        {
            "id": ref.get("id"),
            "obs": [str(o.get("detail") or "") for o in (ref.get("observations") or []) if isinstance(o, dict)],
        }
        for ref in ((references or {}).get("references") or [])
        if isinstance(ref, dict)
    ] if isinstance(references, dict) else []
    chosen_dir = (brief or {}).get("chosenDirection") if isinstance(brief, dict) else None
    chosen_id = chosen_dir.get("id") if isinstance(chosen_dir, dict) else None
    matching_dir = next(
        (d for d in ((brief or {}).get("directionsOffered") or []) if isinstance(d, dict) and d.get("id") == chosen_id),
        None,
    ) if isinstance(brief, dict) else None
    cache_source = json.dumps(
        {
            "q": query,
            "t": requested_types,
            "b": budget,
            "p": allow_paid,
            "compact": compact,
            "briefUpdated": (brief or {}).get("updatedAt"),
            "existingBrand": existing_brand,
            "chosenDirection": chosen_dir,
            "matchingDirection": matching_dir,
            "motionPref": (brief or {}).get("motionPreference"),
            "refsUpdated": (references or {}).get("updatedAt"),
            "obs": obs_digest,
            "r": ranked_refs,
        },
        sort_keys=True,
    )
    cache_key = hashlib.sha256(cache_source.encode("utf-8")).hexdigest()[:16]

    if cache_dir is not None:
        cache_file = cache_dir / f"creative-plan-{cache_key}.json"
        if cache_file.is_file():
            try:
                cached = json.loads(cache_file.read_text(encoding="utf-8"))
                if isinstance(cached, dict) and cached.get("cacheKey") == cache_key:
                    cached["cacheStatus"] = "hit"
                    return cached
            except Exception:
                pass

    profile = resolve_project_profile(
        {
            "schemaVersion": 1,
            "query": query or (brief or {}).get("project", {}).get("goal", ""),
            "brief": brief,
            "references": references,
            "projectTypes": requested_types,
        }
    )
    primary_type = (profile.get("projectTypes") or ["custom"])[0]
    prompt_defaults = IMAGE_PROMPT_DEFAULTS.get(primary_type, IMAGE_PROMPT_DEFAULTS["portfolio"])

    recs = recommend_design(
        {
            "schemaVersion": 1,
            "query": query,
            "brief": brief,
            "references": references,
            "projectTypes": requested_types,
            "budget": budget,
            "allowPaid": allow_paid,
            "limit": 2,
        }
    )

    motion_level = (
        (brief or {}).get("motionPreference")
        or profile.get("guidance", {}).get("motion", {}).get("defaultLevel")
        or "standard"
    )
    motion = plan_motion_and_crops(
        {
            "schemaVersion": 1,
            "query": query,
            "projectTypes": profile.get("projectTypes", []),
            "brief": brief,
            "references": references,
            "budget": budget,
        }
    )

    comp = select_components(
        {
            "schemaVersion": 1,
            "query": query,
            "framework": str(request.get("framework") or "html"),
            "brief": brief,
            "references": references,
            "budget": budget,
            "allowPaid": allow_paid,
            "installedDependencies": installed_deps,
            "limit": 3,
        }
    )

    # Explicitly distinguish viewport-triggered vs. continuous scroll-scrubbed effects.
    scroll_mode = (
        "none"
        if motion_level == "none"
        else "continuous-scroll-scrubbed"
        if motion_level in ("standard", "expressive") and budget != "low"
        else "viewport-triggered"
    )

    plan = {
        "schemaVersion": 1,
        "cacheKey": cache_key,
        "cacheStatus": "miss",
        "query": query,
        "projectTypes": profile.get("projectTypes", []),
        "motionPreference": motion_level,
        "budget": budget,
        "rankedReferences": ranked_refs,
        "composition": {
            "primaryLayout": (recs.get("recommendations", {}).get("layouts") or [{}])[0].get("id"),
            "fullBleedHero": primary_type in ("hospitality", "portfolio", "editorial", "agency"),
            "hierarchy": profile.get("guidance", {}).get("visualHierarchy"),
        },
        "typographyAndColor": {
            "typographyId": (recs.get("recommendations", {}).get("typography") or [{}])[0].get("id"),
            "paletteId": (recs.get("recommendations", {}).get("palettes") or [{}])[0].get("id"),
            "direction": profile.get("guidance", {}).get("typographyAndCopy"),
            "colorGuidance": profile.get("guidance", {}).get("colorAndSpacing"),
        },
        "sections": profile.get("guidance", {}).get("pageStructure", []),
        "motionChoreography": {
            "scrollMode": scroll_mode,
            "distinction": "viewport-triggered fires once on entry; continuous-scroll-scrubbed ties opacity/clip-path/transform directly to scroll progress (0..1).",
            "sectionMotion": _section_motion_plan(scroll_mode, motion_level),
            "sequencesCount": len(motion.get("sequences", [])),
            "sequences": motion.get("sequences", [])[:4],
            "reducedMotion": "Render final legible state immediately with transforms/parallax disabled.",
        },
        "components": {
            "selected": [
                {
                    "id": c.get("id"),
                    "name": c.get("name"),
                    "entryType": c.get("entryType"),
                    "category": c.get("category"),
                    "accessTier": (c.get("source") or {}).get("accessTier"),
                    "installCommand": c.get("installCommand"),
                }
                for c in (comp.get("selected") or [])[:4]
            ],
            "deferredCount": len(comp.get("deferred") or []),
            "note": "Catalog selection only — verify live installation and entitlement before claiming integration.",
        },
        "imagePrompt": _personalize_image_prompt(prompt_defaults, query, brief, references),
        "responsiveAndAccessibility": profile.get("guidance", {}).get("responsiveAndAccessibility"),
        "evidenceAndLimits": {
            "precedenceTiers": profile.get("precedenceTiers", []),
            "timingSource": "inferred-default (unless backed by video-frames observations)",
            "assumptions": [
                "No external pages scraped by Python; host agent inspects permitted URLs/screenshots/videos.",
                "Visual fidelity stays UNVERIFIED until rendered screenshots are reviewed.",
            ],
        },
    }
    output = compact_creative_plan(plan) if compact else plan
    if cache_dir is not None:
        try:
            cache_dir.mkdir(parents=True, exist_ok=True)
            cache_file = cache_dir / f"creative-plan-{cache_key}.json"
            cache_file.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
        except Exception:
            pass
    return output


def compact_creative_plan(plan: dict[str, Any]) -> dict[str, Any]:
    """Keep actionable decisions and evidence limits for low-context sessions."""
    result = dict(plan)
    motion = dict(plan["motionChoreography"])
    motion["sequences"] = [
        {key: seq[key] for key in (
            "id", "purpose", "trigger", "targets", "sequence", "duration",
            "easing", "referenceIds", "timingSource", "reducedMotionFallback",
            "touchAlternative", "keyboardAlternative"
        ) if key in seq}
        for seq in motion["sequences"]
    ]
    result["motionChoreography"] = motion
    result["components"] = {
        **plan["components"],
        "selected": [
            {key: c[key] for key in ("id", "name", "category", "accessTier") if key in c}
            for c in plan["components"]["selected"]
        ],
    }
    return result


def main() -> int:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
        if not isinstance(payload, dict):
            raise ValueError("Input JSON must be an object")
        result = build_creative_plan(payload)
        sys.stdout.write(json.dumps(result, indent=2) + "\n")
        return 0
    except Exception as exc:
        sys.stderr.write(f"Error: {exc}\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
