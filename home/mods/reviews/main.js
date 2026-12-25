// The Plannotator reviews waiting on every machine (shared "reviews.queue", collected by the rail's foot), opened from
// the rail's Reviews button. A row opens its review in the browser chosen for its folder (a remote one through the
// port the Ports block forwards here); its terminal button goes to the agent that waits.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, theme, shared, run, checking } from "herdr";
import { t, loadStrings } from "./i18n.js";
import { reviewTitle, age } from "./reviews-queue.js";
import { openLink } from "./open-url.js";

/** @typedef {import("./reviews-queue.js").ReviewItem} ReviewItem */
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */

const MONO = "JetBrainsMono Nerd Font";
/** @type {Record<string, string>} a review's mode -> its Lucide icon */
const MODE_ICON = { plan: "file-text", review: "git-compare", annotate: "message-square-text", "annotate-last": "message-square-text", "goal-setup": "target" };

/** @returns {ReviewItem[]} */
const queue = () => /** @type {ReviewItem[]} */ (shared("reviews.queue") ?? []);

/**
 * Where the review opens here: its own URL on this computer, the forwarded port for a remote one; null when it can't.
 * @param {ReviewItem} item
 * @returns {string | null}
 */
function openUrl(item) {
  if (item.stale) return null;
  if (!item.machine) return item.url;
  const fwd = /** @type {Record<string, Record<string, number>> | null} */ (shared("ports.forwarded"));
  const local = fwd?.[item.machine]?.[item.port];
  return local ? `http://localhost:${local}` : null;
}

/**
 * "14:32"
 * @param {number} ms
 * @returns {string}
 */
