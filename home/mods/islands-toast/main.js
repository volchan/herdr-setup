// Notifications for the islands layout (root "toast": "islands-toast"): Herdr's own and every notify().
// A tinted level icon, the title and body, a copyable command for machine logins, a mono block for
// multi-line output, an Ouvrir button when a click runs an action, and a bar for the time left. Same look as the calendar alerts.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, run, theme, checking } from "herdr";
import { t as tr, loadStrings } from "./i18n.js";

const TONE = { error: "blocked", warning: "working", success: "ansi2", info: "accent" };
const STATE = { error: "failed", warning: "warning", success: "success", info: "info", busy: "working" };

export default class IslandsToast extends View {
  init(_p, cx) {
    this.start = Date.now();
    if (!checking()) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    const timeout = props()?.timeout;
    // The bar slides natively between once-a-second targets.
    if (timeout) { cx.timer.after(100, (cx) => cx.notify()); cx.timer.every(1000, (cx) => cx.notify()); } // the first: the bar starts sliding at once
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
    // Each target is where the bar should be when the next one comes, a second later (the first draw: where it is now).
    const ahead = this.barDrawn ? 1000 : 0;
    const left = p.timeout && level !== "error" ? Math.max(0, 1 - (Date.now() + ahead - this.start) / p.timeout) : null;
    const text = (value) => (p.fitHeight ? div().whitespace_normal().child(value) : div().truncate().child(value));
    const go = () => { if (p.action?.name) run(p.action.name, p.action.args ?? {}); closeOverlay(p.overlay); };
    const glyph = p.icon
      ? image(p.icon).size(16)
      : svg(`state-icons/${STATE[level]}.svg`).size(14).text_color(tone);
    // Same look as the calendar alerts: tinted icon tile, title over body, the action button beside them,
    // and the time left as a bar along the bottom edge.
    const button = (id, label, primary, onClick) => div().id(id).flex_none().h(28).px(10).flex().items_center().rounded(7).cursor_pointer()
      .text_size(12).font_semibold().bg(primary ? t.accent : t.foreground + "12").text_color(primary ? t.accent_foreground ?? t.background : t.foreground)
      .hover((s) => s.opacity(0.88)).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }).child(label);
    const w = this.width ?? 0;
    this.barDrawn = left !== null && w > 0;
    return h_flex()
      .id("toast")
      .relative()
      .when(p.fitHeight, (el) => el.w_full().min_h(64).flex_none())
      .when(!p.fitHeight, (el) => el.size_full())
      .pl(12).pr(10).py(11).gap(11)
      .items_start()
      .bg(t.popover)
      // Herdr draws the toast's border and corners itself: no border of our own, or it doubles.
      .rounded(7)
      .overflow_hidden()
      .cursor_pointer()
      .on_size_change((size, cx) => { const v = Math.round(size.width) - 2; if (v !== this.width) { this.width = v; cx.notify(); } })
      .on_click(go)
      .child(div().size(28).flex_none().rounded(8).bg(tone + (level === "info" ? "26" : "1f")).flex().items_center().justify_center().child(glyph))
      .child(v_flex().flex_1().min_w(0)
        .child(text(login ? tr("login.title", { machine: login[1] }) : p.title ?? "").line_height("16px").font_semibold().text_size(13).text_color(t.foreground))
        .when(!login && !lines && Boolean(p.body), (el) => el.child(text(p.body).mt(2).line_height("17px").text_size(12).text_color(t.muted)))
        .when(lines, (el) => el.child(div().mt(6).px(8).py(5).rounded(6).bg(t.foreground + "0d").font_family("JetBrainsMono Nerd Font").text_size(11).text_color(t.muted)
          .whitespace_normal().child(p.body.split("\n").slice(-4).join("\n"))))
        .when(Boolean(login), (el) => el.child(h_flex().mt(8).gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().px(8).py(5).rounded(6).bg(t.foreground + "0d").font_family("JetBrainsMono Nerd Font").text_size(11.5).text_color(t.muted).child(command))
          .child(button("toast-login-copy", this.copied ? tr("copied") : tr("copy"), false, (cx) => { cx.write_to_clipboard(command); this.copied = true; cx.notify(); }))))
        )
      // Herdr gives toasts a fixed height: the action stays on the title's row.
      .when(Boolean(p.action?.name) && !login, (el) => el.child(button("toast-open", tr("open"), true, go)))
      .child(div().id("toast-close").size(22).flex_none().rounded(8).flex().items_center().justify_center().text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => { cx.stop_propagation(); closeOverlay(p.overlay); })
        .child(svg("mods/islands-toast/close.svg").size(13)))
      // overflow doesn't clip to a radius: the bar is the bottom border of a rounded box, so it follows the corners
      .when(left !== null && w > 0, (el) => el.child(div().id("toast-bar").absolute().top(0).left(0).h_full().w(Math.round(w * left)).overflow_hidden()
        .transition("width", { duration: 1000, easing: "linear" })
        .child(div().absolute().top(0).left(0).w(w).h_full().rounded(7).border_b(2).border_color(tone))));
  }
}
