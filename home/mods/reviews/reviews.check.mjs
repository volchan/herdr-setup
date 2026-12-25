// Self-check of where a review opens (its own URL here, the forwarded port for a remote one) and the start time: node mods/reviews/reviews.check.mjs
// @ts-nocheck: a Node script (fs, assert, import.meta.url), not Herdr runtime code: the mod's jsconfig has no Node types.
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
let forwarded = null;
const shared = (key) => (key === "ports.forwarded" ? forwarded : null);
const openUrl = new Function("shared", `${/function openUrl[\s\S]*?\n}\n/.exec(src)[0]}; return openUrl;`)(shared);
const clock = new Function(`${/const clock = .*;/.exec(src)[0]} return clock;`)();

assert.equal(openUrl({ url: "http://localhost:19432", machine: null, port: 19432 }), "http://localhost:19432", "this computer: its own URL");
assert.equal(openUrl({ url: "http://localhost:19432", machine: null, port: 19432, stale: true }), null, "unreachable: nothing to open");
assert.equal(openUrl({ url: "http://localhost:19432", machine: "build-box", port: 19432 }), null, "remote, not forwarded (no Ports block)");
forwarded = { "build-box": { 19432: 19433 }, homelab: {} };
assert.equal(openUrl({ url: "http://localhost:19432", machine: "build-box", port: 19432 }), "http://localhost:19433", "remote: the local end of its forward");
assert.equal(openUrl({ url: "http://localhost:19432", machine: "homelab", port: 19432 }), null, "remote, port not forwarded yet");

assert.equal(clock(new Date(2026, 0, 2, 9, 5).getTime()), "09:05");
assert.equal(clock(new Date(2026, 0, 2, 23, 59).getTime()), "23:59");
console.log("reviews check: ok");
