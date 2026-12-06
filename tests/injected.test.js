const test = require("node:test");
const assert = require("node:assert/strict");
const { createContext } = require("./helpers");

function loadAll() {
  const context = createContext();
  context.loadInjected();
  return context;
}

test("all injected files load, in order, and survive re-injection", () => {
  const context = loadAll();
  const sandbox = context.sandbox;

  const files = sandbox.Web2MarkdownShared.INJECTED_FILES;
  assert.equal(files[0], "lib/turndown.js");
  assert.equal(files[1], "lib/turndown-plugin-gfm.js");
  assert.equal(files[2], "src/shared.js");
  assert.equal(files[3], "src/markdown.js");
  assert.equal(files[files.length - 1], "src/extractor.js");

  for (const name of [
    "TurndownService",
    "turndownPluginGfm",
    "Web2MarkdownShared",
    "Web2MarkdownConverter",
    "Readability",
    "HeuristicExtractor",
    "SiteProcessors",
    "Web2MarkdownExtractor",
  ]) {
    assert.notEqual(typeof sandbox[name], "undefined", name + " missing");
  }

  // Second click in the same tab must not throw redeclaration errors.
  assert.doesNotThrow(() => context.loadInjected());
  assert.equal(typeof sandbox.Web2MarkdownExtractor.extract, "function");
});

test("planStrategies follows the selected mode", () => {
  const sandbox = loadAll().sandbox;
  const plan = sandbox.Web2MarkdownExtractor.planStrategies;

  assert.deepEqual(
    Array.from(plan({ extractionMode: "smart", useSiteProcessors: true })),
    ["site", "readability", "heuristic", "generic"]
  );
  assert.deepEqual(
    Array.from(plan({ extractionMode: "smart", useSiteProcessors: false })),
    ["readability", "heuristic", "generic"]
  );
  assert.deepEqual(Array.from(plan({ extractionMode: "readability" })), [
    "readability",
    "generic",
  ]);
  assert.deepEqual(Array.from(plan({ extractionMode: "generic" })), ["generic"]);
  assert.deepEqual(Array.from(plan({})), [
    "site",
    "readability",
    "heuristic",
    "generic",
  ]);
});

test("collectMeta reads common metadata and falls back to the hostname", () => {
  const sandbox = loadAll().sandbox;
  const values = {
    'meta[property="og:title"]': "OG title",
    'meta[name="author"]': "Ada",
    'meta[property="article:published_time"]': "2024-05-01T10:00:00Z",
    'meta[property="og:site_name"]': "Example",
  };
  const doc = {
    title: "Page title",
    querySelector(selector) {
      return selector in values ? { getAttribute: () => values[selector] } : null;
    },
  };

  const meta = sandbox.Web2MarkdownExtractor.collectMeta(
    doc,
    "https://www.example.com/post"
  );

  assert.equal(meta.title, "OG title");
  assert.equal(meta.author, "Ada");
  assert.equal(meta.published, "2024-05-01");
  assert.equal(meta.site, "Example");
  assert.equal(meta.url, "https://www.example.com/post");

  const bare = sandbox.Web2MarkdownExtractor.collectMeta(
    { title: "Bare", querySelector: () => null },
    "https://www.example.com/post"
  );
  assert.equal(bare.site, "example.com");
  assert.equal(bare.title, "Bare");
});

test("converter uses one fenced-code configuration and the GFM plugin", () => {
  class FakeTurndown {
    constructor(options) {
      this.options = options;
      this.rules = [];
      this.used = [];
      this.removed = [];
    }

    addRule(key, rule) {
      this.rules.push({ key, rule });
    }

    use(plugin) {
      this.used.push(plugin);
    }

    remove(list) {
      this.removed.push(list);
    }
  }

  const context = createContext({
    TurndownService: FakeTurndown,
    turndownPluginGfm: { gfm: function gfm() {} },
  });
  context.run("src/shared.js");
  context.run("src/markdown.js");

  const Converter = context.sandbox.Web2MarkdownConverter;
  const service = Converter.createTurndownService("https://example.com/a/");

  assert.equal(service.options.headingStyle, "atx");
  assert.equal(service.options.bulletListMarker, "-");
  assert.equal(service.options.codeBlockStyle, "fenced");
  assert.equal(service.options.hr, "---");
  assert.equal(service.used.length, 1);
  assert.deepEqual(
    service.rules.map((entry) => entry.key).sort(),
    ["image", "link", "w2mFencedCodeBlock"].sort()
  );
  assert.ok(service.removed[0].includes("script"));

  const image = service.rules.find((entry) => entry.key === "image").rule;
  const link = service.rules.find((entry) => entry.key === "link").rule;

  const imageNode = {
    getAttribute: (key) =>
      ({ alt: "Chart", src: "/images/chart.png", title: "" })[key] ?? null,
  };
  assert.equal(
    image.replacement("", imageNode),
    "![Chart](https://example.com/images/chart.png)"
  );

  const linkNode = {
    nodeName: "A",
    getAttribute: (key) => ({ href: "/docs?q=1", title: "" })[key] ?? null,
    textContent: "Docs",
  };
  assert.equal(
    link.replacement("Docs", linkNode),
    "[Docs](https://example.com/docs?q=1)"
  );
});

test("URLs and lazy images resolve against the page base", () => {
  const context = createContext();
  context.run("src/shared.js");
  context.run("src/markdown.js");
  const Converter = context.sandbox.Web2MarkdownConverter;
  const base = "https://example.com/posts/one/";

  assert.equal(Converter.resolveUrl("/img.png", base), "https://example.com/img.png");
  assert.equal(Converter.resolveUrl("img.png", base), "https://example.com/posts/one/img.png");
  assert.equal(Converter.resolveUrl("//cdn.example.com/i.png", base), "https://cdn.example.com/i.png");
  assert.equal(Converter.resolveUrl("mailto:a@b.c", base), "mailto:a@b.c");
  assert.equal(Converter.resolveUrl("javascript:void(0)", base), "javascript:void(0)");

  const node = (attrs) => ({
    getAttribute: (key) => (key in attrs ? attrs[key] : null),
  });

  assert.equal(Converter.pickImageSource(node({ src: "data:image/png;base64,xx" })), "");
  assert.equal(
    Converter.pickImageSource(node({ src: "data:image/png;base64,xx", "data-src": "/real.jpg" })),
    "/real.jpg"
  );
  assert.equal(
    Converter.pickImageSource(node({ srcset: "/small.jpg 400w, /large.jpg 1200w" })),
    "/large.jpg"
  );
});