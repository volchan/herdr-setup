import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, run, props, window, shared, setShared, updates, layout, appHome, openOverlay, readTextFile, watchFolder, exec, notify, spaces, checking } from "herdr";

// A #rrggbb color at an opacity (0..1), as #rrggbbaa. Other colors stay as they are.
const fade = (c, o) => typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)
  ? c : c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
// The islands' fill at "opacity" in this mod's settings.json (1 when unset).
const islandFill = (c) => fade(c, shared("islands.opacity"));

// The main panel's fill comes from the layout, not a mod, so "main_opacity" rewrites
// the main pane's background there: the theme's background, faded. At 1 it goes back
// to the plain theme color. Only writes when the value differs.
function applyMainOpacity() {
  const root = layout();
  const pane = find(root, "main")?.content?.pane;
  if (!pane) return;
  const o = shared("islands.mainOpacity");
  const want = typeof o === "number" && o < 1 ? fade(theme().background, o) : "background";
  if (pane.background === want) return;
  const next = JSON.parse(JSON.stringify(root));
  find(next, "main").content.pane.background = want;
  run("layout.set", { layout: next });
}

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

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Herdr's layout doesn't animate: resizes block `id` to `to` px by steps (220 ms, ease-out) so its neighbours
// slide. Starts from the block's current size; a newer slide on the same owner stops this one. The first one is instant.
function slideBlock(owner, cx, id, to, done) {
  owner.slideTask?.cancel();
  const from = find(layout(), id)?.size?.px ?? to, start = Date.now();
  if (!owner.slid || from === to) { owner.slid = true; run("layout.resize", { id, px: to }); return done?.(); }
  owner.slideTask = cx.timer.every(16, () => {
    const k = Math.min(1, (Date.now() - start) / 220), eased = 1 - Math.pow(1 - k, 3);
    run("layout.resize", { id, px: Math.round(from + (to - from) * eased) });
    if (k < 1) return;
    owner.slideTask.cancel(); owner.slideTask = null; done?.();
  });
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
  // Mods with an upstream update, from the daily check's pending.json; read on the first draw, then every 20 s.
  // An installed copy of the shared setup (setup.json, written by its installer) checks its GitHub repository hourly.
  watchSetup(cx) {
    const py = () => (window()?.platform === "windows" ? "python" : "python3");
    const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } }; // null when missing
    // Only an installed copy (setup.json) checks, at most hourly as it fetches from GitHub. The source Mac
    // sees its unpublished work in the Mod updates window itself.
    let fetched = 0;
    const check = async (cx) => {
      const setup = await readJson(`${appHome()}/setup.json`);
      if (!setup?.source || Date.now() - fetched < 3600000) return;
      // Marked before the call: one check at a time; a failed one is tried again in 5 minutes.
      fetched = Date.now() - 3600000 + 300000;
      let state;
      try {
        const r = await exec(py(), [`${setup.source}/setup/configure.py`, "--check", "--home", appHome()], { timeout: 120000 });
        state = JSON.parse(r.stdout);
      } catch { return; }
      fetched = Date.now();
      if (state.update && this.notified !== state.latest) {
        this.notified = state.latest;
        notify({ title: "Mise à jour du setup Herdr", body: `Version ${state.latest} disponible (installée : ${state.current})`, level: "info", timeout: 15000,
          action: { name: "mod.open", args: { name: "mod-updates" } } });
      }
      setShared("setup.update", state);
      cx.notify();
    };
    cx.spawn(check);
    cx.timer.every(60000, (cx) => cx.spawn(check));
  }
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
      if (found !== this.docker) slideBlock(this, cx, "sidebar-footer", found ? 246 : 200);
      this.docker = found; this.dockerOn = on;
      cx.notify();
    };
    // A layout.set (a block dragged elsewhere, a layout file edit) puts the footer back at its file size.
    const refit = (cx) => {
      const want = this.docker ? 246 : 200;
      if (!this.slideTask && find(layout(), "sidebar-footer")?.size?.px !== want) slideBlock(this, cx, "sidebar-footer", want);
    };
    cx.spawn((cx) => check(cx, true));
    cx.timer.every(1000, (cx) => { refit(cx); cx.spawn((cx) => check(cx, false)); });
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
    // Per machine, at most hourly: switching spaces back and forth reuses the last answer.
    // docker.recheck: a time (an apt/dnf upgrade asks for a look once it has had time to finish).
    const seen = new Map();
    let busy = false;
    const tick = async (cx) => {
      if (busy) return;
      const machine = spaces().find((s) => s.active)?.machine ?? null, re = shared("docker.recheck");
      const forced = typeof re === "number" && Date.now() >= re;
      const keys = machine ? ["", machine] : [""];
      const due = keys.filter((k) => forced || !seen.has(k) || Date.now() - seen.get(k).at > 3600000);
      const shown = JSON.stringify(keys);
      if (!due.length && shown === this.dockerKeys) return;
      busy = true;
      if (forced) setShared("docker.recheck", false);
      for (const k of due) seen.set(k, { at: Date.now(), value: await check(k || null) });
      busy = false;
      this.dockerKeys = shown;
      setShared("docker.update", Object.fromEntries(keys.filter((k) => seen.get(k)?.value).map((k) => [k, seen.get(k).value])));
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
  // Windows and Linux draw no title bar with the islands layout: close, minimize and maximize as macOS's
  // traffic lights, where the rail keeps their room; the glyphs show while the pointer is over them.
  windowButtons() {
    const w = window();
    const light = (id, color, icon, action) => div().id(id).size(12).flex_none().rounded_full().bg(color).flex().items_center().justify_center()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run(action))
      .when(Boolean(this.lightsHover), (el) => el.child(svg(`mods/islands-workspace-chrome/${icon}.svg`).size(8).text_color("#00000099")));
    return h_flex().id("lights").size_full().pt(6).gap(8).items_center().justify_center() // pt: centred on the tab bar
      .on_hover((h, cx) => { this.lightsHover = h; cx.notify(); })
      .child(light("win-close", "#ff5f57", "win-close", "window.close"))
      .child(light("win-min", "#febc2e", "win-min", "window.minimize"))
      .child(light("win-max", "#28c840", w.maximized ? "win-restore" : "win-max", "window.maximize"));
  }

  render() {
    const t = theme();
    const collapsed = props()?.footer ? narrow() : false; // the brand row sits by the window buttons: never a rail
    if (props()?.top) { applyMainOpacity(); syncIslands(); } // the faded main pane follows a theme change
    if (props()?.footer) {
      // The rail's foot: 44 px icon buttons, at the same place folded or unfolded (the drawer only adds the labels).
      const n = (this.pending?.length ?? 0) + ((shared("setup.update")?.update || shared("setup.update")?.new > 0) && shared("setup.update")?.role !== "source" ? 1 : 0);
      const rail = window()?.platform === "macos" || window()?.buttons ? 78 : 64;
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
    if (props()?.lights) return window()?.buttons ? this.windowButtons() : div().size_full();
    if (props()?.top) return h_flex().size_full().pr(14).gap(14).items_center().justify_end()
      .child(h_flex().id("commands").w(250).h(30).px(10).gap(8).items_center().rounded(8).bg(t.foreground + "0a").border_1().border_color(t.foreground + "1a")
        .text_size(12.5).text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => run("app.palette"))
        .child(svg("mods/islands-workspace-chrome/search.svg").size(14))
        .child(div().flex_1().child("Commandes"))
        .child(div().font_family("JetBrainsMono Nerd Font").text_size(11).child(window()?.platform === "macos" ? "⇧⌘P" : "Ctrl ⇧ P")))
      .child(div().flex_none().font_family("JetBrainsMono Nerd Font").text_size(12).text_color(t.dim).child(this.now ?? clock()));
    return div();
  }
}
