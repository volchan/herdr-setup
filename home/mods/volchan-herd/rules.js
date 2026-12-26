import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, props, window } from "herdr";
import { t } from "./i18n.js";
import { APPLIED_MS } from "./dialog.js";
import { machineWord } from "./herd.js";
import { keyOf, norm } from "./browsers.js";
import { realFolder } from "./claude-accounts.js";

// Volchan's Herd's Rules by folder section: per machine, the browser and the Claude Code account each folder gets, in
// one table. Storage stays where each part is read: browser rules in this machine's ~/.local/state/herdr/browsers.json
// (a `machine` field: links open on the machine that shows Herdr), Claude rules in each machine's claude-accounts.json
// (browsers.js and claude.js read and write them); the table joins them by folder for the machine shown.

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./main.js").SectionView} SectionView */
/** @typedef {import("./main.js").HeadState} HeadState */
/** @typedef {import("./browsers.js").BrowserRule} BrowserRule */
/** @typedef {import("./browsers.js").BrowserChoice} BrowserChoice */
/** @typedef {import("./browsers.js").LinkKind} LinkKind */
/** @typedef {import("./browsers.js").TryResult} TryResult */
/** @typedef {import("./claude-accounts.js").AccountRule} AccountRule */
/** @typedef {import("./claude-accounts.js").RuleHit} RuleHit */

/** One folder of the table: its browser rules on that machine (one per kind of link), its Claude rule. @typedef {{ key: string, folder: string, browsers: BrowserRule[], claude: AccountRule | null }} FolderRow */
/**
 * The form: one folder, both cells. browser null: the default (no browser rule); dir "": the default account (no
 * Claude rule). brKey: the browser rule it edits; key: the edited folder (norm), null for a new one.
 * @typedef {{ machine: string | null, browser: BrowserChoice | null, kind: LinkKind, brKey: string | null, dir: string, key: string | null, space: string | null, error: string | null, busy?: boolean, fx?: import("./folders.js").Explorer | null }} RulesForm
 */
/** @typedef {{ form: RulesForm | null, removing: string | null, prefill: { folder: string, machine: string | null, space: string | null } | null }} RlState */
/** The section's fields on the view. @typedef {{ rl: RlState }} RulesState */

const ORDER = ["all", "claude", "plannotator", "ports"];
/** @param {string | null | undefined} m @returns {string} */
const keyM = (m) => m ?? "";

/**
 * The table's rows for one machine: its browser rules and its Claude rules, joined by folder, sorted.
 * @param {BrowserRule[]} browsers all the browser rules (each names its machine; none: this one)
 * @param {AccountRule[]} claude that machine's Claude rules (empty when Claude Code isn't there)
 * @param {string | null} machine
 * @returns {FolderRow[]}
 */
export function joinRules(browsers, claude, machine) {
  /** @type {Map<string, FolderRow>} */
  const by = new Map();
  const row = (/** @type {string} */ folder) => {
    const k = norm(folder);
    if (!by.has(k)) by.set(k, { key: k, folder, browsers: [], claude: null });
    return by.get(k);
  };
  for (const r of browsers) if ((r.machine ?? null) === machine) row(r.folder).browsers.push(r);
  for (const r of claude) row(r.folder).claude = r;
  return [...by.values()].sort((a, b) => a.key.localeCompare(b.key))
    .map((x) => ({ ...x, browsers: x.browsers.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)) }));
}

