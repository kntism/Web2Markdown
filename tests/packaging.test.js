const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { root, read, createContext, localAssetReferences } = require("./helpers");

const manifest = JSON.parse(read("manifest.json"));

test("manifest uses the expected permissions and entry points", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.description.length <= 132, true);

  assert.deepEqual(
    [...manifest.permissions].sort(),
    ["activeTab", "contextMenus", "downloads", "scripting", "storage"]
  );
  assert.equal(manifest.permissions.includes("tabs"), false);

  assert.equal(manifest.background.service_worker, "background.js");
  assert.equal(manifest.action.default_popup, "popup.html");
  assert.equal(manifest.options_page, "options.html");
  assert.ok(manifest.commands["convert-page"]);
});

test("every file referenced by the manifest exists", () => {
  const references = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_page,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
  ];

  for (const reference of references) {
    assert.equal(
      fs.existsSync(path.join(root, reference)),
      true,
      "missing: " + reference
    );
  }
});

test("HTML pages reference files that exist and load shared.js first", () => {
  for (const page of ["popup.html", "options.html"]) {
    for (const reference of localAssetReferences(read(page))) {
      assert.equal(
        fs.existsSync(path.join(root, reference)),
        true,
        page + " -> " + reference
      );
    }
  }

  const popup = read("popup.html");
  assert.ok(popup.indexOf("src/shared.js") < popup.indexOf("src/popup.js"));

  const options = read("options.html");
  assert.ok(options.indexOf("src/shared.js") < options.indexOf("src/options.js"));
});

test("injected files exist and preserve their dependency order", () => {
  const context = createContext();
  context.run("src/shared.js");
  const files = context.sandbox.Web2MarkdownShared.INJECTED_FILES;

  for (const file of files) {
    assert.equal(fs.existsSync(path.join(root, file)), true, "missing: " + file);
  }

  const index = (file) => files.indexOf(file);

  assert.ok(index("lib/turndown.js") < index("lib/turndown-plugin-gfm.js"));
  assert.ok(index("lib/turndown-plugin-gfm.js") < index("src/markdown.js"));
  assert.ok(index("src/shared.js") < index("src/markdown.js"));
  assert.ok(index("src/markdown.js") < index("src/extractor.js"));
  assert.ok(index("lib/readability.js") < index("src/extractor.js"));
  assert.ok(index("src/heuristicExtractor.js") < index("src/extractor.js"));
  assert.ok(index("src/siteProcessors.js") < index("src/extractor.js"));
});

test("popup and options read shared settings instead of copying them", () => {
  assert.match(read("src/options.js"), /Shared\.MODES/);
  assert.match(read("src/options.js"), /Shared\.DEFAULT_SETTINGS/);
  assert.match(read("src/popup.js"), /Shared\.DEFAULT_SETTINGS/);
  assert.match(read("background.js"), /importScripts\("src\/shared\.js"\)/);
});

test("package.json version matches the manifest", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, manifest.version);
});