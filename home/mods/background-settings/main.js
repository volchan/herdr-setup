import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, layout, run, appHome, closeOverlay, window } from "herdr";

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const FITS = [["cover", "Remplir"], ["contain", "Ajuster"]];

const current = () => {
  const bg = layout()?.background;
  return bg && typeof bg === "object" && bg.image ? { image: bg.image, fit: bg.fit ?? "cover" } : null;
};

function apply(background) {
  const next = JSON.parse(JSON.stringify(layout()));
  next.background = background;
  run("layout.set", { layout: next });
}

// Only wallpapers this dialog copied in may be deleted: a layout value like bg-x/../../file must not match.
const OWN = /^backgrounds\/bg-[a-z0-9]+\.[a-z0-9]+$/;

export default class BackgroundSettings extends View {
  problem = null;
  busy = false;

  choose(cx) {
    cx.spawn(async (cx) => {
      try {
        const r = window()?.platform === "windows"
          ? await exec("powershell", ["-NoProfile", "-Command", "Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }; $d = New-Object System.Windows.Forms.OpenFileDialog -Property @{ Title = 'Fond d’’écran'; Filter = 'Images|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.avif' }; if ($d.ShowDialog($o) -eq 'OK') { $d.FileName }"], { timeout: 300000 })
          : await exec("osascript", ["-e", 'POSIX path of (choose file of type {"public.image"} with prompt "Fond d’écran")'], { timeout: 300000 });
        const src = r.code === 0 ? r.stdout.trim() : "";
        if (src) {
          if (!IMAGE_EXT.test(src)) throw new Error("Choisis une image png, jpg, webp, gif, bmp ou avif");
          this.busy = true; this.problem = null; cx.notify();
          const ext = src.split(".").pop().toLowerCase();
          const rel = `backgrounds/bg-${Date.now().toString(36)}.${ext}`;
          await exec("mkdir", ["-p", `${appHome()}/backgrounds`]);
          const c = await exec("hc", ["exec", "cp", "-f", src, `${appHome()}/${rel}`], { timeout: 60000 });
          if (c.code !== 0) throw new Error((c.stderr || "La copie a échoué").trim().split("\n").pop());
          const old = current()?.image;
          apply({ image: rel, fit: current()?.fit ?? "cover" });
          if (old && old !== rel && OWN.test(old)) exec("rm", ["-f", `${appHome()}/${old}`]);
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
    if (old && OWN.test(old)) exec("rm", ["-f", `${appHome()}/${old}`]);
  }

  render() {
    const t = theme(), c = current(), close = () => closeOverlay(props().overlay);
    const button = (id, label, kind, onClick) => div().id(id).h(30).px(14).flex().items_center().justify_center().rounded(8).cursor_pointer().text_size(12.5).font_semibold()
      .bg(kind === "primary" ? t.accent : t.foreground + "12")
      .text_color(kind === "primary" ? t.accent_foreground ?? t.background : kind === "danger" ? t.ansi1 : kind === "quiet" ? t.dim : t.foreground)
      .hover((s) => s.opacity(0.88)).on_click(onClick).child(label);
    const seg = ([key, label]) => {
      const on = c?.fit === key;
      return div().id(`bg-fit-${key}`).flex_1().h(26).flex().items_center().justify_center().rounded(6).text_size(12.5).font_semibold()
        .when(on, (el) => el.bg(t.accent + "26").text_color(t.foreground))
        .when(!on, (el) => el.text_color(t.dim).when(Boolean(c), (el) => el.cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click(() => this.fit(key))))
        .child(label);
    };
    return v_flex().id("bg-settings").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground)
      .child(h_flex().px(16).pt(14).items_center().gap(10)
        .child(div().size(28).flex_none().rounded(8).bg(t.accent + "26").flex().items_center().justify_center().child(svg("mods/background-settings/image.svg").size(15).text_color(t.accent)))
        .child(div().flex_1().text_size(14.5).font_semibold().child("Fond d'écran"))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip("Fermer").on_click(() => close()).child("Esc")))
      .child(h_flex().flex_1().min_h(0).px(16).py(12).gap(14).items_start()
        .child(div().w(190).h(110).flex_none().rounded(10).overflow_hidden().border_1().border_color(t.foreground + "24").bg(t.canvas ?? t.background)
          .child(c ? image(c.image).size_full() : div().size_full().flex().items_center().justify_center().text_size(11.5).text_color(t.dim).child("Couleur du thème")))
        .child(v_flex().flex_1().min_w(0).gap(8)
          .child(div().text_size(10.5).font_semibold().text_color(t.dim).child("Ajustement"))
          .child(h_flex().gap(4).p(3).rounded(8).bg(t.foreground + "0a").children(FITS.map(seg)))
          .child(button("bg-choose", this.busy ? "Copie…" : "Choisir une image…", "ghost", (_e, cx) => { if (!this.busy) this.choose(cx); }))
          .child(c ? button("bg-plain", "Couleur unie du thème", "quiet", () => this.remove())
            : div().h(30).flex().items_center().justify_center().rounded(8).bg(t.accent + "1a").text_size(12.5).text_color(t.accent).child("Couleur unie du thème"))
          .when(Boolean(this.problem), (el) => el.child(div().text_size(11.5).text_color(t.ansi1).child(this.problem)))))
      .child(h_flex().px(16).py(12).gap(8).justify_end().border_t(1).border_color(t.foreground + "14")
        .when(Boolean(c), (el) => el.child(button("bg-remove", "Retirer", "danger", () => this.remove())))
        .child(button("bg-done", "Terminé", "primary", () => close())));
  }
}
