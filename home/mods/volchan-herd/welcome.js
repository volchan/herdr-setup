import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, checking, machines, readTextFile } from "herdr";
import { t } from "./i18n.js";
import { openDialog, viewportW, viewportH } from "./dialog.js";
import { MOD_ICON, lastLine } from "./setup.js";
import { HERD_W, machineWord, failure, editSetup, welcomeChecked, setupMods, likeChoice } from "./herd.js";
import { homeOf } from "./claude-accounts.js";

// Volchan's Herd's welcome (UX review, mockup 4.2 A): one 720-wide screen, opened once by the rail at the first launch
// after a first install. What the installer did, the mods offered for this machine with the recommended ones checked,
// one button. "welcomed" is written as soon as it shows: closed or not, it never comes back. A remote machine Herdr knows
// whose setup.json lists mods offers its selection instead ("Same selection as build-box").

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./mods.js").ModRow} ModRow */
/**
 * The welcome's fields on the view.
 * @typedef {object} WelcomeState
 * @property {boolean} welcome this dialog is the welcome
 * @property {boolean} [welcomeStarting] the install is being started
 * @property {string | null} [welcomeError] it couldn't start
 * @property {{ machine: string, mods: string[] }[]} [welcomeLikes] the remote machines with the setup, and their mods
 */

export const WELCOME_W = 720;

