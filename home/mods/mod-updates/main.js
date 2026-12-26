import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Popup, TextView } from "gpui-base";
import { hc, theme, props, appHome, openOverlay, checking, run, terminals, notify, shared, setShared, readTextFile, knownAgents } from "herdr";
import { t, loadStrings, lang } from "./i18n.js";
import { dialogKit, closeDialog, markDialog, unmarkDialog } from "./dialog.js";
import { HERD, MOD_ICON, py, readJson, lastLine, loc, readSetup, readDoctor, doctorMod, supported } from "./setup.js";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("herdr").ExecResult} ExecResult */
/** @typedef {{ repo: string, path: string, base: string, cache?: string }} Upstream an upstream.json entry: where a mod comes from */
/** @typedef {{ name: string, update?: boolean, upstream_changed?: number, patched?: number, both?: number, base?: string, head?: string, error?: string }} StatusRow herdr-mod-update status --json: one mod, or { name, error } */
/** @typedef {StatusRow & { fresh?: boolean, checking?: boolean, failed?: string | null }} Row a mod as shown: its last known or fresh status, or the failure kept beside it */
/** @typedef {{ sha: string, subject: string, author?: string, date: string }} Commit */
/** @typedef {{ file: string, action: string }} FileAction what an update does to one file ("take upstream", "merged", "CONFLICT…") */
/** @typedef {{ loading?: boolean, error?: string, name?: string, base?: string, head?: string, commits?: Commit[], files?: FileAction[], diff?: string[], diff_more?: number, conflicts?: string[] }} Details herdr-mod-update details, or its loading / error state */
/** @typedef {{ ok: boolean, conflicts?: string[], error?: string, stage?: string, head?: string, backup?: string, files?: number }} UpdateResult herdr-mod-update update --json */
/** @typedef {{ id: string, label?: string, desc?: string, os?: string[], [k: string]: unknown }} CatalogueMod an optional mod of setup/mods.json */
/** @typedef {CatalogueMod & { label: string, desc: string, installed: boolean, offered: boolean }} CatalogueEntry */
/** @typedef {{ version: string, notes: string[] }} VersionNotes one published version's release notes */
/** @typedef {{ role: string, error?: string, current?: string, latest?: string, update?: boolean, new?: number, notes?: VersionNotes[], offer?: CatalogueMod[], conflicts?: string[], merged?: boolean, edited?: string[] }} SetupState configure.py --check, plus the role (or the check's error) */
/** @typedef {{ ok: boolean, text?: string, error?: string, updated?: boolean, adding?: string | null, all?: boolean, version?: string }} SetupResult the setup's last update or install */
/** @typedef {{ id: string, installed?: boolean, supported?: boolean }} DoctorMod */
/** @typedef {{ mods: DoctorMod[], [k: string]: unknown }} Doctor configure.py --doctor */
/** @typedef {Omit<Awaited<ReturnType<typeof readSetup>>, "catalogue">} LocalSetup the setup known without the network: role, clone, version, answers */
/** @typedef {{ key: string, term: string, agent: string, what: string, task: string, sent: boolean, worked?: boolean, status?: string, asking?: boolean }} AgentRun the agent resolving a conflict (shared AGENT_KEY) */
/** @typedef {Awaited<ReturnType<typeof knownAgents>>[number]} Agent */
/** @typedef {{ publisher: boolean, local: LocalSetup | null, upstream: Record<string, Upstream>, catalogue?: CatalogueMod[], rows?: Record<string, Row>, checkedAt?: number | null }} Cache shared CACHE_KEY */
/** @typedef {{ todo: string[], failed: string[], done: string[], ok: string[] }} Groups the publisher's list, by group */
/** @typedef {keyof Groups} Group */
/** @typedef {ReturnType<ModUpdates["pieces"]>} Pieces the dialog kit and this window's own pieces, for every page */
/** @typedef {ReturnType<ModUpdates["setupView"]>} SetupView */
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {ModUpdates & typeof publisherView & typeof installView} ModUpdatesView the view with its pages mixed in (publisher.js, install.js) */

/** @param {string[]} args @returns {Promise<ExecResult>} */
const sh = (args) => py(`${appHome()}/bin/herdr-mod-update`, args, 180000);
// The agent resolving a conflict, in a terminal of its own in the background: { key, term, agent, what, task, sent,
// worked }. Shared, so a reopened Updates follows it again.
const AGENT_KEY = "mod-updates.agent";
// The last state shown (mods, their known status, the setup's role): the next window opens on it at once, then checks.
const CACHE_KEY = "mod-updates.cache";
const SETUP_MERGE = ".merge/_setup";

import publisherView from "./publisher.js";
import installView from "./install.js";

