"""Deterministic local search over DESIGNFORGE JSON design catalogs."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.design_knowledge import DOMAINS, SCHEMA_VERSION

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA_DIR = REPO_ROOT / "data" / "design"

STOP_WORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "in",
        "is",
        "it",
        "of",
        "on",
        "or",
        "that",
        "the",
        "this",
        "to",
        "with",
    }
)

MOTION_LEVEL_ORDER = {
    "none": 0,
    "subtle": 1,
    "standard": 2,
    "expressive": 3,
}

TOKEN_RE = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> list[str]:
    """Return deduplicated lowercase query tokens preserving first-seen order."""
    seen: set[str] = set()
    tokens: list[str] = []
    for raw in TOKEN_RE.findall(text.lower()):
        if len(raw) < 2 or raw in STOP_WORDS or raw in seen:
            continue
        seen.add(raw)
        tokens.append(raw)
    return tokens


def load_catalogs(data_dir: Path = DEFAULT_DATA_DIR) -> dict[str, list[dict[str, Any]]]:
    catalogs: dict[str, list[dict[str, Any]]] = {}
    for domain in DOMAINS:
        path = data_dir / f"{domain}.json"
        if not path.is_file():
            raise ValueError(f"Missing catalog file: {path}")
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"Invalid JSON in catalog {path}: {exc}") from exc
        if not isinstance(payload, dict) or payload.get("schemaVersion") != SCHEMA_VERSION:
            raise ValueError(f"Unsupported catalog schemaVersion in {path}")
        entries = payload.get("entries")
        if not isinstance(entries, list):
            raise ValueError(f"Catalog {path} must contain an entries array")
        catalogs[domain] = entries
    return catalogs


def _score_entry(
    domain: str,
    entry: dict[str, Any],
    query_tokens: list[str],
    *,
    framework: str | None = None,
    motion_preference: str | None = None,
    density_preference: str | None = None,
    effect_category: str | None = None,
) -> tuple[int, list[str]]:
    tags = {t.lower() for t in entry.get("tags", []) if isinstance(t, str)}
    contexts = {c.lower() for c in entry.get("contexts", []) if isinstance(c, str)}
    text_blob = " ".join(
        str(entry.get(field, ""))
        for field in ("id", "name", "summary", "reason", "structure", "displayRole", "bodyRole", "effectCategory")
    ).lower()
    text_tokens = set(TOKEN_RE.findall(text_blob))

    score = 0
    matched: list[str] = []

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

    if density_preference and density_preference != "unspecified":
        density_fit = entry.get("densityFit")
        if isinstance(density_fit, list):
            if density_preference in density_fit:
                score += 3
            else:
                score -= 2

    if domain == "motion":
        if effect_category and entry.get("effectCategory") == effect_category:
            score += 5
            if effect_category not in matched:
                matched.append(effect_category)

        if framework and framework != "unknown":
            frameworks = entry.get("frameworks", [])
            if isinstance(frameworks, list):
                if framework in frameworks:
                    score += 2
                elif "html" in frameworks and framework == "node":
                    score += 0
                else:
                    score -= 4

        if motion_preference and motion_preference in MOTION_LEVEL_ORDER:
            entry_level = entry.get("motionLevel", "subtle")
            pref_rank = MOTION_LEVEL_ORDER[motion_preference]
            entry_rank = MOTION_LEVEL_ORDER.get(entry_level, 1)
            if entry_rank == pref_rank:
                score += 4
            elif entry_rank < pref_rank:
                score += 1
            else:
                score -= 3 * (entry_rank - pref_rank)

    return score, matched


def search_catalogs(
    request: dict[str, Any],
    data_dir: Path = DEFAULT_DATA_DIR,
) -> dict[str, Any]:
    if not isinstance(request, dict):
        raise ValueError("Request must be a JSON object")
    if request.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError(f"request.schemaVersion must be {SCHEMA_VERSION}")

    query = request.get("query")
    if not isinstance(query, str) or not query.strip():
        raise ValueError("request.query must be a non-empty string")

    raw_domains = request.get("domains")
    if raw_domains is None:
        domains = list(DOMAINS)
    elif isinstance(raw_domains, list) and all(isinstance(d, str) for d in raw_domains):
        invalid = [d for d in raw_domains if d not in DOMAINS]
        if invalid:
            raise ValueError(f"Unknown domain(s): {', '.join(invalid)}")
        domains = list(raw_domains)
    else:
        raise ValueError("request.domains must be an array of domain names")

    max_results = request.get("maxResults", 3)
    if not isinstance(max_results, int) or isinstance(max_results, bool) or max_results < 1 or max_results > 20:
        raise ValueError("request.maxResults must be an integer between 1 and 20")

    framework = request.get("framework")
    if framework is not None and not isinstance(framework, str):
        raise ValueError("request.framework must be a string or null")

    motion_preference = request.get("motionPreference")
    if motion_preference is not None and not isinstance(motion_preference, str):
        raise ValueError("request.motionPreference must be a string or null")

    density_preference = request.get("densityPreference")
    if density_preference is not None and not isinstance(density_preference, str):
        raise ValueError("request.densityPreference must be a string or null")

    effect_category = request.get("effectCategory")
    if effect_category is not None and not isinstance(effect_category, str):
        raise ValueError("request.effectCategory must be a string or null")

    allow_paid = bool(request.get("allowPaid", False))
    performance_budget = request.get("performanceBudget", "standard")
    if performance_budget not in ("low", "standard"):
        raise ValueError('request.performanceBudget must be "low" or "standard"')

    catalogs = load_catalogs(data_dir)
    query_tokens = tokenize(query)

    results: dict[str, list[dict[str, Any]]] = {}
    for domain in domains:
        scored: list[tuple[int, str, dict[str, Any]]] = []
        for entry in catalogs[domain]:
            score, matched = _score_entry(
                domain,
                entry,
                query_tokens,
                framework=framework,
                motion_preference=motion_preference,
                density_preference=density_preference,
                effect_category=effect_category,
            )
            item: dict[str, Any] = {
                **entry,
                "score": score,
                "matchedTerms": matched,
            }
            if domain == "motion":
                source = entry.get("source", {})
                access_tier = source.get("accessTier") if isinstance(source, dict) else None
                item["entitlementRequired"] = access_tier == "paid" or (
                    access_tier == "mixed" and not allow_paid
                )
                item["deferredForBudget"] = (
                    performance_budget == "low"
                    and (entry.get("performanceCost") == "high" or bool(entry.get("requiresGpu")))
                )
            scored.append((score, str(entry["id"]), item))

        # Deterministic ranking: highest score first, stable ID ascending tie-break.
        scored.sort(key=lambda pair: (-pair[0], pair[1]))
        results[domain] = [pair[2] for pair in scored[:max_results]]

    return {
        "schemaVersion": SCHEMA_VERSION,
        "query": query.strip(),
        "queryTokens": query_tokens,
        "results": results,
    }


def _run_cli() -> int:
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stderr.write(json.dumps({"error": "Expected JSON request on stdin"}) + "\n")
        return 1
    try:
        request = json.loads(raw)
        response = search_catalogs(request)
    except (json.JSONDecodeError, ValueError) as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
        return 1

    sys.stdout.write(json.dumps(response, indent=2, sort_keys=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_run_cli())