/** The folders whose rule wins in "Try a folder" (browser, account). @param {TryResult | null} br @param {RuleHit | { bad: true } | null} ca @returns {Set<string>} */
export function tryWinners(br, ca) {
  const out = new Set();
  if (br?.level === "rule" && br.rule) out.add(norm(br.rule.folder));
  if (ca && !("bad" in ca) && ca.level === "rule" && ca.rule) out.add(norm(ca.rule.folder));
  return out;
}

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {void} */
  initRules() {
    const p = props(), pre = p?.prefill;
    this.rl = { form: null, removing: null, prefill: ["rules", "browsers", "claude"].includes(p?.page) && pre?.folder ? { folder: pre.folder, machine: pre.machine ?? null, space: pre.space ?? null } : null };
    if (this.rl.prefill) this.ca.machine = this.br.tryMachine = this.rl.prefill.machine;
    this.br.tryKind = "all";
  },

  /** @this {VolchanHerd} @param {string | null} m @returns {boolean} the Claude part shows for that machine */
  rlClaude(m) { return this.claudeMachines().includes(m); },
  /** @this {VolchanHerd} @returns {(string | null)[]} this machine, then the others */
  rlMachines() { return [...new Set([...this.brMachines(), this.ca.machine])]; },
  // A folder as shown: ~ for its machine's home.
  /** @this {VolchanHerd} @param {string} folder @param {string | null} m @returns {string} */
  rlShow(folder, m) { const s = this.caShow(folder, m); return s !== folder ? s : this.brShow(folder, m); },
  /** @this {VolchanHerd} @param {string | null} m @returns {FolderRow[]} */
  rlRows(m) { return joinRules(this.br.cfg?.rules ?? [], this.rlClaude(m) ? this.ca.by[keyM(m)]?.cfg?.rules ?? [] : [], m); },

  /** @this {VolchanHerd} @param {string | null} m @param {Context} cx @returns {void} */
  rlShowMachine(m, cx) {
    this.ca.machine = this.br.tryMachine = m; this.ca.tryRes = null; this.br.tryRes = null; this.rl.removing = null;
    this.loadClaude(cx, m);
    this.rlTryNow(cx);
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  rlTryNow(cx) { this.br.tryMachine = this.ca.machine; this.brTryNow(cx); this.caTryNow(cx); },

  // From a space's menu, once both parts are read: that folder's row opens for editing, else a new one prefilled.
  /** @this {VolchanHerd} @returns {void} */
  rlApplyPrefill() {
    const p = this.rl?.prefill;
    if (!p || !this.br.cfg || (this.rlClaude(p.machine) && !this.ca.by[keyM(p.machine)]?.cfg)) return;
    this.rl.prefill = null;
    const typed = p.folder.startsWith("~") ? null : norm(p.folder);
    const row = this.rlRows(p.machine).find((r) => r.key === typed) ?? null;
    this.rlOpenForm(row, p.machine, p.folder, row ? null : p.space);
  },

  /** @this {VolchanHerd} @param {FolderRow | null} row @param {string | null} machine @param {string} [folder] @param {string | null} [space] @returns {void} */
  rlOpenForm(row, machine, folder = "", space = null) {
    const b = row?.browsers[0] ?? null;
    this.rl.form = { machine, browser: b ? { browser: b.browser, profile: b.profile ?? null } : null, kind: b?.kind ?? "all", brKey: b ? keyOf(b) : null,
      dir: row?.claude?.dir ?? "", key: row?.key ?? null, space, error: null };
    this.ca.machine = this.br.tryMachine = machine;
    this.brFolder.set_value(row ? this.rlShow(row.folder, machine) : folder ? this.rlShow(folder, machine) : "");
    this.br.drop = null; this.rl.removing = null; this.ca.creating = null;
  },

  // Browse…: the folder explorer under the form's field, on the folder's machine (again: folds it).
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  rlBrowse(cx) {
    const f = this.rl.form;
    f.fx = f.fx ? null : this.fxOpen(f.machine, this.brFolder.value(), cx);
    if (!f.fx) this.keys.focus();
    cx.notify();
  },

  /** @this {VolchanHerd} @returns {string | null} why Save is off */
  rlMissing() {
    const f = this.rl.form;
    if (!this.brFolder.value().trim()) return t("br.noFolder");
    return f.key || f.browser || (this.rlClaude(f.machine) && f.dir) ? null : t("rules.pickOne");
  },

  // Save: the browser part in browsers.json, the Claude part in the machine's rules; a cell set back to "default" drops its rule.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  rlSubmit(cx) {
    const f = this.rl.form;
    if (!f || f.busy || this.rlMissing()) return;
    const claude = this.rlClaude(f.machine);
    f.busy = true; cx.notify();
    cx.spawn(async (cx) => {
      const typed = await this.brExpand(this.brFolder.value(), f.machine);
      const real = typed ? await realFolder(typed, { on: f.machine }).catch(() => /** @type {null} */ (null)) : null;
      const folder = claude && f.dir ? real : real ?? typed;
      f.busy = false;
      if (!folder) { f.error = typed ? t("ca.badFolder", { machine: this.caMachineName(f.machine) }) : t("br.badFolder"); cx.notify(); return; }
      const done = () => { this.rl.form = null; };
      const b = f.browser ? this.brFind(f.browser.browser) : null;
      /** @type {BrowserRule | null} */
      const rule = f.browser ? { folder, machine: f.machine, kind: f.kind, browser: f.browser.browser, profile: f.browser.profile ?? null, name: b?.name ?? null } : null;
      const moved = f.key && f.key !== norm(folder);
      if (rule || f.brKey || moved) this.brSave((cfg) => {
        cfg.rules = cfg.rules.filter((r) => keyOf(r) !== f.brKey && (!rule || keyOf(r) !== keyOf(rule)));
        if (moved) for (const r of cfg.rules) if ((r.machine ?? null) === f.machine && norm(r.folder) === f.key) r.folder = folder;
        if (rule) cfg.rules.push(rule);
      }, cx, done);
      const had = Boolean(f.key) && (this.ca.by[keyM(f.machine)]?.cfg?.rules ?? []).some((r) => norm(r.folder) === f.key);
      if (claude && (f.dir || had)) {
        const dir = f.dir;
        this.caSave(f.machine, (cfg) => {
          cfg.rules = cfg.rules.filter((r) => norm(r.folder) !== norm(folder) && norm(r.folder) !== f.key);
          if (dir) cfg.rules.push({ folder, dir, label: this.caLabel(f.machine, dir) });
        }, cx, () => { done(); if (dir) cx.spawn(() => this.caEnsureSetup(f.machine, dir)); });
      }
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {FolderRow} row @param {string | null} m @param {Context} cx @returns {void} */
  rlRemove(row, m, cx) {
    if (row.browsers.length) this.brSave((cfg) => { cfg.rules = cfg.rules.filter((r) => !((r.machine ?? null) === m && norm(r.folder) === row.key)); }, cx);
    if (row.claude) this.caSave(m, (cfg) => { cfg.rules = cfg.rules.filter((r) => norm(r.folder) !== row.key); }, cx);
    this.rl.removing = null;
  },

  // ---------- the section ----------

  /** @this {VolchanHerd} @returns {Element} */
  rlMachineBar() {
    const th = /** @type {Theme} */ (theme()), { segmented, icon } = this.ui;
    const items = this.rlMachines().map((m) => /** @type {[string, Element]} */ ([keyM(m), h_flex().gap(6).items_center().child(icon(m ? "server" : "laptop", 12, th.dim)).child(m ?? t(`ca.thisMachine.${machineWord()}`))]));
    return h_flex().flex_none().child(segmented("rl-machine", items, keyM(this.ca.machine), (v, cx) => this.rlShowMachine(v || null, cx)));
  },

  // "Default on this machine": the browser (links open on the machine that shows Herdr: this one only) and the account.
  /** @this {VolchanHerd} @param {string | null} m @returns {Element | null} */
  rlDefaultCard(m) {
    const th = /** @type {Theme} */ (theme()), { sec, list, row, icon, iconButton } = this.ui, rows = [];
    if (!m) {
      const cfg = this.br.cfg, cur = cfg?.default ?? /** @type {BrowserChoice} */ ({ browser: "system" }), open = this.br.drop === "default";
      const trigger = this.brTrigger("br-default", open, [this.brChoiceIcon(cur, 16), div().child(this.brLabel(cur))]);
      rows.push(row("rl-def-browser", { lead: icon("globe", 14, th.dim), title: t("rules.colBrowser"), controls: [
        iconButton("br-detect", icon("refresh-cw", 12, th.dim), this.br.detecting ? t("br.detecting") : t("br.detectAgain"), (cx) => this.loadBrowsers(cx, true), 24),
        this.brDrop("default", trigger, this.brPicker("default", cur, (c, cx) => this.brSave((x) => { x.default = c.browser === "system" ? null : { ...c, name: this.brFind(c.browser)?.name ?? null }; }, cx)))] }));
    }
    if (this.rlClaude(m)) {
      const cfg = this.ca.by[keyM(m)]?.cfg;
      rows.push(row("rl-def-claude", { lead: icon("key-round", 14, th.dim), title: t("rules.colClaude"), controls: [cfg
        ? this.caDrop("default", m, cfg.default, (dir, cx) => { if (dir !== null) this.caSave(m, (c) => { c.default = dir; }, cx); }, { create: false })
        : this.ui.mark("refreshing", 12)] }));
    }
    if (!rows.length) return null;
    return sec(m ? t("rules.defaultOn", { machine: m }) : t(`rules.default.${machineWord()}`), list(...rows));
  },

  // A browser cell: each kind of link's browser ("Helium · Plannotator"), else "default".
  /** @this {VolchanHerd} @param {FolderRow} row @returns {Element} */
  rlBrowserCell(row) {
    const th = /** @type {Theme} */ (theme());
    if (!row.browsers.length) return div().text_size(12).text_color(th.dim).child(t("rules.byDefault"));
    const gone = row.browsers.some((r) => this.brGone(r));
    const text = row.browsers.map((r) => [this.brLabel(r, r.name), r.kind === "all" ? null : t(`br.kind.${r.kind}`)].filter(Boolean).join(" · ")).join(", ");
    return h_flex().min_w(0).gap(6).items_center().text_size(12).child(this.brChoiceIcon(row.browsers[0], 16))
      .child(div().min_w(0).truncate().when(gone, (el) => el.line_through().text_color(th.muted)).child(text));
  },

  /** @this {VolchanHerd} @param {FolderRow} row @param {string | null} m @returns {Element} */
  rlClaudeCell(row, m) {
    const th = /** @type {Theme} */ (theme());
    if (!row.claude) return div().text_size(12).text_color(th.dim).child(t("rules.byDefault"));
    const label = this.caLabel(m, row.claude.dir, row.claude.label), out = this.caOut(m, row.claude.dir);
    return h_flex().min_w(0).gap(6).items_center().text_size(12).child(this.caLetter(label, 16, out))
      .child(div().min_w(0).truncate().when(out, (el) => el.text_color(th.ansi3)).child(out ? `${label} · ${t("accounts.signedOut")}` : label));
  },

  // The table: one row per folder; "Try a folder" in its head marks the rows that win.
  /** @this {VolchanHerd} @param {string | null} m @param {boolean} dim under the form @returns {Element[]} the section, then its messages */
  rlTable(m, dim) {
    const th = /** @type {Theme} */ (theme()), { label, field, sub, mono, iconButton, icon, button, list, message } = this.ui, claude = this.rlClaude(m), rows = this.rlRows(m);
    const wins = tryWinners(this.br.tryRes, claude ? this.ca.tryRes : null);
    const cols = (/** @type {Element} */ folder, /** @type {Element} */ b, /** @type {Element | null} */ c, /** @type {Element | null} */ act) => h_flex().gap(10).items_center()
      .child(div().flex_1().min_w(0).child(folder)).child(div().w(190).flex_none().min_w(0).child(b))
      .when(claude, (el) => el.child(div().w(190).flex_none().min_w(0).child(c))).child(h_flex().min_w(56).flex_none().justify_end().children([act].filter(Boolean)));
    const head = cols(label(t("rules.colFolder")), label(t("rules.colBrowser")), label(t("rules.colClaude")), null).px(12).py(6);
    const line = (/** @type {FolderRow} */ r, /** @type {number} */ i) => {
      const asking = this.rl.removing === r.key;
      const act = dim ? null : asking
        ? h_flex().gap(4).items_center()
          .child(button(`rl-remove-go-${i}`, t("br.remove"), (cx) => this.rlRemove(r, m, cx), { kind: "danger", sm: true }))
          .child(iconButton(`rl-remove-no-${i}`, "x", t("base.cancel"), (cx) => { this.rl.removing = null; cx.notify(); }, 24))
        : h_flex().gap(2)
          .child(iconButton(`rl-edit-${i}`, icon("pencil", 12, th.dim), t("br.edit"), (cx) => { this.rlOpenForm(r, m); cx.notify(); }, 24))
          .child(iconButton(`rl-remove-${i}`, icon("trash", 12, th.dim), t("br.remove"), (cx) => { this.rl.removing = r.key; cx.notify(); }, 24));
      const folder = div().id(`rl-folder-${i}`).truncate().font_family(mono).text_size(12).tooltip(r.folder).child(this.rlShow(r.folder, m));
      return cols(folder, this.rlBrowserCell(r), claude ? this.rlClaudeCell(r, m) : null, act).id(`rl-row-${i}`).min_h(38).px(12)
        .when(wins.has(r.key), (el) => el.bg(`${th.accent}1a`));
    };
    const tryField = h_flex().gap(8).items_center().child(icon("flask-conical", 12, th.dim)).child(field("br-try", this.brTry, 200));
    const top = h_flex().flex_none().gap(10).items_center().child(div().flex_1().child(label(t("rules.folders")))).when(!dim, (el) => el.child(tryField));
    const table = rows.length ? list(head, ...rows.map(line)) : sub(t("rules.empty")).py(4);
    const out = [v_flex().flex_none().gap(8).when(dim, (el) => el.opacity(0.6)).child(top).child(table).when(!dim, (el) => el.children([this.rlTryLine(m)].filter(Boolean)))];
    if (dim) return out;
    rows.forEach((r, i) => {
      const shown = this.rlShow(r.folder, m), gone = r.browsers.find((b) => this.brGone(b));
      if (gone) out.push(message(th.ansi1, "failed", t(`br.goneTitle.${machineWord()}`, { browser: gone.name ?? gone.browser }), t("br.goneText", { folder: shown }),
        { extra: [h_flex().child(button(`rl-other-${i}`, t("br.pickOther"), (cx) => { this.rlOpenForm(r, m); cx.notify(); }, { kind: "primary", sm: true }))] }));
      if (r.claude && this.caOut(m, r.claude.dir)) out.push(message(th.ansi3, "warning", t("rules.outTitle", { account: this.caLabel(m, r.claude.dir, r.claude.label), machine: this.caMachineName(m) }), t("rules.outText", { folder: shown }),
        { extra: [h_flex().child(button(`rl-sign-${i}`, t("ca.signIn"), () => this.caSignIn(m, r.claude.dir), { kind: "soft", sm: true, off: !this.caCanSignIn(m), why: t("ca.signInRemoteOff", { machine: m }) }))] }));
    });
    return out;
  },

  // Under the table: what the folder tried gets, and from where.
  /** @this {VolchanHerd} @param {string | null} m @returns {Element | null} */
  rlTryLine(m) {
    const th = /** @type {Theme} */ (theme()), { sub, icon, mark } = this.ui, br = this.br.tryRes, ca = this.rlClaude(m) ? this.ca.tryRes : null;
    if (!this.brTry.value().trim()) return null;
    if (br?.bad || (ca && "bad" in ca)) return sub(t("br.badFolder"), th.ansi1);
    if (br?.failed !== undefined) return sub(t("br.tryFailed", { error: br.failed || "?" }), th.ansi1);
    /** @type {string[]} */
    const why = [];
    const got = h_flex().gap(6).items_center().text_size(12).child(mark("success", 13));
    if (br?.level) {
      const sel = /** @type {BrowserChoice} */ (br.level === "system" || br.system ? { browser: "system" } : { browser: br.browser?.id, profile: br.profile });
      got.child(this.brChoiceIcon(sel, 16)).child(this.brLabel(sel));
      why.push(br.level === "rule" ? t("br.tryRule", { folder: this.rlShow(br.rule.folder, m), kind: t(`br.kind.${br.rule.kind}`) }) : br.level === "default" ? t(`br.tryDefault.${machineWord()}`) : t("br.trySystem"));
    }
    if (ca && !("bad" in ca)) {
      const label = this.caLabel(m, ca.dir, ca.rule?.label);
      got.child(div().text_color(th.dim).child("·")).child(this.caLetter(label, 16, this.caOut(m, ca.dir))).child(label);
      why.push(ca.level === "rule" ? t("ca.tryRule", { folder: this.rlShow(ca.rule.folder, m) }) : t("ca.tryDefault", { machine: this.caMachineName(m) }));
    }
    return h_flex().flex_none().gap(10).items_center().flex_wrap().child(got)
      .child(h_flex().gap(6).items_center().child(icon("corner-down-right", 12, th.dim)).child(div().text_size(11.5).text_color(th.muted).child(why.join(" · "))));
  },

  // The form (A2): folder, its machine, the browser (and its kind of links), the account; one Save writes both.
  /** @this {VolchanHerd} @returns {Element} */
  rlFormCard() {
    const th = /** @type {Theme} */ (theme()), { card, label, field, segmented, button, sub, icon, tile } = this.ui, f = this.rl.form, claude = this.rlClaude(f.machine);
    const machineItems = this.rlMachines().map((x) => /** @type {[string, Element]} */ ([keyM(x), h_flex().gap(6).items_center().child(icon(x ? "server" : "laptop", 12, th.dim)).child(x ?? t(`ca.thisMachine.${machineWord()}`))]));
    /** @param {string} title @param {(Element | null)[]} children */
    const fieldOf = (title, ...children) => v_flex().gap(6).child(label(title)).children(children.filter(Boolean));
    const open = this.br.drop === "form";
    const trigger = this.brTrigger("br-form-browser", open, f.browser ? [this.brChoiceIcon(f.browser, 16), div().child(this.brLabel(f.browser))] : [div().child(t("rules.byDefault"))], { muted: !f.browser });
    const missing = this.rlMissing(), m = this.ca.by[keyM(f.machine)];
    const firstSave = claude && Boolean(f.dir) && m?.raw === null && !f.key;
    return card(true).gap(14)
      .child(h_flex().gap(10).items_center().child(tile("folder", 26, th.accent))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().child(f.key ? t("br.formEdit") : t("rules.add")))
          .child(sub(f.space ? t("br.formFrom", { space: f.space }) : t(`br.rulesText.${machineWord()}`), th.muted).whitespace_normal())))
      .child(fieldOf(t("rules.colFolder"),
        h_flex().gap(8).child(field("br-folder", this.brFolder, 200, { bad: Boolean(f.error) }).flex_1())
          .child(button("br-browse", t("br.browse"), (cx) => this.rlBrowse(cx), { kind: "soft", icon: f.fx ? "chevron-down" : "folder-open" })),
        f.fx ? this.fxView(f.fx, "br-fx", (path, home, cx) => {
          if (f.machine && home?.startsWith("/")) this.br.homes[f.machine] ??= home;
          this.brFolder.set_value(this.rlShow(norm(path), f.machine)); f.error = null; f.fx = null; this.keys.focus(); cx.notify();
        }, (cx) => { f.fx = null; this.keys.focus(); cx.notify(); }) : null,
        f.error ? sub(f.error, th.ansi1) : h_flex().gap(5).items_center().child(icon("check", 11, th.ansi2)).child(div().text_size(11).text_color(th.dim).child(t("br.subfolders")))))
      .child(fieldOf(t("br.fieldMachine"), h_flex().child(segmented("rl-form-machine", machineItems, keyM(f.machine), (v, cx) => {
        f.machine = v || null; f.dir = ""; f.error = null; this.ca.machine = this.br.tryMachine = f.machine; this.loadClaude(cx, f.machine);
        if (f.fx) f.fx = this.fxOpen(f.machine, this.brFolder.value(), cx);
        cx.notify();
      }))))
      .child(fieldOf(t("rules.colBrowser"), h_flex().gap(10).items_center()
        .child(this.brDrop("form", trigger, this.brPicker("form", f.browser, (c) => { f.browser = c; }, { none: t("rules.byDefault") })))
        .when(Boolean(f.browser), (el) => el.child(segmented("br-kind", ORDER.map((k) => /** @type {[string, string]} */ ([k, t(`br.kind.${k}`)])), f.kind, (v, cx) => { f.kind = /** @type {LinkKind} */ (v); cx.notify(); })))))
      .when(claude, (el) => el.child(fieldOf(t("rules.colClaude"), this.caDrop("form", f.machine, f.dir, (dir, cx) => {
        if (dir === null) { this.ca.creating = { machine: f.machine, forForm: true }; this.caName.set_value(""); this.caName.focus(); } else f.dir = dir;
        cx.notify();
      }, { w: 260, none: t("rules.byDefault") }))))
      .when(Boolean(this.ca.creating?.forForm), (el) => el.child(this.caCreator()))
      .when(firstSave, (el) => el.child(sub(t("ca.shellHook", { file: f.machine || window()?.platform !== "windows" ? "~/.zshenv, ~/.bashrc" : "Microsoft.PowerShell_profile.ps1" })).whitespace_normal()))
      .child(h_flex().gap(8).justify_end()
        .child(button("rl-form-cancel", t("base.cancel"), (cx) => { this.rl.form = null; this.ca.creating = null; this.br.drop = null; cx.notify(); }, { kind: "ghost" }))
        .child(button("rl-form-save", f.key ? t("br.saveEdit") : t("rules.save"), (cx) => this.rlSubmit(cx), { kind: "primary", busy: Boolean(f.busy), off: Boolean(missing), why: missing })));
  },

  // The header's line: the form's purpose, a missing browser, accounts to sign in, else the count.
  /** @this {VolchanHerd} @param {Theme} th @returns {HeadState} */
  rlState(th) {
    const f = this.rl.form, m = this.ca.machine;
    if (f) return { state: f.key ? t("br.formEdit") : f.space ? t("br.stateNew", { space: f.space, machine: this.brMachineName(f.machine) }) : t("rules.add"), tone: th.accent };
    if (!this.br.cfg || (this.rlClaude(m) && !this.ca.by[keyM(m)]?.cfg)) return { state: t("state.checking"), tone: th.dim, mark: "refreshing" };
    const rows = this.rlRows(m), gone = rows.filter((r) => r.browsers.some((b) => this.brGone(b))).length;
    if (gone) return { state: t("br.stateGone", { n: gone }), tone: th.ansi1, mark: "failed" };
    const out = rows.filter((r) => r.claude && this.caOut(m, r.claude.dir)).length, folders = t("rules.count", { n: rows.length });
    if (out) return { state: t("rules.state", { n: out, folders }), tone: th.ansi3, mark: "warning" };
    return { state: folders, tone: th.accent };
  },

  /** @this {VolchanHerd} @param {Theme} th @returns {SectionView} */
  rulesView(th) {
    const { mark, button, message, sub } = this.ui, f = this.rl.form, m = this.ca.machine, claude = this.rlClaude(m);
    const errors = [this.br.error ? message(th.ansi1, "failed", t("br.saveFailed"), this.br.error) : null, this.ca.error ? message(th.ansi1, "failed", t("ca.saveFailed"), this.ca.error) : null,
      this.ca.note ? sub(this.ca.note).whitespace_normal() : null];
    const body = f ? [...errors, this.rlFormCard(), ...this.rlTable(f.machine, true)]
      : [this.rlMachines().length > 1 ? this.rlMachineBar() : null, ...errors, this.rlDefaultCard(m), ...this.rlTable(m, false),
        claude ? this.caAccountsCard() : null, claude ? this.caInPlaceCard() : null];
    const applied = Date.now() - Math.max(this.br.savedAt, this.ca.savedAt) < APPLIED_MS
      ? h_flex().gap(6).items_center().child(mark("success", 13)).child(div().text_size(11.5).text_color(th.ansi2).child(t("st.applied"))) : null;
    const add = f ? null : button("rl-add", t("rules.add"), (cx) => { this.rlOpenForm(null, m); cx.notify(); }, { kind: "soft", icon: "plus" });
    return { ...this.rlState(th), body, actions: [applied, add] };
  },
};
