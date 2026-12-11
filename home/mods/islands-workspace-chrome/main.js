import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, run, props, window, shared, setShared, updates, layout, appHome, openOverlay, readTextFile, watchFolder, exec, notify, spaces, checking } from "herdr";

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
// The islands the layout draws itself (rail, top bar, files) take the same fill as the mods' islands:
// the theme's chrome at the islands' opacity, so they look alike and follow the setting.
const LAYOUT_ISLANDS = ["sidebar", "topbar", "files-island"];
function syncIslands() {
  const root = layout();
  const want = islandFill(theme().chrome);
  if (!root || LAYOUT_ISLANDS.every((id) => !find(root, id) || find(root, id).background === want)) return;
  const next = JSON.parse(JSON.stringify(root));
  for (const id of LAYOUT_ISLANDS) { const n = find(next, id); if (n) n.background = want; }
  run("layout.set", { layout: next });
}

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
// Slides the rail to `to` px in about 180 ms (ease-out). A newer slide, from either rail mod, stops this one.
function slideRail(cx, to) {
  const from = find(layout(), "sidebar")?.size?.px ?? to;
  if (from === to) return;
  const token = Date.now() + Math.random(), start = Date.now(), ms = 180;
  setShared("rail.anim", token);
  const task = cx.timer.every(16, () => {
    if (shared("rail.anim") !== token) { task.cancel(); return; }
    const k = Math.min(1, (Date.now() - start) / ms), eased = 1 - Math.pow(1 - k, 3);
    run("layout.resize", { id: "sidebar", px: Math.round(from + (to - from) * eased) });
    if (k >= 1) task.cancel();
  });
}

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
    if (p?.footer || props()?.footer) { this.watchPending(cx); this.watchSetup(cx); this.watchDocker(cx); return; }
    if (p?.lights || props()?.lights) return;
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
    const py = () => (window()?.platform === "windows" ? "python" : "python3");
    const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } }; // null when missing
    // An installed copy fetches from GitHub, so at most hourly; the source's status is local and cheap.
    let fetched = 0;
    const check = async (cx) => {
      const setup = await readJson(`${appHome()}/setup.json`);
      let state = null;
      try {
        if (setup?.source) {
          if (Date.now() - fetched < 3600000) return;
          fetched = Date.now();
          const r = await exec(py(), [`${setup.source}/setup/configure.py`, "--check", "--home", appHome()], { timeout: 120000 });
          state = JSON.parse(r.stdout);
          if (state.update && this.notified !== state.latest) {
            this.notified = state.latest;
            notify({ title: "Mise à jour du setup Herdr", body: `Version ${state.latest} disponible (installée : ${state.current})`, level: "info", timeout: 15000,
              action: { name: "mod.open", args: { name: "mod-updates" } } });
          }
        } else if (await readTextFile(`${appHome()}/.publish-repo`).catch(() => null)) {
          const r = await exec(py(), [`${appHome()}/bin/herdr-setup-export`, "--status"], { timeout: 60000 });
          const st = JSON.parse(r.stdout);
          state = { role: "source", update: st.pending.length > 0 || st.dirty > 0 };
        }
      } catch { return; }
      setShared("setup.update", state);
      cx.notify();
    };
    cx.spawn(check);
    cx.timer.every(60000, (cx) => cx.spawn(check));
  }
  // The Docker button shows when this computer or the active space's machine has the docker command;
  // the foot block grows by one button for it.
  // The Docker button follows the active space: shown when its machine has the docker command, or when
  // it is a devcontainer without one whose host (this computer) has it, as the Docker window then
  // falls back to the host. this.dockerOn names the machine whose Docker the window shows.
  watchDocker(cx) {
    this.docker = false; this.dockerOn = "";
    this.watchDockerUpdate(cx);
    if (checking()) return;
    const probe = async (on) => {
      try {
        if (!on && window()?.platform === "windows") return { docker: (await exec("where", ["docker"])).code === 0 };
        const out = (await exec("sh", ["-c", "command -v docker >/dev/null 2>&1 && echo docker; { [ -f /.dockerenv ] || [ -f /run/.containerenv ]; } && echo ctr"], { on, timeout: 20000 })).stdout;
        return { docker: out.includes("docker"), container: out.includes("ctr") };
      } catch { return { docker: false }; }
    };
    const known = new Map();
    let last;
    const check = async (cx, force) => {
      const machine = spaces().find((s) => s.active)?.machine ?? null;
      if (!force && machine === last) return;
      last = machine;
      if (force || !known.has(machine)) {
        const here = await probe(machine);
        let on = here.docker ? machine : null, found = here.docker;
        if (!found && machine && here.container) found = (await probe(null)).docker;
        known.set(machine, { found, on: on ?? "" });
      }
      if (machine !== last) return; // the space changed again while probing
      const { found, on } = known.get(machine);
      if (found !== this.docker) run("layout.resize", { id: "sidebar-footer", px: found ? 246 : 200 });
      this.docker = found; this.dockerOn = on;
      cx.notify();
    };
    cx.spawn((cx) => check(cx, true));
    cx.timer.every(1000, (cx) => cx.spawn((cx) => check(cx, false)));
    cx.timer.every(60000, (cx) => cx.spawn((cx) => check(cx, true)));
  }
  // Docker updates, hourly and when the active space's machine changes: Docker Desktop through its own
  // CLI, a Linux engine through apt or dnf's cached package lists. Shared as { "<machine>|": {...} }
  // for the Docker window, which runs the update.
  watchDockerUpdate(cx) {
    if (checking()) return;
    const SCRIPT = `if docker desktop version >/dev/null 2>&1; then v=$(docker desktop update --check-only 2>&1 | sed -n 's/^Docker Desktop \\([0-9.]*\\) is available.*/\\1/p'); [ -n "$v" ] && echo "desktop $v"; exit 0; fi
command -v docker >/dev/null 2>&1 || exit 0
if command -v apt >/dev/null 2>&1; then v=$(apt list --upgradable 2>/dev/null | sed -n 's#^docker-ce/[^ ]* \\([^ ]*\\) .*#\\1#p' | head -1); [ -n "$v" ] && echo "engine $v apt"; exit 0; fi
if command -v dnf >/dev/null 2>&1; then v=$(dnf -q check-update docker-ce 2>/dev/null | awk '/^docker-ce/{print $2; exit}'); [ -n "$v" ] && echo "engine $v dnf"; fi`;
    const check = async (on) => {
      try {
        const r = on || window()?.platform !== "windows" ? await exec("sh", ["-c", SCRIPT], { on, timeout: 60000 })
          : await exec("docker", ["desktop", "update", "--check-only"], { timeout: 60000 });
        const out = r.stdout.trim();
        const win = out.match(/Docker Desktop ([0-9.]+) is available/);
        if (win) return { kind: "desktop", latest: win[1] };
        const [kind, latest, pm] = out.split(" ");
        return kind === "desktop" || kind === "engine" ? { kind, latest, pm } : null;
      } catch { return null; }
    };
    let last, at = 0;
    const tick = async (cx) => {
      const machine = spaces().find((s) => s.active)?.machine ?? null;
      if (machine === last && Date.now() - at < 3600000 && !shared("docker.recheck")) return;
      last = machine; at = Date.now(); setShared("docker.recheck", false);
      const found = {};
      for (const on of machine ? [null, machine] : [null]) { const u = await check(on); if (u) found[on ?? ""] = u; }
      setShared("docker.update", found);
      cx.notify();
    };
    cx.spawn((cx) => tick(cx));
    cx.timer.every(5000, (cx) => cx.spawn((cx) => tick(cx)));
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
    const t = theme(), n = (this.pending?.length ?? 0) + (shared("setup.update")?.update && shared("setup.update")?.role !== "source" ? 1 : 0);
    const open = () => openOverlay({ mod: "mod-updates", kind: "dialog", width: 900, height: 780 });
    const base = row("mod-updates", "refresh", n ? `Mod updates (${n})` : "Mod updates", !n, open);
    return n ? base.text_color(t.accent).font_semibold().bg(t.accent + "1f").hover((s) => s.bg(t.accent + "33")) : base;
  }
  render() {
    const t = theme();
    const collapsed = props()?.footer ? narrow() : false; // the brand row sits by the window buttons: never a rail
    if (!props()?.footer) syncSeeThrough();
    if (props()?.top) syncIslands();
    if (props()?.footer) {
      // The rail's foot: 44 px icon buttons, at the same place folded or unfolded (the drawer only adds the labels).
      const n = (this.pending?.length ?? 0) + (shared("setup.update")?.update && shared("setup.update")?.role !== "source" ? 1 : 0);
      const rail = window()?.platform === "macos" ? 78 : 64;
      const inset = Math.round((rail - 2) / 2 - 22);
      const hover = (h, cx) => {
        setShared("rail.footer", h);
        this.railTask?.cancel();
        if (!h) this.railTask = cx.timer.after(250, (cx) => {
          if (shared("rail.spaces") || shared("rail.footer") || !shared("rail.opened")) return;
          setShared("rail.opened", false);
          slideRail(cx, rail);
        });
      };
      // A dialog covers the drawer, which then never hears the mouse leave: fold it before opening one.
      const fold = (cx) => {
        setShared("rail.footer", false); setShared("rail.spaces", false);
        if (!shared("rail.opened")) return;
        setShared("rail.opened", false);
        slideRail(cx, rail);
      };
      const btn = (id, icon, tip, action, color, badge) => h_flex().id(id).h(44).gap(4).items_center().rounded(10)
        .when(collapsed, (el) => el.w(44)).when(!collapsed, (el) => el.w_full().pr(10))
        .text_color(color ?? (collapsed ? t.dim : t.muted)).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((e, cx) => { fold(cx); action(e, cx); })
        .when(collapsed, (el) => el.tooltip(tip))
        .child(h_flex().relative().size(44).flex_none().items_center().justify_center()
          .child(svg(`mods/islands-workspace-chrome/${icon}.svg`).size(18))
          .when(Boolean(badge), (el) => el.child(badge)))
        .when(!collapsed, (el) => el.child(div().flex_1().min_w(0).truncate().text_size(12.5).child(tip)));
      return v_flex().id("rail-foot").size_full().justify_end().gap(2).pb(8).pl(inset).when(!collapsed, (el) => el.pr(8))
        .on_hover((h, cx) => hover(h, cx))
        .when(Boolean(this.docker), (el) => {
          const update = shared("docker.update")?.[this.dockerOn];
          return el.child(btn("docker", "docker", update ? `Docker · mise à jour ${update.latest.replace(/^\d+:/, "").split("-")[0]} disponible` : "Docker", () => openOverlay({ mod: "docker", kind: "dialog", width: 1160, height: 740 }), null,
            update ? div().absolute().top(9).right(8).size(9).rounded(5).bg(t.accent).border_2().border_color(t.chrome) : null));
        })
        .child(btn("mod-updates", "refresh", "Mod updates", () => openOverlay({ mod: "mod-updates", kind: "dialog", width: 900, height: 780 }), n > 0 ? t.accent : null,
          n > 0 ? div().absolute().top(4).right(4).min_w(15).h(15).px(3).rounded(8).bg(t.accent).text_color(t.background).text_size(10).font_bold().flex().items_center().justify_center().child(String(n)) : null))
        .child(btn("machine", "monitor", "Ajouter une machine", () => run("mod.open", { name: "machine-add" })))
        .child(btn("background", "image", "Fond d'écran", () => run("mod.open", { name: "background-settings" })))
        .child(btn("settings", "settings", "Réglages", () => run("app.settings"), null,
          updates().app.ready ? div().absolute().top(8).right(8).size(6).rounded_full().bg(t.accent) : null));
    }
    // Redesign: the rail's top keeps room for the window buttons; the top bar's right end holds the
    // command box (the palette) and the clock.
    if (props()?.lights) return div().size_full();
    if (props()?.top) return h_flex().size_full().pr(14).gap(14).items_center().justify_end()
      .child(h_flex().id("commands").w(250).h(30).px(10).gap(8).items_center().rounded(8).bg(t.foreground + "0a").border_1().border_color(t.foreground + "1a")
        .text_size(12.5).text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => run("app.palette"))
        .child(svg("mods/islands-workspace-chrome/search.svg").size(14))
        .child(div().flex_1().child("Commandes"))
        .child(div().font_family("JetBrainsMono Nerd Font").text_size(11).child(window()?.platform === "macos" ? "⇧⌘P" : "Ctrl Shift P")))
      .child(div().flex_none().font_family("JetBrainsMono Nerd Font").text_size(12).text_color(t.dim).child(this.now ?? clock()));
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
