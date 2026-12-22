"""Deterministic motion choreography planner and image crop-suitability checker."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.design_knowledge import SCHEMA_VERSION
from tools.design_knowledge.profiles import resolve_project_profile

TIMING_EVIDENCE_RE = re.compile(r"\b\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds?)\b", re.I)
EASING_EVIDENCE_RE = re.compile(r"(?:\bcubic-bezier\([^)]+\)|\b(?:ease(?:-in|-out|-in-out)?|spring|linear)\b)", re.I)


def _parse_ratio(value: Any) -> float | None:
    if isinstance(value, (int, float)) and value > 0:
        return float(value)
    if isinstance(value, str) and ":" in value:
        parts = value.split(":", 1)
        try:
            w, h = float(parts[0].strip()), float(parts[1].strip())
            if w > 0 and h > 0:
                return w / h
        except ValueError:
            return None
    return None


def check_image_crops(assets: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Evaluate image aspect ratios against container targets using stdlib math."""
    results: list[dict[str, Any]] = []
    for asset in assets:
        if not isinstance(asset, dict):
            continue
        aid = str(asset.get("id", "unknown"))
        src_ratio = _parse_ratio(asset.get("aspectRatio"))
        target_ratio = _parse_ratio(asset.get("targetRatio")) or src_ratio
        shape = str(asset.get("cropShape", "rect")).lower()
        is_circular = shape == "circle" or "circle" in str(asset.get("crop", "")).lower()

        if src_ratio is None or target_ratio is None:
            results.append(
                {
                    "id": aid,
                    "status": "unknown",
                    "drift": None,
                    "recommendation": "Specify aspectRatio (e.g. 16:9) to validate responsive crop fit.",
                }
            )
            continue

        drift = round(abs(src_ratio - target_ratio), 2)
        if is_circular and drift > 0.25:
            status = "circular-mask-intentional"
            rec = "Circular aperture mask intentionally crops edges; ensure subject sits centered with breathing room."
        elif drift <= 0.15:
            status = "clean"
            rec = "Natural aspect ratio aligns closely with container."
        elif drift <= 0.4:
            status = "moderate-crop"
            rec = "Set object-position carefully around the focal subject and verify desktop/mobile crops visually."
        else:
            status = "heavy-crop"
            rec = "Generate or supply a dedicated image matching the container aspect ratio (avoid stretching 16:9 into tall vertical frames or 4:3 into wide banners)."

        results.append(
            {
                "id": aid,
                "status": status,
                "sourceRatio": round(src_ratio, 2),
                "targetRatio": round(target_ratio, 2),
                "drift": drift,
                "recommendation": rec,
            }
        )
    return results


def _match_evidence_for_aspects(
    references: dict[str, Any] | None,
    aspects: tuple[str, ...],
) -> dict[str, Any]:
    """
    Strictly evaluate whether supplied references establish *specific* timing/easing values.
    Only marks observed-video when an inspected video-frames reference governing a matching
    aspect actually records numeric timing (ms/s) or explicit easing evidence.
    """
    if not isinstance(references, dict):
        return {
            "referenceIds": [],
            "timingSource": "inferred-default",
            "easingSource": "inferred-default",
            "observedEvidence": [],
        }

    matched_ids: list[str] = []
    observed_evidence: list[str] = []
    has_timing = False
    has_easing = False

    for ref in references.get("references", []):
        if not isinstance(ref, dict):
            continue
        governs = [str(a) for a in ref.get("governs", []) if isinstance(a, str)]
        if not any(a in governs for a in aspects):
            continue
        rid = str(ref.get("id", "unknown"))
        matched_ids.append(rid)

        is_video_frames = (
            ref.get("sourceType") == "video"
            and ref.get("inspectionMethod") == "video-frames"
            and ref.get("accessStatus") == "inspected"
        )
        if not is_video_frames:
            continue

        for obs in ref.get("observations", []):
            if not isinstance(obs, dict):
                continue
            obs_aspect = str(obs.get("aspect", ""))
            detail = str(obs.get("detail", ""))
            if obs_aspect not in aspects:
                continue
            if TIMING_EVIDENCE_RE.search(detail):
                has_timing = True
                observed_evidence.append(f"{rid}: {detail}")
            if EASING_EVIDENCE_RE.search(detail):
                has_easing = True
                if f"{rid}: {detail}" not in observed_evidence:
                    observed_evidence.append(f"{rid}: {detail}")

    return {
        "referenceIds": sorted(set(matched_ids)),
        "timingSource": "observed-video" if has_timing else "inferred-default",
        "easingSource": "observed-video" if has_easing else "inferred-default",
        "observedEvidence": observed_evidence,
    }


