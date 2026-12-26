import { div } from "gpui-kit";
import { v_flex, h_flex, InputState } from "gpui-base";
import { theme, exec, readTextFile, spaces, run, checking, appHome } from "herdr";
import { t } from "./i18n.js";
import { APPLIED_MS } from "./dialog.js";
import { machineWord, failure, setupLock } from "./herd.js";
import { readJson, lastLine } from "./setup.js";
import { claudeAccounts, findAccount, sameAccount, readRules, writeRules, ruleFor, otherWays, homeOf, signIn, signInArgv, norm } from "./claude-accounts.js";

// The Claude part of Volchan's Herd's Rules by folder (rules.js): per machine, its Claude Code accounts (signed in or not, the default one)
// and its rules by folder (lib/claude-accounts.js writes them there with the shell line that applies them), the other
// ways found that pick an account, and "Try a folder". A remote machine is read and written through exec (macOS and
// Linux). An account a new rule uses gets the setup's Claude Code settings (configure.py --claude-on).

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./herd.js").ClaudeAccount} ClaudeAccount */
/** @typedef {import("./main.js").SectionView} SectionView */
/** @typedef {import("./main.js").HeadState} HeadState */
/** @typedef {import("./main.js").NavMark} NavMark */
/** @typedef {import("./claude-accounts.js").AccountRules} AccountRules */
/** @typedef {import("./claude-accounts.js").AccountRule} AccountRule */
/** @typedef {import("./claude-accounts.js").OtherWay} OtherWay */
/** @typedef {import("./claude-accounts.js").RuleHit} RuleHit */
/** @typedef {import("./folders.js").Explorer} Explorer */

/**
 * What the section knows of one machine.
 * @typedef {object} CaMachine
 * @property {ClaudeAccount[] | null} accounts
 * @property {AccountRules | null} cfg
 * @property {string | null} raw the rules file as read (null: none yet, the first save adds the shell line)
 * @property {string | null} home
 * @property {OtherWay[] | null} ways
 * @property {string | null} source the setup's clone there (null: not installed there)
 * @property {boolean} loading
 * @property {string | null} error
 */
/**
 * The section's state.
 * @typedef {object} CaState
 * @property {string | null} machine the machine shown (null: this one)
 * @property {Record<string, CaMachine>} by per machine ("" = this one)
 * @property {{ machine: string | null, busy?: boolean, error?: string | null, forForm?: boolean } | null} creating the new account's name field
 * @property {number} savedAt
 * @property {number} signedAt a sign-in was opened in a terminal
 * @property {string | null} error
 * @property {string | null} note a quiet line after a save (setup not installed there)
 * @property {RuleHit | { bad: true } | null} tryRes
 * @property {number} tryGen
 * @property {string | null} typing the input with the keyboard
 * @property {boolean} [setupBusy] a "Setup settings" switch is being applied
 * @property {string | null} [setupError] what configure.py said when it failed
 */
/** The section's fields on the view. @typedef {{ ca: CaState, caName: InputState }} ClaudeState */

