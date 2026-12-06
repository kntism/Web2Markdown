const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { root, read } = require("./helpers");

function pngInfo(relativePath) {
  const buffer = fs.readFileSync(path.join(root, relativePath));
  assert.equal(buffer.toString("ascii", 1, 4), "PNG", relativePath);
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
    bitDepth: buffer[24],
    colorType: buffer[25],
  };
}

test("store screenshots are 1280x800 24-bit PNGs", () => {
  for (const name of [
    "screenshot-1.png",
    "screenshot-2.png",
    "screenshot-3.png",
  ]) {
    assert.deepEqual(
      pngInfo("store/" + name),
      { width: 1280, height: 800, bitDepth: 8, colorType: 2 },
      name
    );
  }
});

test("store promo tile is a 440x280 24-bit PNG", () => {
  assert.deepEqual(pngInfo("store/promo-440x280.png"), {
    width: 440,
    height: 280,
    bitDepth: 8,
    colorType: 2,
  });
});

test("store mockups and the rebuild script are present", () => {
  for (const file of [
    "store/shot-1.html",
    "store/shot-2.html",
    "store/shot-3.html",
    "store/promo.html",
    "store/build.ps1",
    "store/README.md",
  ]) {
    assert.equal(fs.existsSync(path.join(root, file)), true, file);
  }
});

test("the extension package does not include store assets", () => {
  assert.doesNotMatch(read("scripts/package.mjs"), /["']store["']/);
});