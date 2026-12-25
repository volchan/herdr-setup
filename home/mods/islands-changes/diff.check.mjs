// Self-check of the Changes panel's diff helpers (line count, tab stops, numbered rows): node mods/islands-changes/diff.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert or URL types there)
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const line = (name) => new RegExp(`const ${name} = .*;`).exec(src)[0];
const { countLines, untab, diffRows } = new Function(`${line("countLines")}\n${line("untab")}\n${/function diffRows[\s\S]*?\n}\n/.exec(src)[0]}
return { countLines, untab, diffRows };`)();

assert.equal(countLines(""), 0);
assert.equal(countLines("a"), 1);
assert.equal(countLines("a\n"), 1);
assert.equal(countLines("a\nb\n"), 2);
assert.equal(countLines("a\n\n"), 2);

assert.equal(untab("\tx"), "    x");
assert.equal(untab("ab\tx"), "ab  x");
assert.equal(untab("abcd\tx"), "abcd    x");
assert.equal(untab("a\tb\tc"), "a   b   c");
assert.equal(untab("no tabs"), "no tabs");

assert.deepEqual(diffRows([
  "@@ -10,3 +20,4 @@ fn",
  " keep",
  "-gone",
  "+new",
  "+\tindented",
  "+",
  "\\ No newline at end of file",
  " tail",
]), [
  { kind: "@", text: "@@ -10,3 +20,4 @@ fn" },
  { kind: " ", number: 20, text: "keep" },
  { kind: "-", number: 11, text: "gone" },
  { kind: "+", number: 21, text: "new" },
  { kind: "+", number: 22, text: "    indented" },
  { kind: "+", number: 23, text: " " },
  { kind: "", text: "\\ No newline at end of file" },
  { kind: " ", number: 24, text: "tail" },
]);
assert.deepEqual(diffRows(["@@ -0,0 +1 @@", "+only"]).map((r) => r.number), [undefined, 1], "a hunk without counts");
console.log("diff check: ok");