def _build_sequence(
    base: dict[str, Any],
    references: dict[str, Any] | None,
    aspects: tuple[str, ...],
) -> dict[str, Any]:
    ev = _match_evidence_for_aspects(references, aspects)
    inferred_defaults: list[str] = []
    if ev["timingSource"] != "observed-video":
        inferred_defaults.append("duration (no inspected video-frames timing evidence)")
    if ev["easingSource"] != "observed-video":
        inferred_defaults.append("easing (no inspected video-frames easing evidence)")

    return {
        **base,
        "referenceId": ev["referenceIds"][0] if ev["referenceIds"] else None,
        "referenceIds": ev["referenceIds"],
        "timingSource": ev["timingSource"],
        "easingSource": ev["easingSource"],
        "observedEvidence": ev["observedEvidence"],
        "inferredDefaults": inferred_defaults,
    }


def _choreography_library(
    motion_level: str,
    project_types: list[str],
    budget: str,
    references: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    is_expressive = motion_level == "expressive"
    is_standard_or_up = motion_level in ("standard", "expressive")
    allow_3d = is_expressive and budget != "low"

    sequences: list[dict[str, Any]] = [
        _build_sequence(
            {
                "id": "seq-hover-press",
                "category": "hover-press",
                "purpose": "Confirm interactive controls cleanly without visual noise.",
                "trigger": "pointer hover, keyboard :focus-visible, pointer :active",
                "targets": "buttons, nav links, interactive cards",
                "initialState": "resting border/color/opacity",
                "finalState": "accent border/tint + subtle -1px/1px press shift",
                "sequence": "instant focus ring -> color/border shift",
                "stagger": "none",
                "duration": "140ms-180ms" if motion_level != "none" else "0ms",
                "easing": "cubic-bezier(0.25, 0.1, 0.25, 1)",
                "scrollRelationship": "none",
                "reducedMotionFallback": "Instant color/border/focus outline change only.",
                "touchAlternative": ":active tint swap with >=44px tap targets; never hide labels on hover.",
                "keyboardAlternative": "Visible :focus-visible ring on Tab navigation.",
                "performanceConsiderations": "Compositor-safe color/border/transform only; never transition: all.",
                "candidateSources": ["Original CSS", "Vengeance UI (verify per item)"],
            },
            references,
            ("interaction", "motion"),
        )
    ]

    if motion_level == "none":
        return sequences

    sequences.append(
        _build_sequence(
            {
                "id": "seq-fullbleed-bg-reveal",
                "category": "full-bleed-background",
                "purpose": "Ground the hero atmosphere smoothly while keeping headline text readable immediately.",
                "trigger": "initial viewport mount + gentle scroll exit",
                "targets": ".hero-media background image layer",
                "initialState": "opacity: 1, scale(1) (never blank while loading)",
                "finalState": "subtle translateY(+6%) on scroll exit",
                "sequence": "instant visible plate + scrim -> passive scroll offset",
                "stagger": "none",
                "duration": "continuous scroll-linked (clamped)",
                "easing": "linear (scroll-mapped, clamped)",
                "scrollRelationship": "tracks window scrollY up to 1.2 * viewportHeight",
                "reducedMotionFallback": "Static background frame at transform: none.",
                "touchAlternative": "Native vertical scroll; clamp offset to avoid mobile edge gaps.",
                "keyboardAlternative": "Skip link jumps past full-bleed hero without focus trap.",
                "performanceConsiderations": "Bleed inset -6% so GPU translate3d never exposes gaps; disable on low budget if janky.",
                "candidateSources": ["Original CSS/JS", "Animmaster (verify item rights)"],
            },
            references,
            ("photography", "art-direction", "scroll", "motion"),
        )
    )

    if "portfolio" in project_types or "agency" in project_types:
        sequences.append(
            _build_sequence(
                {
                    "id": "seq-text-mask-entrance",
                    "category": "text-mask-stagger",
                    "purpose": "Establish confident editorial hierarchy on initial viewport load.",
                    "trigger": "initial mount (plus optional replay button)",
                    "targets": "hero display headline lines",
                    "initialState": "opacity: 0, translateY(16px) clipped inside line wrapper",
                    "finalState": "opacity: 1, translateY(0)",
                    "sequence": "line 1 -> line 2 -> line 3",
                    "stagger": "70ms per line",
                    "duration": "480ms-540ms",
                    "easing": "cubic-bezier(0.22, 1, 0.36, 1)",
                    "scrollRelationship": "above-the-fold only (plays once)",
                    "reducedMotionFallback": "Render final headline immediately at opacity: 1.",
                    "touchAlternative": "Auto-plays once on load; no hover required.",
                    "keyboardAlternative": "Full heading text remains intact for screen readers.",
                    "performanceConsiderations": "Transform and opacity only; avoid blur/filter animations on low budget.",
                    "candidateSources": ["Original CSS", "React Bits (SplitText/BlurText — verify license)"],
                },
                references,
                ("typography", "motion"),
            )
        )
        sequences.append(
            _build_sequence(
                {
                    "id": "seq-orbital-gallery",
                    "category": "circular-orbital-gallery",
                    "purpose": "Turn portfolio project browsing into a memorable spatial instrument.",
                    "trigger": "Prev/Next click, card click, ArrowLeft/ArrowRight, or wheel threshold",
                    "targets": "orbital project plates (.orbit-card) and central active readout",
                    "initialState": "indexed radial angles around elliptical orbit",
                    "finalState": "next plate rotated into active scale=1.12 focal slot",
                    "sequence": "update active index -> rotate transforms -> cross-fade central title/index",
                    "stagger": "none (synchronized rotation)",
                    "duration": "520ms-560ms",
                    "easing": "cubic-bezier(0.22, 1, 0.36, 1)",
                    "scrollRelationship": "wheel steps discrete index on desktop only (throttled)",
                    "reducedMotionFallback": "Instant active-card swap with zero rotational travel.",
                    "touchAlternative": "Tap plates or Prev/Next buttons; collapses to 2-column grid <=820px.",
                    "keyboardAlternative": "ArrowLeft/ArrowRight step index; Enter/Space opens study dialog.",
                    "performanceConsiderations": "GPU-composited transform/opacity only; zero WebGL dependency.",
                    "candidateSources": ["Original CSS/JS Orbital Pattern", "Skiper UI (verify entitlement)"],
                },
                references,
                ("layout", "interaction", "motion"),
            )
        )

    if "hospitality" in project_types or "editorial" in project_types or is_standard_or_up:
        sequences.append(
            _build_sequence(
                {
                    "id": "seq-pinned-scene",
                    "category": "pinned-scroll-narrative",
                    "purpose": "Connect architectural photography chapters sequentially while keeping visual grounding.",
                    "trigger": "passive scroll + IntersectionObserver chapter threshold (0.45)",
                    "targets": "sticky .chapter-plate frames and chapter counter",
                    "initialState": "chapter 01 plate opacity: 1, counter 01 / N",
                    "finalState": "active chapter plate opacity: 1, counter updated",
                    "sequence": "chapter enters threshold -> cross-fade plate -> update counter",
                    "stagger": "none",
                    "duration": "480ms-520ms cross-fade",
                    "easing": "cubic-bezier(0.25, 0.1, 0.25, 1)",
                    "scrollRelationship": "sticky visual column stays pinned across sibling chapters on desktop",
                    "reducedMotionFallback": "Disable cross-fade animation; render plates and copy statically.",
                    "touchAlternative": "Native vertical scroll; unpins into stacked image+copy pairs <=960px.",
                    "keyboardAlternative": "Skip link and anchor nav jump directly to chapters without scroll lock.",
                    "performanceConsiderations": "Passive listener + opacity only; avoid layout reflows inside scroll handler.",
                    "candidateSources": ["Original CSS/JS Narrative Pattern", "Animmaster (verify item rights)"],
                },
                references,
                ("scroll", "layout", "motion"),
            )
        )

    sequences.append(
        _build_sequence(
            {
                "id": "seq-page-view-transition",
                "category": "page-transition",
                "purpose": "Maintain spatial orientation across filters, dialogs, and route swaps.",
                "trigger": "filter click, case-study trigger, or route navigation",
                "targets": "active panel, filtered cards, native <dialog>",
                "initialState": "previous view or closed dialog",
                "finalState": "updated filtered state or open modal with focus moved inside",
                "sequence": "View Transition cross-fade (catch AbortError on rapid clicks) -> focus management",
                "stagger": "none",
                "duration": "220ms-280ms",
                "easing": "cubic-bezier(0.22, 1, 0.36, 1)",
                "scrollRelationship": "preserve scroll position on filter/dialog close",
                "reducedMotionFallback": "Instant DOM swap with zero transition.",
                "touchAlternative": "Immediate tap response; backdrop click and close button dismiss dialog.",
                "keyboardAlternative": "Escape closes dialog and returns focus to the triggering button.",
                "performanceConsiderations": "Use native View Transitions progressively; wrap rejections cleanly.",
                "candidateSources": ["Original View Transitions API", "Motion AnimatePresence + MotionConfig"],
            },
            references,
            ("interaction", "motion"),
        )
    )

    if allow_3d:
        sequences.append(
            _build_sequence(
                {
                    "id": "seq-selective-3d",
                    "category": "selective-3d-scene",
                    "purpose": "Provide hero spatial depth strictly when the brief explicitly calls for WebGL/3D.",
                    "trigger": "mount / gentle pointer drift",
                    "targets": "lazy-loaded canvas scene with static poster fallback",
                    "initialState": "static 16:9 poster image visible immediately",
                    "finalState": "interactive 3D canvas fading in smoothly when ready",
                    "sequence": "render poster -> lazy hydrate canvas -> cross-fade",
                    "stagger": "none",
                    "duration": "400ms fade-in",
                    "easing": "cubic-bezier(0.25, 0.1, 0.25, 1)",
                    "scrollRelationship": "pause animation loop off-screen via IntersectionObserver",
                    "reducedMotionFallback": "Keep static 16:9 poster image; do not mount WebGL loop.",
                    "touchAlternative": "Static or gentle auto-drift poster on low-power touch devices.",
                    "keyboardAlternative": "Never block keyboard navigation with canvas focus traps.",
                    "performanceConsiderations": "High GPU cost; defer on performanceBudget='low' or non-expressive briefs.",
                    "candidateSources": ["React Bits WebGL pointer (verify license & bundle size)"],
                },
                references,
                ("art-direction", "motion"),
            )
        )

    return sequences


def plan_motion_and_crops(request: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(request, dict):
        raise ValueError("Request must be a JSON object")
    if request.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError(f"request.schemaVersion must be {SCHEMA_VERSION}")

    brief = request.get("brief") if isinstance(request.get("brief"), dict) else None
    references = request.get("references") if isinstance(request.get("references"), dict) else None
    design_system = request.get("designSystem") if isinstance(request.get("designSystem"), dict) else None
    assets_doc = request.get("assets") if isinstance(request.get("assets"), dict) else None
    budget = request.get("performanceBudget", "standard")
    if budget not in ("low", "standard"):
        raise ValueError('request.performanceBudget must be "low" or "standard"')

    profile = resolve_project_profile(
        {
            "schemaVersion": SCHEMA_VERSION,
            "query": request.get("query") or "",
            "brief": brief,
            **({"projectTypes": request["projectTypes"]} if isinstance(request.get("projectTypes"), list) else {}),
        }
    )
    project_types = profile["projectTypes"]

    motion_level = None
    if isinstance(design_system, dict) and isinstance(design_system.get("motion"), dict):
        motion_level = design_system["motion"].get("level")
    if not motion_level and isinstance(brief, dict):
        pref = brief.get("motionPreference")
        if pref and pref != "unspecified":
            motion_level = pref
    if not motion_level:
        motion_level = str(profile["guidance"]["motion"].get("defaultLevel", "subtle"))

    sequences = _choreography_library(str(motion_level), project_types, budget, references)

    any_observed_timing = any(s["timingSource"] == "observed-video" for s in sequences)
    all_ref_ids = sorted({rid for s in sequences for rid in s["referenceIds"]})

    raw_assets = []
    if isinstance(assets_doc, dict) and isinstance(assets_doc.get("assets"), list):
        raw_assets = assets_doc["assets"]
    elif isinstance(request.get("imageChecks"), list):
        raw_assets = request["imageChecks"]

    return {
        "schemaVersion": SCHEMA_VERSION,
        "projectTypes": project_types,
        "motionLevel": motion_level,
        "performanceBudget": budget,
        "timingSource": "observed-video" if any_observed_timing else "inferred-default",
        "referenceIds": all_ref_ids,
        "sequences": sequences,
        "imageCrops": check_image_crops(raw_assets),
        "warnings": (
            [
                "No inspected video-frames observation established specific timing/duration values; sequences remain marked inferred-default."
            ]
            if not any_observed_timing
            else []
        ),
    }


def _run_cli() -> int:
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stderr.write(json.dumps({"error": "Expected JSON request on stdin"}) + "\n")
        return 1
    try:
        request = json.loads(raw)
        response = plan_motion_and_crops(request)
    except (json.JSONDecodeError, ValueError) as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
        return 1
    sys.stdout.write(json.dumps(response, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_run_cli())
