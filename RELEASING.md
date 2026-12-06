# Releasing

Releases are uploaded **manually** in the
[Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
No Google Cloud project, OAuth client or API setup is needed.

## Current store item

The Web2Markdown item was created on 6 December 2026 and first submitted with
version 0.3.0.

- Publisher ID: `efe6a06e-ca34-4884-ab4e-2bc57931f50e`
- Item ID: `hjfldigoblnlkdldchbffiindhcniclp`

The existing `symbol-copy` item is a different extension and is left untouched.

## Release checklist

1. Bump the version:
   ```bash
   npm run bump -- 0.3.1
   ```
2. Add a `CHANGELOG.md` entry.
3. Run `npm test`.
4. Build the package: `npm run package`. The ZIP is in `release/`.
5. If the UI or version changed, rebuild the listing images with
   `npm run screenshots` (Windows + Chrome/Edge) and review `store/README.md`.
6. Commit and push (a tag is optional; nothing is automated from it).
7. In the dashboard, open the item → **Package** → **Upload new package**,
   select `release/web2markdown-<version>.zip`, then save.
8. If the listing changed, update **Store listing** with the copy in
   `store/listing.md` and the images in `store/`.
9. Click **Submit for review**. After approval, the item publishes according to
   the dashboard's publishing setting.

## Notes

- Every store upload must use a version higher than the published one.
- Only one person should upload to the item at a time: the store keeps the last
  uploaded package.
- Listing screenshots must be 1280×800 24-bit PNG; see `store/README.md`.
- Review can take hours to days.