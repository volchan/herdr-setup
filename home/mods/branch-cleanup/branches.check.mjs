// Self-check of branches.js on scratch git repos, plus its git output readers: node mods/branch-cleanup/branches.check.mjs
// (CHECK_TMP=<dir> puts the repos there instead of the system's temp folder).
// @ts-nocheck: a Node script (fs, assert, child_process, process.env), not Herdr runtime code: the mod's jsconfig has no Node types.
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert"; import { execFileSync } from "child_process";

const dir = fs.mkdtempSync(path.join(process.env.CHECK_TMP ?? os.tmpdir(), "branches-check-"));
fs.writeFileSync(path.join(dir, "branches.mjs"), fs.readFileSync(new URL("./branches.js", import.meta.url), "utf8"));
const { scan, changed, remove, reason, parseWorktrees } = await import(path.join(dir, "branches.mjs"));

let clock = 1_700_000_000;
/** @param {string} cwd @param {...string} args @returns {string} */
const sh = (cwd, ...args) => {
  clock += 3600;
  const date = `${clock} +0000`;
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, LC_ALL: "C", LANGUAGE: "C", GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" } }).trim();
};
/** @type {import("./branches.js").Git} */
const git = async (cwd, args) => {
  try { return { ok: true, out: sh(cwd, ...args), err: "" }; }
  catch (/** @type {any} */ e) { return { ok: false, out: String(e.stdout ?? "").trim(), err: String(e.stderr ?? e.message).trim() }; }
};
/** @param {string} repo @param {string} file */
const commit = (repo, file) => { fs.writeFileSync(path.join(repo, file), file + clock); sh(repo, "add", file); sh(repo, "commit", "-qm", file); };

const origin = path.join(dir, "origin.git"), seed = path.join(dir, "seed"), repo = path.join(dir, "shop"), wts = path.join(dir, "wt");
sh(dir, "init", "-q", "--bare", "-b", "main", origin);
sh(dir, "init", "-q", "-b", "main", seed); commit(seed, "readme"); sh(seed, "remote", "add", "origin", origin); sh(seed, "push", "-q", "origin", "main");
sh(dir, "clone", "-q", origin, repo);
sh(repo, "branch", "feat/current");
const branch = (/** @type {string} */ b, push = false) => { sh(repo, "switch", "-q", "-c", b, "main"); commit(repo, b.replace("/", "-")); if (push) sh(repo, "push", "-q", "-u", "origin", b); sh(repo, "switch", "-q", "main"); };
branch("fix/merged"); sh(repo, "merge", "-q", "--no-ff", "-m", "m1", "fix/merged");
branch("chore/on-origin", true); sh(repo, "merge", "-q", "--no-ff", "-m", "m2", "chore/on-origin");
for (const b of ["feat/squash", "feat/squash2"]) { branch(b, true); sh(repo, "merge", "-q", "--squash", b); sh(repo, "commit", "-qm", `squash ${b}`); }
branch("feat/gone-clean", true); sh(repo, "push", "-q", "origin", "feat/gone-clean:keep");
sh(repo, "push", "-q", "origin", "main");
for (const b of ["feat/squash", "feat/squash2", "feat/gone-clean"]) sh(repo, "push", "-q", "origin", "--delete", b);
const wt = (/** @type {string} */ name, /** @type {string} */ ref, detach = false) => {
  sh(repo, "worktree", "add", "-q", ...(detach ? ["--detach"] : []), path.join(wts, name), ref);
  return fs.realpathSync(path.join(wts, name));
};
for (const b of ["feat/wt-free", "feat/wt-open", "feat/wt-dirty", "feat/wt-prune", "feat/wt-locked"]) branch(b, true);
const free = wt("free", "feat/wt-free"), open = wt("open", "feat/wt-open"), dirty = wt("dirty", "feat/wt-dirty");
const prune = wt("prune", "feat/wt-prune"), locked = wt("locked", "feat/wt-locked"), detached = wt("detached", "main", true);
commit(detached, "spike"); fs.writeFileSync(path.join(dirty, "x"), "1"); fs.writeFileSync(path.join(dirty, "y"), "2");
fs.rmSync(prune, { recursive: true }); sh(repo, "worktree", "lock", "--reason", "agent running", locked);
sh(repo, "switch", "-q", "feat/current");
const squashOid = sh(repo, "rev-parse", "feat/squash");

