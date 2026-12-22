import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { exec, hc, theme, props, appHome, openOverlay, closeOverlay, checking, run, terminals, spaces, notify, window, shared, setShared, readTextFile, knownAgents } from "herdr";
import { t, loadStrings, lang } from "./i18n.js";

const PATHENV = "PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin";
// The shared setup: an installed copy (setup.json, written by its installer) checks and updates through its
// configure.py; the machine it is published from (.publish-repo) runs the published version.
// Python scripts, with brew's PATH on macOS/Linux so gh, git and az are found from the app.
// -X utf8: output in UTF-8, not the Windows code page (accents in errors were garbled).
const py = (script, args, timeout) => (window()?.platform === "windows"
  ? exec("python", ["-X", "utf8", script, ...args], { timeout })
  : exec("env", [PATHENV, "python3", "-X", "utf8", script, ...args], { timeout }));
const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } };
const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
const sh = (args) => py(`${appHome()}/bin/herdr-mod-update`, args, 180000);
// The setup's name: never translated.
const HERD = "Volchan's Herd";
// A catalogue entry's label or desc in the language shown (setup/mods.json: label_en, desc_en).
const loc = (m, k) => (lang() === "en" ? m[`${k}_en`] : null) ?? m[k];
const MOD_ICON = { filetree: "folder-tree", "git-graph": "git-branch", "stats-panel": "cpu", "session-bar": "panel-bottom", "pull-requests": "git-pull-request",
  "gh-project": "square-kanban", "devpod-controls": "container", "port-forward": "arrow-right-left", "calendar-day": "calendar", timesheet: "clock", "auto-title": "type", revive: "rotate-ccw" };

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%)
// and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = "mod-updates.modal";

function openModal(width, height, p) {
  // The veil already up (this mod's, another's, or one a window just closed is handing over) carries over to the
  // new window: one veil the whole time, no flash between two windows.
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const before = [modalId, shared(MODAL_KEY)?.modal, prev?.modal, props()?.overlay]; // props().overlay: the dialog it reopens from
  backdropId = veil ?? openOverlay({ mod: "mod-updates", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "mod-updates", kind: "window", width, height, props: { ...p, backdropId } });
  for (const id of new Set(before)) if (id && id !== modalId && id !== backdropId) closeOverlay(id);
  if (prev?.key && prev.key !== MODAL_KEY) setShared(prev.key, null);
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
  setShared("ui.modal", { key: MODAL_KEY, modal: modalId, backdrop: backdropId });
}

function closeModal(keepVeil = false) {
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
}

export default class ModUpdates extends View {
  init(_p, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(250, () => {
      // Kept while it is the veil of the open window, or for the moment a window hands it over to the next one.
      const u = shared("ui.modal"), id = props().overlay;
      if (u?.backdrop === id && (u.modal || (u.until ?? 0) > Date.now())) return;
      if (u?.backdrop === id) setShared("ui.modal", null);
      closeOverlay(id);
    });
    this.keys = cx.focus_handle();
    if (!checking() && !props()?.backdrop) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    if (props()?.bar && !checking()) cx.spawn((cx) => this.deliver(cx));
    if (props()?.backdrop || props()?.bar || (!props()?.modal && !checking())) return;
    if (props()?.modal) this.keys.focus();
    // rows: name -> last known status, then the fresh one ({ fresh }), or the failure kept beside it ({ failed }).
    this.names = []; this.rows = {}; this.upstream = {}; this.local = null; this.catalogue = []; this.doctor = null;
    this.sel = null; this.picked = false; this.details = {}; this.busy = null; this.error = null; this.results = {};
    this.setup = null; this.setupResult = null; this.choice = {}; this.added = new Map(); this.lastInstall = null;
    this.batch = { done: 0, total: 0 }; this.locks = {}; this.fixMenu = null;
    // The agents Herdr knows here, as Herdr's + menu last saw them until they are checked again.
    this.agents = shared("new-menu.agents")?.[""] ?? [];
    // "name@head" of each mod whose upstream diff has been on screen: only those can be updated.
    this.seen = new Set();
    if (checking()) return;
    this.start(cx);
  }

  // ---------- data ----------
  // Everything known without the network: the tracked mods, the setup's role and version, its catalogue.
  async readLocal() {
    const home = appHome();
    const up = await readJson(`${home}/upstream.json`);
    const answers = await readJson(`${home}/setup.json`);
    const publish = answers ? null : ((await readTextFile(`${home}/.publish-repo`).catch(() => null)) ?? "").trim() || null;
    // The proof is the setup's signing key, checked by the helper: a .publish-repo file alone doesn't make a publisher.
    const publisher = (await sh(["publisher"]).catch(() => null))?.code === 0;
    const clone = answers?.source ?? publish;
    const catalogue = clone ? await readJson(`${clone}/setup/mods.json`) : null;
    const version = answers?.version ?? (clone ? ((await readTextFile(`${clone}/VERSION`).catch(() => null)) ?? "").trim() : null);
    // Only a computer with that key merges external mods; elsewhere they come with the setup's updates, and a
    // quiet status empties the sidebar's list an older version left.
    if (!publisher) sh(["status"]).catch(() => null);
    return { mods: publisher ? up?.mods ?? null : {}, catalogue: catalogue?.optional ?? [], local: { role: answers ? "install" : publish ? "source" : null, clone, version, answers } };
  }

  async readDoctor() {
    if (!this.local?.clone) return null;
    try {
      const r = await py(`${this.local.clone}/setup/configure.py`, ["--doctor", "--home", appHome()], 60000);
      return Object.fromEntries(JSON.parse(r.stdout).mods.map((m) => [m.id, m]));
    } catch { return null; }
  }

  async status(names, fetch) {
    const r = await sh(["status", "--json", ...(fetch ? ["--fetch"] : []), ...names]);
    if (r.code !== 0) throw new Error(lastLine(r) || t("header.checkFailed"));
    return JSON.parse(r.stdout);
  }

  setupRun(args) { return py(`${this.local.clone}/setup/configure.py`, [...args, "--home", appHome()], 600000); }
  async checkSetupNow() {
    if (this.local?.role === "install") {
      const r = await this.setupRun(["--check"]);
      return r.code === 0 ? { role: "install", ...JSON.parse(r.stdout) } : { role: "install", error: lastLine(r) };
    }
    // The Mac publishes the setup: it always runs the published version, like every installed copy that is up to date.
    const v = this.local?.version || "?";
    return { role: "source", current: v, latest: v, update: false, notes: [], offer: [] };
  }

  // Two fetches on one repository cache would collide: each cache runs one job at a time.
  locked(cache, job) {
    const run = (this.locks[cache] ?? Promise.resolve()).then(job, job);
    this.locks[cache] = run.catch(() => {});
    return run;
  }

  cacheOf(name) { return this.upstream[name]?.cache ?? name; }

  // The rows appear at once from upstream.json, then with their last known state (no network), then each
  // origin's answer replaces its rows as it comes.
  start(cx) {
    cx.spawn(async (cx) => {
      const local = await this.readLocal();
      if (!local.mods) this.error = t("error.upstreamUnreadable");
      this.upstream = local.mods ?? {}; this.names = Object.keys(this.upstream); this.catalogue = local.catalogue; this.local = local.local;
      for (const name of this.names) this.rows[name] = { name };
      const applyKnown = (known) => { for (const r of known ?? []) if (!r.error && this.rows[r.name] && !this.rows[r.name].fresh && !this.rows[r.name].failed) this.rows[r.name] = { ...r, fresh: false, checking: true }; };
      // The list shows once, with the last known state, rather than empty, then bare, then known: that read is
      // local (well under a second); past 1 s the list shows without it and it fills in when it comes.
      const known = this.status(this.names, false).catch(() => []);
      const first = await Promise.race([known, cx.sleep(1000).then(() => null)]);
      applyKnown(first);
      this.ready = true;
      this.ensureSel(cx);
      this.recheck(cx);
      cx.notify();
      if (!first) cx.spawn(async (cx) => { applyKnown(await known); cx.notify(); });
      cx.spawn(async (cx) => { const doctor = await this.readDoctor(); this.doctor = doctor; cx.notify(); });
      cx.spawn(async (cx) => { const agents = await knownAgents().catch(() => null); if (agents) this.agents = agents; cx.notify(); });
    });
  }

