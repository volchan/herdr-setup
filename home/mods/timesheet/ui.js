// UI pieces shared by the panel, the day editor and the settings dialog.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { STYLES, CONFIG, hhmm, tint } from "./data.js";
import { t as tr } from "./i18n.js";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").ClickEvent} ClickEvent */
/** @typedef {import("./data.js").Theme} Theme */
/** @typedef {import("./data.js").Color} Color */
/** @typedef {(e: ClickEvent, cx: Context) => void} ClickHandler */
/** What a dropdown keeps on its view: the open list's key, and when a press outside closed it.
 * @typedef {{ openDrop?: string | null, dropClosedAt?: number }} DropView */

/** @param {string} name @param {number} size @param {Color} color @returns {Element} */
export const icon = (name, size, color) => svg(`mods/timesheet/${name}.svg`).size(size).flex_none().text_color(color);
/** @type {Record<string, string>} */
const STATE_TOKEN = { working: "working", waiting: "blocked", done: "done", idle: "idle", queued: "ansi3", refresh: "dim", refreshing: "working", success: "ansi2", failed: "ansi1", warning: "ansi3", info: "accent", paused: "ansi3", stopped: "dim", offline: "dim", none: "dim" };
/** @param {Theme} t @param {string} state @param {number} [size] @returns {Element} */
export const stateIcon = (t, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);

// variant: "solid" (main action), "accent", "danger", "raised" (secondary); off: drawn dim, not clickable.
// raised: neutral ghost; solid/accent: the accent fill; danger: red fill; quiet-danger: ghost with red text.
/**
 * @param {Theme} t @param {string} id @param {string} label @param {ClickHandler} on
 * @param {{ variant?: "solid" | "accent" | "danger" | "raised" | "quiet-danger", off?: boolean, h?: number }} [opts]
 * @returns {Element}
 */
export const button = (t, id, label, on, { variant = "raised", off = false, h = 30 } = {}) => {
  const ghost = tint(t.foreground, "12");
  const bg = /** @type {Record<string, Color>} */ ({ solid: t.accent, accent: t.accent, danger: t.blocked, raised: ghost, "quiet-danger": ghost })[variant];
  const fg = /** @type {Record<string, Color>} */ ({ raised: t.foreground, "quiet-danger": t.blocked })[variant] ?? t.accent_foreground ?? t.background;
  return h_flex().id(id).h(h).px(h < 28 ? 10 : 14).flex_none().items_center().rounded(8).text_size(h < 28 ? 11.5 : 12.5).font_semibold()
    .bg(off ? ghost : bg).text_color(off ? t.dim : fg)
    .when(!off, (el) => el.cursor_pointer().hover((s) => s.opacity(0.85)).on_click(on)).child(label);
};

/**
 * @param {Theme} t @param {string} id @param {string} name the icon @param {ClickHandler} on
 * @param {{ size?: number, iconSize?: number, off?: boolean, filled?: boolean }} [opts]
 * @returns {Element}
 */
export const iconButton = (t, id, name, on, { size = 28, iconSize = 15, off = false, filled = false } = {}) => div().id(id).size(size).flex_none().flex()
  .items_center().justify_center().rounded(7).when(filled, (el) => el.bg(t.raised)).when(off, (el) => el.opacity(0.35))
  .when(!off, (el) => el.cursor_pointer().hover((s) => s.bg(t.surface)).on_click(on)).child(icon(name, iconSize, t.muted));

// items: [[value, label]]; the selected one is filled.
/**
 * @template V
 * @param {Theme} t @param {string} id @param {[V, string][]} items @param {V} value @param {(v: V, cx: Context) => void} on
 * @param {{ w?: number | null, h?: number }} [opts]
 * @returns {Element}
 */
export const segmented = (t, id, items, value, on, { w = null, h = 24 } = {}) => h_flex().flex_none().p(2).gap(2).rounded(8)
  .bg(t.canvas ?? t.background).border_1().border_color(t.input ?? t.border)
  .children(items.map(([v, label]) => div().id(`${id}-${v}`).h(h).px(10).flex().items_center().justify_center().rounded(6)
    .when(w !== null, (el) => el.w(w)).text_size(12).font_semibold().cursor_pointer()
    .when(v === value, (el) => el.bg(t.solid)).text_color(v === value ? t.solid_foreground : t.muted)
    .when(v !== value, (el) => el.hover((s) => s.bg(t.surface)))
    .on_click((_e, cx) => on(v, cx)).child(label)));

// A list under its trigger, one open at a time per view (view.openDrop); a press outside closes it.
/** @param {DropView} view @param {string} key @param {Element} trigger @param {Element} list @returns {Element} */
export const dropdown = (view, key, trigger, list) => Popup.new(`dd-${key}`, trigger.on_click((_e, cx) => {
  if (Date.now() - (view.dropClosedAt ?? 0) < 250) return; // the press outside that closed it is this same click
  view.openDrop = view.openDrop === key ? null : key; cx.notify();
})).anchor("top_left").when(view.openDrop === key, (el) => el.content(list.on_mouse_down_out((_e, cx) => {
  view.openDrop = null; view.dropClosedAt = Date.now(); cx.notify();
})));

/** @param {Theme} t @param {number} w @returns {Element} */
export const menuList = (t, w) => v_flex().w(w).max_h(300).overflow_y_scroll().p(4).rounded(9).bg(t.popover ?? t.surface)
  .border_1().border_color(t.border).shadow_lg();

// Native toasts are text only: the legend is a toast-like card shown while the pointer rests on its icon.
/** @param {Theme} t @returns {Element} */
export const legendCard = (t) => {
  const styles = STYLES(t);
  /** @param {import("./data.js").DayStyle} s @param {(el: Element) => Element} [extra] @returns {Element} */
  const item = (s, extra) => h_flex().gap(10).items_center().h(24)
    .child(div().w(26).h(20).flex_none().rounded(5).bg(s.bg).border_1().border_color(s.line).when(Boolean(extra), extra))
    .child(div().text_size(12).text_color(t.foreground).child(s.label));
  return v_flex().w(220).p(12).gap(2).rounded(10).bg(t.popover ?? t.surface).border_1().border_color(t.border).shadow_lg()
    .child(div().pb(4).text_size(11).font_semibold().text_color(t.dim).child(tr("legend.title")))
    .children(/** @type {import("./data.js").DayKind[]} */ (["commented", "uncommented", "partial", "late", "today", "future", "leave", "holiday"]).map((k) => item(styles[k])))
    .child(item({ ...styles.commented, label: tr("legend.locked") }, (el) => el.opacity(0.6)))
    .child(div().pt(6).text_size(10.5).text_color(t.dim).whitespace_normal()
      .child(tr("legend.note", { ask: hhmm(CONFIG.askToday), refresh: hhmm(CONFIG.refresh) })));
};
