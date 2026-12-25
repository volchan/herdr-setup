import { View, div, image } from "gpui-kit";
import { v_flex, Editor, EditorState, TextView } from "gpui-base";
import { shared, exec, readTextFile, theme, settings, props, appHome, checking } from "herdr";
import { t as tr, loadStrings } from "./i18n.js";
import { sshTarget, download } from "./ssh.js";
import * as fs from "fs/promises";

/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {{ file?: string, on?: string | null }} ViewerProps props(): an absolute path, and the machine it is on (null: here) */
/** @typedef {"loading" | "error" | "image" | "markdown" | "code"} Kind what the pane shows */

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
/** @param {Color} c @returns {Color} */
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return `${c}${Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0")}`;
};


// A file in a pane, opened by the file tree: highlighted text, rendered markdown or an image.
// Props: { file: absolute path, on: machine name or null }.
/** @type {Record<string, string>} extensions highlighted as another language */
const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", cjs: "js", toml: "yaml", yml: "yaml", jsonc: "json", svelte: "html", vue: "html", htm: "html", sh: "bash", zsh: "bash" };
const IMAGES = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg", "avif"]);
const MARKDOWN = new Set(["md", "markdown", "mdx"]);
/** @param {string} file @returns {string} its extension, lower case ("txt" without a dot) */
const extOf = (file) => (file.includes(".") ? file.split(".").pop().toLowerCase() : "txt");
/** @param {string} name a staged copy's name, "<random>-<ms in base 36>.<ext>" @returns {number} when it was made, ms (NaN for another name) */
const madeAt = (name) => parseInt(name.split(".")[0].split("-").pop(), 36);

export default class FileViewer extends View {
  /**
   * @param {import("gpui-shell").Props | undefined} _p
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_p, cx) {
    /** @type {Kind} */
    this.kind = "loading";
    /** @type {string | null} */
    this.error = null;
    /** @type {string | null} the file's text (code, markdown) */
    this.value = null;
    /** @type {import("gpui-base").EditorState | null} */
    this.code = null;
    /** @type {string | null} the staged picture, relative to the Herdr home */
    this.image = null;
    /** @type {string | null} the staged picture's absolute path, removed on close */
    this.staged = null;
    if (checking()) return;
    this.load(cx);
  }

  /** @param {import("gpui-kit").AsyncContext} cx */
  load(cx) {
    const { file, on } = /** @type {ViewerProps} */ (props() ?? {});
    cx.spawn(async (cx) => {
      await loadStrings();
      if (!file) { this.kind = "error"; this.error = tr("noFile"); cx.notify(); return; }
      const ext = extOf(file);
      try {
        if (IMAGES.has(ext)) {
          // image() only takes paths under the Herdr home: copy a local picture there, fetch a remote one
          this.image = await this.stage(file, on, ext);
          this.kind = "image";
        } else {
          /** @type {string | null} */
          let text = null;
          try { text = await readTextFile(file, { on }); } catch {}
          // macOS keeps Downloads, Documents and Desktop closed to the window app: herdr-core reads them
          if (text === null && !on) { const r = await exec("hc", ["exec", "cat", file]); if (r.code === 0) text = r.stdout; }
          if (text === null) throw new Error(tr("gone"));
          if (text.includes("\0")) throw new Error(tr("binary"));
          this.value = text.length > 400000 ? text.slice(0, 400000) + "\n" + tr("truncated") : text;
          if (MARKDOWN.has(ext)) this.kind = "markdown";
          else {
            const t = /** @type {Theme} */ (theme());
            this.code = EditorState.new({ language: LANG[ext] ?? ext, readonly: true, value: this.value,
              font_family: /** @type {string} */ (settings().font_family), font_size: 12,
              syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 } });
            this.kind = "code";
          }
        }
      } catch (e) { this.kind = "error"; this.error = String(/** @type {Error} */ (e)?.message ?? e); }
      cx.notify();
    });
  }

  /**
   * Copies a picture under the Herdr home, where image() can read it.
   * @param {string} file
   * @param {string | null | undefined} on
   * @param {string} ext
   * @returns {Promise<string>} its path, relative to the Herdr home
   */
  async stage(file, on, ext) {
    const dir = `${appHome()}/data/file-viewer`, now = Date.now();
    const rel = `data/file-viewer/${Math.random().toString(36).slice(2, 10)}-${now.toString(36)}.${ext}`, abs = `${appHome()}/${rel}`;
    await fs.mkdir(dir, { recursive: true });
    // copies left by panes that never got to clean up (a crash, a quit): the name ends with when it was made
    fs.readdir(dir).then((names) => Promise.all(names
      .filter((n) => now - madeAt(n) > 86400000)
      .map((n) => fs.unlink(`${dir}/${n}`).catch(() => {})))).catch(() => {});
    this.staged = abs;
    if (!on) {
      // through herdr-core: macOS keeps Downloads, Documents and Desktop closed to the window app
      const r = await exec("hc", ["exec", "cp", "-f", file, abs]);
      if (r.code !== 0) throw new Error(r.stderr.trim());
      return rel;
    }
    const target = await sshTarget(on);
    if (!target) throw new Error(tr("noSshTarget", { machine: on }));
    const r = await download(on, target, file, abs);
    if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || tr("scpFailed"));
    return rel;
  }

  // The picture's copy goes with its pane.
  /** @returns {Promise<void>} */
  async close() {
    if (this.staged) await fs.unlink(this.staged).catch(() => {});
  }

  render() {
    const t = /** @type {Theme} */ (theme()), { file } = /** @type {ViewerProps} */ (props() ?? {});
    /** @param {string} text @param {Color} [color] */
    const note = (text, color) => div().p(14).text_size(12.5).text_color(color ?? t.dim).child(text);
    let body;
    if (this.kind === "code") body = Editor.new(this.code).flex_1().min_h(0);
    else if (this.kind === "markdown") body = div().id("fv-md").flex_1().min_h(0).overflow_y_scrollbar().px(16).py(12).child(TextView.markdown("fv-md-text", this.value).selectable(true));
    else if (this.kind === "image") body = div().id("fv-img").flex_1().min_h(0).flex().items_center().justify_center().p(12).overflow_hidden().child(image(this.image).size_full());
    else body = note(this.kind === "error" ? this.error : tr("loading"), this.kind === "error" ? t.ansi1 : t.dim);
    return v_flex().size_full().min_h(0).bg(islandFill(t.chrome)).text_color(t.foreground)
      .child(div().h(24).flex_none().px(12).flex().items_center().text_size(11).text_color(t.dim).truncate().child(file ?? ""))
      .child(body);
  }
}
