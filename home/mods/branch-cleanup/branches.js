// What a repo can lose without losing work: its other worktrees, its branches merged into the default branch, and
// those whose remote branch was deleted. Pure (no "herdr"): git comes in as a function, so it runs on the space's
// machine in the mod and on scratch repos in branches.check.mjs.

/** @typedef {{ ok: boolean, out: string, err: string }} GitResult */
/** @typedef {(cwd: string, args: string[], timeout?: number) => Promise<GitResult>} Git */
/** @typedef {{ id: number | string, head: string, url: string }} MergedPr */
/**
 * @typedef {object} ScanCtx
 * @property {string} folder Where the space is (any folder of the checkout).
 * @property {boolean} fetch Run `git fetch --prune` first.
 * @property {(path: string, all: string[]) => string | null} openSpace The name of the space open on a checkout.
 * @property {(remote: string, branches: string[]) => Promise<Record<string, MergedPr> | null>} [prs] Merged PRs by
 *   branch; null when they can't be asked.
 */
/**
 * @typedef {object} Flags
 * @property {boolean} dirty Uncommitted changes (worktrees).
 * @property {string | null} open The space open on it (worktrees).
 * @property {boolean} unique Commits that exist nowhere else.
 * @property {string | null} locked Locked worktree: its reason, or "" without one.
 * @property {boolean} prunable The worktree's folder is gone.
 * @property {boolean} detached No branch checked out (worktrees).
 */
/**
 * @typedef {object} Item
 * @property {string} key kind + name, the same across scans.
 * @property {"worktree" | "merged" | "gone"} kind
 * @property {string} name The branch (or the path of a detached worktree).
 * @property {string | null} path The worktree's folder.
 * @property {string} oid The commit it points to.
 * @property {number} at Last commit, unix seconds.
 * @property {string} upstream The remote branch it tracks, "" without one.
 * @property {boolean} merged In the default branch.
 * @property {MergedPr | null} pr Its merged pull request, with the same last commit.
 * @property {{ dirty: number, unique: number }} count
 * @property {Flags} flags
 * @property {boolean} safe Nothing can be lost: checked by default.
 */
/**
 * @typedef {object} Scan
 * @property {{ top: string, main: string, name: string }} repo
 * @property {string | null} base The default branch's ref (origin/main), null when none is found.
 * @property {string | null} baseName Its short name (main).
 * @property {string | null} current The branch checked out in the space's checkout.
 * @property {boolean} fetched The remote was fetched just now.
 * @property {boolean} fetchFailed
 * @property {boolean} prFailed Merged PRs were needed and couldn't be asked.
 * @property {Item[]} items Safe first, then newest first.
 * @property {number} at When it was read (ms).
 */
/** @typedef {{ path: string, head: string, branch: string | null, detached: boolean, bare: boolean, locked: string | null, prunable: boolean }} Checkout */
/** @typedef {{ item: Item, reason: string | null, raw: string }} Failure */

const FETCH_MS = 20_000;
const REMOVE_MS = 600_000;
const NO_LOCKS = ["--no-optional-locks", "-c", "core.fsmonitor=false"];

/**
 * `git worktree list --porcelain`, the main checkout first.
 * @param {string} out
 * @returns {Checkout[]}
 */
export function parseWorktrees(out) {
  return out.split(/\n\n+/).map((block) => block.split("\n")).filter((l) => l[0]?.startsWith("worktree ")).map((lines) => {
    const field = (/** @type {string} */ k) => lines.find((l) => l === k || l.startsWith(k + " "));
    const locked = field("locked");
    return {
      path: lines[0].slice(9),
      head: field("HEAD")?.slice(5) ?? "",
      branch: field("branch")?.slice(7).replace(/^refs\/heads\//, "") ?? null,
      detached: Boolean(field("detached")),
      bare: Boolean(field("bare")),
      locked: locked === undefined ? null : locked.slice(7),
      prunable: Boolean(field("prunable")),
    };
  });
}

/**
 * The default branch: origin/HEAD, else the first of origin/main, origin/master, main, master.
 * @param {Git} git
 * @param {string} cwd
 * @returns {Promise<string | null>}
 */
async function defaultBranch(git, cwd) {
  const head = await git(cwd, ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]);
  if (head.ok && head.out) return head.out;
  for (const ref of ["origin/main", "origin/master", "main", "master"])
    if ((await git(cwd, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])).ok) return ref;
  return null;
}

/**
 * Commits of `oid` on no remote branch and not in the base.
 * @param {Git} git
 * @param {string} cwd
 * @param {string} oid
 * @param {string | null} base
 * @returns {Promise<number>}
 */
