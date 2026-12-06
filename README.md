# Web2Markdown

Turn the page you are reading into a clean Markdown file — or copy it straight
to the clipboard — without sending anything to a server.

![Web2Markdown popup](docs/screenshots/popup.png)

**Why I built it:** when I want an LLM to summarize a page, it often cannot read
the page itself. Downloading the content as Markdown gives the model something
it can actually parse, and keeps the result on my own machine.

## Features

- Four extraction strategies: site processor → Readability → heuristic → whole page
- GFM tables, fenced code blocks with language, absolute links and images
- Lazy-loaded images (`data-src`, `srcset`) are resolved; `data:` images are dropped
- Optional YAML front matter with title, source URL, author, date and site
- Download a `.md` file or copy the Markdown from the popup
- Keyboard shortcut and right-click context menu
- Per-site processor switches
- Light and dark themes
- No network requests, no analytics, no remote code

## Installation

### From a release

Download the latest `web2markdown-<version>.zip` from GitHub Releases, unpack it,
then load the folder as described below.

### From source

1. Clone the repository:
   `git clone https://github.com/kntism/Web2Markdown.git`
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder.
4. Pin the extension if you want the toolbar button.

There is no build step. Edit the files and press **Reload** on
`chrome://extensions/`.

## Usage

- **Toolbar button**: choose **Download .md** or **Copy**. The status line shows
  which extractor produced the result (`readability`, `generic`,
  `Twitter/X Articles`, …).
- **Keyboard shortcut**: `Alt+Shift+M` converts the active page without opening
  the popup. Change it at `chrome://extensions/shortcuts`.
- **Context menu**: right-click a page and choose **Convert page to Markdown**.
- **Settings**: click the gear in the popup, or open the extension's options.

## Output

The file starts with optional front matter, then the article:

````markdown
---
title: "Building a Startup Runway Calculator"
source: "https://example.com/runway-calculator"
author: "Jane Doe"
published: "2024-05-01"
site: "Example Engineering"
extracted: "2026-12-05"
---

# Building a Startup Runway Calculator

| Item | Monthly cost |
| --- | --- |
| Salaries | $42,000 |

```js
const runway = cash / burn;
```
````

Front matter can be turned off in Settings. Relative URLs are converted to
absolute URLs so images and links still work after the file leaves the page.

## Extraction modes

| Mode | Chain | When to use |
| --- | --- | --- |
| **Smart** (default) | Site processor → Readability → heuristic → whole page | Most pages. Short Readability results are compared with the fallbacks before they are accepted. |
| **Article only** | Readability → whole page | Blog posts and news articles. Skips site processors and the heuristic extractor. |
| **Whole page** | Body text with excluded tags removed | Documentation, dashboards and pages where Readability picks the wrong container. |

Site processors are only used by Smart mode. Each processor can be switched off
individually.

## Settings

![Web2Markdown options](docs/screenshots/options.png)

- **Extraction mode** — the strategy chain above.
- **Use site-specific processors** — gate for Smart mode.
- **Site processors** — per-domain switches.
- **Include source metadata** — YAML front matter toggle.
- **Exclude tags** — comma-separated tags removed before whole-page conversion
  (default: `script,style,noscript`).

## Supported sites and limitations

Site processors currently exist for **X / Twitter**. Everything else uses
Readability or the heuristic fallback.

Known limitations:

- Paywalls, cookie walls and content loaded only after scrolling can produce a
  short or partial file.
- Pages rendered into `<canvas>` or WebGL have no DOM text to extract.
- Chrome blocks extensions on `chrome://` pages, the Web Store and the built-in
  PDF viewer. Local files need **Allow access to file URLs** enabled for the
  extension.
- The X processor extracts the main post of a status or article; long threads
  may be partial.
- Readability removes class names, so code-block languages are copied to a data
  attribute before extraction to keep the fence language.

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab` | Read the page you are on, only after you invoke the extension |
| `scripting` | Inject the local extractor into that page |
| `storage` | Save settings (Chrome syncs them if you are signed in) |
| `contextMenus` | Add the right-click entry |
| `downloads` | Save the file when using the shortcut or context menu |

There are no host permissions and no remote scripts.

## Privacy

Everything runs locally. Page content is converted in memory, then downloaded or
copied; nothing is sent over the network. See [PRIVACY.md](PRIVACY.md).

## Development

Requirements: Node.js 18 or newer for the tests and packaging script. The
extension itself has no build step and no runtime dependencies.

```bash
node --test          # or: npm test
node scripts/package.mjs   # or: npm run package
```

`npm run package` writes `release/web2markdown-<version>.zip`, containing only
the runtime files. `npm run bump -- x.y.z` updates the version in
`manifest.json` and `package.json`.

### Releasing

Chrome Web Store uploads and review submissions are automated by
`.github/workflows/release.yml`. See [RELEASING.md](RELEASING.md) for the one-time
OAuth/Google Cloud setup and the release checklist.

Store listing images are built from the real UI with `npm run screenshots`
(Windows) and live in [store/](store/README.md).

### Extraction harness

`tests/browser/harness.html` runs a fixture page (table, fenced code, lazy
images, relative links) through the real extractor and prints the Markdown plus
metadata. Serve the repository over HTTP so parent paths resolve:

```bash
python -m http.server 8000
# open http://localhost:8000/tests/browser/harness.html
```

### Project layout

| Path | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest, permissions, command |
| `background.js` | Context menu, keyboard command, badge feedback |
| `popup.html` / `src/popup.js` | Popup UI and download/copy actions |
| `options.html` / `src/options.js` | Settings page |
| `src/shared.js` | Settings, modes, text helpers, downloads |
| `src/markdown.js` | Turndown configuration, URL and image rules |
| `src/extractor.js` | Strategy chain and metadata |
| `src/siteProcessors.js` | Per-site extractors |
| `src/heuristicExtractor.js` | Fallback extraction for pages Readability rejects |
| `lib/` | Vendored Readability, Turndown and the GFM plugin |
| `tests/` | Unit tests and the browser harness |
| `scripts/package.mjs` | Dependency-free `.zip` builder |
| `scripts/publish.mjs` | Chrome Web Store API v2 upload/publish |
| `store/` | 1280×800 listing screenshots and their mockups |

See [CHANGELOG.md](CHANGELOG.md) for release notes.

## License

[MIT](LICENSE)