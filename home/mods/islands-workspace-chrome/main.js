import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, run, props, window, shared, setShared, updates, layout, appHome, openOverlay, readTextFile, watchFolder, exec, notify } from "herdr";

// A #rrggbb color at an opacity (0..1), as #rrggbbaa. Other colors stay as they are.
const fade = (c, o) => typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)
  ? c : c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
// The islands' fill at "opacity" in this mod's settings.json (1 when unset).
// With the background picker's see-through panes, at the panes' opacity instead.
const islandFill = (c) => fade(c, wallpaperOpacity() ?? shared("islands.opacity"));

// The main panel's fill comes from the layout, not a mod, so "main_opacity" rewrites
// the main pane's background there: the theme's background, faded. At 1 it goes back
// to the plain theme color. Only writes when the value differs.
function applyMainOpacity() {
  const root = layout();
  const pane = find(root, "main")?.content?.pane;
  if (!pane) return;
  // The background picker made the panes see-through: their frame is the theme's background at
  // that opacity, written as a color, so it is written again when the theme changes (render).
  if (seeThroughOpacity() !== null) { syncSeeThrough(); return; }
  const o = shared("islands.mainOpacity");
  const want = typeof o === "number" && o < 1 ? fade(theme().background, o) : "background";
  if (pane.background === want) return;
  const next = JSON.parse(JSON.stringify(root));
  find(next, "main").content.pane.background = want;
  run("layout.set", { layout: next });
}

/** See-through panes: the main pane frame at the theme's background and the panes' opacity. */
function syncSeeThrough() {
  const root = layout();
  const pane = find(root, "main")?.content?.pane;
  const o = seeThroughOpacity();
  if (!pane || o === null) return;
  const want = fade(theme().background, o);
  if (pane.background === want) return;
  const next = JSON.parse(JSON.stringify(root));
  find(next, "main").content.pane.background = want;
  run("layout.set", { layout: next });
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The panes' opacity when the background picker made them see-through on the shown layout: it
// records { layout, opacity } in shared state, clears the terminals and gives the pane frame the
// theme's background at that opacity. Null otherwise, so other setups look as they always have.
// Same as seeThroughOpacity in the mods' kit/theme.js.
// The opacity the Wallpaper mod recorded for the shown layout, 1 (solid) included, so its 100%
// wins over islands.opacity. Null when it recorded none for this layout.
function wallpaperOpacity() {
  const s = shared("backgrounds.seeThrough");
  if (!s || typeof s !== "object" || s.layout !== shared("layout")) return null;
  const o = Number(s.opacity);
  return Number.isFinite(o) ? Math.min(1, Math.max(0, o)) : null;
}

function seeThroughOpacity() {
  const s = shared("backgrounds.seeThrough");
  if (!s || typeof s !== "object" || s.layout !== shared("layout")) return null;
  const root = layout();
  if (!root || typeof root.background !== "object" || typeof root.background?.image !== "string") return null;
  const o = Number(s.opacity);
  return Number.isFinite(o) && o < 1 ? Math.max(0, o) : null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 100;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 78 : 44 });
}

const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
// The runtime has no Intl: format the date and the time by hand.
const clock = () => {
  const n = new Date(), two = (v) => String(v).padStart(2, "0");
  return `${DAYS[n.getDay()]} ${n.getDate()} ${MONTHS[n.getMonth()]} · ${two(n.getHours())}:${two(n.getMinutes())}`;
};

