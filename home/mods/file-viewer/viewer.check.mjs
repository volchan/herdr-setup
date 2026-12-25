// Self-check of the file viewer's extension and staged-copy age parsing: node mods/file-viewer/viewer.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert or URL types there)
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const pick = (name) => new Function(`${new RegExp(`const ${name} = .*;`).exec(src)[0]} return ${name};`)();
const extOf = pick("extOf"), madeAt = pick("madeAt");

assert.equal(extOf("/a/b/README.MD"), "md");
assert.equal(extOf("/a/b/archive.tar.gz"), "gz");
assert.equal(extOf("/a/b/Makefile"), "txt");
assert.equal(extOf("/a/b/.zshrc"), "zshrc");

const now = Date.UTC(2026, 11, 25, 12);
const staged = `k3j9x0ab-${now.toString(36)}.png`;
assert.equal(madeAt(staged), now);
const old = `a-${(now - 86400001).toString(36)}.svg`, recent = `b-${(now - 3600000).toString(36)}.jpg`;
assert.deepEqual([old, recent, staged].filter((n) => now - madeAt(n) > 86400000), [old], "copies older than a day go");
assert.ok(Number.isNaN(madeAt("_.png")), "a name without a time has no age (kept)");
console.log("viewer check: ok");
