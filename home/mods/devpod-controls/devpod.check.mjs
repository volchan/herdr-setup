// Self-check of the pure parts (CLI JSON, workspace keys, commands, the create source, ANSI stripping): node mods/devpod-controls/devpod.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert or URL types there)
import fs from "fs"; import assert from "assert"; import { spawnSync } from "child_process";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const pick = (re) => re.exec(src)[0];
const tr = (k) => k;
const { json, keyOf, ACTIONS, ANSI, source, DEVPOD } = new Function("tr", `
${pick(/const DEVPOD = .*;/)}
${pick(/const UP = .*;/)}
${pick(/const ACTIONS = \{[\s\S]*?\n\};/)}
${pick(/const json = .*;/)}
${pick(/const keyOf = .*;/)}
${pick(/const ANSI = .*;/)}
function ${pick(/ {2}source\(\) \{[\s\S]*?\n {2}\}/).trim()}
return { json, keyOf, ACTIONS, ANSI, source, DEVPOD };`)(tr);

// devpod prints log lines before its JSON.
assert.deepEqual(json('info loading provider\n[{"id":"api"}]'), [{ id: "api" }]);
assert.deepEqual(json('{"state":"Running"}'), { state: "Running" });
assert.throws(() => json("no json here"));

assert.equal(keyOf({ action: "stop", id: "api" }), "api");
assert.equal(keyOf({ action: "create", source: "github.com/acme/web-app.git", name: null }), "web-app");
assert.equal(keyOf({ action: "create", source: "/Users/me/code/site/", name: null }), "", "a trailing slash is stripped by source(), not here");
assert.equal(keyOf({ action: "create", source: "github.com/acme/web", name: "mine" }), "mine");

assert.deepEqual(ACTIONS.stop.argv({ id: "api" }), [DEVPOD, "stop", "api"]);
assert.deepEqual(ACTIONS.create.argv({ source: "github.com/acme/web", name: null }), [DEVPOD, "up", "github.com/acme/web", "--ide", "none"]);
assert.deepEqual(ACTIONS.create.argv({ source: "/x", name: "w1" }), [DEVPOD, "up", "/x", "--id", "w1", "--ide", "none"]);
const restart = ACTIONS.restart.argv({ id: "api" });
assert.equal(restart[0], "sh");
assert.equal(spawnSync("/bin/sh", ["-n", "-c", restart[2]]).status, 0, "the restart line parses");
assert.match(restart[2], /stop api && ".*" up api --ide none$/);

const form = (mode, repo = "", folder = "") => ({ mode, repo: { value: () => repo }, folder: { value: () => folder } });
assert.equal(source.call(form("github", " acme/web ")), "github.com/acme/web");
assert.equal(source.call(form("github", "https://gitlab.com/a/b.git")), "https://gitlab.com/a/b.git");
assert.equal(source.call(form("github", "git@github.com:a/b.git")), "git@github.com:a/b.git");
assert.throws(() => source.call(form("github", "not a repo")), /create.errRepo/);
assert.equal(source.call(form("local", "", "/Users/me/site//")), "/Users/me/site");
assert.throws(() => source.call(form("local", "", "code/site")), /create.errFolder/);

assert.equal("\x1b[1;32mok\x1b[0m \x1b]0;title\x07done".replace(ANSI, ""), "ok done");
console.log("devpod check: ok");
