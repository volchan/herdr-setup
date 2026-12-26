// Clean up branches: the space's repo, its other worktrees, its branches merged into the default branch and those whose
// remote branch was deleted. What is safe starts checked; Delete checks everything again and says what will be lost;
// the last step says what was done and what failed. Opened by the space menu:
// openOverlay({ mod: "branch-cleanup", kind: "dialog", width, props: { space, width } }), width = min(960, app width - 80).

import { View, div } from "gpui-kit";
import { v_flex, h_flex, Checkbox } from "gpui-base";
import { props, theme, spaces, panes, terminals, exec, run, home, appHome, readTextFile, window, checking } from "herdr";
import { t, loadStrings } from "./i18n.js";
import { dialogKit, closeDialog, markDialog, unmarkDialog, viewportH } from "./dialog.js";
import { scan, changed, remove } from "./branches.js";

/** @typedef {import("./branches.js").Item} Item */
/** @typedef {import("./branches.js").Scan} Scan */
/** @typedef {import("./branches.js").GitResult} GitResult */
/** @typedef {import("./branches.js").Failure} Failure */
/** @typedef {import("herdr").SpaceInfo} SpaceInfo */
/** @typedef {ReturnType<typeof dialogKit>} Kit */
/** @typedef {Record<string, import("gpui-kit").Color>} Theme */

const WIDTH = 760;
// The window: as wide as the opener made it (up to 960, from the app's width), at least MIN_H tall, then as tall as its
// content up to the app's height less 96 px; the body scrolls past that.
const MIN_H = 520;
/** @returns {{ width: number, minH: number, maxH: number }} */
const size = () => {
  const maxH = Math.max(320, viewportH() - 96);
  return { width: /** @type {{ width?: number } | null} */ (props())?.width ?? WIDTH, minH: Math.min(MIN_H, maxH), maxH };
};
const MONO = "JetBrainsMono Nerd Font";
// bin scripts with Homebrew's and the system's folders after the PATH (an app started from the Dock may lack them).
const PATH_SH = 'PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" exec "$@"';
// git in English, so its refusals can be told apart (reason() in branches.js).
const GIT_C = 'LC_ALL=C LANGUAGE=C exec git "$@"';
const KIND_ICON = { merged: "git-merge", gone: "cloud-off" };

/**
 * A theme colour with an alpha suffix (DESIGN.md's tint scale).
 * @param {import("gpui-kit").Color} color
 * @param {string} alpha
 * @returns {import("gpui-kit").Color}
 */
const tint = (color, alpha) => /** @type {import("gpui-kit").Color} */ (color + alpha);

/**
 * A bin script of the setup, run here.
 * @param {string} script
 * @param {string[]} args
 * @param {{ timeout?: number }} opts
 */
const py = (script, args, opts) => (window()?.platform === "windows"
  ? exec("python", ["-X", "utf8", script, ...args], opts)
  : exec("sh", ["-c", PATH_SH, "sh", "python3", "-X", "utf8", script, ...args], opts));

/**
 * Where a space is now: its first terminal's live folder, else where it was made.
 * @param {SpaceInfo} s
 * @param {import("herdr").PaneInfo[]} all
 * @returns {string | null}
 */
function place(s, all = panes()) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return all.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder || null;
}

/**
 * A path with the home folder as ~ (this computer only: a remote home isn't known).
 * @param {string} path
 * @param {boolean} remote
 * @returns {string}
 */
const tilde = (path, remote) => {
  if (remote) return path;
  // macOS: git gives /tmp, /var and /etc as their real /private/... folders.
  const real = (/** @type {string} */ p) => p.replace(/^\/private(?=\/(?:tmp|var|etc)\/)/, "");
  const h = real(home().replace(/\\/g, "/").replace(/\/$/, "")), p = real(path);
  return p.startsWith(h + "/") ? `~${p.slice(h.length)}` : path;
};

/**
 * How long ago, short: "3 min", "5 d", "2 wk".
 * @param {number} seconds
 * @returns {string}
 */
