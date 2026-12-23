import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Popup, InputState, Input, ScrollHandle, TextView } from "gpui-base";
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
// The agent resolving a conflict, in a terminal of its own in the background: { key, term, agent, what, task, sent,
// worked }. Shared, so a reopened Updates follows it again.
const AGENT_KEY = "mod-updates.agent";
// The last state shown (mods, their known status, the setup's role): the next window opens on it at once, then checks.
const CACHE_KEY = "mod-updates.cache";
const SETUP_MERGE = ".merge/_setup";
// "owner/repo", whatever the host (github.com, file:// for a local origin).
const repoName = (repo) => repo.replace(/\.git$/, "").split("/").slice(-2).join("/");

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
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
  for (const id of new Set(ids)) if (id && id !== veil) closeOverlay(id);
  modalId = backdropId = null;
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
    this.keys = cx.focus_handle(); this.logScroll = ScrollHandle.new();
    if (!checking() && !props()?.backdrop) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    if (props()?.backdrop || (!props()?.modal && !checking())) return;
    if (props()?.modal) this.keys.focus();
    // The answer to the agent, typed here and sent to its terminal.
    this.answer = InputState.new({ placeholder: t("agent.answerHint") });
    this.answer.on("submit", (_e, cx) => this.sendAnswer(cx));
    this.answer.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.answer.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    // rows: name -> last known status, then the fresh one ({ fresh }), or the failure kept beside it ({ failed }).
    this.names = []; this.rows = {}; this.upstream = {}; this.local = null; this.catalogue = []; this.doctor = null;
    this.sel = null; this.picked = false; this.details = {}; this.busy = null; this.error = null; this.results = {};
    this.setup = null; this.setupResult = null; this.choice = {}; this.added = new Map();
    this.batch = { done: 0, total: 0 }; this.locks = {}; this.fixMenu = null; this.agentRun = null; this.publisher = null; this.summaries = {};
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
    return { publisher, mods: publisher ? up?.mods ?? null : {}, catalogue: catalogue?.optional ?? [], local: { role: answers ? "install" : publish ? "source" : null, clone, version, answers } };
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
      if (r.code !== 0) return { role: "install", error: lastLine(r) };
      const s = { role: "install", ...JSON.parse(r.stdout) };
      // The files an agent merged in .merge/_setup: ready once no conflict marker is left.
      if (s.conflicts?.length) {
        const texts = await Promise.all(s.conflicts.map((f) => readTextFile(`${appHome()}/${SETUP_MERGE}/${f}`).catch(() => null)));
        s.merged = texts.every((x) => x != null && !x.includes("<<<<<<< local"));
      }
      return s;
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

  saveCache() {
    const rows = Object.fromEntries(this.names.map((n) => { const { fresh, checking, failed, ...r } = this.rows[n] ?? { name: n }; return [n, r]; }));
    setShared(CACHE_KEY, { publisher: this.publisher, local: this.local && { ...this.local, answers: null }, upstream: this.upstream, catalogue: this.catalogue, rows, checkedAt: this.checkedAt ?? null });
  }

  // What the merge agent wrote before closing its terminal: .merge/<mod>.summary.md (_setup for the setup).
  readSummaries(cx) {
    cx.spawn(async (cx) => {
      const keys = [...this.names, "_setup"];
      const texts = await Promise.all(keys.map((k) => readTextFile(`${appHome()}/.merge/${k.replace(":", "-")}.summary.md`).catch(() => null)));
      this.summaries = Object.fromEntries(keys.map((k, i) => [k === "_setup" ? "setup" : k, texts[i]?.trim() || null]));
      cx.notify();
    });
  }

  // The rows appear at once from upstream.json, then with their last known state (no network), then each
  // origin's answer replaces its rows as it comes.
  start(cx) {
    // The last state shown comes first, greyed as last known: never an empty window while Python starts (Windows).
    const c = shared(CACHE_KEY);
    if (c?.upstream) {
      this.publisher = c.publisher; this.local = c.local; this.upstream = c.upstream; this.catalogue = c.catalogue ?? [];
      this.names = Object.keys(this.upstream);
      for (const name of this.names) this.rows[name] = { ...(c.rows?.[name] ?? { name }), fresh: false, checking: true };
      this.checkedAt = c.checkedAt ?? null;
      this.ready = true; this.warming = true;
      this.ensureSel(cx);
    }
    cx.spawn(async (cx) => {
      const local = await this.readLocal();
      if (!local.mods) this.error = t("error.upstreamUnreadable");
      this.upstream = local.mods ?? {}; this.names = Object.keys(this.upstream); this.catalogue = local.catalogue; this.local = local.local; this.publisher = local.publisher;
      this.rows = Object.fromEntries(this.names.map((name) => [name, this.rows[name] ?? { name }]));
      this.readSummaries(cx);
      // An agent started from an earlier Updates window may still be merging: follow it again.
      const ar = shared(AGENT_KEY);
      if (ar && terminals().some((x) => x.address === ar.term)) { this.agentRun = ar; this.watchAgent(cx); }
      const applyKnown = (known) => { for (const r of known ?? []) if (!r.error && this.rows[r.name] && !this.rows[r.name].fresh && !this.rows[r.name].failed) this.rows[r.name] = { ...r, fresh: false, checking: true }; };
      // The last known state, read locally (over a second on Windows), before the origins are asked.
      const known = this.status(this.names, false).catch(() => []);
      const first = await known;
      applyKnown(first);
      this.ready = true; this.warming = false;
      this.saveCache();
      this.ensureSel(cx);
      this.recheck(cx);
      cx.notify();
      cx.spawn(async (cx) => { const doctor = await this.readDoctor(); this.doctor = doctor; cx.notify(); });
      cx.spawn(async (cx) => { const agents = await knownAgents().catch(() => null); if (agents) this.agents = agents; cx.notify(); });
    });
  }

  recheck(cx) {
    if (this.checking()) return;
    // The publisher runs the published setup: only installs check it.
    if (!this.publisher) this.checkSetup(cx, true);
    this.checkMods(cx, this.names);
  }

  // warming: the cached state is on screen and the first check hasn't started yet.
  checking() { return Boolean(this.warming) || this.batch.done < this.batch.total; }

  count(cx, n) {
    if (!this.checking()) this.batch = { done: 0, total: 0 };
    this.batch.total += n;
  }

  tick(cx, n) {
    this.batch.done += n;
    if (this.checking()) return;
    this.checkedAt = Date.now();
    this.saveCache();
    this.readSummaries(cx);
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
        this.dropStale(r, prev);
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

  // A newer upstream head, or a merge done meanwhile (an agent's): what was read is stale, read it again.
  dropStale(r, prev) {
    if (this.details[r.name] && (this.details[r.name].head !== r.head || this.details[r.name].base !== r.base || !r.update)) delete this.details[r.name];
    if (this.results[r.name] && !this.results[r.name].ok && (!r.update || prev.base !== r.base)) delete this.results[r.name];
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
    this.busy = "setup"; this.setupResult = null; cx.notify();
    let result;
    try {
      const r = await this.setupRun(args ?? ["--update", ...this.choiceArgs()]);
      result = r.code === 0 ? { ok: true, text: lastLine(r) } : { ok: false, error: lastLine(r) };
    } catch (e) { result = { ok: false, error: String(e?.message ?? e) }; }
    Object.assign(result, { updated, adding, all: this.all, version: updated ? this.setup?.latest : this.setup?.current });
    if (!result.ok) { this.busy = null; this.setupResult = result; cx.notify(); return; }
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
    this.busy = null; this.setupResult = result;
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

  // The publisher's list, in the order mods need the person: to handle, check failed, done here, up to date.
  groupOf(name) {
    const r = this.rows[name], res = this.results[name];
    if (res?.ok) return "done";
    if (!r) return "todo";
    if (r.failed && !res && this.busy !== name) return "failed";
    if (!r.fresh) return r.update || r.patched == null ? "todo" : "ok";
    return r.update || res ? "todo" : "ok";
  }

  groups() {
    const g = { todo: [], failed: [], done: [], ok: [] };
    for (const name of this.names) g[this.groupOf(name)].push(name);
    return g;
  }

  order() {
    if (!this.publisher) return [];
    const g = this.groups();
    return [...g.todo, ...g.failed, ...g.done, ...g.ok];
  }

  // The first mod to handle is shown until the person picks one; a picked mod stays while it is listed.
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

  // What the agent gets for one mod: its conflict, its origin, the upstream commits and the setup's merge note for it.
  async modContext(name) {
    const up = this.upstream[name] ?? {}, row = this.rows[name] ?? {}, det = this.details[name] ?? {}, res = this.results[name];
    const files = det.conflicts?.length ? det.conflicts : res?.conflicts ?? [];
    const path = `merge-notes/${name.replace(":", "-")}.md`;
    const note = (await readTextFile(`${appHome()}/${path}`).catch(() => null))?.trim();
    const short = (x) => (x ?? "?").slice(0, 7);
    return [t("prompt.mod", { mod: name }),
      t("prompt.origin", { repo: up.repo ?? "?", path: up.path ?? "?" }),
      t("prompt.range", { base: short(row.base ?? up.base), head: short(row.head) }),
      t("prompt.files", { files: files.join(", ") || "?" }),
      ...(det.commits?.length ? [t("prompt.commits"), ...det.commits.map((c) => `- ${c.sha} ${c.subject}`)] : []),
      "",
      note ? `${t("prompt.note", { path })}\n\n${note}` : t("prompt.noNote", { path })].join("\n");
  }

  // The first message: the prompt in the language shown, then the setup's files or the mod's context.
  async taskFor(key) {
    const kind = key === "setup" ? "setup" : "update", dir = `${appHome()}/prompts`;
    const en = lang() === "en" ? await readTextFile(`${dir}/resolve-${kind}-conflicts.en.md`).catch(() => null) : null;
    const prompt = en ?? (await readTextFile(`${dir}/resolve-${kind}-conflicts.md`).catch(() => null)) ?? "";
    const context = kind === "setup" ? t("prompt.conflictingFiles", { files: (this.setup?.conflicts ?? []).join(", ") }) : await this.modContext(key);
    return `${prompt.trim()}\n\n${context}\n`;
  }

  // The agent starts on this computer's core (never the focused space's machine: space.new/tab.new go there) in the
  // app folder, in a terminal of its own in the background: no window. Its pane here shows what it prints, takes an
  // answer when it asks, and Updates checks again once its terminal ends (it ends its session when done).
  // key "setup": files the setup's update staged in .merge/_setup; a mod's name: that mod from its origin.
  resolveWith(agent, key, cx) {
    if (this.starting) return;
    this.starting = key; cx.notify();
    cx.spawn(async (cx) => {
      const task = await this.taskFor(key);
      let term = null, error = null;
      // Claude Code and Codex take the first message as an argument: it starts at once, nothing to paste.
      const direct = ["claude", "codex"].includes(agent.key);
      try {
        const r = await hc(["run", "--bg", "--json", "--no-parent", "--cwd", appHome(), ...agent.run, ...(direct ? [task] : [])]);
        term = r.code === 0 ? JSON.parse(r.stdout).address : null;
        if (!term) { try { error = JSON.parse(r.stderr).error.message; } catch { error = lastLine(r); } }
      } catch (e) { error = String(e?.message ?? e); }
      this.starting = null; cx.notify();
      if (!term) {
        notify({ title: t("resolve.startFailed", { agent: agent.name }), body: error, level: "error" });
        return;
      }
      this.agentRun = { key, term, agent: agent.name, what: key === "setup" ? HERD : key, task, sent: direct };
      setShared(AGENT_KEY, this.agentRun);
      if (key !== "setup") this.select(key, cx);
      this.watchAgent(cx);
      cx.notify();
    });
  }

  // The agent's own terminal, over the current tab (keep it as a tab or close it there): Updates steps aside.
  openTerminal() {
    const r = this.agentRun;
    if (!r) return;
    closeModal();
    run("terminal.peek", { terminal: r.term });
  }

  stopAgent() {
    const r = this.agentRun;
    if (r) hc(["kill", r.term]).catch(() => null);
  }

  sendAnswer(cx) {
    const r = this.agentRun, text = this.answer.value().trim();
    if (!r || !text) return;
    this.answer.set_value("");
    r.asking = false; r.output = [...(r.output ?? []), `> ${text}`];
    cx.notify();
    hc(["send", r.term, text]).catch(() => null);
  }

  // The end of what the agent printed, without the input box and status lines its screen draws around it.
  async readOutput(term) {
    const r = await hc(["read", term, "--lines", "400"]).catch(() => null);
    if (r?.code !== 0) return null;
    // hc's own notes ("[hc] only its screen: it is working…") aren't the agent's output.
    const chrome = /^\s*([│╭╰╮╯─━▔▁]|⏵⏵|\? for shortcuts|❯\s*$|\[hc\] )/;
    return r.stdout.split(/\r?\n/).map((l) => l.replace(/\s+$/, "")).filter((l) => l && !chrome.test(l) && !/^[─━\s]+$/.test(l)).slice(-400);
  }

  // The view follows the output until it's scrolled up, and again once it's back at the end.
  followLog(n) {
    const sc = this.logScroll, y = sc.offset().y;
    if (y < (this.logY ?? 0) - 2) this.follow = false;
    if (y + sc.viewport_size().height >= sc.content_size().height - 24) this.follow = true;
    this.logY = y;
    if (this.follow !== false && n) sc.scroll_to_item(n - 1);
  }

  // Follows the agent: its output, its questions, and one check once its terminal ends.
  watchAgent(cx) {
    const ar = this.agentRun;
    const upPath = `${appHome()}/upstream.json`;
    cx.spawn(async (cx) => {
      // A merge ends with upstream.json moving to the new base: that, read every second, shows it whatever the
      // agent's status says or whichever check is still running.
      let up = await readTextFile(upPath).catch(() => null);
      // A terminal the window doesn't list yet is starting (slower on Windows), not gone.
      const since = Date.now();
      for (let was = null, seen = false, tick = 0; this.agentRun === ar;) {
        const now = await readTextFile(upPath).catch(() => null);
        if (now !== up) {
          up = now;
          const known = await this.readKnown(this.names);
          for (const r of known) {
            const prev = this.rows[r.name];
            if (r.error || !prev) continue;
            this.rows[r.name] = { ...r, fresh: true, failed: null, checking: prev.checking };
            this.dropStale(r, prev);
          }
          this.ensureSel(cx);
          cx.notify();
        }
        const term = terminals().find((x) => x.address === ar.term);
        seen ||= Boolean(term);
        // Listed without a status yet (Windows, before the agent draws): starting, not gone.
        const live = term && (term.state ?? "live") === "live";
        const st = live ? term.status ?? "starting" : seen || Date.now() - since > 60000 ? "gone" : "starting";
        if (st !== ar.status) { ar.status = st; cx.notify(); }
        if (was === "working" && st !== "working" && !ar.worked) { ar.worked = true; setShared(AGENT_KEY, { ...shared(AGENT_KEY), worked: true }); }
        // An agent without a first-message argument gets the prompt pasted once ready; a long paste can swallow the
        // Enter sent with it (Claude Code on Windows), so one more Enter if it isn't working 3 s later.
        if (!ar.sent && (st === "idle" || st === "done")) {
          ar.sent = (await hc(["send", ar.term, ar.task]).catch(() => null))?.code === 0;
          if (ar.sent) {
            setShared(AGENT_KEY, { ...shared(AGENT_KEY), sent: true });
            await cx.sleep(3000);
            if (terminals().find((x) => x.address === ar.term)?.status !== "working") await hc(["keys", ar.term, "enter"]).catch(() => null);
          }
        }
        // Done or blocked while its terminal still runs: it asks something (it ends its session once finished).
        const asking = ar.sent && ar.worked && (st === "done" || st === "idle" || st === "blocked");
        if (asking !== Boolean(ar.asking)) { ar.asking = asking; cx.notify(); }
        if (st !== "gone" && (tick++ % 2 === 0 || asking)) {
          const out = await this.readOutput(ar.term);
          if (out && out.join("\n") !== (ar.output ?? []).join("\n")) { ar.output = out; this.followLog(out.length); cx.notify(); }
        }
        // One check once its terminal has ended (after a check already running, which read the files before).
        if (st === "gone") {
          this.agentRun = null;
          if (shared(AGENT_KEY)?.term === ar.term) setShared(AGENT_KEY, null);
          cx.spawn(async (cx) => { while (this.checking()) await cx.sleep(500); this.recheck(cx); cx.notify(); });
          cx.notify();
          return;
        }
        was = st;
        await cx.sleep(1000);
      }
    });
  }

  // Merging while the agent's terminal runs: it ends its session once done.
  resolving(key) {
    const ar = this.agentRun;
    return Boolean(ar) && ar.key === key;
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
    if (props()?.backdrop) return div().id("mu-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    // Opened as a dialog (the rail's button, mod.open): it measures the app and reopens itself as a window.
    if (!props()?.modal && !checking()) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) { this.reopened = true; openModal(0.8, 0.85, { modal: true }); }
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
    // primary: the one action of the window; soft: the selected item's action; ghost: no fill; else neutral.
    const button = (id, label, onClick, { kind, busy, icon: ic, sm, off, why } = {}) => div().id(id).h(sm ? 26 : 30).px(sm ? 10 : 14).gap(6).flex().items_center().flex_none().rounded(8).text_size(sm ? 12 : 12.5).font_semibold()
      .when(kind !== "ghost", (el) => el.bg(kind === "primary" && !busy ? th.accent : kind === "soft" ? th.accent + "33" : th.foreground + "12"))
      .text_color(kind === "primary" && !busy ? th.accent_foreground ?? th.background : kind === "ghost" ? th.muted : th.foreground)
      .when(Boolean(off || busy), (el) => el.opacity(off ? 0.45 : 1).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off && !busy, (el) => el.cursor_pointer().hover((st) => (kind === "ghost" ? st.bg(th.hover ?? th.foreground + "0d").text_color(th.foreground) : st.opacity(0.9))).on_click(onClick))
      .when(Boolean(busy), (el) => el.child(mark("working", 12)))
      .when(Boolean(ic) && !busy, (el) => el.child(icon(ic, 13, kind === "soft" ? th.accent : kind === "ghost" ? th.muted : th.foreground)))
      .child(label);
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? th.dim).child(text);
    const para = (text, color) => div().text_size(12.5).text_color(color ?? th.muted).whitespace_normal().line_height("18px").child(text);
    const note = (text) => sub(text).whitespace_normal().line_height("16px");
    const lbl = (text) => div().text_size(11).font_semibold().text_color(th.dim).child(text.toUpperCase());
    const sec = (label, ...children) => v_flex().flex_none().gap(8).child(lbl(label)).children(children.flat().filter(Boolean));
    const rule = () => div().flex_none().h(1).bg(line);
    // The agent writes its summary in Markdown.
    const summaryOf = (text) => div().flex_none().text_size(12.5).text_color(th.muted).line_height("18px").child(TextView.markdown(`mu-summary-${this.sel}`, text).selectable(true).raw_html(false));
    const message = (color, state, title, text, ...extra) => h_flex().flex_none().gap(10).items_start().px(12).py(10).rounded(8).bg(color + "14").border_1().border_color(color + "40")
      .child(div().pt(1).child(mark(state, 14)))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().text_size(11.5).font_semibold().text_color(color).whitespace_normal().child(title))
        .when(Boolean(text), (el) => el.child(div().text_size(11.5).text_color(th.muted).whitespace_normal().line_height("16px").child(text)))
        .children(extra.filter(Boolean).map((x) => div().mt(5).child(x))));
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
    const fileLines = (files, ic, color) => v_flex().flex_none().gap(3).children(files.map((f) => h_flex().gap(7).items_center()
      .child(icon(ic, 12, th.dim)).child(div().min_w(0).truncate().font_family(mono).text_size(11.5).text_color(color ?? th.muted).child(f))));
    const iconButton = (id, child, tip, onClick) => div().id(id).size(28).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((st) => st.bg(th.hover ?? th.foreground + "0d")).tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick).child(child);
    // The agent at work in the background: what it prints, the answer it waits for, its terminal, stop.
    // An output line as colored runs, in Claude Code's colors: hc read gives the screen's text only, so they come
    // from its marks (message and tool-call dots, results, diff lines, the working line, answers sent from here).
    const outLine = (l, inResult) => {
      const fg = th.foreground;
      if (l.startsWith("> ")) return { bg: th.foreground + "14", runs: [{ text: l, color: fg }] };
      const m = /^(\s*)([⏺●•])(\s+)(.*)$/.exec(l);
      if (m) {
        const call = /^([A-Za-z][\w.-]*)(\(.*)$/.exec(m[4]);
        return { runs: [{ text: m[1] }, { text: m[2], color: call ? th.ansi2 : fg }, { text: m[3] },
          ...(call ? [{ text: call[1], color: fg, bold: true }, { text: call[2], color: fg }] : [{ text: m[4], color: fg }])] };
      }
      const diff = /^(\s*\d+\s*)([+-])(\s.*)$/.exec(l);
      if (diff) return { bg: (diff[2] === "+" ? th.ansi2 : th.ansi1) + "2e", runs: [{ text: diff[1], color: th.muted }, { text: diff[2] + diff[3], color: fg }] };
      // A result, and the lines it carries on with (indented, unmarked).
      if (/^\s*[⎿└]/.test(l) || (inResult && /^\s{4,}\S/.test(l))) return { result: true, runs: [{ text: l, color: /\berror\b/i.test(l) ? th.ansi1 : th.muted }] };
      // The working line while it works (its verb ends on "…"); once done it reads "Worked for …", dim.
      const spin = /^(\s*[✻✽✶✳✢·*]\s+\S+…)(.*)$/.exec(l);
      if (spin) return { runs: [{ text: spin[1], color: th.ansi3 }, { text: spin[2], color: th.muted }] };
      if (/^\s*[✻✽✶✳✢·*]\s/.test(l)) return { runs: [{ text: l, color: th.muted }] };
      if (/^\s*☒/.test(l)) return { runs: [{ text: l, color: th.muted }] };
      if (/^\s*◼/.test(l)) return { runs: [{ text: l, color: fg, bold: true }] };
      return { runs: [{ text: l, color: fg }] };
    };
    const STATE = { working: [th.accent, "working", "agent.stateWorking"], asking: [th.ansi3, "warning", "agent.stateAsking"], starting: [th.muted, "queued", "agent.stateStarting"] };
    // The agent at work in the background, shown like the setup's install consoles: its output, colored, the
    // answer it waits for in a band above it, then its terminal and stop.
    const agentPanel = (key, fill = true) => {
      const r = this.agentRun;
      if (!r || r.key !== key) return [];
      const out = r.output ?? [], asking = Boolean(r.asking);
      const [tone, mark, word] = STATE[asking ? "asking" : r.status === "working" ? "working" : "starting"];
      const copied = this.copied === r.term;
      const head = h_flex().h(38).flex_none().px(14).gap(14).items_center().border_b(1).border_color(th.foreground + "0f")
        .child(svg("mods/mod-updates/square-terminal.svg").size(13).flex_none().text_color(th.muted))
        .child(h_flex().h_full().px(4).gap(7).items_center().border_b_2().border_color(th.accent).text_size(12).font_semibold().text_color(th.foreground)
          .child(svg(`state-icons/${mark}.svg`).size(11).flex_none().text_color(tone)).child(t("agent.output", { agent: r.agent })))
        .child(div().flex_1())
        .child(div().font_family(mono).text_size(11).text_color(th.muted).child(t("agent.lines", { n: out.length })))
        .child(h_flex().id("mu-copy").flex_none().h(24).px(7).gap(5).items_center().rounded(6).cursor_pointer().text_size(11.5).font_semibold()
          .text_color(copied ? th.ansi2 : th.muted).hover((st) => st.bg(th.foreground + "12").text_color(th.foreground))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => {
            cx.write_to_clipboard(out.join("\n"));
            this.copied = r.term; cx.notify();
            cx.timer.after(1500, (cx) => { this.copied = null; cx.notify(); });
          })
          .child(icon(copied ? "check" : "copy", 12, copied ? th.ansi2 : th.dim)).child(copied ? t("agent.copied") : t("agent.copy")))
        .child(h_flex().gap(5).items_center().px(8).py(1).rounded_full().bg(tone + "1f").text_size(11).font_semibold().text_color(tone)
          .child(svg(`state-icons/${mark}.svg`).size(11).flex_none().text_color(tone)).child(t(word)));
      const band = h_flex().flex_none().px(16).py(10).gap(10).items_center().bg(th.ansi3 + "12").border_b(1).border_color(th.foreground + "0f")
        .child(v_flex().flex_1().min_w(0).text_size(12).line_height("16px")
          .child(div().font_semibold().text_color(th.ansi3).child(t(r.status === "blocked" ? "agent.blockedTitle" : "agent.askingTitle", { agent: r.agent })))
          .child(div().whitespace_normal().text_color(th.muted).child(t("agent.askingText"))))
        .child(div().id("mu-answer").w(240).h(30).flex_none().px(10).flex().items_center().rounded(7).bg(th.foreground + "0d").border_1().border_color(this.typing ? th.accent : th.foreground + "24").cursor_text()
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Input.new(this.answer).flex_1().text_size(12.5).text_color(th.foreground)))
        .child(button("mu-answer-send", t("agent.send"), (_e, cx) => this.sendAnswer(cx), { kind: "primary", sm: true }));
      const log = v_flex().id("mu-log").when(fill, (el) => el.flex_1().min_h(0)).when(!fill, (el) => el.h(360)).px(18).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).overflow_y_scrollbar().track_scroll(this.logScroll)
        .font_family(mono).text_size(11.5).line_height("18px")
        .children(out.length
          ? out.reduce((acc, l) => [...acc, outLine(l, Boolean(acc.at(-1)?.result))], []).map((o, i) => h_flex().id(`mu-lg-${i}`).w_full().min_w(0).flex_wrap().when(Boolean(o.bg), (el) => el.bg(o.bg)).children(o.runs.map((g) => div().max_w_full().whitespace_normal()
            .text_color(g.color ?? th.foreground).when(Boolean(g.bold), (el) => el.font_semibold()).when(Boolean(g.dim), (el) => el.opacity(0.7)).child(g.text))))
          : [div().text_color(th.dim).child(t("agent.starting", { agent: r.agent }))]);
      const box = v_flex().id("mu-console").when(fill, (el) => el.flex_1().min_h(240)).when(!fill, (el) => el.flex_none()).rounded(10).border_1().border_color(th.foreground + "14").bg(th.background).overflow_hidden()
        .child(head).when(asking, (el) => el.child(band)).child(v_flex().flex_1().min_h(0).py(14).child(log));
      return [box,
        h_flex().flex_none().gap(8)
          .child(button(`mu-term-${key}`, t("agent.openTerminal"), () => this.openTerminal(), { sm: true, icon: "terminal" }))
          .child(button(`mu-stop-${key}`, t("agent.stop"), () => this.stopAgent(), { sm: true, kind: "ghost", icon: "x" }))];
    };
    const showAgent = (id) => button(id, t("agent.openTerminal"), () => this.openTerminal(), { sm: true, icon: "terminal" });
    // Resolve with the main agent; the chevron lists the others. One agent: no chevron. None: disabled.
    const agentIcon = (a) => div().size(20).flex_none().flex().items_center().justify_center().rounded(5).bg(a.tile ?? th.foreground + "0d").border_1().border_color(th.foreground + "1f")
      .when(Boolean(a.icon), (el) => el.child(a.tint ? svg(a.icon).size(12).text_color(a.color ?? th.foreground) : image(a.icon).size(12)));
    const fixButton = (key, label, none) => {
      const [main, ...others] = this.resolvers();
      if (!main) return button(`mu-fix-${key}`, none, () => {}, { kind: "soft", icon: "sparkles", off: true, why: t("resolve.noAgentWhy") });
      const go = (a) => (_e, cx) => { this.fixMenu = null; this.resolveWith(a, key, cx); };
      const one = button(`mu-fix-${key}`, label(main.name), go(main), { kind: "soft", icon: "sparkles", busy: this.starting === key });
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
    const footerBar = (...right) => h_flex().flex_none().px(20).py(12).gap(10).items_center().border_t(1).border_color(line)
      .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(th.dim)
        .child(div().px(5).rounded(5).border_1().border_color(th.foreground + "24").font_family(mono).text_size(10.5).child(t("footer.esc"))).child(t("footer.toClose")))
      .child(div().flex_1())
      .children(right.flat().filter(Boolean));
    const hintOf = (text, state) => h_flex().flex_none().gap(6).items_center().text_size(12).text_color(th.dim).when(Boolean(state), (el) => el.child(mark(state, 12))).child(text);
    const busyHint = () => h_flex().gap(8).items_center().text_size(12.5).text_color(th.muted)
      .child(mark("working", 13)).child(this.busy === "setup" && this.adding ? t("footer.installing", { mod: this.adding }) : t("footer.updating", { name: this.busy === "setup" ? HERD : this.busy }));
    const ago = this.checkedAt ? Math.round((Date.now() - this.checkedAt) / 60000) : null;
    const when = ago === null || ago < 1 ? t("setup.justNow") : t("setup.minAgo", { n: ago });
    const checkingNow = this.checking();
    let meta = null;
    if (checkingNow) meta = this.publisher ? t("header.progress", { done: this.batch.done, total: this.batch.total }) : t("chip.checking");
    else if (ago !== null) meta = ago < 1 ? t("header.checkedNow") : t("header.checkedAgo", { n: ago });
    const header = (headline, tone) => h_flex().id("mu-head").flex_none().px(20).py(14).items_center().gap(10).border_b(1).border_color(line).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().gap(10).items_center().child(div().text_size(18).font_bold().child(t("header.title")))
          .when(Boolean(this.publisher), (el) => el.child(h_flex().id("mu-publisher").flex_none().gap(5).items_center().px(8).py(2).rounded_full().bg(th.accent + "26")
            .text_size(11).font_semibold().text_color(th.accent).tooltip(t("header.publisherWhy")).child(icon("key-round", 12, th.accent)).child(t("header.publisher")))
            // The publisher has no setup row: its published version shows beside the chip.
            .when(Boolean(this.local?.version), (el) => el.child(div().flex_none().font_family(mono).text_size(11).text_color(th.dim).child(this.local.version)))))
        .child(div().text_size(12.5).text_color(tone).truncate().child(headline)))
      .when(Boolean(meta), (el) => el.child(div().font_family(mono).text_size(10.5).text_color(th.dim).child(meta)))
      .child(iconButton("mu-check", checkingNow ? mark("refreshing", 14) : icon("refresh-cw", 14, th.muted), checkingNow ? t("header.checking") : t("header.checkAgain"),
        (_e, cx) => { if (!this.checking() && !this.busy) { this.recheck(cx); cx.notify(); } }))
      .child(iconButton("x-close", icon("x", 14, th.muted), t("header.close"), () => close()));
    // Esc closes it, arrows move the selection. Only a press on the header moves the window: the header marks
    // its presses (children see them first), the root stops every other one.
    const frame = (head, body, foot) => v_flex().id("mod-updates").size_full().min_h(0).bg(th.popover ?? th.surface).text_color(th.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if (e.key === "up" || e.key === "down") this.move(e.key === "down" ? 1 : -1, cx);
        else return;
        cx.stop_propagation();
      })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .child(head).child(body).child(foot ?? div());
    if (!this.ready) return frame(header(t("chip.checking"), th.working), div().flex_1(), footerBar());

    const info = this.setupInfo(), { s, offer } = info;
    const applied = Boolean(this.setupResult?.ok && this.setupResult.updated);
    const cat = this.catalogueEntries(), catOut = cat.filter((m) => !m.installed);
    const catOthers = catOut.filter((m) => !m.offered).length;
    // Straight to Volchan's Herd's window (its Mods section, the catalogue) and its backdrop, opened before this one closes: no dialog step, no flash.
    const openHerd = () => {
      // This window's veil stays up for Volchan's Herd: one veil the whole time.
      const veil = shared("ui.modal")?.backdrop ?? openOverlay({ mod: "volchan-herd", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
      // 960 x 720, smaller only when the app is: its size from the rail's foot (islands-workspace-chrome), as the rail opens it.
      const v = shared("app.viewport") ?? { width: 1440, height: 900 }, width = Math.min(960, v.width - 40);
      const modal = openOverlay({ mod: "volchan-herd", kind: "window", width, height: Math.min(720, v.height - 40), props: { modal: true, page: "mods", backdropId: veil, width } });
      closeModal(true);
      setShared("volchan-herd.modal", { modal, backdrop: veil, remote: null });
      setShared("ui.modal", { key: "volchan-herd.modal", modal, backdrop: veil });
    };
    if (!this.publisher) return this.renderInstall({ th, mono, mark, icon, tile, button, sub, para, note, sec, message, seg, fileLines, showAgent, fixButton, footerBar, hintOf, busyHint, header, frame, modIcon, info, applied, cat, catOut, catOthers, openHerd, when, summaryOf, agentPanel });

    // ---------- publisher: the external mods, list + detail ----------
    const conflicts = this.conflicting(), keys = this.order();
    const rowOf = (name) => this.rows[name];
    const tracked = this.names.map(rowOf).filter(Boolean);
    const todo = tracked.filter((r) => r.fresh && r.update);
    const sel = keys.includes(this.sel) ? this.sel : keys[0] ?? null;
    // The selected mod's upstream code is on screen (its review or its conflict pane): that head counts as read.
    const selRow = rowOf(sel), selDet = this.details[sel];
    if (selRow?.fresh && selRow.update && !this.results[sel] && selDet?.diff && selDet.head === selRow.head && this.busy !== sel) this.seen.add(`${sel}@${selRow.head}`);
    const ready = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name]?.ok && this.seen.has(`${r.name}@${r.head}`));
    const count = ready.length;
    const ar = this.agentRun;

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
      if (this.resolving(r.name)) return { res, det, conflictFiles, resolving: true, state: "working", meta: t("row.resolving", { agent: ar.agent, files: (conflictFiles ?? []).join(", ") }) };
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

    // ---------- list ----------
    const row = (key, state, name, meta, { tag, dim } = {}) => {
      const on = key === sel;
      return h_flex().id(`mu-row-${key}`).flex_none().h(40).px(10).gap(10).rounded(8).cursor_pointer()
        .when(on, (el) => el.bg(th.accent + "1f")).when(!on, (el) => el.hover((st) => st.bg(th.hover ?? th.foreground + "0d")))
        .on_click((_e, cx) => this.select(key, cx))
        .child(mark(state, 14))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_semibold().truncate().text_color(dim ? th.muted : th.foreground).child(name))
          .child(sub(meta ?? "").truncate()))
        .when(Boolean(tag), (el) => el.child(chip(tag?.[0], tag?.[1])));
    };
    const modRow = (name) => {
      const r = rowOf(name) ?? { name, fresh: false }, x = modInfo(r);
      return row(name, x.state, name, x.meta, { tag: x.tag, dim: x.stale });
    };
    const g = this.groups();
    let first = true;
    const groupLabel = (text) => {
      const el = h_flex().flex_none().gap(6).items_center().px(10).pt(first ? 4 : 12).pb(4).child(lbl(text));
      first = false;
      return el;
    };
    const group = (names, label) => (names.length ? [groupLabel(label), ...names.map(modRow)] : []);
    const list = v_flex().flex_none().gap(2).pt(10)
      .children(group(g.todo, t("list.todo", { n: g.todo.length })))
      .children(group(g.failed, t("list.failed", { n: g.failed.length })))
      .children(group(g.done, t("list.done", { n: g.done.length })))
      .children(group(g.ok, t("list.upToDate", { n: g.ok.length })));

    // ---------- detail ----------
    const originLine = (r) => {
      const up = this.upstream?.[r.name];
      return h_flex().flex_none().gap(8).items_center().text_size(11.5).text_color(th.muted).when(Boolean(up), (el) => el.id(`mu-origin-${r.name}`).tooltip(up.repo))
        .child(icon("git-branch", 12, th.dim))
        .child(div().min_w(0).truncate().font_family(mono).child(up ? `${repoName(up.repo)} · ${up.path}` : t("mod.unknown")))
        .child(sub(t("mod.copiedFrom", { sha: (r.base ?? up?.base ?? "").slice(0, 7) || "?" })).flex_none());
    };
    const originSecs = (r) => [sec(t("mod.origin"), originLine(r)),
      ...(r.patched != null ? [sec(t("mod.setupChanges"), para(r.patched ? t("mod.patchedFiles", { n: r.patched }) : t("mod.noPatch")))] : [])];
    const commitsOf = (d) => {
      const shown = d.commits.slice(0, 6);
      return [...shown.map((c) => h_flex().gap(10).items_start().text_size(12.5)
        .child(div().flex_none().w(58).pt(1).font_family(mono).text_size(11).text_color(th.dim).child(c.sha))
        .child(div().flex_1().min_w(0).truncate().child(c.subject))
        .child(div().flex_none().text_size(11.5).text_color(th.dim).child(c.date))),
        ...(d.commits.length > shown.length ? [sub(t("mod.andOthers", { n: d.commits.length - shown.length }))] : [])];
    };
    const filesOf = (d) => v_flex().flex_none().gap(2).children(d.files.slice(0, 12).map((f) => {
      const [text, color] = f.action.startsWith("CONFLICT") ? [t("mod.action.conflict"), th.ansi1] : (ACTION[f.action] ?? [f.action, th.dim]);
      return h_flex().gap(8).items_center().py(3)
        .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(12).child(f.file))
        .child(div().flex_none().text_size(11).font_semibold().text_color(color).child(text));
    })).when(d.files.length > 12, (el) => el.child(sub(t("mod.andOthers", { n: d.files.length - 12 }))));
    // Commits and files side by side, so the diff comes higher.
    const changes = (d) => h_flex().flex_none().gap(24).items_start()
      .child(v_flex().flex_1().min_w(0).child(sec(d.commits.length ? t("mod.whatChangesCount", { commits: t("meta.commits", { n: d.commits.length }) }) : t("mod.whatChanges"), d.commits.length ? commitsOf(d) : [sub(t("mod.noCommit"))])))
      .child(v_flex().w(300).flex_none().child(sec(t("mod.files"), filesOf(d))));
    const diffBlock = (d, label, reviewed, footnote) => v_flex().flex_none().gap(8)
      .child(h_flex().flex_none().gap(8).items_center().child(lbl(label).flex_1())
        .when(reviewed, (el) => el.child(h_flex().gap(5).items_center().text_size(11.5).text_color(th.ansi2).child(icon("eye", 13, th.ansi2)).child(t("mod.reviewed")))))
      .child(v_flex().flex_none().px(10).py(8).rounded(8).bg(th.background).border_1().border_color(line)
        .child(v_flex().flex_none().font_family(mono).text_size(11).line_height("16px")
          .children((d.diff ?? []).map((l) => div().whitespace_normal().text_color(diffTone(l)).child(l || " ")))
          .when(!d.diff?.length, (el) => el.child(sub(t("mod.noCodeChange"))))
          .when(d.diff_more > 0, (el) => el.child(div().mt(4).text_color(th.dim).child(t("mod.moreLines", { n: d.diff_more }))))))
      .child(sub(footnote).flex_none().whitespace_normal());
    const done = () => {
      const items = Object.entries(this.results).filter(([, r]) => r?.ok).map(([name, r]) => [name, t("setup.modApplied", { files: t("meta.files", { n: r.files }) })]);
      if (!items.length) return [];
      return [rule(), sec(t("setup.alreadyApplied"), items.map(([name, text]) => h_flex().gap(10).items_center().text_size(12.5)
        .child(mark("success", 13)).child(div().font_semibold().child(name)).child(div().flex_1().min_w(0).truncate().text_color(th.muted).child(text))))];
    };
    // A mod's pane: it scrolls with the rest of the detail, its diff at full length.
    const modPane = (r) => {
      const x = modInfo(r), { res, det } = x;
      const recheck = (_e, cx) => this.checkMods(cx, this.names.filter((n) => this.cacheOf(n) === this.cacheOf(r.name) && (n === r.name || this.rows[n]?.failed)));
      if (r.failed && !x.busy && !res) {
        const known = knownMeta(r);
        return [paneHead(r.name, para(t("mod.checkFailed"), th.ansi1), button(`mu-recheck-${r.name}`, t("mod.retry"), recheck, { kind: "soft", icon: "rotate-ccw", off: Boolean(r.checking) }), "failed"),
          message(th.ansi1, "failed", t("mod.originDown"), t("mod.originDownText", { error: /^@\w+$/.test(r.failed) ? t(`helper.${r.failed.slice(1)}`) : r.failed })),
          ...(known ? [sec(t("mod.lastKnown"), h_flex().gap(8).items_center().child(mark(r.update ? "refresh" : "success", 13)).child(para(t("mod.lastKnownKept", { known }))))] : []),
          ...originSecs(r)];
      }
      if (x.resolving) return [paneHead(r.name, para(t("mod.agentMerging", { agent: ar.agent }), th.working), null, "working"), ...agentPanel(r.name)];
      if (x.stale) {
        return [paneHead(r.name, para(t("mod.checkingOrigin"), th.working), null, "refreshing"),
          ...(r.patched != null ? [message(th.working, "refreshing", t("mod.lastKnownShown"), [knownMeta(r), t("mod.lastKnownShownText")].filter(Boolean).join(". "))] : []), ...originSecs(r)];
      }
      if (!r.update && !res) return [paneHead(r.name, t("mod.upToDate"), null, "success"), ...originSecs(r)];
      const parts = [t("meta.upstreamChanged", { n: r.upstream_changed }),
        r.patched ? t("meta.patchedKept", { n: r.patched }) : null,
        r.both ? t("meta.bothSides", { n: r.both }) : null].filter(Boolean).join(", ");
      if (x.busy) return [paneHead(r.name, t("mod.updating"), null, "working"), para(t("mod.updatingText"))];
      if (res?.ok) return [paneHead(r.name, t("mod.filesUpdated", { n: res.files }), null, "success"),
        ...(res.backup ? [sec(t("mod.backupKept"), div().font_family(mono).text_size(11.5).text_color(th.muted).whitespace_normal().child(res.backup))] : [])];
      if (x.queued) return [paneHead(r.name, t("mod.queued"), null, "queued")];
      if (x.conflictFiles) {
        const hasAgent = this.resolvers().length > 0;
        const items = [paneHead(r.name, para(t("mod.conflictOn", { files: x.conflictFiles.join(", ") }), th.ansi3), null, "warning"),
          hasAgent ? div().max_w(620).child(para(t("resolve.text", { agent: this.resolvers()[0].name })))
            : h_flex().gap(8).items_center().child(mark("info", 13)).child(sub(t("resolve.noAgentWhy")).text_size(12.5)),
          h_flex().flex_none().gap(8).items_center()
            .child(fixButton(r.name, (agent) => t("resolve.merge", { mod: r.name, agent }), t("resolve.mergeWithAgent", { mod: r.name })))
];
        if (res) items.push(sub(t("mod.setAsideIn", { path: `~/.config/herdr-app/.merge/${r.name}` })).font_family(mono));
        if (!det?.diff) return items;
        return [...items, originLine(r), changes(det), diffBlock(det, t("mod.originCode"), false, t("mod.conflictFootnote"))];
      }
      if (res) {
        const retry = button(`mu-retry-${r.name}`, t("mod.retry"), (_e, cx) => { delete this.results[r.name]; if (x.reviewed) this.update([r.name], cx); else this.fetchFor(r.name, cx); cx.notify(); }, { kind: "soft", icon: "rotate-ccw", off: Boolean(this.busy), why: t("footer.busyWhy") });
        return [paneHead(r.name, para(t("mod.failed"), th.ansi1), retry, "failed"),
          message(th.ansi1, "failed", t("mod.updateStopped"), res.error ?? t("mod.unknownError")),
          para(t("mod.backupUnused")), ...done()];
      }
      if (!det || det.loading) return [paneHead(r.name, parts, button(`mu-${r.name}`, t("mod.readingCode"), () => {}, { busy: true })), originLine(r), sub(t("mod.readingOriginCode"))];
      if (det.error) return [paneHead(r.name, parts, null, "failed"), message(th.ansi1, "failed", t("mod.cannotReadCode"), det.error)];
      const go = button(`mu-${r.name}`, t("mod.update"), (_e, cx) => this.update([r.name], cx), { kind: "soft", off: Boolean(this.busy) || !x.reviewed, why: this.busy ? t("footer.busyWhy") : t("mod.codeFirstWhy") });
      return [paneHead(r.name, parts, go), originLine(r), changes(det), diffBlock(det, t("mod.codeToMerge"), x.reviewed, t("mod.mergeFootnote"))];
    };
    const items = sel ? modPane(selRow ?? { name: sel, fresh: false }) : [];
    if (sel && this.summaries[sel] && !this.resolving(sel)) items.push(rule(), sec(t("mod.agentSummary"), summaryOf(this.summaries[sel])));
    if (this.error) items.unshift(message(th.ansi1, "failed", t("error.cannotReadState"), this.error));
    // With the agent's console, the pane is the window's height and the console takes what's left, scrolling itself.
    const consoleHere = this.agentRun?.key === sel;
    const detail = v_flex().id(`mu-detail-${sel}`).flex_1().min_w(0).h_full().when(consoleHere, (el) => el.overflow_hidden()).when(!consoleHere, (el) => el.overflow_y_scrollbar())
      .child(v_flex().flex_none().px(24).py(20).gap(18).when(consoleHere, (el) => el.h_full()).children(items));

    // ---------- header ----------
    const okN = Object.values(this.results).filter((r) => r?.ok).length;
    const failN = Object.values(this.results).filter((r) => r && !r.ok && !r.conflicts?.length).length;
    const waiting = todo.filter((r) => !this.results[r.name] && this.busy !== r.name).length;
    const available = todo.length;
    const failedChecks = tracked.filter((r) => r.failed).length;
    const fixing = conflicts.find((n) => this.resolving(n));
    let headline = t("header.allUpToDate"), tone = th.muted;
    if (this.error) { headline = t("header.checkFailed"); tone = th.ansi1; }
    else if (this.busy || okN || failN) {
      headline = [okN ? t("header.applied", { n: okN }) : null, failN ? t("header.failures", { n: failN }) : null, this.busy ? t("header.oneRunning") : null,
        !this.busy && waiting ? t("header.remaining", { n: waiting }) : null].filter(Boolean).join(", ");
      tone = this.busy ? th.working : failN ? th.ansi1 : th.ansi2;
    } else if (checkingNow) {
      headline = todo.length ? t("header.foundChecking", { n: todo.length }) : t("header.checkingItems", { n: this.batch.total });
      tone = todo.length ? th.accent : th.working;
    } else if (conflicts.length) {
      const other = available - conflicts.length, left = conflicts.length - (fixing ? 1 : 0);
      headline = [fixing ? t("header.resolving", { agent: ar.agent, mod: fixing }) : null, left ? t("header.conflicts", { n: left }) : null,
        other > 0 ? t("header.ready", { n: other }) : null, failedChecks ? t("header.checksFailed", { n: failedChecks }) : null].filter(Boolean).join(", "); tone = th.ansi3;
    } else if (available || failedChecks) {
      headline = [available ? t("header.available", { n: available }) : null, failedChecks ? t("header.checksFailed", { n: failedChecks }) : null].filter(Boolean).join(", ");
      tone = available ? th.accent : th.ansi3;
    }

    // ---------- footer ----------
    const unread = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name] && !this.seen.has(`${r.name}@${r.head}`)).map((r) => r.name);
    const hints = [];
    if (unread.length) hints.push(t("footer.unread", { n: unread.length, mods: unread.join(", ") }));
    if (conflicts.length && count) hints.push(t("footer.setAside", { n: conflicts.length, mods: conflicts.join(", ") }));
    if (!hints.length && count) hints.push(t("footer.allReviewed"));
    if (!hints.length && checkingNow) hints.push(t("footer.foundAddedHere"));
    const calm = !this.busy && !checkingNow && count === 0 && unread.length === 0;
    const footer = footerBar(this.busy ? busyHint() : hints.length ? hintOf(hints.join(", ")) : null,
      calm ? button("mu-close", t("footer.close"), () => close(), {})
        : button("mu-all", count && !this.busy ? t("footer.updateAllCount", { n: count }) : t("footer.updateAll"), (_e, cx) => this.update(ready.map((r) => r.name), cx),
          { kind: "primary", off: Boolean(this.busy) || count === 0, why: this.busy ? t("footer.busyWhy") : t("footer.reviewWhy") }));

    return frame(header(headline, tone),
      h_flex().flex_1().min_h(0).items_stretch()
        .child(v_flex().id("mu-list").w(300).h_full().flex_none().px(8).pb(10).bg(th.background + "80").border_r(1).border_color(line).overflow_y_scrollbar().child(list))
        .child(detail),
      footer);
  }

  // ---------- install: Volchan's Herd only, one column read like a release note ----------
  renderInstall(k) {
    const { th, mono, icon, tile, button, sub, para, note, sec, message, seg, fileLines, showAgent, fixButton, footerBar, hintOf, busyHint, header, frame, modIcon, info, applied, cat, catOut, catOthers, openHerd, when, summaryOf, agentPanel } = k;
    const { s, offer } = info, res = this.setupResult, close = () => closeModal();
    // While checking, the last answer of this session (same installed version) keeps the files changed here on screen.
    const lastKnown = shared("setup.update");
    const known = s && !s.error ? s : lastKnown?.current && lastKnown.current === this.local?.version ? lastKnown : null;
    const edited = known?.edited ?? [];
    const cur = s?.current ?? this.local?.version ?? "?", latest = s?.latest ?? cur;
    const files = s?.conflicts ?? [];
    const agent = (this.agentRun?.key === "setup" ? this.agentRun.agent : null) ?? this.resolvers()[0]?.name ?? "";
    const ver = (text) => div().font_family(mono).text_size(14).text_color(th.foreground).child(text);
    const jump = () => h_flex().gap(8).items_center().font_family(mono).text_size(14).text_color(th.muted)
      .child(cur).child(icon("arrow-right", 13, th.dim)).child(div().text_color(th.accent).font_bold().child(latest));
    const update = (_e, cx) => { this.adding = null; this.runSetup(cx); };
    const updateTo = (opts = {}) => button("mu-setup", s?.update ? t("inst.updateTo", { version: latest }) : t("setup.update"), update, { kind: "primary", ...opts });
    const closeBtn = () => button("mu-close", t("footer.close"), () => close(), {});
    // A note "Area: what changed" (French "Area : …") shows its area as a small label, the change beside it.
    const noteLine = (n) => {
      const m = /^([^:]{2,40}?)\s?:\s+(.+)$/.exec(n);
      const text = div().flex_1().min_w(0).text_size(12.5).whitespace_normal().line_height("18px").child(m ? m[2][0].toUpperCase() + m[2].slice(1) : n);
      if (!m) return text;
      return h_flex().gap(8).items_start()
        .child(div().flex_none().mt(1).px(6).py(1).rounded(4).bg(th.foreground + "0f").text_size(11).font_semibold().text_color(th.muted).child(m[1]))
        .child(text);
    };
    const notes = (s?.update ? s.notes ?? [] : []).filter((v) => v.notes.length);
    const notesSec = () => (notes.length ? [sec(t("setup.whatChanges"), notes.map((v) => h_flex().gap(12).items_start()
      .child(div().flex_none().w(104).pt(1).font_family(mono).text_size(11.5).text_color(th.dim).child(v.version))
      .child(v_flex().flex_1().min_w(0).gap(6).children(v.notes.map(noteLine)))))] : []);
    const offerSec = () => (offer.length ? [sec(s.update ? t("setup.newWithVersion") : t("setup.offeredMods"),
      offer.map((m) => h_flex().gap(12).items_center().px(12).py(10).rounded(10).bg(th.foreground + "0d").border_1().border_color(th.accent + "55")
        .child(tile(modIcon(m.id), 28, th.accent))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(m.id)).child(div().text_size(11.5).text_color(th.dim).whitespace_normal().child(loc(m, "desc"))))
        .child(seg(m))),
      note(s.update ? t("setup.offerNoteUpdate") : t("setup.offerNote")))] : []);
    const editsSec = (key) => (edited.length ? [sec(t("setup.localEdits"), para(t(key, { n: edited.length })), fileLines(edited, "pencil-line"))] : []);
    const catLine = () => (catOthers ? [h_flex().id("mu-to-catalogue").flex_none().gap(8).items_center().cursor_pointer().text_color(th.dim).hover((st) => st.text_color(th.foreground))
      .on_click(() => openHerd()).child(icon("layout-grid", 13, th.dim)).child(div().text_size(11.5).child(t("setup.othersInCatalogueLine", { n: catOthers })))] : []);
    const addedCard = (name) => {
      const e = cat.find((m) => m.id === name);
      return h_flex().flex_none().gap(12).items_center().px(12).py(10).rounded(10).bg(th.foreground + "0d").border_1().border_color(th.foreground + "24")
        .child(tile(modIcon(name), 28, th.accent))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(e?.label ?? name)).child(sub(t("row.installedActive")).truncate()))
        .child(k.mark("success", 14));
    };

    // One state at a time: { headline, tone, main, line, lineTone, blocks, actions, hint }.
    let v;
    const fixRow = () => h_flex().flex_none().gap(8).items_center()
      .child(fixButton("setup", (a) => t("resolve.with", { agent: a }), t("resolve.withAgent")))
      .when(Boolean(this.agentRun?.key === "setup"), (el) => el.child(showAgent("mu-show-setup")));
    if (!info.present) v = { headline: t("inst.none"), tone: th.muted, main: null, line: t("inst.none"), blocks: [], actions: [closeBtn()] };
    else if (this.busy === "setup") {
      v = { headline: this.adding ? t("setup.installing", { mod: this.adding }) : t("setup.updating"), tone: th.working, main: s?.update ? jump() : ver(cur),
        line: t("setup.backupThenApply"), blocks: notesSec(), actions: [busyHint(), updateTo({ busy: true })] };
    } else if (applied) {
      const mine = [...this.added.keys()].filter((n) => this.added.get(n) === "setup");
      const version = res.version ?? cur;
      v = { headline: mine.length ? t("header.setupAppliedAdded", { n: mine.length, mods: mine.join(", ") }) : t("header.setupApplied"), tone: th.ansi2,
        main: ver(t("inst.applied", { version })), line: t("setup.appliedPane"),
        blocks: [...(mine.length ? [sec(t("setup.addedByVersion"), mine.map(addedCard))] : []), ...editsSec("inst.editsKept")], actions: [closeBtn()] };
    } else if (files.length && this.resolving("setup")) {
      v = { headline: t("inst.merging", { agent, n: files.length }), tone: th.ansi3, main: jump(), line: t("inst.mergingShort", { agent }), lineTone: th.ansi3,
        blocks: [message(th.ansi3, "working", t("inst.mergingFiles", { agent, files: files.join(", ") }), t("inst.mergingText", { agent })), ...agentPanel("setup", false), ...notesSec()],
        actions: [updateTo({ off: true, why: t("inst.working", { agent }) })], hint: [t("inst.working", { agent }), "working"] };
    } else if (files.length && s?.merged) {
      v = { headline: t("inst.mergeReadyHead"), tone: th.accent, main: jump(), line: t("inst.mergeReady"), lineTone: th.ansi2,
        blocks: [message(th.ansi2, "success", t("inst.mergeReady"), t("inst.mergedText", { files: files.join(", ") })),
          ...(this.summaries.setup ? [sec(t("mod.agentSummary"), summaryOf(this.summaries.setup))] : []), ...notesSec()],
        actions: [updateTo()], hint: [t("inst.takesMerge")] };
    } else if (files.length) {
      v = { headline: t("inst.conflictHead", { n: files.length }), tone: th.ansi3, main: jump(), line: t("inst.mergeFirst", { n: files.length }), lineTone: th.ansi3,
        blocks: [message(th.ansi3, "warning", t("setup.localConflicts", { n: files.length }), t("setup.localConflictsText"), fileLines(files, "git-merge", th.foreground), fixRow()), ...notesSec()],
        actions: [updateTo({ off: true, why: t("inst.mergeFirstWhy", { n: files.length }) })], hint: [t("inst.mergeFirstWhy", { n: files.length })] };
    } else if (res && !res.ok && !res.adding) {
      v = { headline: t("header.setupUpdateFailed"), tone: th.ansi1, main: ver(t("inst.installed", { version: cur })), line: t("row.failedNothingApplied"), lineTone: th.ansi1,
        blocks: [message(th.ansi1, "failed", t("setup.updateFailed"), res.error), ...editsSec("setup.localEditsLater")],
        actions: [closeBtn(), button("mu-setup-retry", t("setup.retry"), (_e, cx) => this.runSetup(cx), { kind: "primary", icon: "rotate-ccw" })] };
    } else if (!s) {
      v = { headline: t("setup.checkingPublished"), tone: th.working, main: ver(t("inst.installed", { version: cur })), line: t("setup.checkingPublished"), lineTone: th.working,
        blocks: editsSec("setup.localEditsLater"), actions: [updateTo({ off: true, why: t("setup.checkingPublished") })] };
    } else if (s.error) {
      v = { headline: t("header.checkFailed"), tone: th.ansi1, main: ver(t("inst.installed", { version: cur })), line: t("inst.cantRead"), lineTone: th.ansi1,
        blocks: [message(th.ansi1, "failed", t("setup.cannotCheck"), s.error, h_flex().child(button("mu-setup-check", t("setup.checkAgain"), (_e, cx) => this.checkSetup(cx), { kind: "soft", sm: true, icon: "refresh-cw" }))),
          ...editsSec("setup.localEditsLater")], actions: [closeBtn()] };
    } else if (s.update || offer.length) {
      const lineParts = [notes.length > 1 ? t("setup.versions", { n: notes.length }) : null, offer.length ? t("setup.offered", { n: offer.length }) : null].filter(Boolean);
      const apply = (_e, cx) => { this.adding = null; this.runSetup(cx, this.choiceArgs(true)); };
      v = { headline: s.update ? t("inst.available", { version: latest }) : t("header.newMods"), tone: th.accent, main: s.update ? jump() : ver(t("setup.upToDate", { version: cur })),
        line: lineParts.join(", "), blocks: [...notesSec(), ...offerSec(), ...editsSec(s.update ? "setup.localEditsText" : "setup.localEditsLater")],
        actions: [...(this.catalogue.length ? [button("mu-open-cat", t("setup.openCatalogue"), () => openHerd(), { kind: "ghost", icon: "layout-grid" })] : []),
          s.update ? updateTo() : button("mu-setup-apply", t("setup.applyChoices"), apply, { kind: "primary" })],
        hint: s.update ? [t("inst.backupFirst")] : null };
    } else {
      v = { headline: t("header.allUpToDate"), tone: th.muted, main: ver(t("setup.upToDate", { version: cur })), line: t("inst.checked", { when }),
        blocks: [...editsSec("setup.localEditsLater"), ...catLine()], actions: [closeBtn()] };
    }

    const hero = h_flex().flex_none().gap(14).items_center()
      .child(tile("package", 40, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(14).font_bold().child(HERD))
        .when(Boolean(v.main), (el) => el.child(v.main))
        .when(Boolean(v.line), (el) => el.child(sub(v.line, v.lineTone ?? th.dim).whitespace_normal())));
    const page = v_flex().id("mu-page").flex_1().min_h(0).overflow_y_scrollbar()
      .child(h_flex().flex_none().w_full().justify_center()
        .child(v_flex().flex_1().min_w(0).max_w(768).px(24).py(24).gap(20).child(hero).children(v.blocks)));
    const hint = v.hint ? hintOf(v.hint[0], v.hint[1]) : null;
    return frame(header(v.headline, v.tone), page, footerBar(this.busy === "setup" ? null : hint, ...v.actions));
  }
}