async function uniqueCount(git, cwd, oid, base) {
  const r = await git(cwd, ["rev-list", "--count", oid, "--not", "--remotes", ...(base ? [base] : [])]);
  return r.ok ? Number(r.out) || 0 : 1;
}

/**
 * Everything the dialog lists, read fresh. null outside git.
 * @param {Git} git
 * @param {ScanCtx} ctx
 * @returns {Promise<Scan | null>}
 */
export async function scan(git, ctx) {
  const [top, common] = await Promise.all([
    git(ctx.folder, ["rev-parse", "--show-toplevel"]),
    git(ctx.folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
  ]);
  if (!top.ok || !common.ok) return null;
  const main = common.out.endsWith("/.git") ? common.out.slice(0, -5) : common.out;
  const parts = main.split("/"), name = parts.at(-1) === ".bare" ? parts.at(-2) : parts.at(-1);
  const remote = await git(main, ["remote", "get-url", "origin"]);
  let fetchFailed = false;
  if (ctx.fetch && remote.ok) fetchFailed = !(await git(main, ["fetch", "--prune", "--quiet", "origin"], FETCH_MS)).ok;

  const base = await defaultBranch(git, main);
  const baseName = base?.replace(/^origin\//, "") ?? null;
  const [wt, refs, merged, current] = await Promise.all([
    git(main, ["-c", "core.quotePath=false", "worktree", "list", "--porcelain"]),
    git(main, ["for-each-ref", "--format=%(refname:short)%09%(objectname)%09%(upstream:short)%09%(upstream:track)%09%(committerdate:unix)", "refs/heads"]),
    base ? git(main, ["for-each-ref", `--merged=${base}`, "--format=%(refname:short)", "refs/heads"]) : Promise.resolve({ ok: true, out: "", err: "" }),
    git(top.out, ["symbolic-ref", "--quiet", "--short", "HEAD"]),
  ]);
  const checkouts = parseWorktrees(wt.out);
  const branches = refs.out.split("\n").filter(Boolean).map((l) => {
    const [ref, oid, upstream, track, at] = l.split("\t");
    return { ref, oid, upstream, gone: track === "[gone]", at: Number(at) || 0 };
  });
  const when = new Map(branches.map((b) => [b.ref, b.at]));
  const inBase = new Set(merged.out.split("\n").filter(Boolean));
  const never = new Set([baseName, ...checkouts.map((c) => c.branch)].filter(Boolean));
  const paths = checkouts.map((c) => c.path);

  /** @type {Item[]} */
  const items = [];
  /** @param {Partial<Flags>} f @returns {Flags} */
  const flags = (f) => ({ dirty: false, open: null, unique: false, locked: null, prunable: false, detached: false, ...f });

  await Promise.all(checkouts.slice(1).filter((c) => !c.bare).map(async (c) => {
    const dirty = c.prunable ? 0 : (await git(c.path, [...NO_LOCKS, "status", "--porcelain"])).out.split("\n").filter(Boolean).length;
    // Removing a worktree keeps its branch: only a detached one can lose commits.
    const unique = c.detached && !c.prunable ? await uniqueCount(git, main, c.head, base) : 0;
    const at = c.branch ? when.get(c.branch) ?? 0 : Number((await git(main, ["log", "-1", "--format=%ct", c.head])).out) || 0;
    const open = c.prunable ? null : ctx.openSpace(c.path, paths);
    const f = flags({ dirty: dirty > 0, open, unique: unique > 0, locked: c.locked, prunable: c.prunable, detached: c.detached });
    items.push({ key: `worktree:${c.path}`, kind: "worktree", name: c.branch ?? c.path, path: c.path, oid: c.head, at, upstream: "",
      merged: Boolean(c.branch && inBase.has(c.branch)), pr: null, count: { dirty, unique }, flags: f, safe: !f.dirty && !f.open && !f.unique });
  }));

  for (const b of branches) {
    if (never.has(b.ref)) continue;
    if (inBase.has(b.ref))
      items.push({ key: `merged:${b.ref}`, kind: "merged", name: b.ref, path: null, oid: b.oid, at: b.at, upstream: b.gone ? "" : b.upstream,
        merged: true, pr: null, count: { dirty: 0, unique: 0 }, flags: flags({}), safe: true });
    else if (b.gone) {
      const unique = await uniqueCount(git, main, b.oid, base);
      items.push({ key: `gone:${b.ref}`, kind: "gone", name: b.ref, path: null, oid: b.oid, at: b.at, upstream: b.upstream,
        merged: false, pr: null, count: { dirty: 0, unique }, flags: flags({ unique: unique > 0 }), safe: unique === 0 });
    }
  }

  // A squash-merged branch has commits of its own: safe when its merged PR ends on the same commit.
  const ask = items.filter((i) => i.kind === "gone" && i.flags.unique);
  let prFailed = false;
  if (ask.length) {
    /** @type {Record<string, MergedPr> | null} */
    let prs = null;
    if (remote.ok && ctx.prs) prs = await ctx.prs(remote.out, ask.map((i) => i.name)).catch(() => /** @type {Record<string, MergedPr> | null} */ (null));
    prFailed = !prs;
    for (const i of ask) {
      const pr = prs?.[i.name];
      if (pr && pr.head === i.oid) Object.assign(i, { pr, safe: true, flags: { ...i.flags, unique: false } });
    }
  }

  items.sort((a, b) => Number(b.safe) - Number(a.safe) || b.at - a.at);
  return { repo: { top: top.out, main, name }, base, baseName, current: current.ok ? current.out : null,
    fetched: ctx.fetch && remote.ok && !fetchFailed, fetchFailed, prFailed, items, at: Date.now() };
}

/**
 * The item moved or got riskier since it was listed: it leaves the batch.
 * @param {Item} old
 * @param {Item | undefined} fresh
 * @returns {boolean}
 */
export function changed(old, fresh) {
  if (!fresh || fresh.oid !== old.oid) return true;
  const f = fresh.flags, o = old.flags;
  return (f.dirty && !o.dirty) || fresh.count.dirty > old.count.dirty || (Boolean(f.open) && !o.open) || (f.unique && !o.unique) || (f.locked !== null && o.locked === null);
}

/**
 * Why git refused, as an i18n key ("reason.*"); null: show git's own line.
 * @param {string} err
 * @returns {string | null}
 */
export function reason(err) {
  if (/contains modified or untracked files/.test(err)) return "reason.dirty";
  if (/submodule/.test(err)) return "reason.submodules";
  if (/locked/.test(err)) return "reason.locked";
  if (/checked out|used by worktree/.test(err)) return "reason.checkedOut";
  if (/not fully merged/.test(err)) return "reason.notMerged";
  return null;
}

/**
 * Deletes the accepted items, in order: spaces closed, worktrees removed (forced only for accepted changes), pruned,
 * then branches (-d, or -D when the branch is in the base or was accepted).
 * @param {Git} git
 * @param {Scan} s
 * @param {Item[]} picked
 * @param {(path: string) => Promise<string>} closeSpace Closes the space open on a folder; returns an error or "".
 * @returns {Promise<{ done: Item[], failed: Failure[] }>}
 */
export async function remove(git, s, picked, closeSpace) {
  const main = s.repo.main;
  /** @type {Item[]} */
  const done = [];
  /** @type {Failure[]} */
  const failed = [];
  /** @param {Item} item @param {string} raw */
  const fail = (item, raw) => failed.push({ item, reason: reason(raw), raw: raw.trim().split("\n").pop() ?? raw });

  for (const item of picked.filter((i) => i.kind === "worktree" && !i.flags.prunable)) {
    const closing = item.flags.open ? await closeSpace(item.path) : "";
    if (closing) { fail(item, closing); continue; }
    const r = await git(main, ["worktree", "remove", ...(item.flags.dirty ? ["--force"] : []), item.path], REMOVE_MS);
    if (r.ok) done.push(item); else fail(item, r.err || "git worktree remove failed");
  }
  const prunable = picked.filter((i) => i.kind === "worktree" && i.flags.prunable);
  if (prunable.length) {
    // prune forgets every worktree whose folder is gone, picked or not: only git's records of missing folders go.
    await git(main, ["worktree", "prune"]);
    const left = new Set(parseWorktrees((await git(main, ["-c", "core.quotePath=false", "worktree", "list", "--porcelain"])).out).map((c) => c.path));
    for (const item of prunable) if (left.has(item.path)) fail(item, "git worktree prune kept it"); else done.push(item);
  }
  for (const item of picked.filter((i) => i.kind !== "worktree")) {
    let r = await git(main, ["branch", item.kind === "gone" ? "-D" : "-d", item.name]);
    // git -d compares with HEAD, not the default branch.
    if (!r.ok && item.kind === "merged" && s.base && (await git(main, ["merge-base", "--is-ancestor", item.oid, s.base])).ok) r = await git(main, ["branch", "-D", item.name]);
    if (r.ok) done.push(item); else fail(item, r.err || "git branch failed");
  }
  return { done, failed };
}
