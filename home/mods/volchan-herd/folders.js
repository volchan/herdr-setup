import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, exec, spaces, window, checking } from "herdr";
import { t } from "./i18n.js";
import { machineWord } from "./herd.js";
import { norm, absolute, winPath } from "./browsers.js";

// The folder explorer of the rule forms (Claude accounts, Browsers) and the Agents step's rows: "Browse…" unfolds it
// under the folder field. It reads the folders of the rule's machine, this one or a remote one: sh on macOS and Linux
// (and on a Windows machine whose exec finds Git's sh), PowerShell on this Windows PC and on a remote without sh.
// One explorer at a time per form, kept on the form (fx); the view's fxKeys and fxScroll serve the one shown.

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("herdr").ExecResult} ExecResult */

/** A subfolder. @typedef {{ name: string, hidden: boolean }} Dir */
/** A listing as read: the machine's home, the folder (as the machine names it) and its subfolders, sorted. @typedef {{ home: string, path: string, dirs: Dir[] }} Listing */
/** A row of the list: a subfolder, or ".." (up). @typedef {Dir & { up?: boolean }} Row */
/**
 * An open explorer.
 * @typedef {object} Explorer
 * @property {string | null} machine null: this one
 * @property {string | null} home
 * @property {string | null} path the folder shown (null: not read yet)
 * @property {Dir[]} dirs
 * @property {number} sel the highlighted row (-1: none)
 * @property {boolean} hidden hidden folders shown
 * @property {boolean} reading
 * @property {string | null} error
 * @property {"warning" | "failed"} tone the error's mark
 * @property {number} gen the last read's, so an older answer is dropped
 */

const TIMEOUT = 15000;
const ROWS_SHOWN = 7;
const ROW_H = 30;

// $1: the folder (~ and ~/… expanded here); $2 = 1: the home when it isn't one. Prints the home, the folder, then
// "d/<name>" or "h/<name>" (hidden) per subfolder, symbolic links to folders included. 3: not a folder, 4: unreadable.
export const LIST_SH = `case $1 in "~") d=$HOME ;; "~/"*) d=$HOME/\${1#"~/"} ;; *) d=$1 ;; esac
cd -- "$d" 2>/dev/null || { [ "$2" = 1 ] && cd -- "$HOME" 2>/dev/null; } || exit 3
[ -r . ] || exit 4
printf '%s\\n' "$HOME" "$(pwd)"
for p in *; do [ -d "$p" ] && printf 'd/%s\\n' "$p"; done
for p in .[!.]* ..?*; do [ -d "$p" ] && printf 'h/%s\\n' "$p"; done
exit 0`;

/** @param {string} s @returns {string} */
const psQuote = (s) => "'" + String(s).replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&") + "'";
// The same listing in PowerShell (one line: -Command joins its arguments).
/** @param {string} dir @param {boolean} fallback @returns {string} */
export const psList = (dir, fallback) => "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); $h = $HOME; "
  + `$d = ${psQuote(dir)}; if ($d -eq '~') { $d = $h } elseif ($d -like '~[\\/]*') { $d = Join-Path $h $d.Substring(2) }; `
  + `if (-not (Test-Path -LiteralPath $d -PathType Container)) { if (${fallback ? "$true" : "$false"}) { $d = $h } else { exit 3 } }; `
  + "try { $l = @(Get-ChildItem -LiteralPath $d -Directory -Force -ErrorAction Stop) } catch { exit 4 }; "
  + "$h; (Get-Item -LiteralPath $d -Force).FullName; "
  + "foreach ($i in $l) { if (($i.Attributes -band [IO.FileAttributes]::Hidden) -or $i.Name.StartsWith('.')) { 'h/' + $i.Name } else { 'd/' + $i.Name } }";

/** Case-insensitive, then exact. @param {string} a @param {string} b @returns {number} */
const byName = (a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0; };

/** @param {string | null | undefined} stdout @returns {Listing | null} */
export function parseListing(stdout) {
  const lines = String(stdout ?? "").split(/\r?\n/);
  if (lines.length < 2 || !lines[0] || !lines[1]) return null;
  const dirs = lines.slice(2).filter((l) => /^[dh]\/./.test(l)).map((l) => ({ name: l.slice(2), hidden: l[0] === "h" || l[2] === "." }));
  return { home: lines[0], path: lines[1], dirs: dirs.sort((a, b) => byName(a.name, b.name)) };
}