export default class ModUpdates extends View {
  /** @param {import("gpui-shell").Props} _p @param {import("gpui-kit").AsyncContext} cx */
  init(_p, cx) {
    // A dialog (the rail's button, mod.open).
    this.keys = cx.focus_handle();
    if (!checking()) { cx.spawn(async (cx) => { await loadStrings(); cx.notify(); }); this.keys.focus(); markDialog(); }
    // rows: name -> last known status, then the fresh one ({ fresh }), or the failure kept beside it ({ failed }).
    /** @type {string[]} */
    this.names = [];
    /** @type {Record<string, Row>} */
    this.rows = {};
    /** @type {Record<string, Upstream>} */
    this.upstream = {};
    /** @type {LocalSetup | null} */
    this.local = null;
    /** @type {CatalogueMod[]} */
    this.catalogue = [];
    /** @type {Doctor | null} */
    this.doctor = null;
    /** @type {string | null} the selected mod */
    this.sel = null;
    this.picked = false;
    /** @type {Record<string, Details>} */
    this.details = {};
    /** @type {string | null} what runs: a mod's name, or "setup" */
    this.busy = null;
    /** @type {string | null} */
    this.error = null;
    /** @type {Record<string, UpdateResult>} */
    this.results = {};
    /** @type {SetupState | null} */
    this.setup = null;
    /** @type {SetupResult | null} */
    this.setupResult = null;
    /** @type {Map<string, "setup" | "catalogue">} mods the setup just added, and by what */
    this.added = new Map();
    this.batch = { done: 0, total: 0 };
    /** @type {Record<string, Promise<unknown>>} the job running on each repository cache */
    this.locks = {};
    /** @type {string | null} the key whose agent menu is open */
    this.fixMenu = null;
    /** @type {AgentRun | null} */
    this.agentRun = null;
    /** @type {boolean | null} null until known */
    this.publisher = null;
    /** @type {Record<string, string | null>} */
    this.summaries = {};
    /** @type {number | null} */
    this.checkedAt = null;
    /** @type {boolean} */
    this.ready = false;
    /** @type {boolean} */
    this.warming = false;
    /** @type {string | null} the catalogue mod the setup task installs */
    this.adding = null;
    /** @type {boolean} several updates run in a row */
    this.all = false;
    /** @type {string | null} the key whose agent is starting */
    this.starting = null;
    // The agents Herdr knows here, as Herdr's + menu last saw them until they are checked again.
    /** @type {Agent[]} */
    this.agents = /** @type {Record<string, Agent[]> | null} */ (shared("new-menu.agents"))?.[""] ?? [];
    // "name@head" of each mod whose upstream diff has been on screen: only those can be updated.
    this.seen = new Set();
    if (checking()) return;
    this.start(cx);
  }

  /** @returns {void} */
  close() { unmarkDialog(); }

  // ---------- data ----------
  // Everything known without the network: the tracked mods, the setup's role and version, its catalogue.
  /** @returns {Promise<{ publisher: boolean, mods: Record<string, Upstream> | null, catalogue: CatalogueMod[], local: LocalSetup }>} */
  async readLocal() {
    const up = await readJson(`${appHome()}/upstream.json`);
    const { catalogue, ...local } = await readSetup();
    // The proof is the setup's signing key, checked by the helper: a .publish-repo file alone doesn't make a publisher.
    const publisher = (await sh(["publisher"]).catch(() => /** @type {null} */ (null)))?.code === 0;
    // Only a computer with that key merges external mods; elsewhere they come with the setup's updates, and a
    // quiet status empties the sidebar's list an older version left.
    if (!publisher) sh(["status"]).catch(() => /** @type {null} */ (null));
    return { publisher, mods: publisher ? up?.mods ?? null : {}, catalogue, local };
  }

  /** @returns {Promise<Doctor | null>} */
  readDoctor() { return readDoctor(this.local?.clone); }

  /** @param {string[]} names @param {boolean} fetch ask the origins too @returns {Promise<StatusRow[]>} */
  async status(names, fetch) {
    const r = await sh(["status", "--json", ...(fetch ? ["--fetch"] : []), ...names]);
    if (r.code !== 0) throw new Error(lastLine(r) || t("header.checkFailed"));
    return JSON.parse(r.stdout);
  }

  /** @param {string[]} args configure.py's @returns {Promise<ExecResult>} */
  setupRun(args) { return py(`${this.local.clone}/setup/configure.py`, [...args, "--home", appHome()], 600000); }
  /** @returns {Promise<SetupState>} */
  async checkSetupNow() {
    if (this.local?.role === "install") {
      const r = await this.setupRun(["--check"]);
      if (r.code !== 0) return { role: "install", error: lastLine(r) };
      /** @type {SetupState} */
      const s = { role: "install", ...JSON.parse(r.stdout) };
      // The files an agent merged in .merge/_setup: ready once no conflict marker is left.
      if (s.conflicts?.length) {
        const texts = await Promise.all(s.conflicts.map((f) => readTextFile(`${appHome()}/${SETUP_MERGE}/${f}`).catch(() => /** @type {null} */ (null))));
        s.merged = texts.every((x) => x != null && !x.includes("<<<<<<< local"));
      }
      return s;
    }
    // The Mac publishes the setup: it always runs the published version, like every installed copy that is up to date.
    const v = this.local?.version || "?";
    return { role: "source", current: v, latest: v, update: false, notes: [], offer: [] };
  }

