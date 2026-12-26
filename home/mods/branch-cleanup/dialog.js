// The setup's UI kit (DESIGN.md): its dialogs, the frame Volchan's Herd draws its sections with (header, a scrolling
// body of sections and card lists, a fixed 55 px footer) and the pieces inside it (buttons, tiles, chips, message
// cards…). The same file in every mod that uses it but for DIALOG_MOD (mods can't import each other): edit
// lib/dialog.js, then run bin/herdr-sync-helpers.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Switch, Input } from "gpui-base";
import { shared, setShared, props, openOverlay, closeOverlay } from "herdr";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("gpui-base").InputState} InputState */
/** @typedef {Record<string, string>} Theme theme()'s tokens, #rrggbb strings */
/** @typedef {Element | string | number | boolean | null | undefined} Child what lists take: falsy entries are left out */
/** @typedef {Element | { nested: Element } | false | null | undefined} ListRow a card list's row, or one nested under the row before */
/** @typedef {"primary" | "soft" | "danger" | "ghost" | null} ButtonKind */
/** @typedef {{ mod: string, modal: string }} ModalMark shared "ui.modal": the open dialog */

const DIALOG_MOD = "branch-cleanup";
const MONO = "JetBrainsMono Nerd Font";
/** @type {Record<string, string>} a state mark's theme token */
const TONE = { success: "ansi2", failed: "ansi1", warning: "ansi3", working: "working", refreshing: "working", refresh: "accent", info: "accent", queued: "dim", none: "dim" };
// The header (18 + 24 + 2 + 18 + 16 + its border) and the footer, around the body.
const FOOT_H = 55;
// How long the state line says "Applied, already active" after a change.
export const APPLIED_MS = 3000;
// The message cards whose "Technical detail" is unfolded, by their detail text.
const unfolded = new Set();

/**
 * Theme tokens and their tints are #rrggbb(aa) strings; the element methods want them as Color.
 * @param {string} s
 * @returns {Color}
 */
const hex = (s) => /** @type {Color} */ (s);

/**
 * A window's height: its content's, at most 720 and the app's less 40 px (the app's size from the rail's foot).
 * @returns {number}
 */
/** The app window's height, as islands-workspace-chrome shares it (900 before it does). @returns {number} */
export const viewportH = () => /** @type {{ height?: number } | null} */ (shared("app.viewport"))?.height ?? 900;
/** The app window's width, as islands-workspace-chrome shares it (1440 before it does). @returns {number} */
export const viewportW = () => /** @type {{ width?: number } | null} */ (shared("app.viewport"))?.width ?? 1440;
// A content-sized dialog taller than the window sits 48 px from the top: 48 px kept below too.
export const maxDialogH = () => Math.min(720, viewportH() - 96);

/**
 * Herdr's dialogs: centred over the dimmed app, closed by Esc, a click beside them or their own buttons (the view's
 * close(cx) runs then). One at a time: opened from one of this mod's dialogs, that one makes way. Without a height, the
 * dialog takes its content's. "ui.modal" names the open one, for what waits until none is open.
 * @param {number} width
 * @param {number | null} [height] none: the content's
 * @param {Record<string, unknown>} [p] the dialog view's props
 * @returns {string} the overlay id
 */
export function openDialog(width, height, p = {}) {
  const from = props()?.overlay;
  const id = openOverlay({ mod: DIALOG_MOD, kind: "dialog", width, ...(height ? { height } : {}), props: p });
  if (from) closeOverlay(from);
  return id;
}
/** @returns {null} */
export const closeDialog = () => closeOverlay(props().overlay);
/**
 * Volchan's Herd on one of its sections, at its full size (960 x 720, within the app less 40 px); this dialog makes way.
 * @param {string} page
 * @returns {void}
 */
