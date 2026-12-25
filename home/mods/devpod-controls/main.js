import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Input, InputState, ScrollHandle } from "gpui-base";
import { exec, hc, theme, settings, props, home, openOverlay, closeOverlay, shared, setShared, notify, checking, window, pickFolder } from "herdr";
import { dragPress, dragOver } from "./drag.js";
import { t as tr, loadStrings } from "./i18n.js";

/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {"start" | "stop" | "restart" | "rebuild" | "delete" | "create"} Action */
/**
 * @typedef {object} Request an operation asked for (from a menu or a dialog), run by the card
 * @property {Action} action
 * @property {string} [id] the workspace (every action but create)
 * @property {string} [source] create: github.com/owner/repo, a git URL or an absolute folder
 * @property {string | null} [name] create: the workspace id to give, if any
 * @property {number} [n] its place in the queue (a unique, increasing timestamp)
 */
/** @typedef {{ queue: Request[] }} RequestQueue shared("devpod.request") */
/** @typedef {{ term: string, action: Action, at: number }} Run an operation's background terminal, by workspace key */
/** @typedef {Record<string, Run>} Runs shared("devpod.runs") */
/** @typedef {{ id: string, state: string }} Workspace state: Running, Stopped, Busy, Unknown… as `devpod status` says */
/** @typedef {{ id: string, state: string, busy: boolean }} MenuFor what the actions menu is for */
/** @typedef {[string, string, string, () => void, boolean?]} MenuItem [key, label, icon, act, danger] */
/** @typedef {{ mod: string, modal: string } | null} UiModal shared("ui.modal") */

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
/** @param {Color} c @returns {Color} */
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return /** @type {Color} */ (c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0"));
};