const ctx = (/** @type {any} */ over = {}) => ({ folder: repo, fetch: true, openSpace: (/** @type {string} */ p) => (p === open ? "Spike" : null),
  prs: async (/** @type {string} */ _url, /** @type {string[]} */ names) => { assert.deepEqual(names.sort(), ["feat/squash", "feat/squash2"]); return { "feat/squash": { id: 7, head: squashOid, url: "u" }, "feat/squash2": { id: 8, head: "other", url: "u" } }; }, ...over });

const s = await scan(git, ctx());
const by = Object.fromEntries(s.items.map((/** @type {any} */ i) => [i.key, i]));
assert.equal(s.base, "origin/main"); assert.equal(s.baseName, "main"); assert.equal(s.current, "feat/current"); assert.equal(s.repo.name, "shop");
assert.equal(s.fetchFailed, false); assert.equal(s.prFailed, false);
assert.deepEqual(Object.keys(by).sort(), ["gone:feat/gone-clean", "gone:feat/squash", "gone:feat/squash2", "merged:chore/on-origin", "merged:fix/merged",
  ...[detached, dirty, free, locked, open, prune].map((p) => `worktree:${p}`)].sort(), "never: main, feat/current, worktree branches");
assert.equal(by["merged:fix/merged"].safe, true); assert.equal(by["merged:fix/merged"].upstream, "");
assert.equal(by["merged:chore/on-origin"].upstream, "origin/chore/on-origin");
assert.equal(by["gone:feat/squash"].safe, true); assert.equal(by["gone:feat/squash"].pr.id, 7);
assert.equal(by["gone:feat/squash2"].safe, false); assert.equal(by["gone:feat/squash2"].count.unique, 1); assert.equal(by["gone:feat/squash2"].pr, null);
assert.equal(by["gone:feat/gone-clean"].safe, true); assert.equal(by["gone:feat/gone-clean"].count.unique, 0);
assert.equal(by[`worktree:${free}`].safe, true);
assert.equal(by[`worktree:${open}`].flags.open, "Spike"); assert.equal(by[`worktree:${open}`].safe, false);
assert.equal(by[`worktree:${dirty}`].count.dirty, 2); assert.equal(by[`worktree:${dirty}`].safe, false);
assert.equal(by[`worktree:${prune}`].flags.prunable, true); assert.equal(by[`worktree:${prune}`].safe, true);
assert.equal(by[`worktree:${locked}`].flags.locked, "agent running");
assert.equal(by[`worktree:${detached}`].flags.detached, true); assert.equal(by[`worktree:${detached}`].flags.unique, true); assert.equal(by[`worktree:${detached}`].safe, false);
const firstAmber = s.items.findIndex((/** @type {any} */ i) => !i.safe);
assert.ok(s.items.slice(firstAmber).every((/** @type {any} */ i) => !i.safe), "safe first");

// PRs that can't be asked: squashed branches stay amber.
const noPr = await scan(git, ctx({ prs: async () => /** @type {any} */ (null), fetch: false }));
assert.equal(noPr.prFailed, true); assert.equal(noPr.items.find((/** @type {any} */ i) => i.key === "gone:feat/squash").safe, false);

// changed(): a new commit, new changes, a deleted item.
commit(free, "late"); fs.writeFileSync(path.join(dirty, "z"), "3");
const again = await scan(git, ctx({ fetch: false }));
const now = (/** @type {string} */ k) => /** @type {any} */ ( again.items.find((/** @type {any} */ i) => i.key === k));
assert.equal(changed(by[`worktree:${free}`], now(`worktree:${free}`)), true, "oid moved");
assert.equal(changed(by[`worktree:${dirty}`], now(`worktree:${dirty}`)), true, "more changes");
assert.equal(changed(by["merged:fix/merged"], now("merged:fix/merged")), false);
assert.equal(changed(by["merged:fix/merged"], undefined), true, "gone");

