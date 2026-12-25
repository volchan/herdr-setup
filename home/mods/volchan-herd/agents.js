import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, appHome, home, shared, setShared } from "herdr";
import { t } from "./i18n.js";
import { closeDialog } from "./dialog.js";
import { readJson, lastLine } from "./setup.js";
import { machineWord } from "./herd.js";
import { sameAccount } from "./claude-accounts.js";

// Volchan's Herd's agents: the ones this machine uses and its main one, here and on a remote machine (props.remote).

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./herd.js").KnownAgent} KnownAgent */
/** @typedef {import("./herd.js").AgentLike} AgentLike */
/** @typedef {import("./herd.js").AgentChoice} AgentChoice */
/** @typedef {import("./main.js").Model} Model */
/** @typedef {import("./main.js").SectionView} SectionView */
/** @typedef {import("./main.js").StateMark} StateMark */

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {AgentChoice | null} the agents chosen for this window's machine */
  chosen() {
    if (this.remote) return /** @type {Record<string, AgentChoice> | null} */ (shared("herd.machines"))?.[this.remote] ?? null;
    const a = this.local?.answers;
    return a?.agents ? { agents: a.agents, main: a.main_agent } : /** @type {AgentChoice | null} */ (shared("herd.agents")) ?? null;
  },

  /** @this {VolchanHerd} @returns {{ installed: KnownAgent[], missing: AgentLike[], others: number }} the setup's agents installed here, the missing ones, and how many other agents Herdr knows */
  agentLists() {
    const known = /** @type {KnownAgent[]} */ (this.known ?? []), byKey = new Map(known.map((a) => [a.key, a]));
    const installed = known.filter((a) => a.installed && this.defs[a.key]);
    const missing = Object.keys(this.defs).filter((id) => !byKey.get(id)?.installed)
      .map((id) => byKey.get(id) ?? { key: id, name: this.defs[id].name, icon: `icons/${id}.svg`, tint: false });
    return { installed, missing, others: known.filter((a) => !this.defs[a.key]).length };
  },

  // The checked agents: what was chosen (still installed), else every installed one.
  /** @this {VolchanHerd} @param {KnownAgent[]} installed @returns {string[]} */
  picked(installed) {
    if (this.pick) return this.pick.filter((id) => installed.some((a) => a.key === id));
    const was = this.chosen()?.agents?.filter((id) => installed.some((a) => a.key === id));
    return was?.length ? was : installed.map((a) => a.key);
  },

  /** @this {VolchanHerd} @param {string[]} pick @returns {string | null} */
  mainOf(pick) {
    const m = this.main ?? this.chosen()?.main;
    return pick.includes(m) ? m : pick[0] ?? null;
  },

  /** @this {VolchanHerd} @param {string} id @param {KnownAgent[]} installed @param {Context} cx @returns {void} */
  toggle(id, installed, cx) {
    const pick = this.picked(installed);
    this.pick = pick.includes(id) ? pick.filter((x) => x !== id) : installed.map((a) => a.key).filter((x) => x === id || pick.includes(x));
    cx.notify();
  },

  // Claude Code's accounts, with a choice when this installed copy has several: the setup goes into the checked ones,
  // all by default (configure.py records the others in setup.json "claude_accounts_off"; one found later gets it).
  /** @this {VolchanHerd} @returns {boolean} */
  accountChoice() { return !this.remote && this.local?.role === "install" && (this.accounts?.length ?? 0) > 1; },

  /** @this {VolchanHerd} @returns {string[]} the checked accounts' folders */
  accountsOn() {
    if (this.accountPick) return this.accountPick;
    const off = this.local?.answers?.claude_accounts_off ?? [];
    return (this.accounts ?? []).filter((a) => !off.some((d) => sameAccount(d, a.path))).map((a) => a.path);
  },

  /** @this {VolchanHerd} @param {string[]} ids @returns {string[]} */
  accountArgs(ids) { return this.accountChoice() && ids.includes("claude") ? ["--claude-accounts", this.accountsOn().join(",")] : []; },

  /** @this {VolchanHerd} @param {string} path @param {Context} cx @returns {void} */
  toggleAccount(path, cx) {
    const on = this.accountsOn();
    this.accountPick = on.includes(path) ? on.filter((p) => p !== path) : (this.accounts ?? []).map((a) => a.path).filter((p) => p === path || on.includes(p));
    cx.notify();
  },

  /** @this {VolchanHerd} @returns {string} */
  accountsApplied() {
    const on = this.accountsOn(), names = this.accounts.filter((a) => on.includes(a.path)).map((a) => a.label), rules = this.ca?.by[""]?.cfg?.rules.length ?? 0;
    const line = names.length ? t("accounts.applied", { n: names.length, accounts: names.join(", ") }) : t("accounts.appliedNone");
    return rules ? `${line}, ${t("ca.rules", { n: rules })}` : line;
  },

  // Under Claude Code's row while it is checked: one row per account, its organisation and its folder.
  /** @this {VolchanHerd} @returns {Element[]} */
  accountRows() {
    const th = /** @type {Theme} */ (theme()), { icon, sub, mono } = this.ui, on = this.accountsOn();
    return [sub(t("accounts.hint")).pl(66).pr(8).pt(2).whitespace_normal(), ...this.accounts.map((a) => {
      const checked = on.includes(a.path);
      return h_flex().id(`vh-account-${a.path}`).flex_none().h(30).pl(42).pr(8).gap(10).items_center().rounded(7).cursor_pointer()
        .hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => this.toggleAccount(a.path, cx))
        .tooltip(a.logged ? t("accounts.tip", { path: a.path }) : t("accounts.tipSignedOut", { path: a.path }))
        .child(div().size(14).flex_none().flex().items_center().justify_center().rounded(4)
          .when(checked, (el) => el.bg(th.accent).child(icon("check", 10, th.accent_foreground ?? th.background)))
          .when(!checked, (el) => el.border_1().border_color(`${th.foreground}55`)))
        .child(div().flex_none().max_w(220).truncate().text_size(12.5).child(a.label))
        .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(10.5).text_color(th.dim).child(a.path.replace(home(), "~")))
        .when(!a.logged, (el) => el.child(div().flex_none().text_size(11).text_color(th.ansi3).child(t("accounts.signedOut"))));
    })];
  },

  /** @this {VolchanHerd} @param {string[]} ids @param {string | null} main @param {Context} cx @returns {void} */
  applyAgents(ids, main, cx) {
    if (this.applying) return;
    this.applying = true; this.applyError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      if (this.remote) {
        setShared("herd.machines", { .../** @type {Record<string, AgentChoice> | null} */ (shared("herd.machines") ?? {}), [this.remote]: ids.length ? { agents: ids, main } : { none: true } });
        closeDialog();
        return;
      }
      /** @type {string | null} */
      let error = null;
      let answers = this.local.answers;
      if (this.local.role === "install") error = await this.caWriteStep();
      if (this.local.role === "install" && !error) {
        try {
          const r = await this.setupRun(["--agents", ids.join(","), "--main", main, ...this.accountArgs(ids)]);
          if (r.code !== 0) error = lastLine(r);
        } catch (e) { error = String(/** @type {Error} */ (e)?.message ?? e); }
        if (!error) answers = /** @type {import("./herd.js").SetupAnswers | null} */ (await readJson(`${appHome()}/setup.json`));
      }
      if (!error) setShared("herd.agents", { agents: ids, main });
      this.applying = false; this.applyError = error;
      if (!error) { this.local = { ...this.local, answers }; this.editing = false; this.pick = null; this.main = null; this.expanded = false; this.accountPick = null; }
      cx.notify();
    });
  },

  // Every chosen mod in one run (one download pass, one backup), started detached with a progress file
  // (.setup-run.json): installing reloads mods and can reload the window, the file says where it is.
  // The agents checked on the setup page, not recorded yet: the install button records them with the mods.
  /** @this {VolchanHerd} @returns {string[]} configure.py's arguments for them */
  unsavedAgents() {
    if (this.remote || this.chosen() || this.local?.role !== "install") return [];
    const { installed } = this.agentLists(), pick = this.picked(installed);
    return pick.length ? ["--agents", pick.join(","), "--main", this.mainOf(pick), ...this.accountArgs(pick)] : [];
  },

  // The chosen agents in words, the main one marked when there are several.
  /** @this {VolchanHerd} @param {AgentChoice | null} c @returns {string} */
  agentNames(c) {
    const ids = c?.agents ?? [];
    return ids.map((id) => (id === c.main && ids.length > 1 ? t("agents.mainSuffix", { agent: this.agentName(id) }) : this.agentName(id))).join(", ");
  },

  /** @this {VolchanHerd} @param {string[]} pick @param {KnownAgent[]} installed @returns {string} */
  useLabel(pick, installed) {
    return pick.length > 1 ? t("agents.use", { n: pick.length }) : t("agents.use", { n: 1, agent: installed.find((a) => a.key === pick[0])?.name ?? "" });
  },

  // One agent row: checkbox (when there is a choice), Herdr's icon, what the setup brings, "Principal" when 2+ are checked.
  /** @this {VolchanHerd} @param {AgentLike} a @param {{ pick: string[], main: string | null, multi: boolean, off?: boolean }} opts @returns {Element} */
  agentRow(a, { pick, main, multi, off }) {
    const th = /** @type {Theme} */ (theme()), { agentIcon, icon } = this.ui, on = pick.includes(a.key), installed = this.agentLists().installed;
    const box = div().size(16).flex_none().flex().items_center().justify_center().rounded(4)
      .when(on && !off, (el) => el.bg(th.accent).child(icon("check", 11, th.accent_foreground ?? th.background)))
      .when(!on || off, (el) => el.border_1().border_color(`${th.foreground}55`));
    const radio = on && pick.length > 1 && !off ? h_flex().id(`vh-main-${a.key}`).flex_none().gap(5).items_center().cursor_pointer()
      .on_click((_e, cx) => { cx.stop_propagation(); this.main = a.key; this.pick = pick; cx.notify(); })
      .child(div().size(12).rounded_full().when(main === a.key, (el) => el.border_4().border_color(th.accent)).when(main !== a.key, (el) => el.border_1().border_color(`${th.foreground}55`)))
      .child(div().text_size(11.5).text_color(main === a.key ? th.foreground : th.dim).child(t("agents.main"))) : null;
    return h_flex().id(`vh-agent-${a.key}`).flex_none().min_h(40).px(8).py(4).gap(10).items_center().rounded(7)
      .when(Boolean(off), (el) => el.opacity(0.45))
      .when(multi && !off, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => this.toggle(a.key, installed, cx)))
      .when(multi, (el) => el.child(box))
      .child(agentIcon(a))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(13).font_semibold().truncate().child(a.name))
        .child(this.ui.sub(off ? t("agents.notInstalled") : t(`agents.brings.${a.key}`)).truncate()))
      .when(Boolean(radio), (el) => el.child(radio));
  },

  // The Agents card: checking, applied, none, one, several, expanded (main window and remote dialog).
  /** @this {VolchanHerd} @param {{ remote?: boolean }} [opts] remote: in the remote machine's dialog @returns {Element} */
  agentsCard({ remote } = {}) {
    const th = /** @type {Theme} */ (theme()), { tile, sub, button, message, mark, card } = this.ui;
    const { installed, missing, others } = this.agentLists(), chosen = this.chosen(), mac = machineWord();
    const headOf = (/** @type {string} */ title, /** @type {string} */ text) => h_flex().gap(10).items_start().mb(4).child(tile("bot", 28, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(title)).child(sub(text)));
    if (this.known === null || (this.agentsChecking && !installed.length && !chosen)) {
      const ghost = () => h_flex().gap(10).items_center().px(8).h(40)
        .child(div().size(16).rounded(4).bg(`${th.foreground}0d`)).child(div().size(22).rounded(5).bg(`${th.foreground}0d`))
        .child(v_flex().gap(6).child(div().w(90).h(8).rounded(4).bg(`${th.foreground}12`)).child(div().w(180).h(6).rounded(3).bg(`${th.foreground}0d`)));
      return card(false).gap(4).child(headOf(remote ? t("remote.title", { machine: this.remote }) : t(`agents.title.${mac}`), remote ? t("remote.checkingHint") : t("agents.checking"))).child(ghost()).child(ghost());
    }
    if (chosen && !this.editing && !remote) {
      const ids = chosen.agents ?? [], known = new Map((this.known ?? []).map((a) => [a.key, a]));
      const gaps = ids.filter((id) => this.defs[id]?.missing?.length);
      return v_flex().flex_none().gap(8).px(12).py(10).rounded(10).border_1().border_color(`${th.foreground}14`)
        .child(h_flex().gap(12).items_center()
          .child(mark(ids.length ? "success" : "none", 16))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().text_size(13).font_semibold().child(t("agents.applied", { n: ids.length, agent: this.agentName(ids[0]) })))
            .child(sub(t("agents.appliedText", { agents: this.agentNames(chosen) }))))
          .child(button("vh-agents-change", t("agents.change"), (cx) => { this.editing = true; cx.notify(); }, { sm: true })))
        .children(gaps.map((id) => h_flex().gap(8).items_center().pl(28)
          .child(this.ui.agentIcon(known.get(id) ?? { icon: `icons/${id}.svg` }, 14))
          .child(sub(t("agents.missingLine", { agent: this.agentName(id), items: this.defs[id].missing.map((k) => t(`missing.${k}`)).join("; ") })).whitespace_normal())))
        .when(this.accountChoice() && ids.includes("claude"), (el) => el.child(h_flex().gap(8).items_center().pl(28)
          .child(this.ui.agentIcon(known.get("claude") ?? { icon: "icons/claude.svg" }, 14))
          .child(sub(this.accountsApplied()).whitespace_normal())));
    }
    if (!installed.length) {
      if (remote) return message(th.ansi3, "warning", t("remote.noneTitle", { machine: this.remote }), t("remote.noneText"));
      return v_flex().flex_none().gap(8)
        .child(message(th.ansi3, "warning", t(`agents.noneTitle.${mac}`), t("agents.noneText")))
        .child(h_flex().justify_end().child(button("vh-agents-again", t("agents.checkAgain"), (cx) => this.checkAgents(cx), { kind: "soft", sm: true, icon: "refresh-cw", busy: this.agentsChecking })));
    }
    const pick = this.picked(installed), main = this.mainOf(pick), multi = installed.length > 1;
    let title = t(multi || this.expanded ? `agents.title.${mac}` : `agents.titleOne.${mac}`), text = this.expanded && multi ? t("agents.pick") : this.foundText(installed);
    if (remote) { title = t("remote.title", { machine: this.remote }); text = t("remote.found", { n: installed.length }); }
    const body = card(true).gap(4).child(headOf(title, text))
      .children(installed.flatMap((a) => [this.agentRow(a, { pick, main, multi }), ...(a.key === "claude" && pick.includes("claude") ? [...(this.accountChoice() ? this.accountRows() : []), ...this.caStepRows()] : [])]))
      .when(this.expanded, (el) => el.child(div().h(1).mx(8).my(4).bg(`${th.foreground}14`))
        .children(missing.map((a) => this.agentRow(a, { pick, main, multi: true, off: true })))
        .when(others > 0, (e2) => e2.child(sub(t("agents.moreKnown", { n: others })).pl(40).pt(2))))
      .when(pick.length > 1, (el) => el.child(sub(t("agents.mainHint")).px(8).pt(2).whitespace_normal()))
      .when(Boolean(this.applyError), (el) => el.child(sub(t("agents.applyFailed", { error: this.applyError }), th.ansi1).px(8).whitespace_normal()));
    if (remote) return body;
    return body.child(h_flex().gap(8).justify_end().items_center().mt(8)
      .child(button("vh-agents-more", this.expanded ? t("agents.hideOthers") : t("agents.showOthers"), (cx) => { this.expanded = !this.expanded; cx.notify(); },
        { kind: "ghost", sm: true, icon: this.expanded ? "chevron-up" : "chevron-down" }))
      .child(button("vh-agents-use", this.useLabel(pick, installed), (cx) => this.applyAgents(pick, main, cx), { kind: "soft", sm: true, busy: this.applying, off: !pick.length, why: t("agents.noneChecked") })));
  },

  /** @this {VolchanHerd} @param {Theme} th @param {Model} m @returns {SectionView} */
  agentsView(th, m) {
    let state = t("st.applied"), tone = th.ansi2;
    /** @type {StateMark | null} */
    let mark = "success";
    if (this.known === null || (this.agentsChecking && !m.installed.length && !m.chosen)) { state = t("agents.checking"); tone = th.dim; mark = "refreshing"; }
    else if (m.noAgent) { state = t("st.noAgent"); tone = th.ansi3; mark = "warning"; }
    else if (m.agentsTodo) { state = t("st.toChoose"); tone = th.accent; mark = null; }
    return { state, tone, mark, body: [this.agentsCard()] };
  },

  /** @this {VolchanHerd} @param {Theme} th @returns {Element} */
  renderRemote(th) {
    const { head, frame, footer, para, button, icon, mono } = this.ui;
    const { installed } = this.agentLists(), checkingNow = this.known === null || (this.agentsChecking && !installed.length);
    let state = t("remote.state", { machine: this.remote }), tone = th.accent;
    /** @type {StateMark | null} */
    let stateMark = null;
    if (checkingNow) { state = t("remote.checking", { machine: this.remote }); tone = th.muted; stateMark = "working"; }
    else if (!installed.length) tone = th.ansi3;
    const machineChip = h_flex().id("vh-machine-chip").flex_none().gap(5).items_center().h(22).px(8).rounded_full().border_1().border_color(`${th.foreground}24`).tooltip(t("remote.chip"))
      .child(icon("server", 11, th.dim)).child(div().font_family(mono).text_size(10.5).text_color(th.muted).child(this.remote));
    const header = head("server", state, tone, [machineChip], stateMark);
    const body = [para(t("remote.intro")), this.agentsCard({ remote: true })];
    const pick = this.picked(installed), main = this.mainOf(pick);
    /** @type {Element[]} */
    let actions;
    if (checkingNow) actions = [button("vh-later", t("remote.later"), (cx) => this.dismiss(cx), {})];
    else if (!installed.length) {
      actions = [button("vh-again", t("agents.checkAgain"), (cx) => this.checkAgents(cx), { kind: "soft", icon: "refresh-cw" }),
        button("vh-primary", t("button.close"), (cx) => this.applyAgents([], null, cx), { kind: "primary" })];
    } else {
      actions = [button("vh-later", t("remote.later"), (cx) => this.dismiss(cx), {}),
        button("vh-primary", this.useLabel(pick, installed), (cx) => this.applyAgents(pick, main, cx), { kind: "primary", busy: this.applying, off: !pick.length, why: t("agents.noneChecked") })];
    }
    return frame(header, body, footer(...actions));
  },

};
