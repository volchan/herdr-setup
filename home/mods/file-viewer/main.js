import { View, div, image } from "gpui-kit";
import { v_flex, Editor, EditorState, TextView } from "gpui-base";
import { shared, exec, readTextFile, theme, settings, props, appHome, home, checking, layout } from "herdr";

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = seeThroughOpacity() ?? shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

function seeThroughOpacity() {
  const s = shared("backgrounds.seeThrough");
  if (!s || typeof s !== "object" || s.layout !== shared("layout")) return null;
  const root = layout();
  if (!root || typeof root.background !== "object" || typeof root.background?.image !== "string") return null;
  const o = Number(s.opacity);
  return Number.isFinite(o) && o < 1 ? Math.max(0, o) : null;
}


// A file in a pane, opened by the file tree: highlighted text, rendered markdown or an image.
// Props: { file: absolute path, on: machine name or null }.
const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", cjs: "js", toml: "yaml", yml: "yaml", jsonc: "json", svelte: "html", vue: "html", htm: "html", sh: "bash", zsh: "bash" };
const IMAGES = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg", "avif"]);
const MARKDOWN = new Set(["md", "markdown", "mdx"]);

export default class FileViewer extends View {
  init(_p, cx) {
    this.kind = "loading"; this.error = null; this.value = null; this.code = null; this.image = null;
    if (checking()) return;
    this.load(cx);
  }

  load(cx) {
    const { file, on } = props() ?? {};
    if (!file) { this.kind = "error"; this.error = "No file"; return; }
    const ext = file.includes(".") ? file.split(".").pop().toLowerCase() : "txt";
    cx.spawn(async (cx) => {
      try {
        if (IMAGES.has(ext)) {
          // image() only takes paths under the Herdr home: copy a local picture there, fetch a remote one
          this.image = await this.stage(file, on, ext);
          this.kind = "image";
        } else {
          let text = null;
          try { text = await readTextFile(file, { on }); } catch {}
          // macOS keeps Downloads, Documents and Desktop closed to the window app: herdr-core reads them
          if (text === null && !on) { const r = await exec("hc", ["exec", "cat", file]); if (r.code === 0) text = r.stdout; }
          if (text === null) throw new Error("This file is no longer available");
          if (text.includes("\0")) throw new Error("Binary file · no preview");
          this.value = text.length > 400000 ? text.slice(0, 400000) + "\n… (file truncated)" : text;
          if (MARKDOWN.has(ext)) this.kind = "markdown";
          else {
            const t = theme();
            this.code = EditorState.new({ language: LANG[ext] ?? ext, readonly: true, value: this.value,
              font_family: settings().font_family, font_size: 12,
              syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 } });
            this.kind = "code";
          }
        }
      } catch (e) { this.kind = "error"; this.error = String(e?.message ?? e); }
      cx.notify();
    });
  }

  async stage(file, on, ext) {
    const hash = `${Math.abs([...`${on ?? ""}${file}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7))}-${Date.now().toString(36)}`;
    const rel = `data/file-viewer/${hash}.${ext}`, abs = `${appHome()}/${rel}`;
    await exec("mkdir", ["-p", `${appHome()}/data/file-viewer`]);
    // copies left by panes that never got to clean up (a crash, a quit)
    exec("find", [`${appHome()}/data/file-viewer`, "-type", "f", "-mtime", "+1", "-delete"]).catch(() => {});
    this.staged = abs;
    if (!on) {
      // through herdr-core: macOS keeps Downloads, Documents and Desktop closed to the window app
      const r = await exec("hc", ["exec", "cp", "-f", file, abs]);
      if (r.code !== 0) throw new Error(r.stderr.trim());
      return rel;
    }
    const list = JSON.parse((await exec("hc", ["machine", "ls", "--json"])).stdout).machines ?? [];
    const target = list.find((m) => m.name === on)?.target;
    if (!target) throw new Error(`no ssh target for ${on}`);
    const r = await exec("scp", ["-q", "-o", "BatchMode=yes", "-o", `ControlPath=${home()}/.local/state/herdr-ports/${on}.sock`, "-o", "ControlMaster=no", `${target}:${file}`, abs]);
    if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || "scp failed");
    return rel;
  }

  // The picture's copy goes with its pane.
  async close() {
    if (this.staged) await exec("rm", ["-f", this.staged]);
  }

  render() {
    const t = theme(), { file } = props() ?? {};
    const note = (text, color) => div().p(14).text_size(12.5).text_color(color ?? t.dim).child(text);
    let body;
    if (this.kind === "code") body = Editor.new(this.code).flex_1().min_h(0);
    else if (this.kind === "markdown") body = div().id("fv-md").flex_1().min_h(0).overflow_y_scrollbar().px(16).py(12).child(TextView.markdown("fv-md-text", this.value).selectable(true));
    else if (this.kind === "image") body = div().id("fv-img").flex_1().min_h(0).flex().items_center().justify_center().p(12).overflow_hidden().child(image(this.image).size_full());
    else body = note(this.kind === "error" ? this.error : "Loading…", this.kind === "error" ? t.ansi1 : t.dim);
    return v_flex().size_full().min_h(0).bg(islandFill(t.chrome)).text_color(t.foreground)
      .child(div().h(24).flex_none().px(12).flex().items_center().text_size(11).text_color(t.dim).truncate().child(file ?? ""))
      .child(body);
  }
}
