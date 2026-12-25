// Self-check of the Updates list logic (groups, order, stale details, per-cache queue) and the helpers' wording: node mods/mod-updates/updates.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs or assert types there)
import fs from "fs"; import assert from "assert";

const src = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const main = src("./main.js"), publisher = src("./publisher.js");
// A ModUpdates method, taken as written, to call on a plain object standing for the view.
const method = (name) => new RegExp(`\\n  ${name}\\([^)]*\\) (?:\\{[^\\n]*\\}(?=\\n)|\\{[\\s\\S]*?\\n  \\})`).exec(main)[0];
const shared = {};
const methods = new Function("shared", `return { ${["groupOf", "groups", "order", "conflicting", "resolvers", "dropStale", "applyKnown", "locked", "checking"].map(method).join(",")} };`)((k) => shared[k]);
const view = (state) => Object.assign(Object.create(methods), { names: [], rows: {}, results: {}, details: {}, busy: null, publisher: true, batch: { done: 0, total: 0 }, locks: {}, agents: [], local: null }, state);

// Groups: done here, then failed checks, then what needs the person, then up to date; last known rows keep their place.
let v = view({
  names: ["a", "b", "c", "d", "e", "f", "g"],
  rows: {
    a: { name: "a", fresh: true, update: true }, b: { name: "b", fresh: true, update: false }, c: { name: "c", failed: "@offline" },
    d: { name: "d", fresh: false, update: false, patched: 2 }, e: { name: "e", fresh: false, update: false }, g: { name: "g", fresh: true, update: false },
  },
  results: { b: { ok: true, files: 3 }, g: { ok: false, conflicts: ["main.js"] } },
});
assert.deepEqual(v.groups(), { todo: ["a", "e", "f", "g"], failed: ["c"], done: ["b"], ok: ["d"] });
assert.deepEqual(v.order(), ["a", "e", "f", "g", "c", "b", "d"]);
v.busy = "c";
assert.equal(v.groupOf("c"), "todo", "a mod being updated is not shown as a failed check");
v.publisher = false;
assert.deepEqual(v.order(), [], "an installed copy lists no external mods");

// Conflicts come from the details read or a failed update, once each.
v = view({ details: { a: { conflicts: ["x.js"] }, b: { conflicts: [] } }, results: { a: { ok: false, conflicts: ["x.js"] }, c: { ok: false, conflicts: ["y.js"] }, d: { ok: true, conflicts: ["z"] } } });
assert.deepEqual(v.conflicting(), ["a", "c"]);

// A newer upstream head drops the details read; a new base (a merge done meanwhile) drops a failed result too.
v = view({ details: { a: { head: "h1", base: "b1" }, b: { head: "h1", base: "b1" } }, results: { a: { ok: false }, b: { ok: true } } });
v.dropStale({ name: "a", head: "h2", base: "b1", update: true }, { name: "a", base: "b1" });
assert.deepEqual(Object.keys(v.results), ["a", "b"], "same base, still to update: the failure stays on screen");
v.dropStale({ name: "a", head: "h2", base: "b2", update: true }, { name: "a", base: "b1" });
v.dropStale({ name: "b", head: "h1", base: "b1", update: true }, { name: "b", base: "b1" });
assert.deepEqual(Object.keys(v.details), ["b"]);
assert.deepEqual(Object.keys(v.results), ["b"]);
v.dropStale({ name: "b", head: "h1", base: "b1", update: false }, { name: "b", base: "b1" });
assert.deepEqual(Object.keys(v.details), [], "nothing left to update: the details are gone");
assert.deepEqual(Object.keys(v.results), ["b"], "a successful update stays");

// Known status read again: the row's own check state is kept.
v = view({ rows: { a: { name: "a", fresh: true, failed: null, checking: false } } });
v.applyKnown([{ name: "a", update: false, base: "b2" }, { name: "zz", update: true }, { name: "a", error: "x" }]);
assert.deepEqual(v.rows, { a: { name: "a", update: false, base: "b2", fresh: true, failed: null, checking: false } });

// Resolvers: the main agent chosen in Volchan's Herd first, then the other chosen ones; none chosen: every installed one.
const agents = [{ key: "claude", installed: true, run: ["claude"] }, { key: "codex", installed: true, run: ["codex"] }, { key: "pi", installed: false, run: ["pi"] }, { key: "x", installed: true, run: [] }];
v = view({ agents, local: { answers: { agents: ["claude", "codex", "pi"], main_agent: "codex" } } });
assert.deepEqual(v.resolvers().map((a) => a.key), ["codex", "claude"]);
v = view({ agents });
shared["herd.agents"] = { agents: ["claude"], main: "claude" };
assert.deepEqual(v.resolvers().map((a) => a.key), ["claude"]);
shared["herd.agents"] = null;
assert.deepEqual(v.resolvers().map((a) => a.key), ["claude", "codex"]);

// Checking: the cached state warming up, or a batch not finished.
assert.equal(view({ warming: true }).checking(), true);
assert.equal(view({ batch: { done: 2, total: 3 } }).checking(), true);
assert.equal(view({ batch: { done: 3, total: 3 } }).checking(), false);

// One job at a time per repository cache, even when one fails; other caches don't wait.
v = view();
const log = [], later = (ms, x, fail) => () => new Promise((ok, ko) => setTimeout(() => { log.push(x); (fail ? ko : ok)(x); }, ms));
const jobs = [v.locked("c1", later(30, "a", true)).catch(() => "failed"), v.locked("c1", later(1, "b")), v.locked("c2", later(10, "c"))];
assert.deepEqual(await Promise.all(jobs), ["failed", "b", "c"]);
assert.deepEqual(log, ["c", "a", "b"]);

// The helper's "@code" errors are worded in the language shown; git's are shown as they are.
const helperText = new Function("t", `${/const helperText = .*;/.exec(publisher)[0]} return helperText;`)((k) => `<${k}>`);
assert.equal(helperText("@offline"), "<helper.offline>");
assert.equal(helperText("fatal: not a git repository"), "fatal: not a git repository");
assert.equal(helperText(undefined), undefined);
const repoName = new Function(`${/const repoName = .*;/.exec(publisher)[0]} return repoName;`)();
assert.equal(repoName("https://github.com/owner/repo.git"), "owner/repo");
assert.equal(repoName("file:///Users/me/src/repo"), "src/repo");

console.log("updates check: ok");
