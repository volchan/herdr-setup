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
    this.rows = null; this.open = new Set(); this.details = {}; this.busy = null; this.error = null; this.results = {}; this.checking = false;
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
    const source = this.setup?.role === "source";
    this.busy = "setup"; this.setupResult = null; cx.notify();
    cx.spawn(async (cx) => {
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
      this.checkSetup(cx);
    });
  }

  load(cx, fetch) {
    this.checkSetup(cx);
    this.checking = true; this.error = null; cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await sh(["status", "--json", ...(fetch ? ["--fetch"] : [])]);
        if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || "check failed");
        this.rows = JSON.parse(r.stdout);
        this.checkedAt = Date.now();
        // A newer upstream head: what was read is stale, read it again.
        for (const row of this.rows) if (this.details[row.name]?.head && this.details[row.name].head !== row.head) delete this.details[row.name];
      } catch (e) { this.error = String(e?.message ?? e); }
      this.checking = false;
      cx.notify();
      for (const row of this.rows ?? []) {
        if (!row.update || !(row.both || this.open.has(row.name)) || this.details[row.name]) continue;
        await this.fetchDetails(row.name);
        cx.notify();
      }
    });
  }

  toggle(name, cx) {
    if (this.open.has(name)) { this.open.delete(name); cx.notify(); return; }
    this.open.add(name);
    if (!this.details[name]) cx.spawn(async (cx) => { await this.fetchDetails(name); cx.notify(); });
    cx.notify();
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

  update(names, cx) {
    if (this.busy) return;
    this.all = names.length > 1;
    cx.spawn(async (cx) => {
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
    const mono = "JetBrainsMono Nerd Font";
    // ghost: neutral fill; primary: accent fill with dark text, like the mockup.
    const button = (id, label, onClick, primary, busy) => div().id(id).h(30).px(14).gap(6).flex().items_center().flex_none().rounded(8).cursor_pointer().text_size(12.5).font_semibold()
      .bg(primary && !busy ? t.accent : t.foreground + "12").text_color(primary && !busy ? t.accent_foreground ?? t.background : t.foreground)
      .hover((s) => s.opacity(0.9)).on_click(onClick)
      .when(Boolean(busy), (el) => el.child(svg("state-icons/working.svg").size(12).flex_none().text_color(t.working)))
      .child(label);
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? t.dim).child(text);
    const lbl = (text) => div().text_size(11).font_semibold().text_color(t.dim).child(text);
    const card = (id, tone) => v_flex().id(id).flex_none().gap(8).px(14).py(12).rounded(12).border_1()
      .border_color(tone ? tone + "66" : t.foreground + "1a").when(Boolean(tone), (el) => el.bg(tone + "0f"));
    const chev = (open) => div().size(22).flex_none().flex().items_center().justify_center().child(svg(`mods/mod-updates/chevron-${open ? "down" : "right"}.svg`).size(12).text_color(t.dim));
    const pending = (this.rows ?? []).filter((r) => r.update || this.results[r.name]);
    const todo = (this.rows ?? []).filter((r) => r.update);
    const conflicts = this.conflicting();
    const clean = todo.filter((r) => !conflicts.includes(r.name));
    const ready = clean.filter((r) => this.seen.has(`${r.name}@${r.head}`));
    const current = (this.rows ?? []).filter((r) => !pending.includes(r));
    const ACTION = { "take upstream": ["nouveau", t.ansi2], merged: ["fusionné", t.ansi4 ?? t.accent], same: ["identique", t.dim], "removed upstream": ["retiré", t.ansi3] };
    const detail = (r) => {
      const d = this.details[r.name];
      if (!d || d.loading) return sub("Lecture des détails…");
      if (d.error) return sub(d.error, t.ansi1);
      return v_flex().pl(32).gap(3)
        .child(lbl(`Commits d'origine (${d.commits.length})`))
        .children(d.commits.length ? d.commits.map((c) => h_flex().gap(8).items_start().text_size(12)
          .child(div().flex_none().w(56).font_family(mono).text_size(11).text_color(t.dim).child(c.sha))
          .child(div().flex_1().min_w(0).child(c.subject))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(c.date))) : [sub("Aucun commit ne touche les fichiers de ce mod.")])
        .child(div().mt(6).child(lbl(`Ce que fait la mise à jour (${d.files.length} fichiers)`)))
        .children(d.files.map((f) => {
          const conflict = f.action.startsWith("CONFLICT");
          const [text, color] = conflict ? ["conflit", t.ansi1] : (ACTION[f.action] ?? [f.action, t.dim]);
          return h_flex().gap(8).items_center().text_size(12)
            .child(div().flex_none().w(66).text_size(11).text_color(color).font_semibold().child(text))
            .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(11.5).child(f.file));
        }))
        .when(d.conflicts.length > 0, (el) => el.child(sub("Conflit : la mise à jour s'arrête pour ce mod, rien n'est appliqué.", t.ansi1)))
        .child(div().mt(6).child(lbl("Code d'origine qui sera fusionné")))
        .child(v_flex().id(`mu-diff-${r.name}`).max_h(360).px(10).py(8).rounded(8).bg(t.background).overflow_y_scrollbar()
          .font_family(mono).text_size(11).line_height("16px")
          .children((d.diff ?? []).map((l) => div().whitespace_normal().text_color(diffTone(l)).child(l || " ")))
          .when(!d.diff?.length, (el) => el.child(sub("Aucune ligne de code ne change.")))
          .when(d.diff_more > 0, (el) => el.child(div().mt(4).text_color(t.dim).child(`… ${d.diff_more} lignes de plus`))));
    };
    const diffTone = (l) => {
      if (l.startsWith("+++") || l.startsWith("---") || l.startsWith("diff ") || l.startsWith("index ")) return t.dim;
      if (l.startsWith("+")) return t.ansi2;
      if (l.startsWith("-")) return t.ansi1;
      if (l.startsWith("@@")) return t.ansi4 ?? t.accent;
      return t.muted;
    };
    const setupCard = () => {
      const s = this.setup, res = this.setupResult, open = this.open.has("setup"), source = s.role === "source";
      const changes = source ? (s.pending?.length ?? 0) + (s.dirty ? 1 : 0) : 0;
      const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
      let summary;
      if (s.error) summary = sub(s.error, t.ansi1);
      else if (source) summary = sub(changes ? [`${s.version} publié`, s.pending.length ? plural(s.pending.length, "changement non publié", "changements non publiés") : null, s.dirty ? plural(s.dirty, "fichier non commité", "fichiers non commités") : null].filter(Boolean).join(" · ") : `${s.version} publié, rien de nouveau`);
      else if (s.update) summary = h_flex().gap(4).font_family(mono).text_size(11.5).text_color(t.muted).child(`${s.current} →`).child(div().text_color(t.accent).child(s.latest));
      else summary = sub(`${s.current}, à jour`);
      const offer = source ? [] : (s.offer ?? []), offered = new Set(offer.map((m) => m.id));
      const others = source ? [] : (s.available ?? []).filter((m) => !offered.has(m.id));
      const action = source ? changes > 0 : Boolean(s.update);
      const answered = !s.update && offer.length > 0 && this.choiceArgs().length > 0;
      const CHOICES = [["add", "Installer"], ["later", "Plus tard"], ["never", "Jamais"]];
      const seg = (m) => h_flex().flex_none().gap(2).p(2).rounded(7).bg(t.foreground + "0d").children(CHOICES.map(([c, text]) => {
        const on = this.choiceOf(m.id) === c;
        return div().id(`mu-offer-${m.id}-${c}`).px(8).py(3).rounded(5).text_size(11).font_semibold()
          .when(on, (el) => el.bg((c === "never" ? t.ansi1 : t.accent) + "33").text_color(t.foreground))
          .when(!on, (el) => el.text_color(t.dim).cursor_pointer().hover((st) => st.text_color(t.foreground)).on_click((_e, cx) => { this.choice[m.id] = c; cx.notify(); }))
          .child(text);
      }));
      const modLine = (m, right) => h_flex().gap(10).items_center()
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(h_flex().gap(6).items_center().child(div().text_size(12.5).font_semibold().child(m.label))
            .when(Boolean(m.never), (el) => el.child(div().px(6).rounded_full().bg(t.foreground + "12").text_size(10).text_color(t.dim).child("refusé")))
            .when(Boolean(m.later), (el) => el.child(div().px(6).rounded_full().bg(t.ansi3 + "1f").text_size(10).text_color(t.ansi3).child("reporté"))))
          .child(div().text_size(11.5).text_color(t.dim).whitespace_normal().child(m.desc)))
        .child(right);
      const moreOpen = this.open.has("setup-more");
      const label = this.busy === "setup" ? (source ? "Publication…" : "Mise à jour…") : (source ? "Publier" : "Mettre à jour");
      const notes = source ? [{ version: "Pas encore publié", notes: s.pending ?? [] }] : (s.notes ?? []);
      return card("mu-setup-card", !source && (s.update || offer.length) ? t.accent : null)
        .child(h_flex().gap(10).items_center()
          .child(h_flex().id("mu-open-setup").flex_1().min_w(0).gap(10).items_center().cursor_pointer()
            .on_click((_e, cx) => { if (open) this.open.delete("setup"); else this.open.add("setup"); cx.notify(); })
            .child(chev(open))
            .child(v_flex().flex_1().min_w(0).gap(1)
              .child(div().text_size(13.5).font_semibold().truncate().child(source ? "Setup Herdr (source)" : "Setup Herdr"))
              .child(summary)))
          .when(action && !res?.ok, (el) => el.child(button("mu-setup", label, (_e, cx) => this.runSetup(cx), true, this.busy === "setup")))
          .when(answered && !res?.ok, (el) => el.child(button("mu-setup-apply", this.busy === "setup" ? "Installation…" : "Appliquer", (_e, cx) => this.runSetup(cx, this.choiceArgs()), true, this.busy === "setup")))
          .when(source, (el) => el.child(div().flex_none().text_size(10.5).text_color(t.dim).child("vue sur le Mac source")))
          .when(Boolean(res?.ok) && !source, (el) => el.child(button("mu-setup-restart", "Redémarrer Herdr", () => run("app.restart"), false))))
        .when(open, (el) => el.child(v_flex().pl(32).gap(3).children(notes.filter((v) => v.notes.length).map((v) => v_flex().gap(3)
          .child(div().mt(2).child(lbl(v.version)))
          .children(v.notes.map((n) => div().text_size(12).text_color(t.muted).whitespace_normal().child(`• ${n}`)))))))
        .when(offer.length > 0 && !res?.ok, (el) => el.child(v_flex().pl(32).gap(8)
          .child(div().mt(4).child(lbl(s.update ? "Nouveaux mods avec cette version" : "Mods proposés")))
          .children(offer.map((m) => modLine(m, seg(m))))
          .child(sub(s.update ? "Installer : ajouté à la mise à jour. Plus tard : proposé à la prochaine. Jamais : plus proposé, installable plus bas." : "Plus tard : proposé à la prochaine mise à jour. Jamais : plus proposé.", t.dim).whitespace_normal())))
        .when(others.length > 0 && !res?.ok, (el) => el.child(v_flex().pl(32).gap(8)
          .child(h_flex().id("mu-setup-more").mt(4).gap(6).items_center().cursor_pointer()
            .on_click((_e, cx) => { if (moreOpen) this.open.delete("setup-more"); else this.open.add("setup-more"); cx.notify(); })
            .child(svg(`mods/mod-updates/chevron-${moreOpen ? "down" : "right"}.svg`).size(11).text_color(t.dim))
            .child(lbl(`Autres mods du setup, non installés (${others.length})`)))
          .when(moreOpen, (el) => el.children(others.map((m) => modLine(m,
            button(`mu-add-${m.id}`, this.busy === "setup" && this.adding === m.id ? "Installation…" : "Installer",
              (_e, cx) => { this.adding = m.id; this.runSetup(cx, ["--add", m.id]); }, false, this.busy === "setup" && this.adding === m.id)))))))
        .when(Boolean(res?.ok), (el) => el.child(sub(source ? `Publié (${res.text}). Les installations le voient dans l'heure.` : "Mis à jour. Sauvegarde conservée. Redémarre Herdr pour recharger la mise en page et les réglages.", t.ansi2)))
        .when(Boolean(res && !res.ok), (el) => el.child(sub(res?.error || "Échec", t.ansi1).whitespace_normal()));
    };
    const modCard = (r) => {
      const res = this.results[r.name], open = this.open.has(r.name);
      const det = this.details[r.name], conflict = Boolean(det?.conflicts?.length) || Boolean(res && !res.ok && res.conflicts?.length);
      const checkingConflict = r.update && r.both > 0 && (!det || det.loading);
      if (open && det?.diff && det.head === r.head) this.seen.add(`${r.name}@${r.head}`);
      const reviewed = this.seen.has(`${r.name}@${r.head}`);
      if (res?.ok) return card(`mu-card-${r.name}`, null).border_color(t.ansi2 + "55")
        .child(h_flex().gap(10).items_center()
          .child(div().flex_1().text_size(12.5).text_color(t.ansi2).child(`${r.name} mis à jour (${res.files} fichiers). Sauvegarde conservée.`))
          .child(button(`mu-restart-${r.name}`, "Redémarrer Herdr", () => run("app.restart"), false)));
      let summary;
      if (conflict) summary = `Conflit${det?.conflicts?.length ? ` sur ${det.conflicts.join(", ")}` : ""} · à résoudre avec Claude`;
      else if (r.update) summary = `Version d'origine plus récente · ${r.upstream_changed} fichier${r.upstream_changed > 1 ? "s" : ""} changé${r.upstream_changed > 1 ? "s" : ""}${r.patched ? ` · tes ${r.patched} modification${r.patched > 1 ? "s" : ""} seront conservées` : ""}${r.both ? ` · ${r.both} touché${r.both > 1 ? "s" : ""} des deux côtés` : ""}`;
      else summary = "À jour";
      return card(`mu-card-${r.name}`, null)
        .child(h_flex().gap(10).items_center()
          .child(h_flex().id(`mu-open-${r.name}`).flex_1().min_w(0).gap(10).items_center().cursor_pointer().on_click((_e, cx) => this.toggle(r.name, cx))
            .child(chev(open))
            .child(v_flex().flex_1().min_w(0).gap(1)
              .child(div().text_size(13.5).font_semibold().truncate().child(r.name))
              .child(sub(checkingConflict ? "Recherche de conflits…" : summary, conflict ? t.ansi3 : t.dim).truncate())))
          .when(r.update && conflict, (el) => el.child(button(`mu-fix-${r.name}`, "Résoudre avec Claude", () => this.resolveWithClaude([r.name]), false)))
          .when(r.update && !conflict && reviewed, (el) => el.child(button(`mu-${r.name}`, this.busy === r.name ? "Mise à jour…" : this.all && ready.includes(r) && !this.results[r.name] ? "En file" : "Mettre à jour", (_e, cx) => this.update([r.name], cx), false, this.busy === r.name)))
          .when(r.update && !conflict && !reviewed, (el) => el.child(div().id(`mu-${r.name}`).h(30).px(14).flex().items_center().flex_none().rounded(8).text_size(12.5).font_semibold()
            .bg(t.foreground + "12").text_color(t.foreground).opacity(0.45).tooltip("Ouvre le mod et relis son code avant de le mettre à jour").child("Mettre à jour"))))
        .when(open && r.update, (el) => el.child(detail(r)))
        .when(res && !res.ok, (el) => el.child(sub(res.error ?? `${res.conflicts.length} conflit${res.conflicts.length > 1 ? "s" : ""} dans ${res.conflicts.join(", ")}. Rien n'a été appliqué : demande à Claude de les résoudre dans ~/.config/herdr-app/.merge/${r.name}.`, t.ansi1).whitespace_normal()));
    };
    const ago = this.checkedAt ? Math.round((Date.now() - this.checkedAt) / 60000) : null;
    const updates = todo.length;
    // Esc closes it, as it did a dialog. Only a press on the header moves the window: the header marks
    // its presses (children see them first), the root stops every other one.
    return v_flex().id("mod-updates").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .child(h_flex().id("mu-head").flex_none().px(18).pt(16).pb(4).items_center().gap(10).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(div().size(30).flex_none().rounded(8).bg(t.accent + "26").flex().items_center().justify_center().child(svg("mods/mod-updates/refresh-cw.svg").size(15).text_color(t.accent)))
        .child(div().flex_1().text_size(16).font_semibold().child("Mod updates"))
        .when(ago !== null && !this.checking, (el) => el.child(sub(ago < 1 ? "vérifié à l'instant" : `vérifié il y a ${ago} min`)))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family(mono).text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip("Fermer").on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .child(div().pl(58).pr(18).pb(12).text_size(11.5).text_color(t.dim).child("Clique sur un mod pour relire son code : la mise à jour s'active une fois le code affiché. Une mise à jour fusionne les changements d'origine avec tes modifications, après une sauvegarde. En cas de conflit, rien n'est appliqué."))
      .child(v_flex().id("mu-list").flex_1().min_h(0).px(18).py(4).gap(10).justify_start().overflow_y_scrollbar()
        .when(Boolean(this.setup), (el) => el.child(lbl("Setup")).child(setupCard()))
        .when(this.rows === null && !this.error, (el) => el.child(sub("Vérification sur GitHub…")))
        .when(Boolean(this.error), (el) => el.child(sub(this.error, t.ansi1)))
        .when(this.rows !== null && pending.length > 0, (el) => el.child(div().mt(6).child(lbl(`Mods · ${updates} mise${updates > 1 ? "s" : ""} à jour`))))
        .children(pending.map(modCard))
        .when(this.rows !== null, (el) => el.child(div().px(2).py(4).child(sub(pending.length ? (current.length ? "Tous les autres mods sont à jour." : "") : "Tous les mods sont à jour.")))))
      .child(h_flex().px(18).py(12).gap(8).justify_end().border_t(1).border_color(t.foreground + "14")
        .when(conflicts.length > 0, (el) => el.child(button("mu-resolve", conflicts.length > 1 ? `Résoudre les ${conflicts.length} avec Claude` : "Résoudre avec Claude", () => this.resolveWithClaude(conflicts), false)))
        .child(div().flex_1())
        .child(button("mu-check", this.checking ? "Vérification…" : "Vérifier à nouveau", (_e, cx) => { if (!this.checking && !this.busy) this.load(cx, true); }, false, this.checking))
        .when(ready.length > 0, (el) => el.child(button("mu-all", this.all ? `Mise à jour de ${this.busy}…` : ready.length < todo.length ? `Mettre à jour les ${ready.length} relus` : "Tout mettre à jour", (_e, cx) => this.update(ready.map((r) => r.name), cx), true, this.all))));
  }
}
