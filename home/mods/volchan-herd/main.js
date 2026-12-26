import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { exec, theme, props, appHome, checking, run, window, shared, setShared, knownAgents, machines } from "herdr";
import { t, loadStrings, lang } from "./i18n.js";
import { dialogKit, closeDialog, markDialog, unmarkDialog } from "./dialog.js";
import { HERD, tool, py, readJson, lastLine, readSetup, readDoctor, doctorMod, windows } from "./setup.js";
import { runFile, KNOWN, STATUS, GH_LOGIN, reachable, SECTIONS, SIDEBAR, pageOf, CONNECTIONS, HERD_W, SIDEBAR_W, SIDEBAR_NARROW, NARROW_W, SENSOR_TOOLS, machineWord, machineAgents, failure, editSetup, claudeHere, findBackup, follows } from "./herd.js";
import { PREVIEW_MAX } from "./wallpaper.js";

import wallpaperView from "./wallpaper.js";
import reviveView from "./revive.js";
import agentsView from "./agents.js";
import modsView from "./mods.js";
import browsersView from "./browsers.js";
import claudeView from "./claude.js";
import rulesView from "./rules.js";
import updatesView from "./updates.js";
import foldersView from "./folders.js";
import welcomeView, { WELCOME_W } from "./welcome.js";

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
 * @property {number} undecided the new mods (offered by a version, never shown)
 * @property {string | undefined} failed the first mod whose install failed
 * @property {boolean} allIn
 * @property {TodoRow[]} conn
 * @property {TodoRow[]} connTodo
 * @property {string[]} machines the remote machines Herdr knows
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
 * @property {(header: Element, body: (Element | null)[], foot: Element, side?: Element | null, width?: number) => Element} frame a width: content-sized, no sidebar (the welcome)
 */
/** @typedef {Omit<ReturnType<typeof dialogKit>, "head" | "frame"> & HerdKit} UI */

/**
 * The window's own fields (init), beside the sections' (their *State typedefs).
 * @typedef {object} HerdState
 * @property {import("gpui-kit").FocusHandle} keys
 * @property {import("gpui-kit").FocusHandle} fxKeys the folder explorer shown (folders.js)
 * @property {import("gpui-base").ScrollHandle} fxScroll its list
 * @property {Record<string, KnownAgent[] | null>} machineFound each remote machine's agents, as Machines last checked them (null: no answer)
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
/** @typedef {typeof wallpaperView & import("./wallpaper.js").WallpaperState & typeof reviveView & import("./revive.js").ReviveState & typeof agentsView & typeof modsView & import("./mods.js").ModsState & typeof browsersView & import("./browsers.js").BrowsersState & typeof claudeView & import("./claude.js").ClaudeState & typeof rulesView & import("./rules.js").RulesState & typeof updatesView & import("./updates.js").UpdatesState & typeof foldersView & typeof welcomeView & import("./welcome.js").WelcomeState & HerdState} Mixins */

// The base's type carries the mixed-in methods and fields; at run time it is View itself.
const MixedView = /** @type {abstract new (props?: import("gpui-shell").Props) => View & Mixins} */ (View);