export function openHerd(page) {
  const width = Math.min(960, viewportW() - 40);
  openOverlay({ mod: "volchan-herd", kind: "dialog", width, height: Math.min(720, viewportH() - 40), props: { page, width } });
  closeDialog();
}
/** @returns {null} */
export const markDialog = () => { const modal = props()?.overlay; if (modal) setShared("ui.modal", { mod: DIALOG_MOD, modal }); return null; };
/** @returns {void} */
export const unmarkDialog = () => { if (/** @type {ModalMark | null} */ (shared("ui.modal"))?.modal === props()?.overlay) setShared("ui.modal", null); };
/** @returns {boolean} */
export const dialogOpen = () => Boolean(/** @type {ModalMark | null} */ (shared("ui.modal"))?.modal);

/**
 * close(cx): what × does; esc, toClose, closeTip, detail ("Technical detail" of a message card): the words.
 * @param {Theme} th
 * @param {{ close: (cx: Context) => void, esc: string, toClose: string, closeTip: string, detail?: string }} words
 */
export function dialogKit(th, { close, esc, toClose, closeTip, detail: detailWord = "" }) {
  const line = th.foreground + "14";
  /** @type {(_e: unknown, cx: Context) => void} */
  const stop = (_e, cx) => cx.stop_propagation();
  /** @type {(state: string, size?: number) => Element} */
  const mark = (state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(hex(th[TONE[state]]));
  /** @type {(name: string, size: number, color: string) => Element} */
  const icon = (name, size, color) => svg(`mods/${DIALOG_MOD}/${name}.svg`).size(size).flex_none().text_color(hex(color));
  /** @type {(name: string, size: number, color: string) => Element} */
  const tile = (name, size, color) => div().size(size).flex_none().flex().items_center().justify_center().rounded(size > 30 ? 10 : 8).bg(hex(color + "26")).child(icon(name, Math.round(size / 2), color));
  /** @type {(text: string, color: string, bg?: string | null) => Element} */
  const chip = (text, color, bg = null) => div().flex_none().px(7).py(1).rounded_full().text_size(11).font_semibold().text_color(hex(color)).bg(hex(bg ?? color + "1f")).child(text);
  // glyph: an icon name (13, dim) or an element.
  /** @type {(id: string, glyph: string | Element, tip: string, onClick: (cx: Context) => void, size?: number) => Element} */
  const iconButton = (id, glyph, tip, onClick, size = 26) => div().id(id).size(size).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().tooltip(tip)
    .hover((s) => s.bg(hex(th.hover))).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
    .child(typeof glyph === "string" ? icon(glyph, 13, th.dim) : glyph);

  /**
   * tile: an icon tile left of the title; right: controls before ×; meta: a mono line beside the title; back: a ghost
   * link before × to the window this one was opened from (Volchan's Herd).
   * @param {{ title: string | Element, state?: string | null, tone?: string, stateMark?: string | null, meta?: string | null, tile?: string | null, right?: Child[], back?: { label: string, go: (cx: Context) => void } | null }} o
   * @returns {Element}
   */
  const head = ({ title, state, tone = th.muted, stateMark = null, meta = null, tile: tileIcon = null, right = [], back = null }) => h_flex().id(`${DIALOG_MOD}-head`).flex_none().px(20).pt(18).pb(16).gap(12).items_start()
    .border_b(1).border_color(hex(line))
    .when(Boolean(tileIcon), (el) => el.child(tile(tileIcon, 38, th.accent)))
    .child(v_flex().flex_1().min_w(0).gap(2)
      .child(div().text_size(18).font_bold().line_height("24px").child(title))
      .child(h_flex().h(18).gap(6).items_center().when(Boolean(stateMark), (el) => el.child(mark(stateMark)))
        .child(div().min_w(0).truncate().text_size(12.5).text_color(hex(tone)).child(state ?? ""))))
    .when(Boolean(meta), (el) => el.child(div().flex_none().pt(6).font_family(MONO).text_size(10.5).text_color(hex(th.dim)).child(meta)))
    .child(h_flex().flex_none().gap(10).items_center().children(right.filter(Boolean))
      .when(Boolean(back), (el) => el.child(div().id(`${DIALOG_MOD}-back`).h(26).px(10).flex().items_center().rounded(8).text_size(12).font_semibold()
        .text_color(hex(th.muted)).cursor_pointer().hover((s) => s.text_color(hex(th.foreground)).bg(hex(th.hover)))
        .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); back.go(cx); }).child(back.label)))
      .child(iconButton(`${DIALOG_MOD}-x`, icon("x", 14, th.muted), closeTip, (cx) => close(cx), 28)));

  /** @type {(...actions: (Child | Child[])[]) => Element} */
  const footer = (...actions) => h_flex().flex_none().h(FOOT_H).px(20).gap(10).items_center().border_t(1).border_color(hex(line))
    .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(hex(th.dim))
      .child(div().px(5).rounded(5).border_1().border_color(hex(th.foreground + "24")).font_family(MONO).text_size(10.5).child(esc)).child(toClose))
    .child(div().flex_1())
    .children(actions.flat().filter(Boolean));

  /**
   * fixed: the window has a set height, the body fills it; else the window takes its content's height and the body
   * scrolls past the cap. The sections sit in a flex_none column: a scroll area's direct children would shrink.
   * side: a sidebar left of the header, body and footer (fixed windows). minH / maxH (content-sized windows): the
   * window grows with its content from minH to maxH (default maxDialogH()), the body scrolls past it.
   * @param {string} id
   * @param {{ width?: number, header: Element, body: (Child | Child[])[], foot: Element, fixed?: boolean, side?: Element | null, minH?: number, maxH?: number }} o
   * @returns {Element}
   */
  const frame = (id, { width, header, body, foot, fixed = false, side = null, minH = 0, maxH = 0 }) => {
    const main = v_flex().when(fixed, (el) => el.size_full().min_h(0))
      .when(!fixed, (el) => el.w(width).max_h(maxH || maxDialogH()).when(minH > 0, (e) => e.min_h(minH)))
      .child(header)
      .child(v_flex().id(`${id}-body`).when(fixed, (el) => el.flex_1().min_h(0)).when(!fixed, (el) => el.flex_grow(1).min_h(0)).overflow_y_scrollbar()
        .child(v_flex().flex_none().p(20).gap(18).children(body.flat().filter(Boolean))))
      .child(foot);
    const root = side ? h_flex().size_full().min_h(0).items_stretch().child(side).child(main.flex_1().min_w(0)) : main;
    return root.id(id).bg(hex(th.popover)).text_color(hex(th.foreground));
  };

  /** @type {(text: string) => Element} */
  const label = (text) => div().text_size(11).font_semibold().text_color(hex(th.dim)).child(text.toUpperCase());
  /** @type {(title: string, ...children: (Child | Child[])[]) => Element} */
  const section = (title, ...children) => v_flex().flex_none().gap(8).child(label(title)).children(children.flat().filter(Boolean));
  /** @type {(text: string, color?: string) => Element} */
  const help = (text, color = th.dim) => div().flex_none().text_size(11.5).line_height("16px").whitespace_normal().text_color(hex(color)).child(text);
  /** @type {(text: string, color?: string) => Element} */
  const sub = (text, color = th.dim) => div().text_size(11.5).line_height("16px").text_color(hex(color)).child(text);
  /** @type {(text: string, color?: string) => Element} */
  const para = (text, color = th.muted) => div().text_size(12.5).line_height("18px").whitespace_normal().text_color(hex(color)).child(text);
  // A card; hot: it needs an action (accent border).
  /** @type {(hot?: boolean) => Element} */
  const card = (hot = false) => v_flex().flex_none().p(12).rounded(10).bg(hex(th.foreground + "0d")).border_1().border_color(hex(hot ? th.accent + "55" : th.foreground + "24"));

  // A card list: rows split by a hairline; a nested row ({ nested: row }) sits under its parent without one.
  /** @type {(...rows: (ListRow | ListRow[])[]) => Element} */
  const list = (...rows) => v_flex().flex_none().rounded(10).bg(hex(th.foreground + "0d")).border_1().border_color(hex(th.foreground + "24"))
    .children(rows.flat().filter(Boolean).map((r, i) => {
      const n = /** @type {{ nested?: Element }} */ (r).nested;
      return n ? n : i ? /** @type {Element} */ (r).border_t(1).border_color(hex(line)) : /** @type {Element} */ (r);
    }));
  /**
   * A setting: label 12.5, an optional description 11.5 (one line, whole in its tooltip), controls on the right; 40 high
   * with a description, 30 without. indent: a sub-setting; off: unavailable (the description says why).
   * @param {string} id
   * @param {{ title: string | Element, desc?: string | Element | null, descColor?: string, titleColor?: string, lead?: Element | null, controls?: Child[], indent?: boolean, off?: boolean }} o
   * @returns {Element}
   */
  const row = (id, { title, desc = null, descColor = th.dim, titleColor = th.foreground, lead = null, controls = [], indent = false, off = false }) => h_flex().id(id).flex_none()
    .min_h(desc ? 40 : 30).py(4).pr(12).pl(indent ? 52 : 12).gap(10).items_center().when(off, (el) => el.opacity(0.45))
    .when(Boolean(lead), (el) => el.child(lead))
    .child(v_flex().flex_1().min_w(0)
      .child(div().truncate().text_size(12.5).line_height("17px").font_semibold().text_color(hex(titleColor)).child(title))
      .when(Boolean(desc), (el) => el.child(typeof desc === "string"
        ? div().id(`${id}-desc`).truncate().text_size(11.5).line_height("16px").text_color(hex(descColor)).tooltip(desc).child(desc) : desc)))
    .children(controls.filter(Boolean));
  /** @type {(el: Element) => { nested: Element }} */
  const nested = (el) => ({ nested: el });

  /** @type {(id: string, on: unknown, onChange: (on: boolean, cx: Context) => void, enabled?: unknown) => Element} on, enabled: truthy */
  const toggle = (id, on, onChange, enabled = true) => Switch.new(id).on_mouse_down("left", stop).checked(/** @type {boolean} */ (on)).disabled(!enabled).on_change((v, cx) => onChange(v, cx))
    .w(30).h(18).p(2).flex().flex_none().rounded_full().bg(hex(on ? th.accent : th.foreground + "24")).when(on, (el) => el.justify_end())
    .when(enabled, (el) => el.cursor_pointer())
    .child(div().size(14).rounded_full().bg(hex(on ? th.accent_foreground ?? th.background : th.muted)));

  /**
   * kind: primary (the one action), soft (a card's action), danger (only with a confirmation step), ghost (no fill),
   * else neutral. busy: the working mark instead of the icon; off: disabled, why says why (tooltip).
   * @param {string} id
   * @param {string} text
   * @param {(cx: Context) => void} onClick
   * @param {{ kind?: ButtonKind, sm?: boolean, icon?: string | null, busy?: boolean, off?: boolean, why?: string | null }} [o]
   * @returns {Element}
   */
  const button = (id, text, onClick, { kind = null, sm = false, icon: ic = null, busy = false, off = false, why = null } = {}) => {
    /** @type {Record<string, string>} */
    const fgs = { primary: th.accent_foreground ?? th.background, danger: th.ansi1, ghost: th.muted };
    /** @type {Record<string, string>} */
    const bgs = { primary: th.accent, soft: th.accent + "33", danger: th.ansi1 + "24", ghost: th.foreground + "00" };
    const fg = fgs[kind] ?? th.foreground;
    return div().id(id).h(sm ? 26 : 30).px(sm ? 10 : 14).gap(6).flex().items_center().flex_none().rounded(8).text_size(sm ? 12 : 12.5).font_semibold()
      .bg(hex(bgs[kind] ?? th.foreground + "12")).text_color(hex(fg))
      .on_mouse_down("left", stop)
      .when(off || busy, (el) => el.opacity(0.45).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off && !busy, (el) => el.cursor_pointer().hover((s) => (kind === "ghost" ? s.text_color(hex(th.foreground)).bg(hex(th.hover)) : s.opacity(0.9))).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
      .when(busy, (el) => el.child(mark("working", 12)))
      .when(Boolean(ic) && !busy, (el) => el.child(icon(ic, 12, kind === "ghost" ? th.dim : fg)))
      .child(text);
  };

  /** @type {<V extends string | number>(id: string, items: [V, string | Element][], value: V, onPick: (v: V, cx: Context) => void) => Element} */
  const segmented = (id, items, value, onPick) => h_flex().flex_none().gap(2).p(2).rounded(8).bg(hex(th.foreground + "0d")).on_mouse_down("left", stop)
    .children(items.map(([v, text]) => div().id(`${id}-${v}`).px(9).py(3).rounded(6).text_size(12).font_semibold()
      .when(v === value, (el) => el.bg(hex(th.accent + "33")).text_color(hex(th.foreground)))
      .when(v !== value, (el) => el.text_color(hex(th.dim)).cursor_pointer().hover((s) => s.text_color(hex(th.foreground))).on_click((_e, cx) => onPick(v, cx)))
      .child(text)));

  /** @type {(id: string, input: InputState, width: number, o?: { bad?: boolean, mono?: boolean }) => Element} */
  const field = (id, input, width, { bad = false, mono = true } = {}) => div().id(id).w(width).h(30).flex_none().px(10).flex().items_center().rounded(7).cursor_text()
    .bg(hex(th.foreground + "0d")).border_1().border_color(hex(bad ? th.ansi1 + "99" : th.foreground + "24"))
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); input.focus(); })
    .child(Input.new(input).flex_1().text_size(12.5).text_color(hex(th.foreground)).when(mono, (el) => el.font_family(MONO)));

  // A message card's raw error: a ghost "Technical detail" row that unfolds it, mono 10.5 dim.
  /** @type {(id: string, detail: string) => Element} */
  const detailFold = (id, detail) => {
    const open = unfolded.has(detail);
    return v_flex().gap(4)
      .child(h_flex().id(id).flex_none().gap(4).items_center().text_size(11.5).text_color(hex(th.dim)).cursor_pointer()
        .hover((s) => s.text_color(hex(th.foreground))).on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); if (open) unfolded.delete(detail); else unfolded.add(detail); cx.notify(); })
        .child(icon(open ? "chevron-down" : "chevron-right", 12, th.dim)).child(detailWord))
      .when(open, (el) => el.child(div().font_family(MONO).text_size(10.5).line_height("15px").whitespace_normal().text_color(hex(th.dim)).child(detail)));
  };

  /**
   * Red for a failure, amber for something to do or that recovers by itself. tip: a tooltip; extra: elements under
   * the text; detail: the raw error, folded under "Technical detail".
   * @param {string} color
   * @param {string} state a state mark
   * @param {string} title
   * @param {string | Element | null} [text]
   * @param {{ tip?: string | null, extra?: Child[], detail?: string | null }} [o]
   * @returns {Element}
   */
  const message = (color, state, title, text = null, { tip = null, extra = [], detail = null } = {}) => h_flex().flex_none().gap(10).items_start().px(12).py(10).rounded(8).bg(hex(color + "14")).border_1().border_color(hex(color + "40"))
    .when(Boolean(tip), (el) => el.tooltip(tip))
    .child(div().pt(1).child(mark(state, 14)))
    .child(v_flex().flex_1().min_w(0).gap(3)
      .child(div().text_size(11.5).font_semibold().whitespace_normal().text_color(hex(color)).child(title))
      .when(Boolean(text), (el) => el.child(div().text_size(11.5).line_height("16px").whitespace_normal().text_color(hex(th.muted)).child(text)))
      .children(extra.filter(Boolean).map((x) => div().mt(5).child(x)))
      .when(Boolean(detail), (el) => el.child(div().mt(5).child(detailFold(`${DIALOG_MOD}-detail-${title}`, String(detail))))));

  return { MONO, line, mark, icon, tile, chip, head, footer, frame, label, section, help, sub, para, card, list, row, nested, toggle, button, iconButton, segmented, field, message };
}