  recheck(cx) {
    if (this.checking()) return;
    this.lastInstall = null;
    this.checkSetup(cx, true);
    this.checkMods(cx, this.names);
  }

  checking() { return this.batch.done < this.batch.total; }

  count(cx, n) {
    if (!this.checking()) this.batch = { done: 0, total: 0 };
    this.batch.total += n;
  }

  tick(cx, n) {
    this.batch.done += n;
    if (this.checking()) return;
    this.checkedAt = Date.now();
    // ponytail: the per-origin calls each rewrite pending.json; one quiet pass at the end keeps the sidebar's list whole.
    cx.spawn(async () => { await sh(["status", "--json"]).catch(() => null); });
  }

  checkSetup(cx, counted) {
    if (!this.local?.role) return;
    if (counted) this.count(cx, 1);
    cx.spawn(async (cx) => {
      let setup;
      try { setup = await this.checkSetupNow(); } catch (e) { setup = { role: this.local.role, error: String(e?.message ?? e) }; }
      if (!setup.error) setShared("setup.update", setup);
      this.setup = setup;
      if (counted) this.tick(cx, 1);
      this.ensureSel(cx);
      cx.notify();
    });
  }

  checkMods(cx, names) {
    if (!names.length) return;
    this.count(cx, names.length);
    const groups = {};
    for (const name of names) {
      (groups[this.cacheOf(name)] ??= []).push(name);
      // What was shown stays, greyed as last known, until this origin answers.
      this.rows[name] = { ...this.rows[name], name, checking: true, fresh: false, failed: null };
    }
    for (const [cache, group] of Object.entries(groups)) cx.spawn(async (cx) => {
      let out;
      try { out = await this.locked(cache, () => this.status(group, true)); } catch (e) { out = group.map((name) => ({ name, error: String(e?.message ?? e) })); }
      for (const r of out) {
        const prev = this.rows[r.name] ?? { name: r.name };
        if (r.error) { this.rows[r.name] = { ...prev, checking: false, failed: r.error }; continue; }
        this.rows[r.name] = { ...r, fresh: true };
        // A newer upstream head: what was read is stale, read it again.
        if (this.details[r.name]?.head && this.details[r.name].head !== r.head) delete this.details[r.name];
      }
      this.tick(cx, group.length);
      if (group.includes(this.sel)) this.fetchFor(this.sel, cx);
      cx.notify();
      for (const name of group) {
        const row = this.rows[name];
        if (!row.fresh || !row.update || !row.both || this.details[name]) continue;
        await this.fetchDetails(name);
        cx.notify();
      }
    });
  }

  // After an update, every row's local half (base, our patches) is read again; the origins were just fetched.
  async readKnown(names) {
    try { return await this.status(names, false); } catch { return []; }
  }

  applyKnown(out) {
    for (const r of out) {
      const prev = this.rows[r.name];
      if (r.error || !prev) continue;
      this.rows[r.name] = { ...r, fresh: prev.fresh, failed: prev.failed, checking: prev.checking };
    }
  }

  // The answers to the offered mods: Installer (default), Plus tard, Jamais.
  choiceOf(id) { return this.choice[id] ?? "add"; }
  choiceArgs(withLater) {
    const pick = (c) => (this.setup?.offer ?? []).filter((m) => this.choiceOf(m.id) === c).map((m) => m.id).join(",");
    return [...(pick("add") ? ["--add", pick("add")] : []), ...(pick("never") ? ["--never", pick("never")] : []), ...(withLater && pick("later") ? ["--later", pick("later")] : [])];
  }

  runSetup(cx, args) {
    if (this.busy) return;
    cx.spawn(async (cx) => { await this.setupTask(cx, args); this.checkSetup(cx); });
  }

  async setupTask(cx, args) {
    const adding = this.adding;
    const updated = !args || args.includes("--update");
    const before = { names: new Set(this.names), installed: this.doctor ? new Set(Object.values(this.doctor).filter((m) => m.installed).map((m) => m.id)) : null };
    this.busy = "setup"; this.setupResult = null; this.lastInstall = null; cx.notify();
    let result;
    try {
      const r = await this.setupRun(args ?? ["--update", ...this.choiceArgs()]);
      result = r.code === 0 ? { ok: true, text: lastLine(r) } : { ok: false, error: lastLine(r) };
    } catch (e) { result = { ok: false, error: String(e?.message ?? e) }; }
    Object.assign(result, { updated, adding, all: this.all, version: updated ? this.setup?.latest : this.setup?.current });
    if (!result.ok) { this.busy = null; this.setupResult = result; this.lastInstall = this.all ? null : result; cx.notify(); return; }
    setShared("setup.update", { ...this.setup, update: updated ? false : this.setup?.update, new: 0, current: result.version });
    // What the install brought: new tracked mods (checked at once) and new setup mods, listed under the setup.
    // Every await first: the view must never draw half of this.
    const local = await this.readLocal();
    const doctor = await this.readDoctor();
    const upstream = local.mods ?? this.upstream, names = Object.keys(upstream);
    const known = await this.readKnown(names);
    this.upstream = upstream; this.names = names; this.local = local.local; this.catalogue = local.catalogue; this.doctor = doctor ?? this.doctor;
    const fresh = names.filter((n) => !before.names.has(n));
    const installed = Object.values(doctor ?? {}).filter((m) => m.installed && (before.installed ? !before.installed.has(m.id) : m.id === adding)).map((m) => m.id);
    for (const name of [...fresh, ...installed]) if (!this.added.has(name)) this.added.set(name, updated ? "setup" : "catalogue");
    for (const name of fresh) this.rows[name] = { name };
    this.applyKnown(known);
    this.busy = null; this.setupResult = result; this.lastInstall = this.all ? null : { ...result, mods: [...fresh, ...installed.filter((n) => !fresh.includes(n))] };
    if (updated) this.choice = {};
    this.checkMods(cx, fresh);
    cx.notify();
  }

  // ---------- selection ----------
  // The setup's state, read for the list, the header and its pane.
  setupInfo() {
    const s = this.setup, source = (s?.role ?? this.local?.role) === "source";
    const offer = s?.offer ?? [];
    const needs = Boolean(s) && !s.error && (Boolean(s.update) || offer.length > 0);
    return { s, source, offer, needs, present: Boolean(this.local?.role) };
  }

  order() {
    const { present } = this.setupInfo();
    const added = [...this.added.keys()];
    return [...(present ? ["setup"] : []), ...added, ...this.names.filter((n) => !this.added.has(n))];
  }

  // The setup is shown first until the person picks something; a picked item stays while it is listed.
  ensureSel(cx) {
    const keys = this.order();
    if (!this.picked || !keys.includes(this.sel)) this.sel = keys[0] ?? null;
    this.fetchFor(this.sel, cx);
  }

  select(key, cx) {
    if (!key) return;
    this.sel = key; this.picked = true;
    this.fetchFor(key, cx);
    cx.notify();
  }

  move(delta, cx) {
    const keys = this.order();
    const i = Math.max(0, keys.indexOf(this.sel));
    this.select(keys[Math.min(keys.length - 1, Math.max(0, i + delta))], cx);
  }

  // A selected mod shows its upstream code once its origin answered: read it once per upstream head.
  fetchFor(name, cx) {
    const row = this.rows[name];
    if (!row?.fresh || !row.update || this.details[name] || this.results[name]?.ok) return;
    this.details[name] = { loading: true };
    cx.spawn(async (cx) => { await this.fetchDetails(name); cx.notify(); });
  }

  async fetchDetails(name) {
    this.details[name] = { loading: true };
    try {
      const r = await sh(["details", name]);
      this.details[name] = JSON.parse(r.stdout.trim().split("\n").pop());
    } catch (e) { this.details[name] = { error: String(e?.message ?? e) }; }
  }

  conflicting() {
    const names = new Set();
    for (const [name, d] of Object.entries(this.details)) if (d?.conflicts?.length) names.add(name);
    for (const [name, r] of Object.entries(this.results)) if (r && !r.ok && r.conflicts?.length) names.add(name);
    return [...names];
  }

