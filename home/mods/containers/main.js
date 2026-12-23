import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, v_virtual_list, VirtualListScrollHandle } from "gpui-base";
import { exec, theme, props, openOverlay, closeOverlay, checking, run, spaces, window, shared, setShared, home } from "herdr";
import { t as tr, loadStrings, lang } from "./i18n.js";

// Containers on the active space's machine, whatever runs them: OrbStack, Docker Desktop or a Docker engine.
// Every command runs there through exec({ on }), so a remote space shows its own engine. Terminals and
// long-running logs open as Herdr panes in that space.
const I = (n) => `mods/containers/${n}.svg`;
const STATE_TOKEN = { working: "working", waiting: "blocked", done: "done", idle: "idle", queued: "ansi3", refresh: "dim", refreshing: "working", success: "ansi2", failed: "ansi1", warning: "ansi3", info: "accent", paused: "ansi3", stopped: "dim", offline: "dim", none: "dim" };
const stateIcon = (t, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);
const MONO = "JetBrainsMono Nerd Font";
const NAV = [["containers", "box"], ["images", "layers"], ["volumes", "hard-drive"], ["networks", "network"], ["system", "gauge"]];
// What runs the containers (k: orbstack, desktop or engine) and its version (rtv), told without asking the engine:
// the docker context, where /var/run/docker.sock points, OrbStack's orb command. The same script in
// islands-workspace-chrome (mods can't import each other).
const RUNTIME = String.raw`ver() { grep -Eo '[0-9]+\.[0-9]+(\.[0-9]+)?' | head -1; }
k=engine
case "$(docker context show 2>/dev/null)" in
orbstack) k=orbstack;;
desktop-linux) k=desktop;;
*) case "$(readlink /var/run/docker.sock 2>/dev/null)" in
  *orbstack*) k=orbstack;;
  */.docker/*) k=desktop;;
  *) if command -v orb >/dev/null 2>&1; then k=orbstack; elif docker desktop version >/dev/null 2>&1; then k=desktop; fi;;
  esac;;
esac
rtv() {
  case $k in
  orbstack) a=$(readlink -f "$(command -v orb)" 2>/dev/null | sed -n 's#\.app/.*#.app#p'); [ -n "$a" ] || a=/Applications/OrbStack.app
    defaults read "$a/Contents/Info" CFBundleShortVersionString 2>/dev/null || orb version 2>/dev/null | ver;;
  desktop) docker desktop version 2>/dev/null | ver;;
  *) docker --version 2>/dev/null | ver;;
  esac
}`;
// How Docker is reached on a machine: plainly, through a rootless daemon's socket (often not in
// DOCKER_HOST for a non-login shell), or with passwordless sudo. A devcontainer is flagged so the
// window can fall back to the host's Docker instead of offering an install inside the container.
// Line 1: state, mode, server version, rootless socket; line 2: "rt", the runtime and its version.
const PROBE = String.raw`ctr=; { [ -f /.dockerenv ] || [ -f /run/.containerenv ]; } && ctr=" ctr"
command -v docker >/dev/null 2>&1 || { echo "absent$ctr"; exit 0; }
${RUNTIME}
F='{{.ServerVersion}}|{{.OperatingSystem}}'; h=
sock=$XDG_RUNTIME_DIR; [ -n "$sock" ] || sock=/run/user/$(id -u); sock=$sock/docker.sock
if out=$(docker info --format "$F" 2>&1); then st="up$ctr plain"
else
  first=$out
  if [ -S "$sock" ] && out=$(DOCKER_HOST="unix://$sock" docker info --format "$F" 2>&1); then st="up$ctr rootless"; h=" unix://$sock"
  elif out=$(sudo -n docker info --format "$F" 2>/dev/null); then st="up$ctr sudo"
  else case "$first" in *ermission*) st="denied$ctr";; *) st="down$ctr";; esac; out=; fi
fi
case "$out" in *"|"*OrbStack*) k=orbstack;; *"|Docker Desktop"*) k=desktop;; *"|"*) [ "$k" = desktop ] && k=engine;; esac
v=$(printf %s "$out" | cut -d'|' -f1)
[ -n "$out" ] && st="$st $v"
echo "$st$h"
if [ "$k" = engine ] && [ -n "$out" ]; then echo "rt engine $v"; else echo "rt $k $(rtv)"; fi`;

const jsonLines = (s) => s.split("\n").map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
const lastLine = (r) => (r.stderr || r.stdout || "").trim().split("\n").pop();
const label = (labels, key) => (labels ?? "").split(",").find((l) => l.startsWith(key + "="))?.slice(key.length + 1) ?? null;
const hostPorts = (ports) => [...new Set((ports ?? "").split(", ").filter((p) => p.includes("->") && !p.startsWith("[::]"))
  .map((p) => p.split("->")[0].split(":").pop()))];
const PS = '{"ID":{{json .ID}},"Names":{{json .Names}},"Image":{{json .Image}},"State":{{json .State}},"Status":{{json .Status}},"Ports":{{json .Ports}},"Labels":{{json .Labels}},"Mounts":{{json .Mounts}}}';
// Last listing per machine, so reopening the window shows it at once while it refreshes.
const CACHE = {};
const dec = (x) => (lang() === "fr" ? x.replace(".", ",") : x);

export async function probe(machine) {
  if (!machine && window()?.platform === "windows") {
    const ver = async () => /(\d+\.\d+(\.\d+)?)/.exec((await exec("docker", ["desktop", "version"]).catch(() => null))?.stdout ?? "")?.[1];
    try {
      const r = await exec("docker", ["info", "--format", "{{.ServerVersion}}|{{.OperatingSystem}}"]);
      const [version, os = ""] = r.stdout.trim().split("|"), dv = await ver();
      const runtime = dv && (r.code || os.includes("Docker Desktop")) ? { kind: "desktop", version: dv } : { kind: "engine", version };
      return r.code === 0 ? { state: "up", mode: "plain", version, runtime } : { state: /ermission/.test(r.stderr) ? "denied" : "down", runtime };
    } catch { return { state: "absent" }; }
  }
  try {
    const [first, second = ""] = (await exec("sh", ["-c", PROBE], { on: machine, timeout: 20000 })).stdout.trim().split("\n");
    const words = first.split(" "), rt = second.split(" ");
    const container = words[1] === "ctr";
    if (container) words.splice(1, 1);
    const [state, mode, version, host] = words;
    const runtime = rt[0] === "rt" ? { kind: rt[1], version: rt[2] || null } : null;
    return { state: ["absent", "down", "denied", "up"].includes(state) ? state : "down", mode: mode ?? "plain", version, host, container, runtime };
  } catch { return { state: "unreachable" }; }
}

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%)
// and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = "containers.modal";

function openModal(width, height, p) {
  // The veil already up (this mod's, another's, or one a window just closed is handing over) carries over to the
  // new window: one veil the whole time, no flash between two windows.
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const before = [modalId, shared(MODAL_KEY)?.modal, prev?.modal, props()?.overlay]; // props().overlay: the dialog it reopens from
  backdropId = veil ?? openOverlay({ mod: "containers", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "containers", kind: "window", width, height, props: { ...p, backdropId } });
  for (const id of new Set(before)) if (id && id !== modalId && id !== backdropId) closeOverlay(id);
  if (prev?.key && prev.key !== MODAL_KEY) setShared(prev.key, null);
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
  setShared("ui.modal", { key: MODAL_KEY, modal: modalId, backdrop: backdropId });
}

function closeModal(keepVeil = false) {
  // keepVeil: the next window (opened right after, by this mod or another) takes the veil over; unclaimed, it goes in 1.5 s.
  const kept = shared(MODAL_KEY) ?? {}, u = shared("ui.modal"), veil = keepVeil ? u?.backdrop ?? null : null;
  const current = u && (u.key === MODAL_KEY || u.backdrop === props()?.overlay);
  const ids = [modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId, ...(current ? [u.modal, u.backdrop] : [])];
  for (const id of new Set(ids)) if (id && id !== veil) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
  if (current) {
    if (u.key && u.key !== MODAL_KEY) setShared(u.key, null);
    setShared("ui.modal", veil ? { key: null, modal: null, backdrop: veil, until: Date.now() + 1500 } : null);
  }
}

export default class Containers extends View {
  init(_p, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(250, () => {
      // Kept while it is the veil of the open window, or for the moment a window hands it over to the next one.
      const u = shared("ui.modal"), id = props().overlay;
      if (u?.backdrop === id && (u.modal || (u.until ?? 0) > Date.now())) return;
      if (u?.backdrop === id) setShared("ui.modal", null);
      closeOverlay(id);
    });
    this.keys = cx.focus_handle();
    if (props()?.backdrop || (!props()?.modal && !checking())) return;
    if (props()?.modal) this.keys.focus();
    this.machine = spaces().find((s) => s.active)?.machine ?? null;
    this.tab = "containers"; this.show = "all"; this.detail = null; this.dtab = "logs";
    this.follow = true; this.stamps = false; this.closed = new Set(); this.busy = new Set();
    const cached = CACHE[this.machine ?? ""];
    this.engine = cached?.engine ?? null; this.data = cached?.data ?? {}; this.stats = cached?.stats ?? {}; this.bg = new Set(); this.logs = []; this.inspect = null; this.top = null; this.flash = null; this.confirm = null;
    this.logScroll = VirtualListScrollHandle.new();
    if (checking()) return this.inputs();
    cx.spawn(async (cx) => { await loadStrings(); this.inputs(); cx.notify(); });
    this.refresh(cx);
    cx.timer.every(4000, (cx) => this.tick(cx));
    cx.timer.every(1000, (cx) => { if (this.detail && this.dtab === "logs" && this.follow) cx.spawn((cx) => this.loadLogs(cx)); });
  }

