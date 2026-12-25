import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Scrollbar, v_virtual_list } from "gpui-base";
import { spaces, panes, focused, exec, readTextFile, watchFolder, theme, settings, shared, setShared, props, layout, window, checking } from "herdr";
import { t as tr, loadStrings } from "./i18n.js";

/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("herdr").ExecResult} ExecResult */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {{ cwd: string | null | undefined, on: string | null }} Location the focused folder and the machine it is on (null: here) */
/** @typedef {{ id?: string, hidden?: boolean, active?: string, children?: LayoutNode[] }} LayoutNode the parts of a layout node read here */
/** @typedef {{ add: number, del: number, binary?: boolean }} LineStat a file's added and deleted lines (git diff --numstat) */
/**
 * @typedef {LineStat & { path: string, status: "A" | "D" | "M" | "U", fresh: boolean }} FileChange
 *   a changed file: added, deleted, modified or in conflict; fresh: untracked
 */
/** @typedef {{ kind: "@" | "+" | "-" | " " | "", number?: number, text: string }} DiffRow a diff line: hunk header, added, deleted, context or other */

/** @returns {Location} */
function location() {
  const space = spaces().find((s) => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on };
}
/** @returns {string} the location, as a key that changes with it */
const key = () => JSON.stringify(location());

// The panel stack keeps Files, Changes and Git mounted: a hidden one only keeps changes.count current.
/** @param {string} id @returns {boolean} */
function panelHidden(id) {
  if (!props()?.bare) return false;
  /** @type {(n: LayoutNode | null | undefined, want: string) => LayoutNode | null} */
  const find = (n, want) => n?.id === want ? n : (n?.children ?? []).reduce((hit, c) => hit ?? find(c, want), null);
  const root = /** @type {LayoutNode} */ (layout()), panel = find(root, "panel"), body = find(root, "panel-body");
  if (!body?.children?.some((c) => c.id === id)) return false;
  return Boolean(panel?.hidden || body.hidden) || (body.active ?? body.children.find((c) => !c.hidden)?.id) !== id;
}
// Reads write nothing under .git (no index refresh or lock, no fsmonitor cookie):
// the folder watch would see it, and every refresh would start the next one.
const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false"];
/** @param {string} text @returns {number} */
const countLines = (text) => text ? text.split("\n").length - Number(text.endsWith("\n")) : 0;

// Text draws a tab as nothing: pad each to the next 4-column stop.
/** @param {string} text @returns {string} */
const untab = (text) => text.replace(/[^\t]*\t/g, (s) => s.slice(0, -1).padEnd((s.length - 1) - (s.length - 1) % 4 + 4));

// Numbers each diff line once, so a frame only draws the rows on screen.
/** @param {string[]} lines @returns {DiffRow[]} */
function diffRows(lines) {
  let old = 0, next = 0;
  return lines.map((line) => {
    const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (match) { old = +match[1]; next = +match[2]; return { kind: "@", text: line }; }
    const kind = /** @type {DiffRow["kind"]} */ (line[0]);
    if (kind === "-") return { kind, number: old++, text: untab(line.slice(1)) || " " };
    if (kind === "+") return { kind, number: next++, text: untab(line.slice(1)) || " " };
    if (kind === " ") { old++; return { kind, number: next++, text: untab(line.slice(1)) || " " }; }
    return { kind: "", text: line };
  });
}