  // The agents that can resolve a conflict here, the main one first: those chosen in Volchan's Herd (setup.json
  // on an installed copy, shared state on the source Mac), else every installed one Herdr knows.
  resolvers() {
    const installed = this.agents.filter((a) => a.installed && a.run?.length);
    const a = this.local?.answers;
    const choice = a?.agents ? { agents: a.agents, main: a.main_agent } : shared("herd.agents");
    const chosen = installed.filter((x) => choice?.agents?.includes(x.key));
    const list = chosen.length ? chosen : installed;
    const main = list.find((x) => x.key === choice?.main) ?? list[0];
    return main ? [main, ...list.filter((x) => x !== main)] : [];
  }

  // The agent starts on this computer's core (never the focused space's machine: space.new/tab.new go there) in the
  // app folder, in a window over this one, which stays open to check again once the merge is done. The window's
  // bar sends the neutral prompt as the first message once the agent is ready (after a trust dialog too).
  // kind "setup": files the setup's update staged in .merge/_setup; "update": mods from their origin.
  resolveWith(agent, names, cx, kind = "update", key) {
    if (this.starting) return;
    this.starting = key; cx.notify();
    cx.spawn(async (cx) => {
      const dir = `${appHome()}/prompts`;
      const en = lang() === "en" ? await readTextFile(`${dir}/resolve-${kind}-conflicts.en.md`).catch(() => null) : null;
      const prompt = en ?? (await readTextFile(`${dir}/resolve-${kind}-conflicts.md`).catch(() => null)) ?? "";
      const list = kind === "setup" ? t("prompt.conflictingFiles", { files: names.join(", ") }) : t("prompt.conflictingMods", { mods: names.join(", ") });
      const task = `${prompt.trim()}\n\n${list}\n`;
      let term = null, error = null;
      try {
        const r = await hc(["run", "--bg", "--json", "--no-parent", "--cwd", appHome(), ...agent.run]);
        term = r.code === 0 ? JSON.parse(r.stdout).address : null;
        if (!term) { try { error = JSON.parse(r.stderr).error.message; } catch { error = lastLine(r); } }
      } catch (e) { error = String(e?.message ?? e); }
      this.starting = null; cx.notify();
      if (!term) {
        notify({ title: t("resolve.startFailed", { agent: agent.name }), body: error, level: "error" });
        return;
      }
      // The window knows a terminal a moment after the core started it: open it once it is listed.
      for (let i = 0; i < 30 && !terminals().some((x) => x.address === term); i++) await cx.sleep(100);
      openOverlay({ kind: "window", width: 0.85, height: 0.85, layout: { type: "column", children: [
        { type: "block", size: { px: 44 }, content: { mod: "mod-updates", props: { bar: true, terminal: term, task, agent: agent.name } } },
        { type: "block", content: { terminal: term } }] } });
      run("pane.focus", { terminal: term });
      // Each time the agent stops working (and once it ends), the list checks again: its merge shows without a click.
      for (let was = null; ;) {
        const st = terminals().find((x) => x.address === term)?.status ?? "gone";
        if (was === "working" && st !== "working") this.recheck(cx);
        if (st === "gone") return;
        was = st;
        await cx.sleep(1000);
      }
    });
  }

  // The agent window's bar: the prompt goes in once the agent is idle or done (a trust dialog answered first).
  // It tries for as long as the window is open; the window closes itself when the agent ends.
  async deliver(cx) {
    const { terminal, task } = props();
    while (!this.sent) {
      const st = terminals().find((x) => x.address === terminal)?.status ?? null;
      if (st !== this.agentStatus) { this.agentStatus = st; cx.notify(); }
      if (st === "idle" || st === "done") this.sent = (await hc(["send", terminal, task]).catch(() => null))?.code === 0;
      if (!this.sent) await cx.sleep(500);
    }
    cx.notify();
  }

  renderBar() {
    const th = theme(), { terminal, agent, overlay } = props();
    const k = terminals().find((x) => x.address === terminal);
    const all = spaces(), home = [all.find((x) => x.active), ...all].find((x) => x && !x.machine);
    const [state, text] = this.sent ? ["success", t("agent.sent")] : this.agentStatus === "blocked" ? ["warning", t("agent.blocked", { agent })] : ["refreshing", t("agent.waiting", { agent })];
    const tone = { success: th.ansi2, warning: th.ansi3, refreshing: th.dim }[state];
    const ghost = (id, child, tip, onClick) => h_flex().id(id).h(26).px(8).gap(6).flex_none().items_center().rounded(6).text_size(12).text_color(th.muted).cursor_pointer()
      .hover((st) => st.bg(th.hover ?? th.foreground + "0d").text_color(th.foreground)).tooltip(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick).children([child].flat());
    return h_flex().id("mu-bar").size_full().px(12).gap(10).items_center().bg(th.popover ?? th.surface).border_b(1).border_color(th.border).cursor_grab()
      .when(Boolean(k?.program?.icon), (el) => el.child(div().size(20).flex_none().flex().items_center().justify_center().rounded(5).bg(th.foreground + "0d").border_1().border_color(th.foreground + "1f")
        .child(k.program.tint ? svg(k.program.icon).size(12).text_color(th.foreground) : image(k.program.icon).size(12))))
      .child(div().flex_none().text_size(13).font_semibold().child(t("resolve.with", { agent })))
      .child(h_flex().flex_1().min_w(0).gap(6).items_center()
        .child(svg(`state-icons/${state}.svg`).size(12).flex_none().text_color(state === "refreshing" ? th.working : tone))
        .child(div().min_w(0).truncate().text_size(11.5).text_color(tone).child(text)))
      .when(this.sent && Boolean(home), (el) => el.child(ghost("mu-bar-keep", [svg("mods/mod-updates/arrow-up-right.svg").size(13).flex_none(), t("agent.keep")], t("agent.keepWhy"), () => {
        if (!home.active) run("space.select", { id: home.id });
        run("terminal.keep", { terminal, place: "tab" });
        closeOverlay(overlay);
      })))
      .child(ghost("mu-bar-close", svg("mods/mod-updates/x.svg").size(14), t("agent.close", { agent }), () => closeOverlay(overlay)));
  }

  async runOne(name) {
    delete this.results[name]; delete this.details[name];
    try {
      const r = await this.locked(this.cacheOf(name), () => sh(["update", name, "--json"]));
      this.results[name] = JSON.parse(r.stdout.trim().split("\n").pop());
    } catch (e) { this.results[name] = { ok: false, conflicts: [], error: String(e?.message ?? e) }; }
  }

  update(names, cx, withSetup) {
    if (this.busy) return;
    this.all = names.length + (withSetup ? 1 : 0) > 1;
    this.lastInstall = null;
    cx.spawn(async (cx) => {
      if (withSetup) { this.adding = null; await this.setupTask(cx); }
      for (const name of names) {
        this.busy = name; cx.notify();
        await this.runOne(name);
      }
      this.applyKnown(await this.readKnown(this.names));
      this.busy = null; this.all = false;
      cx.notify();
      if (withSetup) this.checkSetup(cx);
    });
  }

  // The setup's catalogue, counted here: every optional mod this machine supports. It is shown and installed
  // in Volchan's Herd's window.
  catalogueEntries() {
    const { offer } = this.setupInfo(), doc = this.doctor, os = window()?.platform;
    const base = this.catalogue.filter((m) => doc?.[m.id]?.supported ?? (!m.os?.length || m.os.includes(os)));
    const next = offer.filter((m) => !base.some((b) => b.id === m.id));
    return [...base, ...next].map((m) => ({ ...m, label: loc(m, "label"), desc: loc(m, "desc"),
      installed: Boolean(doc?.[m.id]?.installed) || this.added.has(m.id), offered: offer.some((o) => o.id === m.id) }));
  }

