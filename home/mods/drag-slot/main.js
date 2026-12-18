import { View, div } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { shared, setShared, theme, checking } from "herdr";
import { dragDrop } from "./drag.js";

// The skeleton standing where a dragged block will land (see drag.js), and the ghost of that block
// following the pointer: a popup over everything, beside the pointer and never under it, so the
// blocks there still get the moves that place the slot. Ends the drag on release, wherever the
// pointer is, or on the first move without the button (released outside the window).
const GAP_X = 14, GAP_Y = 10;
export default class DragSlot extends View {
  init(_props, cx) {
    this.done = false;
    this.pt = this.pos = null;
    // A slot left without a drag (the app closed mid-drag) removes itself.
    if (!checking() && !shared("drag")) cx.timer.after(0, (cx) => this.drop(cx));
  }

  drop(cx) {
    if (this.done) return;
    // A move still being applied: drop once it's in.
    if (shared("drag")?.busy) return cx.timer.after(50, (cx) => this.drop(cx));
    this.done = true;
    this.pt = null;
    cx.notify();
    dragDrop();
  }

  render() {
    const t = theme(), d = shared("drag") ?? {};
    const bar = (w, o = "14") => div().h(9).w(w).rounded(4).bg(t.foreground + o);
    const skeleton = (color) => [
      h_flex().items_center().gap(8)
        .child(div().text_size(13).font_bold().text_color(color).child(d.title ?? ""))
        .child(div().flex_1())
        .child(bar(36, "1a")),
      bar(190), bar(150), bar(170),
    ];
    const pt = this.pt, pos = this.pos;
    let vw = Infinity, vh = Infinity;
    try { ({ width: vw, height: vh } = window.viewport_size()); } catch {}
    this.vh = vh;
    // Below-right of the pointer, or on the other side where it wouldn't fit.
    const ghost = d.w && pt && !this.done
      ? v_flex().w(d.w).h(d.h).rounded(13).border_1().border_color(t.accent).bg(t.chrome).opacity(0.92).shadow_lg()
          .px(12).py(10).gap(9).overflow_hidden().children(skeleton(t.foreground))
      : null;
    return div().size_full().relative()
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") return this.drop(cx);
        this.pt = e.local_position; this.pos = e.position; cx.notify();
        // The window's height for drag.js (only render can measure it).
        const d = shared("drag");
        if (d && Number.isFinite(this.vh) && d.vh !== this.vh) setShared("drag", { ...d, vh: this.vh });
      })
      .on_window_mouse_up("left", (_e, cx) => this.drop(cx))
      .child(v_flex().size_full().rounded(13).border_1().border_dashed().border_color(t.accent + "99").bg(t.accent + "0f")
        .px(12).py(10).gap(9).overflow_hidden().cursor_grabbing().children(skeleton(t.accent)))
      .when(Boolean(ghost), (el) => el.child(Popup.new("drag-ghost", div().size(0)).absolute()
        .left(pos.x + GAP_X + d.w > vw ? pt.x - GAP_X - d.w : pt.x + GAP_X)
        .top(pos.y + GAP_Y + d.h > vh ? pt.y - GAP_Y - d.h : pt.y + GAP_Y)
        .anchor("top_left").content(ghost)));
  }
}