  t(key, vars) { return tr(key, vars); }

  inputs() {
    const input = (placeholder, submit) => {
      const s = InputState.new({ placeholder });
      s.on("change", (_e, cx) => cx.notify());
      if (submit) s.on("submit", (_e, cx) => submit(cx));
      return s;
    };
    this.filter = input(this.t("input.filter"));
    this.logFilter = input(this.t("input.logFilter"));
    this.pull = input(this.t("input.pull"), (cx) => { const v = this.pull.value().trim(); if (v) { this.act(cx, `pull`, ["pull", v]); this.pull.set_value(""); } });
    this.hub = input(this.t("input.hub"), (cx) => this.searchHub(cx));
    this.newVolume = input(this.t("input.volume"), (cx) => { const v = this.newVolume.value().trim(); if (v) { this.act(cx, "vol-new", ["volume", "create", v]); this.newVolume.set_value(""); } });
    this.newNetwork = input(this.t("input.network"), (cx) => { const v = this.newNetwork.value().trim(); if (v) { this.act(cx, "net-new", ["network", "create", v]); this.newNetwork.set_value(""); } });
  }

  d(args, timeout = 30000) {
    const on = { on: this.machine, timeout }, e = this.engine;
    if (e?.mode === "sudo") return exec("sudo", ["-n", "docker", ...args], on);
    if (e?.mode === "rootless") return exec("env", [`DOCKER_HOST=${e.host}`, "docker", ...args], on);
    return exec("docker", args, on);
  }
  // The same docker, as words for a terminal pane (sudo there may ask for the password).
  dockerArgv() { const e = this.engine; return e?.mode === "sudo" ? ["sudo", "docker"] : e?.mode === "rootless" ? ["env", `DOCKER_HOST=${e.host}`, "docker"] : ["docker"]; }
  dockerSh() { return this.dockerArgv().join(" "); }
  local() { return !this.machine; }
  icon() { return this.kind() === "orbstack" ? "orbit" : "docker"; }
  kind() { return this.engine?.runtime?.kind ?? "engine"; }
  // "OrbStack 2.2.5", "Docker Desktop 4.37.1", "Docker Engine 29.1.2".
  runtimeLabel() { const r = this.engine?.runtime; return r ? `${this.t(`runtime.${r.kind}`)}${r.version ? ` ${r.version}` : ""}` : this.t("runtime.engine"); }

  refresh(cx) {
    cx.spawn(async (cx) => {
      this.machine = this.viaHost ?? this.machine;
      this.viaHost = null;
      const quick = this.engine?.state === "up" ? this.load(cx) : null;
      this.engine = await probe(this.machine);
      // A devcontainer without a working Docker: show the host's (this computer's) instead.
      if (this.engine.container && this.engine.state !== "up" && this.machine) {
        const host = await probe(null);
        if (host.state === "up") { this.viaHost = this.machine; this.machine = null; this.engine = host; }
      }
      cx.notify();
      await quick;
      if (this.engine.state === "up") { await this.load(cx); this.preload(cx); }
    });
  }

  tick(cx) {
    if (this.engine?.state !== "up" || this.loading) return;
    if (!this.detail && this.tab === "containers") cx.spawn((cx) => this.load(cx));
  }

  // Fast listings first ({{json .}} on ps makes Docker size every container: 2.5 s instead of 0.07 s);
  // the slow numbers (live stats, volume sizes, disk usage) arrive afterwards, without blocking.
  async ps() {
    const r = await this.d(["ps", "-a", "--no-trunc", "--format", PS]);
    return jsonLines(r.stdout).map((c) => ({ ...c, stats: this.stats?.[c.Names], project: label(c.Labels, "com.docker.compose.project"), service: label(c.Labels, "com.docker.compose.service") }));
  }

  later(cx, key, work) {
    if (this.bg.has(key)) return;
    this.bg.add(key);
    cx.spawn(async (cx) => { try { await work(); } catch {} this.bg.delete(key); this.save(); cx.notify(); });
  }

  save() { CACHE[this.machine ?? ""] = { engine: this.engine, data: this.data, stats: this.stats }; }

  async load(cx) {
    this.loading = true;
    try { await this.fetch(this.detail ? "detail" : this.tab, cx); } catch (e) { this.say(String(e?.message ?? e), true); }
    this.loading = false;
    this.save();
    cx.notify();
  }

  // Every other tab, in the background, so opening one shows its data at once.
  preload(cx) {
    for (const [tab] of NAV) if (tab !== this.tab) this.later(cx, `pre-${tab}`, () => this.fetch(tab, cx));
  }

  async fetch(tab, cx) {
      if (tab === "containers" || tab === "detail") {
        this.data.containers = await this.ps();
        this.later(cx, "stats", async () => {
          const r = await this.d(["stats", "--no-stream", "--format", "{{json .}}"]);
          this.stats = Object.fromEntries(jsonLines(r.stdout).map((x) => [x.Name, x]));
          for (const c of this.data.containers ?? []) c.stats = this.stats[c.Names];
        });
        if (tab === "detail") await this.loadDetail(cx);
      } else if (tab === "images" || tab === "volumes") {
        const [ps, list] = await Promise.all([this.ps(), tab === "images"
          ? this.d(["images", "--format", '{"Repository":{{json .Repository}},"Tag":{{json .Tag}},"ID":{{json .ID}},"Size":{{json .Size}},"CreatedSince":{{json .CreatedSince}}}'])
          : this.d(["volume", "ls", "--format", '{"Name":{{json .Name}}}'])]);
        this.data.containers = ps;
        const df = (this.data.df ??= {});
        if (tab === "images") {
          df.Images = jsonLines(list.stdout).map((i) => {
            const ref = `${i.Repository}:${i.Tag}`;
            const n = ps.filter((c) => c.Image === ref || (i.Tag === "latest" && c.Image === i.Repository) || c.Image.startsWith(i.ID) || c.Image === `sha256:${i.ID}`).length;
            return { ...i, Containers: String(n) };
          });
        } else {
          const sizes = Object.fromEntries((df.Volumes ?? []).map((v) => [v.Name, v.Size]));
          df.Volumes = jsonLines(list.stdout).map((v) => ({ ...v, Size: sizes[v.Name] ?? "…", Links: String(ps.filter((c) => (c.Mounts ?? "").split(",").includes(v.Name)).length) }));
          this.later(cx, "volsizes", async () => {
            const all = json((await this.d(["system", "df", "-v", "--format", "{{json .Volumes}}"], 60000)).stdout) ?? [];
            const by = Object.fromEntries(all.map((v) => [v.Name, v.Size]));
            for (const v of this.data.df.Volumes ?? []) v.Size = by[v.Name] ?? v.Size;
          });
        }
      } else if (tab === "networks") {
        const ls = jsonLines((await this.d(["network", "ls", "--format", "{{json .}}"])).stdout);
        const inspected = json((await this.d(["network", "inspect", ...ls.map((n) => n.ID)])).stdout) ?? [];
        this.data.networks = ls.map((n) => {
          const i = inspected.find((x) => x.Id.startsWith(n.ID)) ?? {};
          return { ...n, subnet: i.IPAM?.Config?.[0]?.Subnet ?? "–", members: Object.values(i.Containers ?? {}).map((c) => c.Name) };
        });
      } else if (tab === "system") {
        const [info, ctx] = await Promise.all([this.d(["info", "--format", "{{json .}}"]), this.d(["context", "ls", "--format", "{{json .}}"])]);
        this.data.info = json(info.stdout) ?? {};
        this.data.contexts = jsonLines(ctx.stdout);
        this.later(cx, "disk", async () => { this.data.disk = jsonLines((await this.d(["system", "df", "--format", "{{json .}}"], 60000)).stdout); });
        this.later(cx, "builds", async () => {
          const b = await this.d(["buildx", "history", "ls", "--format", "{{json .}}"]).catch(() => null);
          this.data.builds = b?.code === 0 ? jsonLines(b.stdout).slice(0, 6) : null;
        });
        this.later(cx, "models", async () => {
          const m = await this.d(["model", "ls", "--json"]).catch(() => null);
          const list = m?.code === 0 ? json(m.stdout) : null;
          this.data.models = Array.isArray(list) ? list : null;
          this.data.modelsNote = m && m.code !== 0 ? lastLine(m) : m ? null : this.t("system.modelAbsent");
        });
      }
  }

  async loadDetail(cx) {
    await this.loadLogs(cx);
    const r = await this.d(["inspect", this.detail]);
    this.inspect = json(r.stdout)?.[0] ?? null;
    const top = await this.d(["top", this.detail]).catch(() => null);
    this.top = top?.code === 0 ? top.stdout.trim().split("\n").map((l) => l.trim().split(/\s+/)) : null;
  }

