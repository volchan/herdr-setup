// The settings windows' frame, as Volchan's Herd draws its sections (DESIGN.md, Dialog): header (title, state line,
// close), a scrolling body of sections and card lists (control on the right), a fixed 55 px footer. The same file in
// calendar-day, stats-panel and timesheet but for DIALOG_MOD (mods can't import each other).
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Switch, Input } from "gpui-base";
import { shared } from "herdr";

const DIALOG_MOD = "calendar-day";
const MONO = "JetBrainsMono Nerd Font";
const TONE = { success: "ansi2", failed: "ansi1", warning: "ansi3", working: "working", refreshing: "working", info: "accent", none: "dim" };
// The header (18 + 24 + 2 + 18 + 16 + its border) and the footer, around the body.
const HEAD_H = 79, FOOT_H = 55;
// How long the state line says "Applied, already active" after a change.
export const APPLIED_MS = 3000;

// A window's height: its content's, at most 720 and the app's less 40 px (the app's size from the rail's foot).
export const maxDialogH = () => Math.min(720, (shared("app.viewport")?.height ?? 900) - 40);

// close: what × does; press: marks a press on the header (the window moves by it); esc, toClose, closeTip: the words.
export function dialogKit(th, { close, press, esc, toClose, closeTip }) {
  const line = th.foreground + "14";
  const stop = (_e, cx) => cx.stop_propagation();
  const mark = (state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(th[TONE[state]]);
  const icon = (name, size, color) => svg(`mods/${DIALOG_MOD}/${name}.svg`).size(size).flex_none().text_color(color);

  const head = ({ title, state, tone = th.muted, stateMark = null, meta = null }) => h_flex().id(`${DIALOG_MOD}-head`).flex_none().px(20).pt(18).pb(16).gap(12).items_start()
    .border_b(1).border_color(line).cursor_grab().on_mouse_down("left", press)
    .child(v_flex().flex_1().min_w(0).gap(2)
      .child(div().text_size(18).font_bold().line_height("24px").child(title))
      .child(h_flex().h(18).gap(6).items_center().when(Boolean(stateMark), (el) => el.child(mark(stateMark)))
        .child(div().min_w(0).truncate().text_size(12.5).text_color(tone).child(state ?? ""))))
    .when(Boolean(meta), (el) => el.child(div().flex_none().pt(6).font_family(MONO).text_size(10.5).text_color(th.dim).child(meta)))
    .child(div().id(`${DIALOG_MOD}-x`).size(28).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().tooltip(closeTip)
      .hover((s) => s.bg(th.hover)).on_mouse_down("left", stop).on_click(() => close()).child(icon("x", 14, th.muted)));

  const footer = (...actions) => h_flex().flex_none().h(FOOT_H).px(20).gap(10).items_center().border_t(1).border_color(line)
    .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(th.dim)
      .child(div().px(5).rounded(5).border_1().border_color(th.foreground + "24").font_family(MONO).text_size(10.5).child(esc)).child(toClose))
    .child(div().flex_1())
    .children(actions.flat().filter(Boolean));

  // fixed: the window has a set height, the body fills it; else the window takes its content's height and the body
  // scrolls past the cap. The sections sit in a flex_none column: a scroll area's direct children would shrink.
  const frame = (id, { width, header, body, foot, fixed = false }) => v_flex().id(id).when(fixed, (el) => el.size_full()).when(!fixed, (el) => el.w(width))
    .bg(th.popover).text_color(th.foreground)
    .child(header)
    .child(v_flex().id(`${id}-body`).when(fixed, (el) => el.flex_1().min_h(0)).when(!fixed, (el) => el.max_h(maxDialogH() - HEAD_H - FOOT_H)).overflow_y_scrollbar()
      .child(v_flex().flex_none().p(20).gap(18).children(body.flat().filter(Boolean))))
    .child(foot);

  const section = (title, ...children) => v_flex().flex_none().gap(8)
    .child(div().text_size(11).font_semibold().text_color(th.dim).child(title.toUpperCase())).children(children.flat().filter(Boolean));
  const help = (text, color = th.dim) => div().flex_none().text_size(11.5).line_height("16px").whitespace_normal().text_color(color).child(text);

  // A card list: rows split by a hairline; a sub-row ({ sub: row }) sits under its parent without one.
  const list = (...rows) => v_flex().flex_none().rounded(10).bg(th.foreground + "0d").border_1().border_color(th.foreground + "24")
    .children(rows.flat().filter(Boolean).map((r, i) => (r.sub ? r.sub : i ? r.border_t(1).border_color(line) : r)));
  // A setting: label 12.5, an optional description 11.5 (one line, whole in its tooltip), controls on the right; 40 high
  // with a description, 30 without. indent: a sub-setting; off: unavailable (the description says why).
  const row = (id, { title, desc = null, descColor = th.dim, titleColor = th.foreground, lead = null, controls = [], indent = false, off = false }) => h_flex().id(id).flex_none()
    .min_h(desc ? 40 : 30).py(4).pr(12).pl(indent ? 52 : 12).gap(10).items_center().when(off, (el) => el.opacity(0.45))
    .when(Boolean(lead), (el) => el.child(lead))
    .child(v_flex().flex_1().min_w(0)
      .child(div().truncate().text_size(12.5).line_height("17px").font_semibold().text_color(titleColor).child(title))
      .when(Boolean(desc), (el) => el.child(typeof desc === "string"
        ? div().id(`${id}-desc`).truncate().text_size(11.5).line_height("16px").text_color(descColor).tooltip(desc).child(desc) : desc)))
    .children(controls.filter(Boolean));
  const sub = (el) => ({ sub: el });

  const toggle = (id, on, onChange, enabled = true) => Switch.new(id).on_mouse_down("left", stop).checked(on).disabled(!enabled).on_change((v, cx) => onChange(v, cx))
    .w(30).h(18).p(2).flex().flex_none().rounded_full().bg(on ? th.accent : th.foreground + "24").when(on, (el) => el.justify_end())
    .when(enabled, (el) => el.cursor_pointer())
    .child(div().size(14).rounded_full().bg(on ? th.accent_foreground ?? th.background : th.muted));

  const button = (id, text, onClick, { kind = null, sm = false, icon: ic = null, busy = false, off = false, why = null } = {}) => {
    const fg = { primary: th.accent_foreground ?? th.background, danger: th.ansi1, ghost: th.muted }[kind] ?? th.foreground;
    return div().id(id).h(sm ? 26 : 30).px(sm ? 10 : 14).gap(6).flex().items_center().flex_none().rounded(8).text_size(sm ? 12 : 12.5).font_semibold()
      .bg({ primary: th.accent, soft: th.accent + "33", danger: th.ansi1 + "24", ghost: th.foreground + "00" }[kind] ?? th.foreground + "12").text_color(fg)
      .on_mouse_down("left", stop)
      .when(off || busy, (el) => el.opacity(0.45).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off && !busy, (el) => el.cursor_pointer().hover((s) => (kind === "ghost" ? s.text_color(th.foreground).bg(th.hover) : s.opacity(0.9))).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
      .when(busy, (el) => el.child(mark("working", 12)))
      .when(Boolean(ic) && !busy, (el) => el.child(icon(ic, 12, kind === "ghost" ? th.dim : fg)))
      .child(text);
  };
  const iconButton = (id, name, tip, onClick) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().tooltip(tip)
    .hover((s) => s.bg(th.hover)).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }).child(icon(name, 13, th.dim));

  const segmented = (id, items, value, onPick) => h_flex().flex_none().gap(2).p(2).rounded(8).bg(th.foreground + "0d").on_mouse_down("left", stop)
    .children(items.map(([v, text]) => div().id(`${id}-${v}`).px(9).py(3).rounded(6).text_size(12).font_semibold()
      .when(v === value, (el) => el.bg(th.accent + "33").text_color(th.foreground))
      .when(v !== value, (el) => el.text_color(th.dim).cursor_pointer().hover((s) => s.text_color(th.foreground)).on_click((_e, cx) => onPick(v, cx)))
      .child(text)));

  const field = (id, input, width, { bad = false, mono = true } = {}) => div().id(id).w(width).h(30).flex_none().px(10).flex().items_center().rounded(7).cursor_text()
    .bg(th.foreground + "0d").border_1().border_color(bad ? th.ansi1 + "99" : th.foreground + "24")
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); input.focus(); })
    .child(Input.new(input).flex_1().text_size(12.5).text_color(th.foreground).when(mono, (el) => el.font_family(MONO)));

  // Red for a failure, amber for something to do or that recovers by itself.
  const message = (color, state, title, text = null) => h_flex().flex_none().gap(10).items_start().px(12).py(10).rounded(8).bg(color + "14").border_1().border_color(color + "40")
    .child(div().pt(1).child(mark(state, 14)))
    .child(v_flex().flex_1().min_w(0).gap(3)
      .child(div().text_size(11.5).font_semibold().text_color(color).child(title))
      .when(Boolean(text), (el) => el.child(div().text_size(11.5).line_height("16px").whitespace_normal().text_color(th.muted).child(text))));

  return { MONO, mark, icon, head, footer, frame, section, help, list, row, sub, toggle, button, iconButton, segmented, field, message };
}