  // Two fetches on one repository cache would collide: each cache runs one job at a time.
  /**
   * @template T
   * @param {string} cache @param {() => Promise<T>} job @returns {Promise<T>}
   */
  locked(cache, job) {
    const run = (this.locks[cache] ?? Promise.resolve()).then(job, job);
    this.locks[cache] = run.catch(() => {});
    return run;
  }

  /** @param {string} name @returns {string} */
  cacheOf(name) { return this.upstream[name]?.cache ?? name; }

  /** @returns {void} */
  saveCache() {
    const rows = Object.fromEntries(this.names.map((n) => { const { fresh, checking, failed, ...r } = this.rows[n] ?? { name: n }; return [n, r]; }));
    setShared(CACHE_KEY, { publisher: this.publisher, local: this.local && { ...this.local, answers: null }, upstream: this.upstream, catalogue: this.catalogue, rows, checkedAt: this.checkedAt ?? null });
  }

  // What the merge agent wrote before closing its terminal: .merge/<mod>.summary.md (_setup for the setup).
  /** @param {Context} cx */
  readSummaries(cx) {
    cx.spawn(async (cx) => {
      const keys = [...this.names, "_setup"];
      const texts = await Promise.all(keys.map((k) => readTextFile(`${appHome()}/.merge/${k.replace(":", "-")}.summary.md`).catch(() => /** @type {null} */ (null))));
      this.summaries = Object.fromEntries(keys.map((k, i) => [k === "_setup" ? "setup" : k, texts[i]?.trim() || null]));
      cx.notify();
    });
  }

