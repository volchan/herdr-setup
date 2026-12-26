import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, appHome, shared, setShared } from "herdr";
import { t } from "./i18n.js";
import { readJson, lastLine } from "./setup.js";
import { machineWord, claudeLine } from "./herd.js";

// Volchan's Herd's agents: the ones this machine uses and its main one.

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
  /** @this {VolchanHerd} @returns {AgentChoice | null} the agents chosen for this machine */
  chosen() {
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

  /** @this {VolchanHerd} @param {string[]} ids @param {string | null} main @param {Context} cx @returns {void} */
  applyAgents(ids, main, cx) {
    if (this.applying) return;
    this.applying = true; this.applyError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      /** @type {string | null} */
      let error = null;
      let answers = this.local.answers;
      if (this.local.role === "install") {
        try {
          const r = await this.setupRun(["--agents", ids.join(","), "--main", main]);
          if (r.code !== 0) error = lastLine(r);
        } catch (e) { error = String(/** @type {Error} */ (e)?.message ?? e); }
        if (!error) answers = /** @type {import("./herd.js").SetupAnswers | null} */ (await readJson(`${appHome()}/setup.json`));
      }
      if (!error) setShared("herd.agents", { agents: ids, main });
      this.applying = false; this.applyError = error;
      if (!error) { this.local = { ...this.local, answers }; this.editing = false; this.pick = null; this.main = null; this.expanded = false; }
      cx.notify();
    });
  },

  // Every chosen mod in one run (one download pass, one backup), started detached with a progress file
  // (.setup-run.json): installing reloads mods and can reload the window, the file says where it is.
  // The agents checked on the setup page, not recorded yet: the install button records them with the mods.
  /** @this {VolchanHerd} @returns {string[]} configure.py's arguments for them */
  unsavedAgents() {
    if (this.chosen() || this.local?.role !== "install") return [];
    const { installed } = this.agentLists(), pick = this.picked(installed);
    return pick.length ? ["--agents", pick.join(","), "--main", this.mainOf(pick)] : [];
  },

  // The chosen agents in words, the main one marked when there are several.
  /** @this {VolchanHerd} @param {AgentChoice | null} c @returns {string} */
  agentNames(c) {
    const ids = c?.agents ?? [];
    return ids.map((id) => (id === c.main && ids.length > 1 ? t("agents.mainSuffix", { agent: this.agentName(id) }) : this.agentName(id))).join(", ");
  },

  // One agent row: checkbox (when there is a choice), Herdr's icon, what the setup brings.
  /** @this {VolchanHerd} @param {AgentLike} a @param {{ pick: string[], multi: boolean, off?: boolean }} opts @returns {Element} */
  agentRow(a, { pick, multi, off }) {
    const th = /** @type {Theme} */ (theme()), { agentIcon, icon } = this.ui, on = pick.includes(a.key), installed = this.agentLists().installed;
    const box = div().size(16).flex_none().flex().items_center().justify_center().rounded(4)
      .when(on && !off, (el) => el.bg(th.accent).child(icon("check", 11, th.accent_foreground ?? th.background)))
      .when(!on || off, (el) => el.border_1().border_color(`${th.foreground}55`));
    return h_flex().id(`vh-agent-${a.key}`).flex_none().min_h(40).px(8).py(4).gap(10).items_center().rounded(7)
      .when(Boolean(off), (el) => el.opacity(0.45))
      .when(multi && !off, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => this.toggle(a.key, installed, cx)))
      .when(multi, (el) => el.child(box))
      .child(agentIcon(a))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(13).font_semibold().truncate().child(a.name))
        .child(this.ui.sub(off ? t("agents.notInstalled") : t(`agents.brings.${a.key}`)).truncate()));
  },

  // Under Claude Code: one line on its accounts here and one action; the Claude accounts section has the rest.
  /** @this {VolchanHerd} @param {number} indent @returns {Element | null} */
  claudeRow(indent) {
    const here = this.ca?.by[""], line = claudeLine({ accounts: this.accounts ?? [], cfg: here?.cfg ?? null, ways: here?.ways ?? [] });
    if (!line) return null;
    const th = /** @type {Theme} */ (theme()), { sub, button, mark } = this.ui, name = line.dir === undefined ? "" : this.caLabel(null, line.dir);
    /** @type {Record<string, () => string>} */
    const texts = {
      out: () => t("ca.stateOut", { n: line.n }),
      way: () => t("agents.claudeWay", { tool: line.hook ? t("ca.hookName") : line.tool, n: line.n }),
      one: () => t("agents.claudeOne", { account: name }),
      none: () => t("agents.claudeNoRule", { account: name }),
      rules: () => t("agents.claudeLine", { n: line.n, account: name, rules: t("ca.rules", { n: line.rules }) }),
    };
    let action = button("vh-claude-manage", t("agents.manage"), (cx) => this.openSection("claude", cx), { kind: "soft", sm: true });
    if (line.kind === "out") action = button("vh-claude-sign", t("ca.signIn"), () => this.caSignIn(null, line.dir), { kind: "soft", sm: true });
    else if (line.kind === "none") action = button("vh-claude-give", t("agents.giveFolder"), (cx) => { this.openSection("claude", cx); this.caOpenForm({ folder: "", dir: null }, null, null); cx.notify(); }, { kind: "soft", sm: true });
    return h_flex().id("vh-claude-line").flex_none().min_h(30).pl(indent).pr(8).gap(8).items_center()
      .when(line.kind === "out", (el) => el.child(mark("warning", 12)))
      .child(sub(texts[line.kind](), line.kind === "out" ? th.ansi3 : undefined).flex_1().min_w(0).truncate())
      .child(action);
  },

  // With 2+ agents checked: the one for actions that take a single agent (resolving a mod conflict…).
  /** @this {VolchanHerd} @param {string[]} pick @param {string | null} main @param {KnownAgent[]} installed @returns {Element} */
  mainPicker(pick, main, installed) {
    const th = /** @type {Theme} */ (theme()), { sub, icon, agentIcon } = this.ui, byKey = new Map(installed.map((a) => [a.key, a]));
    const trigger = this.brTrigger("vh-main", this.br.drop === "main", [agentIcon(byKey.get(main) ?? { icon: `icons/${main}.svg` }, 16), div().child(this.agentName(main))]);
    const list = this.brMenu(220).children(pick.map((id) => h_flex().id(`vh-main-${id}`).h(30).px(8).gap(8).items_center().rounded(6).text_size(12).cursor_pointer()
      .hover((st) => st.bg(th.hover)).on_click((_e, cx) => { this.br.drop = null; this.main = id; this.pick = pick; cx.notify(); })
      .child(agentIcon(byKey.get(id) ?? { icon: `icons/${id}.svg` }, 16)).child(div().flex_1().child(this.agentName(id)))
      .when(id === main, (el) => el.child(icon("check", 12, th.accent)))));
    return h_flex().id("vh-main-line").flex_none().gap(8).items_center().px(8).pt(6).child(sub(t("agents.mainPick"))).child(this.brDrop("main", trigger, list));
  },

  // The Agents card: checking, applied, none, one, several, expanded.
  /** @this {VolchanHerd} @returns {Element} */
  agentsCard() {
    const th = /** @type {Theme} */ (theme()), { tile, sub, button, message, mark, card } = this.ui;
    const { installed, missing, others } = this.agentLists(), chosen = this.chosen(), mac = machineWord();
    const headOf = (/** @type {string} */ title, /** @type {string} */ text) => h_flex().gap(10).items_start().mb(4).child(tile("bot", 28, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(title)).child(sub(text)));
    if (this.known === null || (this.agentsChecking && !installed.length && !chosen)) {
      const ghost = () => h_flex().gap(10).items_center().px(8).h(40)
        .child(div().size(16).rounded(4).bg(`${th.foreground}0d`)).child(div().size(22).rounded(5).bg(`${th.foreground}0d`))
        .child(v_flex().gap(6).child(div().w(90).h(8).rounded(4).bg(`${th.foreground}12`)).child(div().w(180).h(6).rounded(3).bg(`${th.foreground}0d`)));
      return card(false).gap(4).child(headOf(t(`agents.title.${mac}`), t("agents.checking"))).child(ghost()).child(ghost());
    }
    if (chosen && !this.editing) {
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
        .children([ids.includes("claude") ? this.claudeRow(28) : null].filter(Boolean));
    }
    if (!installed.length) {
      return v_flex().flex_none().gap(8)
        .child(message(th.ansi3, "warning", t(`agents.noneTitle.${mac}`), t("agents.noneText")))
        .child(h_flex().justify_end().child(button("vh-agents-again", t("agents.checkAgain"), (cx) => this.checkAgents(cx), { kind: "soft", sm: true, icon: "refresh-cw", busy: this.agentsChecking })));
    }
    const pick = this.picked(installed), main = this.mainOf(pick), multi = installed.length > 1, was = this.chosen();
    const changed = !was || [...pick].sort().join() !== [...(was.agents ?? [])].sort().join() || (pick.length > 1 && main !== was.main);
    const title = t(multi || this.expanded ? `agents.title.${mac}` : `agents.titleOne.${mac}`), text = this.expanded && multi ? t("agents.pick") : this.foundText(installed);
    const body = card(true).gap(4).child(headOf(title, text))
      .children(installed.flatMap((a) => [this.agentRow(a, { pick, multi }), a.key === "claude" && pick.includes("claude") ? this.claudeRow(42) : null].filter(Boolean)))
      .when(this.expanded, (el) => el.child(div().h(1).mx(8).my(4).bg(`${th.foreground}14`))
        .children(missing.map((a) => this.agentRow(a, { pick, multi: true, off: true })))
        .when(others > 0, (e2) => e2.child(sub(t("agents.moreKnown", { n: others })).pl(40).pt(2))))
      .when(pick.length > 1, (el) => el.child(this.mainPicker(pick, main, installed)))
      .when(Boolean(this.applyError), (el) => el.child(sub(t("agents.applyFailed", { error: this.applyError }), th.ansi1).px(8).whitespace_normal()));
    return body.child(h_flex().gap(8).justify_end().items_center().mt(8)
      .child(button("vh-agents-more", this.expanded ? t("agents.hideOthers") : t("agents.showOthers"), (cx) => { this.expanded = !this.expanded; cx.notify(); },
        { kind: "ghost", sm: true, icon: this.expanded ? "chevron-up" : "chevron-down" }))
      .child(div().flex_1())
      .when(this.editing && !changed, (el) => el.child(button("vh-agents-cancel", t("base.cancel"), (cx) => { this.editing = false; cx.notify(); }, { kind: "ghost", sm: true })))
      .when(changed || this.applying, (el) => el.child(button("vh-agents-apply", t("agents.apply"), (cx) => this.applyAgents(pick, main, cx), { kind: "primary", sm: true, busy: this.applying, off: !pick.length, why: t("agents.noneChecked") }))));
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

};
