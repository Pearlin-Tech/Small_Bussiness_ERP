"""Deterministic reference-source discovery with strict access honesty."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.design_knowledge import SCHEMA_VERSION
from tools.design_knowledge.search import DEFAULT_DATA_DIR, tokenize

TOKEN_RE = re.compile(r"[a-z0-9-]+")


def load_discovery_sources(data_dir: Path = DEFAULT_DATA_DIR) -> list[dict[str, Any]]:
    path = data_dir / "discovery_sources.json"
    if not path.is_file():
        raise ValueError(f"Missing discovery catalog file: {path}")
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in discovery catalog {path}: {exc}") from exc
    if not isinstance(payload, dict) or payload.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError(f"Unsupported catalog schemaVersion in {path}")
    entries = payload.get("entries")
    if not isinstance(entries, list):
        raise ValueError(f"Discovery catalog {path} must contain an entries array")
    return entries


def discover_references(
    request: dict[str, Any],
    data_dir: Path = DEFAULT_DATA_DIR,
) -> dict[str, Any]:
    if not isinstance(request, dict):
        raise ValueError("Request must be a JSON object")
    if request.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError(f"request.schemaVersion must be {SCHEMA_VERSION}")

    industry = request.get("industry")
    if not isinstance(industry, str) or not industry.strip():
        raise ValueError("request.industry must be a non-empty string")

    audience = request.get("audience") or ""
    if not isinstance(audience, str):
        raise ValueError("request.audience must be a string or null")

    style = request.get("style") or ""
    if not isinstance(style, str):
        raise ValueError("request.style must be a string or null")

    raw_aspects = request.get("aspects", [])
    if not isinstance(raw_aspects, list) or not all(isinstance(a, str) for a in raw_aspects):
        raise ValueError("request.aspects must be an array of strings")
    aspects = [a.strip().lower() for a in raw_aspects if a.strip()]

    max_results = request.get("maxResults", 4)
    if (
        not isinstance(max_results, int)
        or isinstance(max_results, bool)
        or max_results < 1
        or max_results > 10
    ):
        raise ValueError("request.maxResults must be an integer between 1 and 10")

    entries = load_discovery_sources(data_dir)
    industry_tokens = tokenize(industry)
    style_tokens = tokenize(style)
    audience_tokens = tokenize(audience)

    scored: list[tuple[int, str, dict[str, Any]]] = []
    for entry in entries:
        e_industries = {t.lower() for t in entry.get("industries", []) if isinstance(t, str)}
        e_styles = {t.lower() for t in entry.get("styles", []) if isinstance(t, str)}
        e_aspects = {t.lower() for t in entry.get("aspects", []) if isinstance(t, str)}
        summary_tokens = set(TOKEN_RE.findall(str(entry.get("summary", "")).lower()))

        score = 0
        reasons: list[str] = []

        ind_hits = [t for t in industry_tokens if t in e_industries]
        if ind_hits:
            score += 5 * len(ind_hits)
            reasons.append(f"matches industry ({', '.join(ind_hits)})")

        style_hits = [t for t in style_tokens if t in e_styles]
        if style_hits:
            score += 3 * len(style_hits)
            reasons.append(f"matches style ({', '.join(style_hits)})")

        aspect_hits = [a for a in aspects if a in e_aspects]
        if aspect_hits:
            score += 4 * len(aspect_hits)
            reasons.append(f"covers requested aspect(s): {', '.join(aspect_hits)}")

        aud_hits = [t for t in audience_tokens if t in summary_tokens or t in e_industries]
        if aud_hits:
            score += len(aud_hits)
            reasons.append(f"relevant to audience ({', '.join(aud_hits[:3])})")

        # Honest discovery metadata: links are NOT live-inspected by the CLI.
        item = {
            "id": entry["id"],
            "platform": entry["platform"],
            "url": entry["url"],
            "summary": entry["summary"],
            "accessMethod": entry["accessMethod"],
            "apiStatus": entry["apiStatus"],
            "limitations": entry["limitations"],
            "attributionNote": entry["attributionNote"],
            "manualFallback": entry["manualFallback"],
            "inspected": False,
            "inspectionNote": "Discovery link only — not fetched or visually inspected by CLI. Use permitted browser tools or manual screenshots before recording observations in REFERENCES.json.",
            "score": score,
            "reason": "; ".join(reasons) if reasons else "General curated design gallery fallback",
        }
        scored.append((score, str(entry["id"]), item))

    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    results = [pair[2] for pair in scored[:max_results]]

    return {
        "schemaVersion": SCHEMA_VERSION,
        "query": {
            "industry": industry.strip(),
            "audience": audience.strip(),
            "style": style.strip(),
            "aspects": aspects,
        },
        "inspected": False,
        "sources": results,
        "warnings": [
            "Automated scraping is disallowed for listed platforms. Inspect chosen URLs via permitted browsing or ask the developer for screenshots/clips.",
        ],
    }


def _run_cli() -> int:
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stderr.write(json.dumps({"error": "Expected JSON request on stdin"}) + "\n")
        return 1
    try:
        request = json.loads(raw)
        response = discover_references(request)
    except (json.JSONDecodeError, ValueError) as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
        return 1

    sys.stdout.write(json.dumps(response, indent=2, sort_keys=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_run_cli())
