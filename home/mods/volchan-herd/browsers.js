import { div, image } from "gpui-kit";
import { v_flex, h_flex, Popup, InputState, Input } from "gpui-base";
import { theme, home, exec, readTextFile, writeTextFile, shared, setShared, machines, props, checking } from "herdr";
import { t } from "./i18n.js";
import { APPLIED_MS } from "./dialog.js";
import { machineWord } from "./herd.js";
import { openUrlTool } from "./open-url.js";

// Volchan's Herd's Browsers section: this machine's default browser and its exceptions by folder (folder + machine +
// kind of link), written to ~/.local/state/herdr/browsers.json, which bin/herdr-open-url reads for every link it opens.
// Spaces are no keys (a reopened space changes id): a rule is a folder on a machine. The detection (bin/herdr-open-url
// --detect) runs at the first showing and stays shared; "Try a folder" asks the same resolver (--open --dry).

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./main.js").SectionView} SectionView */
/** @typedef {import("./main.js").HeadState} HeadState */
/** @typedef {import("./main.js").NavMark} NavMark */

/** The links a rule takes. @typedef {"all" | "claude" | "plannotator" | "ports"} LinkKind */
/** A browser profile (--detect). @typedef {{ dir: string, name: string }} BrowserProfile */
/** A browser bin/herdr-open-url --detect found; icon: it drew one into data/browser-icons/; system: the system's default. @typedef {{ id: string, name: string, icon?: unknown, system?: boolean, profiles?: BrowserProfile[] }} BrowserInfo */
/** A choice of browser ("system", or a browser id) and profile; name: the browser's, kept for when it is gone. @typedef {{ browser: string, profile?: string | null, name?: string | null }} BrowserChoice */
/** An exception by folder (browsers.json "rules"): a folder on a machine (null: this one), for a kind of link. @typedef {BrowserChoice & { folder: string, machine?: string | null, kind: LinkKind }} BrowserRule */
/** ~/.local/state/herdr/browsers.json, as read. @typedef {{ default: BrowserChoice | null, rules: BrowserRule[] }} BrowsersCfg */
/** The add / edit form; key: the edited rule's (null: a new one); space: the space it was opened from. @typedef {{ machine: string | null, kind: LinkKind, browser: string | null, profile: string | null, key: string | null, space: string | null, error: string | null, busy?: boolean, fx?: import("./folders.js").Explorer | null }} BrowserForm */
/** --open --dry's answer (bad: not a folder; failed: the error). @typedef {{ bad?: boolean, failed?: string, level?: "rule" | "default" | "system", system?: boolean, browser?: { id?: string }, profile?: string | null, rule?: BrowserRule, skipped?: unknown[] }} TryResult */
/**
 * The Browsers section's state.
 * @typedef {object} BrState
 * @property {BrowserInfo[] | null} list the detection (null: not run yet)
 * @property {BrowsersCfg | null} cfg
 * @property {string | null} raw the file as read, for writes that check nobody wrote meanwhile
 * @property {boolean} detecting
 * @property {string | null} error
 * @property {BrowserForm | null} form
 * @property {string | null} drop the open list
 * @property {number} [dropClosedAt]
 * @property {string | null} removing the rule asking for confirmation
 * @property {number} savedAt
 * @property {Record<string, string>} homes each remote machine's home
 * @property {string | null} tryMachine
 * @property {LinkKind} tryKind
 * @property {TryResult | null} tryRes
 * @property {number} tryGen the last try's, so an older answer is dropped
 * @property {"folder" | "try" | null} typing the input with the keyboard
 */
/** The Browsers section's fields on the view. @typedef {{ br: BrState, brFolder: import("gpui-base").InputState, brTry: import("gpui-base").InputState }} BrowsersState */

/** @type {LinkKind[]} */
const KINDS = ["all", "claude", "plannotator", "ports"];
const FILE = () => `${home()}/.local/state/herdr/browsers.json`;
const DETECTED = "volchan-herd.browsers";
const SYSTEM = "system";
/** @param {string} p @returns {boolean} */
export const winPath = (p) => /^[a-z]:[\\/]/i.test(p);
/** A folder compared: forward slashes, no trailing one, lower case on Windows. @param {string} p @returns {string} */
export const norm = (p) => { let s = String(p).replace(/\\/g, "/"); if (s.length > 1) s = s.replace(/\/+$/, "") || "/"; return winPath(p) ? s.toLowerCase() : s; };
/** @param {string} folder @param {string} top @returns {boolean} */
export const within = (folder, top) => { const f = norm(folder), r = norm(top); return f === r || f.startsWith(r === "/" ? "/" : `${r}/`); };
/** @param {string} f @returns {number} */
export const depth = (f) => norm(f).split("/").filter(Boolean).length;
/** @param {string} f @returns {boolean} */
export const absolute = (f) => !/[\x00-\x1f\x7f]/.test(f) && (f.startsWith("/") || winPath(f));
/** A rule's identity: machine, folder, kind. @param {{ machine?: string | null, folder: string, kind: string }} r @returns {string} */
export const keyOf = (r) => `${r.machine ?? ""}\0${norm(r.folder)}\0${r.kind}`;
/** @param {LinkKind} a @param {LinkKind} b @returns {boolean} */
export const overlaps = (a, b) => a === b || a === "all" || b === "all";
// The icon --detect drew into the app's data/ (image() loads only under the Herdr home).
/** @param {BrowserInfo | null | undefined} b @returns {string | null} */
const iconOf = (b) => (b?.icon ? `data/browser-icons/${b.id.replace(/[^\w.-]/g, "_")}.png` : null);

