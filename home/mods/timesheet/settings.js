// Settings dialog: every change is written to config.json at once and shared with the panel.
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState } from "gpui-base";
import { theme, setShared, spaces, home, props } from "herdr";
import {
  CONFIG, setConfigLocal, loadConfig, saveConfig, hhmm, shiftTime, parseTime, dataOf, linkOf, modeOf, linkedTo, linkPlace, placeOf,
  AGENTS, installedAgents, claudeAccounts, chosenAccount, signIn, readChecks, checkAtimeus, openConnectors, tint,
} from "./data.js";
import { dropdown, menuList } from "./ui.js";
import { dialogKit, APPLIED_MS, openHerd } from "./dialog.js";
import { t as tr } from "./i18n.js";

/** @typedef {import("./main.js").default} Timesheet */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("./data.js").Theme} Theme */
/** @typedef {import("./data.js").Color} Color */
/** @typedef {import("./data.js").Config} Config */
/** @typedef {import("./data.js").Account} Account */
/** @typedef {import("./data.js").Task} Task */
/** @typedef {ReturnType<typeof dialogKit>} Kit */
/**
 * The settings dialog's fields, set in initSettings and by the checks.
 * @typedef {object} SettingsState
 * @property {import("gpui-kit").FocusHandle} focus
 * @property {Record<string, InputState>} times "refresh" / "askToday" -> its field
 * @property {Record<string, boolean>} bad a field holds a time that can't be read
 * @property {Account[]} accounts
 * @property {string[]} agents the agents installed here
 * @property {boolean} found the accounts were listed once
 * @property {string | null} checking the dir of the account being checked
 * @property {number} appliedAt the last change (ms): the header says "applied" for a moment
 * @property {string | null} settingsError config.json couldn't be written
 * @property {boolean} linksChanged the panel refreshes when the dialog closes
 */

/** @type {("refresh" | "askToday")[]} */
const TIMES = ["refresh", "askToday"];
/** @param {number} ms @returns {string} */
const ago = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return tr("settings.ago.now");
  return m < 60 ? tr("settings.ago.min", { n: m }) : tr("settings.ago.h", { n: Math.round(m / 60) });
};

