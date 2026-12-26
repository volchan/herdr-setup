import { div, image } from "gpui-kit";
import { v_flex, h_flex, Slider, SliderTrack, SliderIndicator, SliderThumb, SliderState } from "gpui-base";
import { exec, hc, layout, appHome, run, shared, setShared, readTextFile, writeTextFile, pickFiles } from "herdr";
import { t } from "./i18n.js";
import { windows, tool, lastLine } from "./setup.js";
import { failure } from "./herd.js";

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Color} Color */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./herd.js").ExecResult} ExecResult */
/** @typedef {import("gpui-kit").Length} Length */
/** @typedef {import("./main.js").SectionView} SectionView */
/** @typedef {import("./main.js").StateMark} StateMark */

/** The current wallpaper: an image under the app's home and its fit. @typedef {{ image: string, fit: string }} Wallpaper */
/** The layout's background: an image with its fit, or the theme colour ("canvas"). @typedef {Wallpaper | "canvas"} Background */
/** The layout, as far as this page reads it. @typedef {{ background?: string | { image?: string, fit?: string }, hidden?: boolean, id?: string, children?: LayoutTree[] }} LayoutTree */
/** An error card's words; opacity: the opacity's save failed. @typedef {{ title: string, text: string, detail?: string, opacity?: boolean }} WpError */
/**
 * The Appearance section's fields on the view.
 * @typedef {object} WallpaperState
 * @property {string | null} wpBusy the name of the image being copied
 * @property {boolean} wpSaving a layout write is under way
 * @property {WpError | null} wpError
 * @property {boolean} wpOver files are dragged over the preview
 * @property {Promise<unknown>} opChain the opacity's saves, one after another
 * @property {import("gpui-base").SliderState} opacity
 * @property {boolean} [pressedHere]
 * @property {boolean} [pressedOut]
 * @property {string | null} [measuring] the image whose previews are being made
 */

// Volchan's Herd's Appearance section: the wallpaper (image, fit, previews, the layout write) and the islands' opacity.

