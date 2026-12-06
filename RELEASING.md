# Releasing

The release workflow uploads the packaged ZIP through the
[Chrome Web Store API v2](https://developer.chrome.com/docs/webstore/api) and
submits it for review. The old v1.1 API was retired on 15 October 2026.

Screenshots and other listing assets are **not** covered by the API; update
those in the Developer Dashboard. See [store/README.md](store/README.md).

### This project's store item

The first Web2Markdown item was created on 6 December 2026 and submitted for
review with version 0.3.0. Use these IDs for the repository variables:

- Publisher ID: `efe6a06e-ca34-4884-ab4e-2bc57931f50e`
- Item ID: `hjfldigoblnlkdldchbffiindhcniclp`

Set them as **Variables** `CWS_PUBLISHER_ID` and `CWS_ITEM_ID` in GitHub
Actions. The existing `symbol-copy` item is a different extension and was
left untouched.

## One-time setup

### 1. Google Cloud

1. Create or select a Google Cloud project.
2. Enable **Chrome Web Store API** under *APIs & Services → Library*.
3. Configure the OAuth consent screen:
   - User type: **External**.
   - Add the scope `https://www.googleapis.com/auth/chromewebstore`.
   - Add your Google account as a test user while testing.
   - Publish the app to **production** when possible. Refresh tokens issued by
     an app that stays in *Testing* expire after 7 days.
4. Create credentials: *APIs & Services → Credentials → Create credentials →
   OAuth client ID → Desktop app*. Copy the client ID and client secret.

If you cannot publish the consent screen, use the Workload Identity Federation
path below instead of a refresh token.

### 2. Refresh token

PowerShell:

```powershell
$env:CWS_CLIENT_ID="..."
$env:CWS_CLIENT_SECRET="..."
npm run release:token
```

The helper opens the consent page on `http://127.0.0.1:8787`, exchanges the
code and prints a refresh token. Keep it secret; never commit it.

### 3. IDs

- **Publisher ID**: Developer Dashboard → *Publisher → Settings* (or the Account
  page). It is also visible in the dashboard URL.
- **Item ID**: the 32-letter extension ID in the store listing URL
  (`https://chromewebstore.google.com/detail/.../<item-id>`).

### 4. GitHub repository settings

Settings → Secrets and variables → Actions:

Secrets:

| Name | Value |
| --- | --- |
| `CWS_CLIENT_ID` | OAuth client ID |
| `CWS_CLIENT_SECRET` | OAuth client secret |
| `CWS_REFRESH_TOKEN` | refresh token from the helper |

Set the three secrets with `npm run github:secrets`. The script reads values
from environment variables or hidden prompts and pipes them to `gh secret set`,
so nothing sensitive is printed or committed. Requires `gh auth login` with
`repo` scope. You can also add them in the GitHub web UI.

Variables (already set for this repository):

| Name | Value |
| --- | --- |
| `CWS_PUBLISHER_ID` | `efe6a06e-ca34-4884-ab4e-2bc57931f50e` |
| `CWS_ITEM_ID` | `hjfldigoblnlkdldchbffiindhcniclp` |

The workflow runs in the `chrome-web-store` environment. Add required reviewers
there if you want a manual approval before each upload.

## Release checklist

1. Bump the version:
   ```bash
   npm run bump -- 0.3.1
   ```
2. Add a `CHANGELOG.md` entry.
3. `npm test`
4. `npm run package`
5. If the UI or version changed, rebuild and re-upload screenshots (see
   `store/README.md`).
6. Commit, then either:
   - push a tag: `git tag v0.3.1 && git push origin v0.3.1`, or
   - run *Actions → Release → Run workflow*:
     - `dry_run: true` first to check credentials and store status.
     - `publish: false` to upload a draft without submitting.
7. Watch the review in the Developer Dashboard. Reviews can take hours to days.

## What the workflow does

1. Checks that a tag matches `manifest.json`.
2. Runs the unit tests and builds `release/web2markdown-<version>.zip`.
3. Exchanges the credentials for an access token.
4. Reads the item status (`:fetchStatus`).
5. Uploads the ZIP (`/upload/v2/...:upload`).
6. Submits it (`:publish`) unless `--no-publish` was passed.

`publish` submits whatever was uploaded last, so do not upload from the
dashboard or another workflow at the same time.

## Workload Identity Federation (optional)

To avoid storing a refresh token:

1. Create a service account and a Workload Identity pool/provider for GitHub
   Actions, with permission to publish the extension.
2. Add repository variables `CWS_WIF_PROVIDER` and `CWS_SERVICE_ACCOUNT`.
3. Leave the refresh-token secrets unset. The workflow's auth step runs only
   when `CWS_WIF_PROVIDER` is set and passes a short-lived access token to the
   script.

Google requires 2-step verification on the account that owns the publisher.

## Local upload

```powershell
$env:CWS_PUBLISHER_ID="..."
$env:CWS_ITEM_ID="..."
$env:CWS_CLIENT_ID="..."
$env:CWS_CLIENT_SECRET="..."
$env:CWS_REFRESH_TOKEN="..."
npm run package
npm run release:upload -- --dry-run
npm run release:upload
```

`--no-publish` uploads a draft. `--zip path/to/file.zip` selects a specific
package.