export const SETTINGS = {
  // One field per time, typed as 17:30, 17h30 or 1730: saved as soon as it's valid, tidied on blur or Enter.
  /** @this {Timesheet} @param {AsyncContext} cx @returns {void} */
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
      /** @param {unknown} _e @param {Context} cx */
      const tidy = (_e, cx) => { f.set_value(hhmm(CONFIG[key])); this.bad = { ...this.bad, [key]: false }; cx.notify(); };
      f.on("blur", tidy); f.on("submit", tidy);
      this.times[key] = f;
    }
    cx.spawn(async (cx) => { await loadConfig(); for (const key of TIMES) this.times[key].set_value(hhmm(CONFIG[key])); cx.notify(); });
    this.checkAgents(cx);
    this.focus.focus();
  },

  // The last answers at once, then which accounts are signed in (0.1 s each), then the chosen account's connector
  // (up to 12 s, skipped when Atiméüs answered within the hour unless forced).
  /** @this {Timesheet} @param {Context} cx @param {boolean} [force] @returns {void} */
  checkAgents(cx, force = false) {
    cx.spawn(async (cx) => {
      const checks = await readChecks();
      if (!this.accounts) {
        this.accounts = Object.entries(checks).filter(([, c]) => c.label).map(([dir, c]) => /** @type {Account} */ ({ dir, logged: c.atimeus !== "signedOut", atimeus: null, at: null, ...c }));
        if (this.accounts.length) cx.notify();
      }
      try { this.agents = await installedAgents(); } catch { this.agents = ["claude"]; }
      try { this.accounts = await claudeAccounts(checks); } catch { this.accounts = []; }
      this.found = true;
      cx.notify();
      await this.checkOne(chosenAccount(this.accounts), cx, force);
    });
  },

  /** @this {Timesheet} @param {Account | null} a @param {Context} cx @param {boolean} [force] @returns {Promise<void>} */
  async checkOne(a, cx, force = false) {
    if (!a?.logged) return;
    this.checking = a.dir; cx.notify();
    let next = a;
    try { next = await checkAtimeus(a, force); } catch {}
    this.accounts = (this.accounts ?? []).map((x) => (x.dir === a.dir ? { ...x, ...next } : x));
    if (this.checking === a.dir) this.checking = null;
    if (!CONFIG.agent && next.atimeus === "ok") this.setAccount(next, cx);
    cx.notify();
  },

  /** @this {Timesheet} @param {Account} a @param {Context} cx @returns {void} */
  setAccount(a, cx) {
    this.openDrop = null; this.linksChanged = true;
    this.setConfig({ agent: { id: "claude", ...(a.dir ? { configDir: a.dir } : {}) } }, cx);
    if (a.atimeus !== "ok" || Date.now() - (a.at ?? 0) > 3600000) cx.spawn(async (cx) => this.checkOne(a, cx));
  },

  /** @this {Timesheet} @param {Theme} th @param {Kit} k @returns {Element} */
  agentSection(th, k) {
    /** @param {string} id @returns {string} */
    const name = (id) => AGENTS.find(([x]) => x === id)?.[1] ?? id;
    /** @param {string} id @param {string} text @returns {Element} */
    const trigger = (id, text) => h_flex().id(id).h(26).px(10).gap(6).flex_none().items_center().rounded(8).bg(tint(th.foreground, "12")).text_size(12).font_semibold()
      .cursor_pointer().hover((s) => s.opacity(0.9)).child(text).child(k.icon("chevron-down", 12, th.dim));
    /** @param {string} id @param {string} text @param {(cx: Context) => void} on @param {{ off?: boolean, why?: string | null }} [opts] @returns {Element} */
    const option = (id, text, on, { off = false, why = null } = {}) => h_flex().id(id).h(28).px(10).gap(8).items_center().rounded(6)
      .when(off, (el) => el.opacity(0.45).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off, (el) => el.cursor_pointer().hover((s) => s.bg(th.hover)).on_click((_e, cx) => on(cx)))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(text))
      .when(off, (el) => el.child(div().flex_none().text_size(10.5).text_color(th.dim).child(tr("settings.atimeus.absent.short"))));
    // Only Claude Code reaches Atiméüs (a claude.ai connector): the other agents are shown, not pickable.
    const agents = (this.agents ?? ["claude"]).filter((id) => AGENTS.some(([x]) => x === id));
    const agentPicker = dropdown(this, "agent", trigger("agent-btn", name(CONFIG.agent?.id ?? "claude")), menuList(th, 220).children(agents.map((id) =>
      option(`agent-${id}`, name(id), (/** @type {Context} */ cx) => { this.openDrop = null; cx.notify(); }, { off: id !== "claude", why: tr("settings.agentNoAtimeus") }))));
    /** @type {Account[]} */
    const accounts = this.accounts ?? [];
    const current = chosenAccount(accounts), many = accounts.length > 1;
    /** @type {Record<string, Color>} */
    const TONE = { ok: th.ansi2, reconnect: th.ansi3, signedOut: th.ansi1 };
    /** @type {Record<string, string>} */
    const MARK = { ok: "success", reconnect: "warning", signedOut: "failed" };
    /** @param {Account} a @returns {Element} */
    const state = (a) => {
      const busy = this.checking === a.dir, st = a.atimeus ?? "unknown";
      return h_flex().flex_none().gap(6).items_center()
        .child(k.mark(busy ? "refreshing" : MARK[st] ?? "none", 13))
        .child(div().text_size(11.5).text_color(TONE[st] ?? th.dim).child(busy && !a.atimeus ? tr("settings.checkingOne") : tr(`settings.atimeus.${st}.short`)));
    };
    /** @param {Account} a @returns {Element | null} */
    const action = (a) => {
      if (a.atimeus === "signedOut") return k.button(`signin-${a.dir || "default"}`, tr("settings.signIn"), () => { this.closeSettings(); signIn(a.dir); }, { kind: "soft", sm: true });
      if (a.atimeus === "reconnect" && a === current) return k.button("connectors", tr("settings.openConnectors"), () => openConnectors(), { kind: "soft", sm: true });
      return null;
    };
    /** @param {boolean} on @returns {Element} */
    const radio = (on) => div().size(14).flex_none().rounded_full().border_1().border_color(on ? th.accent : th.dim).flex().items_center().justify_center()
      .when(on, (el) => el.child(div().size(6).rounded_full().bg(th.accent)));
    /** @param {Account} a @returns {Element} */
    const accountRow = (a) => {
      const on = a === current, id = `account-${a.dir || "default"}`;
      return k.row(id, {
        title: a.dir ? a.label : `${a.label} · ${tr("settings.defaultAccount")}`, desc: div().truncate().font_family(k.MONO).text_size(10.5).text_color(th.dim).child(a.path.replace(home(), "~")),
        lead: many ? radio(on) : null, controls: [state(a), action(a)],
      }).when(many && on, (el) => el.bg(tint(th.accent, "1f"))).when(many && !on, (el) => el.cursor_pointer().hover((s) => s.bg(th.hover)).on_click((_e, cx) => this.setAccount(a, cx)));
    };
    const at = current?.at && !this.checking ? tr("settings.checkedAgo", { time: ago(current.at) }) : null;
    const head = h_flex().flex_none().gap(8).items_center().child(div().flex_1().child(k.label(tr("settings.agentSection"))))
      .when(Boolean(this.checking) || Boolean(at), (el) => el.child(div().font_family(k.MONO).text_size(10.5).text_color(th.dim).child(this.checking ? tr("settings.checkingOne") : at)))
      .child(k.iconButton("agent-recheck", k.mark(this.checking ? "refreshing" : "refresh", 13), tr("settings.recheck"), (/** @type {Context} */ cx) => this.checkAgents(cx, true)));
    const note = current && current.atimeus && current.atimeus !== "ok" && k.help(tr(`settings.atimeus.${current.atimeus}`), TONE[current.atimeus] ?? th.dim);
    return v_flex().flex_none().gap(8).child(head)
      .child(k.list(k.row("set-agent", { title: tr("settings.agent"), desc: tr("settings.agentSub"), controls: [agentPicker] }), accounts.map(accountRow)))
      .when(this.found && !accounts.length, (el) => el.child(k.message(th.ansi1, "failed", tr("settings.noClaude"))))
      .when(Boolean(note), (el) => el.child(note));
  },

  /** @this {Timesheet} @param {Partial<Config>} patch @param {Context} cx @returns {void} */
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

  /** @this {Timesheet} @returns {void} */
  closeSettings() {
    if (this.linksChanged) setShared("timesheet.refresh", Date.now()); // new commits to read: the panel refreshes
    this.closeModal();
  },

  /** @this {Timesheet} @param {string} taskId @param {import("herdr").SpaceInfo} sp @param {Context} cx @returns {void} */
  link(taskId, sp, cx) {
    this.linksChanged = true; this.openDrop = null;
    this.setConfig({ links: { ...CONFIG.links, [taskId]: { space: sp.id, name: sp.name, ...placeOf(sp) } } }, cx);
  },

  /** @this {Timesheet} @param {string} taskId @param {Context} cx @returns {void} */
  unlink(taskId, cx) {
    this.linksChanged = true;
    const { [taskId]: _gone, ...rest } = CONFIG.links ?? {};
    this.setConfig({ links: rest }, cx);
  },

  /** @this {Timesheet} @param {string} taskId @param {"auto" | "manual"} mode @param {Context} cx @returns {void} */
  setMode(taskId, mode, cx) {
    if (modeOf(taskId) === mode) return;
    this.linksChanged = true;
    this.setConfig({ modes: { ...CONFIG.modes, [taskId]: mode } }, cx);
  },

  /** @this {Timesheet} @param {Theme} th @param {Kit} k @param {Task} p @param {Task[]} projects @returns {Element} */
  linkCard(th, k, p, projects) {
    const l = linkOf(p.taskId), auto = modeOf(p.taskId) === "auto";
    const chip = l && h_flex().id(`ln-${p.taskId}`).h(24).pl(8).pr(4).gap(6).items_center().rounded(6).bg(tint(th.foreground, "12")).text_size(11.5)
      .tooltip(`${l.machine ?? tr("settings.thisMac")} · ${linkPlace(l).folder || tr("settings.unknownFolder")}`)
      .child(div().child(spaces().find((x) => x.id === l.space)?.name ?? l.name))
      .when(Boolean(l.machine), (el) => el.child(div().text_size(10.5).text_color(th.dim).child(l.machine)))
      .child(div().id(`rm-${p.taskId}`).size(16).flex().items_center().justify_center().rounded(4).cursor_pointer().hover((s) => s.bg(th.hover))
        .on_click((_e, cx) => this.unlink(p.taskId, cx)).child(k.icon("x", 11, th.dim)));
    /** @param {import("herdr").SpaceInfo} sp @returns {Element} */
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
    const trigger = h_flex().id(`add-${p.taskId}`).h(26).px(10).gap(6).flex_none().items_center().rounded(8).bg(tint(th.foreground, "12")).text_size(12).font_semibold()
      .cursor_pointer().hover((s) => s.opacity(0.9)).when(!l, (el) => el.child(k.icon("plus", 12, th.foreground))).child(l ? tr("settings.change") : tr("settings.link"));
    const picker = dropdown(this, `space-${p.taskId}`, trigger, menuList(th, 260).children(spaces().filter((sp) => sp.id !== l?.space).map(option)));
    const modes = k.segmented(`mode-${p.taskId}`, [["auto", tr("settings.auto")], ["manual", tr("settings.manual")]], modeOf(p.taskId), (/** @type {"auto" | "manual"} */ m, /** @type {Context} */ cx) => this.setMode(p.taskId, m, cx));
    const space = h_flex().gap(6).items_center().child(div().text_size(11.5).text_color(th.dim).child(tr("settings.space"))).when(Boolean(chip), (el) => el.child(chip)).child(picker);
    return v_flex().flex_none().gap(8).px(12).py(10).rounded(10).bg(tint(th.foreground, "0d")).border_1().border_color(tint(th.foreground, "24"))
      .child(h_flex().gap(8).items_center().child(div().flex_1().min_w(0).truncate().text_size(12.5).font_semibold().child(p.label)).child(modes))
      .when(auto && !l, (el) => el.child(k.message(th.ansi3, "warning", tr("settings.noSpace"), tr("settings.autoNoSpace"))))
      .child(auto ? space : div().text_size(11.5).text_color(th.dim).child(tr("settings.manualNote")));
  },

  /** @this {Timesheet} @returns {Element} */
  renderSettings() {
    const th = /** @type {Theme} */ (theme()), projects = (dataOf()?.tasks ?? []).filter((x) => x.kind === "project");
    const k = dialogKit(th, { close: () => this.closeSettings(), esc: tr("editor.esc"), toClose: tr("settings.toClose"), closeTip: tr("settings.close"), detail: tr("dialog.detail") });
    /** @param {"refresh" | "askToday"} key @param {string} name the icon @param {number} minutes @returns {Element} */
    const step = (key, name, minutes) => k.iconButton(`${key}-${name}`, name, tr(name === "minus" ? "settings.earlier" : "settings.later"), (/** @type {Context} */ cx) => {
      this.setConfig({ [key]: shiftTime(CONFIG[key], minutes) }, cx); this.times[key].set_value(hhmm(CONFIG[key]));
    });
    /** @param {"refresh" | "askToday"} key @returns {Element} */
    const time = (key) => h_flex().flex_none().gap(6).items_center()
      .child(step(key, "minus", -15)).child(k.field(`${key}-field`, this.times[key], 72, { bad: this.bad[key] })).child(step(key, "plus", 15));
    const on = CONFIG.remind !== false, bad = Object.values(this.bad).some(Boolean);
    const orphans = projects.filter((p) => modeOf(p.taskId) === "auto" && !linkOf(p.taskId)).length;
    /** @type {{ state: string, tone?: Color, stateMark?: string }} */
    let head = { state: tr("settings.stateIdle", { time: hhmm(CONFIG.refresh) }) };
    if (orphans) head = { state: tr("settings.stateOrphans", { n: orphans }), tone: th.accent };
    if (Date.now() - (this.appliedAt ?? 0) < APPLIED_MS) head = { state: tr("settings.applied"), tone: th.ansi2, stateMark: "success" };
    const body = [
      this.settingsError ? k.message(th.ansi1, "failed", this.settingsError) : null,
      this.agentSection(th, k),
      k.section(tr("settings.schedule"),
        k.list(
          k.row("set-refresh", { title: tr("settings.refresh"), desc: tr("settings.refreshSub"), controls: [time("refresh")] }),
          k.row("set-ask", { title: tr("settings.askToday"), desc: tr("settings.askTodaySub"), controls: [time("askToday")] }),
          k.row("set-remind", { title: tr("settings.remind"), desc: tr("settings.remindSub"), controls: [k.toggle("remind", on, (/** @type {boolean} */ v, /** @type {Context} */ cx) => this.setConfig({ remind: v }, cx))] })),
        k.help(bad ? tr("settings.timeBad") : tr("settings.timeNote"), bad ? th.ansi1 : th.dim)),
      k.section(tr("settings.projects"),
        k.help(tr("settings.projectsSub"), th.muted),
        projects.length ? projects.map((p) => this.linkCard(th, k, p, projects)) : [k.help(tr("settings.noProject"))]),
    ];
    // dialog.js reads width only when not fixed: its inferred type still asks for one.
    return k.frame("timesheet-settings", /** @type {Parameters<Kit["frame"]>[1]} */ ({ fixed: true, header: k.head({ title: tr("panel.title"), ...head, back: props()?.from === "volchan-herd" ? { label: tr("dialog.backHerd"), go: () => openHerd("mods") } : null }), body, foot: k.footer() }))
      .track_focus(this.focus).on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.openDrop) { this.openDrop = null; cx.notify(); } else this.closeSettings();
        cx.stop_propagation();
      });
  },
};