// The wallpaper is the layout's background: an image copied into backgrounds/ (with its fit), else the theme colour.
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;
// The images this page copied into backgrounds/: the only ones it may delete (never the setup's own wallpaper).
const COPIES = "volchan-herd.wallpaperCopies";
/** @returns {Wallpaper | null} */
export const wallpaper = () => {
  const bg = /** @type {LayoutTree | null} */ (layout())?.background;
  return bg && typeof bg === "object" && bg.image ? { image: bg.image, fit: bg.fit ?? "cover" } : null;
};
// The previews' shape (16:9) and size: kept as they were, their file names carry it.
export const PREVIEW_W = 860, PREVIEW_H = 484, PREVIEW_MAX = 640;
/** @param {string} path @returns {string} */
const fileName = (path) => path.split(/[\\/]/).pop();
// Small copies per image ("cover" cropped to the preview's shape, "fit" whole): the full-size image is never drawn here.
const PREVIEW_PX = [PREVIEW_W * 2, PREVIEW_H * 2];
/** @param {string} image @param {"cover" | "fit"} kind @returns {string} */
const previewOf = (image, kind) => `backgrounds/previews/${fileName(image).replace(/\.[^.]+$/, "")}-${kind}-${PREVIEW_PX.join("x")}.jpg`;
// Prints the image's "width height", then makes both previews unless they exist. "$1[0]": an animated GIF's first frame.
const SHRINK_SH = String.raw`W=$4 H=$5 m=
if command -v sips >/dev/null; then s=$(sips -g pixelWidth -g pixelHeight "$1" 2>/dev/null | awk '/pixelWidth/ { w = $2 } /pixelHeight/ { h = $2 } END { print w, h }')
else m=$(command -v magick || command -v convert) || exit 1; s=$("$m" "$1[0]" -format "%w %h" info:) || exit 1; fi
set -- "$1" "$2" "$3" $(echo "$s" | awk -v W="$W" -v H="$H" '$1 > 0 && $2 > 0 { a = W / $1; b = H / $2; k = a > b ? a : b; f = a < b ? a : b; if (f > 1) f = 1
  cw = $1 * k; ch = $2 * k; fw = int($1 * f + 0.5); fh = int($2 * f + 0.5)
  print $1, $2, int(cw) + (cw > int(cw)), int(ch) + (ch > int(ch)), (fw > 1 ? fw : 1), (fh > 1 ? fh : 1) }')
[ -n "$9" ] || exit 1
echo "$4 $5"
[ -s "$2" ] && [ -s "$3" ] && exit 0
mkdir -p "$(dirname "$2")"
if [ -z "$m" ]; then sips -s format jpeg -s formatOptions 82 -z "$7" "$6" "$1" --out "$2" >/dev/null && sips -c "$H" "$W" "$2" >/dev/null && sips -s format jpeg -s formatOptions 82 -z "$9" "$8" "$1" --out "$3" >/dev/null
else "$m" "$1[0]" -resize "$6x$7!" -gravity center -extent "$W"x"$H" -quality 82 "$2" && "$m" "$1[0]" -resize "$8x$9!" -quality 82 "$3"; fi`;
const SHRINK_PS = `param($src, $cover, $fit)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$s = [System.Drawing.Image]::FromFile($src)
$w = $s.Width; $h = $s.Height; "$w $h"
if ((Test-Path -LiteralPath $cover) -and (Test-Path -LiteralPath $fit)) { $s.Dispose(); exit 0 }
[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($cover))
function Shrink($bw, $bh, $dw, $dh, $p) { $b = New-Object System.Drawing.Bitmap([int]$bw, [int]$bh); $g = [System.Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.DrawImage($s, [int](($bw - $dw) / 2), [int](($bh - $dh) / 2), [int]$dw, [int]$dh); $b.Save($p, [System.Drawing.Imaging.ImageFormat]::Jpeg); $g.Dispose(); $b.Dispose() }
$k = [Math]::Max(${PREVIEW_PX[0]} / $w, ${PREVIEW_PX[1]} / $h); $f = [Math]::Min([Math]::Min(${PREVIEW_PX[0]} / $w, ${PREVIEW_PX[1]} / $h), 1)
$fw = [Math]::Max(1, [Math]::Round($w * $f)); $fh = [Math]::Max(1, [Math]::Round($h * $f))
Shrink ${PREVIEW_PX[0]} ${PREVIEW_PX[1]} ([Math]::Ceiling($w * $k)) ([Math]::Ceiling($h * $k)) $cover; Shrink $fw $fh $fw $fh $fit; $s.Dispose()`;
// powershell -Command joins its arguments into one script: values go in as a script block's parameters, quoted.
/** @param {unknown} v @returns {string} */
const psq = (v) => `'${String(v).replace(/['‘’‚‛]/g, "$&$&")}'`;
/** @param {string} script @param {string[]} args @param {number} [timeout] @returns {Promise<ExecResult>} */
export const ps = (script, args, timeout = 60000) => exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", `& { ${script} } ${args.map(psq).join(" ")}`], { timeout });
// Windows has no mkdir / cp / rm on exec's PATH: .NET there.
/** @param {string} src @param {string} dest @returns {Promise<ExecResult>} */
const copyFile = (src, dest) => (windows()
  ? ps("param($s, $d) [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($d)); [IO.File]::Copy($s, $d, $true)", [src, dest])
  : exec("mkdir", ["-p", dest.replace(/\/[^/]*$/, "")]).catch(() => /** @type {null} */ (null)).then(() => hc(["exec", "cp", "-f", src, dest])));
/** @param {string[]} rels paths under the app's home @returns {Promise<unknown>} */
const removeFiles = (rels) => (windows()
  ? ps("foreach ($p in $args) { Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue }", rels.map((f) => `${appHome()}/${f}`))
  : exec("rm", ["-f", ...rels.map((f) => `${appHome()}/${f}`)])).catch(() => {});