export default class Changes extends View {
  /**
   * @param {import("gpui-shell").Props | undefined} _props
   * @param {AsyncContext} cx
   */
  init(_props, cx) {
    /** @type {FileChange[]} */
    this.files = [];
    /** @type {DiffRow[]} the open file's diff */
    this.rows = [];
    /** @type {number} px */
    this.diffWidth = 0;
    /** @type {string} */
    this.message = "";
    this.handle = cx.focus_handle();
    /** @type {string | null} the location (key()) the shown data belongs to */
    this.context = undefined;
    /** @type {string | null} the repository's top folder */
    this.root = undefined;
    /** @type {string | null} the machine the repository is on */
    this.on = undefined;
    /** @type {string | null} the path whose diff is shown */
    this.open = undefined;
    /** @type {string | null} */
    this.error = undefined;
    /** @type {string | null} a commit or preview message */
    this.note = undefined;
    /** @type {number | null} when the commit asked for a confirmation, ms */
    this.confirmAt = undefined;
    /** @type {string | null} the folder watched live */
    this.watched = undefined;
    /** @type {object | null} the live watch loop's token */
    this.watchToken = undefined;
    /** @type {import("herdr").FolderWatch | null} */
    this.watchHandle = undefined;
    /** @type {number} when the last refresh started, ms */
    this.polledAt = undefined;
    /** @type {import("gpui-base").InputState} */
    this.input = undefined;
    // The message box is made once the strings are read: its placeholder can't change afterwards.
    const makeInput = () => {
      this.input = InputState.new({ placeholder: tr("commit.placeholder") });
      this.input.on("change", (_e, cx) => {
        const hadMessage = Boolean(this.message.trim());
        this.message = this.input.value();
        if (hadMessage !== Boolean(this.message.trim())) cx.notify();
      });
      this.input.on("submit", (_e, cx) => this.commit(cx));
      this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
      this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    };
    if (checking()) makeInput();
    else cx.spawn(async (cx) => { await loadStrings(); makeInput(); cx.notify(); });
    this.refresh(cx);
    // Shown: every 10 s; hidden: every 30 s; a watched local repo: a once-a-minute safety net.
    cx.timer.every(5000, (cx) => {
      if (window()?.visible === false) return;
      const hidden = panelHidden("changes");
      if (this.missed && !hidden) { this.refresh(cx); return; }
      const every = !this.on && this.root && this.watched === this.root ? 60000 : hidden ? 30000 : 10000;
      if (Date.now() - (this.polledAt ?? 0) >= every - 500) this.refresh(cx);
    });
  }

  // One live watch at a time: a token per loop, so switching panes never leaves an older loop running.
  /** @param {string} root @param {AsyncContext} cx */
  watch(root, cx) {
    if (this.on || this.watched === root) return;
    this.unwatch();
    const token = this.watchToken = {};
    this.watched = root;
    cx.spawn(async (cx) => {
      try {
        while (this.watchToken === token) {
          this.watchHandle = watchFolder(root);
          await this.watchHandle;
          if (this.watchToken === token) this.refresh(cx);
        }
      } catch { if (this.watchToken === token) this.watched = null; }
    });
  }

  unwatch() {
    this.watchToken = null; this.watched = null;
    this.watchHandle?.cancel(); this.watchHandle = null;
  }