const clock = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export default class Reviews extends View {
  /**
   * @param {import("gpui-shell").Props} _props
   * @param {AsyncContext} cx
   */
  init(_props, cx) {
    /** @type {number} the row the arrow keys move */
    this.at = 0;
    /** @type {string} the ages shown, to redraw only when one changes */
    this.ages = "";
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (checking()) return;
    cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    cx.timer.every(30000, (cx) => {
      const ages = queue().map((r) => age(r.startedAt, t)).join();
      if (ages !== this.ages) cx.notify();
    });
  }

  /**
   * @param {ReviewItem} item
   * @param {Context} cx
   * @returns {void}
   */
  open(item, cx) {
    const url = item && openUrl(item);
    if (!url) return;
    cx.spawn(async (cx) => {
      await openLink(url, { kind: "plannotator", folder: item.projectRoot, machine: item.machine }, () => cx.open_url(url));
      closeOverlay(props().overlay);
    });
  }

  /**
   * @param {ReviewItem} item
   * @returns {void}
   */
  focus(item) {
    if (!item.terminal) return;
    run("agent.focus", { terminal: item.terminal });
    closeOverlay(props().overlay);
  }

  /** @param {Context} cx @returns {Element} */
  render(cx) {
    const th = /** @type {Theme} */ (theme());
    const list = queue();
    this.at = Math.min(this.at, Math.max(0, list.length - 1));
    this.ages = list.map((r) => age(r.startedAt, t)).join();
    /**
     * @param {string} text
     * @param {boolean} [accent]
     */
    const chip = (text, accent = false) => h_flex().flex_none().h(18).px(7).items_center().rounded_full().text_size(10.5)
      .bg(accent ? `${th.accent}33` : `${th.foreground}0d`).text_color(accent ? th.foreground : th.muted).child(text);

    /**
     * @param {ReviewItem} r
     * @param {number} i
     */
    const row = (r, i) => {
      const url = openUrl(r), selected = i === this.at && Boolean(url), title = reviewTitle(r, t);
      const machine = r.machine ?? t("machine.local");
      const agent = [r.agent, r.version > 1 ? t("row.version", { n: r.version }) : null].filter(Boolean).join(", ");
      const since = r.seenAt && Date.now() - r.seenAt >= 60000 ? t("row.unreachable", { age: age(r.seenAt, t) }) : t("row.unreachableNow");
      const tile = h_flex().size(28).flex_none().items_center().justify_center().rounded(7)
        .bg(selected ? `${th.accent}26` : `${th.foreground}14`).text_color(selected ? th.accent : th.foreground)
        .child(svg(`mods/reviews/${MODE_ICON[r.mode] ?? "file-text"}.svg`).size(14));
      const meta = h_flex().mt(3).gap(6).items_center().min_w(0)
        .when(Boolean(r.spaceName), (el) => el.child(div().flex_none().font_family(MONO).text_size(10.5).text_color(th.muted).child(r.spaceName)))
        .child(chip(machine))
        .when(r.stale, (el) => el.child(div().id(`rv-${r.key}-down`).min_w(0).truncate().text_size(11).text_color(th.ansi3)
          .tooltip(t("row.unreachableTip", { machine })).child(since)))
        .when(!r.stale && Boolean(agent), (el) => el.child(div().min_w(0).truncate().text_size(11).text_color(th.dim).child(agent)));
      const right = r.stale
        ? div().flex_none().font_family(MONO).text_size(10.5).text_color(th.dim).child(age(r.startedAt, t))
        : v_flex().flex_none().items_end().gap(4)
          .child(h_flex().gap(4).items_center()
            .child(div().font_family(MONO).text_size(10.5).text_color(th.dim).child(age(r.startedAt, t)))
            .child(h_flex().id(`rv-${r.key}-term`).size(24).items_center().justify_center().rounded(6).text_color(th.dim)
              .tooltip(r.terminal ? t("row.terminal") : t("row.noTerminal"))
              .when(Boolean(r.terminal), (el) => el.cursor_pointer().hover((s) => s.bg(th.hover).text_color(th.foreground))
                .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                .on_click((_e, cx) => { cx.stop_propagation(); this.focus(r); }))
              .when(!r.terminal, (el) => el.opacity(0.45).cursor_default())
              .child(svg("mods/reviews/terminal.svg").size(13))))
          .child(chip(r.gate ? t("row.gate") : t("row.feedback"), r.gate));
      return h_flex().id(`rv-${r.key}`).gap(10).p(8).items_center().rounded(8)
        .when(selected, (el) => el.bg(`${th.accent}1f`))
        .when(Boolean(url), (el) => el.cursor_pointer().hover((s) => s.bg(selected ? `${th.accent}1f` : th.hover))
          .on_click((_e, cx) => this.open(r, cx)))
        .when(r.stale, (el) => el.opacity(0.55))
        .when(!r.stale && !url, (el) => el.opacity(0.45).cursor_default().tooltip(t("row.notForwarded", { port: r.port, machine })))
        .child(tile)
        .child(v_flex().flex_1().min_w(0)
          .child(div().id(`rv-${r.key}-title`).min_w(0).truncate().text_size(12.5).font_semibold().text_color(r.stale ? th.muted : th.foreground)
            .tooltip(`${title}\n${t("row.started", { time: clock(r.startedAt) })}`).child(title))
          .child(meta))
        .child(right);
    };

    return v_flex().id("reviews").track_focus(this.handle).size_full().p(10).gap(2).bg(th.popover).text_color(th.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "down" && list.length) this.at = (this.at + 1) % list.length;
        else if (e.key === "up" && list.length) this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "enter") this.open(list[this.at], cx);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.notify();
      })
      .child(h_flex().flex_none().gap(8).items_center().px(4).pt(2).pb(8)
        .child(div().text_size(13).font_bold().child(t("header.title")))
        .when(list.length > 0, (el) => el.child(chip(String(list.length), true))))
      .child(list.length === 0
        ? div().px(4).py(6).text_size(11.5).text_color(th.dim).child(t("empty"))
        : v_flex().id("rv-list").flex_1().min_h(0).overflow_y_scrollbar().child(v_flex().flex_none().gap(2).children(list.map(row))))
      .child(h_flex().flex_none().gap(6).items_center().mt(4).px(4).pt(8).pb(2).border_t_1().border_color(`${th.foreground}1a`)
        .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(th.dim).child(t("footer.hint")))
        .child(div().flex_none().font_family(MONO).text_size(10.5).text_color(th.dim).child(t("footer.keys"))));
  }
}