  // The rows appear at once from upstream.json, then with their last known state (no network), then each
  // origin's answer replaces its rows as it comes.
  /** @param {Context} cx */
  start(cx) {
    // The last state shown comes first, greyed as last known: never an empty window while Python starts (Windows).
    const c = /** @type {Cache | null} */ (shared(CACHE_KEY));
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
      const ar = /** @type {AgentRun | null} */ (shared(AGENT_KEY));
      if (ar && terminals().some((x) => x.address === ar.term)) { this.agentRun = ar; this.watchAgent(cx); }
      /** @param {StatusRow[]} known */
      const applyKnown = (known) => { for (const r of known ?? []) if (!r.error && this.rows[r.name] && !this.rows[r.name].fresh && !this.rows[r.name].failed) this.rows[r.name] = { ...r, fresh: false, checking: true }; };
      // The last known state, read locally (over a second on Windows), before the origins are asked.
      const known = this.status(this.names, false).catch(() => /** @type {StatusRow[]} */ ([]));
      const first = await known;
      applyKnown(first);
      this.ready = true; this.warming = false;
      this.saveCache();
      this.ensureSel(cx);
      this.recheck(cx);
      cx.notify();
      cx.spawn(async (cx) => { const doctor = await this.readDoctor(); this.doctor = doctor; cx.notify(); });
      cx.spawn(async (cx) => { const agents = await knownAgents().catch(() => /** @type {null} */ (null)); if (agents) this.agents = agents; cx.notify(); });
    });
  }

  /** @param {Context} cx */
  recheck(cx) {
    if (this.checking()) return;
    // The publisher runs the published setup: only installs check it.
    if (!this.publisher) this.checkSetup(cx, true);
    this.checkMods(cx, this.names);
  }

  // warming: the cached state is on screen and the first check hasn't started yet.
  /** @returns {boolean} */
  checking() { return Boolean(this.warming) || this.batch.done < this.batch.total; }

  /** @param {Context} cx @param {number} n checks started */
  count(cx, n) {
    if (!this.checking()) this.batch = { done: 0, total: 0 };
    this.batch.total += n;
  }

  /** @param {Context} cx @param {number} n checks done */
  tick(cx, n) {
    this.batch.done += n;
    if (this.checking()) return;
    this.checkedAt = Date.now();
    this.saveCache();
    this.readSummaries(cx);
    // ponytail: the per-origin calls each rewrite pending.json; one quiet pass at the end keeps the sidebar's list whole.
    cx.spawn(async () => { await sh(["status", "--json"]).catch(() => /** @type {null} */ (null)); });
  }

  /** @param {Context} cx @param {boolean} [counted] part of a batch (the header's progress) */
  checkSetup(cx, counted) {
    if (!this.local?.role) return;
    if (counted) this.count(cx, 1);
    cx.spawn(async (cx) => {
      let setup;
      try { setup = await this.checkSetupNow(); } catch (e) { setup = { role: this.local.role, error: String(/** @type {Error} */ (e)?.message ?? e) }; }
      if (!setup.error) setShared("setup.update", setup);
      this.setup = setup;
      if (counted) this.tick(cx, 1);
      this.ensureSel(cx);
      cx.notify();
    });
  }

  /** @param {Context} cx @param {string[]} names */
  checkMods(cx, names) {
    if (!names.length) return;
    this.count(cx, names.length);
    /** @type {Record<string, string[]>} mod names by repository cache */
    const groups = {};
    for (const name of names) {
      (groups[this.cacheOf(name)] ??= []).push(name);
      // What was shown stays, greyed as last known, until this origin answers.
      this.rows[name] = { ...this.rows[name], name, checking: true, fresh: false, failed: null };
    }
    for (const [cache, group] of Object.entries(groups)) cx.spawn(async (cx) => {
      /** @type {StatusRow[]} */
      let out;
      try { out = await this.locked(cache, () => this.status(group, true)); } catch (e) { out = group.map((name) => ({ name, error: String(/** @type {Error} */ (e)?.message ?? e) })); }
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
  /** @param {StatusRow} r @param {Row} prev */
  dropStale(r, prev) {
    if (this.details[r.name] && (this.details[r.name].head !== r.head || this.details[r.name].base !== r.base || !r.update)) delete this.details[r.name];
    if (this.results[r.name] && !this.results[r.name].ok && (!r.update || prev.base !== r.base)) delete this.results[r.name];
  }

  // After an update, every row's local half (base, our patches) is read again; the origins were just fetched.
  /** @param {string[]} names @returns {Promise<StatusRow[]>} */
  async readKnown(names) {
    try { return await this.status(names, false); } catch { return []; }
  }

  /** @param {StatusRow[]} out */
  applyKnown(out) {
    for (const r of out) {
      const prev = this.rows[r.name];
      if (r.error || !prev) continue;
      this.rows[r.name] = { ...r, fresh: prev.fresh, failed: prev.failed, checking: prev.checking };
    }
  }

  /** @param {Context} cx @param {string[]} [args] configure.py's, --update by default */
  runSetup(cx, args) {
    if (this.busy) return;
    cx.spawn(async (cx) => { await this.setupTask(cx, args); this.checkSetup(cx); });
  }

  /** @param {Context} cx @param {string[]} [args] configure.py's, --update by default @returns {Promise<void>} */
  async setupTask(cx, args) {
    const adding = this.adding;
    const updated = !args || args.includes("--update");
    const before = { names: new Set(this.names), installed: this.doctor ? new Set(this.doctor.mods.filter((m) => m.installed).map((m) => m.id)) : null };
    this.busy = "setup"; this.setupResult = null; cx.notify();
    /** @type {SetupResult} */
    let result;
    try {
      // Offered mods are decided in Volchan's Herd's Mods section: an update leaves them offered.
      const r = await this.setupRun(args ?? ["--update"]);
      result = r.code === 0 ? { ok: true, text: lastLine(r) } : { ok: false, error: lastLine(r) };
    } catch (e) { result = { ok: false, error: String(/** @type {Error} */ (e)?.message ?? e) }; }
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
    const installed = (doctor?.mods ?? []).filter((m) => m.installed && (before.installed ? !before.installed.has(m.id) : m.id === adding)).map((m) => m.id);
    for (const name of [...fresh, ...installed]) if (!this.added.has(name)) this.added.set(name, updated ? "setup" : "catalogue");
    for (const name of fresh) this.rows[name] = { name };
    this.applyKnown(known);
    this.busy = null; this.setupResult = result;
    this.checkMods(cx, fresh);
    cx.notify();
  }

  // ---------- selection ----------
  // The setup's state, read for the list, the header and its pane.
  /** @returns {{ s: SetupState | null, source: boolean, offer: CatalogueMod[], needs: boolean, present: boolean }} */
  setupInfo() {
    const s = this.setup, source = (s?.role ?? this.local?.role) === "source";
    const offer = s?.offer ?? [];
    const needs = Boolean(s) && !s.error && (Boolean(s.update) || offer.length > 0);
    return { s, source, offer, needs, present: Boolean(this.local?.role) };
  }

  // The publisher's list, in the order mods need the person: to handle, check failed, done here, up to date.
  /** @param {string} name @returns {Group} */
  groupOf(name) {
    const r = this.rows[name], res = this.results[name];
    if (res?.ok) return "done";
    if (!r) return "todo";
    if (r.failed && !res && this.busy !== name) return "failed";
    if (!r.fresh) return r.update || r.patched == null ? "todo" : "ok";
    return r.update || res ? "todo" : "ok";
  }

  /** @returns {Groups} */
  groups() {
    /** @type {Groups} */
    const g = { todo: [], failed: [], done: [], ok: [] };
    for (const name of this.names) g[this.groupOf(name)].push(name);
    return g;
  }

  /** @returns {string[]} */
  order() {
    if (!this.publisher) return [];
    const g = this.groups();
    return [...g.todo, ...g.failed, ...g.done, ...g.ok];
  }

  // The first mod to handle is shown until the person picks one; a picked mod stays while it is listed.
  /** @param {Context} cx */
  ensureSel(cx) {
    const keys = this.order();
    if (!this.picked || !keys.includes(this.sel)) this.sel = keys[0] ?? null;
    this.fetchFor(this.sel, cx);
  }

  /** @param {string | null} key @param {Context} cx */
  select(key, cx) {
    if (!key) return;
    this.sel = key; this.picked = true;
    this.fetchFor(key, cx);
    cx.notify();
  }

  /** @param {number} delta @param {Context} cx */
  move(delta, cx) {
    const keys = this.order();
    const i = Math.max(0, keys.indexOf(this.sel));
    this.select(keys[Math.min(keys.length - 1, Math.max(0, i + delta))], cx);
  }

  // A selected mod shows its upstream code once its origin answered: read it once per upstream head.
  /** @param {string | null} name @param {Context} cx */
  fetchFor(name, cx) {
    const row = this.rows[name];
    if (!row?.fresh || !row.update || this.details[name] || this.results[name]?.ok) return;
    this.details[name] = { loading: true };
    cx.spawn(async (cx) => { await this.fetchDetails(name); cx.notify(); });
  }

  /** @param {string} name @returns {Promise<void>} */
  async fetchDetails(name) {
    this.details[name] = { loading: true };
    try {
      const r = await sh(["details", name]);
      this.details[name] = JSON.parse(r.stdout.trim().split("\n").pop());
    } catch (e) { this.details[name] = { error: String(/** @type {Error} */ (e)?.message ?? e) }; }
  }

  /** @returns {string[]} */
  conflicting() {
    const names = new Set();
    for (const [name, d] of Object.entries(this.details)) if (d?.conflicts?.length) names.add(name);
    for (const [name, r] of Object.entries(this.results)) if (r && !r.ok && r.conflicts?.length) names.add(name);
    return [...names];
  }

  // The agents that can resolve a conflict here, the main one first: those chosen in Volchan's Herd (setup.json
  // on an installed copy, shared state on the source Mac), else every installed one Herdr knows.
  /** @returns {Agent[]} */
  resolvers() {
    const installed = this.agents.filter((a) => a.installed && a.run?.length);
    const a = this.local?.answers;
    /** @type {{ agents?: string[], main?: string } | null} */
    const choice = a?.agents ? { agents: a.agents, main: a.main_agent } : /** @type {{ agents?: string[], main?: string } | null} */ (shared("herd.agents"));
    const chosen = installed.filter((x) => choice?.agents?.includes(x.key));
    const list = chosen.length ? chosen : installed;
    const main = list.find((x) => x.key === choice?.main) ?? list[0];
    return main ? [main, ...list.filter((x) => x !== main)] : [];
  }

  // What the agent gets for one mod: its conflict, its origin, the upstream commits and the setup's merge note for it.
  /** @param {string} name @returns {Promise<string>} */
  async modContext(name) {
    const up = this.upstream[name] ?? /** @type {Partial<Upstream>} */ ({}), row = this.rows[name] ?? /** @type {Partial<Row>} */ ({}), det = this.details[name] ?? /** @type {Details} */ ({}), res = this.results[name];
    const files = det.conflicts?.length ? det.conflicts : res?.conflicts ?? [];
    const path = `merge-notes/${name.replace(":", "-")}.md`;
    const note = (await readTextFile(`${appHome()}/${path}`).catch(() => /** @type {null} */ (null)))?.trim();
    /** @param {string | undefined} x a commit @returns {string} */
    const short = (x) => (x ?? "?").slice(0, 7);
    return [t("prompt.mod", { mod: name }),
      t("prompt.origin", { repo: up.repo ?? "?", path: up.path ?? "?" }),
      t("prompt.range", { base: short(row.base ?? up.base), head: row.head }),
      t("prompt.files", { files: files.join(", ") || "?" }),
      ...(det.commits?.length ? [t("prompt.commits"), ...det.commits.map((c) => `- ${c.sha} ${c.subject}`)] : []),
      "",
      note ? `${t("prompt.note", { path })}\n\n${note}` : t("prompt.noNote", { path })].join("\n");
  }

  // The first message: the prompt in the language shown, then the setup's files or the mod's context.
  /** @param {string} key "setup" or a mod's name @returns {Promise<string>} */
  async taskFor(key) {
    const kind = key === "setup" ? "setup" : "update", dir = `${appHome()}/prompts`;
    const en = lang() === "en" ? await readTextFile(`${dir}/resolve-${kind}-conflicts.en.md`).catch(() => /** @type {null} */ (null)) : null;
    const prompt = en ?? (await readTextFile(`${dir}/resolve-${kind}-conflicts.md`).catch(() => /** @type {null} */ (null))) ?? "";
    const context = kind === "setup" ? t("prompt.conflictingFiles", { files: (this.setup?.conflicts ?? []).join(", ") }) : await this.modContext(key);
    return `${prompt.trim()}\n\n${context}\n`;
  }

  // The agent starts on this computer's core (never the focused space's machine: space.new/tab.new go there) in the
  // app folder, in a terminal of its own in the background: no window. Its pane here shows its state; it is followed
  // and answered in its terminal, and Updates checks again once that terminal ends (it ends its session when done).
  // key "setup": files the setup's update staged in .merge/_setup; a mod's name: that mod from its origin.
  /** @param {Agent} agent @param {string} key @param {Context} cx */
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
      } catch (e) { error = String(/** @type {Error} */ (e)?.message ?? e); }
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
  /** @returns {void} */
  openTerminal() {
    const r = this.agentRun;
    if (!r) return;
    closeDialog();
    run("terminal.peek", { terminal: r.term });
  }

  /** @returns {void} */
  stopAgent() {
    const r = this.agentRun;
    if (r) hc(["kill", r.term]).catch(() => /** @type {null} */ (null));
  }

  // Follows the agent: its state, and one check once its terminal ends.
  /** @param {Context} cx */
  watchAgent(cx) {
    const ar = this.agentRun;
    const upPath = `${appHome()}/upstream.json`;
    cx.spawn(async (cx) => {
      // A merge ends with upstream.json moving to the new base: that, read every second, shows it whatever the
      // agent's status says or whichever check is still running.
      let up = await readTextFile(upPath).catch(() => /** @type {null} */ (null));
      // A terminal the window doesn't list yet is starting (slower on Windows), not gone.
      const since = Date.now();
      for (let was = null, seen = false; this.agentRun === ar;) {
        const now = await readTextFile(upPath).catch(() => /** @type {null} */ (null));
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
        if (was === "working" && st !== "working" && !ar.worked) { ar.worked = true; setShared(AGENT_KEY, { .../** @type {AgentRun} */ (shared(AGENT_KEY)), worked: true }); }
        // An agent without a first-message argument gets the prompt pasted once ready; a long paste can swallow the
        // Enter sent with it (Claude Code on Windows), so one more Enter if it isn't working 3 s later.
        if (!ar.sent && (st === "idle" || st === "done")) {
          ar.sent = (await hc(["send", ar.term, ar.task]).catch(() => /** @type {null} */ (null)))?.code === 0;
          if (ar.sent) {
            setShared(AGENT_KEY, { .../** @type {AgentRun} */ (shared(AGENT_KEY)), sent: true });
            await cx.sleep(3000);
            if (terminals().find((x) => x.address === ar.term)?.status !== "working") await hc(["keys", ar.term, "enter"]).catch(() => /** @type {null} */ (null));
          }
        }
        // Done or blocked while its terminal still runs: it asks something (it ends its session once finished).
        const asking = ar.sent && ar.worked && (st === "done" || st === "idle" || st === "blocked");
        if (asking !== Boolean(ar.asking)) { ar.asking = asking; cx.notify(); }
        // One check once its terminal has ended (after a check already running, which read the files before).
        if (st === "gone") {
          this.agentRun = null;
          if (/** @type {AgentRun | null} */ (shared(AGENT_KEY))?.term === ar.term) setShared(AGENT_KEY, null);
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
  /** @param {string} key @returns {boolean} */
  resolving(key) {
    const ar = this.agentRun;
    return Boolean(ar) && ar.key === key;
  }

  // head: the upstream commit whose code was on screen; exactly that one is merged, whatever the origin has since.
  /** @param {string} name @param {string} head @returns {Promise<void>} */
  async runOne(name, head) {
    delete this.results[name]; delete this.details[name];
    try {
      const r = await this.locked(this.cacheOf(name), () => sh(["update", name, "--head", String(head), "--json"]));
      this.results[name] = JSON.parse(r.stdout.trim().split("\n").pop());
    } catch (e) { this.results[name] = { ok: false, conflicts: [], error: String(/** @type {Error} */ (e)?.message ?? e) }; }
  }

  /** @param {string[]} names @param {Context} cx @param {boolean} [withSetup] */
  updateMods(names, cx, withSetup) {
    if (this.busy) return;
    this.all = names.length + (withSetup ? 1 : 0) > 1;
    // The heads reviewed, taken at the click: a check finishing meanwhile can't swap in an unread one.
    const heads = Object.fromEntries(names.map((name) => [name, this.rows[name]?.head]));
    cx.spawn(async (cx) => {
      if (withSetup) { this.adding = null; await this.setupTask(cx); }
      for (const name of names) {
        this.busy = name; cx.notify();
        await this.runOne(name, heads[name]);
      }
      this.applyKnown(await this.readKnown(this.names));
      this.busy = null; this.all = false;
      cx.notify();
      if (withSetup) this.checkSetup(cx);
    });
  }

  // The setup's catalogue, counted here: every optional mod this machine supports. It is shown and installed
  // in Volchan's Herd's window.
  /** @returns {CatalogueEntry[]} */
  catalogueEntries() {
    const { offer } = this.setupInfo(), doc = this.doctor;
    const base = this.catalogue.filter((m) => supported(m, doc));
    const next = offer.filter((m) => !base.some((b) => b.id === m.id));
    return [...base, ...next].map((m) => ({ ...m, label: loc(m, "label"), desc: loc(m, "desc"),
      installed: Boolean(doctorMod(doc, m.id)?.installed) || this.added.has(m.id), offered: offer.some((o) => o.id === m.id) }));
  }

  /** @returns {Element} */
  render() {
    const u = this.pieces();
    if (!this.ready) return u.frame(u.header(t("chip.checking"), u.th.working), div().flex_1(), u.footerBar());
    const view = /** @type {ModUpdatesView} */ (/** @type {unknown} */ (this));
    return this.publisher ? view.renderPublisher(u) : view.renderInstall(u);
  }

  // The pieces every page draws with: the dialog kit, this window's header and frame (Esc closes it, arrows move the
  // selection), the agent's panel, the hints, the way to Volchan's Herd.
  pieces() {
    const th = /** @type {Theme} */ (theme()), close = () => closeDialog();
    const k = dialogKit(th, { close: () => close(), esc: t("footer.esc"), toClose: t("footer.toClose"), closeTip: t("header.close"), detail: t("dialog.detail") });
    const { MONO: mono, mark, icon, tile, chip, button, sub, para, label: lbl, section: sec, message, iconButton, footer: footerBar } = k;
    // The kit's hairline: a #rrggbbaa colour it types as a plain string.
    const line = /** @type {Color} */ (k.line);
    /** @param {string} id @returns {string} */
    const modIcon = (id) => MOD_ICON[/** @type {keyof typeof MOD_ICON} */ (id)] ?? "package";
    /** @param {string} text */
    const note = (text) => sub(text).whitespace_normal();
    const rule = () => div().flex_none().h(1).bg(line);
    // The agent writes its summary in Markdown.
    /** @param {string} text Markdown */
    const summaryOf = (text) => div().flex_none().text_size(12.5).text_color(th.muted).line_height("18px").child(TextView.markdown(`mu-summary-${this.sel}`, text).selectable(true).raw_html(false));
    /**
     * @param {string} title @param {string | Element | null} subtitle a line, or an element (coloured paragraph)
     * @param {Element | null} [action] @param {string} [state] a state icon
     */
    const paneHead = (title, subtitle, action, state) => h_flex().flex_none().gap(14).items_start()
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(h_flex().gap(10).items_center().when(Boolean(state), (el) => el.child(mark(state, 18)))
          .child(div().min_w(0).text_size(18).font_bold().truncate().child(title)))
        .when(subtitle != null, (el) => el.child(typeof subtitle === "string" ? para(subtitle) : subtitle)))
      .when(Boolean(action), (el) => el.child(action));


    /** @param {string[]} files @param {string} ic an icon @param {Color} [color] */
    const fileLines = (files, ic, color) => v_flex().flex_none().gap(3).children(files.map((f) => h_flex().gap(7).items_center()
      .child(icon(ic, 12, th.dim)).child(div().min_w(0).truncate().font_family(mono).text_size(11.5).text_color(color ?? th.muted).child(f))));
    // The agent at work in the background: its state; it is followed and answered in its own terminal.
    /** @param {string} key "setup" or a mod's name @returns {Element[]} */
    const agentPanel = (key) => {
      const r = this.agentRun;
      if (!r || r.key !== key) return [];
      const [color, state, title] = r.asking ? [th.ansi3, "warning", t(r.status === "blocked" ? "agent.blockedTitle" : "agent.askingTitle", { agent: r.agent })]
        : r.status === "working" ? [th.working, "working", t("agent.working", { agent: r.agent })] : [th.muted, "queued", t("agent.starting", { agent: r.agent })];
      return [message(color, state, title, r.asking ? t("agent.askingText") : null),
        h_flex().flex_none().gap(8)
          .child(button(`mu-term-${key}`, t("agent.openTerminal"), () => this.openTerminal(), { sm: true, icon: "terminal" }))
          .child(button(`mu-stop-${key}`, t("agent.stop"), () => this.stopAgent(), { sm: true, kind: "ghost", icon: "x" }))];
    };
    /** @param {string} id */
    const showAgent = (id) => button(id, t("agent.openTerminal"), () => this.openTerminal(), { sm: true, icon: "terminal" });
    // Resolve with the main agent; the chevron lists the others. One agent: no chevron. None: disabled.
    // The program table's tile and colour are #rrggbb colours, typed as plain strings.
    /** @param {Agent} a */
    const agentIcon = (a) => div().size(20).flex_none().flex().items_center().justify_center().rounded(5).bg(/** @type {Color} */ (a.tile) ?? `${th.foreground}0d`).border_1().border_color(`${th.foreground}1f`)
      .when(Boolean(a.icon), (el) => el.child(a.tint ? svg(a.icon).size(12).text_color(/** @type {Color} */ (a.color) ?? th.foreground) : image(a.icon).size(12)));
    /** @param {string} key @param {(agent: string) => string} label the button's text for the main agent @param {string} none its text without agents @returns {Element} */
    const fixButton = (key, label, none) => {
      const [main, ...others] = this.resolvers();
      if (!main) return button(`mu-fix-${key}`, none, () => {}, { kind: "soft", icon: "sparkles", off: true, why: t("resolve.noAgentWhy") });
      /** @param {Agent} a @returns {(cx: Context) => void} */
      const go = (a) => (cx) => { this.fixMenu = null; this.resolveWith(a, key, cx); };
      const one = button(`mu-fix-${key}`, label(main.name), go(main), { kind: "soft", icon: "sparkles", busy: this.starting === key });
      if (!others.length) return one;
      const open = this.fixMenu === key;
      const menu = v_flex().w(260).p(4).rounded(10).bg(th.popover ?? th.surface).border_1().border_color(`${th.foreground}24`).shadow_lg()
        .child(div().px(8).pt(4).pb(6).text_size(11).font_semibold().text_color(th.dim).child(t("resolve.otherAgent")))
        .children(others.map((a) => h_flex().id(`mu-fix-${key}-${a.key}`).h(32).px(8).gap(10).items_center().rounded(6).cursor_pointer()
          .hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => go(a)(cx))
          .child(agentIcon(a)).child(div().text_size(12.5).child(a.name))));
      const chevron = div().id(`mu-fix-more-${key}`).h(30).w(28).flex().items_center().justify_center().rounded_r(8).bg(`${th.accent}33`).border_l(1).border_color(`${th.background}80`)
        .cursor_pointer().hover((st) => st.opacity(0.9)).tooltip(t("resolve.otherAgent"))
        .on_click((_e, cx) => { this.fixMenu = open ? null : key; cx.notify(); })
        .child(icon(open ? "chevron-up" : "chevron-down", 13, th.accent));
      return Popup.new(`mu-fix-pop-${key}`, h_flex().flex_none().items_center().child(one.rounded_l(8).rounded_r(0)).child(chevron))
        .anchor("top_right").when(open, (el) => el.content(div().pt(4).child(menu)));
    };
    /** @param {string} text @param {string} [state] */
    const hintOf = (text, state) => h_flex().flex_none().gap(6).items_center().text_size(12).text_color(th.dim).when(Boolean(state), (el) => el.child(mark(state, 12))).child(text);
    const busyHint = () => h_flex().gap(8).items_center().text_size(12.5).text_color(th.muted)
      .child(mark("working", 13)).child(this.busy === "setup" && this.adding ? t("footer.installing", { mod: this.adding }) : t("footer.updating", { name: this.busy === "setup" ? HERD : this.busy }));
    const ago = this.checkedAt ? Math.round((Date.now() - this.checkedAt) / 60000) : null;
    const when = ago === null || ago < 1 ? t("setup.justNow") : t("setup.minAgo", { n: ago });
    const checkingNow = this.checking();
    /** @type {string | null} */
    let meta = null;
    if (checkingNow) meta = this.publisher ? t("header.progress", { done: this.batch.done, total: this.batch.total }) : t("chip.checking");
    else if (ago !== null) meta = ago < 1 ? t("header.checkedNow") : t("header.checkedAgo", { n: ago });
    /** @param {string} headline @param {Color} tone its colour */
    const header = (headline, tone) => k.head({ state: headline, tone, meta,
      title: h_flex().gap(10).items_center().child(t("header.title"))
        .when(Boolean(this.publisher), (el) => el.child(h_flex().id("mu-publisher").flex_none().gap(5).items_center().px(8).py(2).rounded_full().bg(`${th.accent}26`)
          .text_size(11).font_semibold().text_color(th.accent).tooltip(t("header.publisherWhy")).child(icon("key-round", 12, th.accent)).child(t("header.publisher")))
          // The publisher has no setup row: its published version shows beside the chip.
          .when(Boolean(this.local?.version), (el) => el.child(div().flex_none().font_family(mono).text_size(11).font_normal().text_color(th.dim).child(this.local.version)))),
      right: [iconButton("mu-check", checkingNow ? mark("refreshing", 14) : icon("refresh-cw", 14, th.muted), checkingNow ? t("header.checking") : t("header.checkAgain"),
        (/** @type {Context} */ cx) => { if (!this.checking() && !this.busy) { this.recheck(cx); cx.notify(); } }, 28)] });
    // Esc closes it, arrows move the selection.
    /** @param {Element} head @param {Element} body @param {Element | null} [foot] */
    const frame = (head, body, foot) => v_flex().id("mod-updates").size_full().min_h(0).bg(th.popover ?? th.surface).text_color(th.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if (e.key === "up" || e.key === "down") this.move(e.key === "down" ? 1 : -1, cx);
        else return;
        cx.stop_propagation();
      })
      .child(head).child(body).child(foot ?? div());
    // Volchan's Herd's dialog on its Mods section (the catalogue), opened before this one closes: the app stays dimmed.
    // 960 x 720, smaller only when the app is: its size from the rail's foot (islands-workspace-chrome), as the rail opens it.
    const openHerd = () => {
      const v = /** @type {{ width: number, height: number } | null} */ (shared("app.viewport")) ?? { width: 1440, height: 900 }, width = Math.min(960, v.width - 40);
      openOverlay({ mod: "volchan-herd", kind: "dialog", width, height: Math.min(720, v.height - 40), props: { page: "mods", width } });
      closeDialog();
    };
    return { th, k, close, mono, line, mark, icon, tile, chip, button, sub, para, lbl, sec, message, iconButton, footerBar, modIcon, note, rule, summaryOf, paneHead, fileLines, agentPanel, showAgent, agentIcon, fixButton, hintOf, busyHint, ago, when, checkingNow, meta, header, frame, openHerd };
  }

  // What the install page reads: the setup's check, its last result, the catalogue.
  setupView() {
    const info = this.setupInfo(), { s, offer } = info;
    const applied = Boolean(this.setupResult?.ok && this.setupResult.updated);
    const cat = this.catalogueEntries(), catOut = cat.filter((m) => !m.installed);
    const catOthers = catOut.filter((m) => !m.offered).length;
    return { info, applied, cat, catOut, catOthers };
  }

}

Object.assign(ModUpdates.prototype, publisherView, installView);
