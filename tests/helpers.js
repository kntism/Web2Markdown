const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

class FakeURL extends URL {}
FakeURL.createObjectURL = () => "blob:fake";
FakeURL.revokeObjectURL = () => {};

function createContext(globals = {}) {
  const sandbox = {
    console,
    URL: FakeURL,
    Blob: class FakeBlob {
      constructor(parts, options) {
        this.parts = parts;
        this.options = options;
      }
    },
    setTimeout: (fn) => fn(),
    document: {
      title: "Document title",
      baseURI: "https://example.com/page",
      body: { appendChild() {} },
      createElement() {
        return {
          href: "",
          download: "",
          style: {},
          click() {},
          remove() {},
          setAttribute() {},
          appendChild() {},
        };
      },
      execCommand: () => true,
    },
    navigator: {},
    ...globals,
  };

  vm.createContext(sandbox);

  return {
    sandbox,
    run(relativePath) {
      vm.runInContext(read(relativePath), sandbox, {
        filename: relativePath,
      });
    },
    loadInjected() {
      this.run("src/shared.js");
      const files = sandbox.Web2MarkdownShared.INJECTED_FILES;
      for (const file of files) {
        if (file !== "src/shared.js") this.run(file);
      }
    },
  };
}

function localAssetReferences(html) {
  const references = [];
  const pattern = /(?:src|href)="([^"]+)"/g;
  let match;

  while ((match = pattern.exec(html))) {
    const value = match[1];
    if (/^(https?:|data:|#|mailto:)/.test(value)) continue;
    references.push(value.replace(/^\.\//, ""));
  }

  return references;
}

module.exports = { root, read, createContext, localAssetReferences };