// UI pieces shared by the panel, the day editor and the settings dialog.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { STYLES, CONFIG, hhmm } from "./data.js";

export const icon = (name, size, color) => svg(`mods/temps/${name}.svg`).size(size).flex_none().text_color(color);
const STATE_TOKEN = { working: "working", waiting: "blocked", done: "done", idle: "idle", queued: "ansi3", refresh: "dim", refreshing: "working", success: "ansi2", failed: "ansi1", warning: "ansi3", info: "accent", paused: "ansi3", stopped: "dim", offline: "dim", none: "dim" };
export const stateIcon = (t, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);

// variant: "solid" (main action), "accent", "danger", "raised" (secondary); off: drawn dim, not clickable.
// raised: neutral ghost; solid/accent: the accent fill; danger: red fill; quiet-danger: ghost with red text.
export const button = (t, id, label, on, { variant = "raised", off = false, h = 30 } = {}) => {
  const ghost = t.foreground + "12";
  const bg = { solid: t.accent, accent: t.accent, danger: t.blocked, raised: ghost, "quiet-danger": ghost }[variant];
  const fg = { raised: t.foreground, "quiet-danger": t.blocked }[variant] ?? t.accent_foreground ?? t.background;
  return h_flex().id(id).h(h).px(h < 28 ? 10 : 14).flex_none().items_center().rounded(8).text_size(h < 28 ? 11.5 : 12.5).font_semibold()
    .bg(off ? ghost : bg).text_color(off ? t.dim : fg)
    .when(!off, (el) => el.cursor_pointer().hover((s) => s.opacity(0.85)).on_click(on)).child(label);
};

export const iconButton = (t, id, name, on, { size = 28, iconSize = 15, off = false, filled = false } = {}) => div().id(id).size(size).flex_none().flex()
  .items_center().justify_center().rounded(7).when(filled, (el) => el.bg(t.raised)).when(off, (el) => el.opacity(0.35))
  .when(!off, (el) => el.cursor_pointer().hover((s) => s.bg(t.surface)).on_click(on)).child(icon(name, iconSize, t.muted));

// items: [[value, label]]; the selected one is filled.
export const segmented = (t, id, items, value, on, { w = null, h = 24 } = {}) => h_flex().flex_none().p(2).gap(2).rounded(8)
  .bg(t.canvas ?? t.background).border_1().border_color(t.input ?? t.border)
  .children(items.map(([v, label]) => div().id(`${id}-${v}`).h(h).px(10).flex().items_center().justify_center().rounded(6)
    .when(w !== null, (el) => el.w(w)).text_size(12).font_semibold().cursor_pointer()
    .when(v === value, (el) => el.bg(t.solid)).text_color(v === value ? t.solid_foreground : t.muted)
    .when(v !== value, (el) => el.hover((s) => s.bg(t.surface)))
    .on_click((_e, cx) => on(v, cx)).child(label)));

// A list under its trigger, one open at a time per view (view.openDrop); a press outside closes it.
export const dropdown = (view, key, trigger, list) => Popup.new(`dd-${key}`, trigger.on_click((_e, cx) => {
  if (Date.now() - (view.dropClosedAt ?? 0) < 250) return; // the press outside that closed it is this same click
  view.openDrop = view.openDrop === key ? null : key; cx.notify();
})).anchor("top_left").when(view.openDrop === key, (el) => el.content(list.on_mouse_down_out((_e, cx) => {
  view.openDrop = null; view.dropClosedAt = Date.now(); cx.notify();
})));

export const menuList = (t, w) => v_flex().w(w).max_h(300).overflow_y_scroll().p(4).rounded(9).bg(t.popover ?? t.surface)
  .border_1().border_color(t.border).shadow_lg();

// Native toasts are text only: the legend is a toast-like card shown while the pointer rests on its icon.
export const legendCard = (t) => {
  const styles = STYLES(t);
  const item = (s, extra) => h_flex().gap(10).items_center().h(24)
    .child(div().w(26).h(20).flex_none().rounded(5).bg(s.bg).border_1().border_color(s.line).when(Boolean(extra), extra))
    .child(div().text_size(12).text_color(t.foreground).child(s.label));
  return v_flex().w(220).p(12).gap(2).rounded(10).bg(t.popover ?? t.surface).border_1().border_color(t.border).shadow_lg()
    .child(div().pb(4).text_size(11).font_semibold().text_color(t.dim).child("LÉGENDE"))
    .children(["commented", "uncommented", "partial", "late", "today", "future", "leave", "holiday"].map((k) => item(styles[k])))
    .child(item({ ...styles.commented, label: "Mois verrouillé" }, (el) => el.opacity(0.6)))
    .child(div().pt(6).text_size(10.5).text_color(t.dim).whitespace_normal()
      .child(`Aujourd'hui est demandé à partir de ${hhmm(CONFIG.askToday)} · mise à jour auto à ${hhmm(CONFIG.refresh)} · réglages : icône en bas à droite`));
};
