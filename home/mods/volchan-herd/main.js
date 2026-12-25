import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { exec, theme, props, appHome, checking, run, window, shared, setShared, readTextFile, knownAgents } from "herdr";
import { t, loadStrings, lang } from "./i18n.js";
import { dialogKit, openDialog, closeDialog, markDialog, unmarkDialog } from "./dialog.js";
import { HERD, tool, py, readJson, lastLine, readSetup, readDoctor, doctorMod } from "./setup.js";
import { runFile, KNOWN, STATUS, GH_LOGIN, reachable, SECTIONS, CONNECTIONS, HERD_W, SIDEBAR_W, SIDEBAR_NARROW, NARROW_W, SENSOR_TOOLS, machineWord, failure, editSetup } from "./herd.js";
import { wallpaper, PREVIEW_MAX } from "./wallpaper.js";

import wallpaperView from "./wallpaper.js";
import reviveView from "./revive.js";
import agentsView from "./agents.js";
import modsView from "./mods.js";
import browsersView from "./browsers.js";
import claudeView from "./claude.js";
import foldersView from "./folders.js";

/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Color} Color */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./herd.js").Section} Section */
/** @typedef {import("./herd.js").SetupLocal} SetupLocal */
/** @typedef {import("./herd.js").CatalogueMod} CatalogueMod */
/** @typedef {import("./herd.js").Doctor} Doctor */
/** @typedef {import("./herd.js").AgentDef} AgentDef */
/** @typedef {import("./herd.js").ModOrigin} ModOrigin */
/** @typedef {import("./herd.js").KnownAgent} KnownAgent */
/** @typedef {import("./herd.js").AgentLike} AgentLike */
/** @typedef {import("./herd.js").AgentChoice} AgentChoice */
/** @typedef {import("./herd.js").ClaudeAccount} ClaudeAccount */
/** @typedef {import("./herd.js").SetupRun} SetupRun */
/** @typedef {import("./herd.js").HerdStatus} HerdStatus */
/** @typedef {import("./herd.js").DoctorStatus} DoctorStatus */
/** @typedef {import("./mods.js").ModRow} ModRow */
/** @typedef {import("./revive.js").ReviveStatus} ReviveStatus */
/** A state ring dialog.js draws (its TONE keys). @typedef {"success" | "failed" | "warning" | "working" | "refreshing" | "refresh" | "info" | "queued" | "none"} StateMark */

/**
 * A row of the to-do list (Overview, Connections, Machines).
 * @typedef {object} TodoRow
 * @property {string} id
 * @property {string} icon
 * @property {string} title
 * @property {string} text
 * @property {boolean} [done]
 * @property {boolean} [optional]
 * @property {boolean} [quiet] put aside: dim, not counted
 * @property {boolean} [isNew]
 * @property {string} [action] its button's label
 * @property {string} [primary]
 * @property {[string, Record<string, unknown>?]} [cmd] an app command, run once the window is closed
 * @property {boolean} [off] its command can't reach the mod (no shown block)
 * @property {(cx: Context) => void} [go]
 */
/** A sidebar mark: a count, a dot (to do) or a state ring. @typedef {{ count?: number, dot?: boolean, state?: StateMark }} NavMark */
/** A header's state line. @typedef {{ state: string, tone: Color, mark?: StateMark | null }} HeadState */
/** What a section shows: its header's state line, its body, its footer's actions. @typedef {HeadState & { right?: Element | null, body: (Element | null)[], actions?: (Element | null)[] }} SectionView */

/**
 * What every section reads, once per render (model()).
 * @typedef {object} Model
 * @property {boolean} ready
 * @property {boolean} source this machine publishes the setup
 * @property {KnownAgent[]} installed the setup's agents installed here
 * @property {AgentChoice | null} chosen
 * @property {boolean} agentsTodo
 * @property {boolean} noAgent
 * @property {ModRow[]} all
 * @property {ModRow[]} out not installed
 * @property {ModRow[]} inMods installed
 * @property {ModRow[]} toAdd
 * @property {number} undecided
 * @property {string | undefined} failed the first mod whose install failed
 * @property {boolean} allIn
 * @property {TodoRow[]} conn
 * @property {TodoRow[]} connTodo
 * @property {TodoRow[]} later the remote machines put off
 * @property {[string, AgentChoice | null][]} machines
 * @property {ReviveStatus} rv
 * @property {TodoRow[]} rows Overview's to-do list
 * @property {TodoRow[]} open its rows that aren't optional
 * @property {Partial<Record<Section, NavMark | null>>} marks
 * @property {Section[]} shown
 */

/**
 * This window's own pieces, over the shared kit's (dialog.js).
 * @typedef {object} HerdKit
 * @property {string} mono
 * @property {(text: string) => Element} lbl
 * @property {(title: string, ...children: (Element | Element[] | null)[]) => Element} sec
 * @property {Record<string, Color>} TONE
 * @property {(child: Element, size?: number, bg?: Color | null) => Element} miniTile
 * @property {(a: AgentLike, size?: number) => Element} agentIcon
 * @property {() => Element} langSwitch
 * @property {(tileIcon: string | null, state: string, tone: Color, right: (Element | null)[], stateMark?: StateMark | null, title?: string) => Element} head
 * @property {(header: Element, body: (Element | null)[], foot: Element, side?: Element) => Element} frame
 */
/** @typedef {Omit<ReturnType<typeof dialogKit>, "head" | "frame"> & HerdKit} UI */