// Deleting: the safe items and the accepted dirty, open and locked worktrees.
/** @type {string[]} */
const closed = [];
const pick = again.items.filter((/** @type {any} */ i) => i.safe || [dirty, open, locked].includes(i.path));
const r = await remove(git, again, pick, async (/** @type {string} */ p) => { closed.push(p); return ""; });
assert.deepEqual(closed, [open]);
assert.deepEqual(r.failed.map((/** @type {any} */ f) => [f.item.path, f.reason]), [[locked, "reason.locked"]]);
const heads = sh(repo, "for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n").sort();
assert.deepEqual(heads, ["feat/current", "feat/squash2", "feat/wt-dirty", "feat/wt-free", "feat/wt-locked", "feat/wt-open", "feat/wt-prune", "main"], "merged (-D after is-ancestor) and gone branches deleted, worktree branches kept");
const left = sh(repo, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9));
assert.deepEqual(left.slice(1).sort(), [detached, locked].sort(), "free, dirty, open and prune removed");
assert.ok(sh("/", "ls-remote", "--heads", origin).includes("refs/heads/chore/on-origin"), "remote branches untouched");

// No default branch: merged branches can't be told.
const bare = path.join(dir, "trunk");
sh(dir, "init", "-q", "-b", "trunk", bare); commit(bare, "a"); sh(bare, "branch", "other");
const nb = await scan(git, { folder: bare, fetch: true, openSpace: () => /** @type {string | null} */ (null) });
assert.equal(nb.base, null); assert.deepEqual(nb.items, []);
assert.equal(await scan(git, { folder: dir, fetch: false, openSpace: () => /** @type {string | null} */ (null) }), null, "outside git");

// git's refusals (in English: GIT_C) as reasons; anything else shows git's own line.
assert.equal(reason("fatal: '/w' contains modified or untracked files, use --force to delete it"), "reason.dirty");
assert.equal(reason("fatal: working trees containing submodules cannot be moved or removed"), "reason.submodules");
assert.equal(reason("fatal: cannot remove a locked working tree"), "reason.locked");
assert.equal(reason("error: Cannot delete branch 'x' checked out at '/w'"), "reason.checkedOut");
assert.equal(reason("error: The branch 'x' is not fully merged."), "reason.notMerged");
assert.equal(reason("fatal: something else"), null);
// The porcelain list: main first, a locked worktree with and without a reason, a detached and a prunable one.
assert.deepEqual(parseWorktrees(`worktree /r
HEAD aaa
branch refs/heads/main

worktree /r-feat
HEAD bbb
branch refs/heads/feat/x
locked moving disks

worktree /r-det
HEAD ccc
detached
locked

worktree /gone
HEAD ddd
branch refs/heads/old
prunable gitdir file points to non-existent location
`).map((c) => [c.path, c.head, c.branch, c.detached, c.locked, c.prunable]), [
  ["/r", "aaa", "main", false, null, false],
  ["/r-feat", "bbb", "feat/x", false, "moving disks", false],
  ["/r-det", "ccc", null, true, "", false],
  ["/gone", "ddd", "old", false, null, true],
]);

// The dialog's worktree paths: the home folder as ~, also when git gives macOS's /private/tmp for /tmp.
const view = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const tildeAt = (h) => new Function("home", `${/const tilde = [\s\S]*?\n};\n/.exec(view)[0]} return tilde;`)(() => h);
assert.equal(tildeAt("/Users/me")("/Users/me/code/shop-feat", false), "~/code/shop-feat");
assert.equal(tildeAt("/Users/me/")("/Users/me/code/shop-feat", false), "~/code/shop-feat");
assert.equal(tildeAt("/tmp/demo")("/private/tmp/demo/code/shop-feat", false), "~/code/shop-feat");
assert.equal(tildeAt("/Users/me")("/Users/me-old/code", false), "/Users/me-old/code", "another home that starts the same");
assert.equal(tildeAt("/Users/me")("/Users/me/code", true), "/Users/me/code", "a remote path stays whole");
assert.equal(tildeAt("C:\\Users\\x")("C:/Users/x/code", false), "~/code");

fs.rmSync(dir, { recursive: true, force: true });
console.log("branches check: ok");