// Volchan's Herd's full window on a section, the size the rail opens it at; this dialog makes way.
/** @param {Record<string, unknown>} p @returns {void} */
export const openHerd = (p) => {
  const width = Math.min(HERD_W, viewportW() - 40);
  openDialog(width, Math.min(720, viewportH() - 40), { ...p, width });
};

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  initWelcome(cx) {
    this.welcomeLikes = [];
    if (!this.welcome || checking()) return;
    editSetup((s) => { if (s.welcomed) return false; s.welcomed = true; });
    for (const machine of new Set(machines().map((x) => x.name).filter(Boolean))) {
      cx.spawn(async (cx) => {
        const h = await homeOf(machine);
        const mods = h ? setupMods(await readTextFile(`${h}/.config/herdr-app/setup.json`, { on: machine }).catch(() => /** @type {null} */ (null))) : null;
        if (mods) { this.welcomeLikes.push({ machine, mods }); cx.notify(); }
      });
    }
  },

  // Install the checked mods, then the full window on Mods follows the run (one window at a time).
  /** @this {VolchanHerd} @param {string[]} ids @param {Context} cx @returns {void} */
  welcomeInstall(ids, cx) {
    if (this.welcomeStarting || !ids.length) return;
    this.welcomeStarting = true; this.welcomeError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      const at = Date.now() / 1000;
      const r = await this.setupRun(["--add", ids.join(","), "--progress", "--detach"]).catch(failure);
      if (r.code === 0) { openHerd({ page: "mods", follow: { mods: ids, at } }); return; }
      this.welcomeStarting = false; this.welcomeError = lastLine(r);
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {Theme} th @returns {Element} */
  welcomeView(th) {
    const { head, footer, frame, sec, sub, list, mark, icon, tile, button, mono, message } = this.ui;
    const ready = this.ready && Boolean(this.doctor);
    const rows = ready ? this.mods().filter((m) => !m.installed) : [];
    const checked = new Set(welcomeChecked(this.doctor, this.choice));
    const rank = (/** @type {ModRow} */ m) => (checked.has(m.id) ? 0 : m.missing.length ? 2 : 1);
    const picks = [...rows].sort((a, b) => rank(a) - rank(b));
    const n = picks.filter((m) => checked.has(m.id)).length;

    const chosen = this.chosen();
    const done = (/** @type {string} */ id, /** @type {string} */ title, /** @type {Element | null} */ extra, ok = true) => h_flex().id(`vh-welcome-${id}`).min_h(34).px(12).gap(10).items_center()
      .child(ok ? mark("success", 14) : mark("none", 14)).child(div().flex_none().text_size(12.5).font_semibold().child(title)).children([extra].filter(Boolean));
    const backup = this.local?.backup;
    const doneList = list(
      done("layout", t("welcome.layout"), null),
      done("agents", t("nav.agents"), h_flex().flex_1().min_w(0).gap(10).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(th.muted).child(chosen?.agents?.length ? this.agentNames(chosen) : t("st.noAgent")))
        .child(button("vh-welcome-agents", t("agents.change"), () => openHerd({ page: "agents" }), { kind: "ghost", sm: true })), Boolean(chosen?.agents?.length)),
      backup ? done("backup", t("welcome.backup"), div().flex_1().min_w(0).truncate().font_family(mono).text_size(10.5).text_color(th.dim)
        .child(backup.replace(/^\/(Users|home)\/[^/]+/, "~"))) : null);

    const pick = (/** @type {ModRow} */ m) => {
      const on = checked.has(m.id), off = m.missing.length > 0 || Boolean(this.welcomeStarting), need = m.need;
      // The requirement line when it says something (found, to set, missing), else what the mod brings.
      const line = need && need.key !== "need.none" ? t(need.key, need.vars) : m.desc ? m.desc[0].toUpperCase() + m.desc.slice(1) : "";
      return h_flex().id(`vh-welcome-pick-${m.id}`).flex_1().min_w(0).min_h(42).px(10).py(5).gap(10).items_center().rounded(8)
        .bg(`${th.foreground}0d`).border_1().border_color(on ? `${th.accent}55` : `${th.foreground}24`)
        .when(!off, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => { this.choice[m.id] = !on; cx.notify(); }))
        .when(off, (el) => el.cursor_default().tooltip(m.missing.length ? line : t("mods.busyWhy")))
        .child(div().size(16).flex_none().flex().items_center().justify_center().rounded(4)
          .when(on, (el) => el.bg(th.accent).child(icon("check", 11, th.accent_foreground ?? th.background)))
          .when(!on, (el) => el.border_1().border_color(`${th.foreground}55`)).when(m.missing.length > 0, (el) => el.opacity(0.45)))
        .child(tile(MOD_ICON[m.id] ?? "package", 24, m.missing.length ? th.dim : th.accent))
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_size(12.5).font_semibold().text_color(m.missing.length ? th.dim : th.foreground).child(m.label))
          .child(div().id(`vh-welcome-line-${m.id}`).truncate().text_size(11.5).text_color(m.missing.length ? th.dim : th.muted).tooltip(line).child(line)));
    };
    /** @type {Element[]} */
    const pairs = [];
    const same = (/** @type {string[]} */ a, /** @type {string[]} */ b) => a.length === b.length && a.every((x) => b.includes(x));
    const likes = ready ? (this.welcomeLikes ?? []).map((l) => ({ ...l, ids: welcomeChecked(this.doctor, likeChoice(this.doctor, l.mods)) })).filter((l) => l.ids.length) : [];
    if (likes.length) pairs.push(h_flex().flex_none().flex_wrap().gap(6).children(likes.map((l) => button(`vh-welcome-like-${l.machine}`, t("welcome.like", { machine: l.machine }),
      (cx) => { this.choice = likeChoice(this.doctor, l.mods); cx.notify(); }, { kind: "soft", sm: true, icon: same(l.ids, [...checked]) ? "check" : null }))));
    for (let i = 0; i < picks.length; i += 2) pairs.push(h_flex().flex_none().gap(6).child(pick(picks[i])).child(picks[i + 1] ? pick(picks[i + 1]) : div().flex_1().min_w(0)));

    const body = [
      sec(t("welcome.done"), doneList),
      ready ? sec(t(`welcome.mods.${machineWord()}`), v_flex().flex_none().gap(6).children(pairs), sub(t("welcome.hint")).whitespace_normal())
        : sub(t("state.checking")),
      this.welcomeError ? message(th.ansi1, "failed", t("follow.failed"), null, { detail: this.welcomeError }) : null,
    ];
    const header = head("package-check", t("welcome.state"), th.ansi2, [], "success");
    const foot = footer(
      button("vh-welcome-later", t("welcome.later"), (cx) => this.dismiss(cx), { kind: "ghost" }),
      button("vh-welcome-install", t("mods.installCount", { n }), (cx) => this.welcomeInstall(picks.filter((m) => checked.has(m.id)).map((m) => m.id), cx),
        { kind: "primary", busy: Boolean(this.welcomeStarting), off: !n, why: t("welcome.noneChecked") }));
    return frame(header, body, foot, null, WELCOME_W);
  },
};