export default class WorkspaceChrome extends View {
  // The header copy reads settings.json and shares both opacities with every islands mod,
  // again whenever the file changes.
  init(p, cx) {
    if (p?.footer || props()?.footer) { this.watchPending(cx); this.watchSetup(cx); return; }
    this.now = clock();
    cx.timer.every(1000, (cx) => { const n = clock(); // cheap check each second: it redraws only when the minute changes
      if (n !== this.now) { this.now = n; cx.notify(); } });
    const dir = `${appHome()}/mods/islands-workspace-chrome`;
    const clamp = (v) => (typeof v === "number" ? Math.min(1, Math.max(0, v)) : 1);
    cx.spawn(async () => {
      for (;;) {
        let s = {};
        try { s = JSON.parse((await readTextFile(`${dir}/settings.json`)) ?? "{}"); } catch {}
        const o = clamp(s.opacity), main = clamp(s.main_opacity);
        if (shared("islands.opacity") !== o) setShared("islands.opacity", o);
        if (shared("islands.mainOpacity") !== main) setShared("islands.mainOpacity", main);
        applyMainOpacity();
        await watchFolder(dir);
      }
    });
  }
  button(id, label, action) {
    const t = theme();
    return div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
  }
  // Mods with an upstream update, from the daily check's pending.json; read on the first draw, then every 20 s.
  // An installed copy of the shared setup (setup.json, written by its installer) checks its GitHub repository hourly.
  watchSetup(cx) {
    const check = async () => {
      let setup;
      try { setup = JSON.parse(await readTextFile(`${appHome()}/setup.json`)); } catch {
        // The machine the setup is published from: count what is not published yet.
        let source = null;
        try {
          if (await readTextFile(`${appHome()}/.publish-repo`)) {
            const r = await exec(window()?.platform === "windows" ? "python" : "python3", [`${appHome()}/bin/herdr-setup-export`, "--status"], { timeout: 60000 });
            const st = JSON.parse(r.stdout);
            source = { role: "source", update: st.pending.length > 0 || st.dirty > 0 };
          }
        } catch {}
        setShared("setup.update", source);
        cx.notify();
        return;
      }
      try {
        const py = window()?.platform === "windows" ? "python" : "python3";
        const r = await exec(py, [`${setup.source}/setup/configure.py`, "--check", "--home", appHome()], { timeout: 120000 });
        const u = JSON.parse(r.stdout);
        setShared("setup.update", u);
        if (u.update && this.notified !== u.latest) {
          this.notified = u.latest;
          notify({ title: "Mise à jour du setup Herdr", body: `Version ${u.latest} disponible (installée : ${u.current})`, level: "info", timeout: 15000,
            action: { name: "mod.open", args: { name: "mod-updates" } } });
        }
        cx.notify();
      } catch {}
    };
    // The source's status is local and cheap; an installed copy fetches from GitHub, so at most hourly.
    let fetched = 0;
    const tick = async () => {
      const installed = await readTextFile(`${appHome()}/setup.json`).then(() => true, () => false);
      if (installed && Date.now() - fetched < 3600000) return;
      if (installed) fetched = Date.now();
      await check();
    };
    cx.spawn(tick);
    cx.timer.every(60000, () => cx.spawn(tick));
  }
  watchPending(cx) {
    this.pending = [];
    const read = async () => {
      let n = [];
      try { n = JSON.parse((await readTextFile(`${appHome()}/data/mod-update/pending.json`)) ?? "{}").pending ?? []; } catch {}
      if (n.join() !== this.pending.join()) { this.pending = n; cx.notify(); }
    };
    cx.spawn(read);
    cx.timer.every(20000, () => cx.spawn(read));
  }
  updatesRow(row, collapsed) {
    const t = theme(), n = (this.pending?.length ?? 0) + (shared("setup.update")?.update ? 1 : 0);
    const open = () => openOverlay({ mod: "mod-updates", kind: "dialog", width: 900, height: 780 });
    const base = row("mod-updates", "refresh", n ? `Mod updates (${n})` : "Mod updates", !n, open);
    return n ? base.text_color(t.accent).font_semibold().bg(t.accent + "1f").hover((s) => s.bg(t.accent + "33")) : base;
  }
  render() {
    const t = theme();
    const collapsed = props()?.footer ? narrow() : false; // the brand row sits by the window buttons: never a rail
    if (!props()?.footer) syncSeeThrough();
    if (props()?.footer) {
      // Bigger icons on the macOS rail, matching the space tiles.
      const big = collapsed && (find(layout(), "sidebar")?.size?.px ?? 0) >= 70;
      const row = (id, icon, label, dim, action) => h_flex().id(id).h(28).px(collapsed ? 6 : 8).gap(9).items_center().rounded(8).when(collapsed, el => el.justify_center())
        .text_color(dim ? t.dim : t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
        .on_click(action).child(svg(`mods/islands-workspace-chrome/${icon}.svg`).size(big ? 18 : 14))
        .when(!collapsed, el => el.child(div().min_w(0).truncate().child(label)));
      return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(t.chrome)).px(collapsed ? 5 : 8).py(8).text_size(13) // its own card, no divider
        .child(row("settings", "settings", "Settings", false, () => run("app.settings"))
          .when(Boolean(updates().app.ready), el => el.child(div().size(6).rounded_full().bg(t.accent))))
        .child(row("background", "settings", "Background", true, () => run("mod.open", { name: "background-settings" })))
        .child(row("machine", "plus", "Add machine", true, () => run("mod.open", { name: "machine-add" })))
        .child(this.updatesRow(row, collapsed));
    }
    const lights = window()?.platform === "macos" && !window()?.fullscreen;
    const left = lights ? 92 : 14;
    const width = find(layout(), "sidebar")?.size?.px ?? Infinity;
    if (lights && width < 78) run("layout.resize", { id: "sidebar", px: 78 });
    const showSearch = width >= left + 26 + 4 + 26 + 10 + 4;
    return h_flex().size_full().relative().rounded(13).overflow_hidden().bg(islandFill(t.chrome)).when(collapsed, el => el.justify_center()).when(!collapsed, el => el.pl(14).pr(10)).gap(4).items_center().text_size(13.5)
      .when(lights && !collapsed, el => el.pl(left))
      .when(!collapsed, el => el.child(div().flex_1()).child(h_flex().absolute().top(0).left(0).size_full().items_center().justify_center().child(div().flex_none().text_size(12).text_color(t.muted).child(this.now ?? clock()))))
      .when(collapsed && window()?.platform === "macos" && Boolean(window()?.fullscreen), el => el.child(image("frame/welcome/herdr.png").size(20).flex_none().rounded(5)))
      .when(!collapsed && showSearch, el => el.child(this.button("search", svg("mods/islands-workspace-chrome/search.svg").size(15), () => run("mod.open", { name: "picker" }))))
      // On the macOS rail the traffic lights fill the row; the agents list's » unfolds it.
      .when(!(collapsed && window()?.platform === "macos"), el => el.child(this.button("sidebar-toggle", svg("mods/islands-workspace-chrome/sidebar.svg").size(15), toggleSidebar)));
  }
}