// Every image's ratio once its previews exist, 0 after a failure: the current wallpaper's stays while a new one is made.
const PREVIEWS = "volchan-herd.wallpaperPreviews";
/** @type {Record<string, number>} */
const retryAt = {};
/** @param {string} image @returns {Promise<boolean>} */
async function makePreviews(image) {
  const src = `${appHome()}/${image}`, cover = `${appHome()}/${previewOf(image, "cover")}`, fit = `${appHome()}/${previewOf(image, "fit")}`;
  const r = await (windows() ? ps(SHRINK_PS, [src, cover, fit])
    : tool("sh", ["-c", SHRINK_SH, "sh", src, cover, fit, ...PREVIEW_PX.map(String)], { timeout: 60000 })).catch(() => /** @type {null} */ (null));
  const [w, h] = r?.code === 0 ? r.stdout.trim().split(/\s+/).map(Number) : [];
  const ok = w > 0 && h > 0;
  // After a failure the image is tried again only every 10 min.
  if (!ok) retryAt[image] = Date.now() + 600000;
  setShared(PREVIEWS, { .../** @type {Record<string, number> | null} */ (shared(PREVIEWS) ?? {}), [image]: ok ? w / h : 0 });
  return ok;
}
/** @param {Wallpaper | null} c @returns {number | null} */
const ratioOf = (c) => (c && /** @type {Record<string, number> | null} */ (shared(PREVIEWS))?.[c.image]) || null;
/** @param {Wallpaper | null} c @returns {boolean} */
const noPreview = (c) => Boolean(c) && /** @type {Record<string, number> | null} */ (shared(PREVIEWS))?.[c.image] === 0;
// An old wallpaper's previews always go (its file only when this page copied it in), once the layout no longer uses it.
/** @param {string} image @returns {void} */
function dropWallpaper(image) {
  const copies = /** @type {string[] | null} */ (shared(COPIES)) ?? [], own = copies.includes(image);
  removeFiles([...(own ? [image] : []), previewOf(image, "cover"), previewOf(image, "fit")]);
  if (own) setShared(COPIES, copies.filter((x) => x !== image));
  const { [image]: _gone, ...rest } = /** @type {Record<string, number> | null} */ (shared(PREVIEWS)) ?? {};
  setShared(PREVIEWS, rest);
}
// A #rrggbb colour at an opacity (0..1), as the islands draw their fill (islands-workspace-chrome's fade).
/** @param {Color} c @param {number} o @returns {Color} */
const fade = (c, o) => (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c) ? c : /** @type {Color} */ (c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0")));

// Whole-layout writes take turns with islands-workspace-chrome's (its writeLayout) through this shared lock: each
// writes from the layout() it reads after taking it, and holds it until layout() shows its write.
const LAYOUT_LOCK = "layout.lock";
/** @template T @param {Context} cx @param {() => Promise<T>} fn @returns {Promise<T>} */
async function withLayoutLock(cx, fn) {
  for (;;) {
    const l = /** @type {{ id: string, until: number } | null} */ (shared(LAYOUT_LOCK));
    if (!l || l.until < Date.now()) break;
    await cx.sleep(200);
  }
  const id = `volchan-herd-${Date.now()}-${Math.random()}`;
  setShared(LAYOUT_LOCK, { id, until: Date.now() + 40000 });
  try { return await fn(); } finally { if (/** @type {{ id: string } | null} */ (shared(LAYOUT_LOCK))?.id === id) setShared(LAYOUT_LOCK, null); }
}

// The islands layout nests deeper than a host call takes (16 levels): it goes through the herdr-app CLI.
// layout.set saves the file, so runtime hides (a block hiding itself) are put back after a save, not saved.
/** @param {Background} background @returns {Promise<void>} */
async function setBackground(background) {
  /** @type {LayoutTree} */
  const next = JSON.parse(JSON.stringify(layout()));
  /** @type {string[]} */
  const hidden = [];
  next.background = background;
  const walk = (/** @type {LayoutTree} */ n) => { if (n.hidden) { hidden.push(n.id); delete n.hidden; } (n.children ?? []).forEach(walk); };
  walk(next);
  const r = await exec("herdr-app", ["do", "layout.set", JSON.stringify({ layout: next })], { timeout: 30000 });
  if (r.code !== 0) throw new Error(lastLine(r));
  for (const id of hidden) run("layout.hide", { id });
}

// layout() follows the saved file a moment later: true once it shows that image (undefined: the theme colour).
/** @param {string | undefined} image @param {Context} cx @returns {Promise<boolean>} */
async function layoutShows(image, cx) {
  for (let i = 0; i < 30; i++) {
    if (/** @type {{ background?: { image?: string } } | null} */ (layout())?.background?.image === image) return true;
    await cx.sleep(100);
  }
  return false;
}


// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {void} */
  initWallpaper() {
    this.wpBusy = null; this.wpSaving = false; this.wpError = null; this.wpOver = false; this.opChain = Promise.resolve();
    this.opacity = SliderState.new({ min: 40, max: 100, step: 5, value: Math.round((/** @type {number | null} */ (shared("islands.opacity")) ?? 1) * 100) });
    this.opacity.on("change", (_v, cx) => cx.notify());
    this.opacity.on("release", (v, cx) => this.saveOpacity(/** @type {number} */ (v), cx));
  },

  // One layout write at a time (image, fit, theme colour); `make` gives the new background or throws the error to show.
  // The old image and its previews go once the layout shows the new value and still does a moment later (no other
  // write put the old one back); a new image that didn't make it goes.
  /** @this {VolchanHerd} @param {Context} cx @param {() => Background | Promise<Background>} make @param {string | null} [copying] the image's name while it is copied @returns {void} */
  writeWallpaper(cx, make, copying = null) {
    if (this.wpSaving) return;
    this.wpSaving = true; this.wpBusy = copying; this.wpError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      /** @type {string | undefined} */
      let old;
      /** @type {string | undefined} */
      let image;
      let shown = false;
      /** @type {WpError | null} */
      let error = null;
      try {
        const background = await make();
        image = typeof background === "object" ? background?.image : undefined;
        await withLayoutLock(cx, async () => {
          old = wallpaper()?.image;
          await setBackground(background);
          shown = await layoutShows(image, cx);
        });
      } catch (e) { error = /** @type {WpError} */ (e)?.title ? /** @type {WpError} */ (e) : { title: t("wp.error.save"), text: t("wp.error.saveText"), detail: String(/** @type {Error} */ (e)?.message ?? e) }; }
      if (error && image && image !== old && /** @type {{ background?: { image?: string } } | null} */ (layout())?.background?.image !== image) dropWallpaper(image);
      this.wpSaving = false; this.wpBusy = null; this.wpError = error;
      cx.notify();
      if (error || !shown || !old || old === image) return;
      await cx.sleep(2000);
      if (/** @type {{ background?: { image?: string } } | null} */ (layout())?.background?.image !== old) dropWallpaper(old);
    });
  },

  // A picked or dropped file: copied into backgrounds/, its previews made, then the layout points at it.
  /** @this {VolchanHerd} @param {string} src @param {Context} cx @returns {void} */
  useImage(src, cx) {
    if (this.wpSaving) return;
    const name = fileName(src);
    if (!IMAGE_EXT.test(src)) { this.wpError = { title: t("wp.error.notImage", { name }), text: t("wp.error.notImageText") }; cx.notify(); return; }
    const rel = `backgrounds/bg-${Date.now().toString(36)}.${src.split(".").pop().toLowerCase()}`;
    this.writeWallpaper(cx, async () => {
      const c = await copyFile(src, `${appHome()}/${rel}`).catch(failure);
      if (c.code !== 0) {
        removeFiles([rel]);
        throw { title: t("wp.error.copy", { name }), text: t("wp.error.copyText"), detail: lastLine(c) };
      }
      setShared(COPIES, [...(/** @type {string[] | null} */ (shared(COPIES)) ?? []), rel]);
      await makePreviews(rel);
      return { image: rel, fit: wallpaper()?.fit ?? "cover" };
    }, name);
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  pickImage(cx) {
    if (this.wpSaving) return;
    cx.spawn(async (cx) => {
      /** @type {string[] | null} */
      let paths = null;
      try { paths = await pickFiles({ prompt: t("wp.pick") }); } catch (e) {
        this.wpError = { title: t("wp.error.picker"), text: t("wp.error.pickerText"), detail: String(/** @type {Error} */ (e)?.message ?? e) };
        cx.notify();
        return;
      }
      if (paths?.[0]) this.useImage(paths[0], cx);
    });
  },

  /** @this {VolchanHerd} @param {string} fit @param {Context} cx @returns {void} */
  setFit(fit, cx) {
    const c = wallpaper();
    if (c && c.fit !== fit) this.writeWallpaper(cx, () => ({ image: c.image, fit }));
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  useTheme(cx) {
    if (wallpaper()) this.writeWallpaper(cx, () => /** @type {Background} */ ("canvas"));
  },

  // islands-workspace-chrome watches this machine's choice (data/, over its settings.json): the islands and the
  // terminals' panel take the new opacity at once, and no mod reloads (a write in mods/ would reload every copy).
  // Saves go one after another; a failed one puts the slider back to the file's value.
  /** @this {VolchanHerd} @param {number} v percent @param {Context} cx @returns {void} */
  saveOpacity(v, cx) {
    const job = this.opChain.then(() => this.writeOpacity(v / 100));
    this.opChain = job.catch(() => {});
    cx.spawn(async (cx) => {
      const r = await job.catch((e) => ({ error: String(/** @type {Error} */ (e)?.message ?? e), now: /** @type {number | undefined} */ (undefined) }));
      if (!r) {
        if (this.wpError?.opacity) { this.wpError = null; cx.notify(); }
        return;
      }
      this.opacity.set_value(Math.round((r.now ?? /** @type {number | null} */ (shared("islands.opacity")) ?? 1) * 100));
      this.wpError = { opacity: true, title: t("wp.error.opacity"), text: t("wp.error.opacityText"), detail: r.error };
      cx.notify();
    });
  },

  // A file changed between the read and the write is read again, once.
  /** @this {VolchanHerd} @param {number} o 0..1 @returns {Promise<{ error: string, now?: number } | null>} null once saved */
  async writeOpacity(o) {
    const path = `${appHome()}/data/islands-workspace-chrome/opacity.json`;
    /** @type {string | null} */
    let error = null;
    /** @type {number | undefined} */
    let now;
    for (let i = 0; i < 2; i++) {
      const raw = await readTextFile(path).catch(() => /** @type {null} */ (null));
      /** @type {{ opacity?: unknown, main_opacity?: unknown }} */
      let s;
      try { s = raw === null ? {} : JSON.parse(raw) ?? {}; } catch (e) { return { error: String(/** @type {Error} */ (e)?.message ?? e) }; }
      now = typeof s.opacity === "number" ? s.opacity : undefined;
      if (s.opacity === o && s.main_opacity === o) return null;
      try { await writeTextFile(path, `${JSON.stringify({ ...s, opacity: o, main_opacity: o }, null, 2)}\n`, raw); return null; } catch (e) { error = String(/** @type {Error} */ (e)?.message ?? e); }
    }
    return { error, now };
  },

  // The window's wallpaper behind small islands drawn at the chosen opacity: what the opacity lets through.
  /** @this {VolchanHerd} @param {Theme} th @param {Wallpaper | null} c @returns {Element} */
  wallpaperPreview(th, c) {
    const fill = fade(th.chrome ?? th.surface, /** @type {number} */ (this.opacity.value()) / 100);
    /** @param {Length} w @param {Color} [color] */
    const bar = (w, color) => div().h(4).mx(6).mt(6).rounded(2).w(w).bg(color ?? `${th.foreground}24`);
    /** @param {Length} l @param {Length} tp @param {Length} w @param {Length} h @param {Element[]} bars */
    const isl = (l, tp, w, h, ...bars) => div().absolute().left(l).top(tp).w(w).h(h).rounded(6).bg(fill).border_1().border_color(th.border).children(bars);
    const pill = () => h_flex().absolute().left(10).bottom(10).h(24).px(10).gap(6).items_center().rounded_full().bg(fill).border_1().border_color(th.border).text_size(11.5);
    return div().id("vh-wp-preview").relative().w(this.previewW()).h(Math.round(this.previewW() * PREVIEW_H / PREVIEW_W)).flex_none().rounded(10).overflow_hidden().border_1().border_color(`${th.foreground}24`).bg(th.canvas ?? th.background)
      .on_mouse_down("left", () => { this.pressedHere = true; })
      // A press elsewhere in the window (the opacity slider) drags no file either.
      .on_mouse_down_out(() => { this.pressedOut = true; })
      .on_window_mouse_up("left", (_e, cx) => { this.pressedHere = this.pressedOut = false; if (this.wpOver) { this.wpOver = false; cx.notify(); } })
      // No event says that files are dragged over: a move with the button held that didn't start in the window is one.
      .on_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.pressedHere = this.pressedOut = false;
        const over = e.pressed_button === "left" && !this.pressedHere && !this.pressedOut;
        if (over !== this.wpOver) { this.wpOver = over; cx.notify(); }
      })
      .on_hover((h, cx) => { if (!h && this.wpOver) { this.wpOver = false; cx.notify(); } })
      .on_drop((e, cx) => { this.wpOver = false; if (e.paths?.[0]) this.useImage(e.paths[0], cx); else cx.notify(); })
      .when(Boolean(ratioOf(c)), (el) => el.child((c.fit === "contain" ? this.placed(image(previewOf(c.image, "fit")).absolute(), c) : image(previewOf(c.image, "cover")).absolute().left(0).top(0).size_full()).rounded(10)))
      .child(isl("1.5%", "3%", "5%", "94%"))
      .child(isl("8%", "3%", "24%", "9%"))
      .child(isl("8%", "14%", "24%", "83%", bar("60%"), bar("72%"), bar("48%")))
      .child(isl("33.5%", "3%", "40%", "9%"))
      .child(isl("33.5%", "14%", "40%", "83%", bar("40%", `${th.accent}55`), bar("80%"), bar("66%"), bar("74%")))
      .child(isl("75%", "3%", "23.5%", "28%", bar("50%")))
      .child(isl("75%", "33%", "23.5%", "64%", bar("62%"), bar("44%")))
      .when(this.wpOver, (el) => el.child(v_flex().absolute().left(6).top(6).right(6).bottom(6).gap(8).items_center().justify_center().rounded(8)
        .border_2().border_dashed().border_color(th.accent).bg(fade(th.chrome ?? th.surface, 0.8))
        .child(this.ui.icon("upload", 22, th.accent)).child(div().text_size(13).font_semibold().child(t("wp.dropHere")))))
      .when(Boolean(this.wpBusy), (el) => el.child(pill().child(this.ui.mark("working", 12)).child(t("wp.copying", { name: this.wpBusy }))))
      .when(!this.wpBusy && noPreview(c), (el) => el.child(pill().text_size(11).text_color(th.muted).child(t("wp.noPreview"))));
  },

  // An image element always shows the whole picture: sized from its own proportions, it fills (cropped) or fits the preview
  // as the window does.
  /** @this {VolchanHerd} @param {Element} el @param {Wallpaper} c @returns {Element} */
  placed(el, c) {
    const r = ratioOf(c), R = PREVIEW_W / PREVIEW_H;
    if (!r) return el.left(0).top(0).size_full();
    const wide = r > R, k = c.fit === "contain" ? !wide : wide, pct = (/** @type {number} */ x) => /** @type {`${number}%`} */ (`${x * 100}%`);
    return k ? el.top(0).h_full().w(pct(r / R)).left(pct((1 - r / R) / 2)) : el.left(0).w_full().h(pct(R / r)).top(pct((1 - R / r) / 2));
  },

  // The current wallpaper's previews, made once per image and shared, so a reopened window shows them at once.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  measure(cx) {
    const c = wallpaper();
    if (!c || ratioOf(c) || this.measuring === c.image || Date.now() < (retryAt[c.image] ?? 0)) return;
    this.measuring = c.image;
    cx.spawn(async (cx) => { await makePreviews(c.image); this.measuring = null; cx.notify(); });
  },

  /** @this {VolchanHerd} @param {Theme} th @returns {SectionView} */
  appearanceView(th) {
    const { button, lbl, sub, message, mono } = this.ui, c = wallpaper(), saving = this.wpSaving, err = this.wpError;
    let state = c ? t("wp.state.image") : t("wp.state.theme"), tone = th.ansi2;
    /** @type {StateMark} */
    let mark = "success";
    if (this.wpBusy) { state = t("wp.copying", { name: this.wpBusy }); tone = th.working; mark = "working"; }
    else if (err) { state = t("wp.state.unchanged"); tone = th.ansi1; mark = "failed"; }
    const seg = (/** @type {string} */ key) => {
      const on = c?.fit === key;
      return v_flex().id(`vh-wp-fit-${key}`).flex_1().min_w(0).px(8).py(6).gap(2).rounded(6)
        .when(on, (el) => el.bg(`${th.accent}26`))
        .when(!on && Boolean(c) && !saving, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => this.setFit(key, cx)))
        .child(div().text_size(12.5).font_semibold().text_color(on ? th.foreground : th.dim).child(t(`wp.fit.${key}`)))
        .child(div().text_size(11).text_color(th.dim).line_height("14px").child(t(`wp.fit.${key}Text`)));
    };
    const slider = Slider.new(this.opacity).child(SliderTrack.new(this.opacity).flex().items_center().h(16).w_full().cursor_pointer().child(
      SliderIndicator.new(this.opacity).relative().w_full().h(4).rounded(2).bg(`${th.foreground}24`)
        .range_style((fill) => fill.rounded(2).bg(th.accent))
        .child(SliderThumb.new(this.opacity).size(14).rounded(7).bg(th.foreground).ml(-7).mt(-5))));
    const imageCol = v_flex().flex_1().min_w(0).gap(8)
      .child(lbl(t("wp.image")))
      .child(h_flex().gap(8).flex_wrap()
        .child(button("vh-wp-choose", t("wp.choose"), (cx) => this.pickImage(cx), { kind: "soft", icon: "upload", off: saving, why: t("wp.busyWhy") }))
        .when(Boolean(c), (el) => el.child(button("vh-wp-theme", t("wp.theme"), (cx) => this.useTheme(cx), { kind: "ghost", icon: "palette", off: saving, why: t("wp.busyWhy") }))))
      .when(!err, (el) => el.child(sub(t("wp.dropHint")).text_size(11)))
      .when(Boolean(err), (el) => el.child(message(th.ansi1, "failed", err.title, err.text, { detail: err.detail })));
    const labelRow = (/** @type {string} */ label, /** @type {Element} */ right) => h_flex().gap(8).items_center().justify_between().child(lbl(label)).child(right);
    const fitCol = v_flex().flex_1().min_w(0).gap(8)
      .child(labelRow(t("wp.fit"), c ? div() : sub(t("wp.fitWhy")).text_size(11)))
      .child(h_flex().id("vh-wp-fit").gap(4).p(3).rounded(8).bg(`${th.foreground}0a`).children(["cover", "contain"].map(seg))
        .when(!c || saving, (el) => el.opacity(0.45).tooltip(c ? t("wp.busyWhy") : t("wp.fitWhy"))))
      .child(labelRow(t("wp.opacity"), div().font_family(mono).text_size(11).text_color(th.muted).child(t("wp.percent", { n: /** @type {number} */ (this.opacity.value()) }))).mt(6))
      .child(slider)
      .child(sub(t("wp.opacityText")).text_size(11));
    const body = [v_flex().flex_none().gap(16).child(h_flex().justify_center().child(this.wallpaperPreview(th, c))).child(h_flex().gap(18).items_start().child(imageCol).child(fitCol))];
    return { state, tone, mark, body };
  },

};