// DevPod workspaces: stop, start, restart, rebuild, delete and create, from a card.
// Each operation runs in a background herdr-core terminal (`hc run --bg`): its output is the log,
// readable live, and its exit code is the result. A dialog never runs an operation itself (closing it
// would cancel the task): it posts a request in shared state, and the card, which stays, runs it.
const DEVPOD = "/Applications/DevPod.app/Contents/MacOS/devpod-cli";
/** @param {string} n */
const ICON = (n) => `mods/devpod-controls/${n}.svg`;
const UP = ["--ide", "none"];
/** @type {Record<Action, { argv: (r: Request) => string[] }>} */
const ACTIONS = {
  start: { argv: (r) => [DEVPOD, "up", r.id, ...UP] },
  stop: { argv: (r) => [DEVPOD, "stop", r.id] },
  // ids come from `devpod list` ([a-z0-9-]): safe in a shell line
  restart: { argv: (r) => ["sh", "-c", `"${DEVPOD}" stop ${r.id} && "${DEVPOD}" up ${r.id} ${UP.join(" ")}`] },
  rebuild: { argv: (r) => [DEVPOD, "up", r.id, "--recreate", ...UP] },
  delete: { argv: (r) => [DEVPOD, "delete", r.id] },
  create: { argv: (r) => [DEVPOD, "up", r.source, ...(r.name ? ["--id", r.name] : []), ...UP] },
};
/** @param {Action} action @returns {[string, string]} the verb and the warning */
const WORDS = (action) => [tr(`action.${action}`), tr(`warn.${action}`)];
/** @type {Record<string, string>} */
const STATES = { Running: "running", Stopped: "stopped", Busy: "busy" };
/** @param {string | null | undefined} s */
const stateLabel = (s) => (STATES[s] ? tr(`state.${STATES[s]}`) : s ? s.toLowerCase() : tr("state.unknown"));
/** Parses the JSON in a CLI's output, past any line printed before it. @param {string} text @returns {any} the CLI's JSON, whatever its shape */
const json = (text) => { const i = String(text).search(/[\[{]/); return JSON.parse(String(text).slice(i)); };
// A queue, not a slot: two clicks within the panel's 1 s tick both run.
/** @param {Request} r */
const request = (r) => {
  const now = Date.now(), q = (/** @type {RequestQueue | null} */ (shared("devpod.request"))?.queue ?? []).filter((x) => now - x.n < 60000);
  setShared("devpod.request", { queue: [...q, { ...r, n: Math.max(now, (q.at(-1)?.n ?? 0) + 1) }] });
};
/** @param {Request} r @returns {string} */
const keyOf = (r) => r.id ?? r.name ?? r.source?.split("/").pop()?.replace(/\.git$/, "") ?? "new";
// Herdr's dialogs: centred over the dimmed app, closed by Esc, a click beside them or their buttons. Opened from a
// menu or another dialog of this mod, that one makes way. "ui.modal" names the open one while it is open.
/** @param {number} width @param {number} height @param {Record<string, unknown>} p */
function openModal(width, height, p) {
  const from = props()?.overlay;
  openOverlay({ mod: "devpod-controls", kind: "dialog", width, height, props: p });
  if (from) closeOverlay(from);
}
const closeModal = () => closeOverlay(props().overlay);

/** @param {Action} action @param {string} id */
function ask(action, id) {
  if (action === "start") { request({ action, id }); return; }
  openModal(430, 176, { confirm: { action, id } });
}
/** @param {string} key */
const openLogs = (key) => openModal(680, 480, { logs: { key } });
// What a row's menu offers; a workspace that is busy only has its logs.
/** @param {{ id: string, state: string, busy?: unknown }} w busy: any truthy value @returns {MenuItem[]} */
const menuItems = ({ id, state, busy }) => [
  ["logs", tr("action.logs"), "logs", () => openLogs(id)],
  ...(busy ? [] : /** @type {MenuItem[]} */ ([
    state === "Running" ? ["stop", tr("action.stop"), "stop", () => ask("stop", id)] : ["start", tr("action.start"), "play", () => ask("start", id)],
    ["restart", tr("action.restart"), "restart", () => ask("restart", id)],
    ["rebuild", tr("action.rebuild"), "rebuild", () => ask("rebuild", id)],
    ["delete", tr("action.delete"), "trash", () => ask("delete", id), true],
  ])),
];
const ANSI = /\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b\][^\x07]*\x07/g;

export default class DevpodControls extends View {
  /**
   * @param {import("gpui-shell").Props | undefined} _p
   * @param {AsyncContext} cx
   */
  init(_p, cx) {
    /** @type {MenuFor | null} the actions menu popup */
    this.menu = props()?.menu ?? null;
    /** @type {{ action: Action, id: string } | null} the confirm dialog */
    this.confirm = props()?.confirm ?? null;
    /** @type {true | null} the create dialog */
    this.creating = props()?.create ?? null;
    /** @type {{ key: string } | null} the logs dialog */
    this.logsFor = props()?.logs ?? null;
    /** @type {string | null} the create dialog's error */
    this.problem = null;
    /** @type {import("gpui-kit").FocusHandle} */
    this.handle = undefined;
    if ((this.confirm || this.logsFor || this.creating) && !checking()) setShared("ui.modal", { mod: "devpod-controls", modal: props().overlay });
    if (!checking()) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    if (this.menu) return;
    if (this.confirm) { this.handle = cx.focus_handle(); this.handle.focus(); return; }
    if (this.logsFor) {
      this.handle = cx.focus_handle(); this.handle.focus();
      /** @type {import("gpui-base").ScrollHandle} */
      this.scroll = ScrollHandle.new();
      /** @type {string[] | null} */
      this.lines = null;
      /** @type {string} */
      this.status = "";
      /** @type {boolean} scroll to the last line at the next render */
      this.followTail = undefined;
      if (checking()) return;
      this.readLogs(cx);
      cx.timer.every(1000, (cx) => this.readLogs(cx));
      return;
    }
    if (this.creating) {
      this.handle = cx.focus_handle();
      /** @type {"github" | "local"} */
      this.mode = "github";
      /** @type {InputState} */
      this.repo = undefined;
      /** @type {InputState} */
      this.folder = undefined;
      /** @type {InputState} */
      this.name = undefined;
      // The placeholders are in the strings: the inputs come once those are read.
      const inputs = () => {
        this.repo = InputState.new({ placeholder: tr("create.repoPh") });
        this.folder = InputState.new({ placeholder: tr("create.folderPh") });
        this.name = InputState.new({ placeholder: tr("create.namePh") });
        for (const s of [this.repo, this.folder, this.name]) s.on("submit", (_e, cx) => this.submitCreate(cx));
        this.repo.focus();
      };
      if (checking()) inputs(); else cx.spawn(async (cx) => { await loadStrings(); inputs(); cx.notify(); });
      return;
    }
    /** @type {Workspace[] | null} */
    this.ws = null;
    /** @type {boolean} */
    this.failed = false;
    /** @type {Map<string, Action>} the operations running, by workspace key */
    this.busy = new Map();
    /** @type {number} the last request run */
    this.seen = /** @type {RequestQueue | null} */ (shared("devpod.request"))?.queue?.at(-1)?.n ?? 0;
    /** @type {Runs} */
    this.runs = { .../** @type {Runs | null} */ (shared("devpod.runs") ?? {}) };
    /** @type {boolean} */
    this.polling = undefined;
    /** @type {number} */
    this.polledAt = undefined;
    /** @type {string} the last poll's answer, to redraw only on a change */
    this.seenPoll = undefined;
    if (checking()) return;
    this.poll(cx);
    // Every 30 s, every 5 s while an action runs or a workspace is changing state.
    cx.timer.every(5000, (cx) => { if (this.busy.size || this.ws?.some((w) => w.state === "Busy") || Date.now() - (this.polledAt ?? 0) >= 29000) this.poll(cx); });
    cx.timer.every(1000, (cx) => this.tick(cx));
  }

  // ── the card ──────────────────────────────────────────────────────────────────────
  /** @param {Context} cx */
  poll(cx) {
    if (this.polling || window()?.visible === false) return; // a slow provider never stacks two polls
    this.polling = true; this.polledAt = Date.now();
    cx.spawn(async (cx) => {
      try {
        const l = await exec(DEVPOD, ["list", "--output", "json"]);
        /** @type {{ id: string }[]} */
        const list = l.code === 0 ? json(l.stdout) : [];
        this.ws = await Promise.all(list.map(async (w) => {
          let state = "Unknown";
          try { state = json((await exec(DEVPOD, ["status", w.id, "--output", "json"])).stdout).state ?? state; } catch {}
          return { id: w.id, state };
        }));
        this.failed = l.code !== 0;
      } catch { this.failed = true; }
      this.polling = false;
      const seen = JSON.stringify([this.ws, this.failed]);
      if (seen !== this.seenPoll) { this.seenPoll = seen; cx.notify(); }
    });
  }

  /** @param {Context} cx */
  tick(cx) {
    for (const r of /** @type {RequestQueue | null} */ (shared("devpod.request"))?.queue ?? []) if (r.n > this.seen) { this.seen = r.n; this.execute(r, cx); }
  }

  /** @param {Request} r @param {Context} cx */
  execute(r, cx) {
    const spec = ACTIONS[r.action], key = keyOf(r);
    if (!spec || this.busy.has(key)) return;
    this.busy.set(key, r.action); cx.notify();
    cx.spawn(async (cx) => {
      try {
        const name = `dp-${key}`.toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 24) + `-${Date.now().toString(36).slice(-4)}`;
        const started = await hc(["run", "--bg", "--json", "--name", name, "--cwd", home(), "sh", "-c", '"$@"; rc=$?; "$HOME/.config/herdr-app/bin/devpod-ssh-guard" --install; exit $rc', "_", ...spec.argv(r)]);
        if (started.code !== 0) throw new Error(started.stderr.trim() || tr("error.couldNotStart"));
        /** @type {string} */
        const term = json(started.stdout).address;
        const previous = this.runs[key]?.term;
        this.runs[key] = { term, action: r.action, at: Date.now() };
        setShared("devpod.runs", { ...this.runs });
        if (previous) hc(["rm", previous]).catch(() => {});
        /** @type {number | null} */
        let code = null;
        while (code === null) {
          await cx.sleep(1000);
          const g = await hc(["get", term, "--json"]);
          if (g.code !== 0) throw new Error(tr("error.logGone"));
          const info = json(g.stdout);
          if (info.state === "finished") code = info.exit_code ?? 1;
        }
        if (code === 0) notify({ title: tr(`done.${r.action}`, { key }), level: "info", timeout: 3500 });
        else notify({ title: tr("failed.title", { key, action: tr(`noun.${r.action}`) }), body: tr("failed.exit", { code }), level: "error", timeout: 9000 });
      } catch (e) { notify({ title: tr("failed.title", { key, action: tr(`noun.${r.action}`) }), body: String(/** @type {Error} */ (e)?.message ?? e).slice(0, 220), level: "error", timeout: 9000 }); }
      this.busy.delete(key); cx.notify();
      this.poll(cx);
    });
  }

  renderCard() {
    const t = /** @type {Theme} */ (theme());
    /** @param {string} s */
    const color = (s) => (s === "Running" ? t.ansi2 : s === "Stopped" ? t.dim : s === "Busy" ? t.ansi3 : t.ansi1);
    /** @param {Workspace} w @param {Action | undefined} busy */
    const kebab = (w, busy) =>
      div().id(`dp-kebab-${w.id}`).size(22).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().tooltip(tr("card.actions"))
        .text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => openOverlay({ mod: "devpod-controls", kind: "popup", width: 180, height: menuItems({ ...w, busy }).length * 28 + 10 + (busy ? 0 : 9), props: { menu: { id: w.id, state: w.state, busy: Boolean(busy) } } }))
        .child("⋯");
    /** @param {Workspace} w */
    const row = (w) => {
      const busy = this.busy.get(w.id);
      return h_flex().id(`dp-${w.id}`).h(28).flex_none().px(4).gap(6).items_center().rounded(6)
        .child(svg(`state-icons/${busy || w.state === "Busy" ? "working" : w.state === "Running" ? "success" : w.state === "Stopped" ? "stopped" : "failed"}.svg`).size(12).flex_none().text_color(busy || w.state === "Busy" ? t.working : color(w.state)))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(w.state === "Running" || busy ? t.foreground : t.dim).tooltip(w.state).child(w.id))
        .when(!busy, (el) => el.child(div().flex_none().px(7).rounded_full().bg(`${t.foreground}0d`).text_size(11).text_color(t.muted).child(stateLabel(w.state))))
        .when(Boolean(busy), (el) => el.child(div().text_size(11).text_color(t.dim).child(tr(`busy.${busy}`))))
        .child(kebab(w, busy));
    };
    /** @type {import("gpui-kit").Element[]} */
    let body;
    if (this.failed) body = [div().px(6).text_size(11.5).text_color(t.ansi1).child(tr("card.unavailable"))];
    else if (!this.ws) body = [div().px(6).text_size(11.5).text_color(t.dim).child(tr("card.reading"))];
    else {
      // a workspace being created is not in `devpod list` yet: show it from its run
      const extra = [...this.busy.keys()].filter((k) => !this.ws.some((w) => w.id === k)).map((k) => ({ id: k, state: "Busy" }));
      const all = [...this.ws, ...extra];
      body = all.length === 0 ? [div().px(6).text_size(11.5).text_color(t.dim).child(tr("card.none"))] : all.map(row);
    }
    return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(t.chrome)).px(10).py(10).gap(6).text_color(t.foreground).on_mouse_move((e) => dragOver("devpod", e))
      .child(h_flex().px(6).items_center().justify_between().cursor_grab().on_mouse_down("left", (e) => dragPress("devpod", "DevPod", e))
        .child(div().text_size(13).font_bold().text_color(t.foreground).child("DevPod"))
        .child(div().id("dp-new").size(22).flex().items_center().justify_center().rounded(6).cursor_pointer().tooltip(tr("card.create"))
          .text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => openModal(460, 360, { create: true }))
          .child(svg(ICON("plus")).size(13))))
      .child(v_flex().id("dp-list").flex_1().min_h(0).gap(2).overflow_y_scrollbar().children(body));
  }

  // ── the actions menu (a popup) ────────────────────────────────────────────────────
  renderMenu() {
    const t = /** @type {Theme} */ (theme()), close = () => closeOverlay(props().overlay);
    const items = menuItems(this.menu).flatMap(([key, label, icon, act, danger]) => [
      ...(danger ? [div().h(1).mx(6).my(4).bg(`${t.foreground}14`)] : []),
      h_flex().id(`dp-menu-${key}`).h(28).px(10).gap(9).items_center().rounded(7).cursor_pointer().text_size(12.5)
        .text_color(danger ? t.ansi1 : t.foreground).hover((s) => s.bg(danger ? `${t.ansi1}1a` : `${t.accent}26`))
        .on_click(() => { close(); act(); })
        .child(svg(ICON(icon)).size(14).flex_none().text_color(danger ? t.ansi1 : t.muted)).child(label)]);
    return v_flex().id("dp-menu").size_full().p(5).bg(t.popover ?? t.surface).text_color(t.foreground).children(items);
  }

  // ── the logs dialog ───────────────────────────────────────────────────────────────
  /** @param {Context} cx */
  readLogs(cx) {
    const key = this.logsFor.key, run = /** @type {Runs | null} */ (shared("devpod.runs"))?.[key];
    cx.spawn(async (cx) => {
      try {
        /** @type {string} */
        let text;
        /** @type {string} */
        let status;
        if (run) {
          const [read, get] = await Promise.all([hc(["read", run.term]), hc(["get", run.term, "--json"])]);
          text = read.stdout;
          const info = get.code === 0 ? json(get.stdout) : null;
          status = !info ? tr("logs.removed") : info.state === "finished" ? (info.exit_code === 0 ? tr("logs.finished") : tr("logs.failed", { code: info.exit_code })) : tr("logs.running");
          status = `${tr(`noun.${run.action}`)} · ${status}`;
        } else {
          // no operation of ours: what DevPod itself logged for this workspace
          const r = await exec(DEVPOD, ["logs", key]);
          text = r.stdout || r.stderr; status = tr("logs.workspace");
        }
        const lines = text.replace(ANSI, "").split("\n").map((l) => l.replace(/\s+$/, ""));
        const kept = lines.slice(-400);
        // Compared on what is shown: past 400 lines the raw count always differs from the kept one.
        const grew = !this.lines || kept.length !== this.lines.length || kept[kept.length - 1] !== this.lines[this.lines.length - 1];
        this.lines = kept; this.status = status;
        if (grew) { cx.notify(); this.followTail = true; }
      } catch (e) { this.lines = [String(/** @type {Error} */ (e)?.message ?? e)]; this.status = tr("logs.error"); cx.notify(); }
    });
  }

  renderLogs() {
    const t = /** @type {Theme} */ (theme()), key = this.logsFor.key, close = () => closeModal();
    const lines = this.lines ?? [tr("card.reading")];
    if (this.followTail && this.lines) { this.followTail = false; this.scroll.scroll_to_item(lines.length - 1); }
    return v_flex().id("dp-logs").size_full().min_h(0).p(16).gap(10).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().id("dp-logs-head").flex_none().mt(-16).mx(-16).pt(16).px(16).items_start().gap(10)
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(14).font_semibold().truncate().child(`${tr("action.logs")} · ${key}`))
          .child(div().text_size(11.5).text_color(t.dim).child(this.status || "…")))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child(svg("mods/pane/close.svg").size(13))))
      .child(v_flex().id("dp-logs-body").flex_1().min_h(0).p(10).rounded(8).bg(t.canvas ?? t.background).border_1().border_color(t.border)
        .overflow_y_scrollbar().track_scroll(this.scroll)
        .children(lines.map((l, i) => div().id(`dp-l-${i}`).flex_none().text_size(11.5).font_family(/** @type {string | undefined} */ (settings().font_family) ?? "JetBrains Mono").text_color(t.muted).child(l === "" ? " " : l))));
  }

  // ── the other dialogs ─────────────────────────────────────────────────────────────
  renderConfirm() {
    const t = /** @type {Theme} */ (theme()), { action, id } = this.confirm, close = () => closeModal();
    const [verb, warning] = WORDS(action);
    const danger = action === "delete" || action === "stop";
    const tone = danger ? t.ansi1 : t.accent;
    return v_flex().id("dp-confirm").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().id("dp-confirm-head").flex_none().px(16).pt(14).pb(10).items_center().gap(10)
        .child(div().size(28).flex_none().rounded(8).bg(`${tone}26`).flex().items_center().justify_center().child(svg(danger ? "mods/devpod-controls/alert.svg" : "mods/devpod-controls/info.svg").size(15).text_color(tone)))
        .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().child(tr("confirm.title", { verb, id })))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(`${t.foreground}24`).cursor_pointer().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip(tr("close")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .child(div().flex_1().px(16).pb(10).text_size(12.5).line_height(1.5).text_color(action === "delete" ? t.ansi1 : t.muted).child(warning))
      .child(h_flex().px(16).py(12).gap(8).justify_end().border_t(1).border_color(`${t.foreground}14`)
        .child(div().id("dp-cancel").h(30).px(14).flex().items_center().rounded(8).cursor_pointer().bg(`${t.foreground}12`).text_size(12.5).font_semibold()
          .hover((s) => s.opacity(0.85)).on_click(() => close()).child(tr("cancel")))
        .child(div().id("dp-go").h(30).px(14).flex().items_center().rounded(8).cursor_pointer().bg(tone).text_color(danger ? t.background : (t.accent_foreground ?? t.background))
          .text_size(12.5).font_semibold().hover((s) => s.opacity(0.88)).on_click(() => { request({ action, id }); close(); }).child(verb)));
  }

  // The source: "owner/repo" is read as a GitHub repository; a URL stays as typed; a folder is a path.
  /** @returns {string} the source to create from; throws a readable error */
  source() {
    if (this.mode === "local") {
      const path = this.folder.value().trim();
      if (!path.startsWith("/")) throw new Error(tr("create.errFolder"));
      return path.replace(/\/+$/, "");
    }
    const v = this.repo.value().trim();
    if (/^[\w.-]+\/[\w.-]+$/.test(v)) return `github.com/${v}`;
    if (/^(https?:\/\/|git@|ssh:\/\/|github\.com\/)\S+$/.test(v)) return v;
    throw new Error(tr("create.errRepo"));
  }

  /** @param {Context} cx */
  submitCreate(cx) {
    try {
      const source = this.source(), name = this.name.value().trim();
      if (name && !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error(tr("create.errName"));
      request({ action: "create", source, name: name || null });
      closeModal();
    } catch (e) { this.problem = String(/** @type {Error} */ (e)?.message ?? e); cx.notify(); }
  }

  /** @param {Context} cx */
  browse(cx) {
    cx.spawn(async (cx) => {
      const path = await pickFolder({ prompt: tr("create.browsePrompt") }).catch(() => /** @type {string | null} */ (null));
      if (path) { this.folder.set_value(path.replace(/\/+$/, "")); this.problem = null; }
      cx.notify();
    });
  }

  renderCreate() {
    const t = /** @type {Theme} */ (theme()), close = () => closeModal();
    /** @param {InputState} state */
    const field = (state) => div().h(32).px(10).flex().items_center().rounded(8).bg(t.canvas ?? t.background).border_1().border_color(t.input ?? t.border)
      .child(Input.new(state).flex_1().h_full().text_size(13).text_color(t.foreground));
    /** @param {"github" | "local"} mode @param {string} label */
    const radio = (mode, label) => {
      const on = this.mode === mode;
      return h_flex().id(`dp-radio-${mode}`).h(28).gap(8).items_center().cursor_pointer()
        .on_click((_e, cx) => { this.mode = mode; this.problem = null; (mode === "github" ? this.repo : this.folder).focus(); cx.notify(); })
        .child(div().size(16).flex_none().flex().items_center().justify_center().rounded(8).border_1().border_color(on ? t.accent : t.input ?? t.border)
          .child(on ? div().size(8).rounded(4).bg(t.accent) : div().size(8)))
        .child(div().text_size(12.5).text_color(on ? t.foreground : t.muted).font_medium().child(label));
    };
    return v_flex().id("dp-create").size_full().min_h(0).p(16).gap(8).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().id("dp-create-head").flex_none().mt(-16).mx(-16).pt(16).px(16).items_start().gap(10)
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(14).font_semibold().child(tr("create.title")))
          .child(div().text_size(11.5).text_color(t.dim).child(tr("create.sub"))))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child(svg("mods/pane/close.svg").size(13))))
      .child(radio("github", tr("create.github")))
      .when(this.mode === "github", (el) => el.child(field(this.repo)))
      .child(radio("local", tr("create.local")))
      .when(this.mode === "local", (el) => el.child(h_flex().gap(8).items_center()
        .child(div().flex_1().min_w(0).child(field(this.folder)))
        .child(div().id("dp-browse").h(32).px(12).flex().items_center().flex_none().rounded(8).cursor_pointer().bg(t.raised).text_size(12.5)
          .hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.browse(cx)).child(tr("create.browse")))))
      .child(div().pt(4).text_size(10.5).font_semibold().text_color(t.dim).child(tr("create.name")))
      .child(field(this.name))
      .child(div().h(16).text_size(11.5).text_color(t.ansi1).child(this.problem ?? ""))
      .child(h_flex().gap(8).justify_end()
        .child(div().id("dp-create-cancel").h(32).px(14).flex().items_center().rounded(8).cursor_pointer().bg(t.raised).text_size(12.5)
          .hover((s) => s.bg(t.hover)).on_click(() => close()).child(tr("cancel")))
        .child(div().id("dp-create-go").h(32).px(14).flex().items_center().rounded(8).cursor_pointer().bg(t.accent).text_color(t.accent_foreground ?? t.background)
          .text_size(12.5).font_medium().hover((s) => s.opacity(0.88)).on_click((_e, cx) => this.submitCreate(cx)).child(tr("create.go"))));
  }

  close() { if (/** @type {UiModal} */ (shared("ui.modal"))?.modal === props()?.overlay) setShared("ui.modal", null); }

  render() {
    if (this.menu) return this.renderMenu();
    if (this.confirm) return this.renderConfirm();
    if (this.logsFor) return this.renderLogs();
    if (this.creating && !this.repo) return v_flex().id("dp-create").size_full().bg(/** @type {Color} */ (theme().popover ?? theme().surface));
    if (this.creating) return this.renderCreate();
    return this.renderCard();
  }
}