/**
 * The window's own fields (init), beside the sections' (their *State typedefs).
 * @typedef {object} HerdState
 * @property {import("gpui-kit").FocusHandle} keys
 * @property {import("gpui-kit").FocusHandle} fxKeys the folder explorer shown (folders.js)
 * @property {import("gpui-base").ScrollHandle} fxScroll its list
 * @property {string | null} remote the remote machine this small dialog chooses agents for
 * @property {Section} section
 * @property {SetupLocal | null} local
 * @property {CatalogueMod[]} catalogue
 * @property {Record<string, AgentDef>} defs
 * @property {Record<string, ModOrigin>} origins
 * @property {Doctor | null} doctor
 * @property {number | null} calendars calendar-day's sources
 * @property {boolean | null} gh gh signed in (null: not asked)
 * @property {KnownAgent[] | null} known
 * @property {boolean} agentsChecking
 * @property {ClaudeAccount[] | null} accounts
 * @property {string[] | null} accountPick the accounts checked, before Apply
 * @property {string[] | null} pick the agents checked, before Apply
 * @property {string | null} main the main agent picked, before Apply
 * @property {boolean} expanded
 * @property {boolean} editing
 * @property {boolean} applying
 * @property {string | null} applyError
 * @property {{ pre?: boolean, post?: boolean }} rvPending the Revive messages typed and not saved yet
 * @property {boolean} [ready]
 * @property {UI} ui
 * @property {boolean} [uninstalling]
 * @property {boolean} [uninstallAsk]
 * @property {string | null} [uninstallError]
 */
/** @typedef {typeof wallpaperView & import("./wallpaper.js").WallpaperState & typeof reviveView & import("./revive.js").ReviveState & typeof agentsView & typeof modsView & import("./mods.js").ModsState & typeof browsersView & import("./browsers.js").BrowsersState & typeof claudeView & import("./claude.js").ClaudeState & typeof foldersView & HerdState} Mixins */

// The base's type carries the mixed-in methods and fields; at run time it is View itself.
const MixedView = /** @type {abstract new (props?: import("gpui-shell").Props) => View & Mixins} */ (View);

// The window of the shared setup, in sections along a sidebar: Overview (what is left to do, then what is in place),
// Agents, Connections (GitHub, calendars, sensors), Browsers (this machine's default and exceptions by folder), Claude accounts (accounts and rules by folder, per machine), Appearance (wallpaper, islands opacity), Revive, Mods (catalogue and
// install), Machines (remote machines), Backup (the config from before the setup). Opened from the rail (marked while
// something is left to do), from Mises à jour, and in small at the first launch of a space on a remote machine
// (props.remote) to choose the agents installed there. props.page opens it on a section.
export default class VolchanHerd extends MixedView {
  /** @param {import("gpui-shell").Props} _p @param {import("gpui-kit").AsyncContext} cx @returns {void} */
  init(_p, cx) {
    this.keys = cx.focus_handle(); this.fxKeys = cx.focus_handle(); this.fxScroll = ScrollHandle.new();
    if (!checking()) { cx.spawn(async (cx) => { await loadStrings(); cx.notify(); }); this.keys.focus(); markDialog(); }
    this.remote = props()?.remote ?? null;
    this.section = SECTIONS[/** @type {Section} */ (props()?.page)] ? props().page : "overview";
    this.local = null; this.catalogue = []; this.defs = {}; this.origins = {}; this.doctor = null; this.calendars = null; this.gh = null;
    this.known = /** @type {Record<string, KnownAgent[]> | null} */ (shared(KNOWN))?.[this.remote ?? ""] ?? null; this.agentsChecking = true;
    this.accounts = null; this.accountPick = null;
    this.pick = null; this.main = null; this.expanded = false; this.editing = false; this.applying = false; this.applyError = null;
    this.choice = {}; this.queue = []; this.results = {}; this.fresh = new Set(); this.busy = null;
    this.rvPending = {};
    if (!this.remote) { this.initWallpaper(); this.initRevive(); this.initBrowsers(); this.initClaude(); }
    if (checking()) return;
    this.start(cx);
  }

  // ---------- data ----------
  /** @returns {Promise<{ local: SetupLocal, catalogue: CatalogueMod[], defs: Record<string, AgentDef>, origins: Record<string, ModOrigin>, calendars: number }>} */
  async readLocal() {
    const home = appHome();
    const { catalogue, ...base } = /** @type {{ catalogue: CatalogueMod[] } & SetupLocal} */ (await readSetup()), { answers, clone } = base;
    const defs = /** @type {{ agents?: Record<string, AgentDef> } | null} */ (clone ? await readJson(`${clone}/setup/agents.json`) : null);
    const upstream = /** @type {{ mods?: Record<string, ModOrigin> } | null} */ (clone ? await readJson(`${clone}/home/upstream.json`) : null);
    const cal = /** @type {{ sources?: unknown[] } | null} */ (await readJson(`${home}/data/calendar-day.json`));
    let backup = null;
    for (const name of ["backup-before-volchan-herd", "backup-avant-setup"]) {
      if (!backup && answers && await readTextFile(`${home}.${name}/AGENTS.md`).catch(() => /** @type {null} */ (null))) backup = `${home}.${name}`;
    }
    return { local: { ...base, backup }, catalogue, defs: defs?.agents ?? {}, origins: upstream?.mods ?? {}, calendars: cal?.sources?.length ?? 0 };
  }

  /** @param {SetupLocal | null} [local] @returns {Promise<Doctor | null>} */
  readDoctor(local = this.local) { return readDoctor(local?.clone); }

  /** configure.py with these arguments, on this machine's home. @param {string[]} args @returns {Promise<import("herdr").ExecResult>} */
  setupRun(args) { return py(`${this.local.clone}/setup/configure.py`, [...args, "--home", appHome()], 600000); }

