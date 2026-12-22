import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, layout, appHome, openOverlay, closeOverlay, checking, run, window, shared, setShared, readTextFile, writeTextFile, knownAgents } from "herdr";
import { t, loadStrings, lang } from "./i18n.js";

// The window of the shared setup: what is left to set up (agents, GitHub, calendars, sensors, remote machines),
// the optional mods to install, the language of every setup mod. Opened by itself after a base install
// (setup.json "welcome"), from Mises à jour, and in small at the first launch of a space on a remote machine
// (props.remote) to choose the agents installed there.
const HERD = "Volchan's Herd";
const MODAL_KEY = "volchan-herd.modal";
const runFile = () => `${appHome()}/.setup-run.json`;
// The last agents each machine reported, kept by Herdr's + menu (new-menu): shown at once while checked again.
const KNOWN = "new-menu.agents";
const STATUS = "volchan-herd.status";
const PATHENV = "PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin";
const GH_LOGIN = ["gh", "auth", "login", "-h", "github.com", "-s", "read:project"];
const MOD_ICON = { filetree: "folder-tree", "git-graph": "git-branch", "stats-panel": "cpu", "session-bar": "panel-bottom", "pull-requests": "git-pull-request",
  "gh-project": "square-kanban", "devpod-controls": "container", "port-forward": "arrow-right-left", "calendar-day": "calendar", timesheet: "clock", "auto-title": "type", revive: "rotate-ccw" };
// The sensor tools stats-panel reads, per system (its own table): missing ones make "Installer les capteurs".
const SENSOR_TOOLS = { macos: ["macmon", "ismc"], linux: ["sensors"], windows: ["lhm"] };

const windows = () => window()?.platform === "windows";
const py = (script, args, timeout) => (windows()
  ? exec("python", ["-X", "utf8", script, ...args], { timeout })
  : exec("env", [PATHENV, "python3", "-X", "utf8", script, ...args], { timeout }));
const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } };
const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
const loc = (m, k) => (lang() === "en" ? m[`${k}_en`] : null) ?? m[k];
const repoName = (url) => (url ?? "").replace(/^https?:\/\//, "").replace(/\.git$/, "");

// setup.json changed in place (lang, welcome), only if nobody wrote it meanwhile.
async function editSetup(change) {
  const path = `${appHome()}/setup.json`, raw = await readTextFile(path).catch(() => null);
  let setup;
  try { setup = JSON.parse(raw); } catch { return; }
  if (!setup || change(setup) === false) return;
  await writeTextFile(path, `${JSON.stringify(setup, null, 2)}\n`, raw).catch(() => {});
}

// A window, so it can be moved; a frameless window over the app dims it as a dialog's backdrop does.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

function openModal(width, height, p) {
  // The veil already up (this mod's, another's, or one a window just closed is handing over) carries over to the
  // new window: one veil the whole time, no flash between two windows.
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const before = [modalId, shared(MODAL_KEY)?.modal, prev?.modal, props()?.overlay]; // props().overlay: the dialog it reopens from
  backdropId = veil ?? openOverlay({ mod: "volchan-herd", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "volchan-herd", kind: "window", width, height, props: { ...p, backdropId } });
  for (const id of new Set(before)) if (id && id !== modalId && id !== backdropId) closeOverlay(id);
  if (prev?.key && prev.key !== MODAL_KEY) setShared(prev.key, null);
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId, remote: p.remote ?? null });
  setShared("ui.modal", { key: MODAL_KEY, modal: modalId, backdrop: backdropId });
}

