// Notifications for the islands layout (root "toast": "islands-toast"): Herdr's own and every notify().
// A tinted level icon, the title and body, a copyable command for machine logins, a mono block for
// multi-line output, an Open chip when a click runs an action, and a bar for the time left.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, run, theme } from "herdr";

const TONE = { error: "blocked", warning: "working", success: "ansi2", info: "accent" };

export default class IslandsToast extends View {
  init(_p, cx) {
    this.start = Date.now();
    const timeout = props()?.timeout;
    if (timeout) cx.timer.every(100, (cx) => cx.notify());
  }

  render(cx) {
    const t = theme();
    const p = props() ?? {};
    const busy = (p.title ?? "").endsWith("…");
    const level = busy ? "busy" : TONE[p.level] ? p.level : "info";
    const tone = busy ? t.done : t[TONE[level]] ?? t.accent;
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    const lines = !login && (p.body ?? "").includes("\n");
    const left = p.timeout && level !== "error" ? Math.max(0, 1 - (Date.now() - this.start) / p.timeout) : null;
    const text = (value) => (p.fitHeight ? div().whitespace_normal().child(value) : div().truncate().child(value));
    const go = () => { if (p.action?.name) run(p.action.name, p.action.args ?? {}); closeOverlay(p.overlay); };
    const glyph = p.icon
      ? image(p.icon).size(16)
      : svg(`mods/islands-toast/${level}.svg`).size(15).text_color(tone).when(busy, (el) => el.spin(900));
    return h_flex()
      .id("toast")
      .relative()
      .when(p.fitHeight, (el) => el.w_full().min_h(64).flex_none().py(11))
      .when(!p.fitHeight, (el) => el.size_full())
      .pl(12).pr(8).gap(11)
      .items_start()
      .bg(t.popover)
      .border_1()
      .border_color(level === "error" ? t.blocked + "66" : t.border)
      .rounded(12)
      .overflow_hidden()
      .cursor_pointer()
      .on_click(go)
      .child(div().mt(p.fitHeight ? 0 : 11).size(28).flex_none().rounded(8).bg(tone + "26").flex().items_center().justify_center().child(glyph))
      .child(v_flex().flex_1().min_w(0).gap(2).when(!p.fitHeight, (el) => el.pt(11))
        .child(text(login ? `${login[1]} demande une connexion` : p.title ?? "").font_semibold().text_size(13).text_color(t.foreground))
        .when(!login && !lines && Boolean(p.body), (el) => el.child(text(p.body).text_size(12).text_color(t.muted)))
        .when(lines, (el) => el.child(div().mt(4).px(8).py(5).rounded(6).bg(t.foreground + "0d").font_family("JetBrainsMono Nerd Font").text_size(11).text_color(t.muted)
          .whitespace_normal().child(p.body.split("\n").slice(-4).join("\n"))))
        .when(Boolean(login), (el) => el.child(h_flex().mt(5).gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().px(8).py(4).rounded(6).bg(t.foreground + "0d").font_family("JetBrainsMono Nerd Font").text_size(11.5).text_color(t.muted).child(command))
          .child(div().id("toast-login-copy").flex_none().px(9).py(4).rounded(7).bg(t.raised).text_size(11.5).font_semibold().text_color(t.foreground)
            .cursor_pointer().hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
            .child(this.copied ? "Copié" : "Copier"))))
      )
      .when(Boolean(p.action?.name), (el) => el.child(div().mt(p.fitHeight ? 0 : 11).flex_none().px(9).py(3).rounded(7).bg(t.accent).text_size(11.5).font_semibold().text_color(t.background).child("Ouvrir")))
      .child(div().id("toast-close").mt(p.fitHeight ? 0 : 8).size(22).flex_none().rounded(6).flex().items_center().justify_center().text_color(t.dim)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => { cx.stop_propagation(); closeOverlay(p.overlay); })
        .child(svg("mods/islands-toast/close.svg").size(12)))
      .when(left !== null, (el) => el.child(div().absolute().bottom(0).left(0).h(2).w_full().child(div().h_full().w(`${Math.round(left * 100)}%`).bg(tone))));
  }
}