  render() {
    if (props()?.bar) return this.renderBar();
    if (props()?.backdrop) return div().id("mu-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    // Opened as a dialog (the rail's button, mod.open): it measures the app and reopens itself as a window.
    if (!props()?.modal && !checking()) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) { this.reopened = true; openModal(900, 780, { modal: true }); }
      return div();
    }
    const th = theme(), close = () => closeModal();
    const mono = "JetBrainsMono Nerd Font", line = th.foreground + "14";
    const TONE = { success: th.ansi2, failed: th.ansi1, warning: th.ansi3, working: th.working, refreshing: th.working, refresh: th.accent, queued: th.dim, none: th.dim, info: th.accent };
    const mark = (state, size = 14) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(TONE[state]);
    const icon = (name, size, color) => svg(`mods/mod-updates/${name}.svg`).size(size).flex_none().text_color(color);
    const modIcon = (id) => MOD_ICON[id] ?? "package";
    const tile = (name, size, color) => div().size(size).flex_none().flex().items_center().justify_center().rounded(size > 30 ? 10 : 8).bg(color + "26").child(icon(name, Math.round(size / 2) + 1, color));
    const chip = (text, color, bg) => div().flex_none().px(7).py(1).rounded_full().text_size(11).font_semibold().text_color(color).bg(bg ?? color + "1f").child(text);
    // primary: the one action of the dialog; soft: the selected item's action; ghost: neutral.
    const button = (id, label, onClick, { kind, busy, icon: ic, sm, off, why } = {}) => div().id(id).h(sm ? 26 : 30).px(sm ? 10 : 14).gap(6).flex().items_center().flex_none().rounded(8).text_size(sm ? 12 : 12.5).font_semibold()
      .bg(kind === "primary" && !busy ? th.accent : kind === "soft" ? th.accent + "33" : th.foreground + "12")
      .text_color(kind === "primary" && !busy ? th.accent_foreground ?? th.background : th.foreground)
      .when(Boolean(off || busy), (el) => el.opacity(off ? 0.45 : 1).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off && !busy, (el) => el.cursor_pointer().hover((st) => st.opacity(0.9)).on_click(onClick))
      .when(Boolean(busy), (el) => el.child(mark("working", 12)))
      .when(Boolean(ic) && !busy, (el) => el.child(icon(ic, 13, kind === "soft" ? th.accent : th.foreground)))
      .child(label);
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? th.dim).child(text);
    const para = (text, color) => div().text_size(12.5).text_color(color ?? th.muted).whitespace_normal().line_height("18px").child(text);
    const note = (text) => sub(text).whitespace_normal().line_height("16px");
    const lbl = (text) => div().text_size(11).font_semibold().text_color(th.dim).child(text.toUpperCase());
    const sec = (label, ...children) => v_flex().flex_none().gap(8).child(lbl(label)).children(children.flat().filter(Boolean));
    const rule = () => div().flex_none().h(1).bg(line);
    const message = (color, state, title, text) => h_flex().flex_none().gap(10).items_start().px(12).py(10).rounded(8).bg(color + "14").border_1().border_color(color + "40")
      .child(div().pt(1).child(mark(state, 14)))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().text_size(11.5).font_semibold().text_color(color).child(title))
        .when(Boolean(text), (el) => el.child(div().text_size(11.5).text_color(th.muted).whitespace_normal().line_height("16px").child(text))));
    const paneHead = (title, subtitle, action, state) => h_flex().flex_none().gap(14).items_start()
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(h_flex().gap(10).items_center().when(Boolean(state), (el) => el.child(mark(state, 18)))
          .child(div().min_w(0).text_size(18).font_bold().truncate().child(title)))
        .when(subtitle != null, (el) => el.child(typeof subtitle === "string" ? para(subtitle) : subtitle)))
      .when(Boolean(action), (el) => el.child(action));
    const seg = (m) => h_flex().flex_none().gap(2).p(2).rounded(7).bg(th.foreground + "0d").children([["add", t("choice.add")], ["later", t("choice.later")], ["never", t("choice.never")]].map(([c, text]) => {
      const on = this.choiceOf(m.id) === c;
      return div().id(`mu-offer-${m.id}-${c}`).px(8).py(3).rounded(5).text_size(11).font_semibold()
        .when(on, (el) => el.bg((c === "never" ? th.ansi1 : th.accent) + "33").text_color(th.foreground))
        .when(!on, (el) => el.text_color(th.dim).cursor_pointer().hover((st) => st.text_color(th.foreground)).on_click((_e, cx) => { this.choice[m.id] = c; cx.notify(); }))
        .child(text);
    }));

    const info = this.setupInfo(), { s, source, offer } = info;
    const conflicts = this.conflicting(), keys = this.order();
    const rowOf = (name) => this.rows[name];
    const tracked = this.names.map(rowOf).filter(Boolean);
    const todo = tracked.filter((r) => r.fresh && r.update);
    const sel = keys.includes(this.sel) ? this.sel : keys[0] ?? null;
    // The selected mod's upstream code is on screen (its review or its conflict pane): that head counts as read.
    const selRow = rowOf(sel), selDet = this.details[sel];
    if (selRow?.fresh && selRow.update && !this.results[sel] && selDet?.diff && selDet.head === selRow.head && this.busy !== sel) this.seen.add(`${sel}@${selRow.head}`);
    const ready = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name]?.ok && this.seen.has(`${r.name}@${r.head}`));
    const setupUpdatable = Boolean(s?.update) && !s?.error && !(this.setupResult?.ok && this.setupResult.updated);
    const count = ready.length + (setupUpdatable ? 1 : 0);
    const checkingNow = this.checking();
    const cat = this.catalogueEntries(), catOut = cat.filter((m) => !m.installed), catNew = s?.new ?? 0;
    const catOthers = catOut.filter((m) => !m.offered).length;
    // Straight to Volchan's Herd's window and its backdrop, opened before this one closes: no dialog step, no flash.
    const openHerd = () => {
      // This window's veil stays up for Volchan's Herd: one veil the whole time.
      const veil = shared("ui.modal")?.backdrop ?? openOverlay({ mod: "volchan-herd", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
      const modal = openOverlay({ mod: "volchan-herd", kind: "window", width: 780, height: 760, props: { modal: true, backdropId: veil } });
      closeModal(true);
      setShared("volchan-herd.modal", { modal, backdrop: veil, remote: null });
      setShared("ui.modal", { key: "volchan-herd.modal", modal, backdrop: veil });
    };
    const applied = Boolean(this.setupResult?.ok && this.setupResult.updated);

    const ACTION = { "take upstream": [t("mod.action.new"), th.ansi2], merged: [t("mod.action.merged"), th.ansi4 ?? th.accent], same: [t("mod.action.same"), th.dim], "removed upstream": [t("mod.action.removed"), th.ansi3] };
    const diffTone = (l) => {
      if (l.startsWith("+++") || l.startsWith("---") || l.startsWith("diff ") || l.startsWith("index ")) return th.dim;
      if (l.startsWith("+")) return th.ansi2;
      if (l.startsWith("-")) return th.ansi1;
      if (l.startsWith("@@")) return th.ansi4 ?? th.accent;
      return th.muted;
    };

    const knownMeta = (r) => {
      if (r.update) return t("meta.upstreamChanged", { n: r.upstream_changed });
      if (r.patched != null) return r.patched ? t("meta.patched", { n: r.patched }) : t("meta.sameAsOrigin");
      return null;
    };
    const modInfo = (r) => {
      const res = this.results[r.name], det = this.details[r.name], busy = this.busy === r.name;
      const conflictFiles = det?.conflicts?.length ? det.conflicts : res && !res.ok && res.conflicts?.length ? res.conflicts : null;
      const reviewed = this.seen.has(`${r.name}@${r.head}`);
      const queued = this.all && ready.includes(r) && !res && !busy;
      let state = "refresh", meta, tag = null;
      if (busy) return { res, det, busy, state: "working", meta: t("row.running") };
      if (res?.ok) return { res, det, state: "success", meta: t("row.applied") };
      if (r.failed) return { res, det, state: "failed", meta: t("row.checkFailed") };
      if (!r.fresh) return { res, det, stale: true, state: "refreshing", meta: knownMeta(r) ?? t("row.checking"), tag: [t("chip.checking"), th.working] };
      if (!r.update && !res) return { res, det, state: "success", meta: knownMeta(r) };
      if (conflictFiles) { state = "warning"; meta = t("row.conflictOn", { files: conflictFiles.join(", ") }); }
      else if (res) { state = "failed"; meta = t("row.failedNothingApplied"); }
      else if (queued) { state = "queued"; meta = t("row.queued"); }
      else if (r.both > 0 && (!det || det.loading)) { state = "refreshing"; meta = t("row.lookingForConflicts"); }
      else {
        meta = det?.commits ? `${t("meta.commits", { n: det.commits.length })}, ${t("meta.files", { n: det.files.length })}` : t("meta.filesChanged", { n: r.upstream_changed });
        tag = reviewed ? [t("chip.reviewed"), th.ansi2] : [t("chip.toReview"), th.ansi3];
      }
      return { res, det, busy, conflictFiles, reviewed, queued, state, meta, tag };
    };
    const setupRow = () => {
      const res = this.setupResult, busy = this.busy === "setup";
      const notes = s?.notes?.length ?? 0;
      if (busy) return { state: "working", meta: this.adding ? t("setup.installing", { mod: this.adding }) : t("setup.updating") };
      if (applied) return { state: "success", meta: t("setup.appliedVersion", { version: res.version ?? s?.current }), done: true };
      if (res && !res.ok && !res.adding) return { state: "failed", meta: t("row.failedNothingApplied") };
      if (!s) return { state: "refreshing", meta: this.local?.version ? t("setup.versionChecking", { version: this.local.version }) : t("row.checking") };
      if (s.error) return { state: "failed", meta: t("row.checkFailed") };
      if (s.update || offer.length) {
        return { state: "refresh", meta: [s.update ? (notes > 1 ? t("setup.versions", { n: notes }) : t("setup.toVersion", { version: s.latest })) : null, offer.length ? t("setup.offered", { n: offer.length }) : null].filter(Boolean).join(", ") };
      }
      return { state: "success", meta: t("setup.upToDate", { version: s.current }) };
    };

    // ---------- list ----------
    const row = (key, state, name, meta, { tag, isNew, dim } = {}) => {
      const on = key === sel;
      return h_flex().id(`mu-row-${key}`).flex_none().h(40).px(10).gap(10).rounded(8).cursor_pointer()
        .when(on, (el) => el.bg(th.accent + "1f")).when(!on, (el) => el.hover((st) => st.bg(th.hover ?? th.foreground + "0d")))
        .on_click((_e, cx) => this.select(key, cx))
        .child(mark(state, 14))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_semibold().truncate().text_color(dim ? th.muted : th.foreground).child(name))
          .child(sub(meta).truncate()))
        .when(Boolean(isNew), (el) => el.child(chip(t("chip.new"), th.accent, th.accent + "33")))
        .when(Boolean(tag), (el) => el.child(chip(tag?.[0], tag?.[1])));
    };
    const modRow = (name) => {
      const r = rowOf(name), isNew = this.added.has(name);
      if (!r) return row(name, "success", name, t("row.installedActive"), { isNew });
      const x = modInfo(r);
      if (isNew && x.stale) return row(name, x.state, name, t("row.checking"), { isNew });
      return row(name, x.state, name, x.meta, { tag: x.tag, isNew, dim: x.stale });
    };
    const setupListRow = () => {
      const x = setupRow(), on = sel === "setup", hot = info.needs || Boolean(s?.error) || (this.setupResult && !this.setupResult.ok && !this.setupResult.adding);
      return h_flex().id("mu-row-setup").flex_none().mt(8).h(56).px(10).gap(10).rounded(10).cursor_pointer()
        .bg(on ? th.accent + "1f" : th.foreground + "0d").border_1().border_color(hot ? th.accent + "55" : th.foreground + "24")
        .when(!on, (el) => el.hover((st) => st.bg(th.hover ?? th.foreground + "14")))
        .on_click((_e, cx) => this.select("setup", cx))
        .child(mark(x.state, 16))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(13.5).font_bold().truncate().child(HERD))
          .child(sub(x.meta).truncate()))
        .when(Boolean(x.done), (el) => el.child(chip(t("chip.done"), th.accent, th.accent + "26")));
    };
    const catalogueRow = () => h_flex().id("mu-row-catalogue").flex_none().mt(4).h(40).px(10).gap(10).rounded(8).cursor_pointer()
        .hover((st) => st.bg(th.hover ?? th.foreground + "0d")).tooltip(t("setup.openHerd"))
        .on_click(() => openHerd())
        .child(icon("layout-grid", 14, catNew ? th.accent : th.dim))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_semibold().child(t("list.catalogue")))
          .child(sub(this.doctor ? `${t("list.mods", { n: cat.length })}, ${catOut.length ? t("list.notInstalled", { n: catOut.length }) : t("list.allInstalled")}` : t("list.mods", { n: cat.length })).truncate()))
        .when(catNew > 0, (el) => el.child(chip(t("list.newCount", { n: catNew }), th.accent, th.accent + "26")));
    const addedNames = [...this.added.keys()];
    const listed = this.names.filter((n) => !this.added.has(n));
    const list = v_flex().flex_none().gap(2)
      .when(info.present, (el) => el.child(setupListRow()))
      .when(this.catalogue.length > 0, (el) => el.child(catalogueRow()))
      .when(addedNames.length > 0, (el) => el.child(v_flex().flex_none().gap(2).mt(4).ml(18).pl(6).border_l(1).border_color(th.accent + "55").children(addedNames.map(modRow))))
      .when(listed.length > 0, (el) => el.child(lbl(t("list.tracked", { n: listed.length })).px(10).pt(12).pb(4)).children(listed.map(modRow)));

    // ---------- detail ----------
    const ago = this.checkedAt ? Math.round((Date.now() - this.checkedAt) / 60000) : null;
    const done = () => {
      const items = [...(applied ? [[HERD, t("setup.activeNoRestart", { version: this.setupResult.version ?? s?.current })]] : []),
        ...Object.entries(this.results).filter(([, r]) => r?.ok).map(([name, r]) => [name, t("setup.modApplied", { files: t("meta.files", { n: r.files }) })])];
      if (!items.length) return [];
      return [rule(), sec(t("setup.alreadyApplied"), items.map(([name, text]) => h_flex().gap(10).items_center().text_size(12.5)
        .child(mark("success", 13)).child(div().font_semibold().child(name)).child(div().flex_1().min_w(0).truncate().text_color(th.muted).child(text))))];
    };
    const catLine = (text) => h_flex().id("mu-to-catalogue").flex_none().gap(8).items_center().cursor_pointer().text_color(th.dim).hover((st) => st.text_color(th.foreground))
      .on_click(() => openHerd())
      .child(icon("layout-grid", 13, th.dim)).child(div().text_size(11.5).child(text));
    const addedLine = (name) => {
      const r = rowOf(name), e = cat.find((m) => m.id === name);
      let state = "success", text = t("setup.addedFollowsSetup");
      if (r && !r.fresh && !r.failed) { state = "refreshing"; text = t("setup.addedCheckingOrigin"); }
      else if (r) { const x = modInfo(r); state = x.state; text = t("setup.addedMeta", { meta: x.meta }); }
      return h_flex().id(`mu-added-${name}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10).bg(th.foreground + "0d").border_1().border_color(th.accent + "55").cursor_pointer()
        .on_click((_e, cx) => this.select(name, cx))
        .child(tile(modIcon(name), 28, th.accent))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(e?.label ?? name)).child(sub(text).truncate()))
        .child(mark(state, 14));
    };
    // The setup's files changed here: kept and merged at the update; same-line changes wait for an agent.
    const fileList = (files) => v_flex().gap(2).children(files.map((f) => div().font_family(mono).text_size(11.5).text_color(th.muted).truncate().child(f)));
    const localSec = () => {
      if (s?.conflicts?.length) return [message(th.ansi3, "warning", t("setup.localConflicts", { n: s.conflicts.length }), t("setup.localConflictsText")),
        sec(t("setup.localConflictFiles"), [fileList(s.conflicts), div().flex().child(fixButton("setup", this.resolvers(), s.conflicts))])];
      if (s?.edited?.length) return [sec(t("setup.localEdits"), [para(t(s.update ? "setup.localEditsText" : "setup.localEditsLater", { n: s.edited.length })), fileList(s.edited)])];
      return [];
    };
    // A note "Area: what changed" (French "Area : …") shows its area as a small label, the change beside it.
    const noteLine = (n) => {
      const m = /^([^:]{2,40}?)\s?:\s+(.+)$/.exec(n);
      const text = div().flex_1().min_w(0).text_size(12.5).whitespace_normal().line_height("18px").child(m ? m[2][0].toUpperCase() + m[2].slice(1) : n);
      if (!m) return text;
      return h_flex().gap(8).items_start()
        .child(div().flex_none().mt(1).px(6).py(1).rounded(4).bg(th.foreground + "0f").text_size(11).font_semibold().text_color(th.muted).child(m[1]))
        .child(text);
    };
    const setupPane = () => {
      const res = this.setupResult, busy = this.busy === "setup";
      const title = HERD;
      if (busy) return [paneHead(title, this.adding ? t("setup.installing", { mod: this.adding }) : t("setup.updating"), null, "working"),
        para(t("setup.backupThenApply"))];
      if (applied) {
        const mine = addedNames.filter((n) => this.added.get(n) === "setup");
        return [paneHead(title, t("setup.appliedPane"), null, "success"),
          ...(mine.length ? [sec(t("setup.addedByVersion"), mine.map(addedLine),
            note(t("setup.addedNote")))] : []),
          sec(t("setup.version"), div().font_family(mono).text_size(12.5).child(res.version ?? s?.current ?? "")), ...done()];
      }
      if (res && !res.ok && !res.adding) return [paneHead(title, para(t("row.failedNothingApplied"), th.ansi1), button("mu-setup-retry", t("setup.retry"), (_e, cx) => this.runSetup(cx), { kind: "soft", icon: "rotate-ccw", off: Boolean(this.busy), why: t("footer.busyWhy") }), "failed"),
        ...(s?.conflicts?.length ? [] : [message(th.ansi1, "failed", t("setup.updateFailed"), res.error)]), ...localSec(), ...done()];
      if (!s) return [paneHead(title, t("setup.checkingPublished"), null, "refreshing"),
        sec(t("setup.installed"), div().font_family(mono).text_size(12.5).child(this.local?.version || "?")),
        sec(t("setup.beforeMods"), para(t("setup.beforeModsText"))),
        sec(t("setup.meanwhile"), para(t("setup.meanwhileText")))];
      if (s.error) return [paneHead(title, null, button("mu-setup-check", t("setup.checkAgain"), (_e, cx) => this.checkSetup(cx), { kind: "soft", icon: "refresh-cw" }), "failed"),
        message(th.ansi1, "failed", t("setup.cannotCheck"), s.error)];
      if (!s.update && !offer.length) {
        return [paneHead(title, t("setup.upToDate", { version: s.current }), null, "success"),
          sec(t("setup.installed"), div().font_family(mono).text_size(12.5).child(t("setup.checkedWhen", { version: s.current, when: ago === null || ago < 1 ? t("setup.justNow") : t("setup.minAgo", { n: ago }) }))),
          ...(this.catalogue.length ? [sec(t("setup.setupMods"), para(this.doctor ? t("setup.installedCount", { n: cat.length - catOut.length, rest: catOut.length ? t("setup.othersInCatalogue", { n: catOut.length }) : t("setup.allSetupModsInstalled") }) : t("setup.modsInCatalogue", { n: cat.length })),
            div().flex().child(button("mu-open-cat", t("setup.openCatalogue"), () => openHerd(), { sm: true, icon: "layout-grid" })))] : []), ...done()];
      }
      const answered = !s.update && offer.length > 0;
      let action = null;
      if (s.update) action = button("mu-setup", t("setup.update"), (_e, cx) => { this.adding = null; this.runSetup(cx); }, { kind: "soft", off: Boolean(this.busy), why: t("footer.busyWhy") });
      else if (answered) action = button("mu-setup-apply", t("setup.applyChoices"), (_e, cx) => { this.adding = null; this.runSetup(cx, this.choiceArgs(true)); }, { kind: "soft", off: Boolean(this.busy), why: t("footer.busyWhy") });
      const jump = h_flex().gap(6).font_family(mono).text_size(12.5).text_color(th.muted).child(s.current).child(div().text_color(th.dim).child(t("setup.to"))).child(div().text_color(th.accent).font_semibold().child(s.latest));
      const notes = (s.notes ?? []).filter((v) => v.notes.length);
      return [paneHead(title, s.update ? jump : `${s.current}, ${t("setup.offered", { n: offer.length })}`, action), ...localSec(),
        ...(s.update && notes.length ? [sec(t("setup.whatChanges"), notes.map((v) => h_flex().gap(12).items_start()
          .child(div().flex_none().w(104).pt(1).font_family(mono).text_size(11.5).text_color(th.dim).child(v.version))
          .child(v_flex().flex_1().min_w(0).gap(4).children(v.notes.map(noteLine)))))] : []),
        ...(offer.length ? [sec(s.update ? t("setup.newWithVersion") : t("setup.offeredMods"),
          offer.map((m) => h_flex().gap(12).items_center().px(12).py(10).rounded(10).bg(th.foreground + "0d").border_1().border_color(th.accent + "55")
            .child(tile(modIcon(m.id), 28, th.accent))
            .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(m.id)).child(div().text_size(11.5).text_color(th.dim).whitespace_normal().child(loc(m, "desc"))))
            .child(seg(m))),
          note(s.update ? t("setup.offerNoteUpdate") : t("setup.offerNote")))] : []),
        ...(catOthers ? [catLine(t("setup.othersInCatalogueLine", { n: catOthers }))] : []),
        ...done()];
    };
    const commitsOf = (d) => {
      const shown = d.commits.slice(0, 6);
      return [...shown.map((c) => h_flex().gap(10).items_start().text_size(12.5)
        .child(div().flex_none().w(58).pt(1).font_family(mono).text_size(11).text_color(th.dim).child(c.sha))
        .child(div().flex_1().min_w(0).truncate().child(c.subject))
        .child(div().flex_none().text_size(11.5).text_color(th.dim).child(c.date))),
        ...(d.commits.length > shown.length ? [sub(t("mod.andOthers", { n: d.commits.length - shown.length }))] : [])];
    };
    const filesOf = (d) => h_flex().flex_wrap().gap_x(16).gap_y(6).children(d.files.slice(0, 12).map((f) => {
      const [text, color] = f.action.startsWith("CONFLICT") ? [t("mod.action.conflict"), th.ansi1] : (ACTION[f.action] ?? [f.action, th.dim]);
      return h_flex().gap(6).items_center().child(div().font_family(mono).text_size(12).child(f.file)).child(div().text_size(11).font_semibold().text_color(color).child(text));
    })).when(d.files.length > 12, (el) => el.child(sub(t("mod.andOthers", { n: d.files.length - 12 }))));
    const diffBlock = (d, label, reviewed, footnote) => v_flex().flex_none().gap(8)
      .child(h_flex().flex_none().gap(8).items_center().child(lbl(label).flex_1())
        .when(reviewed, (el) => el.child(h_flex().gap(5).items_center().text_size(11.5).text_color(th.ansi2).child(icon("eye", 13, th.ansi2)).child(t("mod.reviewed")))))
      .child(v_flex().flex_none().px(10).py(8).rounded(8).bg(th.background)
        .child(v_flex().flex_none().font_family(mono).text_size(11).line_height("16px")
          .children((d.diff ?? []).map((l) => div().whitespace_normal().text_color(diffTone(l)).child(l || " ")))
          .when(!d.diff?.length, (el) => el.child(sub(t("mod.noCodeChange"))))
          .when(d.diff_more > 0, (el) => el.child(div().mt(4).text_color(th.dim).child(t("mod.moreLines", { n: d.diff_more }))))))
      .child(sub(footnote).flex_none().whitespace_normal());
    const originSecs = (r) => {
      const up = this.upstream?.[r.name];
      return [sec(t("mod.origin"), div().font_family(mono).text_size(12).text_color(th.foreground).whitespace_normal().child(up ? `${up.repo.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "")} · ${up.path}` : t("mod.unknown"))),
        sec(t("mod.copiedVersion"), div().font_family(mono).text_size(12).text_color(th.muted).child((r.base ?? up?.base ?? "").slice(0, 7) || "?")),
        ...(r.patched != null ? [sec(t("mod.setupChanges"), para(r.patched ? t("mod.patchedFiles", { n: r.patched }) : t("mod.noPatch")))] : [])];
    };
    // Resolve a conflict with the main agent; the chevron lists the others. One agent: no chevron. None: disabled.
    const agentIcon = (a) => div().size(20).flex_none().flex().items_center().justify_center().rounded(5).bg(a.tile ?? th.foreground + "0d").border_1().border_color(th.foreground + "1f")
      .when(Boolean(a.icon), (el) => el.child(a.tint ? svg(a.icon).size(12).text_color(a.color ?? th.foreground) : image(a.icon).size(12)));
    const fixButton = (key, agents, names) => {
      const [main, ...others] = agents;
      if (!main) return button(`mu-fix-${key}`, t("resolve.withAgent"), () => {}, { kind: "soft", icon: "sparkles", off: true, why: t("resolve.noAgentWhy") });
      const go = (a) => (_e, cx) => { this.fixMenu = null; this.resolveWith(a, names, cx, key === "setup" ? "setup" : "update", key); };
      const one = button(`mu-fix-${key}`, t("resolve.with", { agent: main.name }), go(main), { kind: "soft", icon: "sparkles", busy: this.starting === key });
      if (!others.length) return one;
      const open = this.fixMenu === key;
      const menu = v_flex().w(260).p(4).rounded(10).bg(th.popover ?? th.surface).border_1().border_color(th.foreground + "24").shadow_lg()
        .child(div().px(8).pt(4).pb(6).text_size(11).font_semibold().text_color(th.dim).child(t("resolve.otherAgent")))
        .children(others.map((a) => h_flex().id(`mu-fix-${key}-${a.key}`).h(32).px(8).gap(10).items_center().rounded(6).cursor_pointer()
          .hover((st) => st.bg(th.hover ?? th.foreground + "0d")).on_click(go(a))
          .child(agentIcon(a)).child(div().text_size(12.5).child(a.name))));
      const chevron = div().id(`mu-fix-more-${key}`).h(30).w(28).flex().items_center().justify_center().rounded_r(8).bg(th.accent + "33").border_l(1).border_color(th.background + "80")
        .cursor_pointer().hover((st) => st.opacity(0.9)).tooltip(t("resolve.otherAgent"))
        .on_click((_e, cx) => { this.fixMenu = open ? null : key; cx.notify(); })
        .child(icon(open ? "chevron-up" : "chevron-down", 13, th.accent));
      return Popup.new(`mu-fix-pop-${key}`, h_flex().flex_none().items_center().child(one.rounded_l(8).rounded_r(0)).child(chevron))
        .anchor("top_right").when(open, (el) => el.content(div().pt(4).child(menu)));
    };
    // A mod's pane: it scrolls with the rest of the detail, its diff at full length.
    const modPane = (r) => {
      const x = modInfo(r), { res, det } = x;
      const recheck = (_e, cx) => this.checkMods(cx, this.names.filter((n) => this.cacheOf(n) === this.cacheOf(r.name) && (n === r.name || this.rows[n]?.failed)));
      if (r.failed && !x.busy && !res) {
        const known = knownMeta(r);
        return { items: [paneHead(r.name, para(t("mod.checkFailed"), th.ansi1), button(`mu-recheck-${r.name}`, t("mod.retry"), recheck, { kind: "soft", icon: "rotate-ccw", off: Boolean(r.checking) }), "failed"),
          message(th.ansi1, "failed", t("mod.originDown"), t("mod.originDownText", { error: /^@\w+$/.test(r.failed) ? t(`helper.${r.failed.slice(1)}`) : r.failed })),
          ...(known ? [sec(t("mod.lastKnown"), h_flex().gap(8).items_center().child(mark(r.update ? "refresh" : "success", 13)).child(para(t("mod.lastKnownKept", { known }))))] : []),
          ...originSecs(r)] };
      }
      if (x.stale) {
        return { items: [paneHead(r.name, t("mod.checkingOrigin"), null, "refreshing"),
          ...(r.patched != null ? [message(th.working, "refreshing", t("mod.lastKnownShown"), t("mod.lastKnownShownText")),
            ...(r.update ? [sec(t("mod.lastKnown"), para(knownMeta(r)))] : [])] : []), ...originSecs(r)] };
      }
      if (!r.update && !res) {
        return { items: [paneHead(r.name, t("mod.upToDate"), null, "success"), ...originSecs(r)] };
      }
      const parts = [t("meta.upstreamChanged", { n: r.upstream_changed }),
        r.patched ? t("meta.patchedKept", { n: r.patched }) : null,
        r.both ? t("meta.bothSides", { n: r.both }) : null].filter(Boolean).join(", ");
      if (x.busy) return { items: [paneHead(r.name, t("mod.updating"), null, "working"), para(t("mod.updatingText"))] };
      if (res?.ok) return { items: [paneHead(r.name, t("mod.filesUpdated", { n: res.files }), null, "success"),
        ...(res.backup ? [sec(t("mod.backupKept"), div().font_family(mono).text_size(11.5).text_color(th.muted).whitespace_normal().child(res.backup))] : [])] };
      if (x.queued) return { items: [paneHead(r.name, t("mod.queued"), null, "queued")] };
      if (x.conflictFiles) {
        const agents = this.resolvers();
        const items = [paneHead(r.name, para(t("mod.conflictOn", { files: x.conflictFiles.join(", ") }), th.ansi3), fixButton(r.name, agents, [r.name]), "warning"),
          agents.length ? div().max_w(560).child(para(t("resolve.text", { agent: agents[0].name })))
            : h_flex().gap(8).items_center().child(mark("info", 13)).child(sub(t("resolve.noAgentWhy")).text_size(12.5))];
        if (res) items.push(sub(t("mod.setAsideIn", { path: `~/.config/herdr-app/.merge/${r.name}` })).font_family(mono));
        if (!det?.diff) return { items };
        return { items: [...items, sec(t("mod.whatChangesCount", { commits: t("meta.commits", { n: det.commits.length }) }), commitsOf(det)), sec(t("mod.files"), filesOf(det)),
          diffBlock(det, t("mod.originCode"), false, t("mod.conflictFootnote"))] };
      }
      if (res) {
        const retry = button(`mu-retry-${r.name}`, t("mod.retry"), (_e, cx) => { delete this.results[r.name]; if (x.reviewed) this.update([r.name], cx); else this.fetchFor(r.name, cx); cx.notify(); }, { kind: "soft", icon: "rotate-ccw", off: Boolean(this.busy), why: t("footer.busyWhy") });
        return { items: [paneHead(r.name, para(t("mod.failed"), th.ansi1), retry, "failed"),
          message(th.ansi1, "failed", t("mod.updateStopped"), res.error ?? t("mod.unknownError")),
          para(t("mod.backupUnused")), ...done()] };
      }
      if (!det || det.loading) return { items: [paneHead(r.name, parts, button(`mu-${r.name}`, t("mod.readingCode"), () => {}, { busy: true })), sub(t("mod.readingOriginCode"))] };
      if (det.error) return { items: [paneHead(r.name, parts, null, "failed"), message(th.ansi1, "failed", t("mod.cannotReadCode"), det.error)] };
      const go = button(`mu-${r.name}`, t("mod.update"), (_e, cx) => this.update([r.name], cx), { kind: "soft", off: Boolean(this.busy) || !x.reviewed, why: this.busy ? t("footer.busyWhy") : t("mod.codeFirstWhy") });
      return { items: [paneHead(r.name, parts, go),
        sec(det.commits.length ? t("mod.whatChangesCount", { commits: t("meta.commits", { n: det.commits.length }) }) : t("mod.whatChanges"), det.commits.length ? commitsOf(det) : [sub(t("mod.noCommit"))]),
        sec(t("mod.files"), filesOf(det)),
        diffBlock(det, t("mod.codeToMerge"), x.reviewed, t("mod.mergeFootnote"))] };
    };
    // A setup mod installed in this session without an origin of its own.
    const installedPane = (name) => {
      const e = cat.find((m) => m.id === name);
      return [paneHead(e?.label ?? name, t("mod.installedPane"), null, "success"),
        ...(e?.desc ? [sec(t("mod.whatItDoes"), para(e.desc[0].toUpperCase() + e.desc.slice(1), th.foreground))] : []),
        sec(t("mod.updates"), para(t("mod.noOwnOrigin")))];
    };
    let pane;
    if (sel === "setup") pane = { items: setupPane() };
    else if (selRow?.patched != null || selRow?.failed || (selRow && this.upstream[sel])) pane = modPane(selRow);
    else if (sel) pane = { items: installedPane(sel) };
    else pane = { items: [] };
    if (this.error) pane.items.unshift(message(th.ansi1, "failed", t("error.cannotReadState"), this.error));
    const detail = v_flex().id(`mu-detail-${sel}`).flex_1().min_w(0).h_full().overflow_y_scrollbar().child(v_flex().flex_none().px(24).py(20).gap(18).children(pane.items));

    // ---------- header ----------
    const fromAll = this.setupResult?.all ? this.setupResult : null;
    const okN = Object.values(this.results).filter((r) => r?.ok).length + (fromAll?.ok ? 1 : 0);
    const failN = Object.values(this.results).filter((r) => r && !r.ok && !r.conflicts?.length).length + (fromAll && !fromAll.ok ? 1 : 0);
    const waiting = todo.filter((r) => !this.results[r.name] && this.busy !== r.name).length;
    const available = todo.length + (setupUpdatable ? 1 : 0);
    const failedChecks = tracked.filter((r) => r.failed).length + (s?.error ? 1 : 0);
    const li = this.lastInstall, liChecking = (li?.mods ?? []).some((n) => rowOf(n) && !rowOf(n).fresh && !rowOf(n).failed);
    let headline = t("header.allUpToDate"), tone = th.muted;
    if (!this.ready) headline = "";
    else if (this.error) { headline = t("header.checkFailed"); tone = th.ansi1; }
    else if (this.busy || okN || failN) {
      headline = [okN ? t("header.applied", { n: okN }) : null, failN ? t("header.failures", { n: failN }) : null, this.busy ? t("header.oneRunning") : null,
        !this.busy && waiting ? t("header.remaining", { n: waiting }) : null].filter(Boolean).join(", ");
      tone = this.busy ? th.working : failN ? th.ansi1 : th.ansi2;
    } else if (li && !li.ok) {
      headline = li.adding ? t("header.installFailed", { mod: li.adding }) : t("header.setupUpdateFailed"); tone = th.ansi1;
    } else if (li?.ok && (li.updated || li.mods?.length)) {
      const names = li.mods ?? [];
      if (li.updated) headline = names.length ? t("header.setupAppliedAdded", { n: names.length, mods: names.join(", ") }) + (liChecking ? t("header.andChecking") : "") : t("header.setupApplied");
      else headline = t("header.installed", { n: names.length, mods: names.join(", ") }) + (liChecking ? t("header.checkingOrigin") : "");
      tone = th.ansi2;
    } else if (checkingNow) {
      const found = todo.length + (setupUpdatable ? 1 : 0);
      headline = found ? t("header.foundChecking", { n: found }) : t("header.checkingItems", { n: this.batch.total });
      tone = found ? th.accent : th.working;
    } else if (conflicts.length) {
      const other = available - conflicts.length;
      headline = [t("header.conflicts", { n: conflicts.length }), other > 0 ? t("header.ready", { n: other }) : null, failedChecks ? t("header.checksFailed", { n: failedChecks }) : null].filter(Boolean).join(", "); tone = th.ansi3;
    } else if (available || failedChecks) {
      headline = [available ? t("header.available", { n: available }) : null, failedChecks ? t("header.checksFailed", { n: failedChecks }) : null].filter(Boolean).join(", ");
      tone = available ? th.accent : th.ansi3;
    } else if (info.needs) { headline = t("header.newMods"); tone = th.accent; }
    let meta = null;
    if (checkingNow) meta = t("header.progress", { done: this.batch.done, total: this.batch.total });
    else if (ago !== null) meta = ago < 1 ? t("header.checkedNow") : t("header.checkedAgo", { n: ago });
    const iconButton = (id, child, tip, onClick) => div().id(id).size(28).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((st) => st.bg(th.hover ?? th.foreground + "0d")).tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick).child(child);

    // ---------- footer ----------
    const unread = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name] && !this.seen.has(`${r.name}@${r.head}`)).map((r) => r.name);
    let hint = "";
    if (conflicts.length && count) hint = t("footer.setAside", { n: conflicts.length, mods: conflicts.join(", ") });
    else if (unread.length) hint = t("footer.unread", { n: unread.length, mods: unread.join(", ") });
    else if (count) hint = t("footer.allReviewed");
    else if (checkingNow) hint = t("footer.foundAddedHere");
    const calmFooter = !this.busy && !checkingNow && count === 0 && unread.length === 0 && this.ready;
    const footer = h_flex().flex_none().px(20).py(12).gap(10).items_center().border_t(1).border_color(line)
      .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(th.dim)
        .child(div().px(5).rounded(5).border_1().border_color(th.foreground + "24").font_family(mono).text_size(10.5).child(t("footer.esc"))).child(t("footer.toClose")))
      .child(div().flex_1())
      .when(Boolean(this.busy), (el) => el.child(h_flex().gap(8).items_center().text_size(12.5).text_color(th.muted)
        .child(mark("working", 13)).child(this.busy === "setup" && this.adding ? t("footer.installing", { mod: this.adding }) : t("footer.updating", { name: this.busy === "setup" ? HERD : this.busy }))))
      .when(!this.busy && Boolean(hint), (el) => el.child(sub(hint).text_size(12)))
      .when(calmFooter, (el) => el.child(button("mu-close", t("footer.close"), () => close(), {})))
      .when(!calmFooter && this.ready, (el) => el.child(button("mu-all", count && !this.busy ? t("footer.updateAllCount", { n: count }) : t("footer.updateAll"),
        (_e, cx) => this.update(ready.map((r) => r.name), cx, setupUpdatable),
        { kind: "primary", off: Boolean(this.busy) || count === 0, why: this.busy ? t("footer.busyWhy") : t("footer.reviewWhy") })));

    // Esc closes it, arrows move the selection. Only a press on the header moves the window: the header marks
    // its presses (children see them first), the root stops every other one.
    return v_flex().id("mod-updates").size_full().min_h(0).bg(th.popover ?? th.surface).text_color(th.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if (e.key === "up" || e.key === "down") this.move(e.key === "down" ? 1 : -1, cx);
        else return;
        cx.stop_propagation();
      })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .child(h_flex().id("mu-head").flex_none().px(20).py(14).items_center().gap(10).border_b(1).border_color(line).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(18).font_bold().child(t("header.title")))
          .child(div().text_size(12.5).text_color(tone).truncate().child(headline)))
        .when(Boolean(meta), (el) => el.child(div().font_family(mono).text_size(10.5).text_color(th.dim).child(meta)))
        .child(iconButton("mu-check", checkingNow ? mark("refreshing", 14) : icon("refresh-cw", 14, th.muted), checkingNow ? t("header.checking") : t("header.checkAgain"),
          (_e, cx) => { if (!this.checking() && !this.busy) { this.recheck(cx); cx.notify(); } }))
        .child(iconButton("x-close", icon("x", 14, th.muted), t("header.close"), () => close())))
      .child(h_flex().flex_1().min_h(0).items_stretch()
        .child(v_flex().id("mu-list").w(292).h_full().flex_none().px(8).pb(10).bg(th.background + "80").border_r(1).border_color(line).overflow_y_scrollbar().when(this.ready, (el) => el.child(list)))
        .child(this.ready ? detail : div().flex_1()))
      .child(footer);
  }
}
