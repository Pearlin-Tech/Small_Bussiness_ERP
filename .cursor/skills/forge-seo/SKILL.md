---
name: forge-seo
description: >-
  Audit and improve practical page-level SEO including titles, meta
  descriptions, semantic headings, canonical URLs, internal links, image alt
  text, structured data, robots/sitemap files, and indexability without
  fabricating business facts. Use before launching or verifying websites.
license: MIT
metadata:
  version: "0.1.0"
---

# DESIGNFORGE — Practical SEO (`forge-seo`)

Audit real HTML pages and site metadata cleanly while preserving existing SEO settings and avoiding fabricated business facts or schema.

## CLI Command

Locate `<cli>` via `designforge` on `PATH` or `node <this-skill>/../../../dist/cli.js`:

```bash
node <cli> seo check --root <project-path> [--entry <page.html>] [--site-url <https://domain>]
```

## Workflow

1. **Run the static SEO check**  
   Execute `seo check --root <project-path>`. Read [references/seo-checklist.md](./references/seo-checklist.md) for guidelines on metadata length, heading outlines, structured data, and indexability.

2. **Preserve existing settings & avoid fabrication**  
   - Never overwrite existing canonical URLs, `robots.txt`, or verified JSON-LD unless fixing a confirmed bug requested by the developer.
   - **Never fabricate** addresses, phone numbers, star ratings, pricing, client reviews, or production domains inside canonicals, sitemaps, or `application/ld+json`.
   - For demo/local builds without a confirmed production domain, keep canonicals/sitemaps clearly warned or marked placeholder rather than inventing a live origin.

3. **Fix actionable issues**  
   Address `fail` and high-value `warn` items:
   - Unique `<title>` (`~30-60` chars) and `<meta name="description">` (`~70-160` chars) matching `BRIEF.json` page intent
   - Single primary `<h1>`, logical heading outline, semantic `<header>`/`<main>`/`<footer>`, `lang`, viewport meta
   - Working internal links and descriptive non-empty `alt` text on every image
   - Valid JSON-LD (`@context` + `@type`) only for factual confirmed entities

4. **Rerun & report**  
   Rerun `seo check --root <project-path>` after edits and note static-check limitations honestly (no live indexing/backlink/JS-injected meta verification).

## Token Discipline

- Open [references/seo-checklist.md](./references/seo-checklist.md) only when fixing or authoring SEO metadata/schema.