  /** @param {import("gpui-kit").AsyncContext} cx @returns {void} */
  start(cx) {
    if (!this.remote) this.loadRevive(cx);
    if (!this.remote) { if (this.section === "browsers") this.loadBrowsers(cx); else this.readBrowsers(cx); }
    if (!this.remote) { this.loadClaude(cx, null); if (this.ca.machine) this.loadClaude(cx, this.ca.machine); }
    cx.spawn(async (cx) => {
      const d = await this.readLocal();
      // The last statuses (agents, mods, GitHub) stay in memory: the window shows them at once, whole, and
      // only redraws if the fresh check finds something different. The first open waits for the check (up to 4 s).
      const key = this.remote ?? "", cached = /** @type {Record<string, HerdStatus> | null} */ (shared(STATUS))?.[key];
      const agents = this.fetchAgents();
      const rest = this.remote ? null : this.readDoctor(d.local).then(async (doctor) => /** @type {DoctorStatus} */ ([doctor, await this.githubOk(doctor, d.local)]));
      const all = /** @type {Promise<HerdStatus>} */ (Promise.all([agents, rest]));
      const first = cached ?? await Promise.race([all, cx.sleep(4000).then(() => /** @type {null} */ (null))]);
      Object.assign(this, d);
      if (first) this.settle(first);
      // A run started before a reload (or one whose end nobody saw yet): shown again, followed to its end.
      const run = /** @type {SetupRun | null} */ (this.remote ? null : await readJson(runFile()));
      if (run && (run.state === "running" || !run.seen)) {
        this.follow(run, cx);
        if (!props()?.page) this.section = "mods";
        if (this.run.state !== "running") this.finish(cx);
      }
      this.ready = true;
      cx.notify();
      const fresh = await all;
      if (JSON.stringify(fresh) !== JSON.stringify(first)) { this.settle(fresh); cx.notify(); }
      this.remember();
    });
    // The rail's button marks what is left here; the wallpaper needs its previews.
    if (!this.remote) {
      this.measure(cx);
      cx.timer.every(1000, (cx) => { this.publishTodo(); this.poll(cx); this.measure(cx); });
    }
  }

  /** The agents Herdr finds on this window's machine, kept shared; null when the check failed. @returns {Promise<KnownAgent[] | null>} */
  async fetchAgents() {
    /** @type {KnownAgent[] | null} */
    let list = null;
    try { list = await knownAgents({ on: this.remote }); } catch {}
    if (list) setShared(KNOWN, { .../** @type {Record<string, KnownAgent[]> | null} */ (shared(KNOWN) ?? {}), [this.remote ?? ""]: list });
    return list;
  }

  /** @returns {void} */
  remember() {
    setShared(STATUS, { .../** @type {Record<string, HerdStatus> | null} */ (shared(STATUS) ?? {}), [this.remote ?? ""]: [this.known, this.remote ? null : [this.doctor, this.gh]] });
  }

  /** @param {HerdStatus} status @returns {void} */
  settle([list, rest]) {
    this.known = list ?? this.known ?? [];
    this.agentsChecking = false;
    if (rest) [this.doctor, this.gh] = rest;
  }

  /** @param {Context} cx @returns {void} */
  checkAgents(cx) {
    this.agentsChecking = true;
    cx.spawn(async (cx) => {
      const list = await this.fetchAgents();
      this.known = list ?? this.known ?? [];
      this.agentsChecking = false;
      this.remember();
      cx.notify();
    });
  }

  // gh signed in, for the GitHub row: only asked when a mod that needs it is installed and gh is there.
  /** @param {Doctor | null} doctor @param {SetupLocal | null} local @returns {Promise<boolean | null>} */
  async githubOk(doctor, local) {
    const installed = (/** @type {string} */ id) => Boolean(doctorMod(doctor, id)?.installed);
    if (!local || (!installed("pull-requests") && !installed("gh-project")) || !doctor?.tools?.gh) return null;
    try { return (await tool("gh", ["auth", "status"], { timeout: 20000 })).code === 0; } catch { return null; }
  }

  /** Whether a mod is installed (or just was). @param {string} id @returns {boolean} */
  has(id) { return Boolean(doctorMod(this.doctor, id)?.installed) || this.results[id]?.ok === true; }

  // ---------- what is left to set up ----------
  /** @returns {TodoRow[]} */
  todo() {
    /** @type {TodoRow[]} */
    const rows = [];
    const fresh = (/** @type {string} */ id) => this.fresh.has(id);
    if (this.doctor?.tools?.gh && (this.has("pull-requests") || this.has("gh-project")) && this.gh !== null) {
      rows.push(this.gh
        ? { id: "gh", icon: "key-round", done: true, title: t("row.githubConnected"), text: t("row.githubConnectedText") }
        : { id: "gh", icon: "key-round", title: t("row.connectGithub"), text: t("row.connectGithubText"), action: t("row.connect"), primary: t("row.connectGithub"),
          isNew: fresh("pull-requests") || fresh("gh-project"), cmd: ["terminal.open", { argv: GH_LOGIN, place: "down", name: "GitHub" }] });
    }
    if (this.has("calendar-day")) {
      const open = /** @type {TodoRow["cmd"]} */ (["calendar-day.setup"]);
      rows.push(this.calendars
        ? { id: "calendars", icon: "calendar", done: true, title: t("row.calendarsActive", { n: this.calendars }), text: t("row.calendarsActiveText"), action: t("row.change"), cmd: open }
        : { id: "calendars", icon: "calendar", title: t("row.chooseCalendars"), text: t("row.chooseCalendarsText"), action: t("row.choose"), primary: t("row.chooseCalendars"), isNew: fresh("calendar-day"), cmd: open });
    }
    const os = window()?.platform, info = /** @type {{ local?: { tools?: string[] } } | null} */ (shared("stats.info"))?.local;
    const missingTools = info ? (SENSOR_TOOLS[os] ?? []).filter((x) => !info.tools?.includes(x)) : [];
    if (this.has("stats-panel") && missingTools.length) {
      const open = /** @type {TodoRow["cmd"]} */ (["stats-panel.sensors"]);
      rows.push(/** @type {{ local?: string } | null} */ (shared("stats.sensors"))?.local === "never"
        ? { id: "sensors", icon: "cpu", optional: true, quiet: true, title: t("row.sensorsSkipped"), text: t("row.sensorsSkippedText"), action: t("row.install"), cmd: open }
        : { id: "sensors", icon: "cpu", optional: true, title: t("row.installSensors"), text: t("row.installSensorsText"), action: t("row.install"), cmd: open });
    }
    for (const [machine, c] of Object.entries(/** @type {Record<string, AgentChoice | null> | null} */ (shared("herd.machines")) ?? {})) {
      if (c?.later) rows.push({ id: `machine-${machine}`, icon: "server", title: t("remote.laterRow", { machine }), text: t("remote.laterRowText"), action: t("row.choose"), primary: t("row.choose"), go: (cx) => this.openRemote(machine, cx) });
    }
    // Revive, when installed: one thing to do while its setup is incomplete (its section has Install).
    const rv = this.reviveState();
    if (rv.todo) rows.push({ id: "revive", icon: SECTIONS.revive, title: t("row.revive"), text: rv.line, action: t("rv.complete"), go: (cx) => this.openSection("revive", cx) });
    // A row's command runs in the app, once this window is closed.
    for (const r of rows) if (r.cmd) {
      r.off = !reachable(r.cmd[0]);
      r.go = (cx) => this.flushThen(cx, () => { closeDialog(); run(...r.cmd); });
    }
    return rows;
  }

