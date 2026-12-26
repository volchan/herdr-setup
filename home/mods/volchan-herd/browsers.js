import { div, image } from "gpui-kit";
import { v_flex, h_flex, Popup, InputState } from "gpui-base";
import { theme, home, exec, readTextFile, writeTextFile, shared, setShared, machines, checking } from "herdr";
import { t } from "./i18n.js";
import { APPLIED_MS } from "./dialog.js";
import { machineWord } from "./herd.js";
import { openUrlTool } from "./open-url.js";

// The browser part of Volchan's Herd's Rules by folder (rules.js): this machine's default browser and its exceptions by folder (folder + machine +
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
/** @param {string} f @returns {boolean} */
export const absolute = (f) => !/[\x00-\x1f\x7f]/.test(f) && (f.startsWith("/") || winPath(f));
/** A rule's identity: machine, folder, kind. @param {{ machine?: string | null, folder: string, kind: string }} r @returns {string} */
export const keyOf = (r) => `${r.machine ?? ""}\0${norm(r.folder)}\0${r.kind}`;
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
      tryMachine: null, tryKind: "all", tryRes: null, tryGen: 0, typing: null };
    if (checking()) { this.br.cfg = { default: null, rules: [] }; this.br.list = []; }
    this.brFolder = InputState.new({ placeholder: "~/code" });
    this.brTry = InputState.new({ placeholder: t("rules.try") });
    for (const [k, input] of /** @type {["folder" | "try", import("gpui-base").InputState][]} */ ([["folder", this.brFolder], ["try", this.brTry]])) {
      input.on("focus", () => { this.br.typing = k; });
      input.on("blur", () => { if (this.br.typing === k) this.br.typing = null; });
    }
    this.brFolder.on("change", (_e, cx) => cx.notify());
    this.brFolder.on("submit", (_e, cx) => this.rlSubmit(cx));
    this.brTry.on("change", (_e, cx) => this.rlTryNow(cx));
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
      this.rlApplyPrefill();
      cx.notify();
      // Remote folders show with ~ for their machine's home.
      const homes = Promise.all([...new Set(this.br.cfg.rules.map((r) => r.machine).filter((m) => m && !this.br.homes[m]))].map((m) => this.brExpand("~", m)));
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
      await homes;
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

  // none: a first line for "no choice" (onPick(null)), current null then.
  /** @this {VolchanHerd} @param {string} key @param {BrowserChoice | null} current @param {(c: BrowserChoice | null, cx: Context) => void} onPick @param {{ size?: number, w?: number, none?: string | null }} [opts] @returns {Element} */
  brPicker(key, current, onPick, { size = 28, w = 260, none = null } = {}) {
    const th = /** @type {Theme} */ (theme()), same = (/** @type {BrowserChoice | null} */ a, /** @type {BrowserChoice | null} */ b) => (none === null || Boolean(b)) && (a?.browser ?? SYSTEM) === (b?.browser ?? SYSTEM) && (a?.profile ?? null) === (b?.profile ?? null);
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
    const first = none === null ? null : h_flex().id(`br-opt-${key}-none`).h(size > 20 ? 38 : 28).px(8).gap(10).items_center().rounded(6).text_size(12).cursor_pointer()
      .when(!current, (el) => el.bg(`${th.accent}1f`)).hover((s) => s.bg(th.hover))
      .on_click((_e, cx) => { this.br.drop = null; onPick(null, cx); cx.notify(); })
      .child(div().flex_1().text_color(th.dim).child(none)).when(!current, (el) => el.child(this.ui.icon("check", 12, th.accent)));
    return this.brMenu(w).when(Boolean(first), (el) => el.child(first)).children(rows);
  },

  // ---------- the section ----------

  /** @this {VolchanHerd} @param {string} iconName @param {string} title @param {string} text @returns {Element} */
  brCardHead(iconName, title, text) {
    const th = /** @type {Theme} */ (theme()), { tile, sub } = this.ui;
    return h_flex().gap(10).items_center().pb(6).child(tile(iconName, 26, th.accent))
      .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().child(title)).child(sub(text, th.muted).whitespace_normal()));
  },

  /** @this {VolchanHerd} @returns {NavMark | null} */
  brMark() { return this.br?.cfg?.rules?.some((r) => this.brGone(r)) ? { dot: true } : null; },
};
