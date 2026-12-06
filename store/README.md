# Store listing assets

Chrome Web Store screenshots must be **1280×800** or **640×400**, JPEG or
24-bit PNG, no alpha. At least one screenshot is required; up to five are
allowed. The small promo tile is **440×280**.

| File | Size | What it shows |
| --- | --- | --- |
| `screenshot-1.png` | 1280×800 | Popup, download/copy, saved file name |
| `screenshot-2.png` | 1280×800 | Markdown output with front matter, table and code |
| `screenshot-3.png` | 1280×800 | Extraction settings |
| `promo-440x280.png` | 440×280 | Small promo tile |

Listing text, permission justifications and privacy wording are in
[listing.md](listing.md).

Suggested order for the listing: 1, 2, 3.

Suggested alt text:

1. Web2Markdown popup converting a page, with Download and Copy actions.
2. Markdown output with YAML front matter, a table and a fenced code block.
3. Web2Markdown settings with Smart, Article only and Whole page modes.

## Upload

1. Open the [Developer Dashboard](https://chrome.google.com/webstore/devconsole)
   and select the extension.
2. **Store listing → Graphic assets → Screenshots**.
3. Upload the three 1280×800 PNGs in order, then the promo tile.
4. Save and submit the listing for review if it is not live yet.

The Chrome Web Store API only uploads and publishes the extension package; it
does not update screenshots or other listing fields.

## Rebuild

The mockups render the real popup and options UI. Run from the repository root
on Windows (Chrome or Edge installed, or set `CHROME_PATH`):

```powershell
powershell -ExecutionPolicy Bypass -File store/build.ps1
```

The script:

1. Copies the real `popup.html` / `options.html` into temporary preview pages
   with a small settings stub, and adds the saved state to the popup.
2. Captures the UI at 2× with headless Chrome.
3. Renders `shot-1.html`, `shot-2.html`, `shot-3.html` and `promo.html` at
   2× and downsamples the final images to the required sizes and 24-bit PNG.

Rebuild after a UI or version change. The mockups reference `popup-2x.png`,
`options-2x.png` and `icon.png`.