  // First call: the last 400 lines. Then, while following, only what came since the newest line seen
  // (docker logs --since), every second, deduplicated on its timestamp and text.
  async loadLogs(cx) {
    if (this.logBusy || !this.detail) return;
    this.logBusy = true;
    const name = this.detail, last = this.logs[this.logs.length - 1];
    try {
      const since = last ? ["--since", String(Math.floor(Date.parse(last.ts.slice(0, 19) + "Z") / 1000))] : ["--tail", "400"];
      const r = await this.d(["logs", "--timestamps", ...since, name]);
      if (name !== this.detail) return;
      const fresh = `${r.stdout}${r.stderr}`.split("\n").filter(Boolean).map((l) => {
        const i = l.indexOf(" ");
        return { ts: l.slice(0, i), time: l.slice(11, 19), text: l.slice(i + 1) };
      }).sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
      const seen = new Set(this.logs.slice(-500).map((l) => l.ts + l.text));
      const added = fresh.filter((l) => !seen.has(l.ts + l.text));
      if (added.length) {
        this.logs = [...this.logs, ...added].slice(-3000);
        this.stick = this.follow;
        cx.notify();
      }
    } finally { this.logBusy = false; }
  }

  searchHub(cx) {
    const q = this.hub.value().trim();
    if (!q) return;
    cx.spawn(async (cx) => {
      const r = await this.d(["search", "--limit", "8", "--format", "{{json .}}", q]);
      this.data.hub = r.code === 0 ? jsonLines(r.stdout) : [];
      if (r.code) this.say(lastLine(r), true);
      cx.notify();
    });
  }

  say(text, error) { this.flash = { text, error, at: Date.now() }; }

  // The archive lands in the home folder of the machine the engine runs on.
  exportVolume(cx, key, name) {
    cx.spawn(async (cx) => {
      const dir = this.local() ? home() : (await exec("sh", ["-c", 'printf %s "$HOME"'], { on: this.machine }).catch(() => ({ stdout: "" }))).stdout.trim();
      if (!dir.startsWith("/") && !/^[A-Za-z]:/.test(dir)) return this.say(this.t("flash.noHome"), true);
      // Only ~/docker-exports is mounted, a dated name never overwrites, and the archive is given back to the user.
      const ids = this.local() && window()?.platform === "windows" ? ""
        : (await exec("sh", ["-c", 'printf %s:%s "$(id -u)" "$(id -g)"'], { on: this.machine }).catch(() => ({ stdout: "" }))).stdout.trim();
      const out = `${dir}/docker-exports`, file = `${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.tar.gz`;
      this.act(cx, key, ["run", "--rm", "-v", `${name}:/data:ro`, "-v", `${out}:/out`, "alpine", "sh", "-c",
        'tar czf "/out/$1" -C /data . && { [ -z "$2" ] || chown "$2" /out "/out/$1"; }', "sh", file, ids],
        () => this.say(this.t("flash.exported", { path: `${out}/${file}` })));
    });
  }

  // bin: run another command than docker on the machine (orb for OrbStack).
  act(cx, key, args, after, bin) {
    if (this.busy.has(key)) return;
    this.busy.add(key);
    cx.notify();
    cx.spawn(async (cx) => {
      const r = await (bin ? exec(bin, args, { on: this.machine, timeout: 600000 }) : this.d(args, 600000)).catch((e) => ({ code: 1, stderr: String(e?.message ?? e) }));
      this.busy.delete(key);
      if (r.code) this.say(lastLine(r) || this.t("flash.failed", { cmd: `${bin ?? "docker"} ${args[0]}` }), true);
      else after?.(r, cx);
      await this.load(cx);
    });
  }

  // tone: "danger" (red, trash) for what deletes or stops; "accent" with its own icon otherwise.
  ask(title, body, action, run, tone = "danger", icon = "trash-2") { this.confirm = { title, body, action, run, tone, icon }; }

  term(argv) {
    if (this.viaHost) { this.say(this.t("flash.devcontainer"), true); return; }
    if (argv[0] === "docker") argv = [...this.dockerArgv(), ...argv.slice(1)];
    run("terminal.open", { argv, place: "down" });
    closeModal();
  }

  openPort(port) {
    const url = `http://localhost:${port.split("-")[0]}`;
    const p = window()?.platform;
    exec(p === "macos" ? "open" : p === "windows" ? "explorer" : "xdg-open", [url]).catch(() => {});
  }

  go(tab, cx) { this.tab = tab; this.detail = null; this.filter.set_value(""); cx.notify(); cx.spawn((cx) => this.load(cx)); }
  openDetail(name, cx) { this.detail = name; this.dtab = "logs"; this.logs = []; this.inspect = null; this.top = null; this.logFilter.set_value(""); cx.spawn((cx) => this.load(cx)); cx.notify(); }

  // ---------------------------------------------------------------- render helpers

