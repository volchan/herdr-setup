// Self-check of the machine-login toast's parser: node mods/islands-toast/toast.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert or URL types there)
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const login = new Function(`return ${/const login = (\/.*\/)\.exec/.exec(src)[1]};`)();
const machine = (body) => login.exec(body)?.[1] ?? null;

assert.equal(machine("homelab needs login; run hc machine login homelab"), "homelab");
assert.equal(machine("dev-box.lan_2 needs login; run hc machine login dev-box.lan_2"), "dev-box.lan_2");
assert.equal(machine("homelab needs login; run hc machine login other"), null, "the command names the same machine");
assert.equal(machine("Homelab needs login; run hc machine login Homelab"), null, "lower-case names only");
assert.equal(machine("-x needs login; run hc machine login -x"), null, "no name starting with a dash");
assert.equal(machine("a; rm -rf ~ needs login; run hc machine login a; rm -rf ~"), null, "no shell text in the copied command");
assert.equal(machine(`${"a".repeat(33)} needs login; run hc machine login ${"a".repeat(33)}`), null, "32 characters at most");
assert.equal(machine("homelab needs login; run hc machine login homelab\nmore"), null, "the whole body");
console.log("toast check: ok");