  /** @param {Section} section @param {Context} cx @returns {void} */
  openSection(section, cx) {
    if (this.section === "mods" && section !== "mods" && !this.busy) this.queue = [];
    this.section = section; this.wpError = null;
    if (section === "revive") { this.rvError = null; this.rvNote = null; this.loadRevive(cx); }
    if (section === "browsers") { this.br.drop = null; this.loadBrowsers(cx); }
    if (section === "claude") { this.br.drop = null; this.loadClaude(cx, this.ca.machine); }
    cx.notify();
  }

  // The preview: the section's width (the window less the sidebar and the padding), at most PREVIEW_MAX so the section
  // fits without scrolling, in the previews' shape.
  /** @returns {number} */
  previewW() { return Math.min(this.winW() - this.sidebarW() - 40, PREVIEW_MAX); }

  /** @param {string} [error] @returns {import("./revive.js").ReviveError} */
  notSaved(error) { return { title: t("rv.notSaved"), text: t("rv.notSavedText"), detail: error }; }

  /** @param {string} machine @param {Context} cx @returns {void} */
  openRemote(machine, cx) { this.flushThen(cx, () => openDialog(640, 480, { remote: machine, width: 640 })); }

  // Whether something is left to do here, for the rail's button (islands-workspace-chrome adds the mods to decide).
  /** @returns {void} */
  publishTodo() {
    if (!this.ready || this.remote) return;
    const todo = this.todo().some((r) => !r.done && !r.quiet && !r.optional) || (!this.chosen() && this.agentLists().installed.length > 0);
    if (shared("herd.todo") !== todo) setShared("herd.todo", todo);
  }

  /** @param {string} l @param {Context} cx @returns {void} */
  setLang(l, cx) {
    if (lang() === l) return;
    setShared("i18n.lang", l);
    if (this.local?.answers) cx.spawn(() => editSetup((s) => { s.lang = l; }));
  }

  // Back to the config from before the setup: asked once more, then configure.py --uninstall runs detached
  // (it moves this very mod away) and restarts Herdr.
  /** @returns {Element} */
  uninstallRow() {
    const { button, message } = this.ui, th = theme();
    if (this.uninstalling) return h_flex().gap(8).items_center().child(button("vh-uninstall", t("base.uninstalling"), () => {}, { kind: "danger", sm: true, busy: true }));
    if (!this.uninstallAsk) return h_flex().gap(10).items_center()
      .when(Boolean(this.uninstallError), (el) => el.child(this.ui.sub(this.uninstallError, th.ansi1).flex_1().min_w(0).whitespace_normal()))
      .child(button("vh-uninstall", t("base.uninstall"), (cx) => { this.uninstallAsk = true; cx.notify(); }, { kind: "danger", sm: true, icon: "undo-2", off: Boolean(this.busy), why: t("mods.busyWhy") }));
    return v_flex().gap(8)
      .child(message(th.ansi1, "warning", t("base.uninstallTitle"), t("base.uninstallText")))
      .child(h_flex().gap(8).justify_end()
        .child(button("vh-uninstall-cancel", t("base.cancel"), (cx) => { this.uninstallAsk = false; cx.notify(); }, { sm: true }))
        .child(button("vh-uninstall-go", t("base.uninstallGo"), (cx) => {
          this.uninstalling = true; this.uninstallAsk = false; cx.notify();
          cx.spawn(async (cx) => {
            const r = await this.setupRun(["--uninstall", "--restart", "--detach"]).catch(failure);
            if (r.code !== 0) { this.uninstalling = false; this.uninstallError = lastLine(r); cx.notify(); }
          });
        }, { kind: "danger", sm: true, icon: "undo-2" })));
  }

  // ---------- render ----------
  /** @returns {Element} */
  render() {
    const th = /** @type {Theme} */ (theme());
    this.ui = this.kit(th);
    if (this.remote) return this.renderRemote(th);
    // herdr-app check draws only what render returns: every section goes along.
    if (checking()) return div().children(/** @type {Section[]} */ (Object.keys(SECTIONS)).map((s) => this.renderSection(th, s)));
    return this.renderSection(th, this.section);
  }

  // The width this dialog was opened at (props.width, given by its openers), else the full one.
  /** @returns {number} */
  winW() { return props()?.width ?? HERD_W; }

  /** @returns {number} */
  sidebarW() { return this.winW() < NARROW_W ? SIDEBAR_NARROW : SIDEBAR_W; }