// The window of the shared setup, in seven sections along a sidebar, by intent: Overview (what is left to do, then the
// setup's health), Mods (install, set, remove), Agents, Rules by folder (browser and Claude account), Appearance
// (wallpaper, islands opacity), Updates, General (language, machines, setup folder, backup, uninstall). Revive is a page
// opened from its Mods row. Opened from the rail (marked while something is left to do). props.page opens it on a
// section (older names map to the new ones, PAGE_ALIAS); "welcome" is the one-screen welcome (welcome.js) the rail opens
// once after a first install. props.follow ({ mods, at }) follows a run the welcome started.
export default class VolchanHerd extends MixedView {
  /** @param {import("gpui-shell").Props} _p @param {import("gpui-kit").AsyncContext} cx @returns {void} */
  init(_p, cx) {
    this.keys = cx.focus_handle(); this.fxKeys = cx.focus_handle(); this.fxScroll = ScrollHandle.new();
    if (!checking()) { cx.spawn(async (cx) => { await loadStrings(); cx.notify(); }); this.keys.focus(); markDialog(); }
    this.section = pageOf(props()?.page);
    this.welcome = props()?.page === "welcome";
    this.local = null; this.catalogue = []; this.defs = {}; this.origins = {}; this.doctor = null; this.calendars = null; this.gh = null;
    this.known = /** @type {Record<string, KnownAgent[]> | null} */ (shared(KNOWN))?.[""] ?? null; this.agentsChecking = true; this.machineFound = {};
    this.accounts = null;
    this.pick = null; this.main = null; this.expanded = false; this.editing = false; this.applying = false; this.applyError = null;
    this.choice = {}; this.queue = []; this.results = {}; this.fresh = new Set(); this.busy = null;
    this.rvPending = {};
    this.initWallpaper(); this.initRevive(); this.initBrowsers(); this.initClaude(); this.initRules(); this.initUpdates(); this.initWelcome(cx);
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
    // The folder itself, empty or not: a first install into an empty home leaves an empty backup.
    const isDir = async (/** @type {string} */ path) => (await tool(windows() ? "python" : "python3", ["-c", "import os,sys;sys.exit(not os.path.isdir(sys.argv[1]))", path]).catch(failure)).code === 0;
    const backup = answers ? await findBackup(home, isDir) : null;
    return { local: { ...base, backup }, catalogue, defs: defs?.agents ?? {}, origins: upstream?.mods ?? {}, calendars: cal?.sources?.length ?? 0 };
  }

  /** @param {SetupLocal | null} [local] @returns {Promise<Doctor | null>} */
  readDoctor(local = this.local) { return readDoctor(local?.clone); }

  /** configure.py with these arguments, on this machine's home. @param {string[]} args @returns {Promise<import("herdr").ExecResult>} */
  setupRun(args) { return py(`${this.local.clone}/setup/configure.py`, [...args, "--home", appHome()], 600000); }

  /** @param {import("gpui-kit").AsyncContext} cx @returns {void} */
  start(cx) {
    this.loadRevive(cx);
    if (this.section === "rules") this.loadBrowsers(cx); else this.readBrowsers(cx);
    this.loadClaude(cx, null); if (this.ca.machine) this.loadClaude(cx, this.ca.machine);
    if (this.section === "general" || this.section === "rules") this.checkMachines(cx);
    cx.spawn(async (cx) => {
      const d = await this.readLocal();
      // The last statuses (agents, mods, GitHub) stay in memory: the window shows them at once, whole, and
      // only redraws if the fresh check finds something different. The first open waits for the check (up to 4 s).
      const cached = /** @type {Record<string, HerdStatus> | null} */ (shared(STATUS))?.[""];
      const agents = this.fetchAgents();
      const rest = this.readDoctor(d.local).then(async (doctor) => /** @type {DoctorStatus} */ ([doctor, await this.githubOk(doctor, d.local)]));
      const all = /** @type {Promise<HerdStatus>} */ (Promise.all([agents, rest]));
      const first = cached ?? await Promise.race([all, cx.sleep(4000).then(() => /** @type {null} */ (null))]);
      Object.assign(this, d);
      if (first) this.settle(first);
      // A run started before a reload (or one whose end nobody saw yet): shown again, followed to its end.
      const run = /** @type {SetupRun | null} */ (await readJson(runFile()));
      if (run && (run.state === "running" || !run.seen)) {
        this.follow(run, cx);
        if (!props()?.page) this.section = "mods";
        if (this.run.state !== "running") this.finish(cx);
      }
      // The welcome's run: followed from its start, until its file says where it is (poll).
      const follow = /** @type {{ mods: string[], at: number } | undefined} */ (props()?.follow);
      if (follow && !((this.run?.started ?? 0) >= follow.at - 5)) this.follow({ mods: follow.mods, state: "running", step: "start", at: follow.at }, cx);
      this.ready = true;
      if (this.section === "updates") this.checkUpdates(cx);
      cx.notify();
      const fresh = await all;
      if (JSON.stringify(fresh) !== JSON.stringify(first)) { this.settle(fresh); cx.notify(); }
      this.remember();
    });
    // The rail's button marks what is left here; the wallpaper needs its previews.
    this.measure(cx);
    cx.timer.every(1000, (cx) => { this.publishTodo(); this.poll(cx); this.measure(cx); this.seeMods(cx); });
  }

