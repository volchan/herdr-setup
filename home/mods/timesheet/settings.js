// Settings dialog: every change is written to config.json at once and shared with the panel.
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState } from "gpui-base";
import { theme, setShared, spaces } from "herdr";
import { CONFIG, setConfigLocal, loadConfig, saveConfig, hhmm, shiftTime, parseTime, dataOf, linkOf, modeOf, linkedTo, linkPlace, placeOf } from "./data.js";
import { dropdown, menuList } from "./ui.js";
import { dialogKit, APPLIED_MS } from "./dialog.js";
import { t as tr } from "./i18n.js";

const TIMES = ["refresh", "askToday"];

export const SETTINGS = {
  // One field per time, typed as 17:30, 17h30 or 1730: saved as soon as it's valid, tidied on blur or Enter.
  initSettings(cx) {
    this.focus = cx.focus_handle();
    this.times = {}; this.bad = {};
    for (const key of TIMES) {
      const f = InputState.new({ placeholder: "HH:MM", value: hhmm(CONFIG[key]) });
      f.on("change", (_e, cx) => {
        const v = parseTime(f.value());
        this.bad = { ...this.bad, [key]: !v && f.value().trim().length >= 4 };
        if (v && v !== CONFIG[key]) this.setConfig({ [key]: v }, cx); else cx.notify();
      });
      const tidy = (_e, cx) => { f.set_value(hhmm(CONFIG[key])); this.bad = { ...this.bad, [key]: false }; cx.notify(); };
      f.on("blur", tidy); f.on("submit", tidy);
      this.times[key] = f;
    }
    cx.spawn(async (cx) => { await loadConfig(); for (const key of TIMES) this.times[key].set_value(hhmm(CONFIG[key])); cx.notify(); });
    this.focus.focus();
  },

  setConfig(patch, cx) {
    const next = { ...CONFIG, ...patch };
    this.appliedAt = Date.now();
    cx.timer.after(APPLIED_MS + 50, (cx) => cx.notify());
    setConfigLocal(next); setShared("timesheet.config", { ...next, n: Date.now() }); cx.notify();
    cx.spawn(async (cx) => {
      try { await saveConfig(next); this.settingsError = null; } catch (e) { this.settingsError = tr("settings.notSaved", { error: e }); }
      cx.notify();
    });
  },

  closeSettings() {
    if (this.linksChanged) setShared("timesheet.refresh", Date.now()); // new commits to read: the panel refreshes
    this.closeModal();
  },

  link(taskId, sp, cx) {
    this.linksChanged = true; this.openDrop = null;
    this.setConfig({ links: { ...CONFIG.links, [taskId]: { space: sp.id, name: sp.name, ...placeOf(sp) } } }, cx);
  },

  unlink(taskId, cx) {
    this.linksChanged = true;
    const { [taskId]: _gone, ...rest } = CONFIG.links ?? {};
    this.setConfig({ links: rest }, cx);
  },

  setMode(taskId, mode, cx) {
    if (modeOf(taskId) === mode) return;
    this.linksChanged = true;
    this.setConfig({ modes: { ...CONFIG.modes, [taskId]: mode } }, cx);
  },

  linkCard(th, k, p, projects) {
    const l = linkOf(p.taskId), auto = modeOf(p.taskId) === "auto";
    const chip = l && h_flex().id(`ln-${p.taskId}`).h(24).pl(8).pr(4).gap(6).items_center().rounded(6).bg(th.foreground + "12").text_size(11.5)
      .tooltip(`${l.machine ?? tr("settings.thisMac")} · ${linkPlace(l).folder || tr("settings.unknownFolder")}`)
      .child(div().child(spaces().find((x) => x.id === l.space)?.name ?? l.name))
      .when(Boolean(l.machine), (el) => el.child(div().text_size(10.5).text_color(th.dim).child(l.machine)))
      .child(div().id(`rm-${p.taskId}`).size(16).flex().items_center().justify_center().rounded(4).cursor_pointer().hover((s) => s.bg(th.hover))
        .on_click((_e, cx) => this.unlink(p.taskId, cx)).child(k.icon("x", 11, th.dim)));
    const option = (sp) => {
      // A space can feed several projects: its commits then count for each of them.
      const owner = linkedTo(sp.id, p.taskId), ownerLabel = owner && (projects.find((x) => x.taskId === owner)?.label ?? tr("settings.anotherProject"));
      return h_flex().id(`sp-${p.taskId}-${sp.id}`).h(28).px(10).gap(8).items_center().rounded(6)
        .cursor_pointer().hover((s) => s.bg(th.hover)).on_click((_e, cx) => this.link(p.taskId, sp, cx))
        .when(Boolean(owner), (el) => el.tooltip(tr("settings.alsoLinked", { project: ownerLabel })))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(sp.name))
        .child(div().flex_none().text_size(10.5).text_color(th.dim).child(owner ? tr("settings.also", { project: ownerLabel.split(" · ")[0] }) : sp.machine ?? tr("settings.thisMac")));
    };
    // A small button; the dropdown gives it its click.
    const trigger = h_flex().id(`add-${p.taskId}`).h(26).px(10).gap(6).flex_none().items_center().rounded(8).bg(th.foreground + "12").text_size(12).font_semibold()
      .cursor_pointer().hover((s) => s.opacity(0.9)).when(!l, (el) => el.child(k.icon("plus", 12, th.foreground))).child(l ? tr("settings.change") : tr("settings.link"));
    const picker = dropdown(this, `space-${p.taskId}`, trigger, menuList(th, 260).children(spaces().filter((sp) => sp.id !== l?.space).map(option)));
    const modes = k.segmented(`mode-${p.taskId}`, [["auto", tr("settings.auto")], ["manual", tr("settings.manual")]], modeOf(p.taskId), (m, cx) => this.setMode(p.taskId, m, cx));
    const space = h_flex().gap(6).items_center().child(div().text_size(11.5).text_color(th.dim).child(tr("settings.space"))).when(Boolean(chip), (el) => el.child(chip)).child(picker);
    return v_flex().flex_none().gap(8).px(12).py(10).rounded(10).bg(th.foreground + "0d").border_1().border_color(th.foreground + "24")
      .child(h_flex().gap(8).items_center().child(div().flex_1().min_w(0).truncate().text_size(12.5).font_semibold().child(p.label)).child(modes))
      .when(auto && !l, (el) => el.child(k.message(th.ansi3, "warning", tr("settings.noSpace"), tr("settings.autoNoSpace"))))
      .child(auto ? space : div().text_size(11.5).text_color(th.dim).child(tr("settings.manualNote")));
  },

  renderSettings() {
    const th = theme(), projects = (dataOf()?.tasks ?? []).filter((x) => x.kind === "project");
    const k = dialogKit(th, { close: () => this.closeSettings(), press: () => { this.headPress = true; }, esc: tr("editor.esc"), toClose: tr("settings.toClose"), closeTip: tr("settings.close") });
    const step = (key, name, minutes) => k.iconButton(`${key}-${name}`, name, tr(name === "minus" ? "settings.earlier" : "settings.later"), (cx) => {
      this.setConfig({ [key]: shiftTime(CONFIG[key], minutes) }, cx); this.times[key].set_value(hhmm(CONFIG[key]));
    });
    const time = (key) => h_flex().flex_none().gap(6).items_center()
      .child(step(key, "minus", -15)).child(k.field(`${key}-field`, this.times[key], 72, { bad: this.bad[key] })).child(step(key, "plus", 15));
    const on = CONFIG.remind !== false, bad = Object.values(this.bad).some(Boolean);
    const orphans = projects.filter((p) => modeOf(p.taskId) === "auto" && !linkOf(p.taskId)).length;
    let head = { state: tr("settings.stateIdle", { time: hhmm(CONFIG.refresh) }) };
    if (orphans) head = { state: tr("settings.stateOrphans", { n: orphans }), tone: th.accent };
    if (Date.now() - (this.appliedAt ?? 0) < APPLIED_MS) head = { state: tr("settings.applied"), tone: th.ansi2, stateMark: "success" };
    const body = [
      this.settingsError ? k.message(th.ansi1, "failed", this.settingsError) : null,
      k.section(tr("settings.schedule"),
        k.list(
          k.row("set-refresh", { title: tr("settings.refresh"), desc: tr("settings.refreshSub"), controls: [time("refresh")] }),
          k.row("set-ask", { title: tr("settings.askToday"), desc: tr("settings.askTodaySub"), controls: [time("askToday")] }),
          k.row("set-remind", { title: tr("settings.remind"), desc: tr("settings.remindSub"), controls: [k.toggle("remind", on, (v, cx) => this.setConfig({ remind: v }, cx))] })),
        k.help(bad ? tr("settings.timeBad") : tr("settings.timeNote"), bad ? th.ansi1 : th.dim)),
      k.section(tr("settings.projects"),
        k.help(tr("settings.projectsSub"), th.muted),
        projects.length ? projects.map((p) => this.linkCard(th, k, p, projects)) : [k.help(tr("settings.noProject"))]),
    ];
    return k.frame("timesheet-settings", { fixed: true, header: k.head({ title: tr("panel.title"), ...head }), body, foot: k.footer() })
      .track_focus(this.focus).on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.openDrop) { this.openDrop = null; cx.notify(); } else this.closeSettings();
        cx.stop_propagation();
      });
  },
};
