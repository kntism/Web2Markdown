# Store listing copy

Use this when updating the Chrome Web Store listing. The API cannot change
listing fields; paste these in the Developer Dashboard.

## Name

Web2Markdown

## Summary (132 characters max)

Convert any page to clean Markdown with tables, code and source metadata. Download or copy in one click. Runs locally.

## Detailed description

Web2Markdown turns the page you are reading into a clean Markdown file you can
keep, search, or hand to an LLM.

**Clean output, not page soup**

- GFM tables, fenced code blocks with language, lists and quotes
- Relative links and images resolved to absolute URLs
- Lazy-loaded images found through `data-src` and `srcset`
- Optional YAML front matter with title, source URL, author, date and site
- Optional metadata can be turned off in Settings

**Download or copy**

- Save a `.md` file or copy the Markdown to the clipboard
- `Alt+Shift+M` converts without opening the popup
- Right-click a page and choose "Convert page to Markdown"

**Choose how pages are read**

- Smart: site processor → Readability → heuristic → whole page
- Article only: Readability with a whole-page fallback
- Whole page: body text with excluded tags removed
- Per-site processors, currently including X / Twitter

**Private by design**

Everything runs on your device. No network requests, no analytics, no remote
code. Settings are stored with `chrome.storage.sync`; page content is only
processed when you invoke the extension.

**Limitations**

Paywalls, infinite scroll, canvas-only pages and Chrome internal pages can
produce partial or no output. The X / Twitter processor captures the main post;
long threads may be partial.

## Category

Productivity

## Language

English. Add a `zh-CN` listing if you localize the UI.

## Permission justifications

- **activeTab** — reads the page only after the user invokes the extension.
- **scripting** — injects the local extractor into that page.
- **storage** — saves extension settings.
- **contextMenus** — adds the right-click "Convert page to Markdown" entry.
- **downloads** — saves the generated file for the shortcut and context menu.

Single purpose: converts the current web page into a Markdown file.

Remote code: none. All scripts are packaged with the extension.

Data collection: none. See `PRIVACY.md`.

## Privacy policy URL

Host `PRIVACY.md` and enter the URL. For example:
`https://github.com/kntism/Web2Markdown/blob/main/PRIVACY.md`

## Graphic assets

Upload from `store/` in this order:

1. `screenshot-1.png`
2. `screenshot-2.png`
3. `screenshot-3.png`
4. `promo-440x280.png`

See `store/README.md` for sizes and alt text.