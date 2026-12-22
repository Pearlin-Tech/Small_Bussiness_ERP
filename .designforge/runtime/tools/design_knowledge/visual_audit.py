"""Local design-craft review signals from source text. Rendered review remains necessary."""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any


def _has_vivid_rainbow_palette(css: str) -> bool:
    """Detect common multi-hue purple/pink/cyan rainbow gradient or token clusters."""
    css_lower = css.lower()
    families = {
        "purple": bool(re.search(r"#[6-9a-f][0-5][a-f0-9]{4}\b|\bpurple\b|\bviolet\b|\bindigo\b", css_lower)),
        "magenta": bool(re.search(r"#(?:[d-f][0-9a-f][0-4][0-9a-f][6-9a-f][0-9a-f]|ff00ff|ec4899)\b|\bmagenta\b|\bfuchsia\b", css_lower)),
        "cyan": bool(re.search(r"#00[c-f][0-9a-f]{3}\b|#06b6d4\b|#22d3ee\b|\bcyan\b", css_lower)),
        "neon-green": bool(re.search(r"#(?:00ff|39ff|10b981|22c55e|a3e635)[0-9a-f]{0,2}\b", css_lower)),
    }
    return sum(1 for hit in families.values() if hit) >= 3


def audit_design(
    html: str,
    css: str,
    *,
    references: dict[str, Any] | None = None,
    brief: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Return contextual review prompts, never a visual quality score or automatic fixes."""
    findings: list[dict[str, Any]] = []

    ref_aspects: dict[str, list[str]] = {}
    if isinstance(references, dict):
        for ref in references.get("references", []):
            if not isinstance(ref, dict):
                continue
            rid = str(ref.get("id", "unknown"))
            for aspect in ref.get("governs", []):
                if isinstance(aspect, str):
                    ref_aspects.setdefault(aspect, []).append(rid)

    def add(kind: str, evidence: str, question: str, when_it_fits: str, aspect: str | None = None) -> None:
        item: dict[str, Any] = {
            "kind": kind,
            "evidence": evidence,
            "reviewQuestion": question,
            "whenItFits": when_it_fits,
        }
        if aspect and aspect in ref_aspects:
            item["referenceIds"] = sorted(set(ref_aspects[aspect]))
        findings.append(item)

    if re.search(r"(?:repeating-)?(?:radial|conic|linear)-gradient\s*\(", css, re.I):
        add(
            "gradient",
            "CSS gradient",
            "Does each gradient serve the brand or image legibility scrim rather than acting as filler?",
            "Acceptable for subtle photo readability scrims, calm atmospheric fades, or an explicit brand gradient.",
            "color",
        )
    if re.search(r"repeating-linear-gradient\s*\(", css, re.I) or re.search(r"background(?:-image)?\s*:[^;{}]*linear-gradient[^;{}]*(?:transparent\s+\d+%|45deg|-45deg)", css, re.I):
        add(
            "decorative-stripes",
            "Repeating or angled stripe gradient background",
            "Do these decorative stripes reinforce the brand texture or add unnecessary background noise?",
            "Fits explicit print/editorial hazard motifs, drafting grids, or subtle brand wallpaper.",
            "art-direction",
        )
    if _has_vivid_rainbow_palette(css):
        add(
            "rainbow-palette",
            "Multiple vivid neon/rainbow hue families detected",
            "Is this multi-hue vivid palette grounded in the brand or reference rather than a default AI look?",
            "Fits explicitly playful, creative-campaign, or data-visualization briefs where color distinguishes categories.",
            "color",
        )
    if len(re.findall(r"box-shadow\s*:", css, re.I)) >= 3:
        add(
            "shadow",
            "Repeated box-shadow declarations",
            "Do shadows establish meaningful elevation or flatten into muddy noise?",
            "Fits layered modal/drawer/workbench elevation when kept restrained and directional.",
            "spacing",
        )
    if re.search(r"backdrop-filter\s*:", css, re.I):
        add(
            "glass",
            "CSS backdrop-filter",
            "Does translucency preserve >=4.5:1 text contrast and serve the composition?",
            "Fits sticky headers floating gently over photography or quiet overlays.",
            "art-direction",
        )
    if re.search(r"font-family\s*:[^;{}]*(?:Inter|Geist|Space Grotesk)", css, re.I):
        add(
            "type",
            "Common interface font",
            "Is the type hierarchy distinctive for this brief?",
            "Fits dense SaaS consoles, dashboards, or explicit brand-font locks.",
            "typography",
        )
    if re.search(r"(?:repeat\(\s*3\s*,|grid-template-columns\s*:[^;{}]*1fr\s+1fr\s+1fr)", css, re.I):
        add(
            "grid",
            "Three-column grid",
            "Is this grouping appropriate to the content or a repeated default card template?",
            "Fits genuinely equal 3-item specs, policies, or comparison sets without decorative filler cards.",
            "layout",
        )
    if re.search(r"grid-auto-flow\s*:\s*dense", css, re.I) or len(re.findall(r"grid-column\s*:\s*span\s+\d+", css, re.I)) >= 3:
        add(
            "bento-grid",
            "Dense/multi-span Bento grid pattern",
            "Does each cell size reflect real content priority rather than trendy box packing?",
            "Fits curated feature summaries or editorial showcases with genuinely varied media ratios.",
            "layout",
        )
    radii_hits = re.findall(r"border-radius\s*:\s*(?:([2-9]\d)px|([2-9](?:\.\d+)?|\d{2,}(?:\.\d+)?)rem)", css, re.I)
    if len(radii_hits) >= 4:
        add(
            "excessive-radius",
            f"Repeated large border-radius values ({len(radii_hits)} occurrences)",
            "Do large rounded corners match the brand voice or soften architectural precision excessively?",
            "Fits playful consumer apps, soft wellness brands, or intentional circular apertures/pills.",
            "components",
        )
    if re.search(r"radial-gradient\s*\([^)]*(?:1px|2px)\s*,", css, re.I) or re.search(r"[✨🚀⚡🔥🎯💡🎉]", html):
        add(
            "decorative-symbols",
            "Decorative emoji, sparkle glyph, or dot-grid background pattern",
            "Do these decorative marks add real meaning or just visual noise?",
            "Fits explicit playful micro-copy or developer canvas backgrounds when very faint.",
            "copy",
        )
    checkmarks = len(re.findall(r"[✓✔✅]", html))
    if checkmarks >= 3:
        add(
            "repetitive-checkmarks",
            f"Repeated checkmark glyphs ({checkmarks} occurrences)",
            "Do repeated checkmarks help scan real comparisons or mimic default feature-list templates?",
            "Fits honest comparison matrices, eligibility checklists, or verified status rows.",
            "copy",
        )
    if re.search(r"(?:wb-dots|window-dots|terminal-dots|mac-dots)", html + " " + css, re.I) and re.search(r"<pre\b|<code\b", html, re.I):
        add(
            "generic-terminal-mockup",
            "Window-dots terminal/console mockup framing",
            "Does the faux window chrome represent a genuine product workflow or feel like a generic dev-tool trope?",
            "Fits interactive CLI/API/webhook demos when the console actually responds to user input.",
            "components",
        )
    if re.search(r"transition\s*:|animation\s*:", css, re.I):
        add(
            "motion",
            "CSS motion declarations",
            "Check actual scroll, hover, focus and reduced-motion behavior in a browser.",
            "Expected for interactive sites when motion serves continuity, feedback, or storytelling.",
            "motion",
        )
    if re.search(r"transition\s*:\s*all\b", css, re.I):
        add(
            "motion-properties",
            "transition: all",
            "Which properties actually need to animate?",
            "Rarely desirable; replace with explicit compositor-safe properties (transform, opacity, border-color, color).",
            "motion",
        )
    hover_transforms = re.findall(r":hover[^{]*\{[^}]*transform\s*:[^}]*(?:scale\(\s*1\.(?:0[8-9]|[1-9]\d*)|rotate\()", css, re.I | re.S)
    if len(hover_transforms) >= 2:
        add(
            "purposeless-hover",
            "Multiple pronounced hover scale/rotate transforms",
            "Do hover zooms/rotations clarify clickability without feeling jittery?",
            "Fits expressive portfolio plates or physical card decks with gentle amplitude and touch fallback.",
            "interaction",
        )
    all_hover_effects = re.findall(r":hover[^{]*\{[^}]*(?:transform|box-shadow)\s*:", css, re.I | re.S)
    if len(all_hover_effects) >= 3:
        add(
            "repeated-hover-effects",
            f"Repeated hover transform/shadow rules ({len(all_hover_effects)} occurrences)",
            "Are hover treatments applied selectively to interactive targets or repeated mechanically across static wrappers?",
            "Fits consistent card/button affordances when amplitude stays restrained and touch alternatives exist.",
            "interaction",
        )
    if re.search(r"testimonial", html, re.I):
        add(
            "testimonial",
            "Testimonial text or markup",
            "Are quotes authentic and approved for use?",
            "Acceptable only when backed by real attributed client/user quotes.",
            "copy",
        )
    if re.search(r"lorem ipsum|placeholder\s+screenshot|fake\s+logo", html, re.I):
        add(
            "fake-product-proof",
            "Placeholder copy or fake product-proof marker",
            "Replace placeholder proof with real product visuals or honest pending-asset plates.",
            "Acceptable only inside clearly labeled internal wireframes.",
            "photography",
        )
    if re.search(r"\bstarter\b", html, re.I) and re.search(r"\bpro\b|\bteam\b", html, re.I) and re.search(r"\benterprise\b|\bscale\b", html, re.I):
        add(
            "pricing-template",
            "Three-tier Starter/Pro(Team)/Enterprise(Scale) pricing pattern",
            "Does this tier structure match the actual product's packaging or feel defaulted?",
            "Fits SaaS briefs with real three-tier self-serve pricing.",
            "layout",
        )
    if re.search(r"\b(?:unlock the power|supercharge|revolutionize|game-?changing|elevate your|seamless experience|all-in-one platform)\b", html, re.I):
        add(
            "marketing-cliche",
            "Generic marketing cliché phrase",
            "Can this claim be replaced with concrete, specific product or hospitality language?",
            "Rarely desirable; prefer factual outcomes and crisp human phrasing.",
            "copy",
        )
    em_dash_count = html.count("—") + len(re.findall(r"&mdash;", html, re.I))
    if em_dash_count >= 3:
        add(
            "excessive-em-dashes",
            f"Frequent em dashes ({em_dash_count} occurrences)",
            "Do repeated em dashes create robotic cadence? Consider periods, commas, or tighter phrasing.",
            "Acceptable in long-form editorial writing when used intentionally and sparingly.",
            "copy",
        )
    elif re.search(r"—|not\s+[^.!?]{1,50},\s*(?:it(?:'s| is)|but)\b", html, re.I):
        add(
            "copy",
            "Em dash or contrast phrasing",
            "Does the copy sound natural for this audience and avoid repetitive phrasing?",
            "Acceptable sparingly in editorial prose when cadence feels intentional.",
            "copy",
        )

    motion_pref = brief.get("motionPreference") if isinstance(brief, dict) else None
    return {
        "schemaVersion": 1,
        "scope": "contextual source-level design prompts",
        "renderedReview": "UNVERIFIED",
        "motionPreference": motion_pref,
        "referenceCount": len(references.get("references", [])) if isinstance(references, dict) else 0,
        "findings": findings,
    }


def main() -> None:
    if len(sys.argv) == 1 and not sys.stdin.isatty():
        raw = sys.stdin.read()
        try:
            req = json.loads(raw)
            if not isinstance(req, dict):
                raise ValueError("Request must be a JSON object")
            html = req.get("html", "")
            css = req.get("css", "")
            if not isinstance(html, str) or not isinstance(css, str):
                raise ValueError("request.html and request.css must be strings")
            result = audit_design(
                html,
                css,
                references=req.get("references") if isinstance(req.get("references"), dict) else None,
                brief=req.get("brief") if isinstance(req.get("brief"), dict) else None,
            )
        except (json.JSONDecodeError, ValueError) as exc:
            sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
            raise SystemExit(1)
        print(json.dumps(result, indent=2))
        return

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--html", type=Path, required=True)
    parser.add_argument("--css", type=Path, required=True)
    args = parser.parse_args()
    try:
        result = audit_design(args.html.read_text(encoding="utf-8"), args.css.read_text(encoding="utf-8"))
    except OSError as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
