import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, appHome, openOverlay, closeOverlay, checking, run, spaces, window, shared, setShared, readTextFile } from "herdr";

const SPACE = "Mod updates";
const PATHENV = "PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin";
// The shared setup: an installed copy (setup.json, written by its installer) checks and updates through its
// configure.py; the machine it is published from (.publish-repo) shows what is not published yet.
// Python scripts, with brew's PATH on macOS/Linux so gh, git and az are found from the app.
// -X utf8: output in UTF-8, not the Windows code page (accents in errors were garbled).
const py = (script, args, timeout) => (window()?.platform === "windows"
  ? exec("python", ["-X", "utf8", script, ...args], { timeout })
  : exec("env", [PATHENV, "python3", "-X", "utf8", script, ...args], { timeout }));
const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } };
const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
const sh = (args) => py(`${appHome()}/bin/herdr-mod-update`, args, 180000);
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const MOD_ICON = { filetree: "folder-tree", "git-graph": "git-branch", "stats-panel": "cpu", "session-bar": "panel-bottom", "pull-requests": "git-pull-request",
  "gh-project": "square-kanban", "devpod-controls": "container", "port-forward": "arrow-right-left", "calendar-day": "calendar", temps: "clock", "auto-title": "type", revive: "rotate-ccw" };

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%)
// and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = "mod-updates.modal";

function openModal(width, height, p) {
  closeModal();
  backdropId = openOverlay({ mod: "mod-updates", kind: "window", frame: "none", width: viewport.width, height: viewport.height, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "mod-updates", kind: "window", width, height, props: { ...p, backdropId } });
  // Also kept where every view (and a reloaded mod) finds them: a backdrop must never outlive its dialog.
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
}

function closeModal() {
  const kept = shared(MODAL_KEY) ?? {};
  for (const id of new Set([modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId])) if (id) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
}

export default class ModUpdates extends View {
  init(_p, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(1000, () => { if (shared(MODAL_KEY)?.backdrop !== props().overlay) closeOverlay(props().overlay); });
    this.keys = cx.focus_handle();
    if (props()?.backdrop || (!props()?.modal && !checking())) return;
    if (props()?.modal) this.keys.focus();
    // rows: name -> last known status, then the fresh one ({ fresh }), or the failure kept beside it ({ failed }).
    this.names = []; this.rows = {}; this.upstream = {}; this.local = null; this.catalogue = []; this.doctor = null;
    this.sel = null; this.picked = false; this.details = {}; this.busy = null; this.error = null; this.results = {};
    this.setup = null; this.setupResult = null; this.choice = {}; this.added = new Map(); this.lastInstall = null;
    this.batch = { done: 0, total: 0 }; this.locks = {}; this.catFilter = null;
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
    const clone = answers?.source ?? publish;
    const catalogue = clone ? await readJson(`${clone}/setup/mods.json`) : null;
    const version = answers?.version ?? (clone ? ((await readTextFile(`${clone}/VERSION`).catch(() => null)) ?? "").trim() : null);
    return { mods: up?.mods ?? null, catalogue: catalogue?.optional ?? [], local: { role: answers ? "install" : publish ? "source" : null, clone, version, answers } };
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
    if (r.code !== 0) throw new Error(lastLine(r) || "check failed");
    return JSON.parse(r.stdout);
  }

