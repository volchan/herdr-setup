// Self-check of the list's pure logic (relative times, pr-status's error codes, review order, merge mode and blockers): node mods/pull-requests/pr.check.mjs
// @ts-nocheck: a Node script (fs, assert, import.meta.url), not Herdr runtime code: the mod's jsconfig has no Node types.
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const tr = (key, args) => (args ? `${key} ${JSON.stringify(args)}` : key);
const pull = (re, name, deps = {}) => new Function(...Object.keys(deps), `${re.exec(src)[0]}; return ${name};`)(...Object.values(deps));
// A method as a function of `self` (its `this`).
const method = (name, deps = {}) => {
  const m = new RegExp(`\\n  ${name}\\(([^)]*)\\) \\{([\\s\\S]*?)\\n  \\}\\n`).exec(src);
  const fn = new Function(...Object.keys(deps), `return function (${m[1]}) {${m[2]}\n};`)(...Object.values(deps));
  return (self, ...args) => fn.call(self, ...args);
};

const ago = pull(/function ago[\s\S]*?\n}\n/, "ago", { tr });
const now = Date.now();
assert.equal(ago(now - 20000), "time.now");
assert.equal(ago(now - 5 * 60000), 'time.min {"n":5}');
assert.equal(ago(now - 47 * 3600000), 'time.h {"n":47}', "hours up to two days");
assert.equal(ago(now - 49 * 3600000), 'time.d {"n":2}');

const errText = pull(/const errText = .*;/, "errText", { tr });
assert.equal(errText("@noRepo"), 'error.noRepo {"arg":""}');
assert.equal(errText("@ghMissing gh 2.40"), 'error.ghMissing {"arg":"gh 2.40"}', "an @code's argument");
assert.equal(errText("HTTP 502 from gh"), "HTTP 502 from gh", "other text as it is");

const REVIEW_ORDER = pull(/const REVIEW_ORDER =.*;/, "REVIEW_ORDER");
const reviewRank = pull(/const reviewRank = .*;/, "reviewRank", { REVIEW_ORDER });
const order = [{ id: 1, mine_state: "approved" }, { id: 2, mine_state: "pending" }, { id: 3, mine_state: "approved", rerequested: true }, { id: 4, mine_state: "rejected" }, { id: 5 }, { id: 6, mine_state: "waiting" }];
assert.deepEqual([...order].sort((a, b) => reviewRank(a) - reviewRank(b) || b.id - a.id).map((p) => p.id), [3, 2, 6, 4, 1, 5], "re-requested first, then still to vote");

const mergeBlocker = method("mergeBlocker", { tr });
assert.equal(mergeBlocker({}, { ci: "failed", review: "approved" }), "block.ciFailed");
assert.equal(mergeBlocker({}, { ci: "queued", review: "approved" }), "block.ciQueued");
assert.equal(mergeBlocker({}, { ci: "passed", review: "waiting" }), "block.notApproved");
assert.equal(mergeBlocker({}, { ci: "none", review: "none" }), null, "no CI, no required review: mergeable");
assert.equal(mergeBlocker({}, { ci: "passed", review: "approved" }), null);

const mergeOf = method("mergeOf");
const self = { mergeChoice: {}, defaultMerge: "squash" };
assert.equal(mergeOf(self, { id: 7, merges: ["merge", "squash"] }), "squash", "the default when the repo allows it");
assert.equal(mergeOf(self, { id: 7, merges: ["merge", "rebase"] }), "merge", "else the repo's first");
self.mergeChoice[7] = "rebase";
assert.equal(mergeOf(self, { id: 7, merges: ["merge", "rebase"] }), "rebase", "the card's pick first");
assert.equal(mergeOf(self, { id: 8 }), undefined);
console.log("pr check: ok");