// Another mod's settings window, opened as the rail opens it, on the veil this one hands over: no flash.
function openSettings(mod, width, height) {
  closeModal(null, true);
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const backdrop = veil ?? openOverlay({ mod, kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  const modal = openOverlay({ mod, kind: "window", width, height, props: { modal: true, backdropId: backdrop } });
  setShared(`${mod}.modal`, { modal, backdrop });
  setShared("ui.modal", { key: `${mod}.modal`, modal, backdrop });
}

// The main window clears "welcome" once closed: it opens by itself only once.
function closeModal(cx, keepVeil = false) {
  // keepVeil: the next window (opened right after, by this mod or another) takes the veil over; unclaimed, it goes in 1.5 s.
  const kept = shared(MODAL_KEY) ?? {}, u = shared("ui.modal"), veil = keepVeil ? u?.backdrop ?? null : null;
  const current = u && (u.key === MODAL_KEY || u.backdrop === props()?.overlay);
  const ids = [modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId, ...(current ? [u.modal, u.backdrop] : [])];
  for (const id of new Set(ids)) if (id && id !== veil) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
  if (current) {
    if (u.key && u.key !== MODAL_KEY) setShared(u.key, null);
    setShared("ui.modal", veil ? { key: null, modal: null, backdrop: veil, until: Date.now() + 1500 } : null);
  }
  if (cx && !kept.remote) cx.spawn(() => editSetup((s) => (s.welcome ? void delete s.welcome : false)));
}

export default class VolchanHerd extends View {
  init(_p, cx) {
    if (props()?.backdrop) {
      cx.timer.every(250, () => {
      // Kept while it is the veil of the open window, or for the moment a window hands it over to the next one.
      const u = shared("ui.modal"), id = props().overlay;
      if (u?.backdrop === id && (u.modal || (u.until ?? 0) > Date.now())) return;
      if (u?.backdrop === id) setShared("ui.modal", null);
      closeOverlay(id);
    });
      return;
    }
    this.keys = cx.focus_handle();
    if (!checking()) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    if (!props()?.modal && !checking()) return;
    if (props()?.modal) this.keys.focus();
    this.remote = props()?.remote ?? null;
    this.local = null; this.catalogue = []; this.defs = {}; this.origins = {}; this.doctor = null; this.calendars = null; this.gh = null;
    this.known = shared(KNOWN)?.[this.remote ?? ""] ?? null; this.agentsChecking = true;
    this.pick = null; this.main = null; this.expanded = false; this.editing = false; this.applying = false; this.applyError = null;
    this.choice = {}; this.queue = []; this.results = {}; this.fresh = new Set(); this.busy = null;
    if (checking()) return;
    this.start(cx);
  }

  // ---------- data ----------
  async readLocal() {
    const home = appHome();
    const answers = await readJson(`${home}/setup.json`);
    const publish = answers ? null : ((await readTextFile(`${home}/.publish-repo`).catch(() => null)) ?? "").trim() || null;
    const clone = answers?.source ?? publish;
    const catalogue = clone ? await readJson(`${clone}/setup/mods.json`) : null;
    const defs = clone ? await readJson(`${clone}/setup/agents.json`) : null;
    const upstream = clone ? await readJson(`${clone}/home/upstream.json`) : null;
    const version = answers?.version ?? (clone ? ((await readTextFile(`${clone}/VERSION`).catch(() => null)) ?? "").trim() : null);
    const cal = await readJson(`${home}/data/calendar-day.json`);
    let backup = null;
    for (const name of ["backup-before-volchan-herd", "backup-avant-setup"]) {
      if (!backup && answers && await readTextFile(`${home}.${name}/AGENTS.md`).catch(() => null)) backup = `${home}.${name}`;
    }
    return { local: { role: answers ? "install" : publish ? "source" : null, clone, version, answers, backup },
      catalogue: catalogue?.optional ?? [], defs: defs?.agents ?? {}, origins: upstream?.mods ?? {}, calendars: cal?.sources?.length ?? 0 };
  }

  async readDoctor(local = this.local) {
    if (!local?.clone) return null;
    try {
      const r = await py(`${local.clone}/setup/configure.py`, ["--doctor", "--home", appHome()], 60000);
      return JSON.parse(r.stdout);
    } catch { return null; }
  }

  setupRun(args) { return py(`${this.local.clone}/setup/configure.py`, [...args, "--home", appHome()], 600000); }

  start(cx) {
    cx.spawn(async (cx) => {
      const d = await this.readLocal();
      // The last statuses (agents, mods, GitHub) stay in memory: the window shows them at once, whole, and
      // only redraws if the fresh check finds something different. The first open waits for the check (up to 4 s).
      const key = this.remote ?? "", cached = shared(STATUS)?.[key];
      const agents = this.fetchAgents();
      const rest = this.remote ? null : this.readDoctor(d.local).then(async (doctor) => [doctor, await this.githubOk(doctor, d.local)]);
      const all = Promise.all([agents, rest]);
      const first = cached ?? await Promise.race([all, cx.sleep(4000).then(() => null)]);
      Object.assign(this, d);
      if (first) this.settle(first);
      // A run started before a reload (or one whose end nobody saw yet): shown again, followed to its end.
      const run = this.remote ? null : await readJson(runFile());
      if (run && (run.state === "running" || !run.seen)) { this.follow(run, cx); if (this.run.state !== "running") this.finish(cx); }
      this.ready = true;
      cx.notify();
      const fresh = await all;
      if (JSON.stringify(fresh) !== JSON.stringify(first)) { this.settle(fresh); cx.notify(); }
      this.remember();
    });
    // Mises à jour lists what is left here, in the same words.
    if (!this.remote) cx.timer.every(1000, () => { this.publishTodo(); this.poll(cx); });
  }

  async fetchAgents() {
    let list = null;
    try { list = await knownAgents({ on: this.remote }); } catch {}
    if (list) setShared(KNOWN, { ...(shared(KNOWN) ?? {}), [this.remote ?? ""]: list });
    return list;
  }

  remember() {
    setShared(STATUS, { ...(shared(STATUS) ?? {}), [this.remote ?? ""]: [this.known, this.remote ? null : [this.doctor, this.gh]] });
  }

  settle([list, rest]) {
    this.known = list ?? this.known ?? [];
    this.agentsChecking = false;
    if (rest) [this.doctor, this.gh] = rest;
  }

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
  async githubOk(doctor, local) {
    const installed = (id) => Boolean(doctor?.mods?.find((m) => m.id === id)?.installed);
    if (!local || (!installed("pull-requests") && !installed("gh-project")) || !doctor?.tools?.gh) return null;
    try { return (await (windows() ? exec("gh", ["auth", "status"], { timeout: 20000 }) : exec("env", [PATHENV, "gh", "auth", "status"], { timeout: 20000 }))).code === 0; } catch { return null; }
  }

  has(id) { return Boolean(this.doctor?.mods?.find((m) => m.id === id)?.installed) || this.results[id]?.ok === true; }

  // ---------- agents ----------
  chosen() {
    if (this.remote) return shared("herd.machines")?.[this.remote] ?? null;
    const a = this.local?.answers;
    return a?.agents ? { agents: a.agents, main: a.main_agent } : shared("herd.agents") ?? null;
  }

  agentLists() {
    const known = this.known ?? [], byKey = new Map(known.map((a) => [a.key, a]));
    const installed = known.filter((a) => a.installed && this.defs[a.key]);
    const missing = Object.keys(this.defs).filter((id) => !byKey.get(id)?.installed)
      .map((id) => byKey.get(id) ?? { key: id, name: this.defs[id].name, icon: `icons/${id}.svg`, tint: false });
    return { installed, missing, others: known.filter((a) => !this.defs[a.key]).length };
  }

  // The checked agents: what was chosen (still installed), else every installed one.
  picked(installed) {
    if (this.pick) return this.pick.filter((id) => installed.some((a) => a.key === id));
    const was = this.chosen()?.agents?.filter((id) => installed.some((a) => a.key === id));
    return was?.length ? was : installed.map((a) => a.key);
  }

  mainOf(pick) {
    const m = this.main ?? this.chosen()?.main;
    return pick.includes(m) ? m : pick[0] ?? null;
  }

  toggle(id, installed, cx) {
    const pick = this.picked(installed);
    this.pick = pick.includes(id) ? pick.filter((x) => x !== id) : installed.map((a) => a.key).filter((x) => x === id || pick.includes(x));
    cx.notify();
  }

  applyAgents(ids, main, cx) {
    if (this.applying) return;
    this.applying = true; this.applyError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      if (this.remote) {
        setShared("herd.machines", { ...(shared("herd.machines") ?? {}), [this.remote]: ids.length ? { agents: ids, main } : { none: true } });
        closeModal(cx);
        return;
      }
      let error = null, answers = this.local.answers;
      if (this.local.role === "install") {
        try {
          const r = await this.setupRun(["--agents", ids.join(","), "--main", main]);
          if (r.code !== 0) error = lastLine(r);
        } catch (e) { error = String(e?.message ?? e); }
        if (!error) answers = await readJson(`${appHome()}/setup.json`);
      }
      if (!error) setShared("herd.agents", { agents: ids, main });
      this.applying = false; this.applyError = error;
      if (!error) { this.local = { ...this.local, answers }; this.editing = false; this.pick = null; this.main = null; this.expanded = false; }
      cx.notify();
    });
  }

  // ---------- optional mods ----------
  mods() {
    const doc = this.doctor, os = window()?.platform, ans = this.local?.answers ?? {};
    const state = new Map((doc?.mods ?? []).map((m) => [m.id, m]));
    return this.catalogue.filter((m) => state.get(m.id)?.supported ?? (!m.os?.length || m.os.includes(os))).map((m) => {
      const d = state.get(m.id), missing = d?.missing ?? [];
      const installed = Boolean(d?.installed) || this.results[m.id]?.ok === true;
      let recorded = null;
      if ((ans.never ?? []).includes(m.id)) recorded = "never";
      else if ((ans.later ?? []).includes(m.id)) recorded = "later";
      const choice = this.choice[m.id] ?? recorded ?? (missing.length ? "later" : "add");
      const needs = (m.needs ?? []).map((alts) => ({ label: alts.join(t("mods.or")), ok: doc ? !missing.includes(alts.join(" or ")) : null }));
      return { ...m, label: loc(m, "label") ?? m.id, desc: loc(m, "desc") ?? "", installed, missing, needs, choice, recorded, repo: repoName(this.origins[m.id]?.repo) };
    });
  }

  // Plus tard and Jamais are recorded at once (no reinstall); Installer waits for the footer's button.
  answer(m, c, cx) {
    this.choice[m.id] = c;
    cx.notify();
    if (c === "add" || this.local?.role !== "install" || m.recorded === c) return;
    cx.spawn(async (cx) => {
      await this.setupRun([c === "never" ? "--never" : "--later", m.id]).catch(() => null);
      const answers = await readJson(`${appHome()}/setup.json`);
      this.local = { ...this.local, answers: answers ?? this.local.answers };
      cx.notify();
    });
  }

  // Every chosen mod in one run (one download pass, one backup), started detached with a progress file
  // (.setup-run.json): installing reloads mods and can reload the window, the file says where it is.
  // The agents checked on the setup page, not recorded yet: the install button records them with the mods.
  unsavedAgents() {
    if (this.remote || this.chosen() || this.local?.role !== "install") return [];
    const { installed } = this.agentLists(), pick = this.picked(installed);
    return pick.length ? ["--agents", pick.join(","), "--main", this.mainOf(pick)] : [];
  }

  install(ids, cx, extra = []) {
    if (this.busy || !ids.length) return;
    this.follow({ mods: ids, state: "running", step: "start", at: Date.now() / 1000 }, cx);
    cx.spawn(async (cx) => {
      let r = null;
      try { r = await this.setupRun(["--add", ids.join(","), ...extra, "--progress", "--detach"]); } catch (e) { r = { code: 1, stderr: String(e?.message ?? e) }; }
      if (r.code !== 0) { this.follow({ mods: ids, state: "failed", error: lastLine(r) }, cx); this.finish(cx); }
    });
  }

  // The view of a run: its mods under way together, then all done or all failed together.
  follow(run, cx) {
    // A run that stopped writing for 15 min died with its process (machine asleep, killed).
    if (run.state === "running" && Date.now() / 1000 - (run.at ?? 0) > 900) run = { ...run, state: "failed", error: t("progress.interrupted") };
    this.run = run;
    this.queue = run.mods ?? [];
    // One run for every mod: they are all under way together, at the run's step (a download, then the install).
    this.busy = run.state === "running";
    this.step = run.step; this.current = run.current ?? null; this.fetched = new Set(run.fetched ?? []);
    for (const id of this.queue) {
      if (run.state === "done") { this.results[id] = { ok: true }; this.fresh.add(id); }
      else if (run.state === "failed") this.results[id] = { ok: false, error: run.error ?? "" };
      else delete this.results[id];
    }
    cx.notify();
  }

  // Polled every second while a run is on; its end refreshes what the mods changed, once.
  async poll(cx) {
    if (this.run?.state !== "running" || this.polling) return;
    this.polling = true;
    const doc = await readJson(runFile());
    this.polling = false;
    // Until the new run writes its file, the one there is an older run's.
    const ours = doc && (this.run.started ? doc.started === this.run.started : (doc.started ?? 0) >= (this.run.at ?? 0) - 5);
    if (ours) this.follow(doc, cx);
    else if (this.run.state === "running") this.follow(this.run, cx);
    if (this.run.state !== "running") this.finish(cx);
  }

  finish(cx) {
    cx.spawn(async (cx) => {
      const doctor = await this.readDoctor();
      const answers = await readJson(`${appHome()}/setup.json`);
      const d = await this.readLocal();
      const gh = await this.githubOk(doctor ?? this.doctor, this.local);
      const raw = await readTextFile(runFile()).catch(() => null);
      if (raw) await writeTextFile(runFile(), JSON.stringify({ ...JSON.parse(raw), seen: true }), raw).catch(() => {});
      this.doctor = doctor ?? this.doctor; this.calendars = d.calendars; this.gh = gh ?? this.gh;
      this.local = { ...this.local, answers: answers ?? this.local.answers };
      this.remember();
      cx.notify();
    });
  }

  // ---------- what is left to set up ----------
  todo() {
    const rows = [], fresh = (id) => this.fresh.has(id);
    if (this.doctor?.tools?.gh && (this.has("pull-requests") || this.has("gh-project")) && this.gh !== null) {
      rows.push(this.gh
        ? { id: "gh", icon: "key-round", done: true, title: t("row.githubConnected"), text: t("row.githubConnectedText") }
        : { id: "gh", icon: "key-round", title: t("row.connectGithub"), text: t("row.connectGithubText"), action: t("row.connect"), primary: t("row.connectGithub"),
          isNew: fresh("pull-requests") || fresh("gh-project"), cmd: ["terminal.open", { argv: GH_LOGIN, place: "down", name: "GitHub" }] });
    }
    if (this.has("calendar-day")) {
      const open = ["calendar-day.setup"];
      rows.push(this.calendars
        ? { id: "calendars", icon: "calendar", done: true, title: t("row.calendarsActive", { n: this.calendars }), text: t("row.calendarsActiveText"), action: t("row.change"), cmd: open }
        : { id: "calendars", icon: "calendar", title: t("row.chooseCalendars"), text: t("row.chooseCalendarsText"), action: t("row.choose"), primary: t("row.chooseCalendars"), isNew: fresh("calendar-day"), cmd: open });
    }
    const os = window()?.platform, info = shared("stats.info")?.local;
    const missingTools = info ? (SENSOR_TOOLS[os] ?? []).filter((x) => !info.tools?.includes(x)) : [];
    if (this.has("stats-panel") && missingTools.length) {
      const open = ["stats-panel.sensors"];
      rows.push(shared("stats.sensors")?.local === "never"
        ? { id: "sensors", icon: "cpu", optional: true, quiet: true, title: t("row.sensorsSkipped"), text: t("row.sensorsSkippedText"), action: t("row.install"), cmd: open }
        : { id: "sensors", icon: "cpu", optional: true, title: t("row.installSensors"), text: t("row.installSensorsText"), action: t("row.install"), cmd: open });
    }
    for (const [machine, c] of Object.entries(shared("herd.machines") ?? {})) {
      if (c?.later) rows.push({ id: `machine-${machine}`, icon: "server", title: t("remote.laterRow", { machine }), text: t("remote.laterRowText"), action: t("row.choose"), primary: t("row.choose"), go: () => this.openRemote(machine) });
    }
    // A row's command runs in the app, once this window is closed (Mises à jour runs the same ones).
    // A row opening another settings window hands it the veil (no flash); a terminal gets none.
    for (const r of rows) if (r.cmd) r.go = () => { closeModal(null, r.cmd[0] !== "terminal.open"); run(...r.cmd); };
    return rows;
  }

  // The layout's wallpaper (an image in backgrounds/, else the theme colour), changed in background-settings.
  wallpaperRow() {
    const th = theme(), bg = layout()?.background, img = bg && typeof bg === "object" && bg.image ? bg.image : null;
    const preview = div().w(44).h(28).flex_none().rounded(6).overflow_hidden().border_1().border_color(th.foreground + "24").bg(th.canvas ?? th.background)
      .when(Boolean(img), (el) => el.child(image(img).size_full()));
    return { id: "wallpaper", done: true, preview, title: t("row.wallpaper"), text: img ? t(`row.wallpaperFit.${bg.fit === "contain" ? "contain" : "cover"}`) : t("row.wallpaperTheme"),
      action: t("row.change"), go: () => openSettings("background-settings", 480, 300) };
  }

  openRemote(machine) { openModal(640, 480, { modal: true, remote: machine }); }

  publishTodo() {
    if (!this.ready || this.remote) return;
    const { installed } = this.agentLists();
    const herd = ["mod.open", { name: "volchan-herd" }];
    const rows = this.todo().filter((r) => !r.done && !r.quiet)
      .map((r) => ({ id: r.id, icon: r.icon, title: r.title, text: r.text, action: r.action, optional: r.optional ?? false, cmd: r.cmd ?? herd }));
    if (!this.chosen() && installed.length) {
      rows.unshift({ id: "agents", icon: "bot", title: t(`${installed.length > 1 ? "agents.title" : "agents.titleOne"}.${window()?.platform === "macos" ? "mac" : "pc"}`), action: t("row.choose"), optional: false, cmd: herd,
        text: installed.length > 1 ? t("agents.found", { n: installed.length }) : t("agents.foundOne", { agent: installed[0].name }) });
    }
    const next = JSON.stringify(rows);
    if (JSON.stringify(shared("herd.todo") ?? []) !== next) setShared("herd.todo", rows);
  }

  setLang(l, cx) {
    if (lang() === l) return;
    setShared("i18n.lang", l);
    if (this.local?.answers) cx.spawn(() => editSetup((s) => { s.lang = l; }));
  }

  // Back to the config from before the setup: asked once more, then configure.py --uninstall runs detached
  // (it moves this very mod away) and restarts Herdr.
  uninstallRow() {
    const { button, message } = this.ui, th = theme();
    if (this.uninstalling) return h_flex().gap(8).items_center().child(button("vh-uninstall", t("base.uninstalling"), () => {}, { kind: "danger", sm: true, busy: true }));
    if (!this.uninstallAsk) return h_flex().gap(10).items_center()
      .when(Boolean(this.uninstallError), (el) => el.child(this.ui.sub(this.uninstallError, th.ansi1).flex_1().min_w(0).whitespace_normal()))
      .child(button("vh-uninstall", t("base.uninstall"), (_e, cx) => { this.uninstallAsk = true; cx.notify(); }, { kind: "danger", sm: true, icon: "undo-2", off: Boolean(this.busy), why: t("mods.busyWhy") }));
    return v_flex().gap(8)
      .child(message(th.ansi1, "warning", t("base.uninstallTitle"), t("base.uninstallText")))
      .child(h_flex().gap(8).justify_end()
        .child(button("vh-uninstall-cancel", t("base.cancel"), (_e, cx) => { this.uninstallAsk = false; cx.notify(); }, { sm: true }))
        .child(button("vh-uninstall-go", t("base.uninstallGo"), (_e, cx) => {
          this.uninstalling = true; this.uninstallAsk = false; cx.notify();
          cx.spawn(async (cx) => {
            const r = await this.setupRun(["--uninstall", "--restart", "--detach"]).catch((e) => ({ code: 1, stderr: String(e?.message ?? e) }));
            if (r.code !== 0) { this.uninstalling = false; this.uninstallError = lastLine(r); cx.notify(); }
          });
        }, { kind: "danger", sm: true, icon: "undo-2" })));
  }

  // ---------- render ----------
  render() {
    if (props()?.backdrop) return div().id("vh-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(cx); });
    // Opened as a dialog (mod.open, Mises à jour, the remote watcher): it measures the app and reopens itself as a window.
    if (!props()?.modal && !checking()) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) {
        this.reopened = true;
        if (props()?.remote) openModal(640, 480, { modal: true, remote: props().remote });
        else openModal(780, 760, { modal: true });
      }
      return div();
    }
    const th = theme();
    this.ui = this.kit(th);
    return this.remote ? this.renderRemote(th) : this.renderMain(th);
  }

  // The design system's pieces, for this render.
  kit(th) {
    const mono = "JetBrainsMono Nerd Font", line = th.foreground + "14";
    const TONE = { success: th.ansi2, failed: th.ansi1, warning: th.ansi3, working: th.working, refreshing: th.working, refresh: th.accent, queued: th.dim, none: th.dim, info: th.accent };
    const mark = (state, size = 14) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(TONE[state]);
    const icon = (name, size, color) => svg(`mods/volchan-herd/${name}.svg`).size(size).flex_none().text_color(color);
    const tile = (name, size, color) => div().size(size).flex_none().flex().items_center().justify_center().rounded(size > 30 ? 10 : 7).bg(color + "26").child(icon(name, Math.round(size / 2), color));
    const chip = (text, color, bg) => div().flex_none().px(7).py(1).rounded_full().text_size(11).font_semibold().text_color(color).bg(bg ?? color + "1f").child(text);
    const button = (id, label, onClick, { kind, busy, icon: ic, sm, off, why } = {}) => div().id(id).h(sm ? 26 : 30).px(sm ? 10 : 14).gap(6).flex().items_center().flex_none().rounded(8).text_size(sm ? 12 : 12.5).font_semibold()
      .bg(kind === "primary" ? th.accent : kind === "soft" ? th.accent + "33" : kind === "danger" ? th.ansi1 + "24" : kind === "ghost" ? th.foreground + "00" : th.foreground + "12")
      .text_color(kind === "primary" ? th.accent_foreground ?? th.background : kind === "danger" ? th.ansi1 : kind === "ghost" ? th.muted : th.foreground)
      .when(Boolean(off || busy), (el) => el.opacity(0.45).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off && !busy, (el) => el.cursor_pointer().hover((st) => (kind === "ghost" ? st.text_color(th.foreground).bg(th.hover ?? th.foreground + "0d") : st.opacity(0.9))).on_click(onClick))
      .when(Boolean(busy), (el) => el.child(mark("working", 12)))
      .when(Boolean(ic) && !busy, (el) => el.child(icon(ic, 12, kind === "primary" ? th.accent_foreground ?? th.background : kind === "danger" ? th.ansi1 : kind === "ghost" ? th.dim : th.foreground)))
      .child(label);
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? th.dim).line_height("16px").child(text);
    const para = (text, color) => div().text_size(12.5).text_color(color ?? th.muted).whitespace_normal().line_height("18px").child(text);
    const lbl = (text) => div().text_size(11).font_semibold().text_color(th.dim).child(text.toUpperCase());
    const sec = (label, ...children) => v_flex().flex_none().gap(8).child(lbl(label)).children(children.flat().filter(Boolean));
    const message = (color, state, title, text) => h_flex().flex_none().gap(10).items_start().px(12).py(10).rounded(8).bg(color + "14").border_1().border_color(color + "40")
      .child(div().pt(1).child(mark(state, 14)))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().text_size(11.5).font_semibold().text_color(color).child(title))
        .when(Boolean(text), (el) => el.child(div().text_size(11.5).text_color(th.muted).whitespace_normal().line_height("16px").child(text))));
    const agentIcon = (a, size = 22) => div().size(size).flex_none().flex().items_center().justify_center().rounded(5).bg(a.tile ?? th.foreground + "0d").border_1().border_color(th.foreground + "1f")
      .child(a.icon ? (a.tint ? svg(a.icon).size(Math.round(size * 0.6)).text_color(a.color ?? th.foreground) : image(a.icon).size(Math.round(size * 0.6))) : div());
    const iconButton = (id, child, tip, onClick) => div().id(id).size(28).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((st) => st.bg(th.hover ?? th.foreground + "0d")).tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick).child(child);
    const langSwitch = () => h_flex().flex_none().gap(6).items_center()
      .child(div().id("vh-lang-icon").tooltip(t("window.language")).child(icon("languages", 13, th.dim)))
      .child(h_flex().gap(2).p(2).rounded(7).bg(th.foreground + "0d").children(["fr", "en"].map((l) => {
        const on = lang() === l;
        return div().id(`vh-lang-${l}`).px(6).py(1).rounded(5).text_size(11).font_semibold().font_family(mono)
          .when(on, (el) => el.bg(th.accent + "33").text_color(th.foreground))
          .when(!on, (el) => el.text_color(th.dim).cursor_pointer().hover((st) => st.text_color(th.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.setLang(l, cx)))
          .child(l.toUpperCase());
      })));
    const footer = (...actions) => h_flex().flex_none().px(20).py(12).gap(10).items_center().border_t(1).border_color(line)
      .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(th.dim)
        .child(div().px(5).rounded(5).border_1().border_color(th.foreground + "24").font_family(mono).text_size(10.5).child(t("footer.esc"))).child(t("footer.toClose")))
      .child(div().flex_1())
      .children(actions.filter(Boolean));
    const head = (tileIcon, state, tone, right, stateMark) => h_flex().id("vh-head").flex_none().px(20).pt(18).pb(16).gap(12).items_start().border_b(1).border_color(line)
      .cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
      .child(tile(tileIcon, 38, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(18).font_bold().line_height("24px").child(HERD))
        .child(h_flex().gap(6).items_center().when(Boolean(stateMark), (el) => el.child(mark(stateMark, 12))).child(div().min_w(0).truncate().text_size(12.5).text_color(tone).child(state))))
      .child(h_flex().flex_none().gap(10).items_center().pt(2).children(right.filter(Boolean)).child(langSwitch())
        .child(iconButton("vh-close", icon("x", 14, th.muted), t("window.close"), (_e, cx) => this.dismiss(cx))));
    const frame = (header, body, foot) => v_flex().id("volchan-herd").size_full().min_h(0).bg(th.popover ?? th.surface).text_color(th.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => { if (e.key !== "escape") return; this.dismiss(cx); cx.stop_propagation(); })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .child(header)
      .child(v_flex().id("vh-body").flex_1().min_h(0).overflow_y_scrollbar().child(v_flex().flex_none().p(20).gap(18).children(body.filter(Boolean))))
      .child(foot);
    return { mono, line, mark, icon, tile, chip, button, sub, para, lbl, sec, message, agentIcon, footer, head, frame };
  }

  // Closing the remote dialog without a choice puts it off: the main window lists it under "À configurer".
  dismiss(cx) {
    if (this.remote && !this.chosen()) setShared("herd.machines", { ...(shared("herd.machines") ?? {}), [this.remote]: { later: true } });
    closeModal(cx);
  }

  // One agent row: checkbox (when there is a choice), Herdr's icon, what the setup brings, "Principal" when 2+ are checked.
  agentRow(a, { pick, main, multi, off, cx }) {
    const th = theme(), { agentIcon, icon } = this.ui, on = pick.includes(a.key), installed = this.agentLists().installed;
    const box = div().size(16).flex_none().flex().items_center().justify_center().rounded(4)
      .when(on && !off, (el) => el.bg(th.accent).child(icon("check", 11, th.accent_foreground ?? th.background)))
      .when(!on || off, (el) => el.border_1().border_color(th.foreground + "55"));
    const radio = on && pick.length > 1 && !off ? h_flex().id(`vh-main-${a.key}`).flex_none().gap(5).items_center().cursor_pointer()
      .on_click((_e, cx2) => { cx2.stop_propagation(); this.main = a.key; this.pick = pick; cx2.notify(); })
      .child(div().size(12).rounded_full().when(main === a.key, (el) => el.border_4().border_color(th.accent)).when(main !== a.key, (el) => el.border_1().border_color(th.foreground + "55")))
      .child(div().text_size(11.5).text_color(main === a.key ? th.foreground : th.dim).child(t("agents.main"))) : null;
    return h_flex().id(`vh-agent-${a.key}`).flex_none().min_h(40).px(8).py(4).gap(10).items_center().rounded(7)
      .when(Boolean(off), (el) => el.opacity(0.45))
      .when(multi && !off, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? th.foreground + "0d")).on_click((_e, cx2) => this.toggle(a.key, installed, cx2)))
      .when(multi, (el) => el.child(box))
      .child(agentIcon(a))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(13).font_semibold().truncate().child(a.name))
        .child(this.ui.sub(off ? t("agents.notInstalled") : t(`agents.brings.${a.key}`)).truncate()))
      .when(Boolean(radio), (el) => el.child(radio));
  }

  // The Agents card: none, one, several, expanded, applied (main window and remote dialog).
  agentsCard(cx, { remote } = {}) {
    const th = theme(), { tile, sub, button, message, mark, icon, chip } = this.ui;
    const { installed, missing, others } = this.agentLists(), chosen = this.chosen();
    const mac = window()?.platform === "macos" ? "mac" : "pc";
    const card = (hot) => v_flex().flex_none().gap(4).p(12).rounded(10).bg(th.foreground + "0d").border_1().border_color(hot ? th.accent + "55" : th.foreground + "24");
    const headOf = (title, text) => h_flex().gap(10).items_start().px(0).mb(4).child(tile("bot", 28, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(title)).child(sub(text)));
    if (this.known === null || (this.agentsChecking && !installed.length && !chosen)) {
      const ghost = () => h_flex().gap(10).items_center().px(8).h(40)
        .child(div().size(16).rounded(4).bg(th.foreground + "0d")).child(div().size(22).rounded(5).bg(th.foreground + "0d"))
        .child(v_flex().gap(6).child(div().w(90).h(8).rounded(4).bg(th.foreground + "12")).child(div().w(180).h(6).rounded(3).bg(th.foreground + "0d")));
      return card(false).child(headOf(remote ? t("remote.title", { machine: this.remote }) : t(`agents.title.${mac}`), remote ? t("remote.checkingHint") : t("agents.checking"))).child(ghost()).child(ghost());
    }
    if (chosen && !this.editing && !remote) {
      const names = chosen.agents ?? [], name = (id) => this.defs[id]?.name ?? id;
      const list = names.map((id) => (id === chosen.main && names.length > 1 ? t("agents.mainSuffix", { agent: name(id) }) : name(id))).join(", ");
      const known = new Map((this.known ?? []).map((a) => [a.key, a]));
      const gaps = names.filter((id) => this.defs[id]?.missing?.length);
      return v_flex().flex_none().gap(8).px(12).py(10).rounded(10).border_1().border_color(th.foreground + "14")
        .child(h_flex().gap(12).items_center()
          .child(mark(names.length ? "success" : "none", 16))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().text_size(13).font_semibold().child(names.length > 1 ? t("agents.applied", { n: names.length }) : t("agents.applied", { n: 1, agent: name(names[0]) })))
            .child(sub(t("agents.appliedText", { agents: list }))))
          .child(button("vh-agents-change", t("agents.change"), (_e, cx2) => { this.editing = true; cx2.notify(); }, { sm: true })))
        .children(gaps.map((id) => h_flex().gap(8).items_center().pl(28)
          .child(this.ui.agentIcon(known.get(id) ?? { icon: `icons/${id}.svg` }, 14))
          .child(sub(t("agents.missingLine", { agent: name(id), items: this.defs[id].missing.map((k) => t(`missing.${k}`)).join("; ") })).whitespace_normal())));
    }
    if (!installed.length) {
      const again = button("vh-agents-again", t("agents.checkAgain"), (_e, cx2) => this.checkAgents(cx2), { kind: "soft", sm: true, icon: "refresh-cw", busy: this.agentsChecking });
      if (remote) return message(th.ansi3, "warning", t("remote.noneTitle", { machine: this.remote }), t("remote.noneText"));
      return v_flex().flex_none().gap(8)
        .child(message(th.ansi3, "warning", t(`agents.noneTitle.${mac}`), t("agents.noneText")))
        .child(h_flex().justify_end().child(again));
    }
    const pick = this.picked(installed), main = this.mainOf(pick), multi = installed.length > 1;
    const title = remote ? t("remote.title", { machine: this.remote }) : t(multi || this.expanded ? `agents.title.${mac}` : `agents.titleOne.${mac}`);
    let text = remote ? t("remote.found", { n: installed.length }) : multi ? t("agents.found", { n: installed.length }) : t("agents.foundOne", { agent: installed[0].name });
    if (this.expanded && multi) text = t("agents.pick");
    const use = button("vh-agents-use", pick.length > 1 ? t("agents.use", { n: pick.length }) : t("agents.use", { n: 1, agent: installed.find((a) => a.key === pick[0])?.name ?? "" }),
      (_e, cx2) => this.applyAgents(pick, main, cx2), { kind: remote ? "primary" : "soft", sm: !remote, busy: this.applying, off: !pick.length, why: t("agents.noneChecked") });
    const toggleList = remote ? null : button("vh-agents-more", this.expanded ? t("agents.hideOthers") : t("agents.showOthers"), (_e, cx2) => { this.expanded = !this.expanded; cx2.notify(); },
      { kind: "ghost", sm: true, icon: this.expanded ? "chevron-up" : "chevron-down" });
    const body = card(true).child(headOf(title, text))
      .children(installed.map((a) => this.agentRow(a, { pick, main, multi, cx })))
      .when(this.expanded, (el) => el.child(div().h(1).mx(8).my(4).bg(th.foreground + "14"))
        .children(missing.map((a) => this.agentRow(a, { pick, main, multi: true, off: true, cx })))
        .when(others > 0, (e2) => e2.child(sub(t("agents.moreKnown", { n: others })).pl(40).pt(2))))
      .when(pick.length > 1, (el) => el.child(sub(t("agents.mainHint")).px(8).pt(2).whitespace_normal()))
      .when(Boolean(this.applyError), (el) => el.child(sub(t("agents.applyFailed", { error: this.applyError }), th.ansi1).px(8).whitespace_normal()));
    if (remote) return body;
    return body.child(h_flex().gap(8).justify_end().items_center().mt(8).when(Boolean(toggleList), (el) => el.child(toggleList)).child(use));
  }

  todoRow(r) {
    const th = theme(), { tile, sub, button, mark, chip } = this.ui;
    return h_flex().id(`vh-todo-${r.id}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10)
      .bg(r.done || r.quiet ? th.foreground + "00" : th.foreground + "0d").border_1().border_color(r.done ? th.foreground + "14" : r.optional ? th.foreground + "24" : th.accent + "55")
      .child(r.preview ?? (r.done ? div().w(28).flex().justify_center().child(mark("success", 16)) : tile(r.icon, 28, r.quiet ? th.dim : th.accent)))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(8).items_center().child(div().text_size(13).font_semibold().child(r.title))
          .when(Boolean(r.isNew), (el) => el.child(chip(t("row.new"), th.accent, th.accent + "33")))
          .when(Boolean(r.optional && !r.quiet), (el) => el.child(chip(t("row.optional"), th.muted, th.foreground + "0d"))))
        .child(sub(r.text).whitespace_normal()))
      .when(Boolean(r.action), (el) => el.child(button(`vh-go-${r.id}`, r.action, () => r.go(), { kind: r.done || r.optional ? undefined : "soft", sm: true })));
  }

  modCard(m, source) {
    const th = theme(), { tile, sub, mark, icon } = this.ui, busy = Boolean(this.busy);
    let why = null;
    if (source) why = t("mods.sourceWhy");
    else if (busy) why = t("mods.busyWhy");
    const seg = h_flex().flex_none().gap(2).p(2).rounded(7).bg(th.foreground + "0d").children([["add", t("choice.add")], ["later", t("choice.later")], ["never", t("choice.never")]].map(([c, text]) => {
      const on = m.choice === c, blocked = why || (c === "add" && m.missing.length);
      return div().id(`vh-mod-${m.id}-${c}`).px(8).py(3).rounded(5).text_size(11).font_semibold()
        .when(on, (el) => el.bg((c === "never" ? th.ansi1 : th.accent) + "33").text_color(th.foreground))
        .when(!on && !blocked, (el) => el.text_color(th.dim).cursor_pointer().hover((st) => st.text_color(th.foreground)).on_click((_e, cx) => this.answer(m, c, cx)))
        .when(!on && Boolean(blocked), (el) => el.text_color(th.dim).opacity(0.45).tooltip(why ?? t("mods.missingWhy", { missing: m.missing.join(", ").replaceAll(" or ", t("mods.or")) })))
        .child(text);
    })).when(Boolean(source), (el) => el.opacity(0.6));
    const prereqs = !this.doctor ? div() : !m.needs.length ? sub(t("mods.noPrereq")).text_size(11)
      : h_flex().flex_wrap().gap_x(10).gap_y(2).children(m.needs.map((n) => h_flex().gap(5).items_center()
        .child(mark(n.ok ? "success" : "failed", 12)).child(div().text_size(11).text_color(n.ok ? th.muted : th.ansi1).child(t(n.ok ? "mods.found" : "mods.notFound", { label: n.label })))));
    return v_flex().flex_1().min_w(0).gap(8).p(12).rounded(10).bg(th.foreground + "0d").border_1().border_color(th.foreground + "24")
      .child(h_flex().gap(10).items_center()
        .child(tile(MOD_ICON[m.id] ?? "package", 28, m.missing.length ? th.dim : th.accent))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().truncate().child(m.label)).child(div().font_family(this.ui.mono).text_size(10.5).text_color(th.dim).truncate().child(m.id))))
      .child(div().h(32).overflow_hidden().text_size(11.5).text_color(th.muted).whitespace_normal().line_height("16px").child(m.desc ? m.desc[0].toUpperCase() + m.desc.slice(1) : ""))
      .child(h_flex().gap(6).items_start().child(icon(m.repo ? "git-fork" : "package", 12, th.dim))
        .child(sub(m.repo ? t("mods.fromOrigin", { repo: m.repo }) : t("mods.setupMod")).flex_1().min_w(0).text_size(11).whitespace_normal()))
      .child(h_flex().min_h(26).gap(8).items_center().child(div().flex_1().min_w(0).child(prereqs)).child(seg));
  }

  // The run's mods in the order it goes, from the start: the setup's own (nothing to download), then the
  // downloads in upstream.json's order. The base mods it also rebuilds come from the local cache, not shown.
  ordered() {
    const keys = Object.keys(this.origins), at = (id) => keys.indexOf(id);
    return [...this.queue].sort((a, b) => at(a) - at(b));
  }

  // Footer text while downloading: "Téléchargement 2 sur 4 : X" over the chosen mods that have an origin.
  downloadStep(all) {
    const downloads = this.ordered().filter((id) => this.origins[id]), i = downloads.indexOf(this.current);
    if (i < 0) return t("progress.baseMods");
    return t("progress.downloadingCount", { i: i + 1, n: downloads.length, name: all.find((x) => x.id === this.current)?.label ?? this.current });
  }

  // The mods being installed: done, the one running, queued, failed (with Réessayer).
  progressRows(all) {
    const th = theme(), { mark, icon, sub, button, message } = this.ui, byId = new Map(all.map((m) => [m.id, m]));
    const rows = [], cards = [];
    for (const id of this.ordered()) {
      const m = byId.get(id) ?? { id, label: id }, res = this.results[id];
      let state = "queued", text = t("progress.queued"), tone = th.dim, retry = null;
      // Each row its own state: the downloads go one by one (base mods too), then every mod installs in one copy.
      if (this.busy && !res) {
        if (this.step === "install") { state = "working"; tone = th.working; text = t("progress.installingMod", { mod: m.label }); }
        else if (this.current === id && m.repo) { state = "working"; tone = th.working; text = t("progress.downloading", { repo: m.repo }); }
        else if (!m.repo || this.fetched.has(id)) { state = "done"; text = m.repo ? t("progress.fetched") : t("progress.ready"); }
        else text = t("progress.waitDownload");
      }
      else if (res?.ok) { state = "success"; text = m.repo ? t("progress.activeOrigin", { repo: m.repo }) : t("progress.activeSetup"); }
      else if (res) {
        state = "failed"; text = t("progress.failed"); tone = th.ansi1;
        retry = button(`vh-retry-${id}`, t("button.retry"), (_e, cx) => this.install([id], cx), { kind: "soft", sm: true, icon: "refresh-cw", off: Boolean(this.busy), why: t("mods.busyWhy") });
        const ok = Object.values(this.results).filter((r) => r.ok).length;
        cards.push(m.repo && /resolve|connect|network|timed out|no answer|pas de réponse|unable to access|could not/i.test(res.error ?? "")
          ? message(th.ansi1, "failed", t("fail.title", { mod: m.label }), (ok > 1 ? t("fail.text", { repo: m.repo, n: ok }) : t("fail.textAlone", { repo: m.repo })))
          : message(th.ansi1, "failed", t("fail.installTitle", { mod: m.label }), t("fail.installText", { error: res.error ?? "" })));
      }
      rows.push(h_flex().id(`vh-progress-${id}`).flex_none().gap(10).items_center().px(10).py(4)
        .child(state === "done" ? icon("circle-check", 14, th.muted) : mark(state, 14)).child(icon(MOD_ICON[id] ?? "package", 13, th.dim))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().child(m.label)).child(sub(text, state === "success" ? th.dim : tone).truncate()))
        .when(Boolean(retry), (el) => el.child(retry)));
    }
    return [...cards, ...rows];
  }

  renderMain(th) {
    const { head, frame, footer, sec, sub, para, button, mark, icon, message, chip } = this.ui;
    const ready = this.ready, source = this.local?.role === "source";
    const { installed } = this.agentLists(), chosen = this.chosen();
    const todo = ready ? this.todo() : [];
    const agentsTodo = ready && this.known !== null && installed.length > 0 && (!chosen || this.editing);
    const open = todo.filter((r) => !r.done && !r.optional && !r.quiet);
    const count = open.length + (agentsTodo ? 1 : 0);
    const all = ready ? this.mods() : [];
    const out = all.filter((m) => !m.installed), inMods = all.filter((m) => m.installed);
    const toAdd = out.filter((m) => m.choice === "add" && !m.missing.length);
    const failed = this.queue.find((id) => this.results[id] && !this.results[id].ok);

    let state = t("state.checking"), tone = th.dim, stateMark = null;
    if (this.busy) { state = t("state.installing", { n: this.queue.length }); tone = th.working; stateMark = "working"; }
    else if (this.queue.length && this.queue.every((id) => this.results[id]?.ok)) { state = t("state.installed", { n: this.queue.length }); tone = th.ansi2; stateMark = "success"; }
    else if (failed) { state = t("state.failed", { mod: all.find((m) => m.id === failed)?.label ?? failed }); tone = th.ansi1; }
    else if (ready && this.known !== null && !installed.length && !chosen) { state = t("state.noAgent"); tone = th.ansi3; }
    else if (count) { state = t("state.toDo", { n: count }); tone = th.accent; }
    else if (ready && toAdd.length && !source) { state = t("state.chooseMods"); tone = th.accent; }
    else if (ready) { state = t("state.done"); tone = th.ansi2; }

    const header = head("package-check", state, tone, [this.local?.version ? div().font_family(this.ui.mono).text_size(10.5).text_color(th.dim).child(this.local.version) : null], stateMark);
    const pending = todo.filter((r) => !r.done && !r.quiet), settled = [...todo.filter((r) => r.done || r.quiet), ...(ready ? [this.wallpaperRow()] : [])];
    const machines = Object.entries(shared("herd.machines") ?? {}).filter(([, c]) => !c?.later);
    const name = (id) => this.defs[id]?.name ?? id;
    const machineRow = ([m, c]) => h_flex().id(`vh-machine-${m}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10).border_1().border_color(th.foreground + "14")
      .child(this.ui.tile("server", 28, th.dim))
      .child(v_flex().flex_1().min_w(0).gap(1).child(div().font_family(this.ui.mono).text_size(12.5).font_semibold().child(m))
        .child(sub(c?.agents?.length ? t("remote.machineDone", { agents: c.agents.map((id) => (id === c.main && c.agents.length > 1 ? t("agents.mainSuffix", { agent: name(id) }) : name(id))).join(", ") }) : t("remote.machineNone"))))
      .child(button(`vh-machine-go-${m}`, c?.agents?.length ? t("agents.change") : t("agents.checkAgain"), () => this.openRemote(m), { sm: true }));

    const showProgress = this.queue.length > 0;
    // The install screen (mods under way, then all installed) stays until Suivant: nothing moves on by itself.
    const allIn = !this.busy && showProgress && this.queue.every((id) => this.results[id]?.ok), installScreen = this.busy || allIn;
    // Without the mods' state every mod would look not installed: only the reading line until it is known.
    const modsBody = !ready ? [] : !this.doctor ? [sub(t("mods.reading"))] : [
      ...(showProgress ? this.progressRows(all) : []),
      ...(inMods.length && !showProgress ? [h_flex().flex_wrap().gap(6).children(inMods.map((m) => h_flex().gap(6).items_center().h(24).px(9).rounded_full().border_1().border_color(th.foreground + "24")
        .when(this.fresh.has(m.id), (el) => el.border_color(th.ansi2 + "55"))
        .child(icon(MOD_ICON[m.id] ?? "package", 12, th.dim)).child(div().text_size(12).text_color(th.muted).child(m.label))))] : []),
      ...(out.length && !installScreen ? [para(t("mods.intro")).text_size(12)] : []),
      ...(installScreen ? [] : (() => {
        const cards = out.filter((m) => !this.queue.includes(m.id) || this.results[m.id]?.ok === false);
        const pairs = [];
        for (let i = 0; i < cards.length; i += 2) pairs.push(h_flex().flex_none().gap(10).items_stretch().child(this.modCard(cards[i], source)).child(cards[i + 1] ? this.modCard(cards[i + 1], source) : div().flex_1().min_w(0)));
        return pairs;
      })()),
      ...(this.doctor && !out.length && !installScreen ? [h_flex().gap(8).items_center().child(mark("success", 13)).child(sub(t("mods.allInstalled")))] : []),
      ...(out.length && !installScreen ? [sub(t("mods.refusedStays")).whitespace_normal()] : []),
    ];

    const backupSec = this.local?.backup ? sec(t("sec.base"),
      h_flex().gap(8).items_center().child(mark("success", 13)).child(div().font_family(this.ui.mono).text_size(12.5).child(this.local.version ?? "")),
      h_flex().gap(12).items_center()
        .child(v_flex().flex_1().min_w(0).gap(2).child(div().font_family(this.ui.mono).text_size(12).truncate().child(this.local.backup.replace(/^\/(Users|home)\/[^/]+/, "~"))).child(sub(t("base.backupText")).whitespace_normal()))
        .child(button("vh-backup-open", t("base.openFolder"), (_e, cx) => cx.spawn(async () => {
          const os = window()?.platform;
          await exec(os === "macos" ? "open" : os === "windows" ? "explorer" : "xdg-open", [this.local.backup]).catch(() => null);
        }), { sm: true, icon: "folder-open" })),
      this.uninstallRow()) : null;

    const body = !ready ? [sub(t("state.checking"))] : installScreen ? [sec(t("sec.optionalMods"), modsBody)] : [
      sec(t("sec.toConfigure"), this.agentsCard(null), ...pending.map((r) => this.todoRow(r)), ...settled.map((r) => this.todoRow(r))),
      machines.length ? sec(t("sec.machines"), machines.map(machineRow)) : null,
      all.length ? sec(t("sec.optionalMods"), modsBody) : null,
      backupSec,
    ];

    // One primary action: install the chosen mods, else the first thing left to set up, else close.
    const later = out.filter((m) => m.choice === "later").length, never = out.filter((m) => m.choice === "never").length;
    let hint = null, primary;
    if (this.busy) {
      const step = this.step === "install" ? t("progress.copying") : this.current ? this.downloadStep(all) : t("progress.preparing");
      hint = h_flex().gap(8).items_center().text_size(12).text_color(th.muted).child(mark("working", 13)).child(step);
      primary = button("vh-primary", t("progress.installing"), () => {}, { kind: "primary", off: true });
    } else if (allIn) {
      hint = sub(t("progress.allActive")).text_size(12);
      primary = button("vh-primary", t("button.next"), (_e, cx) => { this.queue = []; cx.notify(); }, { kind: "primary", icon: "arrow-right" });
    } else if (toAdd.length && !source) {
      hint = sub(t("mods.hint", { add: toAdd.length, later, never })).text_size(12);
      primary = button("vh-primary", t("mods.installCount", { n: toAdd.length }), (_e, cx) => this.install(toAdd.map((m) => m.id), cx, this.unsavedAgents()), { kind: "primary" });
    } else if (open[0]?.go) {
      primary = button("vh-primary", open[0].primary ?? open[0].action, () => open[0].go(), { kind: "primary" });
    } else primary = button("vh-primary", t("button.close"), (_e, cx) => this.dismiss(cx), { kind: "primary" });
    const laterButton = primary && (toAdd.length || open.length) && !installScreen ? button("vh-later", t("button.later"), (_e, cx) => this.dismiss(cx), {}) : null;
    return this.ui.frame(header, body, footer(hint, laterButton, primary));
  }

  renderRemote(th) {
    const { head, frame, footer, para, button, chip, icon, mono } = this.ui;
    const { installed } = this.agentLists(), checkingNow = this.known === null || (this.agentsChecking && !installed.length);
    let state = t("remote.state", { machine: this.remote }), tone = th.accent, stateMark = null;
    if (checkingNow) { state = t("remote.checking", { machine: this.remote }); tone = th.muted; stateMark = "working"; }
    else if (!installed.length) tone = th.ansi3;
    const machineChip = h_flex().id("vh-machine-chip").flex_none().gap(5).items_center().h(22).px(8).rounded_full().border_1().border_color(th.foreground + "24").tooltip(t("remote.chip"))
      .child(icon("server", 11, th.dim)).child(div().font_family(mono).text_size(10.5).text_color(th.muted).child(this.remote));
    const header = head("server", state, tone, [machineChip], stateMark);
    const body = [para(t("remote.intro")), this.agentsCard(null, { remote: true })];
    const pick = this.picked(installed), main = this.mainOf(pick);
    let actions;
    if (checkingNow) actions = [button("vh-later", t("remote.later"), (_e, cx) => this.dismiss(cx), {})];
    else if (!installed.length) {
      actions = [button("vh-again", t("agents.checkAgain"), (_e, cx) => this.checkAgents(cx), { kind: "soft", icon: "refresh-cw" }),
        button("vh-primary", t("button.close"), (_e, cx) => this.applyAgents([], null, cx), { kind: "primary" })];
    } else {
      actions = [button("vh-later", t("remote.later"), (_e, cx) => this.dismiss(cx), {}),
        button("vh-primary", pick.length > 1 ? t("agents.use", { n: pick.length }) : t("agents.use", { n: 1, agent: installed.find((a) => a.key === pick[0])?.name ?? "" }),
          (_e, cx) => this.applyAgents(pick, main, cx), { kind: "primary", busy: this.applying, off: !pick.length, why: t("agents.noneChecked") })];
    }
    return frame(header, body, footer(...actions));
  }
}