/** browsers.json's text as the section reads it: a default with a browser, the valid rules. @param {string | null} raw @returns {BrowsersCfg} */
export function parseCfg(raw) {
  /** @type {{ default?: BrowserChoice, rules?: BrowserRule[] } | null} */
  let c = null;
  try { c = JSON.parse(raw); } catch {}
  return { default: c?.default?.browser ? c.default : null, rules: Array.isArray(c?.rules) ? c.rules.filter((r) => r?.folder && KINDS.includes(r.kind) && r.browser) : [] };
}

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {void} */
  initBrowsers() {
    this.br = { list: /** @type {BrowserInfo[] | null} */ (shared(DETECTED)) ?? null, cfg: null, raw: null, detecting: false, error: null, form: null, drop: null, removing: null, savedAt: 0, homes: {},
      tryMachine: null, tryKind: "claude", tryRes: null, tryGen: 0, typing: null };
    if (checking()) { this.br.cfg = { default: null, rules: [] }; this.br.list = []; }
    this.brFolder = InputState.new({ placeholder: "~/code" });
    this.brTry = InputState.new({ placeholder: "~/code" });
    for (const [k, input] of /** @type {["folder" | "try", import("gpui-base").InputState][]} */ ([["folder", this.brFolder], ["try", this.brTry]])) {
      input.on("focus", () => { this.br.typing = k; });
      input.on("blur", () => { if (this.br.typing === k) this.br.typing = null; });
    }
    this.brFolder.on("change", (_e, cx) => cx.notify());
    this.brFolder.on("submit", (_e, cx) => this.brSubmit(cx));
    this.brTry.on("change", (_e, cx) => this.brTryNow(cx));
    const pre = props()?.prefill;
    if (props()?.page === "browsers" && pre?.folder) this.brOpenForm({ folder: pre.folder, machine: pre.machine ?? null, kind: "all", browser: null, profile: null }, null, pre.space ?? null);
  },

  // The rules alone (Overview's line), without the detection.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  readBrowsers(cx) {
    if (checking()) return;
    cx.spawn(async (cx) => { this.br.raw = await readTextFile(FILE()).catch(() => /** @type {null} */ (null)); this.br.cfg = parseCfg(this.br.raw); cx.notify(); });
  },

  // At the section's first showing: the rules file, then the detection unless already shared.
  /** @this {VolchanHerd} @param {Context} cx @param {boolean} [again] detect again @returns {void} */
  loadBrowsers(cx, again = false) {
    if (checking() || this.br.detecting) return;
    this.br.detecting = !this.br.list || again;
    cx.notify();
    cx.spawn(async (cx) => {
      this.br.raw = await readTextFile(FILE()).catch(() => /** @type {null} */ (null));
      this.br.cfg = parseCfg(this.br.raw);
      cx.notify();
      if (this.br.detecting) {
        const r = await openUrlTool(["--detect"], 60000).catch(() => /** @type {null} */ (null));
        /** @type {unknown} */
        let list = null;
        try { list = JSON.parse(r?.stdout ?? ""); } catch {}
        this.br.list = Array.isArray(list) ? /** @type {BrowserInfo[]} */ (list) : this.br.list ?? [];
        this.br.error = Array.isArray(list) ? null : (r?.stderr || "").trim() || t("br.detectFailedText");
        if (Array.isArray(list)) setShared(DETECTED, list);
        this.br.detecting = false;
      }
      cx.notify();
      this.brTryNow(cx);
    });
  },

  // A change to the list (cfg => void), written only if nobody wrote the file meanwhile (read again and redone once).
  /** @this {VolchanHerd} @param {(cfg: BrowsersCfg) => void} change @param {Context} cx @param {() => void} [done] @returns {void} */
  brSave(change, cx, done) {
    cx.spawn(async (cx) => {
      let ok = false;
      for (let i = 0; i < 2 && !ok; i++) {
        const raw = await readTextFile(FILE()).catch(() => /** @type {null} */ (null)), cfg = parseCfg(raw);
        change(cfg);
        const text = `${JSON.stringify({ default: cfg.default, rules: cfg.rules }, null, 2)}\n`;
        try {
          await exec("mkdir", ["-p", `${home()}/.local/state/herdr`]).catch(() => /** @type {null} */ (null));
          await writeTextFile(FILE(), text, raw);
          ok = true; this.br.raw = text; this.br.cfg = cfg;
        } catch {}
      }
      this.br.error = ok ? null : t("br.saveFailedText");
      if (ok) { this.br.savedAt = Date.now(); done?.(); }
      cx.notify();
      if (ok) this.brTryNow(cx);
      await cx.sleep(APPLIED_MS + 50);
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {string | null | undefined} id @returns {BrowserInfo | null} */
  brFind(id) { return (this.br.list ?? []).find((b) => b.id === id) ?? null; },
  /** @this {VolchanHerd} @returns {BrowserInfo | null} */
  brSystem() { return (this.br.list ?? []).find((b) => b.system) ?? null; },
  /** @this {VolchanHerd} @param {BrowserRule} r @returns {boolean} its browser isn't found any more */
  brGone(r) { return Boolean(this.br.list) && !this.br.detecting && r.browser !== SYSTEM && !this.brFind(r.browser); },
  /** @this {VolchanHerd} @param {string | null} m @returns {string} */
  brMachineName(m) { return m ?? t(`br.thisMachine.${machineWord()}`); },
  // A folder as shown: ~ for its machine's home when known (this machine's, or one a ~ was expanded with).
  /** @this {VolchanHerd} @param {string} folder @param {string | null | undefined} machine @returns {string} */
  brShow(folder, machine) { const h = machine ? this.br.homes[machine] : home(); return h && (folder === h || folder.startsWith(`${h}/`)) ? `~${folder.slice(h.length)}` : folder; },
  // A choice ({ browser, profile }) in words: "Helium", "Chrome, Travail", "System browser".
  /** @this {VolchanHerd} @param {BrowserChoice | null} sel @param {string | null} [name] @returns {string} */
  brLabel(sel, name = null) {
    if (!sel?.browser || sel.browser === SYSTEM) return t("br.system");
    const b = this.brFind(sel.browser), p = b?.profiles?.find((x) => x.dir === sel.profile);
    return [b?.name ?? name ?? sel.browser, p && b.profiles.length > 1 ? p.name : null].filter(Boolean).join(", ");
  },

  // ~ on the folder's machine; null when not an absolute path.
  /** @this {VolchanHerd} @param {string} text @param {string | null} machine @returns {Promise<string | null>} */
  async brExpand(text, machine) {
    let f = text.trim();
    if (f === "~" || f.startsWith("~/")) {
      let h = machine ? this.br.homes[machine] : home();
      if (!h) {
        const r = await exec("sh", ["-c", 'printf %s "$HOME"'], { on: machine, timeout: 10000 }).catch(() => /** @type {null} */ (null));
        h = r?.code === 0 && r.stdout.startsWith("/") ? r.stdout : null;
        if (h) this.br.homes[machine] = h;
      }
      if (!h) return null;
      f = h + f.slice(1);
    }
    return absolute(f) ? norm(f) : null;
  },

  /** @this {VolchanHerd} @returns {(string | null)[]} this machine (null), then the others */
  brMachines() {
    const names = [null, ...(machines() ?? []).map((m) => m.name).filter(Boolean), ...(this.br.cfg?.rules ?? []).map((r) => r.machine ?? null)];
    return [...new Set(names)];
  },

  /** @this {VolchanHerd} @param {{ folder: string, machine?: string | null, kind: LinkKind, browser: string | null, profile?: string | null }} rule @param {string | null} key @param {string | null} [space] @returns {void} */
  brOpenForm(rule, key, space = null) {
    this.br.form = { machine: rule.machine ?? null, kind: rule.kind, browser: rule.browser, profile: rule.profile ?? null, key, space, error: null };
    this.brFolder.set_value(this.brShow(rule.folder, rule.machine));
    this.br.drop = null; this.br.removing = null;
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  brSubmit(cx) {
    const f = this.br.form;
    if (!f || !f.browser || !this.brFolder.value().trim() || f.busy) return;
    f.busy = true; cx.notify();
    cx.spawn(async (cx) => {
      const folder = await this.brExpand(this.brFolder.value(), f.machine);
      if (!folder) { f.busy = false; f.error = t("br.badFolder"); cx.notify(); return; }
      const b = this.brFind(f.browser);
      /** @type {BrowserRule} */
      const rule = { folder, machine: f.machine, kind: f.kind, browser: f.browser, profile: f.profile ?? null, name: b?.name ?? null };
      this.brSave((cfg) => { cfg.rules = cfg.rules.filter((r) => keyOf(r) !== keyOf(rule) && keyOf(r) !== f.key); cfg.rules.push(rule); }, cx, () => { this.br.form = null; });
      f.busy = false;
    });
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  brTryNow(cx) {
    const text = this.brTry.value().trim(), gen = ++this.br.tryGen;
    if (!text || checking()) { this.br.tryRes = null; cx.notify(); return; }
    cx.spawn(async (cx) => {
      const folder = await this.brExpand(text, this.br.tryMachine);
      if (gen !== this.br.tryGen) return;
      if (!folder) { this.br.tryRes = { bad: true }; cx.notify(); return; }
      const r = await openUrlTool(["--open", "https://example.com/", "--kind", this.br.tryKind, "--folder", folder, ...(this.br.tryMachine ? ["--machine", this.br.tryMachine] : []), "--dry"]).catch((e) => ({ code: 1, stdout: "", stderr: String(e) }));
      if (gen !== this.br.tryGen) return;
      try { this.br.tryRes = JSON.parse(r.stdout); } catch { this.br.tryRes = { failed: (r?.stderr || "").trim() }; }
      cx.notify();
    });
  },

  // ---------- pieces ----------

  // A browser's app icon (content, the exception to Lucide), else a letter tile.
  /** @this {VolchanHerd} @param {BrowserInfo | null} b @param {number} size @returns {Element} */
  brIcon(b, size) {
    const th = /** @type {Theme} */ (theme()), src = iconOf(b);
    if (src) return image(src).size(size).flex_none();
    const letter = (b?.name ?? "?").trim().charAt(0).toUpperCase() || "?";
    return div().id(`br-letter-${b?.id ?? "x"}-${size}`).size(size).flex_none().flex().items_center().justify_center().rounded(Math.max(3, Math.round(size / 4)))
      .bg(`${th.foreground}14`).text_color(th.foreground).font_bold().text_size(Math.round(size * 0.58)).tooltip(t("br.noIcon")).child(letter);
  },

  // The icon of a choice: the browser's, the system browser's for "system".
  /** @this {VolchanHerd} @param {BrowserChoice | null} sel @param {number} size @returns {Element} */
  brChoiceIcon(sel, size) {
    if (!sel?.browser || sel.browser === SYSTEM) return this.brSystem() ? this.brIcon(this.brSystem(), size) : this.ui.icon("globe", size - 2, /** @type {Theme} */ (theme()).dim);
    return this.brIcon(this.brFind(sel.browser) ?? { id: sel.browser, name: this.brLabel(sel) }, size);
  },

  // A list under its trigger, one open at a time; a press outside closes it.
  /** @this {VolchanHerd} @param {string} key @param {Element} trigger @param {Element} list @returns {Element} */
  brDrop(key, trigger, list) {
    return Popup.new(`br-dd-${key}`, trigger.on_click((_e, cx) => {
      if (Date.now() - (this.br.dropClosedAt ?? 0) < 250) return;
      this.br.drop = this.br.drop === key ? null : key; cx.notify();
    })).anchor("top_left").when(this.br.drop === key, (el) => el.content(list.on_mouse_down_out((_e, cx) => {
      this.br.drop = null; this.br.dropClosedAt = Date.now(); cx.notify();
    })));
  },

  /** @this {VolchanHerd} @param {number} w @returns {Element} */
  brMenu(w) { const th = /** @type {Theme} */ (theme()); return v_flex().w(w).max_h(320).overflow_y_scroll().p(4).gap(1).rounded(9).bg(th.popover).border_1().border_color(th.border).shadow_lg(); },

  /** @this {VolchanHerd} @param {string} id @param {boolean} open @param {(Element | null)[]} children @param {{ w?: number | null, muted?: boolean }} [opts] @returns {Element} */
  brTrigger(id, open, children, { w = null, muted = false } = {}) {
    const th = /** @type {Theme} */ (theme());
    return h_flex().id(id).h(26).pl(10).pr(8).gap(6).items_center().flex_none().rounded(7).cursor_pointer().text_size(12)
      .when(w !== null, (el) => el.w(w))
      .bg(open ? `${th.accent}1f` : `${th.foreground}0d`).border_1().border_color(open ? th.accent : `${th.foreground}24`)
      .text_color(muted ? th.dim : th.foreground).hover((s) => s.bg(th.hover))
      .children(children.filter(Boolean)).child(this.ui.icon("chevron-down", 12, th.dim));
  },

  // The browser picker: the system's, then each browser (one line per profile when it has several).
  /** @this {VolchanHerd} @returns {BrowserChoice[]} */
  brChoices() {
    /** @type {BrowserChoice[]} */
    const out = [{ browser: SYSTEM, profile: null }];
    for (const b of this.br.list ?? []) {
      if ((b.profiles?.length ?? 0) > 1) for (const p of b.profiles) out.push({ browser: b.id, profile: p.dir });
      else out.push({ browser: b.id, profile: null });
    }
    return out;
  },

  /** @this {VolchanHerd} @param {string} key @param {BrowserChoice | null} current @param {(c: BrowserChoice, cx: Context) => void} onPick @param {{ size?: number, w?: number }} [opts] @returns {Element} */
  brPicker(key, current, onPick, { size = 28, w = 260 } = {}) {
    const th = /** @type {Theme} */ (theme()), same = (/** @type {BrowserChoice | null} */ a, /** @type {BrowserChoice | null} */ b) => (a?.browser ?? SYSTEM) === (b?.browser ?? SYSTEM) && (a?.profile ?? null) === (b?.profile ?? null);
    const rows = this.brChoices().map((c, i) => {
      const b = this.brFind(c.browser), prof = c.profile && b?.profiles?.find((p) => p.dir === c.profile)?.name, on = same(c, current);
      const row = h_flex().id(`br-opt-${key}-${i}`).h(size > 20 ? 38 : 28).px(8).gap(10).items_center().rounded(6).text_size(12).cursor_pointer()
        .when(on, (el) => el.bg(`${th.accent}1f`)).hover((s) => s.bg(th.hover))
        .on_click((_e, cx) => { this.br.drop = null; onPick(c, cx); cx.notify(); })
        .child(this.brChoiceIcon(c, size))
        .child(div().flex_none().text_color(c.browser === SYSTEM ? th.muted : th.foreground).child(c.browser === SYSTEM ? t("br.system") : b?.name ?? c.browser))
        .when(Boolean(prof), (el) => el.child(div().min_w(0).truncate().text_color(th.dim).child(prof)))
        .child(div().flex_1())
        .when(c.browser === SYSTEM && Boolean(this.brSystem()), (el) => el.child(div().text_size(11).text_color(th.dim).child(this.brSystem().name)))
        .when(on, (el) => el.child(this.ui.icon("check", 12, th.accent)));
      return i === 0 ? v_flex().child(row).child(div().h(1).mx(4).my(3).bg(`${th.foreground}14`)) : row;
    });
    return this.brMenu(w).children(rows);
  },

  /** @this {VolchanHerd} @param {string} text @param {{ icon?: Element | null, hot?: boolean, id?: string | null }} [opts] @returns {Element} */
  brChip(text, { icon = null, hot = false, id = null } = {}) {
    const th = /** @type {Theme} */ (theme());
    return h_flex().when(Boolean(id), (el) => el.id(id)).flex_none().h(22).px(8).gap(5).items_center().rounded_full().text_size(11.5).whitespace_nowrap()
      .bg(hot ? `${th.accent}1f` : `${th.foreground}0d`).border_1().border_color(hot ? `${th.accent}40` : `${th.foreground}24`).text_color(hot ? th.foreground : th.muted)
      .when(Boolean(icon), (el) => el.child(icon)).child(text);
  },

  /** @this {VolchanHerd} @param {string | null} m @returns {Element} */
  brMachineChip(m) { return this.brChip(this.brMachineName(m), { icon: this.ui.icon(m ? "server" : "laptop", 11, /** @type {Theme} */ (theme()).dim) }); },

  // ---------- the section ----------

  /** @this {VolchanHerd} @param {string} iconName @param {string} title @param {string} text @returns {Element} */
  brCardHead(iconName, title, text) {
    const th = /** @type {Theme} */ (theme()), { tile, sub } = this.ui;
    return h_flex().gap(10).items_center().pb(6).child(tile(iconName, 26, th.accent))
      .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().child(title)).child(sub(text, th.muted).whitespace_normal()));
  },

  /** @this {VolchanHerd} @returns {Element} */
  brDefaultCard() {
    const th = /** @type {Theme} */ (theme()), { card, sub, button } = this.ui, mac = machineWord(), cfg = this.br.cfg ?? /** @type {Partial<BrowsersCfg>} */ ({ default: null });
    const cur = cfg.default ?? /** @type {BrowserChoice} */ ({ browser: SYSTEM }), open = this.br.drop === "default";
    const extra = (!cfg.default || cfg.default.browser === SYSTEM) && this.brSystem() ? div().text_color(th.dim).child(this.brSystem().name) : null;
    const trigger = this.brTrigger("br-default", open, [this.brChoiceIcon(cur, 16), div().child(this.brLabel(cur)), extra]);
    const found = (this.br.list ?? []).flatMap((b) => /** @type {[BrowserInfo, string | null][]} */ ((b.profiles?.length ?? 0) > 1 ? b.profiles.map((p) => [b, p.name]) : [[b, null]]));
    return card().gap(4)
      .child(this.brCardHead("laptop", t(`br.defaultTitle.${mac}`), t("br.defaultText")))
      .child(h_flex().min_h(34).gap(10).items_center()
        .child(div().flex_1().text_size(12.5).text_color(th.muted).child(t("br.defaultRow")))
        .child(this.brDrop("default", trigger, this.brPicker("default", cur, (c, cx) => this.brSave((x) => { x.default = c.browser === SYSTEM ? null : { ...c, name: this.brFind(c.browser)?.name ?? null }; }, cx), { size: 28 }))))
      .child(h_flex().pt(4).gap(6).items_center().flex_wrap()
        .child(div().text_size(11).text_color(th.dim).mr(2).child(this.br.detecting ? t("br.detecting") : t(`br.found.${mac}`)))
        .when(!this.br.detecting, (el) => el.children(found.map(([b, p], i) => this.brChip([b.name, p].filter(Boolean).join(", "), { icon: this.brIcon(b, 14), id: `br-found-${i}` }))))
        .when(!this.br.detecting && !found.length, (el) => el.child(sub(t("br.noneFound"))))
        .child(div().flex_1())
        .child(button("br-detect", t("br.detectAgain"), (cx) => this.loadBrowsers(cx, true), { kind: "ghost", sm: true, icon: "refresh-cw", busy: this.br.detecting })));
  },

  /** @this {VolchanHerd} @param {BrowserRule} r @param {number} i @returns {Element[]} the row, and the card of a browser gone */
  brRuleRow(r, i) {
    const th = /** @type {Theme} */ (theme()), { iconButton, mono, button, icon } = this.ui, gone = this.brGone(r), key = keyOf(r);
    const shown = this.brShow(r.folder, r.machine), asking = this.br.removing === key;
    const browser = h_flex().w(150).flex_none().min_w(0).gap(6).items_center().text_size(12)
      .when(gone, (el) => el.opacity(0.55))
      .child(this.brChoiceIcon(r, 18))
      .child(div().flex_none().when(gone, (el) => el.line_through().text_color(th.muted)).child(r.browser === SYSTEM ? t("br.system") : this.brFind(r.browser)?.name ?? r.name ?? r.browser))
      .when(Boolean(r.profile) && (this.brFind(r.browser)?.profiles?.length ?? 0) > 1, (el) => el.child(div().min_w(0).truncate().text_color(th.dim).child(this.brFind(r.browser).profiles.find((p) => p.dir === r.profile)?.name ?? "")));
    const actions = asking
      ? h_flex().flex_none().gap(4).items_center()
        .child(button(`br-remove-go-${i}`, t("br.remove"), (cx) => this.brSave((cfg) => { cfg.rules = cfg.rules.filter((x) => keyOf(x) !== key); }, cx, () => { this.br.removing = null; }), { kind: "danger", sm: true }))
        .child(iconButton(`br-remove-no-${i}`, "x", t("base.cancel"), (cx) => { this.br.removing = null; cx.notify(); }, 24))
      : h_flex().w(52).flex_none().gap(2).justify_end()
        .child(iconButton(`br-edit-${i}`, icon("pencil", 12, th.dim), t("br.edit"), (cx) => { this.brOpenForm(r, key); cx.notify(); }, 24))
        .child(iconButton(`br-remove-${i}`, icon("trash", 12, th.dim), t("br.remove"), (cx) => { this.br.removing = key; cx.notify(); }, 24));
    const row = h_flex().id(`br-rule-${i}`).min_h(40).gap(10).items_center()
      .child(div().id(`br-rule-folder-${i}`).flex_1().min_w(0).truncate().font_family(mono).text_size(12).text_color(th.foreground).tooltip(r.folder).child(shown))
      .child(h_flex().w(92).flex_none().child(this.brMachineChip(r.machine ?? null)))
      .child(h_flex().w(118).flex_none().child(this.brChip(t(`br.kind.${r.kind}`), { hot: r.kind !== "all" })))
      .child(browser)
      .child(actions);
    if (!gone) return [row];
    const name = r.name ?? r.browser;
    return [row, this.ui.message(th.ansi1, "failed", t(`br.goneTitle.${machineWord()}`, { browser: name }), t("br.goneText", { folder: shown }),
      { extra: [h_flex().child(button(`br-other-${i}`, t("br.pickOther"), (cx) => { this.brOpenForm({ ...r, browser: null, profile: null }, key); cx.notify(); }, { kind: "primary", sm: true }))] }).mb(4)];
  },

  /** @this {VolchanHerd} @param {boolean} dim under the form @returns {Element} */
  brRulesCard(dim) {
    const th = /** @type {Theme} */ (theme()), { card, label, button, sub } = this.ui, rules = this.br.cfg?.rules ?? [];
    const head = h_flex().min_h(24).gap(10).items_center()
      .child(div().flex_1().child(label(t("br.col.folder")))).child(div().w(92).flex_none().child(label(t("br.col.machine"))))
      .child(div().w(118).flex_none().child(label(t("br.col.kind")))).child(div().w(150).flex_none().child(label(t("br.col.browser")))).child(div().w(52).flex_none());
    const sorted = [...rules].sort((a, b) => String(a.machine ?? "").localeCompare(String(b.machine ?? "")) || norm(a.folder).localeCompare(norm(b.folder)) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
    return card().gap(4).when(dim, (el) => el.opacity(0.6))
      .child(this.brCardHead("folder", t("br.rulesTitle"), dim ? t("br.rules", { n: rules.length }) : t(`br.rulesText.${machineWord()}`)))
      .when(rules.length > 0, (el) => el.child(head).children(sorted.flatMap((r, i) => this.brRuleRow(r, i))))
      .when(!rules.length, (el) => el.child(sub(t("br.rulesEmpty")).py(6)))
      .when(!dim, (el) => el.child(div().mt(4).child(button("br-add", t("br.add"), (cx) => {
        this.brOpenForm({ folder: "", machine: null, kind: "all", browser: null, profile: null }, null); cx.notify();
      }, { kind: "ghost", sm: true, icon: "plus" }))));
  },

  // The add / edit form (A2): folder, its machine, the kind of links, the browser; the deeper-rule hint.
  /** @this {VolchanHerd} @returns {Element} */
  brFormCard() {
    const th = /** @type {Theme} */ (theme()), { card, label, field, segmented, button, sub, icon, mono } = this.ui, f = this.br.form;
    const text = this.brFolder.value().trim();
    const local = text.startsWith("~") && !f.machine ? home() + text.slice(1) : text;
    const others = (this.br.cfg?.rules ?? []).filter((r) => keyOf(r) !== f.key && (r.machine ?? null) === f.machine && overlaps(r.kind, f.kind));
    /** @type {string | null} */
    let hint = null;
    if (absolute(local)) {
      const same = others.find((r) => norm(r.folder) === norm(local) && r.kind === f.kind);
      const parent = others.filter((r) => within(local, r.folder) && norm(r.folder) !== norm(local)).sort((a, b) => depth(b.folder) - depth(a.folder))[0];
      const child = others.find((r) => within(r.folder, local) && norm(r.folder) !== norm(local));
      const words = (/** @type {BrowserRule} */ r) => ({ folder: this.brShow(r.folder, r.machine), kind: t(`br.kind.${r.kind}`), browser: this.brLabel(r, r.name) });
      if (same) hint = t("br.hintSame");
      else if (parent) hint = t("br.hintParent", words(parent));
      else if (child) hint = t("br.hintChild", words(child));
    }
    const machineItems = this.brMachines().map((m) => /** @type {[string, Element]} */ ([m ?? "", h_flex().gap(6).items_center().child(icon(m ? "server" : "laptop", 12, th.dim)).child(this.brMachineName(m))]));
    const pick = { browser: f.browser, profile: f.profile }, open = this.br.drop === "form";
    const trigger = this.brTrigger("br-form-browser", open, f.browser ? [this.brChoiceIcon(pick, 16), div().child(this.brLabel(pick))] : [div().child(t("br.choose"))], { muted: !f.browser });
    /** @param {string} name @param {(Element | null)[]} children */
    const fieldOf = (name, ...children) => v_flex().gap(6).child(label(name)).children(children.filter(Boolean));
    const missing = !text ? t("br.noFolder") : !f.browser ? t("br.choose") : null;
    return card(true).gap(14)
      .child(this.brCardHead("plus", f.key ? t("br.formEdit") : t("br.formNew"), f.space ? t("br.formFrom", { space: f.space }) : t("br.formText")))
      .child(fieldOf(t("br.fieldFolder"),
        h_flex().gap(8).child(field("br-folder", this.brFolder, 200, { bad: Boolean(f.error) }).flex_1())
          .child(button("br-browse", t("br.browse"), (cx) => { f.fx = f.fx ? null : this.fxOpen(f.machine, this.brFolder.value(), cx); if (!f.fx) this.keys.focus(); cx.notify(); },
            { kind: "soft", icon: f.fx ? "chevron-down" : "folder-open" })),
        f.fx ? this.fxView(f.fx, "br-fx", (path, home, cx) => {
          if (f.machine && home?.startsWith("/")) this.br.homes[f.machine] ??= home;
          this.brFolder.set_value(this.brShow(norm(path), f.machine)); f.error = null; f.fx = null; this.keys.focus(); cx.notify();
        }, (cx) => { f.fx = null; this.keys.focus(); cx.notify(); }) : null,
        f.error ? sub(f.error, th.ansi1) : h_flex().gap(5).items_center().child(icon("check", 11, th.ansi2)).child(div().text_size(11).text_color(th.dim).child(t("br.subfolders")))))
      .child(fieldOf(t("br.fieldMachine"), h_flex().child(segmented("br-machine", machineItems, f.machine ?? "", (v, cx) => { f.machine = v || null; f.error = null; if (f.fx) f.fx = this.fxOpen(f.machine, this.brFolder.value(), cx); cx.notify(); }))))
      .child(fieldOf(t("br.fieldKind"), h_flex().child(segmented("br-kind", KINDS.map((k) => [k, t(`br.kind.${k}`)]), f.kind, (v, cx) => { f.kind = /** @type {LinkKind} */ (v); cx.notify(); }))))
      .child(fieldOf(t("br.fieldBrowser"), h_flex().child(this.brDrop("form", trigger, this.brPicker("form", pick, (c) => { f.browser = c.browser; f.profile = c.profile; })))))
      .when(Boolean(hint), (el) => el.child(h_flex().gap(6).items_center().child(icon("info", 12, th.dim)).child(div().min_w(0).text_size(11.5).text_color(th.muted).whitespace_normal().child(hint))))
      .child(h_flex().gap(8).justify_end()
        .child(button("br-form-cancel", t("base.cancel"), (cx) => { this.br.form = null; this.br.drop = null; cx.notify(); }, { kind: "ghost" }))
        .child(button("br-form-save", f.key ? t("br.saveEdit") : t("br.save"), (cx) => this.brSubmit(cx), { kind: "primary", busy: Boolean(f.busy), off: Boolean(missing), why: missing })));
  },

  /** @this {VolchanHerd} @returns {Element} */
  brTryCard() {
    const th = /** @type {Theme} */ (theme()), { card, field, sub, icon, mark, mono } = this.ui, res = this.br.tryRes;
    const mTrigger = this.brTrigger("br-try-machine", this.br.drop === "try-machine", [div().child(this.brMachineName(this.br.tryMachine))]);
    const mList = this.brMenu(180).children(this.brMachines().map((m, i) => h_flex().id(`br-try-m-${i}`).h(28).px(8).gap(8).items_center().rounded(6).text_size(12).cursor_pointer()
      .when((m ?? null) === this.br.tryMachine, (el) => el.bg(`${th.accent}1f`)).hover((s) => s.bg(th.hover))
      .on_click((_e, cx) => { this.br.drop = null; this.br.tryMachine = m; this.brTryNow(cx); })
      .child(icon(m ? "server" : "laptop", 12, th.dim)).child(this.brMachineName(m))));
    const kTrigger = this.brTrigger("br-try-kind", this.br.drop === "try-kind", [div().child(t(`br.kind.${this.br.tryKind}`))]);
    const kList = this.brMenu(180).children(KINDS.map((k) => h_flex().id(`br-try-k-${k}`).h(28).px(8).items_center().rounded(6).text_size(12).cursor_pointer()
      .when(k === this.br.tryKind, (el) => el.bg(`${th.accent}1f`)).hover((s) => s.bg(th.hover))
      .on_click((_e, cx) => { this.br.drop = null; this.br.tryKind = k; this.brTryNow(cx); })
      .child(t(`br.kind.${k}`))));
    /** @type {Element | null} */
    let result = null;
    let why = sub(t("br.tryEmpty"));
    if (res?.bad) why = sub(t("br.badFolder"), th.ansi1);
    else if (res?.failed !== undefined) why = sub(t("br.tryFailed", { error: res.failed || "?" }), th.ansi1);
    else if (res?.level) {
      const sel = /** @type {BrowserChoice} */ (res.level === "system" || res.system ? { browser: SYSTEM } : { browser: res.browser?.id, profile: res.profile });
      result = h_flex().gap(6).items_center().text_size(12).child(mark("success", 13)).child(this.brChoiceIcon(sel, 18)).child(this.brLabel(sel));
      const line = res.level === "rule" ? t("br.tryRule", { folder: this.brShow(res.rule.folder, res.rule.machine), kind: t(`br.kind.${res.rule.kind}`) })
        : res.level === "default" ? t(`br.tryDefault.${machineWord()}`) : t("br.trySystem");
      const skipped = res.skipped?.length ? ` ${t("br.trySkipped", { n: res.skipped.length })}` : "";
      why = h_flex().gap(6).items_center().child(icon("corner-down-right", 12, th.dim)).child(div().min_w(0).text_size(11.5).text_color(th.muted).whitespace_normal().child(line + skipped));
    }
    return card().gap(4)
      .child(this.brCardHead("flask-conical", t("br.tryTitle"), t("br.tryText")))
      .child(h_flex().gap(8).items_center().flex_wrap()
        .child(field("br-try", this.brTry, 210))
        .child(this.brDrop("try-machine", mTrigger, mList))
        .child(this.brDrop("try-kind", kTrigger, kList))
        .child(div().flex_1())
        .when(Boolean(result), (el) => el.child(result)))
      .child(div().pt(4).child(why));
  },

  // The header's line: the default and the count, a missing browser first, or the form's purpose.
  /** @this {VolchanHerd} @param {Theme} th @returns {HeadState} */
  brState(th) {
    const cfg = this.br.cfg, f = this.br.form;
    if (f && !f.key && f.space) return { state: t("br.stateNew", { space: f.space, machine: this.brMachineName(f.machine) }), tone: th.accent };
    if (f) return { state: f.key ? t("br.formEdit") : t("br.formNew"), tone: th.accent };
    if (!cfg) return { state: t("state.checking"), tone: th.dim, mark: "refreshing" };
    const gone = cfg.rules.filter((r) => this.brGone(r)).length;
    if (gone) return { state: t("br.stateGone", { n: gone }), tone: th.ansi1, mark: "failed" };
    return { state: this.brSummary(), tone: th.accent };
  },

  /** @this {VolchanHerd} @returns {string | null} Overview's line */
  brSummary() {
    const cfg = this.br?.cfg;
    if (!cfg) return null;
    const def = t("br.stateDefault", { browser: this.brLabel(cfg.default ?? { browser: SYSTEM }, cfg.default?.name) });
    return `${def}, ${cfg.rules.length ? t("br.rules", { n: cfg.rules.length }) : t("br.rulesNone")}`;
  },

  /** @this {VolchanHerd} @returns {NavMark | null} */
  brMark() { return this.br?.cfg?.rules?.some((r) => this.brGone(r)) ? { dot: true } : null; },

  /** @this {VolchanHerd} @param {Theme} th @returns {SectionView} */
  browsersView(th) {
    const { sub, icon, mark } = this.ui, f = this.br.form;
    const head = this.brState(th);
    const note = h_flex().flex_none().gap(6).items_start().child(div().pt(2).child(icon("info", 12, th.dim)))
      .child(div().flex_1().min_w(0).text_size(11.5).line_height("16px").text_color(th.dim).whitespace_normal().child(t(`br.note.${machineWord()}`)));
    const error = this.br.error ? this.ui.message(th.ansi1, "failed", t("br.saveFailed"), this.br.error) : null;
    const body = f ? [error, this.brFormCard(), this.brRulesCard(true)] : [note, error, this.brDefaultCard(), this.brRulesCard(false), this.brTryCard()];
    const applied = Date.now() - this.br.savedAt < APPLIED_MS
      ? h_flex().gap(6).items_center().child(mark("success", 13)).child(div().text_size(11.5).text_color(th.ansi2).child(t("st.applied"))) : null;
    return { ...head, body, actions: [applied] };
  },
};
