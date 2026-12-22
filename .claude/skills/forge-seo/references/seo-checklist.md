# Practical SEO Checklist

Load this file when auditing or updating HTML metadata, links, and structured data.

## Core Checks

- **`<html lang>` & viewport:** always present and valid.
- **`<title>`:** unique per page, ~30–60 chars, reflects real page intent from `BRIEF.json`.
- **`<meta name="description">`:** concise ~70–160 chars, plain factual copy, no keyword stuffing.
- **Headings:** exactly one `<h1>`, no skipped levels (`h1 -> h3`).
- **Landmarks:** `<header>`, `<main>`, `<nav>`, `<footer>`.
- **Internal links:** every `#anchor` and relative `.html` link resolves.
- **Images:** descriptive non-empty `alt` text matching actual image content.
- **Canonical URL:** absolute `https://...` URL **only** when production domain is confirmed (never invent a fake live domain).
- **Indexability:** verify `meta name="robots"` does not accidentally block indexing via `noindex`.
- **`robots.txt` & `sitemap.xml`:** include on multi-page production sites once the real origin is known.
- **Structured data (`application/ld+json`):** valid JSON with `@context` and `@type`; include only verified facts — never invent reviews, ratings, addresses, or phone numbers.
- **Hygiene:** zero `Lorem ipsum` or stray placeholder text.