# Changelog

## 0.3.0 — 2026-12-05

### Added

- YAML front matter with source URL, author, date and site (optional).
- GFM tables, strikethrough and task lists through `turndown-plugin-gfm`.
- Fenced code blocks with language detection, preserved across Readability.
- Absolute links and images, lazy-image (`data-src` / `srcset`) resolution.
- "Copy" action in the popup.
- `Alt+Shift+M` command and a page context menu entry.
- Shared design tokens, redesigned options page, dark mode.
- CI workflow, packaging script, browser extraction harness, privacy notice.
- Chrome Web Store API v2 release workflow, OAuth refresh-token helper and
  version bump script.
- Store listing assets: three 1280×800 screenshots and a 440×280 promo tile.

### Changed

- Extraction modes now match their labels: **Article only** skips site
  processors and the heuristic extractor; **Whole page** skips Readability.
- Readability runs on a document clone, so fallbacks no longer see a stripped
  page.
- Short Readability results are compared with the other strategies before they
  are accepted.
- Settings defaults live in `src/shared.js` only.
- Chrome permissions narrowed: the unused `tabs` permission was removed.

### Fixed

- Same-tab re-injection no longer throws on `const` redeclaration.
- Injection, file and page errors are translated into actionable messages.
- Conversion timeouts and closed tabs no longer leave the popup hanging.
- Vendored Readability updated to 0.6.0 and Turndown to 7.2.0.

## 0.2.1 — 2026-12-05

- Fixed the injected Readability path.
- Added regression tests for injection paths and imports.

## 0.2.0

- Three-tier extraction strategy (site processors, Readability, heuristic).
- Options for extraction mode, excluded tags and site processors.

## 0.1.0

- Initial popup that converts the current page with Turndown.