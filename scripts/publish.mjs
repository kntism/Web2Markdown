/**
 * Upload (and optionally publish) the packaged extension through the
 * Chrome Web Store API v2.
 *
 * Environment:
 *   CWS_PUBLISHER_ID   Publisher ID from the Developer Dashboard
 *   CWS_ITEM_ID        32-letter extension ID from the store listing URL
 *   CWS_ACCESS_TOKEN   Short-lived OAuth access token (optional)
 *   CWS_CLIENT_ID      OAuth client ID (refresh-token flow)
 *   CWS_CLIENT_SECRET  OAuth client secret
 *   CWS_REFRESH_TOKEN  OAuth refresh token
 *
 * Usage:
 *   node scripts/publish.mjs [--zip path] [--dry-run] [--no-publish]
 *
 * Without --zip the newest release/web2markdown-*.zip is used. --dry-run
 * validates the package and prints the store status without uploading.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const API = "https://chromewebstore.googleapis.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((value) => value.startsWith("--")));
const zipArgument = argv.find((value) => !value.startsWith("--"));
const dryRun = flags.has("--dry-run");
const shouldPublish = !flags.has("--no-publish");

function fail(message) {
  console.error("Error: " + message);
  process.exit(1);
}

function readVersion() {
  return JSON.parse(readFileSync(join(ROOT, "manifest.json"), "utf8")).version;
}

function findZip() {
  if (zipArgument) {
    const path = resolve(zipArgument);
    if (!existsSync(path)) fail("ZIP not found: " + path);
    return path;
  }

  const directory = join(ROOT, "release");
  if (!existsSync(directory)) fail("release/ does not exist. Run: npm run package");

  const candidates = readdirSync(directory)
    .filter((name) => name.endsWith(".zip"))
    .map((name) => {
      const path = join(directory, name);
      return { path, mtime: statSync(path).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);

  if (candidates.length === 0) fail("No ZIP in release/. Run: npm run package");
  return candidates[0].path;
}

async function accessToken() {
  if (process.env.CWS_ACCESS_TOKEN) return process.env.CWS_ACCESS_TOKEN;

  const clientId = process.env.CWS_CLIENT_ID;
  const clientSecret = process.env.CWS_CLIENT_SECRET;
  const refreshToken = process.env.CWS_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    fail(
      "No credentials. Set CWS_ACCESS_TOKEN, or CWS_CLIENT_ID + " +
        "CWS_CLIENT_SECRET + CWS_REFRESH_TOKEN."
    );
  }

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const text = await response.text();
  if (!response.ok) {
    fail(`Token refresh failed (${response.status}): ${text.slice(0, 500)}`);
  }

  const data = JSON.parse(text);
  if (!data.access_token) fail("Token response had no access_token.");
  return data.access_token;
}

async function call(path, options = {}) {
  const response = await fetch(API + path, options);
  const text = await response.text();

  if (!response.ok) {
    fail(`${options.method || "GET"} ${path} failed (${response.status}): ${text.slice(0, 800)}`);
  }

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch (error) {
    return { raw: text.slice(0, 500) };
  }
}

const publisherId = process.env.CWS_PUBLISHER_ID;
const itemId = process.env.CWS_ITEM_ID;
const zip = findZip();
const bytes = readFileSync(zip);
const version = readVersion();

if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
  fail("Not a ZIP file: " + zip);
}

if (!basename(zip).includes(version)) {
  console.warn(
    `Warning: ${basename(zip)} does not look like version ${version}.`
  );
}

console.log(`Package: ${zip} (${bytes.length} bytes)`);
console.log(`Version: ${version}`);

const hasCredentials = Boolean(
  process.env.CWS_ACCESS_TOKEN ||
    (process.env.CWS_CLIENT_ID &&
      process.env.CWS_CLIENT_SECRET &&
      process.env.CWS_REFRESH_TOKEN)
);

if (dryRun && (!hasCredentials || !publisherId || !itemId)) {
  console.log("Dry run: no credentials or IDs, skipped the store status check.");
  process.exit(0);
}

if (!publisherId) fail("CWS_PUBLISHER_ID is not set.");
if (!itemId) fail("CWS_ITEM_ID is not set.");

const token = await accessToken();
const auth = { authorization: `Bearer ${token}` };
const itemPath = `/v2/publishers/${publisherId}/items/${itemId}`;

const status = await call(`${itemPath}:fetchStatus`, { headers: auth });
console.log("Store status:");
console.log(JSON.stringify(status, null, 2));

if (dryRun) {
  console.log("Dry run: nothing uploaded.");
  process.exit(0);
}

console.log("Uploading package…");
const upload = await call(`/upload/v2/publishers/${publisherId}/items/${itemId}:upload`, {
  method: "POST",
  headers: {
    ...auth,
    "content-type": "application/zip",
    "x-goog-upload-protocol": "raw",
    "x-goog-upload-file-name": basename(zip),
  },
  body: bytes,
});

if (upload) console.log("Upload response:\n" + JSON.stringify(upload, null, 2));

if (!shouldPublish) {
  console.log("Uploaded as a draft; not submitted (--no-publish).");
  process.exit(0);
}

console.log("Submitting for review…");
const published = await call(`${itemPath}:publish`, {
  method: "POST",
  headers: auth,
});
if (published) console.log("Publish response:\n" + JSON.stringify(published, null, 2));

console.log("Submitted. Review can take hours to days.");