  ui(t) {
    const icon = (n, size = 14, color) => svg(I(n)).size(size).flex_none().text_color(color ?? t.dim);
    const btn = (id, text, onClick, kind, busy) => {
      const tone = { primary: [t.accent, t.accent_foreground ?? t.background], danger: [t.ansi1 + "22", t.ansi1] }[kind] ?? [t.foreground + "12", t.foreground];
      return h_flex().id(id).h(28).px(10).gap(6).items_center().flex_none().rounded(7).cursor_pointer().text_size(12.5).font_medium()
        .bg(tone[0]).text_color(tone[1]).hover((s) => s.opacity(0.85)).on_click((e, cx) => onClick(e, cx))
        .when(Boolean(busy), (el) => el.child(svg("state-icons/working.svg").size(12).flex_none()))
        .child(text);
    };
    const ib = (id, name, tip, onClick, color, busy) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .text_color(color ?? t.dim).hover((s) => s.bg(t.foreground + "14").text_color(color ?? t.foreground)).tooltip(tip)
      .on_click((e, cx) => { cx.stop_propagation(); onClick(e, cx); })
      .child(busy ? svg("state-icons/working.svg").size(13) : svg(I(name)).size(name === "play" || name === "square" || name === "pause" ? 12 : 14));
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? t.dim).child(text);
    const head = (text) => div().text_size(11).font_semibold().text_color(t.dim).child(text);
    const field = (id, state, width) => h_flex().id(id).h(28).w(width).px(9).gap(7).items_center().rounded(7).bg(t.background).border_1().border_color(t.foreground + "1a")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .child(icon("search", 12)).child(Input.new(state).flex_1().h_full().text_size(12).text_color(t.foreground));
    const chip = (text, color) => div().px(6).h(18).flex().items_center().flex_none().rounded(5).text_size(10.5).font_medium().bg((color ?? t.foreground) + (color ? "1f" : "12")).text_color(color ?? t.muted).child(text);
    return { icon, btn, ib, sub, head, field, chip };
  }

  containerState(c) { return c.State === "running" ? "success" : c.State === "paused" || c.State === "restarting" ? "paused" : c.State === "dead" || /Exited \((?!0\))/.test(c.Status) ? "failed" : "stopped"; }

  containerActions(t, u, c, cx) {
    const running = c.State === "running", paused = c.State === "paused", k = (a) => `${a}-${c.Names}`;
    return [
      running || paused
        ? u.ib(k("stop"), "square", this.t("action.stop"), (_e, cx) => this.act(cx, k("stop"), ["stop", c.Names]), null, this.busy.has(k("stop")))
        : u.ib(k("start"), "play", this.t("action.start"), (_e, cx) => this.act(cx, k("start"), ["start", c.Names]), t.ansi2, this.busy.has(k("start"))),
      paused
        ? u.ib(k("unpause"), "play", this.t("action.unpause"), (_e, cx) => this.act(cx, k("unpause"), ["unpause", c.Names]), t.ansi3)
        : u.ib(k("restart"), "rotate-ccw", this.t("action.restart"), (_e, cx) => this.act(cx, k("restart"), ["restart", c.Names]), null, this.busy.has(k("restart"))),
      u.ib(k("term"), "terminal", running ? this.t("action.terminal") : this.t("action.terminalStopped"), () => { if (running) this.term(["docker", "exec", "-it", c.Names, "sh", "-c", "command -v bash >/dev/null && exec bash || exec sh"]); }, running ? null : t.dim + "66"),
      u.ib(k("logs"), "scroll-text", this.t("action.logs"), (_e, cx) => this.openDetail(c.Names, cx)),
      u.ib(k("rm"), "trash-2", this.t("action.delete"), () => this.ask(this.t("confirm.rmContainer.title", { name: c.Names }),
        running ? this.t("confirm.rmContainer.running") : this.t("confirm.rmContainer.body"),
        this.t("action.delete"), (cx) => this.act(cx, k("rm"), ["rm", "-f", c.Names], () => { if (this.detail === c.Names) this.detail = null; }))),
    ];
  }

  // ---------------------------------------------------------------- views

  containersView(t, u) {
    const all = this.data.containers ?? [];
    const q = this.filter.value().trim().toLowerCase();
    const shown = all.filter((c) => (this.show === "all" || (this.show === "running" ? c.State === "running" : c.State !== "running"))
      && (!q || `${c.Names} ${c.Image}`.toLowerCase().includes(q)));
    const running = all.filter((c) => c.State === "running").length;
    const groups = new Map();
    for (const c of shown) { const g = c.project ?? ""; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
    const keys = [...groups.keys()].sort((a, b) => (a === "") - (b === "") || a.localeCompare(b));
    const COLS = (el) => el.gap(10);
    const seg = (id, text) => div().id(`show-${id}`).h(24).px(10).flex().items_center().rounded(6).cursor_pointer().text_size(12)
      .when(this.show === id, (el) => el.bg(t.accent + "26").text_color(t.foreground).font_semibold())
      .when(this.show !== id, (el) => el.text_color(t.muted)).on_click((_e, cx) => { this.show = id; cx.notify(); }).child(text);
    const row = (c) => {
      const ports = hostPorts(c.Ports), name = c.service ?? c.Names;
      return COLS(h_flex().id(`c-${c.Names}`).h(46).px(16).items_center().border_b(1).border_color(t.foreground + "0d").hover((s) => s.bg(t.foreground + "08")))
        .child(h_flex().flex_1().min_w(0).gap(9).items_center().when(Boolean(c.project), (el) => el.pl(14))
          .child(stateIcon(t, this.containerState(c)))
          .child(v_flex().min_w(0).gap(1)
            .child(div().id(`cn-${c.Names}`).truncate().font_medium().cursor_pointer().hover((s) => s.text_color(t.accent)).on_click((_e, cx) => this.openDetail(c.Names, cx)).child(name))
            .child(div().truncate().text_size(11).text_color(t.dim).child(c.Status))))
        .child(div().w(160).flex_none().truncate().font_family(MONO).text_size(11.5).child(c.Image))
        .child(h_flex().w(130).flex_none().gap(4).overflow_hidden().children(ports.slice(0, 2).map((p) => h_flex().id(`p-${c.Names}-${p}`).h(20).px(6).gap(3).items_center().flex_none().rounded(5)
          .bg(t.accent + "1a").text_color(t.accent).font_family(MONO).text_size(11).cursor_pointer().hover((s) => s.bg(t.accent + "33")).tooltip(this.t("containers.openPort", { port: p }))
          .on_click(() => this.openPort(p)).child(p))))
        .child(div().w(56).flex_none().font_family(MONO).text_size(11.5).child(c.stats?.CPUPerc ?? "–"))
        .child(div().w(76).flex_none().font_family(MONO).text_size(11.5).child(c.stats ? c.stats.MemUsage.split(" / ")[0] : "–"))
        .child(h_flex().w(140).flex_none().justify_end().gap(2).children(this.containerActions(t, u, c)));
    };
    const group = (g) => {
      const list = groups.get(g), on = list.filter((c) => c.State === "running").length, open = !this.closed.has(g);
      const proj = (a) => ["compose", "-p", g, ...a];
      return v_flex().child(
        h_flex().id(`g-${g || "none"}`).h(38).px(16).gap(10).items_center().bg(t.foreground + "05").border_b(1).border_color(t.foreground + "0d").cursor_pointer()
          .on_click((_e, cx) => { if (open) this.closed.add(g); else this.closed.delete(g); cx.notify(); })
          .child(u.icon(open ? "chevron-down" : "chevron-right", 13))
          .child(u.icon(g ? "layers" : "box", 14, g ? t.accent : t.dim))
          .child(div().font_semibold().child(g || this.t("containers.noProject")))
          .child(u.sub(`${g ? "Compose · " : ""}${this.t("containers.count", { n: list.length })} · ${this.t("containers.running", { count: on })}`))
          .child(div().flex_1())
          .when(Boolean(g), (el) => el.child(h_flex().gap(2)
            .child(u.ib(`gl-${g}`, "scroll-text", this.t("group.logs"), () => this.term(["docker", ...proj(["logs", "-f", "--tail", "200"])])))
            .child(u.ib(`gr-${g}`, "rotate-ccw", this.t("group.restart"), (_e, cx) => this.act(cx, `gr-${g}`, proj(["restart"])), null, this.busy.has(`gr-${g}`)))
            .child(on ? u.ib(`gs-${g}`, "square", this.t("group.stop"), (_e, cx) => this.act(cx, `gs-${g}`, proj(["stop"])), null, this.busy.has(`gs-${g}`))
              : u.ib(`gs-${g}`, "play", this.t("group.start"), (_e, cx) => this.act(cx, `gs-${g}`, proj(["start"])), t.ansi2, this.busy.has(`gs-${g}`)))
            .child(u.ib(`gd-${g}`, "trash-2", this.t("group.down"), () => this.ask(this.t("confirm.down.title", { name: g }), this.t("confirm.down.body"), "Down", (cx) => this.act(cx, `gd-${g}`, proj(["down"]))))))))
        .children(open ? list.map(row) : []);
    };
    const stopped = all.filter((c) => c.State === "exited" || c.State === "created" || c.State === "dead").length;
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(this.t("nav.containers")))
        .child(h_flex().p(2).rounded(8).bg(t.foreground + "0d").child(seg("all", this.t("containers.all", { count: all.length }))).child(seg("running", this.t("containers.runningSeg", { count: running }))).child(seg("stopped", this.t("containers.stoppedSeg", { count: all.length - running }))))
        .child(u.field("c-filter", this.filter, 200))
        .child(div().flex_1())
        .when(stopped > 0, (el) => el.child(u.btn("prune-c", this.t("containers.prune"), () => this.ask(this.t("confirm.pruneC.title"), this.t("confirm.pruneC.body", { n: stopped }), this.t("action.delete"), (cx) => this.act(cx, "prune-c", ["container", "prune", "-f"])), null, this.busy.has("prune-c")))))
      .child(COLS(h_flex().h(30).flex_none().px(16).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(t.foreground + "14"))
        .child(div().flex_1().child(this.t("col.name"))).child(div().w(160).child(this.t("col.image"))).child(div().w(130).child(this.t("col.ports"))).child(div().w(56).child("CPU")).child(div().w(76).child(this.t("col.memory"))).child(div().w(140).flex().justify_end().child(this.t("col.actions"))))
      .child(v_flex().id("c-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!this.data.containers, (el) => el.child(div().p(16).child(u.sub(this.t("containers.loading")))))
        .when(Boolean(this.data.containers) && !shown.length, (el) => el.child(div().p(16).child(u.sub(all.length ? this.t("containers.noMatch") : this.t("containers.none")))))
        .children(keys.map(group)));
  }

  detailView(t, u) {
    const c = (this.data.containers ?? []).find((x) => x.Names === this.detail);
    if (!c) return v_flex().p(16).child(u.sub(this.t("detail.loading")));
    const ports = hostPorts(c.Ports);
    const tab = (id, text) => div().id(`dt-${id}`).h(32).px(12).flex().items_center().text_size(12.5).cursor_pointer().border_b(2)
      .border_color(this.dtab === id ? t.accent : "#00000000").text_color(this.dtab === id ? t.foreground : t.dim).when(this.dtab === id, (el) => el.font_semibold())
      .on_click((_e, cx) => { this.dtab = id; cx.notify(); }).child(text);
    const toggle = (id, text, on, flip) => h_flex().id(id).h(26).px(8).gap(5).items_center().rounded(6).cursor_pointer().text_size(12)
      .bg(on ? t.accent + "26" : t.foreground + "0d").text_color(on ? t.foreground : t.muted).on_click((_e, cx) => { flip(); cx.notify(); })
      .when(id === "lt-follow" && on, (el) => el.child(stateIcon(t, "success", 10))).child(text);
    if (this.stick) { this.logScroll.scroll_to_bottom(); this.stick = false; }
    const q = this.logFilter.value().trim().toLowerCase();
    const logs = q ? this.logs.filter((l) => l.text.toLowerCase().includes(q)) : this.logs;
    const level = (s) => (/\b(error|err|fatal|panic)\b/i.test(s) ? t.ansi1 : /\bwarn(ing)?\b/i.test(s) ? t.ansi3 : null);
    const body = () => {
      if (this.dtab === "logs") return v_flex().flex_1().min_h(0).rounded(10).bg(t.background).border_1().border_color(t.foreground + "14").overflow_hidden()
        .child(h_flex().h(40).flex_none().px(10).gap(8).items_center().border_b(1).border_color(t.foreground + "14")
          .child(u.field("l-filter", this.logFilter, 200))
          .when(Boolean(q), (el) => el.child(u.sub(this.t("logs.lines", { n: logs.length }))))
          .child(div().flex_1())
          .child(toggle("lt-stamps", this.t("logs.stamps"), this.stamps, () => { this.stamps = !this.stamps; }))
          .child(toggle("lt-follow", this.t("logs.follow"), this.follow, () => { this.follow = !this.follow; this.stick = this.follow; }))
          .child(u.btn("l-pane", this.t("logs.openPane"), () => this.term(["docker", "logs", "-f", "--tail", "200", c.Names])))
          .child(u.ib("l-copy", "copy", this.t("logs.copy"), (_e, cx) => { cx.write_to_clipboard(logs.map((l) => l.text).join("\n")); this.say(this.t("flash.logsCopied")); cx.notify(); })))
        .child(logs.length ? v_virtual_list("logs", logs.length, 20, (i) => String(i), (range) => logs.slice(range.start, range.end).map((l, i) => h_flex().id(`log-${range.start + i}`).h(20).px(12).gap(12).items_center().font_family(MONO).text_size(11.5)
          .when(this.stamps, (el) => el.child(div().flex_none().text_color(t.dim).child(l.time)))
          .child(div().flex_1().min_w(0).truncate().text_color(level(l.text) ?? t.foreground).child(l.text)))).track_scroll(this.logScroll).flex_1()
          : div().p(12).child(u.sub(this.logs.length ? this.t("logs.noMatch") : this.t("logs.none"))));
      if (this.dtab === "inspect") return v_flex().id("inspect").flex_1().min_h(0).p(12).rounded(10).bg(t.background).overflow_y_scrollbar().font_family(MONO).text_size(11.5)
        .children(JSON.stringify(this.inspect ?? {}, null, 2).split("\n").map((l, i) => div().id(`in-${i}`).whitespace_nowrap().child(l || " ")));
      if (this.dtab === "env") return v_flex().id("env").flex_1().min_h(0).p(12).gap(4).rounded(10).bg(t.background).overflow_y_scrollbar()
        .children((this.inspect?.Config?.Env ?? []).map((e, i) => { const k = e.indexOf("="); return h_flex().id(`env-${i}`).gap(12).font_family(MONO).text_size(11.5)
          .child(div().w(220).flex_none().truncate().text_color(t.accent).child(e.slice(0, k))).child(div().flex_1().min_w(0).truncate().child(e.slice(k + 1))); }));
      return v_flex().id("top").flex_1().min_h(0).p(12).gap(4).rounded(10).bg(t.background).overflow_y_scrollbar()
        .children(this.top ? this.top.map((r, i) => h_flex().id(`top-${i}`).gap(12).font_family(MONO).text_size(11.5).text_color(i ? t.foreground : t.dim)
          .child(div().w(70).flex_none().child(r[0])).child(div().w(60).flex_none().child(r[1])).child(div().flex_1().min_w(0).truncate().child(r.slice(7).join(" ") || r.slice(-1)[0])))
          : [u.sub(c.State === "running" ? this.t("detail.readingProcs") : this.t("detail.notRunning"))]);
    };
    const side = (title, rows) => v_flex().gap(6).px(12).py(10).rounded(10).bg(t.foreground + "08").child(u.head(title)).children(rows);
    const kv = (k, v, color) => h_flex().gap(10).text_size(12).child(div().text_color(t.dim).child(k)).child(div().flex_1().min_w(0).truncate().flex().justify_end().text_color(color ?? t.foreground).child(v));
    const mounts = this.inspect?.Mounts ?? [];
    const net = Object.entries(this.inspect?.NetworkSettings?.Networks ?? {})[0];
    const health = this.inspect?.State?.Health?.Status;
    return v_flex().size_full().min_h(0).px(16).pt(12).pb(14).gap(10)
      .child(h_flex().gap(6).text_size(12).text_color(t.dim)
        .child(h_flex().id("back").gap(5).items_center().cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => { this.detail = null; cx.spawn((cx) => this.load(cx)); cx.notify(); })
          .child(u.icon("arrow-left", 13)).child(this.t("nav.containers")))
        .when(Boolean(c.project), (el) => el.child("/").child(c.project)).child("/").child(div().text_color(t.foreground).child(c.service ?? c.Names)))
      .child(h_flex().gap(12).items_center()
        .child(stateIcon(t, this.containerState(c)))
        .child(v_flex().min_w(0).gap(2)
          .child(div().text_size(16).font_bold().child(c.Names))
          .child(div().truncate().text_size(12).text_color(t.dim).child(`${c.Image} · ${c.ID.slice(0, 12)} · ${c.Status}${health ? ` · ${health}` : ""}`)))
        .child(div().flex_1())
        .when(ports.length > 0, (el) => el.child(u.btn("d-open", `localhost:${ports[0]}`, () => this.openPort(ports[0]))))
        .child(h_flex().gap(2).p(2).rounded(8).bg(t.foreground + "0d").children(this.containerActions(t, u, c))))
      .child(h_flex().border_b(1).border_color(t.foreground + "14").child(tab("logs", this.t("detail.logs"))).child(tab("inspect", this.t("detail.inspect"))).child(tab("env", this.t("detail.env"))).child(tab("top", this.t("detail.processes"))))
      .child(h_flex().flex_1().min_h(0).gap(12).items_start()
        .child(v_flex().flex_1().min_w(0).h_full().child(body()))
        .child(v_flex().id("d-side").w(250).flex_none().h_full().gap(10).overflow_y_scrollbar()
          .child(side(this.t("detail.resources"), [kv("CPU", c.stats?.CPUPerc ?? "–"), kv(this.t("col.memory"), c.stats?.MemUsage ?? "–"), kv(this.t("col.network"), c.stats?.NetIO ?? "–"), kv(this.t("detail.processes"), c.stats?.PIDs ?? "–")]))
          .when(ports.length > 0, (el) => el.child(side(this.t("col.ports"), hostPorts(c.Ports).map((p) => h_flex().id(`dp-${p}`).cursor_pointer().on_click(() => this.openPort(p)).child(kv(`localhost:${p}`, this.t("detail.open"), t.accent))))))
          .when(mounts.length > 0, (el) => el.child(side(this.t("detail.mounts"), mounts.map((m) => v_flex()
            .child(div().truncate().font_family(MONO).text_size(11.5).child(`${m.Type === "volume" ? m.Name : m.Source} → ${m.Destination}`))
            .child(u.sub(`${m.Type === "volume" ? this.t("col.volume") : this.t("detail.bind")} · ${m.RW ? this.t("detail.rw") : this.t("detail.ro")}`))))))
          .child(side(this.t("detail.config"), [kv(this.t("col.network"), net?.[0] ?? "–"), kv("IP", net?.[1]?.IPAddress || "–"), kv(this.t("detail.restartPolicy"), this.inspect?.HostConfig?.RestartPolicy?.Name || "no"),
            ...(health ? [kv(this.t("detail.health"), health, health === "healthy" ? t.ansi2 : t.ansi3)] : [])]))));
  }

  imagesView(t, u) {
    const imgs = this.data.df?.Images ?? null;
    const q = this.filter.value().trim().toLowerCase();
    const shown = (imgs ?? []).filter((i) => !q || `${i.Repository}:${i.Tag}`.toLowerCase().includes(q));
    const unused = (imgs ?? []).filter((i) => i.Containers === "0").length;
    const ref = (i) => (i.Repository === "<none>" ? i.ID.replace("sha256:", "").slice(0, 12) : `${i.Repository}:${i.Tag}`);
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(this.t("nav.images")))
        .child(u.sub(imgs ? `${this.t("images.count", { n: imgs.length })} · ${this.t("images.unused", { n: unused })}` : ""))
        .child(u.field("i-filter", this.filter, 180))
        .child(div().flex_1())
        .child(h_flex().h(28).w(220).pl(9).pr(3).gap(6).items_center().rounded(7).bg(t.background).border_1().border_color(t.accent + "66").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.pull).flex_1().h_full().text_size(12).font_family(MONO).text_color(t.foreground))
          .child(u.btn("pull-go", "Pull", (_e, cx) => { const v = this.pull.value().trim(); if (v) { this.act(cx, "pull", ["pull", v]); this.pull.set_value(""); } }, "primary", this.busy.has("pull")).h(22)))
        .when(unused > 0, (el) => el.child(u.btn("prune-i", this.t("images.prune"), () => this.ask(this.t("confirm.pruneI.title"), this.t("confirm.pruneI.body", { n: unused }), this.t("action.delete"), (cx) => this.act(cx, "prune-i", ["image", "prune", "-af"])), null, this.busy.has("prune-i")))))
      .child(h_flex().h(30).flex_none().px(16).gap(12).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(t.foreground + "14")
        .child(div().flex_1().child(this.t("col.image"))).child(div().w(120).child(this.t("col.tag"))).child(div().w(80).child(this.t("col.size"))).child(div().w(110).child(this.t("col.created"))).child(div().w(120).flex().justify_end().child(this.t("col.actions"))))
      .child(v_flex().id("i-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!imgs, (el) => el.child(div().p(16).child(u.sub(this.t("images.loading")))))
        .children(shown.map((i) => {
          const used = i.Containers !== "0", r = ref(i), k = (a) => `${a}-${i.ID}`;
          return h_flex().id(`img-${i.ID}`).h(40).px(16).gap(12).items_center().border_b(1).border_color(t.foreground + "0d").hover((s) => s.bg(t.foreground + "08"))
            .child(h_flex().flex_1().min_w(0).gap(9).items_center()
              .child(div().w(62).flex_none().flex().justify_center().child(u.chip(used ? this.t("images.used", { n: Number(i.Containers) }) : this.t("images.free"), used ? t.ansi2 : null)))
              .child(div().truncate().font_family(MONO).child(i.Repository)))
            .child(div().w(120).flex_none().truncate().font_family(MONO).text_size(11.5).child(i.Tag))
            .child(div().w(80).flex_none().font_family(MONO).text_size(11.5).child(i.Size))
            .child(div().w(110).flex_none().text_size(12).text_color(t.dim).child(i.CreatedSince))
            .child(h_flex().w(120).flex_none().justify_end().gap(2)
              .child(u.ib(k("run"), "play", this.t("images.run"), () => this.term(["docker", "run", "--rm", "-it", r]), t.ansi2))
              .when(i.Repository !== "<none>", (el) => el.child(u.ib(k("pull"), "download", this.t("images.pull"), (_e, cx) => this.act(cx, k("pull"), ["pull", r]), null, this.busy.has(k("pull")))))
              .child(u.ib(k("hist"), "layers", this.t("images.layers"), () => this.term(["sh", "-c", `${this.dockerSh()} history --no-trunc --format 'table {{.Size}}\\t{{.CreatedBy}}' ${r} | less -S`])))
              .child(u.ib(k("rm"), "trash-2", this.t("action.delete"), () => this.ask(this.t("confirm.rmImage.title", { name: r }), used ? this.t("confirm.rmImage.used") : this.t("confirm.rmImage.body"), this.t("action.delete"), (cx) => this.act(cx, k("rm"), ["rmi", r])))));
        })));
  }

  volumesView(t, u) {
    const vols = this.data.df?.Volumes ?? null;
    const users = (name) => (this.data.containers ?? []).filter((c) => (c.Mounts ?? "").split(",").includes(name)).map((c) => c.Names);
    const unused = (vols ?? []).filter((v) => v.Links === "0").length;
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(this.t("nav.volumes")))
        .child(u.sub(vols ? `${this.t("volumes.count", { n: vols.length })} · ${this.t("volumes.unused", { n: unused })}` : ""))
        .child(div().flex_1())
        .child(h_flex().h(28).w(200).px(9).items_center().rounded(7).bg(t.background).border_1().border_color(t.foreground + "1a").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.newVolume).flex_1().h_full().text_size(12).text_color(t.foreground)))
        .child(u.btn("vol-new", this.t("action.create"), (_e, cx) => { const v = this.newVolume.value().trim(); if (v) { this.act(cx, "vol-new", ["volume", "create", v]); this.newVolume.set_value(""); } }, "primary", this.busy.has("vol-new")))
        .when(unused > 0, (el) => el.child(u.btn("prune-v", this.t("action.pruneUnused"), () => this.ask(this.t("confirm.pruneV.title"), this.t("confirm.pruneV.body", { n: unused }), this.t("action.delete"), (cx) => this.act(cx, "prune-v", ["volume", "prune", "-af"])), null, this.busy.has("prune-v")))))
      .child(h_flex().h(30).flex_none().px(16).gap(12).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(t.foreground + "14")
        .child(div().flex_1().child(this.t("col.volume"))).child(div().w(80).child(this.t("col.size"))).child(div().w(240).child(this.t("col.usedBy"))).child(div().w(170).flex().justify_end().child(this.t("col.actions"))))
      .child(v_flex().id("v-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!vols, (el) => el.child(div().p(16).child(u.sub(this.t("volumes.loading")))))
        .children((vols ?? []).map((v) => {
          const by = users(v.Name), k = (a) => `${a}-${v.Name}`;
          return h_flex().id(`vol-${v.Name}`).h(40).px(16).gap(12).items_center().border_b(1).border_color(t.foreground + "0d").hover((s) => s.bg(t.foreground + "08"))
            .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(v.Name))
            .child(div().w(80).flex_none().font_family(MONO).text_size(11.5).child(v.Size))
            .child(div().w(240).flex_none().truncate().text_size(12).text_color(by.length ? t.foreground : t.ansi3).child(by.length ? by.join(", ") : this.t("volumes.unusedOne")))
            .child(h_flex().w(170).flex_none().justify_end().gap(2)
              .child(u.ib(k("browse"), "folder-open", this.t("volumes.browse"), () => this.term(["docker", "run", "--rm", "-it", "-v", `${v.Name}:/data`, "-w", "/data", "alpine", "sh"])))
              .child(u.ib(k("export"), "download", this.t("volumes.export"), (_e, cx) => this.exportVolume(cx, k("export"), v.Name), null, this.busy.has(k("export"))))
              .child(u.ib(k("rm"), "trash-2", this.t("action.delete"), () => this.ask(this.t("confirm.rmVolume.title", { name: v.Name }), by.length ? this.t("confirm.rmVolume.used", { names: by.join(", ") }) : this.t("confirm.rmVolume.body"), this.t("action.delete"), (cx) => this.act(cx, k("rm"), ["volume", "rm", v.Name])))));
        })));
  }

  networksView(t, u) {
    const nets = this.data.networks ?? null;
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(this.t("nav.networks")))
        .child(u.sub(nets ? this.t("networks.count", { n: nets.length }) : ""))
        .child(div().flex_1())
        .child(h_flex().h(28).w(200).px(9).items_center().rounded(7).bg(t.background).border_1().border_color(t.foreground + "1a").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.newNetwork).flex_1().h_full().text_size(12).text_color(t.foreground)))
        .child(u.btn("net-new", this.t("action.create"), (_e, cx) => { const v = this.newNetwork.value().trim(); if (v) { this.act(cx, "net-new", ["network", "create", v]); this.newNetwork.set_value(""); } }, "primary", this.busy.has("net-new")))
        .child(u.btn("prune-n", this.t("action.pruneUnused"), () => this.ask(this.t("confirm.pruneN.title"), this.t("confirm.pruneN.body"), this.t("action.delete"), (cx) => this.act(cx, "prune-n", ["network", "prune", "-f"])), null, this.busy.has("prune-n"))))
      .child(h_flex().h(30).flex_none().px(16).gap(12).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(t.foreground + "14")
        .child(div().flex_1().child(this.t("col.network"))).child(div().w(80).child(this.t("col.driver"))).child(div().w(130).child(this.t("col.subnet"))).child(div().w(260).child(this.t("nav.containers"))).child(div().w(60).flex().justify_end().child(this.t("col.actions"))))
      .child(v_flex().id("n-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!nets, (el) => el.child(div().p(16).child(u.sub(this.t("networks.loading")))))
        .children((nets ?? []).map((n) => {
          const builtin = ["bridge", "host", "none"].includes(n.Name), k = `nrm-${n.Name}`;
          return h_flex().id(`net-${n.ID}`).h(38).px(16).gap(12).items_center().border_b(1).border_color(t.foreground + "0d")
            .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(n.Name))
            .child(div().w(80).flex_none().font_family(MONO).text_size(11.5).child(n.Driver))
            .child(div().w(130).flex_none().font_family(MONO).text_size(11.5).child(n.subnet))
            .child(div().w(260).flex_none().truncate().text_size(12).text_color(n.members.length ? t.foreground : t.dim).child(n.members.join(", ") || this.t("networks.none")))
            .child(h_flex().w(60).flex_none().justify_end()
              .when(!builtin, (el) => el.child(u.ib(k, "trash-2", this.t("action.delete"), () => this.ask(this.t("confirm.rmNetwork.title", { name: n.Name }), n.members.length ? this.t("confirm.rmNetwork.used") : this.t("confirm.rmNetwork.body"), this.t("action.delete"), (cx) => this.act(cx, k, ["network", "rm", n.Name]))))));
        })));
  }

  systemView(t, u) {
    const info = this.data.info ?? {}, desktop = this.local() && this.kind() === "desktop", orb = this.local() && this.kind() === "orbstack";
    const card = (title, extra, rows) => v_flex().flex_1().min_w(0).min_h(0).gap(8).px(14).py(12).rounded(10).bg(t.foreground + "08").border_1().border_color(t.foreground + "14")
      .child(h_flex().gap(8).items_center().child(div().text_size(13).font_bold().child(title)).child(div().flex_1()).children(extra)).children(rows);
    const NAMES = { Images: this.t("nav.images"), Containers: this.t("nav.containers"), "Local Volumes": this.t("nav.volumes"), "Build Cache": this.t("system.buildCache") };
    const PRUNE = { Images: ["image", "prune", "-af"], Containers: ["container", "prune", "-f"], "Local Volumes": ["volume", "prune", "-af"], "Build Cache": ["builder", "prune", "-af"] };
    const disk = (this.data.disk ?? []).map((d) => h_flex().gap(10).items_center().text_size(12)
      .child(div().w(110).flex_none().child(NAMES[d.Type] ?? d.Type))
      .child(div().flex_1().font_family(MONO).text_size(11.5).child(d.Size))
      .child(div().w(140).flex_none().truncate().text_size(11.5).text_color(t.dim).child(this.t("system.reclaimable", { size: d.Reclaimable.split(" ")[0] })))
      .child(u.btn(`prune-${d.Type}`, this.t("action.clean"), () => this.ask(this.t("confirm.clean.title", { name: NAMES[d.Type] }), d.Type === "Local Volumes" ? this.t("confirm.clean.volumes") : this.t("confirm.clean.body"), this.t("action.clean"), (cx) => this.act(cx, `prune-${d.Type}`, PRUNE[d.Type])), null, this.busy.has(`prune-${d.Type}`)).h(24)));
    const engine = [
      h_flex().gap(6).flex_wrap().children((this.data.contexts ?? []).map((c) => div().id(`ctx-${c.Name}`).h(26).px(9).flex().items_center().rounded(6).cursor_pointer().font_family(MONO).text_size(11.5)
        .bg(c.Current ? t.accent + "26" : t.foreground + "0d").text_color(c.Current ? t.foreground : t.muted).tooltip(c.DockerEndpoint)
        .on_click((_e, cx) => { if (!c.Current) this.act(cx, `ctx-${c.Name}`, ["context", "use", c.Name], (_r, cx) => this.refresh(cx)); }).child(c.Name))),
      u.sub(`${info.OperatingSystem ?? ""} · ${info.NCPU ?? "?"} CPU · ${info.MemTotal ? this.t("system.gb", { size: dec((info.MemTotal / 1073741824).toFixed(1)) }) : "?"} · ${info.Name ?? ""}`),
      div().mt(4).child(u.head(this.t("system.disk"))), ...disk,
    ];
    const engineActions = desktop
      ? [u.btn("eng-restart", this.t("action.restart"), (_e, cx) => this.act(cx, "eng-restart", ["desktop", "restart"], (_r, cx) => this.refresh(cx)), null, this.busy.has("eng-restart")),
        u.btn("eng-stop", this.t("action.stop"), () => this.ask(this.t("confirm.desktopStop.title"), this.t("confirm.desktopStop.body"), this.t("action.stop"), (cx) => this.act(cx, "eng-stop", ["desktop", "stop"], (_r, cx) => this.refresh(cx)), "danger", "square"))]
      : orb ? [u.btn("eng-restart", this.t("action.restart"), (_e, cx) => this.act(cx, "eng-restart", ["restart", "docker"], (_r, cx) => this.refresh(cx), "orb"), null, this.busy.has("eng-restart")),
        u.btn("eng-stop", this.t("action.stop"), () => this.ask(this.t("confirm.orbStop.title"), this.t("confirm.orbStop.body"), this.t("action.stop"), (cx) => this.act(cx, "eng-stop", ["stop"], (_r, cx) => this.refresh(cx), "orb"), "danger", "square"))]
      : [u.btn("eng-restart", this.t("action.restart"), () => this.term(["sudo", "systemctl", "restart", "docker"]))];
    const builds = this.data.builds;
    const models = this.data.models;
    const hub = this.data.hub;
    return v_flex().size_full().min_h(0).px(16).pb(14).gap(12)
      .child(h_flex().h(52).flex_none().gap(10).items_center().child(div().text_size(14).font_semibold().child(this.t("nav.system"))).child(u.sub(this.kind() === "engine" ? this.runtimeLabel() : this.t("system.runtime", { runtime: this.runtimeLabel(), engine: info.ServerVersion ?? "" }))).child(div().flex_1())
        .child(u.btn("prune-all", this.t("system.pruneAll"), () => this.ask(this.t("confirm.pruneAll.title"), this.t("confirm.pruneAll.body"), this.t("action.clean"), (cx) => this.act(cx, "prune-all", ["system", "prune", "-af"])), null, this.busy.has("prune-all"))))
      .child(h_flex().flex_1().min_h(0).gap(12).items_start()
        .child(card(this.t("system.engine"), engineActions, engine))
        .child(card("Builds", [], builds === null ? [u.sub(this.t("system.buildx"))] : (builds ?? []).map((b) => h_flex().gap(10).items_center().h(28).text_size(12)
          .child(stateIcon(t, b.status === "Completed" ? "success" : b.status === "Error" ? "failed" : b.status === "Running" ? "working" : "stopped"))
          .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(b.name || b.ref?.split("/").pop()))
          .child(div().text_color(t.dim).child(b.status === "Completed" ? this.t("system.buildDone") : b.status === "Error" ? this.t("system.buildFailed") : (b.status ?? "").toLowerCase()))
          .child(u.ib(`b-${b.ref}`, "scroll-text", this.t("system.buildLogs"), () => this.term(["sh", "-c", `${this.dockerSh()} buildx history logs ${b.ref?.split("/").pop()} | less -R`])))))))
      .child(h_flex().flex_1().min_h(0).gap(12).items_start()
        .child(card(this.t("system.models"), desktop && this.data.modelsNote && /not running/i.test(this.data.modelsNote) ? [u.btn("models-on", this.t("system.enable"), (_e, cx) => this.act(cx, "models-on", ["desktop", "enable", "model-runner"]), "primary", this.busy.has("models-on"))] : [],
          models ? (models.length ? models.map((m) => { const name = m.tags?.[0] ?? m.name ?? m.id; return h_flex().gap(10).items_center().h(30).text_size(12)
            .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(name)).child(div().text_color(t.dim).child(m.config?.parameters ?? m.config?.size ?? ""))
            .child(u.btn(`m-${name}`, this.t("system.chat"), () => this.term(["docker", "model", "run", name])).h(24)); }) : [u.sub(this.t("system.noModels"))])
            : [u.sub(/not running/i.test(this.data.modelsNote ?? "") ? this.t("system.runnerStopped") : this.data.modelsNote ?? this.t("system.reading"))]))
        .child(card("Docker Hub", [], [
          h_flex().h(28).px(9).gap(7).items_center().rounded(7).bg(t.background).border_1().border_color(t.foreground + "1a").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .child(u.icon("search", 12)).child(Input.new(this.hub).flex_1().h_full().text_size(12).text_color(t.foreground)),
          ...(hub ?? []).slice(0, 6).map((h) => h_flex().gap(8).items_center().h(28).text_size(12)
            .child(div().truncate().font_family(MONO).child(h.Name)).when(h.IsOfficial === "true", (el) => el.child(u.chip(this.t("system.official"), t.ansi4 ?? t.accent)))
            .child(div().flex_1()).child(div().text_color(t.dim).child(`★ ${h.StarCount}`))
            .child(u.btn(`hub-${h.Name}`, "Pull", (_e, cx) => this.act(cx, `hub-${h.Name}`, ["pull", h.Name], () => this.say(this.t("flash.pulled", { name: h.Name }))), null, this.busy.has(`hub-${h.Name}`)).h(24))),
          ...(hub && !hub.length ? [u.sub(this.t("system.noResults"))] : []),
        ])));
  }

  stateView(t, u) {
    const s = this.engine?.state, where = this.machine ? this.t("state.where.machine", { name: this.machine }) : this.t("state.where.here");
    const mac = this.local() && window()?.platform === "macos";
    const STATES = {
      absent: [this.t("state.absent.title"), this.engine?.container ? this.t("state.absent.devcontainer") : this.t("state.absent.body", { where }),
        this.local() || this.engine?.container ? null : [this.t("state.absent.install"), () => this.term(["sh", "-c", "curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker \"$USER\" && echo \"$1\"", "sh", this.t("state.absent.done")])]],
      denied: [this.t("state.denied.title"), this.t("state.denied.body", { where }),
        [this.t("state.denied.join"), () => this.term(["sh", "-c", "sudo usermod -aG docker \"$USER\" && echo \"$1\"", "sh", this.t("state.denied.joined")])],
        [this.t("state.denied.sudo"), () => this.ask(this.t("confirm.sudo.title"), this.t("confirm.sudo.body"), this.t("confirm.sudo.allow"), () => this.term(["sh", "-c", "d=$(command -v docker); case \"$d\" in /usr/bin/docker|/usr/local/bin/docker|/bin/docker) ;; *) printf \"$1\\n\" \"$d\" >&2; exit 1;; esac; r=$(readlink -f \"$d\") && [ -z \"$(find \"$r\" \"$(dirname \"$r\")\" -maxdepth 0 \\( ! -user 0 -o -perm -020 -o -perm -002 \\))\" ] || { printf \"$2\\n\" \"$d\" >&2; exit 1; }; t=$(mktemp) && echo \"$USER ALL=(root) NOPASSWD: $d\" > \"$t\" && sudo visudo -cf \"$t\" && sudo install -m 440 -o root \"$t\" /etc/sudoers.d/herdr-docker; r=$?; rm -f \"$t\"; [ $r = 0 ] && echo \"$3\"", "sh", this.t("sudo.badPath"), this.t("sudo.badOwner"), this.t("sudo.done")]))]],
      down: [this.t(this.kind() === "orbstack" ? "state.down.orbTitle" : "state.down.title"), this.t(this.kind() === "orbstack" ? "state.down.orbBody" : "state.down.body", { where }),
        mac && this.kind() === "orbstack" ? [this.t("state.down.orbstack"), (_e, cx) => { exec("orb", ["start"], { timeout: 60000 }).catch(() => {}); this.say(this.t("flash.orbStarting")); cx.timer.after(8000, (cx) => this.refresh(cx)); }]
        : mac ? [this.t("state.down.desktop"), (_e, cx) => { exec("open", ["-a", "Docker"]).catch(() => {}); this.say(this.t("flash.desktopStarting")); cx.timer.after(8000, (cx) => this.refresh(cx)); }]
          : this.local() ? null : [this.t("state.down.start"), () => this.term(["sudo", "systemctl", "enable", "--now", "docker"])]],
      unreachable: [this.t("state.unreachable.title"), this.t("state.unreachable.body", { where }), null],
    };
    const [title, body, action, alt] = STATES[s] ?? [this.t("state.searching"), "", null];
    return v_flex().size_full().items_center().justify_center().gap(10).px(40)
      .child(div().size(44).rounded(11).bg(t.accent + "1f").flex().items_center().justify_center().child(svg(s === "unreachable" ? "state-icons/offline.svg" : I(this.icon())).size(24).text_color(t.accent)))
      .child(div().text_size(15).font_bold().child(title))
      .when(Boolean(body), (el) => el.child(div().max_w(420).text_size(12.5).text_color(t.dim).text_center().child(body)))
      .child(h_flex().gap(8).mt(4)
        .when(Boolean(action), (el) => el.child(u.btn("state-act", action[0], action[1], "primary")))
        .when(Boolean(alt), (el) => el.child(u.btn("state-alt", alt[0], alt[1])))
        .when(Boolean(s), (el) => el.child(u.btn("state-retry", this.t("action.checkAgain"), (_e, cx) => { this.engine = null; this.refresh(cx); cx.notify(); }))));
  }

  // The update the rail found for this window's machine (OrbStack or Docker Desktop here, or a Linux engine).
  update() { return shared("containers.update")?.[this.machine ?? ""] ?? null; }

  updateBar(t, u) {
    const up = this.update(), version = up.latest.replace(/^\d+:/, "").split("-")[0];
    const PKGS = "docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin docker-ce-rootless-extras";
    const start = (cx) => {
      if (up.kind === "desktop") {
        this.ask(this.t("update.confirm.title", { version }), this.t("update.confirm.body"), this.t("action.update"),
          (cx) => this.act(cx, "update", ["desktop", "update", "--quiet"], () => { setShared("containers.update", { ...shared("containers.update"), [this.machine ?? ""]: undefined }); setShared("containers.recheck", true); this.say(this.t("flash.desktopUpdated")); }), "accent", "download");
        return;
      }
      // OrbStack: Homebrew's cask when it was installed that way (--greedy: the cask updates itself otherwise), else its own updater.
      const cmd = up.kind === "orbstack" ? (up.pm === "brew" ? "brew upgrade --cask --greedy orbstack" : "orb update")
        : up.pm === "dnf" ? `sudo dnf upgrade -y ${PKGS}` : `sudo apt-get update && sudo apt-get install -y --only-upgrade ${PKGS}`;
      const go = () => {
        setShared("containers.recheck", Date.now() + 180000); // looked at again once the upgrade has had time to run
        this.term(["sh", "-c", `${cmd} && echo "$1"`, "sh", this.t("update.done", { runtime: this.t(`runtime.${up.kind}`) })]);
      };
      if (up.kind === "orbstack") this.ask(this.t("update.orbConfirm.title", { version }), this.t(up.pm === "brew" ? "update.orbConfirm.brew" : "update.orbConfirm.body"), this.t("action.update"), go, "accent", "download");
      else go();
    };
    const text = up.kind === "desktop" ? this.t("update.desktopAvailable", { version })
      : up.kind === "orbstack" ? this.t(up.pm === "brew" ? "update.orbBrew" : "update.orbAvailable", { version })
      : this.t("update.available", { version, pm: up.pm });
    return h_flex().h(40).flex_none().px(16).gap(10).items_center().bg(t.accent + "14").border_b(1).border_color(t.accent + "33")
      .child(stateIcon(t, "info"))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(text))
      .child(u.btn("update", this.busy.has("update") ? this.t("update.running") : this.t("action.update"), (_e, cx) => start(cx), "primary", this.busy.has("update")));
  }

  render() {
    if (props()?.backdrop) return div().id("containers-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    // Opened as a dialog (the rail's button, mod.open): it measures the app and reopens itself as a window.
    if (!props()?.modal && !checking()) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) { this.reopened = true; openModal(1160, 740, { modal: true }); }
      return div();
    }
    const t = theme(), u = this.ui(t), close = () => closeModal();
    if (!this.filter) return div().size_full().bg(t.popover ?? t.surface);
    const up = this.engine?.state === "up";
    const cs = this.data.containers ?? [];
    const counts = { containers: `${cs.filter((c) => c.State === "running").length}/${cs.length}`, images: this.data.df?.Images?.length, volumes: this.data.df?.Volumes?.length, networks: this.data.networks?.length };
    const pill = up ? [this.t("pill.up"), t.ansi2, "success"] : this.engine ? [this.t(`pill.${this.engine.state}`), this.engine.state === "absent" ? t.dim : t.ansi3, { absent: "none", down: "stopped", denied: "failed", unreachable: "offline" }[this.engine.state]] : [this.t("pill.searching"), t.dim, "refreshing"];
    if (this.flash && Date.now() - this.flash.at > 6000) this.flash = null;
    const main = !up ? this.stateView(t, u) : this.detail ? this.detailView(t, u)
      : { containers: () => this.containersView(t, u), images: () => this.imagesView(t, u), volumes: () => this.volumesView(t, u), networks: () => this.networksView(t, u), system: () => this.systemView(t, u) }[this.tab]();
    const running = cs.filter((c) => c.State === "running");
    const cpu = running.reduce((n, c) => n + (parseFloat(c.stats?.CPUPerc) || 0), 0);
    // Esc closes it, as it did a dialog. Only a press on the header moves the window: the header marks
    // its presses (children see them first), the root stops every other one.
    return v_flex().id("containers").size_full().min_h(0).relative().bg(t.popover ?? t.surface).text_color(t.foreground).text_size(13)
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.confirm) { this.confirm = null; cx.notify(); } else close();
        cx.stop_propagation();
      })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .child(h_flex().id("containers-head").h(52).flex_none().pl(16).pr(14).gap(12).items_center().border_b(1).border_color(t.foreground + "14").cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(div().size(30).flex_none().rounded(8).bg(t.accent + "26").flex().items_center().justify_center().child(svg(I(this.icon())).size(17).text_color(t.accent)))
        .child(div().text_size(16).font_semibold().child(this.t("head.title")))
        .child(h_flex().h(24).px(8).gap(6).items_center().rounded(12).bg(t.foreground + "0d").text_size(12).child(this.machine ?? (window()?.platform === "macos" ? "mac" : this.t("state.where.here")))
          .child(div().text_color(t.dim).child(this.viaHost ? this.t("head.viaHost", { name: this.viaHost }) : this.machine ? this.t("head.remote") : this.t("head.local"))))
        .when(up && this.engine.mode !== "plain", (el) => el.child(u.chip(this.engine.mode === "sudo" ? "via sudo" : "rootless", t.ansi3)))
        .child(h_flex().h(22).px(8).gap(6).items_center().rounded(11).bg(pill[1] + "1f").text_color(pill[1]).text_size(11.5).font_semibold().child(svg(`state-icons/${pill[2] ?? "none"}.svg`).size(12).flex_none()).child(pill[0]))
        .when(Boolean(this.engine?.runtime), (el) => el.child(u.sub(this.runtimeLabel())))
        .child(div().flex_1())
        .child(u.ib("refresh", "refresh", this.t("head.refresh"), (_e, cx) => this.refresh(cx), null, this.loading).on_mouse_down("left", (_e, cx) => cx.stop_propagation()))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family(MONO).text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip(this.t("head.close")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .when(Boolean(this.update()), (el) => el.child(this.updateBar(t, u)))
      .child(h_flex().flex_1().min_h(0)
        .child(v_flex().w(190).flex_none().h_full().px(8).py(12).gap(2).border_r(1).border_color(t.foreground + "14")
          .children(NAV.map(([id, icon]) => {
            const on = this.tab === id && up;
            return h_flex().id(`nav-${id}`).h(34).px(10).gap(10).items_center().rounded(8).cursor_pointer()
              .bg(on ? t.accent + "1f" : "#00000000").text_color(on ? t.foreground : up ? t.muted : t.dim).when(on, (el) => el.font_semibold())
              .hover((s) => s.bg(on ? t.accent + "1f" : t.foreground + "0a")).on_click((_e, cx) => { if (up) this.go(id, cx); })
              .child(u.icon(icon, 16, on ? t.accent : null)).child(div().flex_1().child(this.t(`nav.${id}`)))
              .when(up && counts[id] !== undefined, (el) => el.child(div().font_family(MONO).text_size(11).text_color(t.dim).child(String(counts[id]))));
          })))
        .child(div().flex_1().min_w(0).h_full().child(main)))
      .child(h_flex().h(34).flex_none().px(16).gap(16).items_center().border_t(1).border_color(t.foreground + "14").text_size(11.5).text_color(t.dim)
        .when(up && cs.length > 0, (el) => el.child(h_flex().gap(6).items_center().child(stateIcon(t, "success", 10)).child(this.t("footer.live")))
          .child(`${this.t("containers.count", { n: cs.length })} · ${this.t("containers.running", { count: running.length })}`).child(div().font_family(MONO).child(`CPU ${dec(cpu.toFixed(1))} %`)))
        .child(div().flex_1())
        .when(Boolean(this.flash), (el) => el.child(div().truncate().text_color(this.flash.error ? t.ansi1 : t.ansi2).child(this.flash.text)))
        .when(!this.flash, (el) => el.child(this.t("footer.hint"))))
      .when(Boolean(this.confirm), (el) => el.child(div().id("confirm-veil").absolute().top(0).left(0).size_full().bg("#00000080").flex().items_center().justify_center()
        .on_click((_e, cx) => { this.confirm = null; cx.notify(); })
        .child(v_flex().id("confirm").w(400).gap(10).p(16).rounded(12).bg(t.popover ?? t.surface).border_1().border_color(t.border).shadow_lg()
          .on_click((_e, cx) => cx.stop_propagation())
          .child(h_flex().gap(10).items_center()
            .child(div().size(30).flex_none().rounded(8).bg((this.confirm.tone === "danger" ? t.ansi1 : t.accent) + "1f").flex().items_center().justify_center().child(svg(I(this.confirm.icon)).size(15).text_color(this.confirm.tone === "danger" ? t.ansi1 : t.accent)))
            .child(div().flex_1().text_size(14).font_bold().child(this.confirm.title)))
          .child(div().text_size(12.5).text_color(t.dim).child(this.confirm.body))
          .child(h_flex().gap(8).justify_end().mt(4)
            .child(u.btn("confirm-no", this.t("action.cancel"), (_e, cx) => { this.confirm = null; cx.notify(); }))
            .child(u.btn("confirm-yes", this.confirm.action, (_e, cx) => { const c = this.confirm; this.confirm = null; c.run(cx); }, this.confirm.tone === "danger" ? "danger" : "primary"))))));
  }
}
