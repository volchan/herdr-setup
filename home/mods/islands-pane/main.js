// A pane's header, for layouts that frame their panes:
//   { "tab": "active", "pane": { "header": { "content": { "mod": "islands-pane" } } } }
// Shows the program's icon (the app's program table), the agent's name or
// the terminal's title, the folder, and the agent's status; buttons split, zoom and close
// this pane. Props from the app: { pane, terminal }. Click: focus the pane.

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home, shared, layout, openOverlay } from "herdr";

// The header at "main_opacity" in islands-workspace-chrome/settings.json (1 when unset), like the pane under it.
// Over a background picture with see-through terminals, at the terminals' opacity instead.
const mainFill = (c) => {
  const see = seeThroughOpacity();
  if (see !== null && /^#[0-9a-f]{6}$/i.test(c)) return c + Math.round(see * 255).toString(16).padStart(2, "0");
  const o = shared("islands.mainOpacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

// The panes' opacity when the background picker made them see-through on the shown layout: it
// records { layout, opacity } in shared state, clears the terminals and gives the pane frame the
// theme's background at that opacity. Null otherwise, so other setups look as they always have.
// Same as seeThroughOpacity in the mods' kit/theme.js.
function seeThroughOpacity() {
  const s = shared("backgrounds.seeThrough");
  if (!s || typeof s !== "object" || s.layout !== shared("layout")) return null;
  const root = layout();
  if (!root || typeof root.background !== "object" || typeof root.background?.image !== "string") return null;
  const o = Number(s.opacity);
  return Number.isFinite(o) && o < 1 ? Math.max(0, o) : null;
}

// The borders' color: light or dark when the background picker wrote one of its two into the
// layout's main pane frame, else the theme's. Other custom colors there don't change the mods.
// None in the Wallpaper mod hides them: it records borders: "none" for the shown layout.
const wallpaperBordersHidden = () => {
  const s = shared("backgrounds.seeThrough");
  return Boolean(s && typeof s === "object" && s.layout === shared("layout") && s.borders === "none");
};
const PICKER_BORDERS = ["#ffffff26", "#00000059"];
const edge = (t) => {
  if (wallpaperBordersHidden()) return "#00000000";
  const c = find(layout(), "main")?.content?.pane?.border?.color;
  return PICKER_BORDERS.includes(c) ? c : t.border;
};

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

const isNvim = (p) => p.program?.key === "nvim";

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class Pane extends View {
  init() { this.hovered = false; }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(t, id, icon, command, args) {
    return div()
      .id(id)
      .p(3)
      .rounded(4)
      .text_color(t.dim)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run(command, args);
      })
      .child(svg(`mods/pane/${icon}.svg`).size(14));
  }

  render(cx) {
    const t = theme();
    const p = this.me();
    if (!p) return div();
    // A name the pane was given (pane.rename) wins, so a mod pane can say "Chat" instead of its folder name.
    const name = p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const pic = icon(p.program, 14, p.program?.agent ? t.accent : t.dim);
    const st = p.status;
    const pane = p.pane;
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(10)
      .gap(8)
      .items_center()
      .rounded_t(13).bg(mainFill(t.background)) // sits inside a 14px card
      .border_b(1)
      .border_color(edge(t))
      .text_size(12)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(pic), (el) => el.child(pic))
      .child(div().flex_none().truncate().max_w(260).text_color(t.foreground).child(name))
      .when(Boolean(p.program?.agent && p.title && p.title !== name), el => el.child(div().flex_none().max_w(320).truncate().text_color(t.dim).child(`· ${p.title}`)))
      .child(div().flex_1().min_w(0).truncate().font_family("JetBrainsMono Nerd Font").text_size(11.5).text_color(t.dim).child(folder(p.cwd)))
      .when(["working", "blocked", "done"].includes(st), el => el.child(h_flex().flex_none().gap(6).items_center().text_color(st === "blocked" ? t.blocked : t.dim)
        .child(div().size(7).rounded_full().bg(t[st]))
        .child(st === "working" ? "en cours" : st === "done" ? "terminé" : "te demande")))
      .when(isNvim(p), el => el.child(div().id(`ph-k-${pane}`).flex_none().h(20).px(7).gap(5).flex().items_center().rounded(5).cursor_pointer().text_size(11).text_color(t.dim)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .tooltip("Neovim keys cheat sheet")
        .on_click((_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "filetree", kind: "dialog", width: 540, height: 620, props: { nvimKeys: true } }); })
        .child(svg("mods/filetree/keyboard.svg").size(13).flex_none()).child("nvim keys")))
      .when(this.hovered, el => el
        .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
        .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane })));
  }
}
