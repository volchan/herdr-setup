import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, layout, run, appHome, closeOverlay } from "herdr";

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const FITS = [["cover", "Fill"], ["contain", "Fit"]];

const current = () => {
  const bg = layout()?.background;
  return bg && typeof bg === "object" && bg.image ? { image: bg.image, fit: bg.fit ?? "cover" } : null;
};

function apply(background) {
  const next = JSON.parse(JSON.stringify(layout()));
  next.background = background;
  run("layout.set", { layout: next });
}

export default class BackgroundSettings extends View {
  problem = null;
  busy = false;

  choose(cx) {
    cx.spawn(async (cx) => {
      try {
        const r = await exec("osascript", ["-e", 'POSIX path of (choose file of type {"public.image"} with prompt "Background image")'], { timeout: 300000 });
        const src = r.code === 0 ? r.stdout.trim() : "";
        if (src) {
          if (!IMAGE_EXT.test(src)) throw new Error("Pick a png, jpg, webp, gif, bmp or avif image");
          this.busy = true; this.problem = null; cx.notify();
          const ext = src.split(".").pop().toLowerCase();
          const rel = `backgrounds/bg-${Date.now().toString(36)}.${ext}`;
          await exec("mkdir", ["-p", `${appHome()}/backgrounds`]);
          const c = await exec("hc", ["exec", "cp", "-f", src, `${appHome()}/${rel}`], { timeout: 60000 });
          if (c.code !== 0) throw new Error((c.stderr || "Copy failed").trim().split("\n").pop());
          const old = current()?.image;
          apply({ image: rel, fit: current()?.fit ?? "cover" });
          if (old && old !== rel && old.startsWith("backgrounds/bg-")) exec("rm", ["-f", `${appHome()}/${old}`]);
        }
      } catch (e) { this.problem = String(e?.message ?? e); }
      this.busy = false;
      cx.notify();
    });
  }

  fit(fit) {
    const c = current();
    if (c) apply({ image: c.image, fit });
  }

  remove() {
    const old = current()?.image;
    apply("canvas");
    if (old && old.startsWith("backgrounds/bg-")) exec("rm", ["-f", `${appHome()}/${old}`]);
  }

  render() {
    const t = theme(), c = current(), close = () => closeOverlay(props().overlay);
    const button = (id, label, onClick, primary) => div().id(id).h(32).px(14).flex().items_center().rounded(8).cursor_pointer().text_size(12.5)
      .bg(primary ? t.accent : t.raised).text_color(primary ? t.accent_foreground ?? t.background : t.foreground).hover((s) => s.bg(primary ? t.accent : t.hover)).on_click(onClick).child(label);
    const seg = ([key, label]) => {
      const on = c?.fit === key;
      return div().id(`bg-fit-${key}`).h(28).px(12).flex().items_center().rounded(7).cursor_pointer().text_size(12.5)
        .bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted).hover((s) => s.bg(t.hover))
        .on_click(() => this.fit(key)).child(label);
    };
    return v_flex().id("bg-settings").size_full().min_h(0).p(16).gap(12).bg(t.popover ?? t.surface).text_color(t.foreground)
      .child(h_flex().items_center().justify_between()
        .child(div().text_size(14).font_bold().child("Background"))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim)
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => close()).child(svg("mods/background-settings/x.svg").size(14).text_color(t.dim))))
      .child(div().h(160).flex_none().rounded(10).overflow_hidden().border_1().border_color(t.border).bg(t.canvas ?? t.background)
        .child(c ? image(c.image).size_full() : div().size_full().flex().items_center().justify_center().text_size(12.5).text_color(t.dim).child("No image: plain theme color")))
      .child(h_flex().gap(8).items_center()
        .child(div().text_size(12).text_color(t.dim).w(60).child("Fit"))
        .children(FITS.map(seg)))
      .when(Boolean(this.problem), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(this.problem)))
      .child(div().flex_1())
      .child(h_flex().gap(8).justify_end()
        .when(Boolean(c), (el) => el.child(button("bg-remove", "Remove", () => this.remove())))
        .child(button("bg-choose", this.busy ? "Copying…" : "Choose image…", (_e, cx) => { if (!this.busy) this.choose(cx); }, true)));
  }
}