  /** @param {Context} cx */
  refresh(cx) {
    if (this.loading || this.busy) { this.again = true; return; }
    this.again = false; this.polledAt = Date.now();
    const { cwd, on } = location(), context = key();
    if (context !== this.context) {
      this.context = context; this.root = null; this.files = []; this.open = null;
      this.setLines([]); this.message = ""; this.input?.set_value(""); this.error = null; this.note = null; this.unwatch(); this.closed = false; this.limited = false; this.confirmAt = null;
    }
    if (!cwd) return;
    const hidden = this.missed = panelHidden("changes"), known = Boolean(hidden && this.root);
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        const top = known ? null : await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on });
        if (key() !== context) return;
        if (top && top.code !== 0) { if (shared("changes.count")) setShared("changes.count", 0); this.root = null; this.files = []; this.setLines([]); this.open = null; this.error = tr("list.notRepo"); return; }
        const root = known ? this.root : top.stdout.trim();
        /** @param {string[]} args @returns {Promise<ExecResult>} */
        const git = (args) => exec("git", [...READ, ...args], { cwd: root, on });
        const status = await git(["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"]);
        if (status.code !== 0) throw new Error(status.stderr);
        if (hidden) {
          if (key() !== context) return;
          const count = Math.min(status.stdout.split("\0").filter(Boolean).length, 1000);
          this.root = root; this.on = on;
          if (shared("changes.count") !== count) setShared("changes.count", count);
          this.watch(root, cx);
          return;
        }
        const head = await git(["rev-parse", "--verify", "HEAD"]);
        /** @type {Record<string, LineStat>} */
        const stats = {};
        const results = head.code === 0 ? [await git(["diff", "HEAD", "--numstat", "-z", "--no-renames"])] : [await git(["diff", "--cached", "--numstat", "-z", "--no-renames"]), await git(["diff", "--numstat", "-z", "--no-renames"])];
        for (const result of results) {
          if (result.code !== 0) throw new Error(result.stderr);
          for (const entry of result.stdout.split("\0")) {
            const [a, d, ...parts] = entry.split("\t");
            if (!parts.length) continue;
            const path = parts.join("\t"), old = stats[path] ?? { add: 0, del: 0 };
            stats[path] = { add: old.add + (Number(a) || 0), del: old.del + (Number(d) || 0), binary: a === "-" };
          }
        }
        /** @type {FileChange[]} */
        const files = [];
        const entries = status.stdout.split("\0").filter(Boolean);
        for (const entry of entries.slice(0, 1000)) {
          const xy = entry.slice(0, 2), path = entry.slice(3), fresh = xy === "??";
          const conflict = xy.includes("U") || xy === "AA" || xy === "DD";
          const s = /** @type {FileChange["status"]} */ (conflict ? "U" : xy.includes("D") ? "D" : fresh || xy.includes("A") ? "A" : "M");
          const stat = stats[path] ?? { add: 0, del: 0 };
          files.push({ path, status: s, fresh, ...stat });
        }
        if (key() !== context) return;
        this.root = root; this.on = on; this.hasHead = head.code === 0; this.files = files; this.limited = entries.length > 1000; this.error = null;
        if (shared("changes.count") !== files.length) setShared("changes.count", files.length);
        this.watch(root, cx);
        if (this.open && !files.some((f) => f.path === this.open)) { this.open = null; this.setLines([]); }
        // The first file's diff shows until you pick another.
        if (!this.open && !this.closed && files.length) this.open = files[0].path;
        if (this.open) {
          try { await this.load(this.open, context); }
          catch { if (key() === context) this.setLines([tr("diff.cannotPreview")]); }
        }
      } catch (e) { if (key() === context) this.error = String(e); }
      finally { this.loading = false; if (!hidden) cx.notify(); if (this.again) this.refresh(cx); }
    });
  }

  /**
   * Shows a file's diff, or its text when it is new.
   * @param {string} path
   * @param {string} context the location it was asked for
   * @returns {Promise<void>}
   */
  async load(path, context) {
    const file = this.files.find((f) => f.path === path), root = this.root, on = this.on;
    if (!file) return;
    /** @type {string[]} */
    let lines;
    if (file.fresh || (!this.hasHead && file.status === "A")) {
      const text = await readTextFile(`${root}/${path}`, { on }).catch(() => /** @type {string | null} */ (null));
      if (text === null) lines = [tr("diff.cannotPreviewFile")];
      else if (text.includes("\0")) lines = [tr("diff.binaryNew")];
      else {
        file.add = countLines(text);
        lines = [`@@ -0,0 +1,${file.add} @@`, ...text.slice(0, 400000).replace(/\n$/, "").split("\n").slice(0, 1500).map(l => `+${l}`)];
      }
    } else {
      const r = await exec("git", [...READ, "diff", ...(this.hasHead ? ["HEAD"] : []), "--no-ext-diff", "--no-textconv", "--no-color", "--", path], { cwd: root, on });
      if (r.code !== 0) throw new Error(r.stderr);
      const all = r.stdout.replace(/\n$/, "").split("\n"), first = all.findIndex((l) => l.startsWith("@@"));
      lines = first < 0 ? [file.binary ? tr("diff.binaryChanged") : tr("diff.noText")] : all.slice(first);
    }
    if (key() === context && this.open === path) this.setLines(lines.slice(0, 1500).map(line => line.length > 4000 ? line.slice(0, 4000) + tr("diff.lineTruncated") : line));
  }

  /** @param {string[]} lines */
  setLines(lines) {
    this.rows = diffRows(lines);
    this.diffWidth = Math.max(300, ...this.rows.map(row => (row.text.length + 1) * 7 + 50));
  }

  /** @param {string} path @param {Context} cx */
  pick(path, cx) {
    this.open = this.open === path ? null : path; this.setLines([]); this.note = null;
    this.closed = !this.open;
    const context = this.context;
    if (this.open) cx.spawn(async (cx) => {
      try { await this.load(path, context); }
      catch (e) { if (key() === context && this.open === path) this.note = tr("diff.cannotPreviewError", { error: e }); }
      cx.notify();
    });
    cx.notify();
  }

  /** @param {Context} cx */
  commit(cx) {
    if (!this.message.trim() || !this.root || this.busy || this.loading || this.context !== key()) return;
    const root = this.root, on = this.on, context = this.context, message = this.message.trim();
    // git add -A takes new files too: say how many before the first commit that would include them.
    const fresh = this.files.filter((f) => f.fresh).length;
    if ((fresh || this.limited) && !(this.confirmAt && Date.now() - this.confirmAt < 8000)) {
      this.confirmAt = Date.now();
      this.note = this.limited ? tr("commit.confirmLimited") : tr("commit.confirmUntracked", { n: fresh });
      cx.notify();
      return;
    }
    this.confirmAt = null;
    this.busy = true; this.note = null;
    cx.spawn(async (cx) => {
      try {
        for (const args of [["add", "-A"], ["commit", "-m", message]]) {
          const r = await exec("git", args, { cwd: root, on });
          if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim());
        }
        if (key() === context) { this.message = ""; this.input?.set_value(""); }
      } catch (e) { if (key() === context) this.note = tr("commit.failed", { error: e }); }
      finally { this.busy = false; this.refresh(cx); cx.notify(); }
    });
    cx.notify();
  }

  /** @param {DiffRow} row @param {Theme} t */
  diffRow({ kind, number, text }, t) {
    if (kind === "@") return div().w_full().px(12).h(20).flex_none().truncate().bg(t.raised).text_color(t.dim).child(text);
    return h_flex().w_full().h(20).flex_none().gap(10).when(kind === "+", (e) => e.bg(`${t.ansi2}18`)).when(kind === "-", (e) => e.bg(`${t.ansi1}18`))
      .child(div().w(30).flex_none().text_right().text_color(t.dim).child(number === undefined ? "" : String(number)))
      .child(div().flex_1().min_w(0).truncate().child(text));
  }

  /** @param {Context} cx */
  render(cx) {
    if (key() !== this.context || (this.missed && !panelHidden("changes"))) this.refresh(cx);
    const t = /** @type {Theme} */ (theme()), add = this.files.reduce((n, f) => n + f.add, 0), del = this.files.reduce((n, f) => n + f.del, 0);
    const enabled = Boolean(this.message.trim() && this.root && !this.busy && !this.loading);
    return v_flex().id("changes").size_full().min_h(0).rounded(14).overflow_hidden().when(!props()?.bare, (el) => el.bg(t.background).border_1().border_color(t.border)).text_color(t.foreground).text_size(13).track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape" && this.typing) { this.typing = false; this.handle.focus(); cx.stop_propagation(); cx.notify(); }
      })
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().text_size(13).font_bold().text_color(t.foreground).child(tr("header.title")))
        .child(div().px(5).py(1).rounded(4).border_1().border_color(t.border).text_size(10).text_color(t.muted).child(tr("header.files", { n: this.files.length })))
        .child(div().flex_1()).child(div().text_size(11).text_color(t.ansi2).child(`+${add}`)).child(div().text_size(11).text_color(t.ansi1).child(`−${del}`)))
      // overflow_y_scrollbar() wraps the list, so its flex sizing never reached the panel's layout.
      .child(div().flex_1().min_h(44).max_h(this.files.length * 28 + 12).relative().border_b(1).border_color(t.border)
        .child(v_flex().id("changes-list").absolute().inset_0().overflow_y_scroll().p(6).children(this.files.map((f) => {
        const parts = f.path.split("/"), name = parts.pop();
        return h_flex().id(`change-${f.path}`).h(28).flex_none().px(8).gap(8).items_center().rounded(7).cursor_pointer().when(this.open === f.path, (e) => e.bg(t.selected)).hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.pick(f.path, cx))
          .child(div().w(14).text_size(11).text_color(f.status === "A" ? t.ansi2 : f.status === "D" ? t.ansi1 : f.status === "U" ? t.ansi1 : t.blocked).child(f.status))
          .child(h_flex().flex_1().min_w(0).child(div().text_color(t.dim).truncate().child(parts.length ? parts.join("/") + "/" : "")).child(div().max_w(260).min_w(0).truncate().child(name)))
          .when(f.add > 0, (e) => e.child(div().text_size(11).text_color(t.ansi2).child(`+${f.add}`))).when(f.del > 0, (e) => e.child(div().text_size(11).text_color(t.ansi1).child(`−${f.del}`)));
      })).when(!this.files.length, (e) => e.child(div().p(8).text_color(t.dim).child(this.error || (this.loading ? tr("list.loading") : this.root ? tr("list.clean") : tr("list.noFolder"))))))
        .child(Scrollbar.vertical("changes-list").absolute().inset_0()))
      .when(this.limited, el => el.child(div().px(12).py(4).text_size(11).text_color(t.dim).child(tr("list.limited"))))
      .child(div().flex_1().min_h(0).relative().font_family(/** @type {string | undefined} */ (settings().font_family) ?? "JetBrains Mono").text_size(11)
        .child(div().id("changes-diff-x").size_full().overflow_x_scrollbar()
          .child(div().w_full().min_w(this.diffWidth).h_full().child(v_virtual_list("changes-diff", this.rows.length, 20, (i) => String(i),
            (range) => this.rows.slice(range.start, range.end).map((row) => this.diffRow(row, t))).size_full())))
        .child(Scrollbar.vertical("changes-diff").viewport_from_layout().absolute().inset_0())
        .when(!this.open && this.files.length > 0, (e) => e.child(div().absolute().top(6).px(12).text_color(t.dim).child(tr("diff.pick")))))
      .when(Boolean(this.note), (e) => e.child(div().px(10).pb(8).text_size(11).text_color(t.ansi1).child(this.note)))
      .child(h_flex().flex_none().p(10).gap(8).border_t(1).border_color(t.border)
        .child(div().id("commit-message").flex_1().min_w(0).h(32).px(10).flex().items_center().rounded(8).border_1().border_color(this.typing ? t.accent : t.border).cursor_text().on_mouse_down("left", (_e, cx) => cx.stop_propagation()).when(Boolean(this.input), (el) => el.child(Input.new(this.input).h_full().text_size(12).text_color(t.foreground))))
        .child(div().id("commit").h(32).px(14).flex().items_center().rounded(8).bg(enabled ? t.solid : t.raised).text_color(enabled ? t.solid_foreground : t.dim).text_size(12).when(enabled, (e) => e.cursor_pointer()).on_click((_e, cx) => this.commit(cx)).child(this.busy ? tr("commit.running") : tr("commit.button"))));
  }
}