/** @param {string} p @returns {string} */
const sepOf = (p) => (winPath(p) && p.includes("\\") ? "\\" : "/");
/** Compared: forward slashes, no trailing one, Windows paths without case. @param {string} p @returns {string} */
const cmp = (p) => { const v = p.replace(/\\/g, "/").replace(/(?<=.)\/+$/, ""); return winPath(p) ? v.toLowerCase() : v; };
/** @param {string} p @returns {string} */
const trimSep = (p) => p.replace(/(?<=[^:\\/])[\\/]+$/, "");

/** A folder with ~ for the home. @param {string} path @param {string | null} home @returns {string} */
export function tilde(path, home) {
  if (!path || !home || cmp(home) === "/") return path;
  const p = cmp(path), h = cmp(home);
  if (p === h) return "~";
  return p.startsWith(`${h}/`) ? `~${trimSep(path).slice(trimSep(home).length)}` : path;
}

/** The breadcrumb: ~ (or the root) then each folder down to path. @param {string | null} path @param {string | null} home @returns {{ label: string, path: string }[]} */
export function crumbs(path, home) {
  if (!path) return [];
  const sep = sepOf(path), short = tilde(path, home);
  /** @type {{ label: string, path: string }[]} */
  const out = [];
  let cur = "", rest = path;
  if (short.startsWith("~")) { cur = trimSep(home); out.push({ label: "~", path: cur }); rest = short.slice(1); }
  else if (winPath(path)) { cur = path.slice(0, 2); out.push({ label: cur, path: cur + sep }); rest = path.slice(2); }
  else out.push({ label: "/", path: "/" });
  for (const seg of rest.split(/[\\/]/).filter(Boolean)) { cur = `${cur}${sep}${seg}`; out.push({ label: seg, path: cur }); }
  return out;
}

/** @param {string | null} path @returns {string | null} null at the root */
export function parentOf(path) {
  if (!path) return null;
  const p = trimSep(path);
  if (p === "/" || /^[a-z]:[\\/]?$/i.test(p)) return null;
  const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  if (i < 0) return null;
  const up = p.slice(0, i);
  if (!up) return "/";
  return /^[a-z]:$/i.test(up) ? up + sepOf(p) : up;
}

/** @param {string} path @param {string} name @returns {string} */
export const childOf = (path, name) => (/[\\/]$/.test(path) ? path + name : path + sepOf(path) + name);

/** Where the explorer starts: the folder typed when it is a path (else the home, "~"); the listing falls back to the home. @param {string} text @returns {string} */
export function startOf(text) {
  const s = String(text ?? "").trim();
  return s === "~" || /^~[\\/]/.test(s) || absolute(s) ? s : "~";
}

/** The rows: ".." when there is a parent, then the subfolders (hidden ones when shown). @param {Explorer} x @returns {Row[]} */
export const rowsOf = (x) => [...(parentOf(x.path) ? [{ name: "..", hidden: false, up: true }] : []), ...x.dirs.filter((d) => x.hidden || !d.hidden)];

/** The folders of the spaces open on that machine, once each. @param {string | null} machine @returns {string[]} */
export function spaceFolders(machine) {
  const seen = new Set();
  return (spaces() ?? []).filter((s) => (s.machine ?? null) === machine && s.folder).map((s) => s.folder)
    .filter((f) => !seen.has(norm(f)) && Boolean(seen.add(norm(f)))).slice(0, 6);
}

/** @type {Record<string, "sh" | "ps">} what lists on each machine, once found */
const shells = {};
/**
 * The listing's run: sh, else PowerShell (this Windows PC, a remote without sh); null when it couldn't run.
 * @param {string | null} machine @param {string} dir @param {boolean} fallback
 * @returns {Promise<ExecResult | null>}
 */
