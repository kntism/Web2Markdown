/**
 * Build a Chrome Web Store .zip from the working tree, with no dependencies.
 * Only runtime files are included; tests, docs and tooling stay out.
 */
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const targets = [
  "manifest.json",
  "background.js",
  "popup.html",
  "options.html",
  "images",
  "lib",
  "src",
  "styles",
  "LICENSE",
];

const outputDir = join(root, "release");
const outputPath = join(outputDir, `web2markdown-${manifest.version}.zip`);

function collect(path, files = []) {
  const absolute = join(root, path);
  const stats = statSync(absolute);

  if (stats.isDirectory()) {
    for (const entry of readdirSync(absolute).sort()) {
      collect(join(path, entry), files);
    }
    return files;
  }

  const name = relative(root, absolute).split(sep).join("/");
  if (!name.endsWith(".DS_Store")) {
    files.push({ name, data: readFileSync(absolute) });
  }
  return files;
}

const crcTable = new Uint32Array(256);
for (let index = 0; index < 256; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  crcTable[index] = value >>> 0;
}

function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

// Fixed timestamp so repeated builds of the same files are byte-identical.
const dosTime = 0;
const dosDate = ((2020 - 1980) << 9) | (1 << 5) | 1;

const files = targets.flatMap((target) => collect(target));
const localParts = [];
const centralParts = [];
let offset = 0;

for (const file of files) {
  const name = Buffer.from(file.name, "utf8");
  const crc = crc32(file.data);
  const compressed = deflateRawSync(file.data, { level: 9 });

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(dosTime, 10);
  local.writeUInt16LE(dosDate, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(file.data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);

  localParts.push(local, name, compressed);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(dosTime, 12);
  central.writeUInt16LE(dosDate, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(file.data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38);
  central.writeUInt32LE(offset, 42);

  centralParts.push(central, name);
  offset += local.length + name.length + compressed.length;
}

const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);

const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(0, 4);
end.writeUInt16LE(0, 6);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralSize, 12);
end.writeUInt32LE(offset, 16);
end.writeUInt16LE(0, 20);

mkdirSync(outputDir, { recursive: true });
writeFileSync(outputPath, Buffer.concat([...localParts, ...centralParts, end]));

console.log(
  `Packaged ${files.length} files into ${relative(root, outputPath)} (${manifest.version}).`
);