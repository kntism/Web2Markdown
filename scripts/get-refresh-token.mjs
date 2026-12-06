/**
 * One-time helper: obtain a Chrome Web Store API refresh token.
 *
 * 1. Create an OAuth client of type "Desktop app" in Google Cloud and enable
 *    the Chrome Web Store API.
 * 2. PowerShell:
 *      $env:CWS_CLIENT_ID="..."
 *      $env:CWS_CLIENT_SECRET="..."
 *      npm run release:token
 * 3. Sign in, approve the chrome Web Store scope, and copy the printed token
 *    into GitHub secrets (never commit it).
 */
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { createServer } from "node:http";

const clientId = process.env.CWS_CLIENT_ID;
const clientSecret = process.env.CWS_CLIENT_SECRET;
const port = Number(process.env.CWS_PORT || 8787);
const redirectUri = `http://127.0.0.1:${port}`;
const scope = "https://www.googleapis.com/auth/chromewebstore";

if (!clientId || !clientSecret) {
  console.error("Set CWS_CLIENT_ID and CWS_CLIENT_SECRET first.");
  console.error("See RELEASING.md for the one-time Google Cloud setup.");
  process.exit(1);
}

const state = randomBytes(16).toString("hex");
const authUrl =
  "https://accounts.google.com/o/oauth2/v2/auth?" +
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope,
    access_type: "offline",
    prompt: "consent",
    state,
  });

function openBrowser(url) {
  try {
    if (process.platform === "win32") {
      execFile("explorer.exe", [url]);
    } else if (process.platform === "darwin") {
      execFile("open", [url]);
    } else {
      execFile("xdg-open", [url]);
    }
  } catch (error) {
    // The URL is printed below either way.
  }
}

console.log("Open this URL and approve access:\n" + authUrl + "\n");
openBrowser(authUrl);

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", redirectUri);

  if (url.pathname !== "/") {
    response.writeHead(404).end("Not found");
    return;
  }

  if (url.searchParams.get("error")) {
    response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    response.end("Authorization was denied. Check the terminal.");
    console.error("Authorization denied: " + url.searchParams.get("error"));
    process.exit(1);
  }

  const code = url.searchParams.get("code");
  if (!code) {
    response.writeHead(400).end("Missing code");
    return;
  }

  if (url.searchParams.get("state") !== state) {
    response.writeHead(400).end("State mismatch");
    console.error("State mismatch. Try again.");
    process.exit(1);
  }

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const text = await tokenResponse.text();
  if (!tokenResponse.ok) {
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end("Token exchange failed. Check the terminal.");
    console.error(`Token exchange failed (${tokenResponse.status}): ${text}`);
    process.exit(1);
  }

  const data = JSON.parse(text);

  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(
    "<body style='font:16px system-ui;padding:40px'><h1>Done</h1><p>You can close this tab and return to the terminal.</p></body>"
  );

  if (!data.refresh_token) {
    console.error("No refresh_token in the response. Revoke access and try again.");
    console.error(JSON.stringify(data, null, 2));
    process.exit(1);
  }

  console.log("\nRefresh token (keep it secret):\n");
  console.log(data.refresh_token);
  console.log("\nAdd it as the CWS_REFRESH_TOKEN GitHub secret.");

  server.close(() => process.exit(0));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Waiting for the OAuth callback on ${redirectUri} …`);
});

setTimeout(() => {
  console.error("Timed out after 10 minutes.");
  process.exit(1);
}, 10 * 60 * 1000);