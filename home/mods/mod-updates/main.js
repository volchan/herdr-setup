import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, appHome, closeOverlay, checking, run, spaces, window, shared, setShared, readTextFile } from "herdr";

const SPACE = "Mod updates";
const PATHENV = "PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin";
// The shared setup: an installed copy (setup.json, written by its installer) checks and updates through its
// configure.py; the machine it is published from (.publish-repo) shows what is not published yet.
const python = () => (window()?.platform === "windows" ? "python" : "python3");
const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } };
const setupRun = async (args) => {
  const setup = await readJson(`${appHome()}/setup.json`);
  return exec(python(), [`${setup.source}/setup/configure.py`, ...args, "--home", appHome()], { timeout: 600000 });
};
const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
const sh = (args) => (window()?.platform === "windows"
  ? exec("python", [`${appHome()}/bin/herdr-mod-update`, ...args], { timeout: 180000 })
  : exec("env", [PATHENV, "python3", `${appHome()}/bin/herdr-mod-update`, ...args], { timeout: 180000 }));

export default class ModUpdates extends View {
  init(_p, cx) {
    this.rows = null; this.open = new Set(); this.details = {}; this.busy = null; this.error = null; this.results = {}; this.checking = false;
    this.setup = null; this.setupResult = null;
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
          const r = await exec(python(), [`${appHome()}/bin/herdr-setup-export`, "--status"], { timeout: 60000 });
          setup = r.code === 0 ? { role: "source", ...JSON.parse(r.stdout) } : { role: "source", error: lastLine(r) };
          if (!setup.error) setShared("setup.update", { role: "source", update: setup.pending.length > 0 || setup.dirty > 0 });
        }
      } catch (e) { setup = { role: "install", error: String(e?.message ?? e) }; }
      this.setup = setup;
      cx.notify();
    });
  }

  runSetup(cx) {
    if (this.busy) return;
    const source = this.setup?.role === "source";
    this.busy = "setup"; this.setupResult = null; cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = source
          ? await exec(python(), [`${appHome()}/bin/herdr-setup-export`, "--push"], { timeout: 600000 })
          : await setupRun(["--update"]);
        this.setupResult = r.code === 0 ? { ok: true, text: lastLine(r) } : { ok: false, error: lastLine(r) };
      } catch (e) { this.setupResult = { ok: false, error: String(e?.message ?? e) }; }
      this.busy = null;
      if (this.setupResult.ok && !source) setShared("setup.update", { ...this.setup, update: false, current: this.setup.latest });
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
      } catch (e) { this.error = String(e?.message ?? e); }
      this.checking = false;
      cx.notify();
      for (const row of this.rows ?? []) {
        if (!row.update || !row.both || this.details[row.name]) continue;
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
    const script = 'cd "$HOME/.config/herdr-app" && exec claude "$(cat prompts/resolve-update-conflicts.md; printf "\\n\\nMods en conflit : %s\\n" "$1")"';
    const argv = ["zsh", "-ic", script, "_", names.join(", ")];
    const folder = appHome();
    const home = spaces().find((x) => x.name === SPACE && !x.machine);
    if (home) run("tab.new", { space: home.id, folder, argv, name: names.length === 1 ? names[0] : "conflicts", focus: true });
    else run("space.new", { name: SPACE, folder, argv, focus: true });
    closeOverlay(props().overlay);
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
    const t = theme(), close = () => closeOverlay(props().overlay);
    const button = (id, label, onClick, primary, busy) => div().id(id).h(26).px(12).gap(6).flex().items_center().flex_none().rounded(7).cursor_pointer().text_size(12)
      .bg(primary && !busy ? t.accent : t.raised).text_color(primary && !busy ? t.accent_foreground ?? t.background : t.foreground)
      .hover((s) => s.bg(primary && !busy ? t.accent : t.hover)).on_click(onClick)
      .when(Boolean(busy), (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .child(label);
    const pending = (this.rows ?? []).filter((r) => r.update || this.results[r.name]);
    const todo = (this.rows ?? []).filter((r) => r.update);
    const conflicts = this.conflicting();
    const clean = todo.filter((r) => !conflicts.includes(r.name));
    const current = (this.rows ?? []).filter((r) => !pending.includes(r));
    const ACTION = { "take upstream": ["new", t.ansi2], merged: ["merged", t.ansi4 ?? t.accent], same: ["same", t.dim], "removed upstream": ["removed", t.ansi3] };
    const detail = (r) => {
      const d = this.details[r.name];
      if (!d || d.loading) return div().py(6).text_size(11.5).text_color(t.dim).child("Loading details…");
      if (d.error) return div().py(6).text_size(11.5).text_color(t.ansi1).child(d.error);
      const label = (text) => div().pt(6).text_size(10.5).font_semibold().text_color(t.dim).child(text);
      return v_flex().gap(2).pb(4)
        .child(label(`UPSTREAM COMMITS (${d.commits.length})`))
        .children(d.commits.length ? d.commits.map((c) => h_flex().gap(8).items_start().text_size(11.5)
          .child(div().flex_none().w(52).text_color(t.dim).child(c.sha))
          .child(div().flex_1().min_w(0).child(c.subject))
          .child(div().flex_none().text_color(t.dim).child(c.date))) : [div().text_size(11.5).text_color(t.dim).child("No commit touches this mod's files.")])
        .child(label(`WHAT AN UPDATE DOES (${d.files.length} files)`))
        .children(d.files.map((f) => {
          const conflict = f.action.startsWith("CONFLICT");
          const [text, color] = conflict ? ["conflict", t.ansi1] : (ACTION[f.action] ?? [f.action, t.dim]);
          return h_flex().gap(8).items_center().text_size(11.5)
            .child(div().flex_none().w(58).text_color(color).font_semibold().child(text))
            .child(div().flex_1().min_w(0).truncate().child(f.file));
        }))
        .when(d.conflicts.length > 0, (el) => el.child(div().pt(4).text_size(11.5).text_color(t.ansi1).child("Conflicts: the update stops for this mod and nothing is applied.")));
    };
    const setupRow = () => {
      const s = this.setup, res = this.setupResult, open = this.open.has("setup"), source = s.role === "source";
      const changes = source ? (s.pending?.length ?? 0) + (s.dirty ? 1 : 0) : 0;
      let summary;
      if (s.error) summary = s.error;
      else if (source) summary = changes ? `${s.version} published · ${s.pending.length} change${s.pending.length === 1 ? "" : "s"} not published${s.dirty ? ` · ${s.dirty} uncommitted file${s.dirty === 1 ? "" : "s"}` : ""}` : `${s.version} published, nothing new`;
      else summary = s.update ? `${s.current} → ${s.latest}` : `${s.current}, up to date`;
      const action = source ? (changes > 0) : Boolean(s.update);
      const label = this.busy === "setup" ? (source ? "Publishing…" : "Updating…") : (source ? "Publish" : "Update");
      const notes = source ? [{ version: "Not published yet", notes: s.pending ?? [] }] : (s.notes ?? []);
      return v_flex().gap(4).py(8).border_b(1).border_color(t.border)
        .child(h_flex().gap(10).items_center()
          .child(h_flex().id("mu-open-setup").flex_1().min_w(0).gap(8).items_center().cursor_pointer()
            .on_click((_e, cx) => { if (open) this.open.delete("setup"); else this.open.add("setup"); cx.notify(); })
            .child(svg(`mods/mod-updates/chevron-${open ? "down" : "right"}.svg`).size(12).flex_none().text_color(t.dim))
            .child(v_flex().flex_1().min_w(0).gap(1)
              .child(div().text_size(13).font_semibold().truncate().child(source ? "Setup Herdr (source)" : "Setup Herdr"))
              .child(div().text_size(11.5).text_color(s.error ? t.ansi1 : t.dim).truncate().child(summary))))
          .when(action && !res?.ok, (el) => el.child(button("mu-setup", label, (_e, cx) => this.runSetup(cx), true, this.busy === "setup")))
          .when(Boolean(res?.ok) && !source, (el) => el.child(button("mu-setup-restart", "Restart Herdr", () => run("app.restart"), true))))
        .when(open, (el) => el.child(v_flex().gap(2).pb(4).children(notes.filter((v) => v.notes.length).map((v) => v_flex().gap(1)
          .child(div().pt(6).text_size(10.5).font_semibold().text_color(t.dim).child(v.version))
          .children(v.notes.map((n) => div().text_size(11.5).whitespace_normal().child(`• ${n}`)))))))
        .when(Boolean(res?.ok), (el) => el.child(div().text_size(11.5).text_color(t.ansi2)
          .child(source ? `Published (${res.text}). Installed copies see it within the hour.` : "Updated. Backup kept. Restart Herdr to reload the layout and settings.")))
        .when(Boolean(res && !res.ok), (el) => el.child(div().text_size(11.5).whitespace_normal().text_color(t.ansi1).child(res.error || "Failed")));
    };
    const setupPending = Boolean(this.setup);
    const row = (r) => {
      const res = this.results[r.name], open = this.open.has(r.name);
      const det = this.details[r.name], conflict = Boolean(det?.conflicts?.length) || Boolean(res && !res.ok && res.conflicts?.length);
      const checkingConflict = r.update && r.both > 0 && (!det || det.loading);
      const summary = r.update ? `${r.upstream_changed} upstream file${r.upstream_changed === 1 ? "" : "s"} changed · ${r.patched} patched here${r.both ? ` · ${r.both} touched by both` : ""}` : "Up to date";
      return v_flex().gap(4).py(8).border_b(1).border_color(t.border)
        .child(h_flex().gap(10).items_center()
          .child(h_flex().id(`mu-open-${r.name}`).flex_1().min_w(0).gap(8).items_center().cursor_pointer().on_click((_e, cx) => this.toggle(r.name, cx))
            .child(svg(`mods/mod-updates/chevron-${open ? "down" : "right"}.svg`).size(12).flex_none().text_color(t.dim))
            .child(v_flex().flex_1().min_w(0).gap(1)
              .child(h_flex().gap(8).items_center()
                .child(div().text_size(13).font_semibold().truncate().child(r.name))
                .when(conflict, (el) => el.child(div().flex_none().h(17).px(6).flex().items_center().rounded(5).bg(t.ansi3 + "26").text_size(10).font_semibold().text_color(t.ansi3).child("Conflict")))
                .when(checkingConflict, (el) => el.child(div().flex_none().text_size(10.5).text_color(t.dim).child("checking conflicts…"))))
              .child(div().text_size(11.5).text_color(t.dim).truncate().child(summary))))
          .when(r.update && conflict, (el) => el.child(button(`mu-fix-${r.name}`, "Resolve with Claude", () => this.resolveWithClaude([r.name]), true)))
          .when(r.update && !conflict, (el) => el.child(button(`mu-${r.name}`, this.busy === r.name ? "Updating…" : this.all && clean.includes(r) && !this.results[r.name] ? "Queued" : "Update", (_e, cx) => this.update([r.name], cx), true, this.busy === r.name))))
        .when(open && r.update, (el) => el.child(detail(r)))
        .when(Boolean(res?.ok), (el) => el.child(div().text_size(11.5).text_color(t.ansi2).child(`Updated (${res.files} files). Backup kept. The mod reloads by itself.`)))
        .when(res && !res.ok, (el) => el.child(div().text_size(11.5).text_color(t.ansi1)
          .child(res.error ?? `${res.conflicts.length} conflict${res.conflicts.length === 1 ? "" : "s"} in ${res.conflicts.join(", ")}. Nothing was applied: ask Claude to resolve them in ~/.config/herdr-app/.merge/${r.name}.`)));
    };
    return v_flex().id("mod-updates").size_full().min_h(0).p(16).gap(8).bg(t.popover ?? t.surface).text_color(t.foreground)
      .child(h_flex().items_center().gap(10)
        .child(div().flex_1().text_size(14).font_semibold().child("Mod updates"))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim)
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => close()).child(svg("mods/mod-updates/x.svg").size(14).text_color(t.dim))))
      .child(div().text_size(11.5).text_color(t.dim).child("Click a mod to see its changes. An update merges the original's changes with our patches, after a backup. Conflicts stop it before anything is written."))
      .child(v_flex().id("mu-list").flex_1().min_h(0).justify_start().overflow_y_scrollbar()
        .when(this.rows === null && !this.error, (el) => el.child(div().py(10).text_color(t.dim).child("Checking GitHub…")))
        .when(Boolean(this.error), (el) => el.child(div().py(10).text_color(t.ansi1).child(this.error)))
        .when(setupPending, (el) => el.child(setupRow()))
        .when(this.rows !== null && pending.length === 0, (el) => el.child(div().py(10).text_color(t.dim).child("Every other mod is up to date.")))
        .children(pending.map(row))
        .when(current.length > 0 && pending.length > 0, (el) => el.child(div().pt(10).text_size(11.5).text_color(t.dim).child(`${current.length} other mods are up to date.`))))
      .child(h_flex().gap(8).justify_end()
        .child(div().flex_1())
        .when(conflicts.length > 0, (el) => el.child(button("mu-resolve", conflicts.length > 1 ? `Resolve all ${conflicts.length} with Claude` : "Resolve with Claude", () => this.resolveWithClaude(conflicts), false)))
        .when(clean.length > 1, (el) => el.child(button("mu-all", this.all ? `Updating ${this.busy}…` : `Update ${conflicts.length ? "the other " : "all "}${clean.length}`, (_e, cx) => this.update(clean.map((r) => r.name), cx), true, this.all)))
        .child(button("mu-check", this.checking ? "Checking…" : "Check again", (_e, cx) => { if (!this.checking && !this.busy) this.load(cx, true); }, false, this.checking)));
  }
}