async function listDir(machine, dir, fallback) {
  const win = !machine && window()?.platform === "windows", k = machine ?? "";
  /** @type {(cmd: string, args: string[]) => Promise<ExecResult | null>} */
  const run = (cmd, args) => exec(cmd, args, { on: machine, timeout: TIMEOUT }).catch(() => /** @type {null} */ (null));
  const known = (/** @type {ExecResult | null} */ r) => Boolean(r) && [0, 3, 4].includes(r.code);
  const ps = () => run(win ? "powershell" : "powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", psList(dir, fallback)]);
  if (win || shells[k] === "ps") return ps();
  const at = Date.now(), r = await run("sh", ["-c", LIST_SH, "sh", dir, fallback ? "1" : ""]);
  if (known(r)) { shells[k] = "sh"; return r; }
  if (!machine || shells[k] === "sh" || Date.now() - at > TIMEOUT - 1000) return r;
  const p = await ps();
  if (known(p)) shells[k] = "ps";
  return p;
}

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  // A new explorer on that machine, at the folder typed (else the home); it takes the keyboard.
  /** @this {VolchanHerd} @param {string | null} machine @param {string} text @param {Context} cx @returns {Explorer} */
  fxOpen(machine, text, cx) {
    /** @type {Explorer} */
    const x = { machine, home: null, path: null, dirs: [], sel: -1, hidden: false, reading: false, error: null, tone: "warning", gen: 0 };
    this.fxGo(x, startOf(text), cx, { fallback: true });
    this.fxKeys.focus();
    return x;
  },

  // Read a folder; the listing shown stays until the answer (an error keeps it too).
  /** @this {VolchanHerd} @param {Explorer} x @param {string} dir @param {Context} cx @param {{ fallback?: boolean, select?: string | null }} [o] @returns {void} */
  fxGo(x, dir, cx, { fallback = false, select = null } = {}) {
    const gen = ++x.gen;
    x.reading = true; x.error = null;
    cx.notify();
    if (checking()) return;
    cx.spawn(async (cx) => {
      const r = await listDir(x.machine, dir, fallback);
      if (gen !== x.gen) return;
      x.reading = false;
      const l = r?.code === 0 ? parseListing(r.stdout) : null;
      const shown = absolute(dir) ? tilde(dir, x.home) : dir;
      if (l) { x.home = l.home; x.path = l.path; x.dirs = l.dirs; x.sel = select ? rowsOf(x).findIndex((row) => !row.up && row.name === select) : -1; }
      else if (r?.code === 3 || r?.code === 4) { x.error = t(r.code === 3 ? "fx.cantOpen" : "fx.cantRead", { folder: shown }); x.tone = "failed"; }
      else { x.error = x.machine ? t("fx.unreachable", { machine: x.machine }) : t("fx.failed"); x.tone = "warning"; }
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {Explorer} x @param {Context} cx @returns {void} */
  fxUp(x, cx) {
    const up = parentOf(x.path);
    if (up) this.fxGo(x, up, cx, { select: x.path.split(/[\\/]/).filter(Boolean).pop() ?? null });
  },

  /** @this {VolchanHerd} @param {Explorer} x @param {Row} row @param {Context} cx @returns {void} */
  fxEnter(x, row, cx) {
    if (row.up) this.fxUp(x, cx);
    else if (x.path) this.fxGo(x, childOf(x.path, row.name), cx);
  },

  /** The form whose explorer is shown (Esc folds it before closing the window). @this {VolchanHerd} @returns {{ fx?: Explorer | null } | null} */
  fxOwner() {
    const o = this.section === "browsers" ? this.br?.form : this.section === "claude" ? this.ca?.form : this.section === "agents" ? this.ca?.step : null;
    return o?.fx ? o : null;
  },

  // The explorer: breadcrumb and the spaces' folders, the subfolders, then the count, Close and "Use <folder>".
  // onUse gets the folder as the machine names it, and its home.
  /** @this {VolchanHerd} @param {Explorer} x @param {string} id @param {(path: string, home: string | null, cx: Context) => void} onUse @param {(cx: Context) => void} onClose @returns {Element} */
  fxView(x, id, onUse, onClose) {
    const th = /** @type {Theme} */ (theme()), { icon, button, mark, mono } = this.ui, line = /** @type {import("./herd.js").Color} */ (`${th.foreground}14`);
    const name = x.machine ?? t(`ca.thisMachine.${machineWord()}`), rows = rowsOf(x), folders = spaceFolders(x.machine);
    const hiddenN = x.dirs.filter((d) => d.hidden).length, shownN = x.dirs.length - (x.hidden ? 0 : hiddenN);
    const pick = rows[x.sel], target = pick && !pick.up && x.path ? childOf(x.path, pick.name) : x.path;
    const useText = target ? tilde(target, x.home) : "";
    const trail = crumbs(x.path, x.home);
    const crumb = h_flex().gap(4).items_center().flex_wrap().font_family(mono).text_size(12)
      .child(h_flex().gap(5).items_center().text_color(th.dim).child(icon(x.machine ? "server" : "laptop", 12, th.dim)).child(name))
      .children(trail.flatMap((c, i) => [icon("chevron-right", 11, th.dim), i === trail.length - 1 ? div().text_color(th.foreground).child(c.label)
        : div().id(`${id}-crumb-${i}`).text_color(th.muted).cursor_pointer().hover((s) => s.text_color(th.foreground)).on_click((_e, cx) => { this.fxKeys.focus(); this.fxGo(x, c.path, cx); }).child(c.label)]));
    const chips = h_flex().gap(6).items_center().flex_wrap()
      .children(folders.map((f, i) => h_flex().id(`${id}-chip-${i}`).h(22).px(7).gap(5).items_center().rounded(6).bg(`${th.foreground}0d`).border_1().border_color(`${th.foreground}24`)
        .font_family(mono).text_size(11.5).text_color(th.muted).cursor_pointer().hover((s) => s.text_color(th.foreground)).tooltip(f)
        .on_click((_e, cx) => { this.fxKeys.focus(); this.fxGo(x, f, cx); })
        .child(icon("folder", 11, th.dim)).child(tilde(f, x.home))))
      .child(div().text_size(11).text_color(th.dim).child(t("fx.spaces", { machine: name })));
    const status = (/** @type {string} */ state, /** @type {string} */ text) => h_flex().flex_none().px(10).py(8).gap(6).items_start()
      .child(div().pt(2).child(mark(state, 12))).child(div().flex_1().min_w(0).text_size(11.5).line_height("16px").text_color(th.muted).whitespace_normal().child(text));
    const rowEls = rows.map((r, i) => h_flex().id(`${id}-row-${i}`).flex_none().h(ROW_H).px(10).gap(8).items_center().font_family(mono).text_size(12).cursor_pointer()
      .when(i > 0, (el) => el.border_t(1).border_color(line))
      .when(i === x.sel, (el) => el.bg(`${th.accent}1f`).text_color(th.foreground))
      .when(i !== x.sel, (el) => el.text_color(r.hidden ? th.dim : th.muted).hover((s) => s.bg(th.hover)))
      .on_click((_e, cx) => { this.fxKeys.focus(); this.fxEnter(x, r, cx); })
      .child(icon(r.up ? "corner-left-up" : "folder", 13, th.dim))
      .child(div().flex_1().min_w(0).truncate().child(r.name))
      .when(!r.up, (el) => el.child(icon("chevron-right", 12, th.dim))));
    let count = t("fx.count", { n: shownN });
    if (hiddenN && !x.hidden) count += ` · ${t("fx.hiddenOff")}`;
    return v_flex().id(id).flex_none().rounded(8).border_1().border_color(`${th.accent}40`).overflow_hidden()
      .track_focus(this.fxKeys).on_mouse_down("left", () => this.fxKeys.focus())
      .on_key_down((e, cx) => {
        const k = e.key;
        if (k === "down" || k === "up") {
          if (!rows.length) return;
          x.sel = Math.max(0, Math.min(rows.length - 1, x.sel + (k === "down" ? 1 : -1)));
          this.fxScroll.scroll_to_item(x.sel);
        } else if (k === "enter" && rows[x.sel]) this.fxEnter(x, rows[x.sel], cx);
        else if (k === "backspace") this.fxUp(x, cx);
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(v_flex().flex_none().px(10).py(8).gap(8).child(crumb).when(folders.length > 0, (el) => el.child(chips)))
      .child(v_flex().flex_none().border_t(1).border_color(line)
        .when(Boolean(x.error), (el) => el.child(status(x.tone, x.error)))
        .when(!x.path && x.reading, (el) => el.child(status("refreshing", t("fx.reading"))))
        .when(Boolean(x.path) && !rows.some((r) => !r.up), (el) => el.child(div().px(10).py(8).text_size(11.5).text_color(th.dim).child(t("fx.empty"))))
        .child(v_flex().id(`${id}-rows`).max_h(ROW_H * ROWS_SHOWN).overflow_y_scrollbar().track_scroll(this.fxScroll).children(rowEls)))
      .child(h_flex().flex_none().px(10).py(8).gap(8).items_center().border_t(1).border_color(line)
        .child(x.reading && x.path ? h_flex().gap(5).items_center().child(mark("refreshing", 11)).child(div().text_size(11).text_color(th.dim).child(t("fx.reading")))
          : div().text_size(11).text_color(th.dim).child(x.path ? count : ""))
        .when(hiddenN > 0, (el) => el.child(button(`${id}-hidden`, x.hidden ? t("fx.hideHidden") : t("fx.showHidden"), (cx) => { x.hidden = !x.hidden; x.sel = -1; cx.notify(); },
          { kind: "ghost", sm: true, icon: x.hidden ? "eye-off" : "eye" })))
        .child(div().flex_1())
        .child(button(`${id}-close`, t("fx.close"), onClose, { kind: "ghost", sm: true }))
        .child(button(`${id}-use`, target ? t("fx.use", { folder: useText.length > 40 ? `…${useText.slice(-39)}` : useText }) : t("fx.useNone"),
          (cx) => onUse(target, x.home, cx), { kind: "primary", sm: true, off: !target, why: x.error ?? t("fx.reading") })));
  },
};