function ago(seconds) {
  const m = Math.max(1, Math.round(seconds / 60)), d = seconds / 86400;
  if (m < 60) return t("ago.min", { n: m });
  if (d < 1) return t("ago.h", { n: Math.round(seconds / 3600) });
  if (d < 7) return t("ago.d", { n: Math.round(d) });
  if (d < 60) return t("ago.wk", { n: Math.round(d / 7) });
  return t("ago.mo", { n: Math.round(d / 30) });
}

/**
 * An item's name for people: its branch, or where a detached worktree is.
 * @param {Item} i
 * @returns {string}
 */
const nameOf = (i) => (i.flags.detached ? t("row.detached", { sha: i.oid.slice(0, 7) }) : i.name);

/**
 * @param {{ code: number, stdout?: string, stderr?: string }} r
 * @returns {GitResult}
 */
const result = (r) => ({ ok: r.code === 0, out: (r.stdout ?? "").trim(), err: (r.stderr || r.stdout || "").trim() });

export default class BranchCleanup extends View {
  /**
   * @param {unknown} _p
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_p, cx) {
    this.keys = cx.focus_handle();
    /** @type {"list" | "confirm" | "result"} */
    this.step = "list";
    /** @type {Scan | null | undefined} undefined: first read running, null: not in git */
    this.data = undefined;
    /** @type {Set<string>} keys of the checked items */
    this.picked = new Set();
    /** @type {null | "scan" | "check" | "delete"} */
    this.busy = null;
    /** @type {Item[]} picked items that changed before the recap */
    this.left = [];
    /** @type {{ done: Item[], failed: Failure[] } | null} */
    this.result = null;
    /** @type {number | null} last successful fetch (ms) */
    this.fetchedAt = null;
    const s = spaces().find((x) => x.id === /** @type {{ space?: string }} */ (props())?.space);
    /** @type {string | null} */
    this.on = s?.machine ?? null;
    this.folder = s ? place(s) : null;
    // Windows' own sh isn't Git's: git as it speaks there.
    this.plainGit = !this.on && window()?.platform === "windows";
    if (checking()) return;
    this.keys.focus();
    markDialog();
    cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    this.read(cx, true);
    cx.timer.every(30_000, (cx) => { if (this.step === "list" && this.fetchedAt) cx.notify(); });
  }

  close() { unmarkDialog(); }

  /**
   * git on the space's machine, in English when sh is there.
   * @param {string} cwd
   * @param {string[]} args
   * @param {number} [timeout]
   * @returns {Promise<GitResult>}
   */
  async git(cwd, args, timeout = 60_000) {
    const opts = { cwd, on: this.on, timeout };
    try {
      if (!this.plainGit) {
        const r = await exec("sh", ["-c", GIT_C, "sh", ...args], opts).catch(() => /** @type {import("herdr").ExecResult | null} */ (null));
        if (r && r.code !== 127) return result(r);
        this.plainGit = true;
      }
      return result(await exec("git", args, opts));
    } catch (e) { return { ok: false, out: "", err: String(/** @type {Error} */ (e)?.message ?? e) }; }
  }

  /**
   * The last merged PR of each branch, through pull-requests' pr-status (run here). null without it or on failure.
   * @param {string} remote
   * @param {string[]} branches
   * @returns {Promise<Record<string, import("./branches.js").MergedPr> | null>}
   */
  async prs(remote, branches) {
    const script = `${appHome()}/bin/pr-status`;
    if ((await readTextFile(script).catch(() => /** @type {string | null} */ (null))) === null) return null;
    const r = await py(script, ["--merged", remote, ...branches], { timeout: 120_000 });
    const data = JSON.parse(r.stdout);
    return data.error ? null : data.merged;
  }

  /**
   * The space showing a checkout: its first terminal is in it, the deepest checkout wins.
   * @param {string} path
   * @param {string[]} all every checkout of the repo
   * @returns {SpaceInfo | undefined}
   */
  spaceOn(path, all) {
    const inside = (/** @type {string} */ p, /** @type {string} */ dir) => p === dir || p.startsWith(dir + "/");
    const paneList = panes();
    return spaces().find((s) => {
      if ((s.machine ?? null) !== this.on) return false;
      const at = place(s, paneList)?.replace(/\\/g, "/");
      return Boolean(at && inside(at, path) && !all.some((c) => c !== path && c.length > path.length && inside(at, c)));
    });
  }

  /** @returns {string[]} */
  paths() {
    return [this.data?.repo.main, ...(this.data?.items ?? []).map((i) => i.path)].filter(Boolean);
  }

  /**
   * Closes the space open on a worktree and waits for its terminals to stop (as the worktree mod does).
   * @param {string} path
   * @param {import("gpui-kit").AsyncContext} cx
   * @returns {Promise<string>} an error, or ""
   */
  async closeSpace(path, cx) {
    const s = this.spaceOn(path, this.paths());
    if (!s) return "";
    const tabs = new Set(s.tabs.map((tab) => tab.id));
    const closing = new Set(panes().filter((p) => p.terminal && tabs.has(p.tab)).map((p) => p.terminal));
    run("space.close", { id: s.id, confirmed: true });
    const deadline = Date.now() + 10_000;
    while (terminals().some((x) => x.state === "live" && closing.has(x.address))) {
      if (Date.now() >= deadline) return t("reason.terminals");
      await cx.sleep(50);
    }
    return "";
  }

  /**
   * @param {boolean} fetch
   * @returns {import("./branches.js").ScanCtx}
   */
  ctx(fetch) {
    return {
      folder: this.folder, fetch,
      openSpace: (path, all) => this.spaceOn(path, all)?.name ?? null,
      prs: (remote, branches) => this.prs(remote, branches),
    };
  }

  /** @returns {import("./branches.js").Git} */
  gitFn() { return (cwd, args, timeout) => this.git(cwd, args, timeout); }

  /**
   * Reads the list again; the safe items get checked.
   * @param {import("gpui-kit").Context | import("gpui-kit").AsyncContext} cx
   * @param {boolean} fetch
   */
  read(cx, fetch) {
    if (this.busy) return;
    this.busy = "scan";
    cx.notify();
    cx.spawn(async (cx) => {
      const data = this.folder ? await scan(this.gitFn(), this.ctx(fetch)).catch(() => /** @type {Scan | null} */ (null)) : null;
      this.data = data;
      if (data?.fetched) this.fetchedAt = Date.now();
      this.picked = new Set((data?.items ?? []).filter((i) => i.safe && i.flags.locked === null).map((i) => i.key));
      this.step = "list";
      this.left = [];
      this.busy = null;
      cx.notify();
    });
  }

  /** @returns {Item[]} */
  batch() { return (this.data?.items ?? []).filter((i) => this.picked.has(i.key)); }

  /**
   * The recap: every checked item read again; what moved or got riskier leaves the batch.
   * @param {import("gpui-kit").Context | import("gpui-kit").AsyncContext} cx
   */
  confirm(cx) {
    const before = this.batch();
    if (this.busy || !before.length) return;
    this.busy = "check";
    cx.notify();
    cx.spawn(async (cx) => {
      const fresh = await scan(this.gitFn(), this.ctx(false)).catch(() => /** @type {Scan | null} */ (null));
      this.busy = null;
      if (!fresh) return this.read(cx, false);
      const now = new Map(fresh.items.map((i) => [i.key, i]));
      this.left = before.filter((i) => changed(i, now.get(i.key)));
      const left = new Set(this.left.map((i) => i.key));
      this.data = fresh;
      this.picked = new Set(before.filter((i) => !left.has(i.key)).map((i) => i.key));
      this.step = "confirm";
      cx.notify();
    });
  }

  /** @param {import("gpui-kit").Context} cx */
  delete(cx) {
    const items = this.batch();
    if (this.busy || !items.length) return;
    this.busy = "delete";
    cx.notify();
    cx.spawn(async (cx) => {
      this.result = await remove(this.gitFn(), this.data, items, (path) => this.closeSpace(path, cx))
        .catch((/** @type {Error} */ e) => ({ done: /** @type {Item[]} */ ([]), failed: items.map((item) => ({ item, reason: /** @type {string | null} */ (null), raw: String(e?.message ?? e) })) }));
      this.busy = null;
      this.step = "result";
      cx.notify();
    });
  }

  /**
   * Enter moves on (the list never deletes: it opens the recap), Esc goes back from the recap with the choices kept.
   * @param {import("gpui-kit").KeyEvent} e
   * @param {import("gpui-kit").Context} cx
   */
  key(e, cx) {
    if (e.key === "escape") {
      if (this.busy === "delete") { /* finishing first */ }
      else if (this.step === "confirm") { this.step = "list"; this.left = []; }
      else closeDialog();
    } else if (e.key === "enter") {
      if (this.step === "list") this.confirm(cx);
      else if (this.step === "confirm") this.delete(cx);
      else return;
    } else return;
    cx.stop_propagation();
    cx.notify();
  }

  /** @returns {string} */
  where() {
    const name = this.data?.repo.name ?? "";
    return this.on ? t("state.where", { repo: name, machine: this.on }) : name;
  }

  /**
   * @param {Kit} k
   * @param {Theme} th
   * @param {Item} i
   * @returns {import("gpui-kit").Element[]}
   */
  chips(k, th, i) {
    const base = this.data?.baseName ?? "";
    const warn = (/** @type {string} */ text) => k.chip(text, th.ansi3);
    const ok = (/** @type {string} */ text) => k.chip(text, th.ansi2);
    const plain = (/** @type {string} */ text) => k.chip(text, th.muted, th.foreground + "0d");
    const tip = (/** @type {import("gpui-kit").Element} */ el, /** @type {string} */ id, /** @type {string} */ text) => el.id(id).tooltip(text);
    const f = i.flags, id = `bc-chip-${i.key}`;
    return [
      i.kind === "worktree" && i.merged ? ok(t("chip.merged", { base })) : null,
      f.dirty ? warn(t("chip.dirty", { n: i.count.dirty })) : null,
      f.open ? tip(warn(t("chip.open")), `${id}-open`, t("chip.openTip", { space: f.open })) : null,
      i.pr ? tip(ok(t("chip.prMerged")), `${id}-pr`, t("chip.prTip", { id: i.pr.id })) : null,
      f.unique ? warn(t("chip.unique", { n: i.count.unique })) : null,
      f.prunable ? plain(t("chip.forget")) : null,
      i.kind === "merged" && i.upstream ? tip(plain(t("chip.remoteKept")), `${id}-up`, t("chip.remoteKeptTip", { upstream: i.upstream })) : null,
      f.locked !== null ? tip(plain(t("chip.locked")), `${id}-lock`, f.locked ? t("chip.lockedTip", { reason: f.locked }) : t("chip.lockedNoReason")) : null,
    ].filter(Boolean);
  }

  /**
   * A list row: the whole row is the checkbox. Locked worktrees are shown, never checkable.
   * @param {Kit} k
   * @param {Theme} th
   * @param {Item} i
   * @param {number} n its index in the section
   */
  row(k, th, i, n) {
    const off = i.flags.locked !== null, on = this.picked.has(i.key);
    const icon = i.kind === "worktree" ? (i.flags.prunable ? "folder-x" : "folder-git-2") : KIND_ICON[i.kind];
    const sub = i.kind !== "worktree" ? null : i.flags.prunable ? t("row.prunable") : tilde(i.path, Boolean(this.on));
    const box = div().size(14).flex_none().flex().items_center().justify_center().rounded(4)
      .when(on, (el) => el.bg(th.accent).child(k.icon("check", 10, th.accent_foreground ?? th.background)))
      .when(!on, (el) => el.border_1().border_color(th.dim));
    return Checkbox.new(`bc-${i.kind}-${n}`).checked(on).disabled(off)
      .on_change((/** @type {boolean} */ v, /** @type {import("gpui-kit").Context} */ cx) => { if (v) this.picked.add(i.key); else this.picked.delete(i.key); cx.notify(); })
      .flex().flex_none().items_center().gap(10).min_h(40).px(10).py(4)
      .when(off, (el) => el.opacity(0.45))
      .when(!off, (el) => el.cursor_pointer().hover((s) => s.bg(th.hover)))
      .when(!off && !i.safe, (el) => el.bg(tint(th.ansi3, "0d")))
      .child(box)
      .child(k.icon(icon, 14, th.muted))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().font_family(MONO).text_size(12).text_color(th.foreground).child(nameOf(i)))
        .when(Boolean(sub), (el) => el.child(div().truncate().font_family(MONO).text_size(10.5).text_color(th.dim).child(sub))))
      .child(h_flex().flex_none().gap(4).items_center().children(this.chips(k, th, i)))
      .child(div().w(44).flex_none().text_right().font_family(MONO).text_size(10.5).text_color(th.dim).child(i.at ? ago(Date.now() / 1000 - i.at) : ""));
  }

  /**
   * A section: its label, count and "select all", then its rows (or one quiet line).
   * @param {Kit} k
   * @param {Theme} th
   * @param {"worktree" | "merged" | "gone"} kind
   * @param {string} title
   * @param {string} empty
   */
  section(k, th, kind, title, empty) {
    const rows = (this.data?.items ?? []).filter((i) => i.kind === kind);
    const safe = rows.filter((i) => i.safe && i.flags.locked === null);
    const all = safe.length > 0 && safe.every((i) => this.picked.has(i.key));
    const toggle = (/** @type {import("gpui-kit").Context} */ cx) => {
      for (const i of all ? rows : safe) if (all) this.picked.delete(i.key); else this.picked.add(i.key);
      cx.notify();
    };
    const link = safe.length ? div().id(`bc-all-${kind}`).text_size(11.5).text_color(th.accent).cursor_pointer().hover((s) => s.opacity(0.8))
      .on_click((_e, cx) => toggle(cx)).child(all ? t("selectNone") : kind === "merged" ? t("selectAll") : t("selectSafe")) : null;
    return v_flex().flex_none().gap(8)
      .child(h_flex().px(2).gap(8).items_center().child(k.label(title)).child(k.chip(String(rows.length), th.muted, th.foreground + "0d")).child(div().flex_1()).when(Boolean(link), (el) => el.child(link)))
      .child(rows.length ? k.list(rows.map((i, n) => this.row(k, th, i, n))) : div().px(2).text_size(11.5).text_color(th.dim).child(empty));
  }

  /**
   * The dialog kit's header, with a state line that wraps (a long summary keeps its meaning) and a tile colour.
   * @param {Kit} k
   * @param {Theme} th
   * @param {{ title: string, state: string, tone: import("gpui-kit").Color, stateMark?: string | null, meta?: string | null, tile: string, tileColor?: import("gpui-kit").Color, right?: (import("gpui-kit").Element | null)[] }} o
   * @returns {import("gpui-kit").Element}
   */
  head(k, th, { title, state, tone, stateMark = null, meta = null, tile, tileColor = th.accent, right = [] }) {
    return h_flex().id("bc-head").flex_none().px(20).pt(18).pb(16).gap(12).items_start().border_b(1).border_color(tint(th.foreground, "14"))
      .child(k.tile(tile, 38, tileColor))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().id("bc-title").text_size(18).font_bold().line_height("24px").truncate().tooltip(title).child(title))
        .child(h_flex().gap(6).items_start().when(Boolean(stateMark), (el) => el.child(div().pt(3).child(k.mark(stateMark))))
          .child(div().flex_1().min_w(0).whitespace_normal().text_size(12.5).line_height("18px").text_color(tone).child(state))))
      .when(Boolean(meta), (el) => el.child(div().flex_none().pt(6).font_family(MONO).text_size(10.5).text_color(th.dim).child(meta)))
      .child(h_flex().flex_none().gap(10).items_center().children(right.filter(Boolean))
        .child(k.iconButton("bc-x", k.icon("x", 14, th.muted), t("closeTip"), () => closeDialog(), 28)));
  }

  /**
   * A dim line with the info icon.
   * @param {Kit} k
   * @param {Theme} th
   * @param {string} text
   */
  note(k, th, text) {
    return h_flex().flex_none().gap(6).items_start().child(div().pt(2).child(k.icon("info", 12, th.dim))).child(div().flex_1().min_w(0).child(k.help(text)));
  }

  /**
   * @param {Kit} k
   * @param {Theme} th
   */
  renderList(k, th) {
    const d = this.data;
    const amber = (d?.items ?? []).filter((i) => !i.safe && !this.picked.has(i.key)).length;
    let state = t("state.loading"), tone = th.muted, stateMark = "refreshing";
    if (d === null) { state = t("state.noRepo"); tone = th.dim; stateMark = null; }
    else if (d && !d.items.length) { state = t("state.empty", { where: this.where() }); stateMark = this.busy ? "refreshing" : "success"; }
    else if (d) {
      state = t(amber ? "state.summaryLeft" : "state.summary", { where: this.where(), n: this.picked.size, k: amber });
      tone = th.accent; stateMark = this.busy ? "refreshing" : null;
    }
    const s = this.fetchedAt ? (Date.now() - this.fetchedAt) / 1000 : null;
    const meta = d?.fetchFailed ? t("meta.failed") : s === null ? null : s < 60 ? t("meta.justNow") : t("meta.ago", { ago: ago(s) });
    const fetch = d ? k.button("bc-fetch", t("fetch"), (/** @type {import("gpui-kit").Context} */ cx) => this.read(cx, true), { kind: "ghost", sm: true, icon: "refresh-cw", busy: this.busy === "scan" }).tooltip(t("fetchTip")) : null;
    const never = [d?.current && d.current !== d.baseName ? t("never.here", { branch: d.current }) : null, d?.baseName].filter(Boolean).join(", ");
    const body = !d ? [] : [
      d.fetchFailed ? k.message(th.ansi3, "warning", t("warn.fetch"), t("warn.fetchText")) : null,
      d.prFailed ? k.message(th.ansi3, "warning", t("warn.pr"), t("warn.prText")) : null,
      this.section(k, th, "worktree", t("section.worktrees"), t("empty.worktrees")),
      this.section(k, th, "merged", d.baseName ? t("section.merged", { base: d.baseName }) : t("section.mergedNoBase"), d.base ? t("empty.merged") : t("empty.noBase")),
      this.section(k, th, "gone", t("section.gone"), t("empty.gone")),
      this.note(k, th, never ? t("never", { list: never }) : t("never.none")),
    ];
    const n = this.picked.size;
    return k.frame("branch-cleanup", { ...size(),
      header: this.head(k, th, { title: t("title"), state, tone, stateMark, meta, tile: "eraser", right: [fetch] }),
      body,
      foot: k.footer(
        k.button("bc-cancel", t("btn.cancel"), () => closeDialog(), { kind: "ghost" }),
        k.button("bc-delete", t("btn.delete", { n }), (/** @type {import("gpui-kit").Context} */ cx) => this.confirm(cx), { kind: "danger", icon: "trash", off: !n || this.busy === "scan", why: t("why.none"), busy: this.busy === "check" })) });
  }

  /**
   * @param {Kit} k
   * @param {Theme} th
   */
  renderConfirm(k, th) {
    const items = this.batch(), n = items.length, repo = this.data?.repo.name ?? "";
    const risky = items.filter((i) => !i.safe);
    const wts = items.filter((i) => i.kind === "worktree" && !i.flags.prunable);
    const gone = items.filter((i) => i.kind === "worktree" && i.flags.prunable);
    const branches = items.filter((i) => i.kind !== "worktree");
    let state = t("confirm.checked"), tone = th.muted, stateMark = "success";
    if (this.busy === "delete") { state = t("state.deleting"); stateMark = "working"; }
    else if (!n) { state = t("confirm.nothing"); stateMark = "warning"; }
    else if (risky.length) { state = t("confirm.risky", { n: risky.length }); tone = th.ansi1; stateMark = null; }
    const li = (/** @type {string} */ icon, /** @type {string} */ text, /** @type {Item[]} */ list) => list.length ? h_flex().flex_none().gap(10).items_start()
      .child(div().pt(2).child(k.icon(icon, 14, th.muted)))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(12).line_height("17px").child(text))
        .child(div().whitespace_normal().font_family(MONO).text_size(10.5).line_height("15px").text_color(th.dim).child(list.map(nameOf).join(", ")))) : null;
    const risk = (/** @type {Item} */ i) => {
      const name = nameOf(i), f = i.flags;
      const title = f.dirty ? t("will.dirty", { name, n: i.count.dirty }) : f.unique ? t("will.unique", { name, n: i.count.unique }) : t("will.close", { name, space: f.open });
      return k.message(th.ansi1, "failed", title, t(f.open && (f.dirty || f.unique) ? "confirm.byHandClose" : "confirm.byHand"));
    };
    const header = this.head(k, th, { title: n ? t("confirm.title", { n, repo }) : t("title"), state, tone, stateMark, tile: "trash", tileColor: th.ansi1 });
    const deleting = this.busy === "delete";
    return k.frame("branch-cleanup", { ...size(), header,
      body: [
        this.left.length ? k.message(th.ansi3, "warning", t("confirm.leftOut", { n: this.left.length }), t("confirm.leftOutText", { names: this.left.map(nameOf).join(", ") })) : null,
        li("folder-git-2", t("confirm.worktrees", { n: wts.length }), wts),
        li("folder-x", t("confirm.prunable", { n: gone.length }), gone),
        li("git-branch", t("confirm.branches", { n: branches.length }), branches),
        ...risky.map(risk),
        this.note(k, th, t("confirm.remote")),
      ],
      foot: k.footer(
        k.button("bc-back", t("btn.back"), (/** @type {import("gpui-kit").Context} */ cx) => { this.step = "list"; this.left = []; cx.notify(); }, { kind: "ghost", off: deleting }),
        k.button("bc-confirm", t("btn.confirm", { n }), (/** @type {import("gpui-kit").Context} */ cx) => this.delete(cx), { kind: "danger", busy: deleting, off: !n, why: t("why.none") })
          .bg(th.ansi1).text_color(th.foreground)) });
  }

  /**
   * @param {Kit} k
   * @param {Theme} th
   */
  renderResult(k, th) {
    const { done, failed } = this.result ?? { done: [], failed: [] };
    const repo = this.data?.repo.name ?? "", total = done.length + failed.length;
    const state = failed.length ? t("result.partial", { n: done.length, total, repo }) : t("result.done", { n: done.length, repo });
    const icon = (/** @type {Item} */ i) => (i.kind === "worktree" ? (i.flags.prunable ? "folder-x" : "folder-git-2") : KIND_ICON[i.kind]);
    const row = (/** @type {Item} */ i) => h_flex().flex_none().h(30).px(12).gap(10).items_center()
      .child(k.icon(icon(i), 14, th.dim)).child(div().flex_1().min_w(0).truncate().font_family(MONO).text_size(12).text_color(th.muted).child(nameOf(i)));
    return k.frame("branch-cleanup", { ...size(),
      header: this.head(k, th, { title: t("title"), state, tone: th.foreground, stateMark: failed.length ? "warning" : "success", tile: "eraser" }),
      body: [
        ...failed.map((f) => k.message(th.ansi1, "failed", t("result.failed", { name: nameOf(f.item) }), f.reason ? t(f.reason) : f.raw, { tip: f.raw })),
        done.length ? k.section(t("result.deleted"), k.list(done.map(row))) : null,
      ],
      foot: k.footer(
        k.button("bc-rescan", t("btn.rescan"), (/** @type {import("gpui-kit").Context} */ cx) => this.read(cx, false), { kind: "ghost", icon: "refresh-cw", busy: this.busy === "scan" }),
        k.button("bc-close", t("btn.close"), () => closeDialog(), { kind: "primary" })) });
  }

  /** @param {import("gpui-kit").Context} _cx */
  render(_cx) {
    const th = /** @type {Theme} */ (theme());
    const k = dialogKit(th, { close: () => closeDialog(), esc: t("esc"), toClose: t(this.step === "confirm" ? "toBack" : "toClose"), closeTip: t("closeTip"), detail: t("dialog.detail") });
    const view = this.step === "confirm" ? this.renderConfirm(k, th) : this.step === "result" ? this.renderResult(k, th) : this.renderList(k, th);
    return view.track_focus(this.keys).on_key_down((e, cx) => this.key(e, cx));
  }
}
