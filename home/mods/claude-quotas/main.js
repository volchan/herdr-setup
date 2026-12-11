import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, readTextFile, focused, panes, theme, home, checking } from "herdr";

// Reads what the session-bar Claude Code plugin writes: one JSON file per terminal.
const isClaude = (pane) => Boolean(pane && (pane.app === "claude-code" || pane.program?.key === "claude"));

function where() {
  const f = focused();
  const pane = f?.pane ? panes().find((p) => p.pane === f.pane) : null;
  return { pane, terminal: pane?.terminal ?? f?.terminal ?? null };
}

const modelName = (id) => {
  const m = /(opus|sonnet|haiku|fable)[-_ ]?(\d+)?(?:[-.](\d+))?/i.exec(id ?? "");
  if (!m) return id ?? "";
  return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}${m[2] ? ` ${m[2]}${m[3] ? `.${m[3]}` : ""}` : ""}`;
};
const windowLabel = (n) => (!n ? null : n >= 1_000_000 ? `${n / 1_000_000}M` : `${Math.round(n / 1000)}k`);

export default class ClaudeQuotas extends View {
  init(_props, cx) {
    this.info = null;
    this.for = undefined;
    if (checking()) return;
    cx.timer.every(4000, (cx) => this.read(cx));
  }

  read(cx) {
    const { pane, terminal } = where();
    if (!terminal || !isClaude(pane)) { if (this.info) { this.info = null; cx.notify(); } return; }
    const [host, id] = terminal.includes("/") ? terminal.split("/") : [null, terminal];
    if (!/^[\w.-]+$/.test(id)) return;
    cx.spawn(async (cx) => {
      let info = null;
      try {
        if (host) {
          const r = await exec("sh", ["-c", `cat "$HOME/.local/state/herdr-session-bar/${id}.json"`], { on: host });
          if (r.code === 0) info = JSON.parse(r.stdout);
        } else {
          info = JSON.parse((await readTextFile(`${home()}/.local/state/herdr-session-bar/${id}.json`)) ?? "null");
        }
      } catch {}
      if (where().terminal !== terminal) return;
      this.info = info;
      cx.notify();
    });
  }

  render(cx) {
    const t = theme();
    const { terminal } = where();
    if (terminal !== this.for) { this.for = terminal; this.info = null; this.read(cx); }
    const i = this.info;
    const color = (v, base) => (v >= 95 ? t.ansi1 : v >= 80 ? t.ansi3 : base);
    const base = { ctx: t.ansi6, "5h": t.ansi5, "7d": t.ansi2 };
    const cell = (m) =>
      v_flex().flex_1().min_w(0).gap(5)
        .child(h_flex().items_center().justify_between()
          .child(div().text_size(11).text_color(t.dim).child(m.label))
          .child(div().text_size(12).font_medium().text_color(t.foreground).child(`${m.percent}%`)))
        .child(div().w_full().h(4).rounded(2).bg(t.raised)
          .child(div().h(4).rounded(2).bg(color(m.percent, base[m.label] ?? t.accent)).w(`${Math.max(2, Math.min(m.percent, 100))}%`)));
    const title = i
      ? [modelName(i.model), i.effort, windowLabel(i.window)].filter(Boolean).join(" · ")
      : "no claude session";
    return v_flex().size_full().rounded(13).overflow_hidden().bg(t.background).px(14).py(10).gap(8).justify_center().text_color(t.foreground)
      .child(div().text_size(10.5).font_semibold().text_color(t.dim).truncate().child(`CLAUDE · ${title.toUpperCase()}`))
      .child(i?.meters?.length
        ? h_flex().gap(16).children(i.meters.map(cell))
        : div().text_size(11.5).text_color(t.dim).child(i ? "No usage yet" : "Focus a Claude Code pane"));
  }
}
