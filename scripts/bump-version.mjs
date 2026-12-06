/**
 * Bump the extension version in manifest.json and package.json.
 * Usage: npm run bump -- 0.3.1
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const next = process.argv[2];

if (!next || !/^\d+\.\d+\.\d+$/.test(next)) {
  console.error("Usage: npm run bump -- 0.3.1");
  process.exit(1);
}

function compare(a, b) {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function update(relativePath, currentVersion) {
  const path = join(ROOT, relativePath);
  const text = readFileSync(path, "utf8");
  const updated = text.replace(
    /"version":\s*"[^"]+"/,
    `"version": "${next}"`
  );
  writeFileSync(path, updated);
  console.log(`${relativePath}: ${currentVersion} -> ${next}`);
}

const manifest = JSON.parse(readFileSync(join(ROOT, "manifest.json"), "utf8"));

if (compare(next, manifest.version) <= 0) {
  console.error(`Version must increase; current is ${manifest.version}.`);
  process.exit(1);
}

update("manifest.json", manifest.version);
update("package.json", JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version);

console.log("Now add a CHANGELOG entry, run npm test, then npm run package.");