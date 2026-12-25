import { div } from "gpui-kit";
import { v_flex, h_flex, InputState } from "gpui-base";
import { theme, exec, readTextFile, machines, spaces, run, props, checking, appHome, window } from "herdr";
import { t } from "./i18n.js";
import { APPLIED_MS } from "./dialog.js";
import { machineWord, failure } from "./herd.js";
import { readJson } from "./setup.js";
import { claudeAccounts, findAccount, sameAccount, readRules, writeRules, ruleFor, realFolder, otherWays, homeOf, signIn, signInArgv, norm, depth, within, absolute } from "./claude-accounts.js";

// Volchan's Herd's Claude accounts section: per machine, its Claude Code accounts (signed in or not, the default one)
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
/** The add / edit form; key: the edited rule's folder (norm), null for a new one; dir: the account picked (null: none). @typedef {{ machine: string | null, dir: string | null, key: string | null, space: string | null, error: string | null, busy?: boolean, fx?: Explorer | null }} CaForm */
/** The Agents step's rules (S1): on (null: not chosen yet), the account of each folder row, the other folders' one, keep or copy another way, one account's Yes, the folder explorer open under row fxRow. @typedef {{ on: boolean | null, rows: number, dirs: (string | null)[], other: string | null, way: "keep" | "import", yes: boolean, fx?: Explorer | null, fxRow?: number }} CaStep */
/**
 * The section's state.
 * @typedef {object} CaState
 * @property {string | null} machine the machine shown (null: this one)
 * @property {Record<string, CaMachine>} by per machine ("" = this one)
 * @property {CaForm | null} form
 * @property {{ machine: string | null, busy?: boolean, error?: string | null, forForm?: boolean } | null} creating the new account's name field
 * @property {number} savedAt
 * @property {number} signedAt a sign-in was opened in a terminal
 * @property {string | null} error
 * @property {string | null} note a quiet line after a save (setup not installed there)
 * @property {string | null} removing the rule asking for confirmation (norm folder)
 * @property {RuleHit | { bad: true } | null} tryRes
 * @property {number} tryGen
 * @property {string | null} typing the input with the keyboard
 * @property {CaStep} step
 * @property {{ folder: string, machine: string | null, space: string | null } | null} prefill from a space's menu, applied once the rules are read
 */
/** The section's fields on the view. @typedef {{ ca: CaState, caFolder: InputState, caTry: InputState, caName: InputState, caRows: InputState[], caNewName: InputState, caNewDir: InputState, caNewFolder: InputState }} ClaudeState */

