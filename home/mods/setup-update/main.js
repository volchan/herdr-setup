import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, appHome, closeOverlay, checking, run, shared, setShared, readTextFile, window } from "herdr";

// The update dialog of the shared setup: what changed since the installed version, and Install.
const python = () => (window()?.platform === "windows" ? "python" : "python3");

export default class SetupUpdate extends View {
  init(_props, cx) {
    this.state = "idle";
    this.output = "";
    if (checking()) return;
    if (!shared("setup.update")) this.check(cx);
  }

  async configure(args) {
    const setup = JSON.parse(await readTextFile(`${appHome()}/setup.json`));
    return exec(python(), [`${setup.source}/setup/configure.py`, ...args, "--home", appHome()], { timeout: 600000 });
  }

  check(cx) {
    this.state = "checking";
    cx.spawn(async (cx) => {
      try { setShared("setup.update", JSON.parse((await this.configure(["--check"])).stdout)); this.state = "idle"; }
      catch (e) { this.state = "error"; this.output = String(e?.message ?? e); }
      cx.notify();
    });
  }

  install(cx) {
    this.state = "installing";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await this.configure(["--update"]);
        this.output = (r.stdout + r.stderr).trim();
        this.state = r.code === 0 ? "done" : "error";
        if (r.code === 0) setShared("setup.update", { ...shared("setup.update"), update: false, current: shared("setup.update")?.latest });
      } catch (e) { this.state = "error"; this.output = String(e?.message ?? e); }
      cx.notify();
    });
  }

  button(t, id, label, color, onClick, disabled) {
    return div().id(id).h(30).px(14).flex().items_center().rounded(8).text_size(12.5).font_semibold()
      .when(!disabled, (el) => el.bg(color).text_color(t.background).cursor_pointer().hover((s) => s.opacity(0.88)).on_click((_e, cx) => onClick(cx)))
      .when(Boolean(disabled), (el) => el.bg(t.dim + "33").text_color(t.dim))
      .child(label);
  }

  render() {
    const t = theme();
    const u = shared("setup.update");
    const close = () => closeOverlay(props()?.overlay);
    const notes = (u?.notes ?? []).map((v) => v_flex().gap(3)
      .child(div().text_size(12).font_semibold().text_color(t.accent).child(v.version))
      .children(v.notes.map((n) => h_flex().gap(6).items_start().text_size(12).text_color(t.foreground)
        .child(div().text_color(t.dim).child("•")).child(div().flex_1().whitespace_normal().child(n)))));
    let status = null;
    if (this.state === "checking") status = "Recherche d'une mise à jour…";
    else if (this.state === "installing") status = "Installation…";
    else if (this.state === "done") status = "Installé. Redémarre Herdr pour tout recharger (layout, réglages).";
    else if (this.state === "error") status = this.output || "Échec";
    else if (u && !u.update) status = `Le setup est à jour (${u.current}).`;
    return v_flex().size_full().p(20).gap(14).bg(t.background).text_color(t.foreground)
      .child(div().text_size(16).font_semibold().child("Mise à jour du setup Herdr"))
      .when(Boolean(u?.update), (el) => el.child(div().text_size(12.5).text_color(t.muted).child(`Installée : ${u.current}   →   disponible : ${u.latest}`)))
      .child(v_flex().id("setup-notes").flex_1().min_h(0).overflow_y_scroll().gap(12).children(notes))
      .when(Boolean(status), (el) => el.child(div().whitespace_normal().text_size(12).text_color(this.state === "error" ? t.ansi1 : t.dim).child(status)))
      .child(h_flex().gap(8).justify_end()
        .child(this.button(t, "setup-close", "Fermer", t.dim, close))
        .when(this.state === "done", (el) => el.child(this.button(t, "setup-restart", "Redémarrer Herdr", t.accent, () => run("app.restart"))))
        .when(this.state !== "done", (el) => el.child(this.button(t, "setup-install", this.state === "installing" ? "Installation…" : "Installer", t.accent,
          (cx) => this.install(cx), !u?.update || this.state === "installing"))));
  }
}
