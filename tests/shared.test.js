const test = require("node:test");
const assert = require("node:assert/strict");
const { createContext } = require("./helpers");

function load() {
  const context = createContext();
  context.run("src/shared.js");
  return context.sandbox.Web2MarkdownShared;
}

test("defaults and modes stay in one place", () => {
  const Shared = load();

  assert.deepEqual(Object.keys(Shared.DEFAULT_SETTINGS).sort(), [
    "enabledProcessors",
    "excludeTags",
    "extractionMode",
    "includeFrontMatter",
    "useSiteProcessors",
  ]);

  assert.equal(Shared.DEFAULT_SETTINGS.extractionMode, "smart");
  assert.equal(Shared.DEFAULT_SETTINGS.includeFrontMatter, true);

  const values = Array.from(Shared.MODES, (mode) => mode.value);
  assert.deepEqual(values, ["smart", "readability", "generic"]);
  assert.equal(Shared.MODES.filter((mode) => mode.recommended).length, 1);
  assert.equal(Shared.MODES[0].recommended, true);
});

test("sanitizeFileName removes characters that break file names", () => {
  const Shared = load();
  const sanitize = Shared.sanitizeFileName;

  assert.equal(sanitize('Hello: world? <test>'), "Hello_world_test");
  assert.equal(sanitize("中文 标题"), "中文_标题");
  assert.equal(sanitize("Line\nBreak"), "Line_Break");
  assert.equal(sanitize("Title..."), "Title");
  assert.equal(sanitize("C:\\temp\\file"), "C_temp_file");
  assert.equal(sanitize(""), "page");
  assert.equal(sanitize("", "untitled"), "untitled");
  assert.equal(sanitize("a".repeat(200)).length, 120);
  assert.equal(Shared.markdownFileName("Title: one"), "Title_one.md");
});

test("buildMarkdown trims the body and skips an empty heading", () => {
  const Shared = load();

  assert.equal(Shared.buildMarkdown("Title", "body"), "# Title\n\nbody");
  assert.equal(Shared.buildMarkdown("Title", "  body\n\n"), "# Title\n\nbody");
  assert.equal(Shared.buildMarkdown("", "body"), "body");
  assert.equal(Shared.buildMarkdown(null, null), "");
});

test("titleFromMarkdown reads the site processor heading", () => {
  const Shared = load();

  assert.equal(Shared.titleFromMarkdown("# Hello world\n\nbody"), "Hello world");
  assert.equal(Shared.titleFromMarkdown("intro\n## Sub\nbody"), "");
  assert.equal(Shared.titleFromMarkdown(null), "");
});

test("parseExcludedTags keeps only valid tag names", () => {
  const Shared = load();

  assert.deepEqual(Array.from(Shared.parseExcludedTags("script, style,, DIV, 2bad, p")), [
    "script",
    "style",
    "div",
    "p",
  ]);
  assert.deepEqual(Array.from(Shared.parseExcludedTags(null)), []);
});

test("front matter is valid YAML and escapes quotes", () => {
  const Shared = load();

  const front = Shared.buildFrontMatter({
    title: 'A "quoted" title',
    url: "https://example.com/a",
    author: "Ada\nLovelace",
    published: "2024-05-01",
    site: "Example",
  });

  assert.match(front, /^---\n/);
  assert.match(front, /title: "A \\"quoted\\" title"\n/);
  assert.match(front, /source: "https:\/\/example\.com\/a"\n/);
  assert.match(front, /author: "Ada\\nLovelace"\n/);
  assert.match(front, /published: "2024-05-01"\n/);
  assert.match(front, /site: "Example"\n/);
  assert.match(front, /extracted: "\d{4}-\d{2}-\d{2}"\n---\n$/);

  assert.equal(Shared.buildFrontMatter({}), "");
  assert.equal(Shared.buildFrontMatter(null), "");
});

test("buildDocument can include or skip front matter", () => {
  const Shared = load();
  const meta = { title: "Title", url: "https://example.com" };

  assert.match(Shared.buildDocument("# Title\n\nbody", meta, true), /^---\n/);
  assert.equal(Shared.buildDocument("# Title\n\nbody", meta, false), "# Title\n\nbody");
});

test("downloadMarkdown names the file and ends with one newline", () => {
  const link = {
    href: "",
    download: "",
    style: {},
    click() {
      this.clicked = true;
    },
    remove() {},
  };
  let blob = null;

  const context = createContext({
    document: {
      title: "Page title",
      baseURI: "https://example.com",
      body: { appendChild() {} },
      createElement() {
        return link;
      },
    },
    Blob: class FakeBlob {
      constructor(parts) {
        blob = parts[0];
      }
    },
  });

  context.run("src/shared.js");
  const fileName = context.sandbox.Web2MarkdownShared.downloadMarkdown(
    "# Title\n\nbody\n\n\n",
    "Article: title"
  );

  assert.equal(fileName, "Article_title.md");
  assert.equal(link.download, "Article_title.md");
  assert.equal(link.clicked, true);
  assert.equal(blob, "# Title\n\nbody\n");
});

test("explainInjectionError turns technical errors into guidance", () => {
  const Shared = load();

  assert.match(
    Shared.explainInjectionError("Cannot access a chrome:// URL"),
    /Chrome blocks extensions/
  );
  assert.match(
    Shared.explainInjectionError("The extensions gallery cannot be scripted."),
    /Chrome blocks extensions/
  );
  assert.match(
    Shared.explainInjectionError("Cannot access contents of url file:///x"),
    /Allow access to file URLs/
  );
  assert.match(
    Shared.explainInjectionError("The page took too long to convert."),
    /took too long/
  );
  assert.equal(Shared.explainInjectionError(""), "Something went wrong. Try again.");
  assert.equal(Shared.explainInjectionError("Boom"), "Boom");
});