  // The design system's pieces, for this render: the shared kit (dialog.js) and this window's own header and frame.
  /** @param {Theme} th @returns {UI} */
  kit(th) {
    const k = dialogKit(th, { close: (cx) => this.dismiss(cx), esc: t("footer.esc"), toClose: t("footer.toClose"), closeTip: t("window.close") });
    const { MONO: mono, icon } = k;
    /** @type {Record<string, Color>} */
    const TONE = { success: th.ansi2, failed: th.ansi1, warning: th.ansi3, working: th.working, refreshing: th.working, refresh: th.accent, queued: th.dim, none: th.dim, info: th.accent };
    /** @type {HerdKit["miniTile"]} */
    const miniTile = (child, size = 22, bg) => div().size(size).flex_none().flex().items_center().justify_center().rounded(5).bg(bg ?? `${th.foreground}0d`).border_1().border_color(`${th.foreground}1f`).child(child);
    /** @type {HerdKit["agentIcon"]} */
    const agentIcon = (a, size = 22) => miniTile(a.icon ? (a.tint ? svg(a.icon).size(Math.round(size * 0.6)).text_color(/** @type {Color} */ (a.color) ?? th.foreground) : image(a.icon).size(Math.round(size * 0.6))) : div(), size, /** @type {Color} */ (a.tile));
    const langSwitch = () => h_flex().flex_none().gap(6).items_center()
      .child(div().id("vh-lang-icon").tooltip(t("window.language")).child(icon("languages", 13, th.dim)))
      .child(h_flex().gap(2).p(2).rounded(7).bg(`${th.foreground}0d`).children(["fr", "en"].map((l) => {
        const on = lang() === l;
        return div().id(`vh-lang-${l}`).px(6).py(1).rounded(5).text_size(11).font_semibold().font_family(mono)
          .when(on, (el) => el.bg(`${th.accent}33`).text_color(th.foreground))
          .when(!on, (el) => el.text_color(th.dim).cursor_pointer().hover((st) => st.text_color(th.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.setLang(l, cx)))
          .child(l.toUpperCase());
      })));
    // A section's header (title given) has no tile and no language switch: the sidebar holds them.
    /** @type {HerdKit["head"]} */
    const head = (tileIcon, state, tone, right, stateMark, title) => k.head({ title: title ?? HERD, state, tone, stateMark, tile: title ? null : tileIcon, right: [...right, title ? null : langSwitch()] });
    /** @type {HerdKit["frame"]} */
    const frame = (header, body, foot, side) => k.frame("volchan-herd", { header, body, foot, side, fixed: true })
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        cx.stop_propagation();
        // Esc in a text area leaves it (the text stays), an open list or folder explorer closes; the next one closes the window.
        if (this.rvTyping) { this.rvAreas[this.rvTyping].blur(); this.rvTyping = null; this.keys.focus(); cx.notify(); return; }
        if (this.br?.drop) { this.br.drop = null; cx.notify(); return; }
        if (this.ca?.typing) { this.keys.focus(); this.ca.typing = null; cx.notify(); return; }
        if (this.br?.typing) { (this.br.typing === "try" ? this.brTry : this.brFolder).blur(); this.br.typing = null; this.keys.focus(); cx.notify(); return; }
        const fx = this.fxOwner();
        if (fx) { fx.fx = null; this.keys.focus(); cx.notify(); return; }
        this.dismiss(cx);
      });
    return { ...k, mono, lbl: k.label, sec: k.section, TONE, miniTile, agentIcon, langSwitch, head, frame };
  }

  /** @param {Context} cx @returns {void} */
  dismiss(cx) { this.flushThen(cx, () => closeDialog()); }

  // However it closes (Esc, a click beside it, a button): the remote dialog closed without a choice puts it off (the
  // main window lists it under "À configurer"); a Revive message still being typed is saved.
  /** @returns {Promise<void>} */
  async close() {
    if (this.remote && !this.chosen()) setShared("herd.machines", { .../** @type {Record<string, AgentChoice> | null} */ (shared("herd.machines") ?? {}), [this.remote]: { later: true } });
    if (this.rvPending?.pre || this.rvPending?.post || this.rvQueued) await this.rvQueue(() => this.rvWrite()).catch(() => /** @type {null} */ (null));
    unmarkDialog();
  }

  // A Revive message typed less than REVIVE_SAVE_MS ago (or still being saved) is saved before the window goes;
  // a failed save keeps the window open on the Revive page with the error.
  /** @param {Context} cx @param {() => void} done @returns {void} */
  flushThen(cx, done) {
    if (!this.rvPending.pre && !this.rvPending.post && !this.rvQueued) { done(); return; }
    cx.spawn(async (cx) => {
      const r = await this.rvQueue(() => this.rvWrite());
      if (r.ok) { done(); return; }
      this.rvError = this.notSaved(r.error); this.section = "revive";
      cx.notify();
    });
  }

  /** @param {string} id @returns {string} */
  agentName(id) { return this.defs[id]?.name ?? id; }

  /** @param {KnownAgent[]} installed @returns {string} */
  foundText(installed) { return installed.length > 1 ? t("agents.found", { n: installed.length }) : t("agents.foundOne", { agent: installed[0].name }); }

  /** @param {TodoRow} r @returns {Element} */
  todoRow(r) {
    const th = /** @type {Theme} */ (theme()), { tile, sub, button, mark, chip } = this.ui;
    return h_flex().id(`vh-todo-${r.id}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10)
      .bg(r.done || r.quiet ? `${th.foreground}00` : `${th.foreground}0d`).border_1().border_color(r.done ? `${th.foreground}14` : r.optional ? `${th.foreground}24` : `${th.accent}55`)
      .child((r.done ? div().w(28).flex().justify_center().child(mark("success", 16)) : tile(r.icon, 28, r.quiet ? th.dim : th.accent)))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(8).items_center().child(div().text_size(13).font_semibold().child(r.title))
          .when(Boolean(r.isNew), (el) => el.child(chip(t("row.new"), th.accent, `${th.accent}33`)))
          .when(Boolean(r.optional && !r.quiet), (el) => el.child(chip(t("row.optional"), th.muted, `${th.foreground}0d`))))
        .child(sub(r.text).whitespace_normal()))
      .when(Boolean(r.action), (el) => el.child(button(`vh-go-${r.id}`, r.action, (cx) => r.go(cx), { kind: r.done || r.optional ? undefined : "soft", sm: true, off: r.off, why: t("mods.settingsHidden") })));
  }

  // What every section reads, once per render: the to-do list, the mods, the marks of the sidebar.
  /** @returns {Model} */
  model() {
    const ready = this.ready, source = this.local?.role === "source";
    const { installed } = this.agentLists(), chosen = this.chosen();
    const todo = ready ? this.todo() : [];
    const agentsTodo = ready && this.known !== null && installed.length > 0 && !chosen;
    const noAgent = ready && this.known !== null && !installed.length && !chosen;
    const all = ready ? this.mods() : [];
    const out = all.filter((m) => !m.installed), inMods = all.filter((m) => m.installed);
    const toAdd = out.filter((m) => m.choice === "add" && !m.missing.length);
    const undecided = all.filter((m) => m.pending).length;
    const failed = this.queue.find((id) => this.results[id] && !this.results[id].ok);
    const allIn = !this.busy && this.queue.length > 0 && this.queue.every((id) => this.results[id]?.ok);
    const conn = todo.filter((r) => CONNECTIONS.includes(r.id)), connTodo = conn.filter((r) => !r.done && !r.optional && !r.quiet);
    const later = todo.filter((r) => r.id.startsWith("machine-"));
    const machines = Object.entries(/** @type {Record<string, AgentChoice | null> | null} */ (shared("herd.machines")) ?? {}).filter(([, c]) => !c?.later);
    const rv = this.reviveState();

    // Overview's to-do list: the agents to choose, the settings left, the mods to decide, each leading to its section.
    /** @type {TodoRow[]} */
    const rows = [];
    if (agentsTodo) {
      rows.push({ id: "agents", icon: "bot", title: t(`ov.agents.${machineWord()}`), action: t("row.choose"), go: (cx) => this.openSection("agents", cx),
        text: this.foundText(installed) });
    }
    rows.push(...todo.filter((r) => !r.done && !r.quiet));
    if (undecided) rows.push({ id: "mods", icon: "package", title: t("ov.mods", { n: undecided }), text: t("ov.modsText"), action: t("ov.seeMods"), go: (cx) => this.openSection("mods", cx) });
    const open = rows.filter((r) => !r.optional);

    /** @type {Model["marks"]} */
    const marks = {
      overview: open.length ? { count: open.length } : null,
      agents: agentsTodo ? { dot: true } : noAgent ? { state: "warning" } : chosen ? { state: "success" } : null,
      connections: connTodo.length ? { dot: true } : conn.some((r) => r.done) ? { state: "success" } : null,
      revive: rv.todo ? { state: "warning" } : rv.failed ? { state: "failed" } : rv.s ? { state: "success" } : null,
      mods: this.busy ? { state: "working" } : failed ? { state: "failed" } : undecided ? { count: undecided } : null,
      machines: later.length ? { dot: true } : null,
      browsers: this.brMark?.() ?? null,
      claude: this.caMark?.() ?? null,
    };
    const shown = /** @type {Section[]} */ (Object.keys(SECTIONS)).filter((s) => (s !== "revive" || this.rv?.version != null || this.section === "revive") && (s !== "backup" || Boolean(this.local?.backup)));
    return { ready, source, installed, chosen, agentsTodo, noAgent, all, out, inMods, toAdd, undecided, failed, allIn, conn, connTodo, later, machines, rv, rows, open, marks, shown };
  }

  /** @param {Theme} th @param {Section} section @returns {Element} */
  renderSection(th, section) {
    const m = this.model();
    if (!m.shown.includes(section)) section = "overview";
    const { head, footer, frame, sub } = this.ui;
    /** @type {Record<Section, (this: VolchanHerd, th: Theme, m: Model) => SectionView>} */
    const VIEWS = { overview: this.overviewView, agents: this.agentsView, connections: this.connectionsView, browsers: this.browsersView, claude: this.claudeView, appearance: this.appearanceView, revive: this.reviveView,
      mods: this.modsView, machines: this.machinesView, backup: this.backupView };
    // Sections fed by the setup's state wait for it; the wallpaper and Revive have their own.
    const waits = !m.ready && !["appearance", "revive", "browsers", "claude"].includes(section);
    const v = /** @type {SectionView} */ (waits ? { state: t("state.checking"), tone: th.dim, body: [sub(t("state.checking"))] } : VIEWS[section].call(this, th, m));
    const header = head(null, v.state, v.tone, [v.right], v.mark, t(`nav.${section}`));
    return frame(header, v.body, footer(...(v.actions ?? [])), this.sidebar(th, m, section));
  }

  // The sections, each with its state: a count or a dot (to do), a state mark; the install, followed from any section.
  /** @param {Theme} th @param {Model} m @param {Section} section @returns {Element} */
  sidebar(th, m, section) {
    const { icon, mono, mark, tile, TONE, langSwitch, iconButton } = this.ui, narrow = this.winW() < NARROW_W;
    const other = lang() === "fr" ? "en" : "fr";
    const end = (/** @type {Section} */ k) => {
      const s = m.marks[k];
      if (s?.count) return div().flex_none().min_w(18).h(18).px(5).rounded_full().flex().items_center().justify_center().bg(th.accent)
        .font_family(mono).text_size(10.5).font_semibold().text_color(th.accent_foreground ?? th.background).child(String(s.count));
      if (s?.dot) return div().flex_none().size(7).rounded_full().bg(th.accent);
      return s?.state ? mark(s.state, 12) : null;
    };
    const item = (/** @type {Section} */ k) => {
      const on = section === k, label = t(`nav.${k}`), s = m.marks[k];
      return h_flex().id(`vh-nav-${k}`).relative().flex_none().h(34).gap(10).items_center().rounded(8).text_size(12.5)
        .when(narrow, (el) => el.justify_center().tooltip(label)).when(!narrow, (el) => el.px(10))
        .when(on, (el) => el.bg(`${th.accent}1f`).text_color(th.foreground).font_semibold())
        .when(!on, (el) => el.text_color(th.muted).cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`).text_color(th.foreground)).on_click((_e, cx) => this.openSection(k, cx)))
        .child(icon(SECTIONS[k], 15, on ? th.accent : th.dim))
        .when(!narrow, (el) => el.child(div().flex_1().min_w(0).truncate().child(label)).children([end(k)].filter(Boolean)))
        .when(narrow && Boolean(s), (el) => el.child(div().absolute().top(6).right(6).size(6).rounded_full().bg(s.state ? TONE[s.state] : th.accent)));
    };
    const version = this.local?.version;
    const brand = h_flex().flex_none().gap(10).items_center().pb(16).when(!narrow, (el) => el.px(4)).when(narrow, (el) => el.justify_center())
      .child(tile("package-check", 32, th.accent))
      .when(!narrow, (el) => el.child(v_flex().min_w(0).child(div().text_size(14).font_bold().truncate().child(HERD))
        .when(Boolean(version), (e2) => e2.child(div().font_family(mono).text_size(10.5).text_color(th.dim).truncate().child(version)))));
    return v_flex().id("vh-sidebar").flex_none().w(narrow ? SIDEBAR_NARROW : SIDEBAR_W).h_full().gap(2).pt(18).pb(14).px(12).when(narrow, (el) => el.px(8))
      .border_r(1).border_color(`${th.foreground}14`).bg(`${th.foreground}0d`)
      .child(brand)
      .children(m.shown.map(item))
      .child(div().flex_1())
      .children([this.followPanel(th, m, narrow)].filter(Boolean))
      .when(!narrow, (el) => el.child(div().pt(8).px(4).child(langSwitch())))
      .when(narrow, (el) => el.child(h_flex().pt(8).justify_center()
        .child(iconButton("vh-lang", icon("languages", 15, th.dim), t("window.languageSwitch"), (cx) => this.setLang(other, cx)))));
  }

  // The install under way (then done or failed), from any section: a click leads to Mods.
  /** The install under way, done or failed; null without one. @param {Theme} th @param {Model} m @param {boolean} narrow @returns {Element | null} */
  followPanel(th, m, narrow) {
    if (!this.queue.length) return null;
    const { mark, sub } = this.ui;
    /** @type {StateMark} */
    let state = "working";
    let tone = th.working, title, line = null;
    if (this.busy) {
      // One counter, the footer's: here only the step and the mod handled.
      title = t("progress.installing");
      if (this.step === "install") line = t("progress.copying");
      else line = this.current ? m.all.find((x) => x.id === this.current)?.label ?? this.current : t("progress.preparing");
    } else if (m.allIn) { state = "success"; tone = th.ansi2; title = t("state.installed", { n: this.queue.length }); }
    else if (m.failed) { state = "failed"; tone = th.ansi1; title = t("follow.failed"); line = m.all.find((x) => x.id === m.failed)?.label ?? m.failed; }
    else return null;
    const panel = v_flex().id("vh-follow").flex_none().gap(2).rounded(8).bg(`${tone}14`).border_1().border_color(`${tone}40`).tooltip(t("follow.show"))
      .when(this.section !== "mods", (el) => el.cursor_pointer().on_click((_e, cx) => this.openSection("mods", cx)));
    if (narrow) return panel.h(30).items_center().justify_center().child(mark(state, 12));
    return panel.px(8).py(7)
      .child(h_flex().gap(6).items_center().child(mark(state, 12)).child(div().min_w(0).truncate().text_size(11.5).font_semibold().text_color(tone).child(title)))
      .when(Boolean(line), (el) => el.child(sub(line).text_size(11).pl(18).truncate()));
  }

  // The install's state for a header (Overview, Mods): under way, all installed, failed; null without one.
  /** @param {Theme} th @param {Model} m @returns {HeadState | null} */
  runState(th, m) {
    if (this.busy) return { state: t("state.installing", { n: this.queue.length }), tone: th.working, mark: "working" };
    if (m.allIn) return { state: t("state.installed", { n: this.queue.length }), tone: th.ansi2, mark: "success" };
    if (m.failed) return { state: t("state.failed", { mod: m.all.find((x) => x.id === m.failed)?.label ?? m.failed }), tone: th.ansi1, mark: "failed" };
    return null;
  }

  /** @param {Theme} th @param {Model} m @returns {SectionView} */
  overviewView(th, m) {
    const { sec, sub, button, mark, icon } = this.ui;
    /** @returns {HeadState} */
    const idle = () => {
      if (m.noAgent) return { state: t("state.noAgent"), tone: th.ansi3 };
      if (m.open.length) return { state: t("state.toDo", { n: m.open.length }), tone: th.accent };
      if (m.toAdd.length && !m.source) return { state: t("state.chooseMods"), tone: th.accent };
      return { state: t("state.done"), tone: th.ansi2, mark: "success" };
    };
    const head = this.runState(th, m) ?? idle();

    // What is in place: one line per section, a section with something left to do is in the list above.
    const summary = this.summaries(m);
    const lines = m.shown.filter((k) => k !== "overview" && summary[k] && !m.marks[k]?.dot && !m.marks[k]?.count && m.marks[k]?.state !== "warning");
    const list = v_flex().flex_none().rounded(10).border_1().border_color(`${th.foreground}24`).bg(`${th.foreground}0d`).children(lines.map((k, i) =>
      h_flex().id(`vh-ov-${k}`).h(38).px(12).gap(10).items_center().when(i > 0, (el) => el.border_t(1).border_color(`${th.foreground}14`))
        .cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => this.openSection(k, cx))
        .child(icon(SECTIONS[k], 14, th.dim))
        .child(div().flex_none().w(150).truncate().text_size(12.5).child(t(`nav.${k}`)))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(th.muted).child(summary[k]).tooltip(summary[k]))
        .child(icon("chevron-right", 14, th.dim))));
    const body = m.rows.length ? [sec(t("ov.todo"), m.rows.map((r) => this.todoRow(r))), lines.length ? sec(t("ov.inPlace"), list) : null, sub(t("ov.hint"))] : [
      h_flex().flex_none().gap(12).items_center().px(12).py(12).rounded(10).border_1().border_color(`${th.ansi2}40`).bg(`${th.ansi2}14`)
        .child(mark("success", 20))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(t("ov.allDone"))).child(sub(t("ov.allDoneText")).whitespace_normal())),
      sec(t("ov.settings"), list),
    ];
    return { ...head, body };
  }

  // One line of words per section, for Overview's list.
  /** @param {Model} m @returns {Partial<Record<Section, string | null>>} */
  summaries(m) {
    const c = wallpaper(), never = m.out.filter((x) => x.choice === "never").length;
    const conn = m.conn.filter((r) => r.done || r.quiet).map((r) => r.title).join(". ");
    return {
      agents: m.chosen?.agents?.length ? this.agentNames(m.chosen) : m.noAgent ? t("st.noAgent") : null,
      connections: conn || (m.conn.length ? null : t("conn.none")),
      browsers: this.brSummary?.() ?? null,
      claude: this.caSummary?.() ?? null,
      appearance: t("sum.appearance", { wallpaper: c ? t(`row.wallpaperFit.${c.fit === "contain" ? "contain" : "cover"}`) : t("row.wallpaperTheme"), n: /** @type {number} */ (this.opacity.value()) }),
      revive: m.rv.s ? m.rv.line : null,
      mods: m.all.length ? [t("sum.mods", { n: m.inMods.length }), never ? t("sum.never", { n: never }) : null].filter(Boolean).join(", ") : null,
      machines: m.machines.length ? m.machines.map(([k, v]) => t("sum.machine", { machine: k, agents: v?.agents?.length ? this.agentNames(v) : t("sum.noAgent") })).join(" · ") : t("machines.none"),
      backup: t("sum.backup"),
    };
  }

  /** @param {Theme} th @param {Model} m @returns {SectionView} */
  connectionsView(th, m) {
    const { sub } = this.ui;
    let state = t("conn.none"), tone = th.dim;
    /** @type {StateMark | null} */
    let mark = null;
    if (m.connTodo.length) { state = t("conn.toDo", { n: m.connTodo.length }); tone = th.accent; }
    else if (m.conn.some((r) => r.done)) { state = t("st.applied"); tone = th.ansi2; mark = "success"; }
    return { state, tone, mark, body: m.conn.length ? m.conn.map((r) => this.todoRow(r)) : [sub(t("conn.empty")).whitespace_normal()] };
  }

  /** @param {Theme} th @param {Model} m @returns {SectionView} */
  machinesView(th, m) {
    const { sub, button, tile } = this.ui;
    const machineRow = (/** @type {[string, AgentChoice | null]} */ [k, c]) => h_flex().id(`vh-machine-${k}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10).border_1().border_color(`${th.foreground}14`)
      .child(tile("server", 28, th.dim))
      .child(v_flex().flex_1().min_w(0).gap(1).child(div().font_family(this.ui.mono).text_size(12.5).font_semibold().child(k))
        .child(sub(c?.agents?.length ? t("remote.machineDone", { agents: this.agentNames(c) }) : t("remote.machineNone"))))
      .child(button(`vh-machine-go-${k}`, c?.agents?.length ? t("agents.change") : t("agents.checkAgain"), (cx) => this.openRemote(k, cx), { sm: true }));
    let state = t("machines.none"), tone = th.dim;
    if (m.later.length) { state = t("machines.toChoose", { n: m.later.length }); tone = th.accent; }
    else if (m.machines.length) { state = t("machines.count", { n: m.machines.length }); tone = th.muted; }
    const body = [...m.later.map((r) => this.todoRow(r)), ...m.machines.map(machineRow), sub(t("machines.hint")).whitespace_normal()];
    return { state, tone, body };
  }

  /** @param {Theme} th @returns {SectionView} */
  backupView(th) {
    const { sub, button } = this.ui;
    const body = [
      h_flex().flex_none().gap(12).items_center()
        .child(v_flex().flex_1().min_w(0).gap(2).child(div().font_family(this.ui.mono).text_size(12).truncate().child(this.local.backup.replace(/^\/(Users|home)\/[^/]+/, "~"))).child(sub(t("base.backupText")).whitespace_normal()))
        .child(button("vh-backup-open", t("base.openFolder"), (cx) => cx.spawn(async () => {
          const os = window()?.platform;
          await exec(os === "macos" ? "open" : os === "windows" ? "explorer" : "xdg-open", [this.local.backup]).catch(() => /** @type {null} */ (null));
        }), { sm: true, icon: "folder-open" })),
      this.uninstallRow(),
    ];
    return { state: t("sum.backup"), tone: th.ansi2, mark: "success", body };
  }

}

Object.assign(VolchanHerd.prototype, wallpaperView, reviveView, agentsView, modsView, browsersView, claudeView, foldersView);