const MAX_ROWS = 3;
/** @param {string | null | undefined} m @returns {string} */
const keyM = (m) => m ?? "";
/** @param {string} name @returns {string} */
export const slug = (name) => name.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {void} */
  initClaude() {
    const pre = props()?.prefill;
    this.ca = { machine: null, by: {}, form: null, creating: null, savedAt: 0, signedAt: 0, error: null, note: null, removing: null, tryRes: null, tryGen: 0, typing: null,
      step: { on: null, rows: 1, dirs: [null, null, null], other: null, way: "keep", yes: false },
      prefill: props()?.page === "claude" && pre?.folder ? { folder: pre.folder, machine: pre.machine ?? null, space: pre.space ?? null } : null };
    if (this.ca.prefill) this.ca.machine = this.ca.prefill.machine;
    if (checking()) this.ca.by[""] = { accounts: [], cfg: { default: "", rules: [] }, raw: null, home: "/", ways: [], source: null, loading: false, error: null };
    /** @type {(name: string, input: InputState) => InputState} */
    const typed = (name, input) => {
      input.on("focus", () => { this.ca.typing = name; });
      input.on("blur", () => { if (this.ca.typing === name) this.ca.typing = null; });
      input.on("change", (_e, cx) => cx.notify());
      return input;
    };
    this.caFolder = typed("folder", InputState.new({ placeholder: "~/code" }));
    this.caTry = typed("try", InputState.new({ placeholder: "~/code" }));
    this.caName = typed("name", InputState.new({ placeholder: "Acme" }));
    this.caRows = [0, 1, 2].map((i) => typed(`row${i}`, InputState.new({ placeholder: "~/code" })));
    this.caNewName = typed("newName", InputState.new({ placeholder: "Acme" }));
    this.caNewDir = typed("newDir", InputState.new({ placeholder: "~/.claude-acme" }));
    this.caNewFolder = typed("newFolder", InputState.new({ placeholder: "~/code/acme" }));
    this.caFolder.on("submit", (_e, cx) => this.caSubmit(cx));
    this.caTry.on("change", (_e, cx) => this.caTryNow(cx));
    this.caName.on("submit", (_e, cx) => this.caCreate(cx));
    this.caNewName.on("change", (_e, cx) => { const s = slug(this.caNewName.value()); this.caNewDir.set_value(s ? `~/.claude-${s}` : ""); cx.notify(); });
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
      this.caApplyPrefill();
      cx.notify();
      this.caTryNow(cx);
    });
  },

  // From a space's menu: the rule of that exact folder opens for editing, else a new one prefilled.
  /** @this {VolchanHerd} @returns {void} */
  caApplyPrefill() {
    const p = this.ca.prefill, m = p && this.ca.by[keyM(p.machine)];
    if (!p || !m?.cfg) return;
    this.ca.prefill = null;
    const same = m.cfg.rules.find((r) => norm(r.folder) === norm(p.folder));
    this.caOpenForm(same ? { folder: same.folder, dir: same.dir } : { folder: p.folder, dir: null }, p.machine, same ? norm(same.folder) : null, same ? null : p.space);
  },

  /** @this {VolchanHerd} @param {string | null} m @returns {string} */
  caMachineName(m) { return m ?? t(`br.thisMachine.${machineWord()}`); },
  /** @this {VolchanHerd} @returns {(string | null)[]} this machine, then the others */
  caMachines() { return [null, ...new Set((machines() ?? []).map((m) => m.name).filter(Boolean))]; },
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
      if (c.forForm && this.ca.form) this.ca.form.dir = dir;
      this.caSignIn(c.machine, dir);
      this.ca.creating = null; this.caName.set_value("");
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {{ folder: string, dir: string | null }} rule @param {string | null} machine @param {string | null} key @param {string | null} [space] @returns {void} */
  caOpenForm(rule, machine, key, space = null) {
    this.ca.form = { machine, dir: rule.dir, key, space, error: null };
    this.ca.machine = machine;
    this.caFolder.set_value(rule.folder ? this.caShow(rule.folder, machine) : "");
    this.br.drop = null; this.ca.removing = null; this.ca.creating = null;
  },

  // Browse…: the folder explorer under the form's field, on the rule's machine (again: folds it).
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  caBrowse(cx) {
    const f = this.ca.form;
    f.fx = f.fx ? null : this.fxOpen(f.machine, this.caFolder.value(), cx);
    if (!f.fx) this.keys.focus();
    cx.notify();
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  caSubmit(cx) {
    const f = this.ca.form;
    if (!f || f.dir === null || !this.caFolder.value().trim() || f.busy) return;
    f.busy = true; cx.notify();
    cx.spawn(async (cx) => {
      const typed = await this.brExpand(this.caFolder.value(), f.machine);
      const folder = typed && await realFolder(typed, { on: f.machine });
      f.busy = false;
      if (!folder) { f.error = t("ca.badFolder", { machine: this.caMachineName(f.machine) }); cx.notify(); return; }
      const label = this.caLabel(f.machine, f.dir), dir = f.dir;
      this.caSave(f.machine, (cfg) => {
        cfg.rules = cfg.rules.filter((r) => norm(r.folder) !== norm(folder) && norm(r.folder) !== f.key);
        cfg.rules.push({ folder, dir, label });
      }, cx, () => { this.ca.form = null; cx.spawn(() => this.caEnsureSetup(f.machine, dir)); });
    });
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  caTryNow(cx) {
    const text = this.caTry.value().trim(), gen = ++this.ca.tryGen, machine = this.ca.machine;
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
  /** @this {VolchanHerd} @param {string} key @param {string | null} machine @param {string | null} current @param {(dir: string | null, cx: Context) => void} onPick @param {{ create?: boolean }} [opts] @returns {Element} */
  caPicker(key, machine, current, onPick, { create = true } = {}) {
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
    return this.brMenu(300).children([...rows, ...more]);
  },

  /** @this {VolchanHerd} @param {string} key @param {string | null} machine @param {string | null} dir @param {(dir: string | null, cx: Context) => void} onPick @param {{ create?: boolean, w?: number }} [opts] @returns {Element} */
  caDrop(key, machine, dir, onPick, { create = true, w = 220 } = {}) {
    const th = /** @type {Theme} */ (theme());
    const label = dir === null ? null : this.caLabel(machine, dir), out = dir !== null && this.caOut(machine, dir);
    const trigger = this.brTrigger(`ca-${key}`, this.br.drop === `ca-${key}`, dir === null ? [div().child(t("ca.chooseAccount"))]
      : [this.caLetter(label, 16, out), div().flex_1().min_w(0).truncate().child(label)], { w, muted: dir === null });
    return h_flex().gap(8).items_center().child(this.brDrop(`ca-${key}`, trigger, this.caPicker(key, machine, dir, onPick, { create })))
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
  caMachineBar() {
    const th = /** @type {Theme} */ (theme()), { segmented, icon, mono } = this.ui;
    const items = this.caMachines().map((m) => {
      const n = this.ca.by[keyM(m)]?.cfg?.rules.length;
      return /** @type {[string, Element]} */ ([keyM(m), h_flex().gap(6).items_center().child(icon(m ? "server" : "laptop", 12, th.dim)).child(m ?? t(`ca.thisMachine.${machineWord()}`))
        .when(n !== undefined, (el) => el.child(div().font_family(mono).text_size(10.5).text_color(th.dim).child(String(n))))]);
    });
    return h_flex().flex_none().gap(10).items_center().flex_wrap()
      .child(segmented("ca-machine", items, keyM(this.ca.machine), (v, cx) => { this.ca.machine = v || null; this.ca.tryRes = null; this.loadClaude(cx, this.ca.machine); this.caTryNow(cx); }))
      .when(items.length > 1, (el) => el.child(div().text_size(11).text_color(th.dim).child(t("ca.perMachine"))));
  },

  /** @this {VolchanHerd} @returns {Element} */
  caAccountsCard() {
    const th = /** @type {Theme} */ (theme()), { card, button, sub, mono, mark } = this.ui, machine = this.ca.machine, m = this.caShown();
    const name = this.caMachineName(machine), canSign = this.caCanSignIn(machine);
    const rows = (m?.accounts ?? []).map((a, i) => {
      const isDefault = sameAccount(a.dir, m.cfg?.default ?? "");
      return h_flex().id(`ca-acc-${i}`).min_h(40).gap(10).items_center()
        .child(this.caLetter(a.label, 26, !a.logged))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(12.5).font_semibold().truncate().child(a.label))
          .child(div().truncate().font_family(mono).text_size(10.5).text_color(th.dim).child(this.caShow(a.path, machine))))
        .child(a.logged ? h_flex().flex_none().gap(5).items_center().child(mark("success", 12)).child(div().text_size(11.5).text_color(th.muted).child(t("ca.signedIn")))
          : h_flex().flex_none().gap(8).items_center().child(mark("warning", 12)).child(div().text_size(11.5).text_color(th.ansi3).child(t("accounts.signedOut")))
            .child(button(`ca-sign-${i}`, t("ca.signIn"), () => this.caSignIn(machine, a.dir), { kind: "soft", sm: true, off: !canSign, why: t("ca.signInRemoteOff", { machine }) })))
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
      .when(Date.now() - this.ca.signedAt < 120000, (el) => el.child(sub(t("ca.signInOpened")).pt(4).whitespace_normal()))
      .child(h_flex().pt(4).gap(6).items_center()
        .child(button("ca-other", t("ca.signInOther"), (cx) => { this.ca.creating = { machine }; this.caName.set_value(""); this.caName.focus(); cx.notify(); },
          { kind: "ghost", sm: true, icon: "plus", off: Boolean(m?.error) || !canSign, why: t("ca.signInRemoteOff", { machine }) }))
        .child(div().flex_1())
        .child(button("ca-again", t("ca.lookAgain"), (cx) => this.loadClaude(cx, machine, true), { kind: "ghost", sm: true, icon: "refresh-cw", busy: Boolean(m?.loading) })));
  },

  // What else picks an account there, in one quiet line each.
  /** @this {VolchanHerd} @param {OtherWay} w @returns {string} */
  caWayLine(w) {
    const where = w.where.join(", ");
    if (w.kind === "swapper") return t("ca.swapperTitle", { tool: w.tool });
    if (w.kind === "export") return t("ca.exportTitle", { file: where });
    if (w.kind === "alias") return t("ca.alsoFound", { what: t("ca.aliasWhat", { names: w.tool, file: where }) });
    if (w.kind === "cca") return t("ca.way.cca");
    return t("ca.wayLine", { tool: w.kind === "hook" ? t("ca.hookName") : w.tool, where });
  },

  /** @this {VolchanHerd} @param {AccountRule} r @param {number} i @returns {Element[]} the row, and the card of a signed-out account */
  caRuleRow(r, i) {
    const th = /** @type {Theme} */ (theme()), { iconButton, mono, button, icon } = this.ui, machine = this.ca.machine, key = norm(r.folder);
    const label = this.caLabel(machine, r.dir, r.label), out = this.caOut(machine, r.dir), shown = this.caShow(r.folder, machine), asking = this.ca.removing === key;
    const actions = asking
      ? h_flex().flex_none().gap(4).items_center()
        .child(button(`ca-remove-go-${i}`, t("ca.remove"), (cx) => this.caSave(machine, (cfg) => { cfg.rules = cfg.rules.filter((x) => norm(x.folder) !== key); }, cx, () => { this.ca.removing = null; }), { kind: "danger", sm: true }))
        .child(iconButton(`ca-remove-no-${i}`, "x", t("base.cancel"), (cx) => { this.ca.removing = null; cx.notify(); }, 24))
      : h_flex().w(52).flex_none().gap(2).justify_end()
        .child(iconButton(`ca-edit-${i}`, icon("pencil", 12, th.dim), t("ca.edit"), (cx) => { this.caOpenForm(r, machine, key); cx.notify(); }, 24))
        .child(iconButton(`ca-remove-${i}`, icon("trash", 12, th.dim), t("ca.remove"), (cx) => { this.ca.removing = key; cx.notify(); }, 24));
    const row = h_flex().id(`ca-rule-${i}`).min_h(40).gap(10).items_center()
      .child(div().id(`ca-rule-folder-${i}`).flex_1().min_w(0).truncate().font_family(mono).text_size(12).tooltip(r.folder).child(shown))
      .child(h_flex().w(220).flex_none().gap(6).items_center().child(this.caLetter(label, 18, out)).child(div().min_w(0).truncate().text_size(12).child(label))
        .when(out, (el) => el.child(div().flex_none().text_size(11).text_color(th.ansi3).child(t("accounts.signedOut")))))
      .child(actions);
    if (!out) return [row];
    return [row, this.ui.message(th.ansi3, "warning", t("ca.outTitle", { account: label, machine: this.caMachineName(machine) }), t("ca.outText", { folder: shown }),
      { extra: [h_flex().child(button(`ca-out-sign-${i}`, t("ca.signIn"), () => this.caSignIn(machine, r.dir), { kind: "soft", sm: true, off: !this.caCanSignIn(machine), why: t("ca.signInRemoteOff", { machine }) }))] }).mb(4)];
  },

  /** @this {VolchanHerd} @param {boolean} dim under the form @returns {Element} */
  caRulesCard(dim) {
    const th = /** @type {Theme} */ (theme()), { card, label, button, sub, icon } = this.ui, m = this.caShown(), rules = m?.cfg?.rules ?? [], name = this.caMachineName(this.ca.machine);
    const sorted = [...rules].sort((a, b) => norm(a.folder).localeCompare(norm(b.folder)));
    const ways = dim ? [] : m?.ways ?? [];
    const dimRow = (/** @type {AccountRule} */ r) => {
      const name = this.caLabel(this.ca.machine, r.dir, r.label);
      return h_flex().min_h(30).gap(10).items_center()
        .child(div().flex_1().min_w(0).truncate().font_family(this.ui.mono).text_size(12).child(this.caShow(r.folder, this.ca.machine)))
        .child(h_flex().w(220).flex_none().gap(6).items_center().child(this.caLetter(name, 18)).child(div().truncate().text_size(12).child(name)));
    };
    return card().gap(4).when(dim, (el) => el.opacity(0.6))
      .child(this.brCardHead("folder", t("ca.rulesTitle"), dim ? t("ca.rules", { n: rules.length }) : t("ca.rulesText", { machine: name })))
      .when(rules.length > 0, (el) => el.child(h_flex().min_h(24).gap(10).items_center()
        .child(div().flex_1().child(label(t("ca.col.folder")))).child(div().w(220).flex_none().child(label(t("ca.col.account")))).child(div().w(52).flex_none()))
        .children(sorted.flatMap((r, i) => (dim ? [dimRow(r)] : this.caRuleRow(r, i)))))
      .when(!rules.length && Boolean(m?.cfg), (el) => el.child(sub(t("ca.rulesEmpty")).py(6)))
      .children(ways.map((w, i) => h_flex().id(`ca-way-${i}`).gap(6).items_start().pt(2)
        .child(div().pt(2).child(icon("info", 12, w.kind === "swapper" || w.kind === "export" ? th.ansi3 : th.dim)))
        .child(div().flex_1().min_w(0).text_size(11.5).line_height("16px").text_color(th.muted).whitespace_normal().child(this.caWayLine(w)))))
      .when(!dim, (el) => el.child(div().mt(4).child(button("ca-add", t("ca.add"), (cx) => { this.caOpenForm({ folder: "", dir: null }, this.ca.machine, null); cx.notify(); },
        { kind: "ghost", sm: true, icon: "plus", off: !m?.cfg || Boolean(m?.error), why: m?.error ?? t("state.checking") }))));
  },

  // The add / edit form (A2): folder, its machine, the account; what the folder gets today.
  /** @this {VolchanHerd} @returns {Element} */
  caFormCard() {
    const th = /** @type {Theme} */ (theme()), { card, label, field, segmented, button, sub, icon } = this.ui, f = this.ca.form, mac = machineWord();
    const m = this.ca.by[keyM(f.machine)], text = this.caFolder.value().trim(), name = this.caMachineName(f.machine);
    const h = m?.home, local = text === "~" || text.startsWith("~/") ? (h ? h + text.slice(1) : null) : text;
    /** @type {string | null} */
    let hint = null;
    if (local && absolute(local) && m?.cfg) {
      const others = m.cfg.rules.filter((r) => norm(r.folder) !== f.key);
      const same = others.find((r) => norm(r.folder) === norm(local));
      const parent = others.filter((r) => within(local, r.folder) && norm(r.folder) !== norm(local)).sort((a, b) => depth(b.folder) - depth(a.folder))[0];
      if (same) hint = t("ca.hintSame");
      else if (parent) hint = t("ca.hintParent", { account: this.caLabel(f.machine, parent.dir, parent.label), folder: this.caShow(parent.folder, f.machine) });
      else hint = t("ca.hintNone", { account: this.caLabel(f.machine, m.cfg.default), machine: name });
    }
    const machineItems = this.caMachines().map((x) => /** @type {[string, Element]} */ ([keyM(x), h_flex().gap(6).items_center().child(icon(x ? "server" : "laptop", 12, th.dim)).child(x ?? t(`ca.thisMachine.${mac}`))]));
    /** @param {string} title @param {(Element | null)[]} children */
    const fieldOf = (title, ...children) => v_flex().gap(6).child(label(title)).children(children.filter(Boolean));
    const missing = !text ? t("br.noFolder") : f.dir === null ? t("ca.chooseAccount") : null;
    const firstSave = m?.raw === null && !f.key;
    return card(true).gap(14)
      .child(this.brCardHead("plus", f.key ? t("ca.formEdit") : t("ca.formNew"), f.space ? t("ca.formFrom", { space: f.space }) : t("ca.rulesText", { machine: name })))
      .child(fieldOf(t("ca.fieldFolder"),
        h_flex().gap(8).child(field("ca-folder", this.caFolder, 200, { bad: Boolean(f.error) }).flex_1())
          .child(button("ca-browse", t("br.browse"), (cx) => this.caBrowse(cx), { kind: "soft", icon: f.fx ? "chevron-down" : "folder-open" })),
        f.fx ? this.fxView(f.fx, "ca-fx", (path, _home, cx) => { this.caFolder.set_value(this.caShow(norm(path), f.machine)); f.error = null; f.fx = null; this.keys.focus(); cx.notify(); },
          (cx) => { f.fx = null; this.keys.focus(); cx.notify(); }) : null,
        f.error ? sub(f.error, th.ansi1) : h_flex().gap(5).items_center().child(icon("check", 11, th.ansi2)).child(div().text_size(11).text_color(th.dim).child(t("br.subfolders")))))
      .child(fieldOf(t("ca.fieldMachine"), h_flex().child(segmented("ca-form-machine", machineItems, keyM(f.machine), (v, cx) => {
        f.machine = v || null; f.dir = null; f.error = null; this.ca.machine = f.machine; this.loadClaude(cx, f.machine);
        if (f.fx) f.fx = this.fxOpen(f.machine, this.caFolder.value(), cx);
      }))))
      .when(Boolean(hint), (el) => el.child(h_flex().gap(6).items_center().child(icon("info", 12, th.dim)).child(div().min_w(0).text_size(11.5).text_color(th.muted).whitespace_normal().child(hint))))
      .child(fieldOf(t("ca.fieldAccount"), this.caDrop("form", f.machine, f.dir, (dir, cx) => {
        if (dir === null) { this.ca.creating = { machine: f.machine, forForm: true }; this.caName.set_value(""); this.caName.focus(); } else f.dir = dir;
        cx.notify();
      }, { w: 260 })))
      .when(Boolean(this.ca.creating?.forForm), (el) => el.child(this.caCreator()))
      .when(firstSave, (el) => el.child(sub(t("ca.shellHook", { file: f.machine || window()?.platform !== "windows" ? "~/.zshenv, ~/.bashrc" : "Microsoft.PowerShell_profile.ps1" })).whitespace_normal()))
      .child(h_flex().gap(8).justify_end()
        .child(button("ca-form-cancel", t("base.cancel"), (cx) => { this.ca.form = null; this.ca.creating = null; this.br.drop = null; cx.notify(); }, { kind: "ghost" }))
        .child(button("ca-form-save", f.key ? t("ca.saveEdit") : t("ca.save"), (cx) => this.caSubmit(cx), { kind: "primary", busy: Boolean(f.busy), off: Boolean(missing), why: missing })));
  },

  /** @this {VolchanHerd} @returns {Element} */
  caTryCard() {
    const th = /** @type {Theme} */ (theme()), { card, field, sub, icon, mark } = this.ui, res = this.ca.tryRes, machine = this.ca.machine;
    /** @type {Element | null} */
    let result = null;
    let why = sub(t("br.tryEmpty"));
    if (res && "bad" in res) why = sub(t("ca.badFolder", { machine: this.caMachineName(machine) }), th.ansi1);
    else if (res) {
      const hit = /** @type {RuleHit} */ (res), label = this.caLabel(machine, hit.dir, hit.rule?.label);
      result = h_flex().gap(6).items_center().text_size(12).child(mark("success", 13)).child(this.caLetter(label, 18, this.caOut(machine, hit.dir))).child(label);
      const line = hit.level === "rule" ? t("ca.tryRule", { folder: this.caShow(hit.rule.folder, machine) }) : t("ca.tryDefault", { machine: this.caMachineName(machine) });
      why = h_flex().gap(6).items_center().child(icon("corner-down-right", 12, th.dim)).child(div().min_w(0).text_size(11.5).text_color(th.muted).whitespace_normal().child(line));
    }
    return card().gap(4)
      .child(this.brCardHead("flask-conical", t("ca.tryTitle"), t("ca.tryText")))
      .child(h_flex().gap(8).items_center().child(field("ca-try", this.caTry, 260)).child(div().flex_1()).when(Boolean(result), (el) => el.child(result)))
      .child(div().pt(4).child(why));
  },

  /** @this {VolchanHerd} @returns {number} local rules whose account is signed out */
  caOutCount() { const m = this.ca?.by[""]; return (m?.cfg?.rules ?? []).filter((r) => this.caOut(null, r.dir)).length; },

  // The header's line: the form's purpose, the signed-out rules, else the summary.
  /** @this {VolchanHerd} @param {Theme} th @returns {HeadState} */
  caState(th) {
    const f = this.ca.form, m = this.caShown();
    if (f && !f.key && f.space) return { state: t("ca.stateNew", { space: f.space, machine: this.caMachineName(f.machine) }), tone: th.accent };
    if (f) return { state: f.key ? t("ca.formEdit") : t("ca.formNew"), tone: th.accent };
    if (!m?.cfg) return { state: t("state.checking"), tone: th.dim, mark: "refreshing" };
    const out = m.cfg.rules.filter((r) => this.caOut(this.ca.machine, r.dir)).length;
    if (out) return { state: t("ca.stateOut", { n: out }), tone: th.ansi3, mark: "warning" };
    return { state: this.caSummary(this.ca.machine), tone: th.accent };
  },

  /** @this {VolchanHerd} @param {string | null} [machine] @returns {string | null} Overview's line (this machine's) */
  caSummary(machine = null) {
    const cfg = this.ca?.by[keyM(machine)]?.cfg;
    if (!cfg) return null;
    return t("ca.stateSummary", { account: this.caLabel(machine, cfg.default), rules: cfg.rules.length ? t("ca.rules", { n: cfg.rules.length }) : t("ca.rulesNone") });
  },

  /** @this {VolchanHerd} @returns {NavMark | null} */
  caMark() { return this.caOutCount() ? { state: "warning" } : null; },

  /** @this {VolchanHerd} @param {Theme} th @returns {SectionView} */
  claudeView(th) {
    const { icon, mark, sub } = this.ui, f = this.ca.form;
    const note = h_flex().flex_none().gap(6).items_start().child(div().pt(2).child(icon("info", 12, th.dim)))
      .child(div().flex_1().min_w(0).text_size(11.5).line_height("16px").text_color(th.dim).whitespace_normal().child(t("ca.note")));
    const error = this.ca.error ? this.ui.message(th.ansi1, "failed", t("ca.saveFailed"), this.ca.error) : null;
    const quiet = this.ca.note ? sub(this.ca.note).whitespace_normal() : null;
    const body = f ? [error, this.caFormCard(), this.caRulesCard(true)] : [this.caMachineBar(), note, error, quiet, this.caAccountsCard(), this.caRulesCard(false), this.caTryCard()];
    const applied = Date.now() - this.ca.savedAt < APPLIED_MS
      ? h_flex().gap(6).items_center().child(mark("success", 13)).child(div().text_size(11.5).text_color(th.ansi2).child(t("st.applied"))) : null;
    return { ...this.caState(th), body, actions: [applied] };
  },

  // ---------- the Agents step (S1, S1b, S1c) ----------

  // Several accounts here: what picks one by folder already, and whether to add rules (1 to 3 folders, the others').
  // One account: a quiet question; Yes makes ~/.claude-<name> and signs it in. Written by "Use these agents".
  /** @this {VolchanHerd} @returns {{ ways: OtherWay[], byFolder: OtherWay | null, swapper: OtherWay | null, cca: OtherWay | null, exported: OtherWay | null, aliases: OtherWay | null }} */
  caFound() {
    const ways = this.ca.by[""]?.ways ?? [], kind = (/** @type {string} */ k) => ways.find((w) => w.kind === k) ?? null;
    return { ways, byFolder: ways.find((w) => ["direnv", "mise", "hook", "tool"].includes(w.kind)) ?? null, swapper: kind("swapper"), cca: kind("cca"), exported: kind("export"), aliases: kind("alias") };
  },

  /** @this {VolchanHerd} @returns {boolean} the switch is on (copying another way's folders turns it on) */
  caStepOn() {
    const s = this.ca.step, f = this.caFound();
    if (f.byFolder || f.cca) return s.way === "import";
    return s.on ?? false;
  },

  /** @this {VolchanHerd} @returns {Element[]} under Claude Code's row */
  caStepRows() {
    if (this.remote || this.local?.role !== "install" || !this.accounts) return [];
    const n = this.accounts.length, cfg = this.ca.by[""]?.cfg;
    if (n === 1) return [this.caOneAccount()];
    if (n < 2 || !cfg) return [];
    const th = /** @type {Theme} */ (theme()), { toggle, sub, message, button, icon } = this.ui, s = this.ca.step, f = this.caFound();
    const box = v_flex().flex_none().gap(8).ml(42).mr(8).mt(4).p(12).rounded(10).bg(`${th.foreground}0d`).border_1().border_color(`${th.foreground}24`);
    if (cfg.rules.length) {
      return [box.child(h_flex().gap(8).items_center().child(icon("folder", 13, th.dim))
        .child(div().flex_1().min_w(0).text_size(12).text_color(th.muted).whitespace_normal().child(t("ca.rulesAlready", { rules: t("ca.rules", { n: cfg.rules.length }) })))
        .child(button("ca-step-page", t("nav.claude"), (cx) => this.openSection("claude", cx), { kind: "ghost", sm: true, icon: "chevron-right" })))];
    }
    /** @type {Element[]} */
    const parts = [];
    if (f.exported) parts.push(message(th.ansi3, "warning", t("ca.exportTitle", { file: f.exported.where.join(", ") }), t("ca.exportText")));
    if (f.byFolder || f.cca) parts.push(this.caWayCard(f.byFolder ?? f.cca));
    else {
      if (f.swapper) parts.push(message(th.ansi3, "warning", t("ca.swapperTitle", { tool: f.swapper.tool }), t("ca.swapperText", { tool: f.swapper.tool })));
      if (f.aliases) parts.push(h_flex().gap(6).items_start().child(div().pt(2).child(icon("info", 12, th.dim))).child(sub(t("ca.aliasesFound", { names: f.aliases.tool, file: f.aliases.where.join(", ") })).flex_1().min_w(0).whitespace_normal()));
      const on = this.caStepOn(), def = this.caLabel(null, cfg.default);
      const text = f.swapper && !on ? t("ca.swapperOff", { tool: f.swapper.tool }) : f.aliases ? t("ca.aliasesText") : on ? t("ca.byFolderText", { n: this.accounts.length }) : t("ca.byFolderOff", { n: this.accounts.length, account: def });
      parts.push(h_flex().id("ca-step-switch").gap(10).items_center()
        .child(v_flex().flex_1().min_w(0).child(div().text_size(12.5).font_semibold().child(t("ca.byFolder"))).child(sub(text).whitespace_normal()))
        .child(toggle("ca-step-toggle", on, (v, cx) => { s.on = v; cx.notify(); })));
    }
    if (this.caStepOn()) parts.push(...this.caStepEditor());
    else if (!f.byFolder && !f.cca) parts.push(h_flex().gap(6).items_center().child(icon("info", 12, th.dim)).child(sub(t("ca.offNothing")).whitespace_normal()));
    if (f.aliases && (f.byFolder || f.cca)) parts.push(sub(t("ca.alsoFound", { what: t("ca.aliasWhat", { names: f.aliases.tool, file: f.aliases.where.join(", ") }) })).whitespace_normal());
    return [box.children(parts)];
  },

  // Another way found (S1b): what it does, keep it (default) or copy its folders; the amber card when it acts only in a shell.
  /** @this {VolchanHerd} @param {OtherWay} w @returns {Element} */
  caWayCard(w) {
    const th = /** @type {Theme} */ (theme()), { sub, message, icon, mono } = this.ui, s = this.ca.step, n = w.folders?.length ?? 0, def = this.caLabel(null, this.ca.by[""]?.cfg?.default ?? "");
    let title = t("ca.way.tool", { tool: w.tool });
    if (w.kind === "direnv" || w.kind === "mise") title = t(`ca.way.${w.kind}`, { n });
    else if (w.kind === "hook") title = t("ca.way.hook", { file: w.where.join(", ") });
    else if (w.kind === "cca") title = t("ca.way.cca");
    const radio = (/** @type {"keep" | "import"} */ v, /** @type {string} */ label, /** @type {string} */ text, off = false) => h_flex().id(`ca-way-${v}`).gap(10).items_start().py(4)
      .when(off, (el) => el.opacity(0.45).tooltip(t("ca.moveModOff")))
      .when(!off, (el) => el.cursor_pointer().on_click((_e, cx) => { s.way = v; if (v === "import") this.caPrefillRows(w); cx.notify(); }))
      .child(div().mt(2).size(12).rounded_full().when(s.way === v, (el) => el.border_4().border_color(th.accent)).when(s.way !== v, (el) => el.border_1().border_color(`${th.foreground}55`)))
      .child(v_flex().flex_1().min_w(0).child(div().text_size(12.5).child(label)).child(sub(text).whitespace_normal()));
    return v_flex().gap(8)
      .child(h_flex().gap(8).items_start().child(div().pt(1).child(icon("info", 14, th.accent)))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(12.5).font_semibold().child(title))
          .child(sub(w.kind === "cca" ? t("ca.ccaText", { where: w.where.join(", ") }) : t("ca.wayFoundText", { files: w.where.join(", ") })).whitespace_normal())))
      .children((w.folders ?? []).slice(0, 4).map((r, i) => h_flex().id(`ca-way-folder-${i}`).gap(8).items_center().pl(22)
        .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(11.5).child(this.caShow(r.folder, null)))
        .child(icon("corner-down-right", 11, th.dim)).child(this.caLetter(this.caLabel(null, r.dir), 16)).child(div().text_size(11.5).child(this.caLabel(null, r.dir)))))
      .when(w.shellOnly, (el) => el.child(message(th.ansi3, "warning", t("ca.shellOnlyTitle", { tool: w.kind === "hook" ? t("ca.hookName") : w.tool }), t("ca.shellOnlyText", { account: def }))))
      .child(radio("keep", w.kind === "cca" ? t("ca.keepMod") : t("ca.keep", { tool: w.kind === "hook" ? t("ca.hookName") : w.tool }), t("ca.keepText")))
      .when(w.kind === "cca", (el) => el.child(radio("import", t("ca.moveMod"), t("ca.moveModOff"), true)))
      .when(w.kind !== "cca" && n > 0, (el) => el.child(radio("import", t("ca.import"), t("ca.importText"))));
  },

  /** @this {VolchanHerd} @param {OtherWay} w @returns {void} */
  caPrefillRows(w) {
    const rows = (w.folders ?? []).slice(0, MAX_ROWS), s = this.ca.step;
    rows.forEach((r, i) => { this.caRows[i].set_value(this.caShow(r.folder, null)); s.dirs[i] = r.dir; });
    s.rows = Math.max(1, rows.length);
    if (w.fallback !== undefined && w.fallback !== null) s.other = w.fallback;
  },

  // The rows: folder (Browse) → account, at most 3; then the other folders' account.
  /** @this {VolchanHerd} @returns {Element[]} */
  caStepEditor() {
    const th = /** @type {Theme} */ (theme()), { field, button, iconButton, sub, icon } = this.ui, s = this.ca.step, def = this.ca.by[""]?.cfg?.default ?? "";
    const rows = [...Array(s.rows).keys()].flatMap((i) => { const open = Boolean(s.fx) && s.fxRow === i; return [h_flex().id(`ca-step-row-${i}`).gap(8).items_center()
      .child(field(`ca-row-${i}`, this.caRows[i], 170))
      .child(iconButton(`ca-row-browse-${i}`, icon(open ? "chevron-down" : "folder-open", 13, open ? th.accent : th.dim), t("br.browse"), (cx) => {
        s.fx = open ? null : this.fxOpen(null, this.caRows[i].value(), cx); s.fxRow = i;
        if (open) this.keys.focus();
        cx.notify();
      }))
      .child(icon("arrow-right", 12, th.dim))
      .child(this.caDrop(`row${i}`, null, s.dirs[i], (dir, cx) => { s.dirs[i] = dir; cx.notify(); }, { create: false, w: 190 }))
      .child(div().flex_1())
      .child(iconButton(`ca-row-x-${i}`, "x", t("ca.removeRow"), (cx) => {
        for (let j = i; j < MAX_ROWS - 1; j++) { this.caRows[j].set_value(this.caRows[j + 1].value()); s.dirs[j] = s.dirs[j + 1]; }
        this.caRows[MAX_ROWS - 1].set_value(""); s.dirs[MAX_ROWS - 1] = null; s.rows = Math.max(1, s.rows - 1); s.fx = null; cx.notify();
      }, 24)),
      open ? this.fxView(s.fx, `ca-row-fx-${i}`, (path, _home, cx) => { this.caRows[i].set_value(this.caShow(norm(path), null)); s.fx = null; this.keys.focus(); cx.notify(); },
        (cx) => { s.fx = null; this.keys.focus(); cx.notify(); }) : null]; });
    return [...rows,
      s.rows < MAX_ROWS ? h_flex().child(button("ca-step-more", t("ca.addFolder"), (cx) => { s.rows += 1; cx.notify(); }, { kind: "ghost", sm: true, icon: "plus" })) : null,
      div().h(1).bg(`${th.foreground}14`),
      h_flex().gap(8).items_center().child(div().w(170 + 8 + 26).text_size(12).text_color(th.muted).child(t("ca.everyOther")))
        .child(icon("arrow-right", 12, th.dim)).child(this.caDrop("other", null, s.other ?? def, (dir, cx) => { s.other = dir; cx.notify(); }, { create: false, w: 190 })),
      h_flex().gap(6).items_center().child(icon("info", 12, th.dim)).child(sub(t("ca.appliedAtStart")).whitespace_normal())].filter(Boolean);
  },

  // One account (S1c): "Another Claude account for some folders?"; Yes: name → config folder → the folder, and its sign-in.
  /** @this {VolchanHerd} @returns {Element} */
  caOneAccount() {
    const th = /** @type {Theme} */ (theme()), { field, button, sub, segmented, label } = this.ui, s = this.ca.step;
    const box = v_flex().flex_none().gap(8).ml(42).mr(8).mt(4).p(12).rounded(10).bg(`${th.foreground}0d`).border_1().border_color(`${th.foreground}24`)
      .child(h_flex().gap(10).items_center().child(div().flex_1().text_size(12.5).text_color(th.muted).child(t("ca.oneQuestion")))
        .child(segmented("ca-one", [["no", t("ca.no")], ["yes", t("ca.yes")]], s.yes ? "yes" : "no", (v, cx) => { s.yes = v === "yes"; cx.notify(); })));
    if (!s.yes) return box;
    const line = (/** @type {string} */ title, /** @type {Element} */ el) => h_flex().gap(10).items_center().child(div().w(130).flex_none().child(label(title))).child(el);
    const dir = this.caNewDirPath(), known = dir && findAccount(this.accounts, dir);
    return box
      .child(line(t("ca.accountName"), field("ca-new-name", this.caNewName, 200, { mono: false })))
      .child(line(t("ca.configFolder"), field("ca-new-dir", this.caNewDir, 200)))
      .child(line(t("ca.forFolder"), field("ca-new-folder", this.caNewFolder, 200)))
      .child(h_flex().gap(8).items_center()
        .child(button("ca-new-sign", t("ca.signInThis"), (cx) => this.caSignInNew(cx), { kind: "soft", sm: true, icon: "key-round", off: !dir, why: t("ca.accountName") }))
        .when(Boolean(known?.logged), (el) => el.child(this.ui.mark("success", 12)).child(sub(t("ca.signedIn")))))
      .when(Boolean(dir) && !known?.logged, (el) => el.child(sub(t("ca.newSignedOut"), th.ansi3).whitespace_normal()));
  },

  /** @this {VolchanHerd} @returns {string | null} the new account's folder, ~ expanded */
  caNewDirPath() {
    const v = this.caNewDir.value().trim(), h = this.ca.by[""]?.home ?? null;
    const d = v === "~" || v.startsWith("~/") ? (h ? h + v.slice(1) : null) : v;
    return d && absolute(d) ? norm(d) : null;
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  caSignInNew(cx) {
    const dir = this.caNewDirPath();
    if (!dir) return;
    cx.spawn(async (cx) => {
      await exec("mkdir", ["-p", dir], { timeout: 20000 }).catch(failure);
      if (!findAccount(this.accounts, dir)) this.accounts = [...this.accounts, { dir, path: dir, label: this.caNewName.value().trim() || dir.split(/[\\/]/).pop(), org: null, logged: false, expiresAt: null }];
      const m = this.ca.by[""];
      if (m) m.accounts = this.accounts;
      this.caSignIn(null, dir);
      cx.notify();
    });
  },

  // "Use these agents": the rows (or Yes's folder) written as this machine's rules; null, or what went wrong.
  /** @this {VolchanHerd} @returns {Promise<string | null>} */
  async caWriteStep() {
    if (this.remote || this.local?.role !== "install" || !this.accounts) return null;
    const s = this.ca.step, cfg = this.ca.by[""]?.cfg;
    /** @type {{ text: string, dir: string, label?: string }[]} */
    const wanted = [];
    if (this.accounts.length === 1 && s.yes) {
      const dir = this.caNewDirPath();
      if (dir && this.caNewFolder.value().trim()) {
        await exec("mkdir", ["-p", dir], { timeout: 20000 }).catch(failure);
        wanted.push({ text: this.caNewFolder.value(), dir, label: this.caNewName.value().trim() || undefined });
      }
    } else if (this.accounts.length > 1 && !cfg?.rules.length && this.caStepOn()) {
      for (let i = 0; i < s.rows; i++) if (this.caRows[i].value().trim() && s.dirs[i] !== null) wanted.push({ text: this.caRows[i].value(), dir: s.dirs[i] });
    }
    const other = this.accounts.length > 1 && this.caStepOn() ? s.other : null;
    if (!wanted.length && other === null) return null;
    /** @type {AccountRule[]} */
    const rules = [];
    for (const w of wanted) {
      const typed = await this.brExpand(w.text, null), folder = typed && await realFolder(typed);
      if (!folder) return t("ca.badFolder", { machine: this.caMachineName(null) });
      rules.push({ folder, dir: w.dir, label: w.label ?? this.caLabel(null, w.dir) });
    }
    try {
      const { cfg: now } = await readRules();
      now.rules = [...now.rules.filter((r) => !rules.some((x) => norm(x.folder) === norm(r.folder))), ...rules];
      if (other !== null) now.default = other;
      await writeRules(now);
      this.ca.by[""] = { ...this.ca.by[""], cfg: now, raw: JSON.stringify(now) };
    } catch (e) { return t("ca.saveFailedText", { machine: this.caMachineName(null) }) + ` (${String(/** @type {Error} */ (e)?.message ?? e)})`; }
    return null;
  },
};