  /** The agents Herdr finds on this machine, kept shared; null when the check failed. @returns {Promise<KnownAgent[] | null>} */
  async fetchAgents() {
    /** @type {KnownAgent[] | null} */
    let list = null;
    try { list = await knownAgents(); } catch {}
    if (list) setShared(KNOWN, { .../** @type {Record<string, KnownAgent[]> | null} */ (shared(KNOWN) ?? {}), "": list });
    return list;
  }

  // Machines asks each remote machine for its agents when it opens; the + menu's last list shows meanwhile.
  /** @param {Context} cx @returns {void} */
  checkMachines(cx) {
    for (const name of machines().map((x) => x.name).filter(Boolean)) {
      delete this.machineFound[name];
      cx.spawn(async (cx) => {
        this.machineFound[name] = await knownAgents({ on: name }).catch(() => /** @type {null} */ (null));
        cx.notify();
      });
    }
  }

  /** @returns {void} */
  remember() {
    setShared(STATUS, { .../** @type {Record<string, HerdStatus> | null} */ (shared(STATUS) ?? {}), "": [this.known, [this.doctor, this.gh]] });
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
    if (this.local?.cloneMissing) rows.push({ id: "clone", icon: "folder", title: t("row.cloneMissing"), text: this.local.answers?.source ?? "", action: t("row.cloneHow"), go: (cx) => this.openSection("general", cx) });
    const fresh = (/** @type {string} */ id) => this.fresh.has(id);
    if (this.doctor?.tools?.gh && (this.has("pull-requests") || this.has("gh-project")) && this.gh !== null) {
      rows.push(this.gh
        ? { id: "gh", icon: "key-round", done: true, title: t("row.githubConnected"), text: t("row.githubConnectedText") }
        : { id: "gh", icon: "key-round", title: t("row.connectGithub"), text: t("row.connectGithubText"), action: t("row.connect"), primary: t("row.connectGithub"),
          isNew: fresh("pull-requests") || fresh("gh-project"), cmd: ["terminal.open", { argv: GH_LOGIN, place: "down", name: "GitHub" }] });
    }
    if (this.has("calendar-day")) {
      /** @param {Context} cx */
      const open = (cx) => this.openSettings("calendar-day", cx);
      rows.push(this.calendars
        ? { id: "calendars", icon: "calendar", done: true, title: t("row.calendarsActive", { n: this.calendars }), text: t("row.calendarsActiveText"), action: t("row.change"), go: open }
        : { id: "calendars", icon: "calendar", title: t("row.chooseCalendars"), text: t("row.chooseCalendarsText"), action: t("row.choose"), primary: t("row.chooseCalendars"), isNew: fresh("calendar-day"), go: open });
    }
    const os = window()?.platform, info = /** @type {{ local?: { tools?: string[] } } | null} */ (shared("stats.info"))?.local;
    const missingTools = info ? (SENSOR_TOOLS[os] ?? []).filter((x) => !info.tools?.includes(x)) : [];
    if (this.has("stats-panel") && missingTools.length) {
      const open = /** @type {TodoRow["cmd"]} */ (["stats-panel.sensors"]);
      rows.push(/** @type {{ local?: string } | null} */ (shared("stats.sensors"))?.local === "never"
        ? { id: "sensors", icon: "cpu", optional: true, quiet: true, title: t("row.sensorsSkipped"), text: t("row.sensorsSkippedText"), action: t("row.install"), cmd: open }
        : { id: "sensors", icon: "cpu", optional: true, title: t("row.installSensors"), text: t("row.installSensorsText"), action: t("row.install"), cmd: open });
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
    if (this.section === "mods" && section !== "mods" && !this.busy) { this.queue = []; this.removing = null; this.removeAsk = null; }
    this.section = section; this.wpError = null;
    if (section === "revive") { this.rvError = null; this.rvNote = null; this.loadRevive(cx); }
    if (section === "rules") { this.br.drop = null; this.loadBrowsers(cx); this.loadClaude(cx, this.ca.machine); }
    if (section === "general" || section === "rules") this.checkMachines(cx);
    if (section === "updates") this.checkUpdates(cx);
    cx.notify();
  }

  // The preview: the section's width (the window less the sidebar and the padding), at most PREVIEW_MAX so the section
  // fits without scrolling, in the previews' shape.
  /** @returns {number} */
  previewW() { return Math.min(this.winW() - this.sidebarW() - 40, PREVIEW_MAX); }

  /** @param {string} [error] @returns {import("./revive.js").ReviveError} */
  notSaved(error) { return { title: t("rv.notSaved"), text: t("rv.notSavedText"), detail: error }; }

  // Whether something is left to do here, for the rail's button (islands-workspace-chrome adds the mods to decide).
  /** @returns {void} */
  publishTodo() {
    if (!this.ready) return;
    const todo = this.todo().some((r) => !r.done && !r.quiet && !r.optional) || (!this.chosen() && this.agentLists().installed.length > 0);
    if (shared("herd.todo") !== todo) setShared("herd.todo", todo);
  }

  /** @param {string} l @param {Context} cx @returns {void} */
  setLang(l, cx) {
    if (lang() === l) return;
    setShared("i18n.lang", l);
    if (this.local?.answers) cx.spawn(() => editSetup((s) => { s.lang = l; }));
  }

  // Back to the config from before the setup (none: Herdr's own settings): asked once more in the row, then
  // configure.py --uninstall runs detached (it moves this very mod away) and restarts Herdr.
  /** @returns {(Element | { nested: Element })[]} the row, and its confirmation under it */
  uninstallRows() {
    const { button, message, row, nested } = this.ui, th = theme(), backup = Boolean(this.local?.backup), gone = Boolean(this.local?.cloneMissing);
    const text = backup ? t("gen.uninstallText") : t("gen.uninstallNoBackup");
    const go = this.uninstalling ? button("vh-uninstall", t("base.uninstalling"), () => {}, { kind: "danger", sm: true, busy: true })
      : button("vh-uninstall", t("base.uninstall"), (cx) => { this.uninstallAsk = true; cx.notify(); },
        { kind: "danger", sm: true, icon: "undo-2", off: Boolean(this.busy) || gone || this.uninstallAsk, why: gone ? t("clone.missingTitle") : this.busy ? t("mods.busyWhy") : null });
    const main = row("vh-uninstall-row", { title: t("gen.uninstall"), desc: this.uninstallError ?? text, descColor: this.uninstallError ? th.ansi1 : th.muted, controls: [go] });
    if (!this.uninstallAsk || this.uninstalling) return [main];
    return [main, nested(v_flex().id("vh-uninstall-ask").px(12).pb(10).gap(8)
      .child(message(th.ansi1, "warning", t("base.uninstallTitle"), backup ? t("base.uninstallText") : t("gen.uninstallNoBackup")))
      .child(h_flex().gap(8).justify_end()
        .child(button("vh-uninstall-cancel", t("base.cancel"), (cx) => { this.uninstallAsk = false; cx.notify(); }, { sm: true }))
        .child(button("vh-uninstall-go", t("base.uninstallGo"), (cx) => {
          this.uninstalling = true; this.uninstallAsk = false; this.uninstallError = null; cx.notify();
          cx.spawn(async (cx) => {
            const r = await this.setupRun(["--uninstall", "--restart", "--detach"]).catch(failure);
            if (r.code !== 0) { this.uninstalling = false; this.uninstallError = lastLine(r); cx.notify(); }
          });
        }, { kind: "danger", sm: true, icon: "undo-2" }))))];
  }

  // ---------- render ----------
  /** @returns {Element} */
  render() {
    const th = /** @type {Theme} */ (theme());
    this.ui = this.kit(th);
    // herdr-app check draws only what render returns: every section goes along.
    if (checking()) return div().children([...[...SIDEBAR, /** @type {Section} */ ("revive")].map((s) => this.renderSection(th, s)), this.welcomeView(th)]);
    return this.welcome ? this.welcomeView(th) : this.renderSection(th, this.section);
  }

  // The width this dialog was opened at (props.width, given by its openers), else the full one.
  /** @returns {number} */
  winW() { return props()?.width ?? (this.welcome ? WELCOME_W : HERD_W); }

  /** @returns {number} */
  sidebarW() { return this.winW() < NARROW_W ? SIDEBAR_NARROW : SIDEBAR_W; }

  // The design system's pieces, for this render: the shared kit (dialog.js) and this window's own header and frame.
  /** @param {Theme} th @returns {UI} */
  kit(th) {
    const k = dialogKit(th, { close: (cx) => this.dismiss(cx), esc: t("footer.esc"), toClose: t("footer.toClose"), closeTip: t("window.close"), detail: t("dialog.detail") });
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
    // A section's header (title given) has no tile and no language switch: General holds it.
    /** @type {HerdKit["head"]} */
    const head = (tileIcon, state, tone, right, stateMark, title) => k.head({ title: title ?? HERD, state, tone, stateMark, tile: title ? null : tileIcon, right: [...right, title ? null : langSwitch()] });
    /** @type {HerdKit["frame"]} */
    const frame = (header, body, foot, side, width) => k.frame("volchan-herd", { header, body, foot, side, fixed: !width, width })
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

  // However it closes (Esc, a click beside it, a button): a Revive message still being typed is saved.
  /** @returns {Promise<void>} */
  async close() {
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
    const toAdd = out.filter((m) => m.checked);
    const undecided = all.filter((m) => m.pending).length;
    const failed = this.queue.find((id) => this.results[id] && !this.results[id].ok);
    const allIn = !this.busy && this.queue.length > 0 && this.queue.every((id) => this.results[id]?.ok);
    const conn = todo.filter((r) => CONNECTIONS.includes(r.id)), connTodo = conn.filter((r) => !r.done && !r.optional && !r.quiet);
    const remotes = machines().map((x) => x.name).filter(Boolean);
    const rv = this.reviveState();

    // Overview's to-do list: the agents to choose, the settings left, the mods to decide, each leading to its section.
    /** @type {TodoRow[]} */
    const rows = [];
    if (agentsTodo) {
      rows.push({ id: "agents", icon: "bot", title: t(`ov.agents.${machineWord()}`), action: t("row.choose"), go: (cx) => this.openSection("agents", cx),
        text: this.foundText(installed) });
    }
    rows.push(...todo.filter((r) => !r.done && !r.quiet));
    if (undecided) rows.push({ id: "mods", icon: "package", title: t("ov.newMods", { n: undecided }), text: t("ov.newModsText"), action: t("ov.seeMods"), go: (cx) => this.openSection("mods", cx) });
    const open = rows.filter((r) => !r.optional);

    /** @type {Model["marks"]} */
    const marks = {
      overview: open.length ? { count: open.length } : null,
      agents: agentsTodo ? { dot: true } : noAgent ? { state: "warning" } : chosen ? { state: "success" } : null,
      mods: this.busy ? { state: "working" } : failed ? { state: "failed" } : undecided ? { count: undecided } : null,
      rules: this.brMark?.() ?? this.caMark?.() ?? null,
      updates: this.upMark(),
      general: this.local?.cloneMissing ? { state: "failed" } : null,
    };
    const shown = SIDEBAR;
    return { ready, source, installed, chosen, agentsTodo, noAgent, all, out, inMods, toAdd, undecided, failed, allIn, conn, connTodo, machines: remotes, rv, rows, open, marks, shown };
  }

  /** @param {Theme} th @param {Section} section @returns {Element} */
  renderSection(th, section) {
    const m = this.model();
    if (!m.shown.includes(section) && (section !== "revive" || this.rv?.version == null)) section = "overview";
    const { head, footer, frame, sub } = this.ui;
    /** @type {Record<Section, (this: VolchanHerd, th: Theme, m: Model) => SectionView>} */
    const VIEWS = { overview: this.overviewView, mods: this.modsView, agents: this.agentsView, rules: this.rulesView, appearance: this.appearanceView, updates: this.updatesView,
      general: this.generalView, revive: this.reviveView };
    // Sections fed by the setup's state wait for it; the wallpaper, Revive and the rules have their own.
    const waits = !m.ready && !["appearance", "revive", "rules"].includes(section);
    const v = /** @type {SectionView} */ (waits ? { state: t("state.checking"), tone: th.dim, body: [sub(t("state.checking"))] } : VIEWS[section].call(this, th, m));
    const header = head(null, v.state, v.tone, [v.right], v.mark, t(`nav.${section}`));
    return frame(header, v.body, footer(...(v.actions ?? [])), this.sidebar(th, m, section));
  }

  // The sections, each with its state: a count or a dot (to do), a state mark; the install, followed from any section.
  /** @param {Theme} th @param {Model} m @param {Section} section @returns {Element} */
  sidebar(th, m, section) {
    const { icon, mono, mark, tile, TONE } = this.ui, narrow = this.winW() < NARROW_W;
    const end = (/** @type {Section} */ k) => {
      const s = m.marks[k];
      if (s?.count) return div().flex_none().min_w(18).h(18).px(5).rounded_full().flex().items_center().justify_center().bg(th.accent)
        .font_family(mono).text_size(10.5).font_semibold().text_color(th.accent_foreground ?? th.background).child(String(s.count));
      if (s?.dot) return div().flex_none().size(7).rounded_full().bg(th.accent);
      return s?.state ? mark(s.state, 12) : null;
    };
    const item = (/** @type {Section} */ k) => {
      const on = section === k || (section === "revive" && k === "mods"), label = t(`nav.${k}`), s = m.marks[k];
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
      .children([this.followPanel(th, m, narrow)].filter(Boolean));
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

  // The run's state for a header (Overview, Mods): an install or a removal under way, done, failed; null without one.
  /** @param {Theme} th @param {Model} m @returns {HeadState | null} */
  runState(th, m) {
    if (this.removing) {
      const mod = this.modLabels(this.removing);
      if (this.busy) return { state: t("progress.removing", { mod }), tone: th.working, mark: "working" };
      if (this.run?.state === "failed") return { state: t("state.removeFailed", { mod }), tone: th.ansi1, mark: "failed" };
      return { state: t("state.removed", { mod }), tone: th.ansi2, mark: "success" };
    }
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

    // Then the setup's health: four lines, each leading to its section.
    const { list } = this.ui, rows = this.healthLines(th, m).map((l) => h_flex().id(`vh-ov-${l.id}`).min_h(38).px(12).py(4).gap(10).items_center()
      .when(Boolean(l.go), (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => l.go(cx)))
      .child(icon(l.icon, 14, th.dim))
      .child(div().flex_none().w(120).truncate().text_size(12.5).font_semibold().child(l.label))
      .when(Boolean(l.mono), (el) => el.child(div().flex_none().font_family(this.ui.mono).text_size(11).text_color(th.dim).child(l.mono)))
      .child(div().id(`vh-ov-${l.id}-text`).flex_1().min_w(0).truncate().text_size(12).text_color(l.tone).tooltip(l.text).child(l.text))
      .when(Boolean(l.go), (el) => el.child(icon("chevron-right", 14, th.dim))));
    const body = [
      m.rows.length ? sec(t("ov.todo"), m.rows.map((r) => this.todoRow(r))) : h_flex().flex_none().gap(12).items_center().px(12).py(12).rounded(10).border_1().border_color(`${th.ansi2}40`).bg(`${th.ansi2}14`)
        .child(mark("success", 20))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(t("ov.allDone"))).child(sub(t("ov.allDoneText")).whitespace_normal())),
      sec(t("ov.health"), list(...rows)),
    ];
    return { ...head, body };
  }

  // Overview's health lines: the version (and an update), the agents, the connections, Revive.
  /** @param {Theme} th @param {Model} m @returns {{ id: string, icon: string, label: string, mono?: string | null, text: string, tone: Color, go: ((cx: Context) => void) | null }[]} */
  healthLines(th, m) {
    const up = /** @type {{ update?: boolean, latest?: string, role?: string, error?: string } | null} */ (shared("setup.update"));
    let upText = "", upTone = th.muted;
    if (up?.update) { upText = t("ov.updateAvailable", { version: up.latest ?? "" }); upTone = th.accent; }
    else if (up && !up.error && up.role !== "source" && !m.source) { upText = t("ov.upToDate"); upTone = th.ansi2; }
    const conn = m.conn.filter((r) => r.id !== "sensors");
    const connTodo = conn.filter((r) => !r.done);
    const connText = conn.length ? conn.map((r) => r.title).join(" · ") : t("ov.noConnection");
    const agents = m.chosen?.agents?.length ? this.agentNames(m.chosen) : m.noAgent ? t("st.noAgent") : t("st.toChoose");
    const rv = m.rv, to = (/** @type {Section} */ s) => (/** @type {Context} */ cx) => this.openSection(s, cx);
    return [
      { id: "version", icon: SECTIONS.updates, label: t("ov.version"), mono: this.local?.version ?? null, text: upText, tone: upTone, go: to("updates") },
      { id: "agents", icon: SECTIONS.agents, label: t("nav.agents"), text: agents, tone: m.noAgent ? th.ansi3 : m.agentsTodo ? th.accent : th.muted, go: to("agents") },
      { id: "connections", icon: "plug", label: t("ov.connections"), text: connText, tone: connTodo.length ? th.accent : conn.length ? th.muted : th.dim, go: (connTodo[0] ?? conn[0])?.go ?? null },
      { id: "revive", icon: SECTIONS.revive, label: t("nav.revive"), text: rv.line, tone: rv.todo ? th.ansi3 : rv.failed ? th.ansi1 : rv.absent ? th.dim : th.muted, go: to(rv.absent ? "mods" : "revive") },
    ];
  }

  // The machines where the Claude part shows (null: this one): Claude Code installed, a rules file, or asked from a space's menu.
  /** @returns {(string | null)[]} */
  claudeMachines() {
    const known = /** @type {Record<string, KnownAgent[]> | null} */ (shared(KNOWN)), page = props()?.prefill?.claude ? props()?.prefill?.machine ?? null : undefined;
    return [null, ...new Set((machines() ?? []).map((x) => x.name).filter(Boolean))].filter((m) => claudeHere({
      agents: m ? this.machineFound[m] ?? known?.[m] : this.known, raw: this.ca?.by[m ?? ""]?.raw, asked: page !== undefined && page === m }));
  }

  // A remote machine's agents in words: its row's line, and whether the list is an old one.
  /** @param {string} name @returns {{ line: string, stale: boolean }} */
  machineLine(name) {
    const cached = /** @type {Record<string, KnownAgent[]> | null} */ (shared(KNOWN))?.[name];
    const { names, stale } = machineAgents(this.machineFound[name], cached);
    let line = t("state.checking");
    if (names?.length) line = t("machines.agents", { n: names.length, agents: names.join(", ") });
    else if (names) line = t("machines.noAgent");
    else if (stale) line = t("machines.unreachable");
    return { line, stale: stale && Boolean(names) };
  }

  // General (mockup 4.6): the language, the machines (read-only), the setup folder (only when gone), the backup and the
  // way out, always there.
  /** @param {Theme} th @param {Model} m @returns {SectionView} */
  generalView(th, m) {
    const { sec, sub, list, row, segmented, icon, button, mono } = this.ui, local = this.local, gone = Boolean(local?.cloneMissing);
    const langCard = list(row("vh-gen-lang", { title: t("window.language"), controls: [segmented("vh-gen-lang-seg", [["fr", t("gen.fr")], ["en", t("gen.en")]], lang(), (v, cx) => this.setLang(v, cx))] }));
    const here = m.chosen?.agents?.length ? this.agentNames(m.chosen) : m.installed.length ? m.installed.map((a) => a.name).join(", ") : t("machines.noAgent");
    // Each machine's agents, then (dim) what follows it: the whole setup here; on a remote, the blocks that read it and
    // what stays on this machine.
    const f = follows((id) => id === "containers" || this.has(id)), name = (/** @type {string} */ id) => t(`follows.${id}`);
    const followLine = [f.follows.map(name).join(", "), f.local.length ? t(`gen.localOnly.${machineWord()}`, { local: f.local.map(name).join(", ") }) : ""].filter(Boolean).join(" · ");
    const lines = (/** @type {string} */ id, /** @type {string} */ agents, /** @type {Color} */ color, /** @type {string} */ follow) => v_flex().min_w(0)
      .child(div().id(`${id}-agents`).truncate().text_size(11.5).line_height("16px").text_color(color).tooltip(agents).child(agents))
      .children(follow ? [div().id(`${id}-follows`).whitespace_normal().text_size(11).line_height("15px").text_color(th.dim).child(follow)] : []);
    const remote = (/** @type {string} */ k) => {
      const { line, stale } = this.machineLine(k);
      return row(`vh-machine-${k}`, { lead: icon("server", 14, th.dim), title: div().font_family(mono).child(k), desc: lines(`vh-machine-${k}`, stale ? t("machines.unreachable") : line, stale ? th.ansi3 : th.muted, followLine) });
    };
    const machines = list(row("vh-machine-here", { lead: icon("laptop", 14, th.dim), title: t(`gen.thisMachine.${machineWord()}`), desc: lines("vh-machine-here", here, th.muted, m.machines.length ? t("gen.allSetup") : "") }), ...m.machines.map(remote));
    const backup = local?.backup ? row("vh-backup", { title: t("gen.backupRow"), desc: local.backup.replace(/^\/(Users|home)\/[^/]+/, "~"),
      controls: [button("vh-backup-open", t("base.openFolder"), (cx) => cx.spawn(async () => {
        const os = window()?.platform;
        await exec(os === "macos" ? "open" : os === "windows" ? "explorer" : "xdg-open", [local.backup]).catch(() => /** @type {null} */ (null));
      }), { kind: "ghost", sm: true, icon: "folder-open" })] }) : null;
    const body = [
      sec(t("gen.language"), langCard),
      sec(t("gen.machines"), machines, m.machines.length ? sub(t("machines.hint")).whitespace_normal() : null),
      gone ? sec(t("gen.setupFolder"), this.cloneMissingCard(th)) : null,
      local?.role === "install" ? sec(t("gen.backup"), list(backup, ...this.uninstallRows())) : null,
    ];
    if (gone) return { state: t("clone.missingTitle"), tone: th.ansi1, mark: "failed", body };
    return { state: [HERD, local?.version].filter(Boolean).join(" "), tone: th.muted, body };
  }

  // The setup folder gone (moved or deleted): where it was expected and the command that puts it back (from the clone's
  // address setup.json keeps), with Copy.
  /** @param {Theme} th @returns {Element} */
  cloneMissingCard(th) {
    const { button, message, mono } = this.ui, repo = this.local.answers?.repo, cmd = repo ? `git clone ${repo} "${this.local.answers?.source ?? ""}"` : null;
    /** @param {Context} cx */
    const copy = (cx) => {
      cx.write_to_clipboard(cmd);
      this.needCopied = "clone"; cx.notify();
      cx.spawn(async (cx) => { await cx.sleep(2000); if (this.needCopied === "clone") { this.needCopied = null; cx.notify(); } });
    };
    return message(th.ansi1, "failed", t("clone.missingTitle"), t("clone.missingText", { path: this.local.answers?.source ?? "" }), { extra: !cmd ? [] : [h_flex().gap(6).items_center()
      .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(10.5).text_color(th.muted).child(cmd))
      .child(button("vh-clone-copy", this.needCopied === "clone" ? t("need.copied") : t("need.copy"), copy, { kind: "ghost", sm: true, icon: "copy" }))] });
  }

}

Object.assign(VolchanHerd.prototype, wallpaperView, reviveView, agentsView, modsView, browsersView, claudeView, rulesView, updatesView, foldersView, welcomeView);