  setupRun(args) { return py(`${this.local.clone}/setup/configure.py`, [...args, "--home", appHome()], 600000); }
  publish() { return py(`${appHome()}/bin/herdr-setup-export`, ["--push"], 600000); }
  async checkSetupNow() {
    if (this.local?.role === "install") {
      const r = await this.setupRun(["--check"]);
      return r.code === 0 ? { role: "install", ...JSON.parse(r.stdout) } : { role: "install", error: lastLine(r) };
    }
    const r = await py(`${appHome()}/bin/herdr-setup-export`, ["--status"], 60000);
    return r.code === 0 ? { role: "source", ...JSON.parse(r.stdout) } : { role: "source", error: lastLine(r) };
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
      if (!local.mods) this.error = "upstream.json est illisible";
      this.upstream = local.mods ?? {}; this.names = Object.keys(this.upstream); this.catalogue = local.catalogue; this.local = local.local;
      for (const name of this.names) this.rows[name] = { name };
      this.ensureSel(cx);
      this.recheck(cx);
      cx.notify();
      cx.spawn(async (cx) => {
        let known = [];
        try { known = await this.status(this.names, false); } catch {}
        for (const r of known) if (!r.error && this.rows[r.name] && !this.rows[r.name].fresh && !this.rows[r.name].failed) this.rows[r.name] = { ...r, fresh: false, checking: true };
        cx.notify();
      });
      cx.spawn(async (cx) => { const doctor = await this.readDoctor(); this.doctor = doctor; cx.notify(); });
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
      if (!setup.error) setShared("setup.update", setup.role === "source" ? { role: "source", update: setup.pending.length > 0 || setup.dirty > 0 } : setup);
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

  // A mod of the catalogue: with a setup update waiting, it comes with that update (the new configure.py installs it).
  install(id, cx) {
    if (this.busy) return;
    const never = (this.setup?.offer ?? []).filter((m) => this.choiceOf(m.id) === "never" && m.id !== id).map((m) => m.id);
    this.adding = id;
    this.runSetup(cx, this.setup?.update ? ["--update", "--add", id, ...(never.length ? ["--never", never.join(",")] : [])] : ["--add", id]);
  }

  runSetup(cx, args) {
    if (this.busy) return;
    cx.spawn(async (cx) => { await this.setupTask(cx, args); this.checkSetup(cx); });
  }

  async setupTask(cx, args) {
    const source = this.setup?.role === "source", adding = this.adding;
    const updated = source || !args || args.includes("--update");
    const before = { names: new Set(this.names), installed: this.doctor ? new Set(Object.values(this.doctor).filter((m) => m.installed).map((m) => m.id)) : null };
    this.busy = "setup"; this.setupResult = null; this.lastInstall = null; cx.notify();
    let result;
    try {
      const r = source ? await this.publish() : await this.setupRun(args ?? ["--update", ...this.choiceArgs()]);
      // A blocked publish lists what it found: show the first lines, not only the last one.
      const blocked = r.stdout.includes("Personal data left") ? r.stdout.trim().split("\n").slice(0, 6).join("\n") : null;
      result = r.code === 0 ? { ok: true, text: lastLine(r) } : { ok: false, error: blocked ?? lastLine(r) };
    } catch (e) { result = { ok: false, error: String(e?.message ?? e) }; }
    Object.assign(result, { updated, adding, all: this.all, version: updated && !source ? this.setup?.latest : this.setup?.current });
    if (!result.ok || source) { this.busy = null; this.setupResult = result; this.lastInstall = this.all ? null : result; cx.notify(); return; }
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
    const changes = source && s ? (s.pending?.length ?? 0) + (s.dirty ? 1 : 0) : 0;
    const offer = s && !source ? (s.offer ?? []) : [];
    const needs = Boolean(s) && !s.error && (source ? changes > 0 : Boolean(s.update) || offer.length > 0);
    return { s, source, changes, offer, needs, present: Boolean(this.local?.role) };
  }

  order() {
    const { present } = this.setupInfo();
    const added = [...this.added.keys()];
    return [...(present ? ["setup"] : []), ...(this.catalogue.length ? ["catalogue"] : []), ...added, ...this.names.filter((n) => !this.added.has(n))];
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

  resolveWithClaude(names) {
    // The tab opens in the app folder (appHome, custom homes included), through the login shell for claude's PATH.
    const script = 'exec claude "$(cat prompts/resolve-update-conflicts.md; printf "\\n\\nMods en conflit : %s\\n" "$1")"';
    const argv = window()?.platform === "windows"
      ? ["bash", "-lc", script, "_", names.join(", ")]
      : [window()?.platform === "macos" ? "zsh" : "bash", "-ic", script, "_", names.join(", ")];
    const folder = appHome();
    const home = spaces().find((x) => x.name === SPACE && !x.machine);
    if (home) run("tab.new", { space: home.id, folder, argv, name: names.length === 1 ? names[0] : "conflicts", focus: true });
    else run("space.new", { name: SPACE, folder, argv, focus: true });
    closeModal();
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

  // The setup's catalogue: every optional mod this machine supports, with what it needs and the answer given.
  catalogueEntries() {
    const { offer } = this.setupInfo(), doc = this.doctor, ans = this.local?.answers ?? {};
    const byId = new Map(offer.map((m) => [m.id, m])), os = window()?.platform;
    const base = this.catalogue.filter((m) => doc?.[m.id]?.supported ?? (!m.os || m.os.includes(os)));
    const next = offer.filter((m) => !base.some((b) => b.id === m.id));
    return [...base, ...next].map((m) => {
      const installed = Boolean(doc?.[m.id]?.installed) || this.added.has(m.id);
      const o = byId.get(m.id);
      let answer = null;
      if (installed) answer = "installé";
      else if (o && !o.later) answer = "proposé";
      else if (o?.later || (ans.later ?? []).includes(m.id)) answer = "plus tard";
      else if ((ans.never ?? []).includes(m.id)) answer = "jamais";
      const missing = doc?.[m.id]?.missing ?? [];
      const needs = (m.needs ?? []).map((alts) => ({ label: alts.join(" ou "), ok: doc ? !missing.includes(alts.join(" or ")) : null }));
      return { ...m, installed, answer, missing, needs, known: Boolean(doc), offered: Boolean(o) };
    });
  }

  render() {
    if (props()?.backdrop) return div().id("mu-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    // Opened as a dialog (the rail's button, mod.open): it measures the app and reopens itself as a window.
    if (!props()?.modal && !checking()) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) { this.reopened = true; openModal(900, 780, { modal: true }); }
      return div();
    }
    const t = theme(), close = () => closeModal();
    const mono = "JetBrainsMono Nerd Font", line = t.foreground + "14";
    const TONE = { success: t.ansi2, failed: t.ansi1, warning: t.ansi3, working: t.working, refreshing: t.working, refresh: t.accent, queued: t.dim, none: t.dim };
    const mark = (state, size = 14) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(TONE[state]);
    const icon = (name, size, color) => svg(`mods/mod-updates/${name}.svg`).size(size).flex_none().text_color(color);
    const modIcon = (id) => MOD_ICON[id] ?? "package";
    const tile = (name, size, color) => div().size(size).flex_none().flex().items_center().justify_center().rounded(size > 30 ? 10 : 8).bg(color + "26").child(icon(name, Math.round(size / 2) + 1, color));
    const chip = (text, color, bg) => div().flex_none().px(7).py(1).rounded_full().text_size(11).font_semibold().text_color(color).bg(bg ?? color + "1f").child(text);
    // primary: the one action of the dialog; soft: the selected item's action; ghost: neutral.
    const button = (id, label, onClick, { kind, busy, icon: ic, sm, off, why } = {}) => div().id(id).h(sm ? 26 : 30).px(sm ? 10 : 14).gap(6).flex().items_center().flex_none().rounded(8).text_size(sm ? 12 : 12.5).font_semibold()
      .bg(kind === "primary" && !busy ? t.accent : kind === "soft" ? t.accent + "33" : t.foreground + "12")
      .text_color(kind === "primary" && !busy ? t.accent_foreground ?? t.background : t.foreground)
      .when(Boolean(off || busy), (el) => el.opacity(off ? 0.45 : 1).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off && !busy, (el) => el.cursor_pointer().hover((st) => st.opacity(0.9)).on_click(onClick))
      .when(Boolean(busy), (el) => el.child(mark("working", 12)))
      .when(Boolean(ic) && !busy, (el) => el.child(icon(ic, 13, kind === "soft" ? t.accent : t.foreground)))
      .child(label);
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? t.dim).child(text);
    const para = (text, color) => div().text_size(12.5).text_color(color ?? t.muted).whitespace_normal().line_height("18px").child(text);
    const note = (text) => sub(text).whitespace_normal().line_height("16px");
    const lbl = (text) => div().text_size(11).font_semibold().text_color(t.dim).child(text.toUpperCase());
    const sec = (label, ...children) => v_flex().flex_none().gap(8).child(lbl(label)).children(children.flat().filter(Boolean));
    const rule = () => div().flex_none().h(1).bg(line);
    const message = (color, state, title, text) => h_flex().flex_none().gap(10).items_start().px(12).py(10).rounded(8).bg(color + "14").border_1().border_color(color + "40")
      .child(div().pt(1).child(mark(state, 14)))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().text_size(11.5).font_semibold().text_color(color).child(title))
        .when(Boolean(text), (el) => el.child(div().text_size(11.5).text_color(t.muted).whitespace_normal().line_height("16px").child(text))));
    const paneHead = (title, subtitle, action, state) => h_flex().flex_none().gap(14).items_start()
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(h_flex().gap(10).items_center().when(Boolean(state), (el) => el.child(mark(state, 18)))
          .child(div().min_w(0).text_size(18).font_bold().truncate().child(title)))
        .when(subtitle != null, (el) => el.child(typeof subtitle === "string" ? para(subtitle) : subtitle)))
      .when(Boolean(action), (el) => el.child(action));
    const seg = (m) => h_flex().flex_none().gap(2).p(2).rounded(7).bg(t.foreground + "0d").children([["add", "Installer"], ["later", "Plus tard"], ["never", "Jamais"]].map(([c, text]) => {
      const on = this.choiceOf(m.id) === c;
      return div().id(`mu-offer-${m.id}-${c}`).px(8).py(3).rounded(5).text_size(11).font_semibold()
        .when(on, (el) => el.bg((c === "never" ? t.ansi1 : t.accent) + "33").text_color(t.foreground))
        .when(!on, (el) => el.text_color(t.dim).cursor_pointer().hover((st) => st.text_color(t.foreground)).on_click((_e, cx) => { this.choice[m.id] = c; cx.notify(); }))
        .child(text);
    }));

    const info = this.setupInfo(), { s, source, changes, offer } = info;
    const conflicts = this.conflicting(), keys = this.order();
    const rowOf = (name) => this.rows[name];
    const tracked = this.names.map(rowOf).filter(Boolean);
    const todo = tracked.filter((r) => r.fresh && r.update);
    const sel = keys.includes(this.sel) ? this.sel : keys[0] ?? null;
    // The selected mod's upstream code is on screen (its review or its conflict pane): that head counts as read.
    const selRow = rowOf(sel), selDet = this.details[sel];
    if (selRow?.fresh && selRow.update && !this.results[sel] && selDet?.diff && selDet.head === selRow.head && this.busy !== sel) this.seen.add(`${sel}@${selRow.head}`);
    const ready = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name]?.ok && this.seen.has(`${r.name}@${r.head}`));
    const setupUpdatable = !source && Boolean(s?.update) && !s?.error && !(this.setupResult?.ok && this.setupResult.updated);
    const count = ready.length + (setupUpdatable ? 1 : 0);
    const checkingNow = this.checking();
    const cat = this.catalogueEntries(), catOut = cat.filter((m) => !m.installed), catNew = s?.new ?? 0;
    const catOthers = catOut.filter((m) => !m.offered).length;
    const applied = Boolean(this.setupResult?.ok && this.setupResult.updated && !source);

    const ACTION = { "take upstream": ["nouveau", t.ansi2], merged: ["fusionné", t.ansi4 ?? t.accent], same: ["identique", t.dim], "removed upstream": ["retiré", t.ansi3] };
    const diffTone = (l) => {
      if (l.startsWith("+++") || l.startsWith("---") || l.startsWith("diff ") || l.startsWith("index ")) return t.dim;
      if (l.startsWith("+")) return t.ansi2;
      if (l.startsWith("-")) return t.ansi1;
      if (l.startsWith("@@")) return t.ansi4 ?? t.accent;
      return t.muted;
    };

    const knownMeta = (r) => {
      if (r.update) return plural(r.upstream_changed, "fichier changé à l'origine", "fichiers changés à l'origine");
      if (r.patched != null) return r.patched ? plural(r.patched, "modification à toi", "modifications à toi") : "Identique à l'origine";
      return null;
    };
    const modInfo = (r) => {
      const res = this.results[r.name], det = this.details[r.name], busy = this.busy === r.name;
      const conflictFiles = det?.conflicts?.length ? det.conflicts : res && !res.ok && res.conflicts?.length ? res.conflicts : null;
      const reviewed = this.seen.has(`${r.name}@${r.head}`);
      const queued = this.all && ready.includes(r) && !res && !busy;
      let state = "refresh", meta, tag = null;
      if (busy) return { res, det, busy, state: "working", meta: "En cours" };
      if (res?.ok) return { res, det, state: "success", meta: "Appliqué, déjà actif" };
      if (r.failed) return { res, det, state: "failed", meta: "Vérification impossible" };
      if (!r.fresh) return { res, det, stale: true, state: "refreshing", meta: knownMeta(r) ?? "Vérification…", tag: ["vérification…", t.working] };
      if (!r.update && !res) return { res, det, state: "success", meta: knownMeta(r) };
      if (conflictFiles) { state = "warning"; meta = `Conflit sur ${conflictFiles.join(", ")}`; }
      else if (res) { state = "failed"; meta = "Échec, rien n'a été appliqué"; }
      else if (queued) { state = "queued"; meta = "En file"; }
      else if (r.both > 0 && (!det || det.loading)) { state = "refreshing"; meta = "Recherche de conflits…"; }
      else {
        meta = det?.commits ? `${plural(det.commits.length, "commit", "commits")}, ${plural(det.files.length, "fichier", "fichiers")}` : plural(r.upstream_changed, "fichier changé", "fichiers changés");
        tag = reviewed ? ["Relu", t.ansi2] : ["À relire", t.ansi3];
      }
      return { res, det, busy, conflictFiles, reviewed, queued, state, meta, tag };
    };
    const setupRow = () => {
      const res = this.setupResult, busy = this.busy === "setup";
      const notes = s?.notes?.length ?? 0;
      if (busy) return { state: "working", meta: source ? "Publication…" : this.adding ? `Installation de ${this.adding}…` : "Mise à jour…" };
      if (applied) return { state: "success", meta: `${res.version ?? s?.current}, appliqué, déjà actif`, done: true };
      if (res && !res.ok && !res.adding) return { state: "failed", meta: "Échec, rien n'a été appliqué" };
      if (res?.ok && source) return { state: "success", meta: "Publié" };
      if (!s) return { state: "refreshing", meta: this.local?.version ? `${this.local.version} · vérification…` : "Vérification…" };
      if (s.error) return { state: "failed", meta: "Vérification impossible" };
      if (source) return changes ? { state: "refresh", meta: plural(changes, "changement à publier", "changements à publier") } : { state: "success", meta: `${s.version} publié` };
      if (s.update || offer.length) {
        return { state: "refresh", meta: [s.update ? (notes > 1 ? plural(notes, "version", "versions") : `vers ${s.latest}`) : null, offer.length ? plural(offer.length, "mod proposé", "mods proposés") : null].filter(Boolean).join(", ") };
      }
      return { state: "success", meta: `${s.current}, à jour` };
    };

    // ---------- list ----------
    const row = (key, state, name, meta, { tag, isNew, dim } = {}) => {
      const on = key === sel;
      return h_flex().id(`mu-row-${key}`).flex_none().h(40).px(10).gap(10).rounded(8).cursor_pointer()
        .when(on, (el) => el.bg(t.accent + "1f")).when(!on, (el) => el.hover((st) => st.bg(t.hover ?? t.foreground + "0d")))
        .on_click((_e, cx) => this.select(key, cx))
        .child(mark(state, 14))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_semibold().truncate().text_color(dim ? t.muted : t.foreground).child(name))
          .child(sub(meta).truncate()))
        .when(Boolean(isNew), (el) => el.child(chip("nouveau", t.accent, t.accent + "33")))
        .when(Boolean(tag), (el) => el.child(chip(tag?.[0], tag?.[1])));
    };
    const modRow = (name) => {
      const r = rowOf(name), isNew = this.added.has(name);
      if (!r) return row(name, "success", name, "Installé, déjà actif", { isNew });
      const x = modInfo(r);
      if (isNew && x.stale) return row(name, x.state, name, "Vérification…", { isNew });
      return row(name, x.state, name, x.meta, { tag: x.tag, isNew, dim: x.stale });
    };
    const setupListRow = () => {
      const x = setupRow(), on = sel === "setup", hot = info.needs || Boolean(s?.error) || (this.setupResult && !this.setupResult.ok && !this.setupResult.adding);
      return h_flex().id("mu-row-setup").flex_none().mt(8).h(56).px(10).gap(10).rounded(10).cursor_pointer()
        .bg(on ? t.accent + "1f" : t.foreground + "0d").border_1().border_color(hot ? t.accent + "55" : t.foreground + "24")
        .when(!on, (el) => el.hover((st) => st.bg(t.hover ?? t.foreground + "14")))
        .on_click((_e, cx) => this.select("setup", cx))
        .child(mark(x.state, 16))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(13.5).font_bold().truncate().child("Setup Herdr"))
          .child(sub(source ? `Mac source, ${x.meta[0].toLowerCase()}${x.meta.slice(1)}` : x.meta).truncate()))
        .child(chip(x.done ? "fait" : "en premier", t.accent, t.accent + "26"));
    };
    const catalogueRow = () => {
      const on = sel === "catalogue";
      return h_flex().id("mu-row-catalogue").flex_none().mt(4).h(40).px(10).gap(10).rounded(8).cursor_pointer()
        .when(on, (el) => el.bg(t.accent + "1f")).when(!on, (el) => el.hover((st) => st.bg(t.hover ?? t.foreground + "0d")))
        .on_click((_e, cx) => this.select("catalogue", cx))
        .child(icon("layout-grid", 14, catNew || on ? t.accent : t.dim))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_semibold().child("Catalogue du setup"))
          .child(sub(this.doctor ? `${plural(cat.length, "mod", "mods")}, ${catOut.length ? `${catOut.length} pas ${catOut.length > 1 ? "installés" : "installé"}` : "tous installés"}` : plural(cat.length, "mod", "mods")).truncate()))
        .when(catNew > 0, (el) => el.child(chip(plural(catNew, "nouveau", "nouveaux"), t.accent, t.accent + "26")));
    };
    const addedNames = [...this.added.keys()];
    const listed = this.names.filter((n) => !this.added.has(n));
    const list = v_flex().flex_none().gap(2)
      .when(info.present, (el) => el.child(setupListRow()))
      .when(this.catalogue.length > 0, (el) => el.child(catalogueRow()))
      .when(addedNames.length > 0, (el) => el.child(v_flex().flex_none().gap(2).mt(4).ml(18).pl(6).border_l(1).border_color(t.accent + "55").children(addedNames.map(modRow))))
      .when(listed.length > 0, (el) => el.child(lbl(`Mods suivis (${listed.length})`).px(10).pt(12).pb(4)).children(listed.map(modRow)));

    // ---------- detail ----------
    const ago = this.checkedAt ? Math.round((Date.now() - this.checkedAt) / 60000) : null;
    const done = () => {
      const items = [...(applied ? [["Setup Herdr", `${this.setupResult.version ?? s?.current}, déjà actif, sans redémarrer Herdr`]] : []),
        ...Object.entries(this.results).filter(([, r]) => r?.ok).map(([name, r]) => [name, `${plural(r.files, "fichier", "fichiers")}, déjà actif. Sauvegarde conservée`])];
      if (!items.length) return [];
      return [rule(), sec("Déjà appliqué", items.map(([name, text]) => h_flex().gap(10).items_center().text_size(12.5)
        .child(mark("success", 13)).child(div().font_semibold().child(name)).child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(text))))];
    };
    const catLine = (text) => h_flex().id("mu-to-catalogue").flex_none().gap(8).items_center().cursor_pointer().text_color(t.dim).hover((st) => st.text_color(t.foreground))
      .on_click((_e, cx) => this.select("catalogue", cx))
      .child(icon("layout-grid", 13, t.dim)).child(div().text_size(11.5).child(text));
    const addedLine = (name) => {
      const r = rowOf(name), e = cat.find((m) => m.id === name);
      let state = "success", text = "Installé, déjà actif. Il suit les versions du setup";
      if (r && !r.fresh && !r.failed) { state = "refreshing"; text = "Installé, déjà actif. Vérification de son origine…"; }
      else if (r) { const x = modInfo(r); state = x.state; text = `Installé, déjà actif. ${x.meta}`; }
      return h_flex().id(`mu-added-${name}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10).bg(t.foreground + "0d").border_1().border_color(t.accent + "55").cursor_pointer()
        .on_click((_e, cx) => this.select(name, cx))
        .child(tile(modIcon(name), 28, t.accent))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(e?.label ?? name)).child(sub(text).truncate()))
        .child(mark(state, 14));
    };
    const setupPane = () => {
      const res = this.setupResult, busy = this.busy === "setup";
      const title = source ? "Setup Herdr, Mac source" : "Setup Herdr";
      if (busy) return [paneHead(title, source ? "Publication…" : this.adding ? `Installation de ${this.adding}…` : "Mise à jour…", null, "working"),
        para(source ? "Envoi des changements vers le dépôt du setup" : "Sauvegarde, puis application. Rien ne redémarre")];
      if (res?.ok && source) return [paneHead(title, `Publié (${res.text}). Les installations le voient dans l'heure`, null, "success")];
      if (applied) {
        const mine = addedNames.filter((n) => this.added.get(n) === "setup");
        return [paneHead(title, "Appliqué, déjà actif, sans redémarrer Herdr. Sauvegarde conservée", null, "success"),
          ...(mine.length ? [sec("Ajouté par cette version", mine.map(addedLine),
            note("Chaque mod ajouté rejoint la liste, marqué nouveau. Celui qui suit une origine se vérifie tout seul ; les autres suivent les versions du setup."))] : []),
          sec("Version", div().font_family(mono).text_size(12.5).child(res.version ?? s?.current ?? "")), ...done()];
      }
      if (res && !res.ok && !res.adding) return [paneHead(title, para("Échec, rien n'a été appliqué", t.ansi1), button("mu-setup-retry", "Réessayer", (_e, cx) => this.runSetup(cx), { kind: "soft", icon: "rotate-ccw", off: Boolean(this.busy), why: "Une mise à jour est en cours" }), "failed"),
        message(t.ansi1, "failed", source ? "La publication a échoué" : "La mise à jour du setup a échoué", res.error), ...done()];
      if (!s) return [paneHead(title, source ? "Lecture des changements à publier…" : "Vérification de la version publiée…", null, "refreshing"),
        sec(source ? "Version" : "Installé", div().font_family(mono).text_size(12.5).child(this.local?.version || "?")),
        sec("Pourquoi en premier", para("Le setup apporte tes mods et les copies retouchées des mods suivis. Il s'installe avant eux, puis chaque mod se vérifie à partir de sa nouvelle version.")),
        sec("Pendant ce temps", para("Chaque mod de la liste se vérifie de son côté. Tu peux en ouvrir un sans attendre les autres."))];
      if (s.error) return [paneHead(title, null, button("mu-setup-check", "Vérifier à nouveau", (_e, cx) => this.checkSetup(cx), { kind: "soft", icon: "refresh-cw" }), "failed"),
        message(t.ansi1, "failed", "Impossible de vérifier le setup", s.error)];
      if (source) {
        const head = paneHead(title, changes ? `${s.version} publié, ${plural(changes, "changement à publier", "changements à publier")}` : `${s.version} publié, rien de nouveau`,
          changes ? button("mu-setup", "Publier", (_e, cx) => { this.adding = null; this.runSetup(cx); }, { kind: "soft", off: Boolean(this.busy), why: "Une mise à jour est en cours" }) : null, changes ? null : "success");
        return [head,
          ...(s.pending?.length ? [sec("Pas encore publié", s.pending.map((n) => div().text_size(12.5).whitespace_normal().child(n)))] : []),
          ...(s.dirty ? [sub(plural(s.dirty, "fichier non commité, inclus à la publication", "fichiers non commités, inclus à la publication"))] : []),
          ...(this.catalogue.length ? [sec("Mods du setup", para(`${plural(cat.length, "mod", "mods")} dans le catalogue, publiés avec le setup.`), div().flex().child(button("mu-open-cat", "Ouvrir le catalogue", (_e, cx) => this.select("catalogue", cx), { sm: true, icon: "layout-grid" })))] : [])];
      }
      if (!s.update && !offer.length) {
        return [paneHead(title, `${s.current}, à jour`, null, "success"),
          sec("Installé", div().font_family(mono).text_size(12.5).child(`${s.current}, vérifié ${ago === null || ago < 1 ? "à l'instant" : `il y a ${ago} min`}`)),
          ...(this.catalogue.length ? [sec("Mods du setup", para(this.doctor ? `${cat.length - catOut.length} installés. ${catOut.length ? `${plural(catOut.length, "autre", "autres")} dans le catalogue, rien de nouveau.` : "Tous les mods du setup sont installés."}` : `${plural(cat.length, "mod", "mods")} dans le catalogue.`),
            div().flex().child(button("mu-open-cat", "Ouvrir le catalogue", (_e, cx) => this.select("catalogue", cx), { sm: true, icon: "layout-grid" })))] : []), ...done()];
      }
      const answered = !s.update && offer.length > 0;
      let action = null;
      if (s.update) action = button("mu-setup", "Mettre à jour", (_e, cx) => { this.adding = null; this.runSetup(cx); }, { kind: "soft", off: Boolean(this.busy), why: "Une mise à jour est en cours" });
      else if (answered) action = button("mu-setup-apply", "Appliquer mes choix", (_e, cx) => { this.adding = null; this.runSetup(cx, this.choiceArgs(true)); }, { kind: "soft", off: Boolean(this.busy), why: "Une mise à jour est en cours" });
      const jump = h_flex().gap(6).font_family(mono).text_size(12.5).text_color(t.muted).child(s.current).child(div().text_color(t.dim).child("vers")).child(div().text_color(t.accent).font_semibold().child(s.latest));
      const notes = (s.notes ?? []).filter((v) => v.notes.length);
      return [paneHead(title, s.update ? jump : `${s.current}, ${plural(offer.length, "mod proposé", "mods proposés")}`, action),
        ...(s.update && notes.length ? [sec("Ce qui change", notes.map((v) => h_flex().gap(12).items_start()
          .child(div().flex_none().w(104).pt(1).font_family(mono).text_size(11.5).text_color(t.dim).child(v.version))
          .child(v_flex().flex_1().min_w(0).gap(4).children(v.notes.map((n) => div().text_size(12.5).whitespace_normal().line_height("18px").child(n))))))] : []),
        ...(offer.length ? [sec(s.update ? "Nouveau avec cette version" : "Mods proposés",
          offer.map((m) => h_flex().gap(12).items_center().px(12).py(10).rounded(10).bg(t.foreground + "0d").border_1().border_color(t.accent + "55")
            .child(tile(modIcon(m.id), 28, t.accent))
            .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(m.id)).child(div().text_size(11.5).text_color(t.dim).whitespace_normal().child(m.desc)))
            .child(seg(m))),
          note(s.update ? "Choisi une fois : Plus tard le repropose à la prochaine version, Jamais ne le propose plus." : "Plus tard : proposé à la prochaine mise à jour. Jamais : plus proposé, reste installable depuis le catalogue."))] : []),
        ...(catOthers ? [catLine(catOthers > 1 ? `Les ${catOthers} autres mods du setup sont dans le catalogue.` : "Un autre mod du setup est dans le catalogue.")] : []),
        ...done()];
    };
    const prereqs = (m) => {
      if (!m.known) return div();
      if (!m.needs.length) return sub("Aucun prérequis").text_size(11);
      return h_flex().flex_wrap().gap_x(10).gap_y(2).children(m.needs.map((n) => h_flex().gap(5).items_center()
        .child(mark(n.ok ? "success" : "failed", 12)).child(div().text_size(11).text_color(n.ok ? t.muted : t.ansi1).child(`${n.label} ${n.ok ? "trouvé" : "introuvable"}`))));
    };
    const catCard = (m) => {
      const fresh = this.added.has(m.id), off = m.missing.length > 0;
      const r = rowOf(m.id);
      let chipEl = null;
      if (fresh) chipEl = chip("nouveau", t.accent, t.accent + "33");
      else if (m.answer === "installé") chipEl = chip("installé", t.ansi2);
      else if (m.answer === "proposé") chipEl = chip("nouveau", t.accent, t.accent + "26");
      else if (m.answer === "plus tard") chipEl = chip("plus tard", t.muted, t.foreground + "0d");
      else if (m.answer === "jamais") chipEl = chip("jamais", t.dim, t.foreground + "0d");
      let action = null;
      if (fresh) {
        const checkingIt = r && !r.fresh && !r.failed;
        action = h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(t.ansi2).child(mark(checkingIt ? "refreshing" : "success", 12)).child(checkingIt ? "Installé, vérification…" : "Installé, déjà actif");
      } else if (m.installed) action = null;
      else if (m.answer === "proposé" && s?.update) action = seg(m);
      else {
        const busy = this.busy === "setup" && this.adding === m.id;
        let why = null;
        if (source) why = "Mac source : les mods du setup sont déjà dans ce dossier";
        else if (off) why = `${m.missing.join(", ").replaceAll(" or ", " ou ")} introuvable sur ce poste`;
        else if (this.busy) why = "Une mise à jour est en cours";
        else if (!m.known) why = "Lecture des prérequis…";
        action = button(`mu-add-${m.id}`, busy ? "Installation…" : "Installer", (_e, cx) => this.install(m.id, cx), { kind: "soft", sm: true, icon: "plus", busy, off: !busy && Boolean(why), why });
      }
      return v_flex().flex_1().min_w(0).gap(8).p(12).rounded(10).bg(t.foreground + "0d").border_1()
        .border_color(fresh ? t.ansi2 + "55" : m.answer === "proposé" ? t.accent + "55" : t.foreground + "24")
        .child(h_flex().gap(10).items_center()
          .child(tile(modIcon(m.id), 28, off ? t.dim : t.accent))
          .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().truncate().child(m.label ?? m.id)).child(div().font_family(mono).text_size(10.5).text_color(t.dim).truncate().child(m.id)))
          .when(Boolean(chipEl), (el) => el.child(chipEl)))
        .child(div().h(32).overflow_hidden().text_size(11.5).text_color(t.muted).whitespace_normal().line_height("16px").child(m.desc ? m.desc[0].toUpperCase() + m.desc.slice(1) : ""))
        .child(h_flex().min_h(26).gap(8).items_center().child(div().flex_1().min_w(0).child(m.answer === "proposé" && s?.update && !fresh ? div() : prereqs(m))).when(Boolean(action), (el) => el.child(action)));
    };
    const cataloguePane = () => {
      const filter = this.catFilter ?? (catOut.length ? "out" : "all");
      // A mod installed from here stays in view with its result.
      const shown = filter === "out" ? cat.filter((m) => !m.installed || this.added.has(m.id)) : filter === "in" ? cat.filter((m) => m.installed) : cat;
      const tabs = h_flex().flex_none().gap(2).p(2).rounded(8).bg(t.foreground + "0d").children([["out", `Pas installés (${catOut.length})`], ["in", `Installés (${cat.length - catOut.length})`], ["all", `Tous (${cat.length})`]].map(([k, text]) =>
        div().id(`mu-cat-${k}`).px(10).py(4).rounded(6).text_size(12).font_semibold()
          .when(k === filter, (el) => el.bg(t.accent + "33").text_color(t.foreground))
          .when(k !== filter, (el) => el.text_color(t.dim).cursor_pointer().hover((st) => st.text_color(t.foreground)).on_click((_e, cx) => { this.catFilter = k; cx.notify(); }))
          .child(text)));
      const pairs = [];
      for (let i = 0; i < shown.length; i += 2) pairs.push(h_flex().flex_none().gap(10).items_stretch().child(catCard(shown[i])).child(shown[i + 1] ? catCard(shown[i + 1]) : div().flex_1().min_w(0)));
      const waiting = catOut.filter((m) => m.missing.length).map((m) => `${m.id} attend ${m.missing.join(", ").replaceAll(" or ", " ou ")} sur ce poste.`);
      const res = this.setupResult;
      return [h_flex().flex_none().gap(12).items_start()
          .child(tile("layout-grid", 38, t.accent))
          .child(v_flex().flex_1().min_w(0).gap(3).child(div().text_size(18).font_bold().child("Catalogue du setup"))
            .child(para("Les mods que le setup sait installer. Rien ne s'installe sans toi."))),
        ...(res && !res.ok && res.adding ? [message(t.ansi1, "failed", `L'installation de ${res.adding} a échoué, rien n'a été appliqué`, res.error)] : []),
        div().flex().child(tabs),
        ...(this.doctor || filter !== "out" ? [] : [sub("Lecture des mods installés…")]),
        ...(shown.length ? pairs : [sub(filter === "out" ? "Tous les mods du setup sont installés sur ce poste." : "Aucun mod")]),
        note([...waiting, "Un mod refusé (Jamais) reste ici, installable à tout moment.",
          ...(s?.update && !source ? [`Installer passe aussi le setup en ${s.latest}, avec les changements de cette version.`] : [])].join(" "))];
    };
    const commitsOf = (d) => {
      const shown = d.commits.slice(0, 6);
      return [...shown.map((c) => h_flex().gap(10).items_start().text_size(12.5)
        .child(div().flex_none().w(58).pt(1).font_family(mono).text_size(11).text_color(t.dim).child(c.sha))
        .child(div().flex_1().min_w(0).truncate().child(c.subject))
        .child(div().flex_none().text_size(11.5).text_color(t.dim).child(c.date))),
        ...(d.commits.length > shown.length ? [sub(`et ${plural(d.commits.length - shown.length, "autre", "autres")}`)] : [])];
    };
    const filesOf = (d) => h_flex().flex_wrap().gap_x(16).gap_y(6).children(d.files.slice(0, 12).map((f) => {
      const [text, color] = f.action.startsWith("CONFLICT") ? ["conflit", t.ansi1] : (ACTION[f.action] ?? [f.action, t.dim]);
      return h_flex().gap(6).items_center().child(div().font_family(mono).text_size(12).child(f.file)).child(div().text_size(11).font_semibold().text_color(color).child(text));
    })).when(d.files.length > 12, (el) => el.child(sub(`et ${d.files.length - 12} autres`)));
    const diffBlock = (r, d, label, reviewed, footnote) => v_flex().flex_1().min_h(0).gap(8)
      .child(h_flex().flex_none().gap(8).items_center().child(lbl(label).flex_1())
        .when(reviewed, (el) => el.child(h_flex().gap(5).items_center().text_size(11.5).text_color(t.ansi2).child(icon("eye", 13, t.ansi2)).child("Relu"))))
      .child(v_flex().id(`mu-diff-${r.name}`).flex_1().min_h(0).px(10).py(8).rounded(8).bg(t.background).overflow_y_scrollbar()
        .child(v_flex().flex_none().font_family(mono).text_size(11).line_height("16px")
          .children((d.diff ?? []).map((l) => div().whitespace_normal().text_color(diffTone(l)).child(l || " ")))
          .when(!d.diff?.length, (el) => el.child(sub("Aucune ligne de code ne change")))
          .when(d.diff_more > 0, (el) => el.child(div().mt(4).text_color(t.dim).child(`… ${d.diff_more} lignes de plus`)))))
      .child(sub(footnote).flex_none().whitespace_normal());
    const originSecs = (r) => {
      const up = this.upstream?.[r.name];
      return [sec("Origine", div().font_family(mono).text_size(12).text_color(t.foreground).whitespace_normal().child(up ? `${up.repo.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "")} · ${up.path}` : "Inconnue")),
        sec("Version copiée", div().font_family(mono).text_size(12).text_color(t.muted).child((r.base ?? up?.base ?? "").slice(0, 7) || "?")),
        ...(r.patched != null ? [sec("Tes modifications", para(r.patched ? `${plural(r.patched, "fichier modifié", "fichiers modifiés")} ici, gardés à chaque mise à jour` : "Aucune : le mod est identique à l'origine"))] : [])];
    };
    // A mod's pane: { fill } when its diff takes the rest of the height, so the pane itself doesn't scroll.
    const modPane = (r) => {
      const x = modInfo(r), { res, det } = x;
      const recheck = (_e, cx) => this.checkMods(cx, this.names.filter((n) => this.cacheOf(n) === this.cacheOf(r.name) && (n === r.name || this.rows[n]?.failed)));
      if (r.failed && !x.busy && !res) {
        const known = knownMeta(r);
        return { items: [paneHead(r.name, para("Vérification impossible", t.ansi1), button(`mu-recheck-${r.name}`, "Réessayer", recheck, { kind: "soft", icon: "rotate-ccw", off: Boolean(r.checking) }), "failed"),
          message(t.ansi1, "failed", "L'origine de ce mod ne répond pas", `${r.failed}. Les autres mods ne sont pas touchés. Réessaie dans un moment, ou vérifie la connexion.`),
          ...(known ? [sec("Dernier état connu", h_flex().gap(8).items_center().child(mark(r.update ? "refresh" : "success", 13)).child(para(`${known}, gardé tant que l'origine ne répond pas`)))] : []),
          ...originSecs(r)] };
      }
      if (x.stale) {
        return { items: [paneHead(r.name, "Vérification de l'origine…", null, "refreshing"),
          ...(r.patched != null ? [message(t.working, "refreshing", "Dernier état connu affiché", "Ces informations viennent de la dernière vérification. Elles se remplacent dès que l'origine de ce mod répond."),
            ...(r.update ? [sec("Dernier état connu", para(knownMeta(r)))] : [])] : []), ...originSecs(r)] };
      }
      if (!r.update && !res) {
        return { items: [paneHead(r.name, "À jour : l'origine n'a rien changé depuis la dernière mise à jour", null, "success"), ...originSecs(r)] };
      }
      const parts = [plural(r.upstream_changed, "fichier changé à l'origine", "fichiers changés à l'origine"),
        r.patched ? plural(r.patched, "modification à toi conservée", "modifications à toi conservées") : null,
        r.both ? plural(r.both, "touché des deux côtés", "touchés des deux côtés") : null].filter(Boolean).join(", ");
      if (x.busy) return { items: [paneHead(r.name, "Mise à jour…", null, "working"), para("Sauvegarde, fusion avec tes modifications, puis rechargement du mod")] };
      if (res?.ok) return { items: [paneHead(r.name, `${plural(res.files, "fichier mis à jour", "fichiers mis à jour")}. Appliqué, déjà actif, sans redémarrer Herdr`, null, "success"),
        ...(res.backup ? [sec("Sauvegarde conservée", div().font_family(mono).text_size(11.5).text_color(t.muted).whitespace_normal().child(res.backup))] : [])] };
      if (x.queued) return { items: [paneHead(r.name, "En file, après la mise à jour en cours", null, "queued")] };
      if (x.conflictFiles) {
        const fix = button(`mu-fix-${r.name}`, "Résoudre avec Claude", () => this.resolveWithClaude([r.name]), { kind: "soft", icon: "sparkles" });
        const items = [paneHead(r.name, para(`Conflit sur ${x.conflictFiles.join(", ")}. Rien ne sera appliqué pour ce mod`, t.ansi3), fix, "warning"),
          div().max_w(560).child(para("Tu as modifié ces lignes, et l'origine les a changées aussi. Claude ouvre un onglet avec les deux versions et te propose une fusion à valider."))];
        if (res) items.push(sub(`Fichiers mis de côté dans ~/.config/herdr-app/.merge/${r.name}`).font_family(mono));
        if (!det?.diff) return { items };
        return { fill: true, items: [...items, sec(`Ce qui change (${plural(det.commits.length, "commit", "commits")})`, commitsOf(det)), sec("Fichiers", filesOf(det)),
          diffBlock(r, det, "Code d'origine", false, "Conflit : la mise à jour s'arrête pour ce mod, rien n'est appliqué.")] };
      }
      if (res) {
        const retry = button(`mu-retry-${r.name}`, "Réessayer", (_e, cx) => { delete this.results[r.name]; if (x.reviewed) this.update([r.name], cx); else this.fetchFor(r.name, cx); cx.notify(); }, { kind: "soft", icon: "rotate-ccw", off: Boolean(this.busy), why: "Une mise à jour est en cours" });
        return { items: [paneHead(r.name, para("Échec, rien n'a été appliqué", t.ansi1), retry, "failed"),
          message(t.ansi1, "failed", "La mise à jour s'est arrêtée", res.error ?? "Erreur inconnue"),
          para("Ton mod n'a pas bougé : la sauvegarde n'a pas servi"), ...done()] };
      }
      if (!det || det.loading) return { items: [paneHead(r.name, parts, button(`mu-${r.name}`, "Lecture du code…", () => {}, { busy: true })), sub("Lecture du code d'origine…")] };
      if (det.error) return { items: [paneHead(r.name, parts, null, "failed"), message(t.ansi1, "failed", "Impossible de lire le code d'origine", det.error)] };
      const go = button(`mu-${r.name}`, "Mettre à jour", (_e, cx) => this.update([r.name], cx), { kind: "soft", off: Boolean(this.busy) || !x.reviewed, why: this.busy ? "Une mise à jour est en cours" : "Le code d'origine doit s'afficher d'abord" });
      return { fill: true, items: [paneHead(r.name, parts, go),
        sec(det.commits.length ? `Ce qui change (${plural(det.commits.length, "commit", "commits")})` : "Ce qui change", det.commits.length ? commitsOf(det) : [sub("Aucun commit ne touche les fichiers de ce mod")]),
        sec("Fichiers", filesOf(det)),
        diffBlock(r, det, "Code d'origine qui sera fusionné", x.reviewed, "Fusionné avec tes modifications après une sauvegarde. Le mod se recharge tout seul.")] };
    };
    // A setup mod installed in this session without an origin of its own.
    const installedPane = (name) => {
      const e = cat.find((m) => m.id === name);
      return [paneHead(e?.label ?? name, "Installé, déjà actif, sans redémarrer Herdr. Sauvegarde conservée", null, "success"),
        ...(e?.desc ? [sec("Ce qu'il fait", para(e.desc[0].toUpperCase() + e.desc.slice(1), t.foreground))] : []),
        sec("Mises à jour", para("Pas d'origine extérieure : il suit les versions du setup, rien d'autre à vérifier."))];
    };
    let pane;
    if (sel === "setup") pane = { items: setupPane() };
    else if (sel === "catalogue") pane = { items: cataloguePane() };
    else if (selRow?.patched != null || selRow?.failed || (selRow && this.upstream[sel])) pane = modPane(selRow);
    else if (sel) pane = { items: installedPane(sel) };
    else pane = { items: [] };
    if (this.error) pane.items.unshift(message(t.ansi1, "failed", "Impossible de lire l'état des mods", this.error));
    const detail = pane.fill
      ? v_flex().flex_1().min_w(0).h_full().px(24).py(20).gap(18).children(pane.items)
      : v_flex().id("mu-detail").flex_1().min_w(0).h_full().overflow_y_scrollbar().child(v_flex().flex_none().px(24).py(20).gap(18).children(pane.items));

    // ---------- header ----------
    const fromAll = this.setupResult?.all ? this.setupResult : null;
    const okN = Object.values(this.results).filter((r) => r?.ok).length + (fromAll?.ok ? 1 : 0);
    const failN = Object.values(this.results).filter((r) => r && !r.ok && !r.conflicts?.length).length + (fromAll && !fromAll.ok ? 1 : 0);
    const waiting = todo.filter((r) => !this.results[r.name] && this.busy !== r.name).length;
    const available = todo.length + (setupUpdatable ? 1 : 0);
    const failedChecks = tracked.filter((r) => r.failed).length + (s?.error ? 1 : 0);
    const li = this.lastInstall, liChecking = (li?.mods ?? []).some((n) => rowOf(n) && !rowOf(n).fresh && !rowOf(n).failed);
    let headline = "Tout est à jour", tone = t.muted;
    if (this.error) { headline = "La vérification a échoué"; tone = t.ansi1; }
    else if (this.busy || okN || failN) {
      headline = [okN ? plural(okN, "appliquée", "appliquées") : null, failN ? plural(failN, "échec", "échecs") : null, this.busy ? "1 en cours" : null,
        !this.busy && waiting ? plural(waiting, "restante", "restantes") : null].filter(Boolean).join(", ");
      tone = this.busy ? t.working : failN ? t.ansi1 : t.ansi2;
    } else if (li && !li.ok) {
      headline = li.adding ? `L'installation de ${li.adding} a échoué` : source ? "La publication a échoué" : "La mise à jour du setup a échoué"; tone = t.ansi1;
    } else if (li?.ok && (li.updated || li.mods?.length)) {
      const names = li.mods ?? [];
      if (li.updated && !source) headline = `Setup appliqué${names.length ? `, ${names.join(", ")} ${names.length > 1 ? "ajoutés" : "ajouté"}${liChecking ? " et en vérification" : ""}` : ", déjà actif"}`;
      else if (li.updated) headline = "Setup publié";
      else headline = `${names.join(", ")} ${names.length > 1 ? "installés" : "installé"}, déjà actif${liChecking ? ". Vérification de son origine…" : ""}`;
      tone = t.ansi2;
    } else if (checkingNow) {
      const found = todo.length + (setupUpdatable ? 1 : 0);
      headline = found ? `${plural(found, "mise à jour trouvée", "mises à jour trouvées")}, vérification en cours` : `Vérification de ${plural(this.batch.total, "élément", "éléments")}, chacun de son côté`;
      tone = found ? t.accent : t.working;
    } else if (conflicts.length) {
      const other = available - conflicts.length;
      headline = [plural(conflicts.length, "conflit", "conflits"), other > 0 ? plural(other, "mise à jour prête", "mises à jour prêtes") : null, failedChecks ? plural(failedChecks, "vérification impossible", "vérifications impossibles") : null].filter(Boolean).join(", "); tone = t.ansi3;
    } else if (available || failedChecks) {
      headline = [available ? plural(available, "mise à jour disponible", "mises à jour disponibles") : null, failedChecks ? plural(failedChecks, "vérification impossible", "vérifications impossibles") : null].filter(Boolean).join(", ");
      tone = available ? t.accent : t.ansi3;
    } else if (info.needs) { headline = source ? "Des changements du setup sont à publier" : "De nouveaux mods sont proposés"; tone = t.accent; }
    let meta = null;
    if (checkingNow) meta = `${this.batch.done} sur ${this.batch.total}`;
    else if (ago !== null) meta = ago < 1 ? "vérifié à l'instant" : `vérifié il y a ${ago} min`;
    const iconButton = (id, child, tip, onClick) => div().id(id).size(28).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((st) => st.bg(t.hover ?? t.foreground + "0d")).tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick).child(child);

    // ---------- footer ----------
    const unread = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name] && !this.seen.has(`${r.name}@${r.head}`)).map((r) => r.name);
    let hint = "";
    if (conflicts.length && count) hint = `${conflicts.join(", ")} ${conflicts.length > 1 ? "sont mis" : "est mis"} de côté, le reste peut partir`;
    else if (unread.length) hint = `${unread.join(", ")} ${unread.length > 1 ? "attendent d'être relus" : "attend d'être relu"}`;
    else if (count) hint = "Tout est relu";
    else if (checkingNow) hint = "Les mises à jour trouvées s'ajoutent ici";
    const calmFooter = !this.busy && !checkingNow && count === 0 && unread.length === 0;
    const footer = h_flex().flex_none().px(20).py(12).gap(10).items_center().border_t(1).border_color(line)
      .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(t.dim)
        .child(div().px(5).rounded(5).border_1().border_color(t.foreground + "24").font_family(mono).text_size(10.5).child("Échap")).child("pour fermer"))
      .child(div().flex_1())
      .when(Boolean(this.busy), (el) => el.child(h_flex().gap(8).items_center().text_size(12.5).text_color(t.muted)
        .child(mark("working", 13)).child(this.busy === "setup" && this.adding ? `Installation de ${this.adding}…` : `Mise à jour de ${this.busy === "setup" ? "Setup Herdr" : this.busy}…`)))
      .when(!this.busy && Boolean(hint), (el) => el.child(sub(hint).text_size(12)))
      .when(calmFooter, (el) => el.child(button("mu-close", "Fermer", () => close(), {})))
      .when(!calmFooter, (el) => el.child(button("mu-all", count && !this.busy ? `Tout mettre à jour (${count})` : "Tout mettre à jour",
        (_e, cx) => this.update(ready.map((r) => r.name), cx, setupUpdatable),
        { kind: "primary", off: Boolean(this.busy) || count === 0, why: this.busy ? "Une mise à jour est en cours" : "Relis le code d'un mod pour pouvoir le mettre à jour" })));

    // Esc closes it, arrows move the selection. Only a press on the header moves the window: the header marks
    // its presses (children see them first), the root stops every other one.
    return v_flex().id("mod-updates").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if (e.key === "up" || e.key === "down") this.move(e.key === "down" ? 1 : -1, cx);
        else return;
        cx.stop_propagation();
      })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .child(h_flex().id("mu-head").flex_none().px(20).py(14).items_center().gap(10).border_b(1).border_color(line).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(18).font_bold().child("Mises à jour"))
          .child(div().text_size(12.5).text_color(tone).truncate().child(headline)))
        .when(Boolean(meta), (el) => el.child(div().font_family(mono).text_size(10.5).text_color(t.dim).child(meta)))
        .child(iconButton("mu-check", checkingNow ? mark("refreshing", 14) : icon("refresh-cw", 14, t.muted), checkingNow ? "Vérification…" : "Vérifier à nouveau",
          (_e, cx) => { if (!this.checking() && !this.busy) { this.recheck(cx); cx.notify(); } }))
        .child(iconButton("x-close", icon("x", 14, t.muted), "Fermer", () => close())))
      .child(h_flex().flex_1().min_h(0).items_stretch()
        .child(v_flex().id("mu-list").w(292).h_full().flex_none().px(8).pb(10).bg(t.background + "80").border_r(1).border_color(line).overflow_y_scrollbar().child(list))
        .child(detail))
      .child(footer);
  }
}
