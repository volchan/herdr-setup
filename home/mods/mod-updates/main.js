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
const setupRun = async (args) => {
  const setup = await readJson(`${appHome()}/setup.json`);
  return py(`${setup.source}/setup/configure.py`, [...args, "--home", appHome()], 600000);
};
const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
const sh = (args) => py(`${appHome()}/bin/herdr-mod-update`, args, 180000);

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
    this.rows = null; this.sel = null; this.picked = false; this.open = new Set(); this.details = {}; this.busy = null; this.error = null; this.results = {}; this.checking = false;
    this.setup = null; this.setupResult = null; this.choice = {};
    // "name@head" of each mod whose upstream diff has been on screen: only those can be updated.
    this.seen = new Set();
    if (checking()) return;
    this.load(cx, true);
  }

  checkSetup(cx) {
    cx.spawn(async (cx) => {
      let setup = null;
      try {
        if (await readJson(`${appHome()}/setup.json`)) {
          const r = await setupRun(["--check"]);
          setup = r.code === 0 ? { role: "install", ...JSON.parse(r.stdout) } : { role: "install", error: lastLine(r) };
          if (!setup.error) setShared("setup.update", setup);
        } else if ((await readTextFile(`${appHome()}/.publish-repo`).catch(() => null))) {
          const r = await py(`${appHome()}/bin/herdr-setup-export`, ["--status"], 60000);
          setup = r.code === 0 ? { role: "source", ...JSON.parse(r.stdout) } : { role: "source", error: lastLine(r) };
          if (!setup.error) setShared("setup.update", { role: "source", update: setup.pending.length > 0 || setup.dirty > 0 });
        }
      } catch (e) { setup = { role: "install", error: String(e?.message ?? e) }; }
      this.setup = setup;
      this.ensureSel(cx);
      cx.notify();
    });
  }

  // The answers to the offered mods: Installer (default), Plus tard, Jamais.
  choiceOf(id) { return this.choice[id] ?? "add"; }
  choiceArgs() {
    const pick = (c) => (this.setup?.offer ?? []).filter((m) => this.choiceOf(m.id) === c).map((m) => m.id).join(",");
    return [...(pick("add") ? ["--add", pick("add")] : []), ...(pick("never") ? ["--never", pick("never")] : [])];
  }

  runSetup(cx, args) {
    if (this.busy) return;
    cx.spawn(async (cx) => { await this.setupTask(cx, args); this.checkSetup(cx); });
  }

  async setupTask(cx, args) {
    const source = this.setup?.role === "source";
    this.busy = "setup"; this.setupResult = null; cx.notify();
    try {
      const r = source
        ? await py(`${appHome()}/bin/herdr-setup-export`, ["--push"], 600000)
        : await setupRun(args ?? ["--update", ...this.choiceArgs()]);
      // A blocked publish lists what it found: show the first lines, not only the last one.
      const blocked = r.stdout.includes("Personal data left") ? r.stdout.trim().split("\n").slice(0, 6).join("\n") : null;
      this.setupResult = r.code === 0 ? { ok: true, text: lastLine(r) } : { ok: false, error: blocked ?? lastLine(r) };
    } catch (e) { this.setupResult = { ok: false, error: String(e?.message ?? e) }; }
    this.busy = null;
    if (this.setupResult.ok && !source) setShared("setup.update", { ...this.setup, update: false, new: 0, current: args ? this.setup.current : this.setup.latest });
    if (this.setupResult.ok && !source) this.choice = {};
    cx.notify();
  }

  load(cx, fetch) {
    this.checkSetup(cx);
    this.checking = true; this.error = null; cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await sh(["status", "--json", ...(fetch ? ["--fetch"] : [])]);
        if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || "check failed");
        this.upstream = (await readJson(`${appHome()}/upstream.json`))?.mods ?? {};
        this.rows = JSON.parse(r.stdout);
        this.checkedAt = Date.now();
        // A newer upstream head: what was read is stale, read it again.
        for (const row of this.rows) if (this.details[row.name]?.head && this.details[row.name].head !== row.head) delete this.details[row.name];
      } catch (e) { this.error = String(e?.message ?? e); }
      this.checking = false;
      this.ensureSel(cx);
      cx.notify();
      for (const row of this.rows ?? []) {
        if (!row.update || !row.both || this.details[row.name]) continue;
        await this.fetchDetails(row.name);
        cx.notify();
      }
    });
  }

  // The setup's state, read for the list, the header and its pane.
  setupInfo() {
    const s = this.setup, source = s?.role === "source";
    const changes = source ? (s.pending?.length ?? 0) + (s.dirty ? 1 : 0) : 0;
    const offer = s && !source ? (s.offer ?? []) : [];
    const needs = Boolean(s) && !s.error && (source ? changes > 0 : Boolean(s.update) || offer.length > 0);
    const hot = needs || Boolean(s?.error) || this.busy === "setup" || Boolean(this.setupResult);
    return { s, source, changes, offer, needs, hot };
  }

  // The list, attention first: what failed or conflicts, what runs, what waits, then what was just applied.
  lists() {
    const conflicts = this.conflicting(), info = this.setupInfo();
    const rank = (key) => {
      const res = key === "setup" ? this.setupResult : this.results[key];
      if ((res && !res.ok) || conflicts.includes(key) || (key === "setup" && info.s?.error)) return 0;
      if (this.busy === key) return 1;
      return res?.ok ? 3 : 2;
    };
    const pending = (this.rows ?? []).filter((r) => r.update || this.results[r.name]).map((r) => r.name);
    const hot = [...(info.hot ? ["setup"] : []), ...pending].sort((a, b) => rank(a) - rank(b));
    const current = (this.rows ?? []).filter((r) => !pending.includes(r.name)).map((r) => r.name);
    const calmSetup = Boolean(info.s) && !info.hot;
    return { hot, current, calmSetup, keys: [...hot, ...(calmSetup ? ["setup"] : []), ...current], conflicts, info };
  }

  // The first item needing attention is shown until the person picks one; a picked item stays while it is listed.
  ensureSel(cx) {
    const { keys, hot, calmSetup } = this.lists();
    if (!this.picked || !keys.includes(this.sel)) this.sel = hot[0] ?? (calmSetup ? "setup" : null);
    this.fetchFor(this.sel, cx);
  }

  select(key, cx) {
    if (!key) return;
    this.sel = key; this.picked = true;
    this.fetchFor(key, cx);
    cx.notify();
  }

  move(delta, cx) {
    const { keys } = this.lists();
    const i = Math.max(0, keys.indexOf(this.sel));
    this.select(keys[Math.min(keys.length - 1, Math.max(0, i + delta))], cx);
  }

  // A selected mod shows its upstream code: read it once per upstream head.
  fetchFor(name, cx) {
    const row = (this.rows ?? []).find((r) => r.name === name);
    if (!row?.update || this.details[name] || this.results[name]?.ok) return;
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
      const r = await sh(["update", name, "--json"]);
      this.results[name] = JSON.parse(r.stdout.trim().split("\n").pop());
    } catch (e) { this.results[name] = { ok: false, conflicts: [], error: String(e?.message ?? e) }; }
  }

  update(names, cx, withSetup) {
    if (this.busy) return;
    this.all = names.length + (withSetup ? 1 : 0) > 1;
    cx.spawn(async (cx) => {
      if (withSetup) await this.setupTask(cx);
      for (const name of names) {
        this.busy = name; cx.notify();
        await this.runOne(name);
      }
      this.busy = null; this.all = false;
      cx.notify();
      this.load(cx, false);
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
    const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
    const TONE = { success: t.ansi2, failed: t.ansi1, warning: t.ansi3, working: t.working, refreshing: t.working, refresh: t.accent, queued: t.dim, none: t.dim };
    const mark = (state, size = 14) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(TONE[state]);
    const icon = (name, size, color) => svg(`mods/mod-updates/${name}.svg`).size(size).flex_none().text_color(color);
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

    const info = this.setupInfo(), { s, source, changes, offer } = info;
    const { hot, current, calmSetup, keys, conflicts } = this.lists();
    const rows = this.rows ?? [], rowOf = (name) => rows.find((r) => r.name === name);
    const todo = rows.filter((r) => r.update);
    const sel = keys.includes(this.sel) ? this.sel : hot[0] ?? (calmSetup ? "setup" : null);
    // The selected mod's upstream code is on screen (its review or its conflict pane): that head counts as read.
    const selRow = rowOf(sel), selDet = this.details[sel];
    if (selRow?.update && !this.results[sel] && selDet?.diff && selDet.head === selRow.head && this.busy !== sel) this.seen.add(`${sel}@${selRow.head}`);
    const ready = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name]?.ok && this.seen.has(`${r.name}@${r.head}`));
    const setupUpdatable = !source && Boolean(s?.update) && !s?.error && !this.setupResult?.ok;
    const count = ready.length + (setupUpdatable ? 1 : 0);

    const ACTION = { "take upstream": ["nouveau", t.ansi2], merged: ["fusionné", t.ansi4 ?? t.accent], same: ["identique", t.dim], "removed upstream": ["retiré", t.ansi3] };
    const diffTone = (l) => {
      if (l.startsWith("+++") || l.startsWith("---") || l.startsWith("diff ") || l.startsWith("index ")) return t.dim;
      if (l.startsWith("+")) return t.ansi2;
      if (l.startsWith("-")) return t.ansi1;
      if (l.startsWith("@@")) return t.ansi4 ?? t.accent;
      return t.muted;
    };

    const modInfo = (r) => {
      const res = this.results[r.name], det = this.details[r.name], busy = this.busy === r.name;
      const conflictFiles = det?.conflicts?.length ? det.conflicts : res && !res.ok && res.conflicts?.length ? res.conflicts : null;
      const reviewed = this.seen.has(`${r.name}@${r.head}`);
      const queued = this.all && ready.includes(r) && !res && !busy;
      let state = "refresh", meta, tag = null;
      if (!r.update && !res) return { res, det, busy, state: "success", meta: r.patched ? plural(r.patched, "modification à toi", "modifications à toi") : "Identique à l'origine" };
      if (busy) { state = "working"; meta = "En cours"; }
      else if (res?.ok) { state = "success"; meta = "Appliqué, déjà actif"; }
      else if (conflictFiles) { state = "warning"; meta = `Conflit sur ${conflictFiles.join(", ")}`; }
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
      const notes = s.notes?.length ?? 0;
      let state = "success", meta = source ? `${s.version} publié` : s.current;
      if (busy) { state = "working"; meta = source ? "Publication…" : this.adding ? "Installation…" : "En cours"; }
      else if (res) { state = res.ok ? "success" : "failed"; meta = res.ok ? (source ? "Publié" : "Appliqué, déjà actif") : "Échec, rien n'a été appliqué"; }
      else if (s.error) { state = "failed"; meta = "Vérification impossible"; }
      else if (source && changes) { state = "refresh"; meta = plural(changes, "changement à publier", "changements à publier"); }
      else if (s.update || offer.length) {
        state = "refresh";
        meta = [s.update ? (notes ? plural(notes, "version", "versions") : `vers ${s.latest}`) : null, offer.length ? plural(offer.length, "mod proposé", "mods proposés") : null].filter(Boolean).join(", ");
      }
      return { state, meta, version: meta === s.current || meta === `${s.version} publié` };
    };

    // ---------- list ----------
    const row = (key, state, name, meta, tag, monoMeta) => {
      const on = key === sel;
      return h_flex().id(`mu-row-${key}`).flex_none().h(44).px(10).gap(10).rounded(8).cursor_pointer()
        .when(on, (el) => el.bg(t.accent + "1f")).when(!on, (el) => el.hover((st) => st.bg(t.hover ?? t.foreground + "0d")))
        .on_click((_e, cx) => this.select(key, cx))
        .child(mark(state, 14))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_semibold().truncate().child(name))
          .child(sub(meta).truncate().when(Boolean(monoMeta), (el) => el.font_family(mono).text_size(10.5))))
        .when(Boolean(tag), (el) => el.child(div().flex_none().px(7).py(1).rounded_full().text_size(11).font_semibold().text_color(tag?.[1]).bg(tag?.[1] + "1f").child(tag?.[0])));
    };
    const group = (label) => lbl(label).px(10).pt(12).pb(4);
    const listRow = (key) => {
      if (key === "setup") { const x = setupRow(); return row("setup", x.state, source ? "Setup Herdr, Mac source" : "Setup Herdr", x.meta, null, x.version); }
      const x = modInfo(rowOf(key));
      return row(key, x.state, key, x.meta, x.tag);
    };
    const ran = this.busy || this.setupResult || Object.keys(this.results).length > 0;
    const calmCount = current.length + (calmSetup ? 1 : 0);
    const list = v_flex().flex_none().gap(2)
      .when(this.rows === null && !this.error, (el) => el.child(h_flex().h(40).px(10).gap(10).child(mark("refreshing", 14)).child(sub("Lecture des mods sur GitHub…"))))
      .when(hot.length > 0, (el) => el.child(group(ran ? "Cette mise à jour" : `À faire (${hot.length})`)).children(hot.map(listRow)))
      .when(calmCount > 0, (el) => el.child(group(`À jour (${calmCount})`))
        .when(calmSetup, (e2) => e2.child(listRow("setup")))
        .children(current.map(listRow)));

    // ---------- detail ----------
    const ago = this.checkedAt ? Math.round((Date.now() - this.checkedAt) / 60000) : null;
    const applied = () => {
      const done = [...(this.setupResult?.ok && !source ? [["Setup Herdr", `${s.current}, déjà actif, sans redémarrer Herdr`]] : []),
        ...Object.entries(this.results).filter(([, r]) => r?.ok).map(([name, r]) => [name, `${plural(r.files, "fichier", "fichiers")}, déjà actif. Sauvegarde conservée`])];
      if (!done.length) return [];
      return [rule(), sec("Déjà appliqué", done.map(([name, text]) => h_flex().gap(10).items_center().text_size(12.5)
        .child(mark("success", 13)).child(div().font_semibold().child(name)).child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(text))))];
    };
    const offerSeg = (m) => h_flex().flex_none().gap(2).p(2).rounded(7).bg(t.foreground + "0d").children([["add", "Installer"], ["later", "Plus tard"], ["never", "Jamais"]].map(([c, text]) => {
      const on = this.choiceOf(m.id) === c;
      return div().id(`mu-offer-${m.id}-${c}`).px(8).py(3).rounded(5).text_size(11).font_semibold()
        .when(on, (el) => el.bg((c === "never" ? t.ansi1 : t.accent) + "33").text_color(t.foreground))
        .when(!on, (el) => el.text_color(t.dim).cursor_pointer().hover((st) => st.text_color(t.foreground)).on_click((_e, cx) => { this.choice[m.id] = c; cx.notify(); }))
        .child(text);
    }));
    const modLine = (m, right, ic) => h_flex().gap(12).items_center()
      .child(icon("package", 16, ic ?? t.dim))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(6).items_center().child(div().text_size(13).font_semibold().child(m.label ?? m.id))
          .when(Boolean(m.never), (el) => el.child(div().px(7).rounded_full().bg(t.foreground + "0d").text_size(11).text_color(t.muted).child("refusé")))
          .when(Boolean(m.later), (el) => el.child(div().px(7).rounded_full().bg(t.ansi3 + "1f").text_size(11).text_color(t.ansi3).child("reporté"))))
        .child(div().text_size(11.5).text_color(t.dim).whitespace_normal().child(m.desc)))
      .child(right);
    const others = (folded) => {
      const offered = new Set(offer.map((m) => m.id));
      const list = source ? [] : (s.available ?? []).filter((m) => !offered.has(m.id));
      if (!list.length) return [];
      const open = !folded || this.open.has("setup-more"), busy = this.busy === "setup";
      const items = list.map((m) => modLine(m, button(`mu-add-${m.id}`, busy && this.adding === m.id ? "Installation…" : "Installer",
        (_e, cx) => { this.adding = m.id; this.runSetup(cx, ["--add", m.id]); }, { sm: true, busy: busy && this.adding === m.id, off: Boolean(this.busy) && this.adding !== m.id, why: "Une mise à jour est en cours" })));
      if (!folded) return [sec("Autres mods du setup, non installés", items)];
      return [v_flex().flex_none().gap(10)
        .child(h_flex().id("mu-setup-more").gap(6).items_center().cursor_pointer()
          .on_click((_e, cx) => { if (open) this.open.delete("setup-more"); else this.open.add("setup-more"); cx.notify(); })
          .child(icon(`chevron-${open ? "down" : "right"}`, 12, t.dim))
          .child(lbl(`Autres mods du setup, non installés (${list.length})`)))
        .when(open, (el) => el.children(items))];
    };
    const allCalm = hot.length === 0 && this.rows !== null && !this.error;
    const hero = () => [v_flex().flex_none().gap(10).pt(8)
      .child(mark("success", 30))
      .child(div().text_size(18).font_bold().child("Tout est à jour"))
      .child(div().max_w(460).child(para(`${s ? (source ? `Setup Herdr ${s.version} publié` : `Setup Herdr ${s.current}`) + " et " : ""}${plural(current.length, "mod suivi", "mods suivis")}, vérifiés ${ago === null || ago < 1 ? "à l'instant" : `il y a ${ago} min`}. Quand une mise à jour arrive, elle s'applique sans redémarrer Herdr.`))),
      ...(s ? [rule(), ...others(false)] : [])];
    const setupPane = () => {
      const res = this.setupResult, busy = this.busy === "setup";
      const title = source ? "Setup Herdr, Mac source" : "Setup Herdr";
      if (busy) return [paneHead(title, source ? "Publication…" : this.adding ? `Installation de ${this.adding}…` : "Mise à jour…", null, "working"),
        para(source ? "Envoi des changements vers le dépôt du setup" : "Sauvegarde, puis application. Rien ne redémarre")];
      if (res?.ok) return [paneHead(title, source ? `Publié (${res.text}). Les installations le voient dans l'heure` : "Appliqué, déjà actif, sans redémarrer Herdr. Sauvegarde conservée", null, "success"), ...others(false)];
      if (res) return [paneHead(title, para("Échec, rien n'a été appliqué", t.ansi1), button("mu-setup-retry", "Réessayer", (_e, cx) => this.runSetup(cx), { kind: "soft", icon: "rotate-ccw", off: Boolean(this.busy), why: "Une mise à jour est en cours" }), "failed"),
        message(t.ansi1, "failed", source ? "La publication a échoué" : "La mise à jour du setup a échoué", res.error), ...applied()];
      if (s.error) return [paneHead(title, null, button("mu-setup-check", "Vérifier à nouveau", (_e, cx) => this.load(cx, true), { kind: "soft", icon: "refresh-cw" }), "failed"),
        message(t.ansi1, "failed", "Impossible de vérifier le setup", s.error)];
      if (allCalm) return hero();
      if (source) {
        const head = paneHead(title, changes ? `${s.version} publié, ${plural(changes, "changement à publier", "changements à publier")}` : `${s.version} publié, rien de nouveau`,
          changes ? button("mu-setup", "Publier", (_e, cx) => { this.adding = null; this.runSetup(cx); }, { kind: "soft", off: Boolean(this.busy), why: "Une mise à jour est en cours" }) : null, changes ? null : "success");
        return [head,
          ...(s.pending?.length ? [sec("Pas encore publié", s.pending.map((n) => div().text_size(12.5).whitespace_normal().child(n)))] : []),
          ...(s.dirty ? [sub(plural(s.dirty, "fichier non commité, inclus à la publication", "fichiers non commités, inclus à la publication"))] : [])];
      }
      const answered = !s.update && offer.length > 0 && this.choiceArgs().length > 0;
      let action = null;
      if (s.update) action = button("mu-setup", "Mettre à jour", (_e, cx) => { this.adding = null; this.runSetup(cx); }, { kind: "soft", off: Boolean(this.busy), why: "Une mise à jour est en cours" });
      else if (answered) action = button("mu-setup-apply", "Appliquer mes choix", (_e, cx) => { this.adding = null; this.runSetup(cx, this.choiceArgs()); }, { kind: "soft", off: Boolean(this.busy), why: "Une mise à jour est en cours" });
      const jump = h_flex().gap(6).font_family(mono).text_size(12.5).text_color(t.muted).child(s.current).child(div().text_color(t.dim).child("vers")).child(div().text_color(t.accent).font_semibold().child(s.latest));
      const notes = (s.notes ?? []).filter((v) => v.notes.length);
      const needs = s.update || offer.length > 0;
      return [paneHead(title, s.update ? jump : offer.length ? `${s.current}, ${plural(offer.length, "mod proposé", "mods proposés")}` : `${s.current}, à jour`, action, needs ? null : "success"),
        ...(s.update && notes.length ? [sec("Ce qui change", notes.map((v) => h_flex().gap(12).items_start()
          .child(div().flex_none().w(104).pt(1).font_family(mono).text_size(11.5).text_color(t.dim).child(v.version))
          .child(v_flex().flex_1().min_w(0).gap(4).children(v.notes.map((n) => div().text_size(12.5).whitespace_normal().line_height("18px").child(n))))))] : []),
        ...(offer.length ? [sec(s.update ? "Nouveau avec cette version" : "Mods proposés",
          offer.map((m) => div().px(12).py(10).rounded(10).bg(t.foreground + "0d").border_1().border_color(t.foreground + "24").child(modLine(m, offerSeg(m), t.accent)))),
          sub(s.update ? "Plus tard : proposé à la prochaine version. Jamais : plus proposé, reste installable depuis la liste du setup." : "Plus tard : proposé à la prochaine mise à jour. Jamais : plus proposé.").whitespace_normal()] : []),
        ...others(needs)];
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
    // A mod's pane: { fill } when its diff takes the rest of the height, so the pane itself doesn't scroll.
    const modPane = (r) => {
      const x = modInfo(r), { res, det } = x;
      if (!r.update && !res) {
        const up = this.upstream?.[r.name];
        return { items: [paneHead(r.name, "À jour : l'origine n'a rien changé depuis la dernière mise à jour", null, "success"),
          sec("Origine", div().font_family(mono).text_size(12).text_color(t.foreground).whitespace_normal().child(up ? `${up.repo.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "")} · ${up.path}` : "Inconnue")),
          sec("Version copiée", div().font_family(mono).text_size(12).text_color(t.muted).child((r.base ?? "").slice(0, 7) || "?")),
          sec("Tes modifications", para(r.patched ? `${plural(r.patched, "fichier modifié", "fichiers modifiés")} ici, gardés à chaque mise à jour` : "Aucune : le mod est identique à l'origine"))] };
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
          para("Ton mod n'a pas bougé : la sauvegarde n'a pas servi"), ...applied()] };
      }
      if (!det || det.loading) return { items: [paneHead(r.name, parts, button(`mu-${r.name}`, "Lecture du code…", () => {}, { busy: true })), sub("Lecture du code d'origine…")] };
      if (det.error) return { items: [paneHead(r.name, parts, null, "failed"), message(t.ansi1, "failed", "Impossible de lire le code d'origine", det.error)] };
      const go = button(`mu-${r.name}`, "Mettre à jour", (_e, cx) => this.update([r.name], cx), { kind: "soft", off: Boolean(this.busy) || !x.reviewed, why: this.busy ? "Une mise à jour est en cours" : "Le code d'origine doit s'afficher d'abord" });
      return { fill: true, items: [paneHead(r.name, parts, go),
        sec(det.commits.length ? `Ce qui change (${plural(det.commits.length, "commit", "commits")})` : "Ce qui change", det.commits.length ? commitsOf(det) : [sub("Aucun commit ne touche les fichiers de ce mod")]),
        sec("Fichiers", filesOf(det)),
        diffBlock(r, det, "Code d'origine qui sera fusionné", x.reviewed, "Fusionné avec tes modifications après une sauvegarde. Le mod se recharge tout seul.")] };
    };
    let pane;
    if (sel === "setup") pane = { items: setupPane() };
    else if (selRow) pane = modPane(selRow);
    else if (allCalm) pane = { items: hero() };
    else pane = { items: this.error ? [] : [paneHead("Vérification", "Lecture des mods sur GitHub…", null, "refreshing")] };
    if (this.error) pane.items.unshift(message(t.ansi1, "failed", "Impossible de lire l'état des mods", this.error));
    const detail = pane.fill
      ? v_flex().flex_1().min_w(0).h_full().px(24).py(20).gap(18).children(pane.items)
      : v_flex().id("mu-detail").flex_1().min_w(0).h_full().overflow_y_scrollbar().child(v_flex().flex_none().px(24).py(20).gap(18).children(pane.items));

    // ---------- header ----------
    const okN = Object.values(this.results).filter((r) => r?.ok).length + (this.setupResult?.ok ? 1 : 0);
    const failN = Object.values(this.results).filter((r) => r && !r.ok && !r.conflicts?.length).length + (this.setupResult && !this.setupResult.ok ? 1 : 0);
    const waiting = todo.filter((r) => !this.results[r.name] && this.busy !== r.name).length;
    const available = todo.length + (setupUpdatable ? 1 : 0);
    let headline = "Tout est à jour", tone = t.muted;
    if (this.error || s?.error) { headline = "La vérification a échoué"; tone = t.ansi1; }
    else if (this.busy || okN || failN) {
      headline = [okN ? plural(okN, "appliquée", "appliquées") : null, failN ? plural(failN, "échec", "échecs") : null, this.busy ? "1 en cours" : null,
        !this.busy && waiting ? plural(waiting, "restante", "restantes") : null].filter(Boolean).join(", ");
      tone = this.busy ? t.working : failN ? t.ansi1 : t.ansi2;
    } else if (conflicts.length) {
      const other = available - conflicts.length;
      headline = `${plural(conflicts.length, "conflit", "conflits")}${other > 0 ? `, ${plural(other, "mise à jour prête", "mises à jour prêtes")}` : ""}`; tone = t.ansi3;
    } else if (available) { headline = plural(available, "mise à jour disponible", "mises à jour disponibles"); tone = t.accent; }
    else if (info.needs) { headline = source ? "Des changements du setup sont à publier" : "De nouveaux mods sont proposés"; tone = t.accent; }
    else if (this.checking || this.rows === null) { headline = "Vérification…"; tone = t.working; }
    const iconButton = (id, child, tip, onClick) => div().id(id).size(28).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((st) => st.bg(t.hover ?? t.foreground + "0d")).tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick).child(child);

    // ---------- footer ----------
    const unread = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name] && !this.seen.has(`${r.name}@${r.head}`)).map((r) => r.name);
    let hint = "";
    if (conflicts.length && count) hint = `${conflicts.join(", ")} ${conflicts.length > 1 ? "sont mis" : "est mis"} de côté, le reste peut partir`;
    else if (unread.length) hint = `${unread.join(", ")} ${unread.length > 1 ? "attendent d'être relus" : "attend d'être relu"}`;
    else if (count) hint = "Tout est relu";
    const calmFooter = !this.busy && count === 0 && unread.length === 0;
    const footer = h_flex().flex_none().px(20).py(12).gap(10).items_center().border_t(1).border_color(line)
      .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(t.dim)
        .child(div().px(5).rounded(5).border_1().border_color(t.foreground + "24").font_family(mono).text_size(10.5).child("Échap")).child("pour fermer"))
      .child(div().flex_1())
      .when(Boolean(this.busy), (el) => el.child(h_flex().gap(8).items_center().text_size(12.5).text_color(t.muted)
        .child(mark("working", 13)).child(`Mise à jour de ${this.busy === "setup" ? "Setup Herdr" : this.busy}…`)))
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
        .when(ago !== null && !this.checking, (el) => el.child(div().font_family(mono).text_size(10.5).text_color(t.dim).child(ago < 1 ? "vérifié à l'instant" : `vérifié il y a ${ago} min`)))
        .child(iconButton("mu-check", this.checking ? mark("refreshing", 14) : icon("refresh-cw", 14, t.muted), this.checking ? "Vérification…" : "Vérifier à nouveau",
          (_e, cx) => { if (!this.checking && !this.busy) this.load(cx, true); }))
        .child(iconButton("x-close", icon("x", 14, t.muted), "Fermer", () => close())))
      .child(h_flex().flex_1().min_h(0).items_stretch()
        .child(v_flex().id("mu-list").w(292).h_full().flex_none().px(8).pb(10).bg(t.background + "80").border_r(1).border_color(line).overflow_y_scrollbar().child(list))
        .child(detail))
      .child(footer);
  }
}