/** @param {string | null | undefined} m @returns {string} */
const keyM = (m) => m ?? "";
/** @param {string} name @returns {string} */
export const slug = (name) => name.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {void} */
  initClaude() {
    this.ca = { machine: null, by: {}, creating: null, savedAt: 0, signedAt: 0, error: null, note: null, tryRes: null, tryGen: 0, typing: null };
    if (checking()) this.ca.by[""] = { accounts: [], cfg: { default: "", rules: [] }, raw: null, home: "/", ways: [], source: null, loading: false, error: null };
    /** @type {(name: string, input: InputState) => InputState} */
    const typed = (name, input) => {
      input.on("focus", () => { this.ca.typing = name; });
      input.on("blur", () => { if (this.ca.typing === name) this.ca.typing = null; });
      input.on("change", (_e, cx) => cx.notify());
      return input;
    };
    this.caName = typed("name", InputState.new({ placeholder: "Acme" }));
    this.caName.on("submit", (_e, cx) => this.caCreate(cx));
  },

  /** @this {VolchanHerd} @returns {CaMachine | null} */
  caShown() { return this.ca.by[keyM(this.ca.machine)] ?? null; },

  // A machine's accounts, rules, other ways and setup, read once (again: Look again).
  /** @this {VolchanHerd} @param {Context} cx @param {string | null} [machine] @param {boolean} [again] @returns {void} */
  loadClaude(cx, machine, again = false) {
    if (machine === undefined) machine = this.ca.machine;
    const k = keyM(machine), cur = this.ca.by[k];
    if (checking() || cur?.loading || (cur && !again)) return;
    this.ca.by[k] = { accounts: null, cfg: null, raw: null, home: null, ways: null, source: null, ...cur, loading: true, error: null };
    cx.notify();
    cx.spawn(async (cx) => {
      const h = await homeOf(machine);
      if (!h) { this.ca.by[k] = { ...this.ca.by[k], loading: false, error: t("ca.remoteNoSh", { machine }) }; cx.notify(); return; }
      const [accounts, rules, ways, setup] = await Promise.all([
        claudeAccounts({ on: machine }).catch(() => /** @type {ClaudeAccount[]} */ ([])),
        readRules({ on: machine }),
        otherWays({ on: machine }).catch(() => /** @type {OtherWay[]} */ ([])),
        machine ? readTextFile(`${h}/.config/herdr-app/setup.json`, { on: machine }).catch(() => /** @type {null} */ (null)) : null]);
      /** @type {{ source?: string } | null} */
      let answers = null;
      try { answers = JSON.parse(setup ?? ""); } catch {}
      this.ca.by[k] = { accounts, cfg: rules.cfg, raw: rules.raw, home: h, ways, source: machine ? answers?.source ?? null : this.local?.clone ?? null, loading: false, error: null };
      if (!machine) this.accounts = accounts;
      this.rlApplyPrefill();
      cx.notify();
      this.caTryNow(cx);
    });
  },

  /** @this {VolchanHerd} @param {string | null} m @returns {string} */
  caMachineName(m) { return m ?? t(`br.thisMachine.${machineWord()}`); },
  // A folder as shown: ~ for its machine's home.
  /** @this {VolchanHerd} @param {string} folder @param {string | null} machine @returns {string} */
  caShow(folder, machine) { const h = this.ca.by[keyM(machine)]?.home; return h && h !== "/" && (folder === h || folder.startsWith(`${h}/`)) ? `~${folder.slice(h.length)}` : folder; },
  /** @this {VolchanHerd} @param {string | null} machine @param {string} dir @returns {ClaudeAccount | null} */
  caAccount(machine, dir) { return findAccount(this.ca.by[keyM(machine)]?.accounts ?? [], dir); },
  // An account's name: its organisation, else the rule's label, else its folder's name.
  /** @this {VolchanHerd} @param {string | null} machine @param {string} dir @param {string | null} [label] @returns {string} */
  caLabel(machine, dir, label = null) {
    const a = this.caAccount(machine, dir);
    if (a) return a.label;
    return label ?? (dir ? dir.split(/[\\/]/).pop() : t("ca.defaultAccount"));
  },
  /** @this {VolchanHerd} @param {string | null} machine @param {string} dir @returns {boolean} known and signed out */
  caOut(machine, dir) { const a = this.caAccount(machine, dir); return Boolean(a && !a.logged) || (!a && this.ca.by[keyM(machine)]?.accounts !== null && Boolean(dir)); },

  // ---------- actions ----------

  // A change to a machine's rules, read again just before (another window may have written them).
  /** @this {VolchanHerd} @param {string | null} machine @param {(cfg: AccountRules) => void} change @param {Context} cx @param {() => void} [done] @returns {void} */
  caSave(machine, change, cx, done) {
    cx.spawn(async (cx) => {
      const k = keyM(machine);
      let ok = false;
      try {
        const { cfg } = await readRules({ on: machine });
        change(cfg);
        await writeRules(cfg, { on: machine });
        const text = JSON.stringify(cfg);
        this.ca.by[k] = { ...this.ca.by[k], cfg, raw: text };
        ok = true;
      } catch {}
      this.ca.error = ok ? null : t("ca.saveFailedText", { machine: this.caMachineName(machine) });
      if (ok) { this.ca.savedAt = Date.now(); done?.(); }
      cx.notify();
      if (ok) this.caTryNow(cx);
      await cx.sleep(APPLIED_MS + 50);
      cx.notify();
    });
  },

  // An account a rule now uses gets the setup's settings when it hasn't them (or was left out): --claude-on here, the
  // remote machine's own configure.py there; without the setup there, a quiet line says so.
  /** @this {VolchanHerd} @param {string | null} machine @param {string} dir @returns {Promise<void>} */
  async caEnsureSetup(machine, dir) {
    const m = this.ca.by[keyM(machine)], path = dir || `${m?.home}/.claude`;
    const settings = await readTextFile(`${path}/settings.json`, { on: machine }).catch(() => /** @type {null} */ (null));
    const off = !machine && (this.local?.answers?.claude_accounts_off ?? []).some((d) => sameAccount(d, path));
    if (settings?.includes("herdr-open-url") && !off) return;
    if (!machine) {
      if (this.local?.role !== "install") return;
      await this.setupRun(["--claude-on", path]).catch(failure);
      this.local = { ...this.local, answers: /** @type {import("./herd.js").SetupAnswers | null} */ (await readJson(`${appHome()}/setup.json`)) };
      return;
    }
    if (!m?.source) { this.ca.note = t("ca.noSetupRemote", { machine }); return; }
    await exec("sh", ["-c", 'python3 "$1/setup/configure.py" --claude-on "$2" --home "$HOME/.config/herdr-app"', "sh", m.source, path], { on: machine, timeout: 600000 }).catch(failure);
  },

  // Sign in: a terminal here; on a remote machine, a tab in one of its spaces (none: the button says to open one).
  /** @this {VolchanHerd} @param {string | null} machine @param {string} dir @returns {void} */
  caSignIn(machine, dir) {
    if (!machine) signIn(dir);
    else {
      const s = spaces().find((x) => x.machine === machine);
      if (!s) return;
      run("tab.new", { space: s.id, argv: signInArgv(dir, false) });
    }
    this.ca.signedAt = Date.now();
  },
  /** @this {VolchanHerd} @param {string | null} machine @returns {boolean} */
  caCanSignIn(machine) { return !machine || spaces().some((x) => x.machine === machine); },

  // Another account: ~/.claude-<name> made on that machine, then its sign-in; picked in the form when made from it.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  caCreate(cx) {
    const c = this.ca.creating, s = slug(this.caName.value());
    if (!c || !s || c.busy) return;
    c.busy = true; c.error = null; cx.notify();
    cx.spawn(async (cx) => {
      const m = this.ca.by[keyM(c.machine)], dir = `${m?.home}/.claude-${s}`;
      const r = await exec("mkdir", ["-p", dir], { on: c.machine, timeout: 20000 }).catch(failure);
      if (r.code !== 0) { c.busy = false; c.error = t("ca.saveFailedText", { machine: this.caMachineName(c.machine) }); cx.notify(); return; }
      /** @type {ClaudeAccount} */
      const account = { dir, path: dir, label: this.caName.value().trim(), org: null, logged: false, expiresAt: null };
      if (m) m.accounts = [...(m.accounts ?? []).filter((a) => !sameAccount(a.dir, dir)), account];
      if (c.forForm && this.rl.form) this.rl.form.dir = dir;
      this.caSignIn(c.machine, dir);
      this.ca.creating = null; this.caName.set_value("");
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  caTryNow(cx) {
    const text = this.brTry.value().trim(), gen = ++this.ca.tryGen, machine = this.ca.machine;
    if (!text || checking()) { this.ca.tryRes = null; cx.notify(); return; }
    cx.spawn(async (cx) => {
      const folder = await this.brExpand(text, machine);
      const cfg = this.ca.by[keyM(machine)]?.cfg;
      if (gen !== this.ca.tryGen || !cfg) return;
      this.ca.tryRes = folder ? ruleFor(cfg, folder) : { bad: true };
      cx.notify();
    });
  },

  // ---------- pieces ----------

  // An account's letter tile (the design's avatar), amber when signed out.
  /** @this {VolchanHerd} @param {string} label @param {number} size @param {boolean} [out] @returns {Element} */
  caLetter(label, size, out = false) {
    const th = /** @type {Theme} */ (theme()), letter = (label.replace(/^\./, "").trim().charAt(0) || "?").toUpperCase();
    return div().size(size).flex_none().flex().items_center().justify_center().rounded(Math.max(4, Math.round(size / 4)))
      .bg(out ? `${th.ansi3}26` : `${th.accent}26`).text_color(out ? th.ansi3 : th.accent).font_bold().text_size(Math.round(size * 0.5)).child(letter);
  },

  // The account picker: signed-in accounts first, the default marked, then "Sign in to another account…" (onPick(null)).
  // none: a first line for "no account of its own" (onPick(undefined), current null then): "" stays the ~/.claude account.
  /** @this {VolchanHerd} @param {string} key @param {string | null} machine @param {string | null} current @param {(dir: string | null | undefined, cx: Context) => void} onPick @param {{ create?: boolean, none?: string | null }} [opts] @returns {Element} */
  caPicker(key, machine, current, onPick, { create = true, none = null } = {}) {
    const th = /** @type {Theme} */ (theme()), { mono } = this.ui, m = this.ca.by[keyM(machine)];
    const list = [...(m?.accounts ?? [])].sort((a, b) => Number(b.logged) - Number(a.logged));
    const rows = list.map((a, i) => h_flex().id(`ca-opt-${key}-${i}`).h(38).px(8).gap(10).items_center().rounded(6).text_size(12).cursor_pointer()
      .when(current !== null && sameAccount(a.dir, current), (el) => el.bg(`${th.accent}1f`)).hover((s) => s.bg(th.hover))
      .on_click((_e, cx) => { this.br.drop = null; onPick(a.dir, cx); cx.notify(); })
      .child(this.caLetter(a.label, 22, !a.logged))
      .child(v_flex().flex_1().min_w(0).child(div().truncate().child(a.label)).child(div().truncate().font_family(mono).text_size(10.5).text_color(th.dim).child(this.caShow(a.path, machine))))
      .when(sameAccount(a.dir, m?.cfg?.default ?? ""), (el) => el.child(this.ui.chip(t("ca.default"), th.muted, `${th.foreground}0d`)))
      .when(!a.logged, (el) => el.child(div().flex_none().text_size(11).text_color(th.ansi3).child(t("accounts.signedOut"))))
      .when(current !== null && sameAccount(a.dir, current), (el) => el.child(this.ui.icon("check", 12, th.accent))));
    const more = create ? [div().h(1).mx(4).my(3).bg(`${th.foreground}14`), h_flex().id(`ca-opt-${key}-new`).h(30).px(8).gap(8).items_center().rounded(6).text_size(12).cursor_pointer()
      .hover((s) => s.bg(th.hover)).on_click((_e, cx) => { this.br.drop = null; onPick(null, cx); cx.notify(); })
      .child(this.ui.icon("plus", 12, th.dim)).child(div().text_color(th.muted).child(t("ca.signInOtherMenu")))] : [];
    const first = none === null ? [] : [h_flex().id(`ca-opt-${key}-none`).h(30).px(8).gap(8).items_center().rounded(6).text_size(12).cursor_pointer()
      .when(current === null, (el) => el.bg(`${th.accent}1f`)).hover((s) => s.bg(th.hover)).on_click((_e, cx) => { this.br.drop = null; onPick(undefined, cx); cx.notify(); })
      .child(div().flex_1().text_color(th.dim).child(none)).when(current === null, (el) => el.child(this.ui.icon("check", 12, th.accent)))];
    return this.brMenu(300).children([...first, ...rows, ...more]);
  },

  /** @this {VolchanHerd} @param {string} key @param {string | null} machine @param {string | null} dir @param {(dir: string | null, cx: Context) => void} onPick @param {{ create?: boolean, w?: number, none?: string | null }} [opts] @returns {Element} */
  caDrop(key, machine, dir, onPick, { create = true, w = 220, none = null } = {}) {
    const th = /** @type {Theme} */ (theme()), unset = dir === null;
    const label = unset ? null : this.caLabel(machine, dir), out = !unset && this.caOut(machine, dir);
    const trigger = this.brTrigger(`ca-${key}`, this.br.drop === `ca-${key}`, unset ? [div().child(none ?? t("ca.chooseAccount"))]
      : [this.caLetter(label, 16, out), div().flex_1().min_w(0).truncate().child(label)], { w, muted: unset });
    return h_flex().gap(8).items_center().child(this.brDrop(`ca-${key}`, trigger, this.caPicker(key, machine, dir, onPick, { create, none })))
      .when(out, (el) => el.child(div().flex_none().text_size(11).text_color(th.ansi3).child(t("accounts.signedOut"))));
  },

  // The new account's name, inline (Accounts card or the form).
  /** @this {VolchanHerd} @returns {Element} */
  caCreator() {
    const th = /** @type {Theme} */ (theme()), { field, button, sub, mono } = this.ui, c = this.ca.creating, s = slug(this.caName.value());
    const h = this.ca.by[keyM(c.machine)]?.home;
    return v_flex().gap(6).p(10).rounded(8).bg(`${th.foreground}0d`).border_1().border_color(`${th.accent}55`)
      .child(h_flex().gap(8).items_center()
        .child(div().text_size(12).text_color(th.muted).child(t("ca.accountName")))
        .child(field("ca-name", this.caName, 160, { mono: false }))
        .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(11).text_color(th.dim).child(s && h ? this.caShow(`${h}/.claude-${s}`, c.machine) : ""))
        .child(button("ca-create-cancel", t("base.cancel"), (cx) => { this.ca.creating = null; cx.notify(); }, { kind: "ghost", sm: true }))
        .child(button("ca-create", t("ca.create"), (cx) => this.caCreate(cx), { kind: "soft", sm: true, busy: Boolean(c.busy), off: !s || !this.caCanSignIn(c.machine),
          why: !s ? t("ca.accountName") : t("ca.signInRemoteOff", { machine: c.machine }) })))
      .when(Boolean(c.error), (el) => el.child(sub(c.error, th.ansi1)));
  },

  // ---------- the section ----------

  /** @this {VolchanHerd} @returns {Element} */
  caAccountsCard() {
    const th = /** @type {Theme} */ (theme()), { card, button, sub, mono, mark } = this.ui, machine = this.ca.machine, m = this.caShown();
    const name = this.caMachineName(machine), canSign = this.caCanSignIn(machine);
    const setupHere = machine === null && this.local?.role === "install" && (this.chosen()?.agents ?? []).includes("claude");
    const rows = (m?.accounts ?? []).map((a, i) => {
      const isDefault = sameAccount(a.dir, m.cfg?.default ?? "");
      return h_flex().id(`ca-acc-${i}`).min_h(40).gap(10).items_center()
        .child(this.caLetter(a.label, 26, !a.logged))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(12.5).font_semibold().truncate().child(a.label))
          .child(div().truncate().font_family(mono).text_size(10.5).text_color(th.dim).child(this.caShow(a.path, machine))))
        .child(a.logged ? h_flex().flex_none().gap(5).items_center().child(mark("success", 12)).child(div().text_size(11.5).text_color(th.muted).child(t("ca.signedIn")))
          : h_flex().flex_none().gap(8).items_center().child(mark("warning", 12)).child(div().text_size(11.5).text_color(th.ansi3).child(t("accounts.signedOut")))
            .child(button(`ca-sign-${i}`, t("ca.signIn"), () => this.caSignIn(machine, a.dir), { kind: "soft", sm: true, off: !canSign, why: t("ca.signInRemoteOff", { machine }) })))
        .when(setupHere, (el) => el.child(this.caSetupSwitch(a, i)))
        .child(h_flex().w(118).flex_none().justify_end().child(isDefault ? this.ui.chip(t("ca.default"), th.muted, `${th.foreground}0d`)
          : button(`ca-default-${i}`, t("ca.makeDefault"), (cx) => this.caSave(machine, (cfg) => { cfg.default = a.dir; }, cx), { kind: "ghost", sm: true })));
    });
    const loading = !m || (m.loading && !m.accounts);
    return card().gap(4)
      .child(this.brCardHead("key-round", t("ca.accountsTitle", { machine: name }), t("ca.accountsText")))
      .when(loading, (el) => el.child(h_flex().gap(6).items_center().py(6).child(mark("refreshing", 12)).child(sub(t("ca.looking", { machine: name })))))
      .when(!loading && Boolean(m?.error), (el) => el.child(sub(m.error, th.ansi3).py(6).whitespace_normal()))
      .when(!loading && !m?.error && !m?.accounts?.length, (el) => el.child(sub(t("ca.noAccount")).py(6)))
      .children(loading ? [] : rows)
      .when(Boolean(this.ca.creating) && !this.ca.creating?.forForm, (el) => el.child(this.caCreator()))
      .when(Boolean(this.ca.setupError), (el) => el.child(sub(t("agents.applyFailed", { error: this.ca.setupError }), th.ansi1).whitespace_normal()))
      .when(Date.now() - this.ca.signedAt < 120000, (el) => el.child(sub(t("ca.signInOpened")).pt(4).whitespace_normal()))
      .child(h_flex().pt(4).gap(6).items_center()
        .child(button("ca-other", t("ca.signInOther"), (cx) => { this.ca.creating = { machine }; this.caName.set_value(""); this.caName.focus(); cx.notify(); },
          { kind: "ghost", sm: true, icon: "plus", off: Boolean(m?.error) || !canSign, why: t("ca.signInRemoteOff", { machine }) }))
        .child(div().flex_1())
        .child(button("ca-again", t("ca.lookAgain"), (cx) => this.loadClaude(cx, machine, true), { kind: "ghost", sm: true, icon: "refresh-cw", busy: Boolean(m?.loading) })));
  },

  // "Setup settings": the setup's additions in this account (configure.py --claude-accounts); on while a rule uses it.
  /** @this {VolchanHerd} @param {ClaudeAccount} a @param {number} i @returns {Element} */
  caSetupSwitch(a, i) {
    const { toggle, sub } = this.ui, rule = setupLock(this.ca.by[""]?.cfg?.rules ?? [], a.dir);
    const on = Boolean(rule) || !(this.local?.answers?.claude_accounts_off ?? []).some((d) => sameAccount(d, a.path));
    return h_flex().id(`ca-setup-${i}`).flex_none().gap(6).items_center()
      .when(Boolean(rule), (el) => el.opacity(0.6).tooltip(t("ca.setupSettingsLocked", { folder: rule ? this.caShow(rule.folder, null) : "" })))
      .child(sub(t("ca.setupSettings")))
      .child(toggle(`ca-setup-t-${i}`, on, (v, cx) => this.caSetSetup(a.path, v, cx), !rule && !this.ca.setupBusy));
  },

  /** @this {VolchanHerd} @param {string} path @param {boolean} on @param {Context} cx @returns {void} */
  caSetSetup(path, on, cx) {
    const c = this.chosen(), off = this.local?.answers?.claude_accounts_off ?? [];
    const keep = (this.accounts ?? []).map((a) => a.path).filter((p) => (sameAccount(p, path) ? on : !off.some((d) => sameAccount(d, p))));
    if (!c?.agents?.length) return;
    this.ca.setupBusy = true; this.ca.setupError = null; cx.notify();
    cx.spawn(async (cx) => {
      const r = await this.setupRun(["--agents", c.agents.join(","), "--main", c.main ?? c.agents[0], "--claude-accounts", keep.join(",")]).catch(failure);
      if (r.code === 0) this.local = { ...this.local, answers: /** @type {import("./herd.js").SetupAnswers | null} */ (await readJson(`${appHome()}/setup.json`)) };
      else this.ca.setupError = lastLine(r);
      this.ca.setupBusy = false; cx.notify();
    });
  },

  // What else picks an account there: its title, and the files it was found in when the title doesn't name them.
  /** @this {VolchanHerd} @param {OtherWay} w @returns {{ title: string, where: string | null, text: string | null }} */
  caWay(w) {
    const where = w.where.join(", "), n = w.folders?.length ?? 0;
    if (w.kind === "direnv" || w.kind === "mise") return { title: t(`ca.way.${w.kind}`, { n }), where, text: null };
    if (w.kind === "hook") return { title: t("ca.way.hook", { file: where }), where: null, text: null };
    if (w.kind === "cca") return { title: t("ca.way.cca"), where, text: null };
    if (w.kind === "swapper") return { title: t("ca.swapperTitle", { tool: w.tool }), where, text: t("ca.swapperText", { tool: w.tool }) };
    if (w.kind === "export") return { title: t("ca.exportTitle", { file: where }), where: null, text: t("ca.exportText") };
    if (w.kind === "alias") return { title: t("ca.aliasesFound", { names: w.tool, file: where }), where: null, text: null };
    return { title: t("ca.way.tool", { tool: w.tool }), where, text: null };
  },

  // Above the rules: each other way found there, with "Copy its folders into the rules" when its folders can be read.
  /** @this {VolchanHerd} @returns {Element | null} */
  caInPlaceCard() {
    const th = /** @type {Theme} */ (theme()), { card, sub, button, icon, mono } = this.ui, machine = this.ca.machine, m = this.caShown(), ways = m?.ways ?? [];
    if (!ways.length) return null;
    const rules = m?.cfg?.rules ?? [], def = this.caLabel(machine, m?.cfg?.default ?? "");
    return card().gap(6)
      .child(this.brCardHead("info", t("ca.inPlace"), t("ca.inPlaceText", { machine: this.caMachineName(machine) })))
      .children(ways.map((w, i) => {
        const { title, where, text } = this.caWay(w), folders = w.folders ?? [], warn = w.kind === "swapper" || w.kind === "export";
        const copied = folders.every((f) => rules.some((r) => norm(r.folder) === norm(f.folder)));
        return h_flex().id(`ca-way-${i}`).gap(8).items_start().py(2)
          .child(div().pt(2).child(icon("info", 12, warn ? th.ansi3 : th.dim)))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().text_size(12).whitespace_normal().child(title))
            .when(Boolean(where), (el) => el.child(div().truncate().font_family(mono).text_size(10.5).text_color(th.dim).child(where)))
            .when(Boolean(text), (el) => el.child(sub(text).whitespace_normal()))
            .when(w.shellOnly, (el) => el.child(sub(t("ca.shellOnlyText", { account: def }), th.ansi3).whitespace_normal())))
          .when(folders.length > 0 && !copied && !warn, (el) => el.child(button(`ca-way-copy-${i}`, t("ca.copyWay", { n: folders.length }), (cx) => this.caSave(machine, (cfg) => {
            cfg.rules = [...cfg.rules.filter((r) => !folders.some((f) => norm(f.folder) === norm(r.folder))), ...folders.map((f) => ({ folder: f.folder, dir: f.dir, label: this.caLabel(machine, f.dir) }))];
          }, cx), { kind: "soft", sm: true })));
      }));
  },

  /** @this {VolchanHerd} @returns {number} local rules whose account is signed out */
  caOutCount() { const m = this.ca?.by[""]; return (m?.cfg?.rules ?? []).filter((r) => this.caOut(null, r.dir)).length; },

  /** @this {VolchanHerd} @returns {NavMark | null} */
  caMark() { return this.caOutCount() ? { state: "warning" } : null; },
};
