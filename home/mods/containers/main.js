import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, v_virtual_list, VirtualListScrollHandle } from "gpui-base";
import { exec, theme, props, closeOverlay, checking, run, spaces, window, shared, setShared, home } from "herdr";
import { t as tr, loadStrings, lang } from "./i18n.js";

// Containers on the active space's machine, whatever runs them: OrbStack, Docker Desktop or a Docker engine.
// Every command runs there through exec({ on }), so a remote space shows its own engine. Terminals and
// long-running logs open as Herdr panes in that space.
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("gpui-kit").ClickEvent} ClickEvent */
/** @typedef {import("herdr").ExecResult} ExecResult */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {"working" | "waiting" | "done" | "idle" | "queued" | "refresh" | "refreshing" | "success" | "failed" | "warning" | "info" | "paused" | "stopped" | "offline" | "none"} StateName a ring of state-icons/ */
/** @typedef {"containers" | "images" | "volumes" | "networks" | "system"} Tab */
/** @typedef {"logs" | "inspect" | "env" | "top"} DetailTab */
/**
 * @typedef {object} Runtime what runs the containers
 * @property {string} kind orbstack, desktop or engine
 * @property {string | null} version
 */
/**
 * @typedef {object} Engine probe()'s answer: whether and how docker answers on a machine
 * @property {"absent" | "down" | "denied" | "up" | "unreachable"} state
 * @property {string} [mode] plain, rootless or sudo
 * @property {string} [version] the server's version
 * @property {string} [host] the rootless daemon's DOCKER_HOST
 * @property {boolean} [container] the machine is a devcontainer
 * @property {Runtime | null} [runtime]
 */
/** @typedef {{ Name: string, CPUPerc: string, MemUsage: string, NetIO: string, PIDs: string }} Stats a docker stats row */
/**
 * @typedef {object} Container a docker ps row (see PS), with its stats and compose labels
 * @property {string} ID
 * @property {string} Names
 * @property {string} Image
 * @property {string} State running, paused, restarting, exited, created, dead
 * @property {string} Status
 * @property {string} Ports
 * @property {string} Labels
 * @property {string} Mounts
 * @property {Stats} [stats]
 * @property {string | null} project
 * @property {string | null} service
 */
/** @typedef {{ Repository: string, Tag: string, ID: string, Size: string, CreatedSince: string, Containers: string }} Image an image row and how many containers use it */
/** @typedef {{ Name: string, Size: string, Links: string }} Volume a volume, its size ("…" until known) and how many containers mount it */
/** @typedef {{ ID: string, Name: string, Driver: string, subnet: string, members: string[] }} Network a docker network ls row, its subnet and its containers' names */
/** @typedef {{ Id: string, IPAM?: { Config?: { Subnet?: string }[] }, Containers?: Record<string, { Name: string }> }} NetworkInspect */
/** @typedef {{ OperatingSystem?: string, NCPU?: number, MemTotal?: number, Name?: string, ServerVersion?: string }} Info docker info, the fields shown */
/** @typedef {{ Name: string, Current: boolean, DockerEndpoint: string }} DockerContext */
/** @typedef {{ Type: string, Size: string, Reclaimable: string }} DiskRow a docker system df row */
/** @typedef {{ name?: string, ref?: string, status?: string }} Build a buildx history row */
/** @typedef {{ id?: string, name?: string, tags?: string[], config?: { parameters?: string, size?: string } }} Model a docker model ls entry */
/** @typedef {{ Name: string, IsOfficial: string, StarCount: string | number }} HubResult a docker search row */
/**
 * @typedef {object} Data what the tabs show, filled as it arrives
 * @property {Container[]} [containers]
 * @property {{ Images?: Image[], Volumes?: Volume[] }} [df]
 * @property {Network[]} [networks]
 * @property {Info} [info]
 * @property {DockerContext[]} [contexts]
 * @property {DiskRow[]} [disk]
 * @property {Build[] | null} [builds] null: no buildx
 * @property {Model[] | null} [models] null: no model runner answer
 * @property {string | null} [modelsNote] why there are no models
 * @property {HubResult[]} [hub]
 */
/** @typedef {{ ts: string, time: string, text: string }} LogLine ts: the RFC 3339 timestamp, time: hh:mm:ss */
/** @typedef {{ Type: string, Name?: string, Source?: string, Destination: string, RW: boolean }} Mount */
/**
 * @typedef {object} Inspect docker inspect of a container, the fields shown
 * @property {{ Env?: string[] }} [Config]
 * @property {Mount[]} [Mounts]
 * @property {{ Networks?: Record<string, { IPAddress?: string }> }} [NetworkSettings]
 * @property {{ Health?: { Status: string } }} [State]
 * @property {{ RestartPolicy?: { Name?: string } }} [HostConfig]
 */
/** @typedef {{ text: string, error: boolean, at: number }} Flash the footer's message */
/** @typedef {"danger" | "accent"} Tone */
/** @typedef {{ title: string, body: string, action: string, run: (cx: Context) => void, tone: Tone, icon: string }} Confirm */
/** @typedef {{ kind: string, latest: string, pm?: string, current?: string }} Update shared("containers.update")[machine], found by islands-workspace-chrome */
/** @typedef {{ engine: Engine, data: Data, stats: Record<string, Stats> }} Cached */
/** @typedef {(e: ClickEvent, cx: Context) => void} OnClick */
/** @typedef {[label: string, onClick: OnClick]} StateAction */
/** @typedef {ReturnType<Containers["ui"]>} UI */

/** @param {string} n @returns {string} */
const I = (n) => `mods/containers/${n}.svg`;
/** @type {Record<StateName, string>} the theme token of each state ring */
const STATE_TOKEN = { working: "working", waiting: "blocked", done: "done", idle: "idle", queued: "ansi3", refresh: "dim", refreshing: "working", success: "ansi2", failed: "ansi1", warning: "ansi3", info: "accent", paused: "ansi3", stopped: "dim", offline: "dim", none: "dim" };
/** @param {Theme} t @param {StateName} state @param {number} [size] */
const stateIcon = (t, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);
const MONO = "JetBrainsMono Nerd Font";
/** @type {[Tab, string][]} the side nav: tab and icon */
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

/** @param {string} s @returns {any[]} one JSON value per line, the unparsable ones left out (any: the callers know the row's shape) */
const jsonLines = (s) => s.split("\n").map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
/** @param {string} s @returns {any} the parsed value, or null (any: the callers know its shape) */
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
/** @param {{ stdout?: string, stderr?: string }} r @returns {string} */
const lastLine = (r) => (r.stderr || r.stdout || "").trim().split("\n").pop();
/** @param {string | null | undefined} labels a ps row's "k=v,k=v" @param {string} key @returns {string | null} */
const label = (labels, key) => (labels ?? "").split(",").find((l) => l.startsWith(key + "="))?.slice(key.length + 1) ?? null;
/** @param {string | null | undefined} ports a ps row's Ports @returns {string[]} the host ports (or ranges) published, once each */
const hostPorts = (ports) => [...new Set((ports ?? "").split(", ").filter((p) => p.includes("->") && !p.startsWith("[::]"))
  .map((p) => p.split("->")[0].split(":").pop()))];
const PS = '{"ID":{{json .ID}},"Names":{{json .Names}},"Image":{{json .Image}},"State":{{json .State}},"Status":{{json .Status}},"Ports":{{json .Ports}},"Labels":{{json .Labels}},"Mounts":{{json .Mounts}}}';
// Last listing per machine, so reopening the window shows it at once while it refreshes.
/** @type {Record<string, Cached>} */
const CACHE = {};
/** @param {string} x a number written with a dot @returns {string} */
const dec = (x) => (lang() === "fr" ? x.replace(".", ",") : x);

/** @param {string | null} machine @returns {Promise<Engine>} */
export async function probe(machine) {
  if (!machine && window()?.platform === "windows") {
    const ver = async () => /(\d+\.\d+(\.\d+)?)/.exec((await exec("docker", ["desktop", "version"]).catch(() => /** @type {ExecResult | null} */ (null)))?.stdout ?? "")?.[1];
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
    /** @type {Engine["state"][]} */
    const states = ["absent", "down", "denied", "up"];
    const runtime = rt[0] === "rt" ? { kind: rt[1], version: rt[2] || null } : null;
    return { state: states.includes(/** @type {Engine["state"]} */ (state)) ? /** @type {Engine["state"]} */ (state) : "down", mode: mode ?? "plain", version, host, container, runtime };
  } catch { return { state: "unreachable" }; }
}

// Passwordless sudo for this machine's docker binary alone: a system path, root-owned and not writable by others
// (else $1 or $2 is printed), written to /etc/sudoers.d/herdr-docker once visudo accepts it; $3 on success.
const SUDOERS_SH = "d=$(command -v docker); case \"$d\" in /usr/bin/docker|/usr/local/bin/docker|/bin/docker) ;; *) printf \"$1\\n\" \"$d\" >&2; exit 1;; esac; r=$(readlink -f \"$d\") && [ -z \"$(find \"$r\" \"$(dirname \"$r\")\" -maxdepth 0 \\( ! -user 0 -o -perm -020 -o -perm -002 \\))\" ] || { printf \"$2\\n\" \"$d\" >&2; exit 1; }; t=$(mktemp) && echo \"$USER ALL=(root) NOPASSWD: $d\" > \"$t\" && sudo visudo -cf \"$t\" && sudo install -m 440 -o root \"$t\" /etc/sudoers.d/herdr-docker; r=$?; rm -f \"$t\"; [ $r = 0 ] && echo \"$3\"";

export default class Containers extends View {
  /**
   * @param {import("gpui-shell").Props | undefined} _p
   * @param {AsyncContext} cx
   */
  init(_p, cx) {
    // A dialog (the rail's button, mod.open); "ui.modal" names it while it is open.
    this.keys = cx.focus_handle();
    if (!checking()) { this.keys.focus(); setShared("ui.modal", { mod: "containers", modal: props().overlay }); }
    /** @type {string | null} the engine's machine, null: this computer */
    this.machine = spaces().find((s) => s.active)?.machine ?? null;
    /** @type {string | null} the devcontainer whose host's docker is shown instead */
    this.viaHost = null;
    /** @type {Tab} */
    this.tab = "containers";
    /** @type {"all" | "running" | "stopped"} */
    this.show = "all";
    /** @type {string | null} the container shown in detail */
    this.detail = null;
    /** @type {DetailTab} */
    this.dtab = "logs";
    this.follow = true; this.stamps = false;
    /** @type {Set<string>} folded compose projects */
    this.closed = new Set();
    /** @type {Set<string>} actions running, by key */
    this.busy = new Set();
    const cached = CACHE[this.machine ?? ""];
    /** @type {Engine | null} */
    this.engine = cached?.engine ?? null;
    /** @type {Data} */
    this.data = cached?.data ?? {};
    /** @type {Record<string, Stats>} by container name */
    this.stats = cached?.stats ?? {};
    /** @type {Set<string>} background loads running, by key */
    this.bg = new Set();
    /** @type {LogLine[]} */
    this.logs = [];
    /** @type {Inspect | null} */
    this.inspect = null;
    /** @type {string[][] | null} docker top rows, split on spaces */
    this.top = null;
    /** @type {Flash | null} */
    this.flash = null;
    /** @type {Confirm | null} */
    this.confirm = null;
    /** @type {boolean} */
    this.loading = false;
    /** @type {boolean} a log load is running */
    this.logBusy = false;
    /** @type {boolean} scroll the logs to the bottom at the next render */
    this.stick = false;
    this.logScroll = VirtualListScrollHandle.new();
    if (checking()) return this.inputs();
    cx.spawn(async (cx) => { await loadStrings(); this.inputs(); cx.notify(); });
    this.refresh(cx);
    cx.timer.every(4000, (cx) => this.tick(cx));
    cx.timer.every(1000, (cx) => { if (this.detail && this.dtab === "logs" && this.follow) cx.spawn((cx) => this.loadLogs(cx)); });
  }

  close() { if (/** @type {{ mod: string, modal: string } | null} */ (shared("ui.modal"))?.modal === props()?.overlay) setShared("ui.modal", null); }

  inputs() {
    /** @param {string} placeholder @param {(cx: Context) => void} [submit] @returns {InputState} */
    const input = (placeholder, submit) => {
      const s = InputState.new({ placeholder });
      s.on("change", (_e, cx) => cx.notify());
      if (submit) s.on("submit", (_e, cx) => submit(cx));
      return s;
    };
    this.filter = input(tr("input.filter"));
    this.logFilter = input(tr("input.logFilter"));
    this.pull = input(tr("input.pull"), (cx) => { const v = this.pull.value().trim(); if (v) { this.act(cx, `pull`, ["pull", v]); this.pull.set_value(""); } });
    this.hub = input(tr("input.hub"), (cx) => this.searchHub(cx));
    this.newVolume = input(tr("input.volume"), (cx) => { const v = this.newVolume.value().trim(); if (v) { this.act(cx, "vol-new", ["volume", "create", v]); this.newVolume.set_value(""); } });
    this.newNetwork = input(tr("input.network"), (cx) => { const v = this.newNetwork.value().trim(); if (v) { this.act(cx, "net-new", ["network", "create", v]); this.newNetwork.set_value(""); } });
  }

  // docker as this engine runs it (sudo -n here: nothing can ask for a password).
  /** @param {string[]} args @param {number} [timeout] ms @returns {Promise<ExecResult>} */
  d(args, timeout = 30000) {
    const [cmd, ...rest] = this.dockerArgv();
    return exec(cmd, [...(cmd === "sudo" ? ["-n"] : []), ...rest, ...args], { on: this.machine, timeout });
  }
  // The same docker, as words for a terminal pane (sudo there may ask for the password).
  /** @returns {string[]} */
  dockerArgv() { const e = this.engine; return e?.mode === "sudo" ? ["sudo", "docker"] : e?.mode === "rootless" ? ["env", `DOCKER_HOST=${e.host}`, "docker"] : ["docker"]; }
  /** @returns {string} */
  dockerSh() { return this.dockerArgv().join(" "); }
  /** @returns {boolean} */
  local() { return !this.machine; }
  allowSudo() { this.term(["sh", "-c", SUDOERS_SH, "sh", tr("sudo.badPath"), tr("sudo.badOwner"), tr("sudo.done")]); }
  /** @returns {string} */
  icon() { return this.kind() === "orbstack" ? "orbit" : "docker"; }
  /** @returns {string} */
  kind() { return this.engine?.runtime?.kind ?? "engine"; }
  // "OrbStack 2.2.5", "Docker Desktop 4.37.1", "Docker Engine 29.1.2".
  /** @returns {string} */
  runtimeLabel() { const r = this.engine?.runtime; return r ? `${tr(`runtime.${r.kind}`)}${r.version ? ` ${r.version}` : ""}` : tr("runtime.engine"); }

  /** @param {Context} cx */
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

  /** @param {Context} cx */
  tick(cx) {
    if (this.engine?.state !== "up" || this.loading) return;
    if (!this.detail && this.tab === "containers") cx.spawn((cx) => this.load(cx));
  }

  // Fast listings first ({{json .}} on ps makes Docker size every container: 2.5 s instead of 0.07 s);
  // the slow numbers (live stats, volume sizes, disk usage) arrive afterwards, without blocking.
  /** @returns {Promise<Container[]>} */
  async ps() {
    const r = await this.d(["ps", "-a", "--no-trunc", "--format", PS]);
    return jsonLines(r.stdout).map((/** @type {Container} */ c) => ({ ...c, stats: this.stats?.[c.Names], project: label(c.Labels, "com.docker.compose.project"), service: label(c.Labels, "com.docker.compose.service") }));
  }

  /** @param {Context} cx @param {string} key @param {() => Promise<unknown>} work runs once at a time per key */
  later(cx, key, work) {
    if (this.bg.has(key)) return;
    this.bg.add(key);
    cx.spawn(async (cx) => { try { await work(); } catch {} this.bg.delete(key); this.save(); cx.notify(); });
  }

  save() { CACHE[this.machine ?? ""] = { engine: this.engine, data: this.data, stats: this.stats }; }

  /** @param {Context} cx */
  async load(cx) {
    this.loading = true;
    try { await this.fetch(this.detail ? "detail" : this.tab, cx); } catch (e) { this.say(String(/** @type {Error} */ (e)?.message ?? e), true); }
    this.loading = false;
    this.save();
    cx.notify();
  }

  // Every other tab, in the background, so opening one shows its data at once.
  /** @param {Context} cx */
  preload(cx) {
    for (const [tab] of NAV) if (tab !== this.tab) this.later(cx, `pre-${tab}`, () => this.fetch(tab, cx));
  }

  /** @param {Tab | "detail"} tab @param {Context} cx */
  async fetch(tab, cx) {
      if (tab === "containers" || tab === "detail") {
        this.data.containers = await this.ps();
        this.later(cx, "stats", async () => {
          const r = await this.d(["stats", "--no-stream", "--format", "{{json .}}"]);
          this.stats = Object.fromEntries(jsonLines(r.stdout).map((/** @type {Stats} */ x) => [x.Name, x]));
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
          df.Images = jsonLines(list.stdout).map((/** @type {Image} */ i) => {
            const ref = `${i.Repository}:${i.Tag}`;
            const n = ps.filter((c) => c.Image === ref || (i.Tag === "latest" && c.Image === i.Repository) || c.Image.startsWith(i.ID) || c.Image === `sha256:${i.ID}`).length;
            return { ...i, Containers: String(n) };
          });
        } else {
          const sizes = Object.fromEntries((df.Volumes ?? []).map((v) => [v.Name, v.Size]));
          df.Volumes = jsonLines(list.stdout).map((/** @type {Volume} */ v) => ({ ...v, Size: sizes[v.Name] ?? "…", Links: String(ps.filter((c) => (c.Mounts ?? "").split(",").includes(v.Name)).length) }));
          this.later(cx, "volsizes", async () => {
            /** @type {{ Name: string, Size: string }[]} */
            const all = json((await this.d(["system", "df", "-v", "--format", "{{json .Volumes}}"], 60000)).stdout) ?? [];
            const by = Object.fromEntries(all.map((v) => [v.Name, v.Size]));
            for (const v of this.data.df.Volumes ?? []) v.Size = by[v.Name] ?? v.Size;
          });
        }
      } else if (tab === "networks") {
        /** @type {Network[]} */
        const ls = jsonLines((await this.d(["network", "ls", "--format", "{{json .}}"])).stdout);
        /** @type {NetworkInspect[]} */
        const inspected = json((await this.d(["network", "inspect", ...ls.map((n) => n.ID)])).stdout) ?? [];
        this.data.networks = ls.map((n) => {
          const i = inspected.find((x) => x.Id.startsWith(n.ID)) ?? /** @type {Partial<NetworkInspect>} */ ({});
          return { ...n, subnet: i.IPAM?.Config?.[0]?.Subnet ?? "–", members: Object.values(i.Containers ?? {}).map((c) => c.Name) };
        });
      } else if (tab === "system") {
        const [info, ctx] = await Promise.all([this.d(["info", "--format", "{{json .}}"]), this.d(["context", "ls", "--format", "{{json .}}"])]);
        this.data.info = json(info.stdout) ?? {};
        this.data.contexts = jsonLines(ctx.stdout);
        this.later(cx, "disk", async () => { this.data.disk = jsonLines((await this.d(["system", "df", "--format", "{{json .}}"], 60000)).stdout); });
        this.later(cx, "builds", async () => {
          const b = await this.d(["buildx", "history", "ls", "--format", "{{json .}}"]).catch(() => /** @type {ExecResult | null} */ (null));
          this.data.builds = b?.code === 0 ? jsonLines(b.stdout).slice(0, 6) : null;
        });
        this.later(cx, "models", async () => {
          const m = await this.d(["model", "ls", "--json"]).catch(() => /** @type {ExecResult | null} */ (null));
          const list = m?.code === 0 ? json(m.stdout) : null;
          this.data.models = Array.isArray(list) ? list : null;
          this.data.modelsNote = m && m.code !== 0 ? lastLine(m) : m ? null : tr("system.modelAbsent");
        });
      }
  }

  /** @param {Context} cx */
  async loadDetail(cx) {
    await this.loadLogs(cx);
    const r = await this.d(["inspect", this.detail]);
    this.inspect = json(r.stdout)?.[0] ?? null;
    const top = await this.d(["top", this.detail]).catch(() => /** @type {ExecResult | null} */ (null));
    this.top = top?.code === 0 ? top.stdout.trim().split("\n").map((/** @type {string} */ l) => l.trim().split(/\s+/)) : null;
  }

  // First call: the last 400 lines. Then, while following, only what came since the newest line seen
  // (docker logs --since), every second, deduplicated on its timestamp and text.
  /** @param {Context} cx */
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

  /** @param {Context} cx */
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

  /** @param {string} text @param {boolean} [error] */
  say(text, error) { this.flash = { text, error, at: Date.now() }; }

  // The archive lands in the home folder of the machine the engine runs on.
  /** @param {Context} cx @param {string} key @param {string} name the volume */
  exportVolume(cx, key, name) {
    cx.spawn(async (cx) => {
      const dir = this.local() ? home() : (await exec("sh", ["-c", 'printf %s "$HOME"'], { on: this.machine }).catch(() => ({ stdout: "" }))).stdout.trim();
      if (!dir.startsWith("/") && !/^[A-Za-z]:/.test(dir)) return this.say(tr("flash.noHome"), true);
      // Only ~/docker-exports is mounted, a dated name never overwrites, and the archive is given back to the user.
      const ids = this.local() && window()?.platform === "windows" ? ""
        : (await exec("sh", ["-c", 'printf %s:%s "$(id -u)" "$(id -g)"'], { on: this.machine }).catch(() => ({ stdout: "" }))).stdout.trim();
      const out = `${dir}/docker-exports`, file = `${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.tar.gz`;
      this.act(cx, key, ["run", "--rm", "-v", `${name}:/data:ro`, "-v", `${out}:/out`, "alpine", "sh", "-c",
        'tar czf "/out/$1" -C /data . && { [ -z "$2" ] || chown "$2" /out "/out/$1"; }', "sh", file, ids],
        () => this.say(tr("flash.exported", { path: `${out}/${file}` })));
    });
  }

  // bin: run another command than docker on the machine (orb for OrbStack).
  /**
   * @param {Context} cx
   * @param {string} key once at a time per key, shown busy meanwhile
   * @param {string[]} args
   * @param {(r: ExecResult, cx: AsyncContext) => void} [after] on success
   * @param {string} [bin]
   */
  act(cx, key, args, after, bin) {
    if (this.busy.has(key)) return;
    this.busy.add(key);
    cx.notify();
    cx.spawn(async (cx) => {
      const r = await (bin ? exec(bin, args, { on: this.machine, timeout: 600000 }) : this.d(args, 600000)).catch((e) => ({ code: 1, stdout: "", stderr: String(e?.message ?? e) }));
      this.busy.delete(key);
      if (r.code) this.say(lastLine(r) || tr("flash.failed", { cmd: `${bin ?? "docker"} ${args[0]}` }), true);
      else after?.(r, cx);
      await this.load(cx);
    });
  }

  // tone: "danger" (red, trash) for what deletes or stops; "accent" with its own icon otherwise.
  /**
   * @param {string} title @param {string} body @param {string} action the confirm button's label
   * @param {(cx: Context) => void} run @param {Tone} [tone] @param {string} [icon]
   */
  ask(title, body, action, run, tone = "danger", icon = "trash-2") { this.confirm = { title, body, action, run, tone, icon }; }

  /** @param {string[]} argv */
  term(argv) {
    if (this.viaHost) { this.say(tr("flash.devcontainer"), true); return; }
    if (argv[0] === "docker") argv = [...this.dockerArgv(), ...argv.slice(1)];
    run("terminal.open", { argv, place: "down" });
    closeOverlay(props().overlay);
  }

  /** @param {string} port a host port, or a range */
  openPort(port) {
    const url = `http://localhost:${port.split("-")[0]}`;
    const p = window()?.platform;
    exec(p === "macos" ? "open" : p === "windows" ? "explorer" : "xdg-open", [url]).catch(() => {});
  }

  /** @param {Tab} tab @param {Context} cx */
  go(tab, cx) { this.tab = tab; this.detail = null; this.filter.set_value(""); cx.notify(); cx.spawn((cx) => this.load(cx)); }
  /** @param {string} name @param {Context} cx */
  openDetail(name, cx) { this.detail = name; this.dtab = "logs"; this.logs = []; this.inspect = null; this.top = null; this.logFilter.set_value(""); cx.spawn((cx) => this.load(cx)); cx.notify(); }

  // ---------------------------------------------------------------- render helpers

  /** @param {Theme} t */
  ui(t) {
    /** @param {string} n @param {number} [size] @param {Color | null} [color] */
    const icon = (n, size = 14, color) => svg(I(n)).size(size).flex_none().text_color(color ?? t.dim);
    /** @param {string} id @param {string} text @param {OnClick} onClick @param {"primary" | "danger" | null} [kind] @param {boolean} [busy] */
    const btn = (id, text, onClick, kind, busy) => {
      /** @type {[Color, Color]} */
      const tone = { primary: /** @type {[Color, Color]} */ ([t.accent, t.accent_foreground ?? t.background]), danger: /** @type {[Color, Color]} */ ([`${t.ansi1}22`, t.ansi1]) }[kind] ?? [`${t.foreground}12`, t.foreground];
      return h_flex().id(id).h(28).px(10).gap(6).items_center().flex_none().rounded(7).cursor_pointer().text_size(12.5).font_medium()
        .bg(tone[0]).text_color(tone[1]).hover((s) => s.opacity(0.85)).on_click((e, cx) => onClick(e, cx))
        .when(Boolean(busy), (el) => el.child(svg("state-icons/working.svg").size(12).flex_none()))
        .child(text);
    };
    /** @param {string} id @param {string} name icon @param {string} tip @param {OnClick} onClick @param {Color | null} [color] @param {boolean} [busy] */
    const ib = (id, name, tip, onClick, color, busy) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .text_color(color ?? t.dim).hover((s) => s.bg(`${t.foreground}14`).text_color(color ?? t.foreground)).tooltip(tip)
      .on_click((e, cx) => { cx.stop_propagation(); onClick(e, cx); })
      .child(busy ? svg("state-icons/working.svg").size(13) : svg(I(name)).size(name === "play" || name === "square" || name === "pause" ? 12 : 14));
    /** @param {string} text @param {Color} [color] */
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? t.dim).child(text);
    /** @param {string} text */
    const head = (text) => div().text_size(11).font_semibold().text_color(t.dim).child(text);
    /** @param {string} id @param {InputState} state @param {number} width */
    const field = (id, state, width) => h_flex().id(id).h(28).w(width).px(9).gap(7).items_center().rounded(7).bg(t.background).border_1().border_color(`${t.foreground}1a`)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .child(icon("search", 12)).child(Input.new(state).flex_1().h_full().text_size(12).text_color(t.foreground));
    /** @param {string} text @param {Color | null} [color] */
    const chip = (text, color) => div().px(6).h(18).flex().items_center().flex_none().rounded(5).text_size(10.5).font_medium().bg(`${color ?? t.foreground}${color ? "1f" : "12"}`).text_color(color ?? t.muted).child(text);
    return { icon, btn, ib, sub, head, field, chip };
  }

  /** @param {Container} c @returns {StateName} */
  containerState(c) { return c.State === "running" ? "success" : c.State === "paused" || c.State === "restarting" ? "paused" : c.State === "dead" || /Exited \((?!0\))/.test(c.Status) ? "failed" : "stopped"; }

  /** @param {Theme} t @param {UI} u @param {Container} c @returns {Element[]} */
  containerActions(t, u, c) {
    const running = c.State === "running", paused = c.State === "paused", k = (/** @type {string} */ a) => `${a}-${c.Names}`;
    return [
      running || paused
        ? u.ib(k("stop"), "square", tr("action.stop"), (_e, cx) => this.act(cx, k("stop"), ["stop", c.Names]), null, this.busy.has(k("stop")))
        : u.ib(k("start"), "play", tr("action.start"), (_e, cx) => this.act(cx, k("start"), ["start", c.Names]), t.ansi2, this.busy.has(k("start"))),
      paused
        ? u.ib(k("unpause"), "play", tr("action.unpause"), (_e, cx) => this.act(cx, k("unpause"), ["unpause", c.Names]), t.ansi3)
        : u.ib(k("restart"), "rotate-ccw", tr("action.restart"), (_e, cx) => this.act(cx, k("restart"), ["restart", c.Names]), null, this.busy.has(k("restart"))),
      u.ib(k("term"), "terminal", running ? tr("action.terminal") : tr("action.terminalStopped"), () => { if (running) this.term(["docker", "exec", "-it", c.Names, "sh", "-c", "command -v bash >/dev/null && exec bash || exec sh"]); }, running ? null : `${t.dim}66`),
      u.ib(k("logs"), "scroll-text", tr("action.logs"), (_e, cx) => this.openDetail(c.Names, cx)),
      u.ib(k("rm"), "trash-2", tr("action.delete"), () => this.ask(tr("confirm.rmContainer.title", { name: c.Names }),
        running ? tr("confirm.rmContainer.running") : tr("confirm.rmContainer.body"),
        tr("action.delete"), (cx) => this.act(cx, k("rm"), ["rm", "-f", c.Names], () => { if (this.detail === c.Names) this.detail = null; }))),
    ];
  }

  // ---------------------------------------------------------------- views

  /** @param {Theme} t @param {UI} u @returns {Element} */
  containersView(t, u) {
    const all = this.data.containers ?? [];
    const q = this.filter.value().trim().toLowerCase();
    const shown = all.filter((c) => (this.show === "all" || (this.show === "running" ? c.State === "running" : c.State !== "running"))
      && (!q || `${c.Names} ${c.Image}`.toLowerCase().includes(q)));
    const running = all.filter((c) => c.State === "running").length;
    /** @type {Map<string, Container[]>} by compose project, "" for none */
    const groups = new Map();
    for (const c of shown) { const g = c.project ?? ""; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
    const keys = [...groups.keys()].sort((a, b) => Number(a === "") - Number(b === "") || a.localeCompare(b));
    /** @param {Element} el */
    const COLS = (el) => el.gap(10);
    /** @param {"all" | "running" | "stopped"} id @param {string} text */
    const seg = (id, text) => div().id(`show-${id}`).h(24).px(10).flex().items_center().rounded(6).cursor_pointer().text_size(12)
      .when(this.show === id, (el) => el.bg(`${t.accent}26`).text_color(t.foreground).font_semibold())
      .when(this.show !== id, (el) => el.text_color(t.muted)).on_click((_e, cx) => { this.show = id; cx.notify(); }).child(text);
    /** @param {Container} c */
    const row = (c) => {
      const ports = hostPorts(c.Ports), name = c.service ?? c.Names;
      return COLS(h_flex().id(`c-${c.Names}`).h(46).px(16).items_center().border_b(1).border_color(`${t.foreground}0d`).hover((s) => s.bg(`${t.foreground}08`)))
        .child(h_flex().flex_1().min_w(0).gap(9).items_center().when(Boolean(c.project), (el) => el.pl(14))
          .child(stateIcon(t, this.containerState(c)))
          .child(v_flex().min_w(0).gap(1)
            .child(div().id(`cn-${c.Names}`).truncate().font_medium().cursor_pointer().hover((s) => s.text_color(t.accent)).on_click((_e, cx) => this.openDetail(c.Names, cx)).child(name))
            .child(div().truncate().text_size(11).text_color(t.dim).child(c.Status))))
        .child(div().w(160).flex_none().truncate().font_family(MONO).text_size(11.5).child(c.Image))
        .child(h_flex().w(130).flex_none().gap(4).overflow_hidden().children(ports.slice(0, 2).map((p) => h_flex().id(`p-${c.Names}-${p}`).h(20).px(6).gap(3).items_center().flex_none().rounded(5)
          .bg(`${t.accent}1a`).text_color(t.accent).font_family(MONO).text_size(11).cursor_pointer().hover((s) => s.bg(`${t.accent}33`)).tooltip(tr("containers.openPort", { port: p }))
          .on_click(() => this.openPort(p)).child(p))))
        .child(div().w(56).flex_none().font_family(MONO).text_size(11.5).child(c.stats?.CPUPerc ?? "–"))
        .child(div().w(76).flex_none().font_family(MONO).text_size(11.5).child(c.stats ? c.stats.MemUsage.split(" / ")[0] : "–"))
        .child(h_flex().w(140).flex_none().justify_end().gap(2).children(this.containerActions(t, u, c)));
    };
    /** @param {string} g */
    const group = (g) => {
      const list = groups.get(g), on = list.filter((c) => c.State === "running").length, open = !this.closed.has(g);
      const proj = (/** @type {string[]} */ a) => ["compose", "-p", g, ...a];
      return v_flex().child(
        h_flex().id(`g-${g || "none"}`).h(38).px(16).gap(10).items_center().bg(`${t.foreground}05`).border_b(1).border_color(`${t.foreground}0d`).cursor_pointer()
          .on_click((_e, cx) => { if (open) this.closed.add(g); else this.closed.delete(g); cx.notify(); })
          .child(u.icon(open ? "chevron-down" : "chevron-right", 13))
          .child(u.icon(g ? "layers" : "box", 14, g ? t.accent : t.dim))
          .child(div().font_semibold().child(g || tr("containers.noProject")))
          .child(u.sub(`${g ? "Compose · " : ""}${tr("containers.count", { n: list.length })} · ${tr("containers.running", { count: on })}`))
          .child(div().flex_1())
          .when(Boolean(g), (el) => el.child(h_flex().gap(2)
            .child(u.ib(`gl-${g}`, "scroll-text", tr("group.logs"), () => this.term(["docker", ...proj(["logs", "-f", "--tail", "200"])])))
            .child(u.ib(`gr-${g}`, "rotate-ccw", tr("group.restart"), (_e, cx) => this.act(cx, `gr-${g}`, proj(["restart"])), null, this.busy.has(`gr-${g}`)))
            .child(on ? u.ib(`gs-${g}`, "square", tr("group.stop"), (_e, cx) => this.act(cx, `gs-${g}`, proj(["stop"])), null, this.busy.has(`gs-${g}`))
              : u.ib(`gs-${g}`, "play", tr("group.start"), (_e, cx) => this.act(cx, `gs-${g}`, proj(["start"])), t.ansi2, this.busy.has(`gs-${g}`)))
            .child(u.ib(`gd-${g}`, "trash-2", tr("group.down"), () => this.ask(tr("confirm.down.title", { name: g }), tr("confirm.down.body"), "Down", (cx) => this.act(cx, `gd-${g}`, proj(["down"]))))))))
        .children(open ? list.map(row) : []);
    };
    const stopped = all.filter((c) => c.State === "exited" || c.State === "created" || c.State === "dead").length;
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(tr("nav.containers")))
        .child(h_flex().p(2).rounded(8).bg(`${t.foreground}0d`).child(seg("all", tr("containers.all", { count: all.length }))).child(seg("running", tr("containers.runningSeg", { count: running }))).child(seg("stopped", tr("containers.stoppedSeg", { count: all.length - running }))))
        .child(u.field("c-filter", this.filter, 200))
        .child(div().flex_1())
        .when(stopped > 0, (el) => el.child(u.btn("prune-c", tr("containers.prune"), () => this.ask(tr("confirm.pruneC.title"), tr("confirm.pruneC.body", { n: stopped }), tr("action.delete"), (cx) => this.act(cx, "prune-c", ["container", "prune", "-f"])), null, this.busy.has("prune-c")))))
      .child(COLS(h_flex().h(30).flex_none().px(16).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(`${t.foreground}14`))
        .child(div().flex_1().child(tr("col.name"))).child(div().w(160).child(tr("col.image"))).child(div().w(130).child(tr("col.ports"))).child(div().w(56).child("CPU")).child(div().w(76).child(tr("col.memory"))).child(div().w(140).flex().justify_end().child(tr("col.actions"))))
      .child(v_flex().id("c-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!this.data.containers, (el) => el.child(div().p(16).child(u.sub(tr("containers.loading")))))
        .when(Boolean(this.data.containers) && !shown.length, (el) => el.child(div().p(16).child(u.sub(all.length ? tr("containers.noMatch") : tr("containers.none")))))
        .children(keys.map(group)));
  }

  /** @param {Theme} t @param {UI} u @returns {Element} */
  detailView(t, u) {
    const c = (this.data.containers ?? []).find((x) => x.Names === this.detail);
    if (!c) return v_flex().p(16).child(u.sub(tr("detail.loading")));
    const ports = hostPorts(c.Ports);
    /** @param {DetailTab} id @param {string} text */
    const tab = (id, text) => div().id(`dt-${id}`).h(32).px(12).flex().items_center().text_size(12.5).cursor_pointer().border_b(2)
      .border_color(this.dtab === id ? t.accent : "#00000000").text_color(this.dtab === id ? t.foreground : t.dim).when(this.dtab === id, (el) => el.font_semibold())
      .on_click((_e, cx) => { this.dtab = id; cx.notify(); }).child(text);
    /** @param {string} id @param {string} text @param {boolean} on @param {() => void} flip */
    const toggle = (id, text, on, flip) => h_flex().id(id).h(26).px(8).gap(5).items_center().rounded(6).cursor_pointer().text_size(12)
      .bg(on ? `${t.accent}26` : `${t.foreground}0d`).text_color(on ? t.foreground : t.muted).on_click((_e, cx) => { flip(); cx.notify(); })
      .when(id === "lt-follow" && on, (el) => el.child(stateIcon(t, "success", 10))).child(text);
    if (this.stick) { this.logScroll.scroll_to_bottom(); this.stick = false; }
    const q = this.logFilter.value().trim().toLowerCase();
    const logs = q ? this.logs.filter((l) => l.text.toLowerCase().includes(q)) : this.logs;
    /** @param {string} s @returns {Color | null} */
    const level = (s) => (/\b(error|err|fatal|panic)\b/i.test(s) ? t.ansi1 : /\bwarn(ing)?\b/i.test(s) ? t.ansi3 : null);
    /** @returns {Element} */
    const body = () => {
      if (this.dtab === "logs") return v_flex().flex_1().min_h(0).rounded(10).bg(t.background).border_1().border_color(`${t.foreground}14`).overflow_hidden()
        .child(h_flex().h(40).flex_none().px(10).gap(8).items_center().border_b(1).border_color(`${t.foreground}14`)
          .child(u.field("l-filter", this.logFilter, 200))
          .when(Boolean(q), (el) => el.child(u.sub(tr("logs.lines", { n: logs.length }))))
          .child(div().flex_1())
          .child(toggle("lt-stamps", tr("logs.stamps"), this.stamps, () => { this.stamps = !this.stamps; }))
          .child(toggle("lt-follow", tr("logs.follow"), this.follow, () => { this.follow = !this.follow; this.stick = this.follow; }))
          .child(u.btn("l-pane", tr("logs.openPane"), () => this.term(["docker", "logs", "-f", "--tail", "200", c.Names])))
          .child(u.ib("l-copy", "copy", tr("logs.copy"), (_e, cx) => { cx.write_to_clipboard(logs.map((l) => l.text).join("\n")); this.say(tr("flash.logsCopied")); cx.notify(); })))
        .child(logs.length ? v_virtual_list("logs", logs.length, 20, (i) => String(i), (range) => logs.slice(range.start, range.end).map((l, i) => h_flex().id(`log-${range.start + i}`).h(20).px(12).gap(12).items_center().font_family(MONO).text_size(11.5)
          .when(this.stamps, (el) => el.child(div().flex_none().text_color(t.dim).child(l.time)))
          .child(div().flex_1().min_w(0).truncate().text_color(level(l.text) ?? t.foreground).child(l.text)))).track_scroll(this.logScroll).flex_1()
          : div().p(12).child(u.sub(this.logs.length ? tr("logs.noMatch") : tr("logs.none"))));
      if (this.dtab === "inspect") return v_flex().id("inspect").flex_1().min_h(0).p(12).rounded(10).bg(t.background).overflow_y_scrollbar().font_family(MONO).text_size(11.5)
        .children(JSON.stringify(this.inspect ?? {}, null, 2).split("\n").map((l, i) => div().id(`in-${i}`).whitespace_nowrap().child(l || " ")));
      if (this.dtab === "env") return v_flex().id("env").flex_1().min_h(0).p(12).gap(4).rounded(10).bg(t.background).overflow_y_scrollbar()
        .children((this.inspect?.Config?.Env ?? []).map((e, i) => { const k = e.indexOf("="); return h_flex().id(`env-${i}`).gap(12).font_family(MONO).text_size(11.5)
          .child(div().w(220).flex_none().truncate().text_color(t.accent).child(e.slice(0, k))).child(div().flex_1().min_w(0).truncate().child(e.slice(k + 1))); }));
      return v_flex().id("top").flex_1().min_h(0).p(12).gap(4).rounded(10).bg(t.background).overflow_y_scrollbar()
        .children(this.top ? this.top.map((r, i) => h_flex().id(`top-${i}`).gap(12).font_family(MONO).text_size(11.5).text_color(i ? t.foreground : t.dim)
          .child(div().w(70).flex_none().child(r[0])).child(div().w(60).flex_none().child(r[1])).child(div().flex_1().min_w(0).truncate().child(r.slice(7).join(" ") || r.slice(-1)[0])))
          : [u.sub(c.State === "running" ? tr("detail.readingProcs") : tr("detail.notRunning"))]);
    };
    /** @param {string} title @param {Element[]} rows */
    const side = (title, rows) => v_flex().gap(6).px(12).py(10).rounded(10).bg(`${t.foreground}08`).child(u.head(title)).children(rows);
    /** @param {string} k @param {string} v @param {Color} [color] */
    const kv = (k, v, color) => h_flex().gap(10).text_size(12).child(div().text_color(t.dim).child(k)).child(div().flex_1().min_w(0).truncate().flex().justify_end().text_color(color ?? t.foreground).child(v));
    const mounts = this.inspect?.Mounts ?? [];
    const net = Object.entries(this.inspect?.NetworkSettings?.Networks ?? {})[0];
    const health = this.inspect?.State?.Health?.Status;
    return v_flex().size_full().min_h(0).px(16).pt(12).pb(14).gap(10)
      .child(h_flex().gap(6).text_size(12).text_color(t.dim)
        .child(h_flex().id("back").gap(5).items_center().cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => { this.detail = null; cx.spawn((cx) => this.load(cx)); cx.notify(); })
          .child(u.icon("arrow-left", 13)).child(tr("nav.containers")))
        .when(Boolean(c.project), (el) => el.child("/").child(c.project)).child("/").child(div().text_color(t.foreground).child(c.service ?? c.Names)))
      .child(h_flex().gap(12).items_center()
        .child(stateIcon(t, this.containerState(c)))
        .child(v_flex().min_w(0).gap(2)
          .child(div().text_size(16).font_bold().child(c.Names))
          .child(div().truncate().text_size(12).text_color(t.dim).child(`${c.Image} · ${c.ID.slice(0, 12)} · ${c.Status}${health ? ` · ${health}` : ""}`)))
        .child(div().flex_1())
        .when(ports.length > 0, (el) => el.child(u.btn("d-open", `localhost:${ports[0]}`, () => this.openPort(ports[0]))))
        .child(h_flex().gap(2).p(2).rounded(8).bg(`${t.foreground}0d`).children(this.containerActions(t, u, c))))
      .child(h_flex().border_b(1).border_color(`${t.foreground}14`).child(tab("logs", tr("detail.logs"))).child(tab("inspect", tr("detail.inspect"))).child(tab("env", tr("detail.env"))).child(tab("top", tr("detail.processes"))))
      .child(h_flex().flex_1().min_h(0).gap(12).items_start()
        .child(v_flex().flex_1().min_w(0).h_full().child(body()))
        .child(v_flex().id("d-side").w(250).flex_none().h_full().gap(10).overflow_y_scrollbar()
          .child(side(tr("detail.resources"), [kv("CPU", c.stats?.CPUPerc ?? "–"), kv(tr("col.memory"), c.stats?.MemUsage ?? "–"), kv(tr("col.network"), c.stats?.NetIO ?? "–"), kv(tr("detail.processes"), c.stats?.PIDs ?? "–")]))
          .when(ports.length > 0, (el) => el.child(side(tr("col.ports"), hostPorts(c.Ports).map((p) => h_flex().id(`dp-${p}`).cursor_pointer().on_click(() => this.openPort(p)).child(kv(`localhost:${p}`, tr("detail.open"), t.accent))))))
          .when(mounts.length > 0, (el) => el.child(side(tr("detail.mounts"), mounts.map((m) => v_flex()
            .child(div().truncate().font_family(MONO).text_size(11.5).child(`${m.Type === "volume" ? m.Name : m.Source} → ${m.Destination}`))
            .child(u.sub(`${m.Type === "volume" ? tr("col.volume") : tr("detail.bind")} · ${m.RW ? tr("detail.rw") : tr("detail.ro")}`))))))
          .child(side(tr("detail.config"), [kv(tr("col.network"), net?.[0] ?? "–"), kv("IP", net?.[1]?.IPAddress || "–"), kv(tr("detail.restartPolicy"), this.inspect?.HostConfig?.RestartPolicy?.Name || "no"),
            ...(health ? [kv(tr("detail.health"), health, health === "healthy" ? t.ansi2 : t.ansi3)] : [])]))));
  }

  /** @param {Theme} t @param {UI} u @returns {Element} */
  imagesView(t, u) {
    const imgs = this.data.df?.Images ?? null;
    const q = this.filter.value().trim().toLowerCase();
    const shown = (imgs ?? []).filter((i) => !q || `${i.Repository}:${i.Tag}`.toLowerCase().includes(q));
    const unused = (imgs ?? []).filter((i) => i.Containers === "0").length;
    /** @param {Image} i */
    const ref = (i) => (i.Repository === "<none>" ? i.ID.replace("sha256:", "").slice(0, 12) : `${i.Repository}:${i.Tag}`);
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(tr("nav.images")))
        .child(u.sub(imgs ? `${tr("images.count", { n: imgs.length })} · ${tr("images.unused", { n: unused })}` : ""))
        .child(u.field("i-filter", this.filter, 180))
        .child(div().flex_1())
        .child(h_flex().h(28).w(220).pl(9).pr(3).gap(6).items_center().rounded(7).bg(t.background).border_1().border_color(`${t.accent}66`).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.pull).flex_1().h_full().text_size(12).font_family(MONO).text_color(t.foreground))
          .child(u.btn("pull-go", "Pull", (_e, cx) => { const v = this.pull.value().trim(); if (v) { this.act(cx, "pull", ["pull", v]); this.pull.set_value(""); } }, "primary", this.busy.has("pull")).h(22)))
        .when(unused > 0, (el) => el.child(u.btn("prune-i", tr("images.prune"), () => this.ask(tr("confirm.pruneI.title"), tr("confirm.pruneI.body", { n: unused }), tr("action.delete"), (cx) => this.act(cx, "prune-i", ["image", "prune", "-af"])), null, this.busy.has("prune-i")))))
      .child(h_flex().h(30).flex_none().px(16).gap(12).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(`${t.foreground}14`)
        .child(div().flex_1().child(tr("col.image"))).child(div().w(120).child(tr("col.tag"))).child(div().w(80).child(tr("col.size"))).child(div().w(110).child(tr("col.created"))).child(div().w(120).flex().justify_end().child(tr("col.actions"))))
      .child(v_flex().id("i-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!imgs, (el) => el.child(div().p(16).child(u.sub(tr("images.loading")))))
        .children(shown.map((i) => {
          const used = i.Containers !== "0", r = ref(i), k = (/** @type {string} */ a) => `${a}-${i.ID}`;
          return h_flex().id(`img-${i.ID}`).h(40).px(16).gap(12).items_center().border_b(1).border_color(`${t.foreground}0d`).hover((s) => s.bg(`${t.foreground}08`))
            .child(h_flex().flex_1().min_w(0).gap(9).items_center()
              .child(div().w(62).flex_none().flex().justify_center().child(u.chip(used ? tr("images.used", { n: Number(i.Containers) }) : tr("images.free"), used ? t.ansi2 : null)))
              .child(div().truncate().font_family(MONO).child(i.Repository)))
            .child(div().w(120).flex_none().truncate().font_family(MONO).text_size(11.5).child(i.Tag))
            .child(div().w(80).flex_none().font_family(MONO).text_size(11.5).child(i.Size))
            .child(div().w(110).flex_none().text_size(12).text_color(t.dim).child(i.CreatedSince))
            .child(h_flex().w(120).flex_none().justify_end().gap(2)
              .child(u.ib(k("run"), "play", tr("images.run"), () => this.term(["docker", "run", "--rm", "-it", r]), t.ansi2))
              .when(i.Repository !== "<none>", (el) => el.child(u.ib(k("pull"), "download", tr("images.pull"), (_e, cx) => this.act(cx, k("pull"), ["pull", r]), null, this.busy.has(k("pull")))))
              .child(u.ib(k("hist"), "layers", tr("images.layers"), () => this.term(["sh", "-c", `${this.dockerSh()} history --no-trunc --format 'table {{.Size}}\\t{{.CreatedBy}}' ${r} | less -S`])))
              .child(u.ib(k("rm"), "trash-2", tr("action.delete"), () => this.ask(tr("confirm.rmImage.title", { name: r }), used ? tr("confirm.rmImage.used") : tr("confirm.rmImage.body"), tr("action.delete"), (cx) => this.act(cx, k("rm"), ["rmi", r])))));
        })));
  }

  /** @param {Theme} t @param {UI} u @returns {Element} */
  volumesView(t, u) {
    const vols = this.data.df?.Volumes ?? null;
    /** @param {string} name @returns {string[]} the containers mounting it */
    const users = (name) => (this.data.containers ?? []).filter((c) => (c.Mounts ?? "").split(",").includes(name)).map((c) => c.Names);
    const unused = (vols ?? []).filter((v) => v.Links === "0").length;
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(tr("nav.volumes")))
        .child(u.sub(vols ? `${tr("volumes.count", { n: vols.length })} · ${tr("volumes.unused", { n: unused })}` : ""))
        .child(div().flex_1())
        .child(h_flex().h(28).w(200).px(9).items_center().rounded(7).bg(t.background).border_1().border_color(`${t.foreground}1a`).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.newVolume).flex_1().h_full().text_size(12).text_color(t.foreground)))
        .child(u.btn("vol-new", tr("action.create"), (_e, cx) => { const v = this.newVolume.value().trim(); if (v) { this.act(cx, "vol-new", ["volume", "create", v]); this.newVolume.set_value(""); } }, "primary", this.busy.has("vol-new")))
        .when(unused > 0, (el) => el.child(u.btn("prune-v", tr("action.pruneUnused"), () => this.ask(tr("confirm.pruneV.title"), tr("confirm.pruneV.body", { n: unused }), tr("action.delete"), (cx) => this.act(cx, "prune-v", ["volume", "prune", "-af"])), null, this.busy.has("prune-v")))))
      .child(h_flex().h(30).flex_none().px(16).gap(12).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(`${t.foreground}14`)
        .child(div().flex_1().child(tr("col.volume"))).child(div().w(80).child(tr("col.size"))).child(div().w(240).child(tr("col.usedBy"))).child(div().w(170).flex().justify_end().child(tr("col.actions"))))
      .child(v_flex().id("v-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!vols, (el) => el.child(div().p(16).child(u.sub(tr("volumes.loading")))))
        .children((vols ?? []).map((v) => {
          const by = users(v.Name), k = (/** @type {string} */ a) => `${a}-${v.Name}`;
          return h_flex().id(`vol-${v.Name}`).h(40).px(16).gap(12).items_center().border_b(1).border_color(`${t.foreground}0d`).hover((s) => s.bg(`${t.foreground}08`))
            .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(v.Name))
            .child(div().w(80).flex_none().font_family(MONO).text_size(11.5).child(v.Size))
            .child(div().w(240).flex_none().truncate().text_size(12).text_color(by.length ? t.foreground : t.ansi3).child(by.length ? by.join(", ") : tr("volumes.unusedOne")))
            .child(h_flex().w(170).flex_none().justify_end().gap(2)
              .child(u.ib(k("browse"), "folder-open", tr("volumes.browse"), () => this.term(["docker", "run", "--rm", "-it", "-v", `${v.Name}:/data`, "-w", "/data", "alpine", "sh"])))
              .child(u.ib(k("export"), "download", tr("volumes.export"), (_e, cx) => this.exportVolume(cx, k("export"), v.Name), null, this.busy.has(k("export"))))
              .child(u.ib(k("rm"), "trash-2", tr("action.delete"), () => this.ask(tr("confirm.rmVolume.title", { name: v.Name }), by.length ? tr("confirm.rmVolume.used", { names: by.join(", ") }) : tr("confirm.rmVolume.body"), tr("action.delete"), (cx) => this.act(cx, k("rm"), ["volume", "rm", v.Name])))));
        })));
  }

  /** @param {Theme} t @param {UI} u @returns {Element} */
  networksView(t, u) {
    const nets = this.data.networks ?? null;
    return v_flex().size_full().min_h(0)
      .child(h_flex().h(52).flex_none().px(16).gap(10).items_center()
        .child(div().text_size(14).font_semibold().child(tr("nav.networks")))
        .child(u.sub(nets ? tr("networks.count", { n: nets.length }) : ""))
        .child(div().flex_1())
        .child(h_flex().h(28).w(200).px(9).items_center().rounded(7).bg(t.background).border_1().border_color(`${t.foreground}1a`).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.newNetwork).flex_1().h_full().text_size(12).text_color(t.foreground)))
        .child(u.btn("net-new", tr("action.create"), (_e, cx) => { const v = this.newNetwork.value().trim(); if (v) { this.act(cx, "net-new", ["network", "create", v]); this.newNetwork.set_value(""); } }, "primary", this.busy.has("net-new")))
        .child(u.btn("prune-n", tr("action.pruneUnused"), () => this.ask(tr("confirm.pruneN.title"), tr("confirm.pruneN.body"), tr("action.delete"), (cx) => this.act(cx, "prune-n", ["network", "prune", "-f"])), null, this.busy.has("prune-n"))))
      .child(h_flex().h(30).flex_none().px(16).gap(12).items_center().text_size(11).font_semibold().text_color(t.dim).border_b(1).border_color(`${t.foreground}14`)
        .child(div().flex_1().child(tr("col.network"))).child(div().w(80).child(tr("col.driver"))).child(div().w(130).child(tr("col.subnet"))).child(div().w(260).child(tr("nav.containers"))).child(div().w(60).flex().justify_end().child(tr("col.actions"))))
      .child(v_flex().id("n-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!nets, (el) => el.child(div().p(16).child(u.sub(tr("networks.loading")))))
        .children((nets ?? []).map((n) => {
          const builtin = ["bridge", "host", "none"].includes(n.Name), k = `nrm-${n.Name}`;
          return h_flex().id(`net-${n.ID}`).h(38).px(16).gap(12).items_center().border_b(1).border_color(`${t.foreground}0d`)
            .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(n.Name))
            .child(div().w(80).flex_none().font_family(MONO).text_size(11.5).child(n.Driver))
            .child(div().w(130).flex_none().font_family(MONO).text_size(11.5).child(n.subnet))
            .child(div().w(260).flex_none().truncate().text_size(12).text_color(n.members.length ? t.foreground : t.dim).child(n.members.join(", ") || tr("networks.none")))
            .child(h_flex().w(60).flex_none().justify_end()
              .when(!builtin, (el) => el.child(u.ib(k, "trash-2", tr("action.delete"), () => this.ask(tr("confirm.rmNetwork.title", { name: n.Name }), n.members.length ? tr("confirm.rmNetwork.used") : tr("confirm.rmNetwork.body"), tr("action.delete"), (cx) => this.act(cx, k, ["network", "rm", n.Name]))))));
        })));
  }

  /** @param {Theme} t @param {UI} u @returns {Element} */
  systemView(t, u) {
    const info = this.data.info ?? /** @type {Info} */ ({}), desktop = this.local() && this.kind() === "desktop", orb = this.local() && this.kind() === "orbstack";
    /** @param {string} title @param {Element[]} extra header buttons @param {Element[]} rows */
    const card = (title, extra, rows) => v_flex().flex_1().min_w(0).min_h(0).gap(8).px(14).py(12).rounded(10).bg(`${t.foreground}08`).border_1().border_color(`${t.foreground}14`)
      .child(h_flex().gap(8).items_center().child(div().text_size(13).font_bold().child(title)).child(div().flex_1()).children(extra)).children(rows);
    /** @type {Record<string, string>} docker system df's types */
    const NAMES = { Images: tr("nav.images"), Containers: tr("nav.containers"), "Local Volumes": tr("nav.volumes"), "Build Cache": tr("system.buildCache") };
    /** @type {Record<string, string[]>} */
    const PRUNE = { Images: ["image", "prune", "-af"], Containers: ["container", "prune", "-f"], "Local Volumes": ["volume", "prune", "-af"], "Build Cache": ["builder", "prune", "-af"] };
    const disk = (this.data.disk ?? []).map((d) => h_flex().gap(10).items_center().text_size(12)
      .child(div().w(110).flex_none().child(NAMES[d.Type] ?? d.Type))
      .child(div().flex_1().font_family(MONO).text_size(11.5).child(d.Size))
      .child(div().w(140).flex_none().truncate().text_size(11.5).text_color(t.dim).child(tr("system.reclaimable", { size: d.Reclaimable.split(" ")[0] })))
      .child(u.btn(`prune-${d.Type}`, tr("action.clean"), () => this.ask(tr("confirm.clean.title", { name: NAMES[d.Type] }), d.Type === "Local Volumes" ? tr("confirm.clean.volumes") : tr("confirm.clean.body"), tr("action.clean"), (cx) => this.act(cx, `prune-${d.Type}`, PRUNE[d.Type])), null, this.busy.has(`prune-${d.Type}`)).h(24)));
    const engine = [
      h_flex().gap(6).flex_wrap().children((this.data.contexts ?? []).map((c) => div().id(`ctx-${c.Name}`).h(26).px(9).flex().items_center().rounded(6).cursor_pointer().font_family(MONO).text_size(11.5)
        .bg(c.Current ? `${t.accent}26` : `${t.foreground}0d`).text_color(c.Current ? t.foreground : t.muted).tooltip(c.DockerEndpoint)
        .on_click((_e, cx) => { if (!c.Current) this.act(cx, `ctx-${c.Name}`, ["context", "use", c.Name], (_r, cx) => this.refresh(cx)); }).child(c.Name))),
      u.sub(`${info.OperatingSystem ?? ""} · ${info.NCPU ?? "?"} CPU · ${info.MemTotal ? tr("system.gb", { size: dec((info.MemTotal / 1073741824).toFixed(1)) }) : "?"} · ${info.Name ?? ""}`),
      div().mt(4).child(u.head(tr("system.disk"))), ...disk,
    ];
    const engineActions = desktop
      ? [u.btn("eng-restart", tr("action.restart"), (_e, cx) => this.act(cx, "eng-restart", ["desktop", "restart"], (_r, cx) => this.refresh(cx)), null, this.busy.has("eng-restart")),
        u.btn("eng-stop", tr("action.stop"), () => this.ask(tr("confirm.desktopStop.title"), tr("confirm.desktopStop.body"), tr("action.stop"), (cx) => this.act(cx, "eng-stop", ["desktop", "stop"], (_r, cx) => this.refresh(cx)), "danger", "square"))]
      : orb ? [u.btn("eng-restart", tr("action.restart"), (_e, cx) => this.act(cx, "eng-restart", ["restart", "docker"], (_r, cx) => this.refresh(cx), "orb"), null, this.busy.has("eng-restart")),
        u.btn("eng-stop", tr("action.stop"), () => this.ask(tr("confirm.orbStop.title"), tr("confirm.orbStop.body"), tr("action.stop"), (cx) => this.act(cx, "eng-stop", ["stop"], (_r, cx) => this.refresh(cx), "orb"), "danger", "square"))]
      : [u.btn("eng-restart", tr("action.restart"), () => this.term(["sudo", "systemctl", "restart", "docker"]))];
    const builds = this.data.builds;
    const models = this.data.models;
    const hub = this.data.hub;
    return v_flex().size_full().min_h(0).px(16).pb(14).gap(12)
      .child(h_flex().h(52).flex_none().gap(10).items_center().child(div().text_size(14).font_semibold().child(tr("nav.system"))).child(u.sub(this.kind() === "engine" ? this.runtimeLabel() : tr("system.runtime", { runtime: this.runtimeLabel(), engine: info.ServerVersion ?? "" }))).child(div().flex_1())
        .child(u.btn("prune-all", tr("system.pruneAll"), () => this.ask(tr("confirm.pruneAll.title"), tr("confirm.pruneAll.body"), tr("action.clean"), (cx) => this.act(cx, "prune-all", ["system", "prune", "-af"])), null, this.busy.has("prune-all"))))
      .child(h_flex().flex_1().min_h(0).gap(12).items_start()
        .child(card(tr("system.engine"), engineActions, engine))
        .child(card("Builds", [], builds === null ? [u.sub(tr("system.buildx"))] : (builds ?? []).map((b) => h_flex().gap(10).items_center().h(28).text_size(12)
          .child(stateIcon(t, b.status === "Completed" ? "success" : b.status === "Error" ? "failed" : b.status === "Running" ? "working" : "stopped"))
          .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(b.name || b.ref?.split("/").pop()))
          .child(div().text_color(t.dim).child(b.status === "Completed" ? tr("system.buildDone") : b.status === "Error" ? tr("system.buildFailed") : (b.status ?? "").toLowerCase()))
          .child(u.ib(`b-${b.ref}`, "scroll-text", tr("system.buildLogs"), () => this.term(["sh", "-c", `${this.dockerSh()} buildx history logs ${b.ref?.split("/").pop()} | less -R`])))))))
      .child(h_flex().flex_1().min_h(0).gap(12).items_start()
        .child(card(tr("system.models"), desktop && this.data.modelsNote && /not running/i.test(this.data.modelsNote) ? [u.btn("models-on", tr("system.enable"), (_e, cx) => this.act(cx, "models-on", ["desktop", "enable", "model-runner"]), "primary", this.busy.has("models-on"))] : [],
          models ? (models.length ? models.map((m) => { const name = m.tags?.[0] ?? m.name ?? m.id; return h_flex().gap(10).items_center().h(30).text_size(12)
            .child(div().flex_1().min_w(0).truncate().font_family(MONO).child(name)).child(div().text_color(t.dim).child(m.config?.parameters ?? m.config?.size ?? ""))
            .child(u.btn(`m-${name}`, tr("system.chat"), () => this.term(["docker", "model", "run", name])).h(24)); }) : [u.sub(tr("system.noModels"))])
            : [u.sub(/not running/i.test(this.data.modelsNote ?? "") ? tr("system.runnerStopped") : this.data.modelsNote ?? tr("system.reading"))]))
        .child(card("Docker Hub", [], [
          h_flex().h(28).px(9).gap(7).items_center().rounded(7).bg(t.background).border_1().border_color(`${t.foreground}1a`).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .child(u.icon("search", 12)).child(Input.new(this.hub).flex_1().h_full().text_size(12).text_color(t.foreground)),
          ...(hub ?? []).slice(0, 6).map((h) => h_flex().gap(8).items_center().h(28).text_size(12)
            .child(div().truncate().font_family(MONO).child(h.Name)).when(h.IsOfficial === "true", (el) => el.child(u.chip(tr("system.official"), t.ansi4 ?? t.accent)))
            .child(div().flex_1()).child(h_flex().gap(4).items_center().text_color(t.dim).child(u.icon("star", 11)).child(String(h.StarCount)))
            .child(u.btn(`hub-${h.Name}`, "Pull", (_e, cx) => this.act(cx, `hub-${h.Name}`, ["pull", h.Name], () => this.say(tr("flash.pulled", { name: h.Name }))), null, this.busy.has(`hub-${h.Name}`)).h(24))),
          ...(hub && !hub.length ? [u.sub(tr("system.noResults"))] : []),
        ])));
  }

  /** @param {Theme} t @param {UI} u @returns {Element} */
  stateView(t, u) {
    const s = this.engine?.state, where = this.machine ? tr("state.where.machine", { name: this.machine }) : tr("state.where.here");
    const mac = this.local() && window()?.platform === "macos";
    /** @type {Record<string, [title: string, body: string, action: StateAction | null, alt?: StateAction]>} */
    const STATES = {
      absent: [tr("state.absent.title"), this.engine?.container ? tr("state.absent.devcontainer") : tr("state.absent.body", { where }),
        this.local() || this.engine?.container ? null : [tr("state.absent.install"), () => this.term(["sh", "-c", "curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker \"$USER\" && echo \"$1\"", "sh", tr("state.absent.done")])]],
      denied: [tr("state.denied.title"), tr("state.denied.body", { where }),
        [tr("state.denied.join"), () => this.term(["sh", "-c", "sudo usermod -aG docker \"$USER\" && echo \"$1\"", "sh", tr("state.denied.joined")])],
        [tr("state.denied.sudo"), () => this.ask(tr("confirm.sudo.title"), tr("confirm.sudo.body"), tr("confirm.sudo.allow"), () => this.allowSudo())]],
      down: [tr(this.kind() === "orbstack" ? "state.down.orbTitle" : "state.down.title"), tr(this.kind() === "orbstack" ? "state.down.orbBody" : "state.down.body", { where }),
        mac && this.kind() === "orbstack" ? [tr("state.down.orbstack"), (_e, cx) => { exec("orb", ["start"], { timeout: 60000 }).catch(() => {}); this.say(tr("flash.orbStarting")); cx.timer.after(8000, (cx) => this.refresh(cx)); }]
        : mac ? [tr("state.down.desktop"), (_e, cx) => { exec("open", ["-a", "Docker"]).catch(() => {}); this.say(tr("flash.desktopStarting")); cx.timer.after(8000, (cx) => this.refresh(cx)); }]
          : this.local() ? null : [tr("state.down.start"), () => this.term(["sudo", "systemctl", "enable", "--now", "docker"])]],
      unreachable: [tr("state.unreachable.title"), tr("state.unreachable.body", { where }), null],
    };
    const [title, body, action, alt] = STATES[s] ?? [tr("state.searching"), "", null];
    return v_flex().size_full().items_center().justify_center().gap(10).px(40)
      .child(div().size(44).rounded(11).bg(`${t.accent}1f`).flex().items_center().justify_center().child(svg(s === "unreachable" ? "state-icons/offline.svg" : I(this.icon())).size(24).text_color(t.accent)))
      .child(div().text_size(15).font_bold().child(title))
      .when(Boolean(body), (el) => el.child(div().max_w(420).text_size(12.5).text_color(t.dim).text_center().child(body)))
      .child(h_flex().gap(8).mt(4)
        .when(Boolean(action), (el) => el.child(u.btn("state-act", action[0], action[1], "primary")))
        .when(Boolean(alt), (el) => el.child(u.btn("state-alt", alt[0], alt[1])))
        .when(Boolean(s), (el) => el.child(u.btn("state-retry", tr("action.checkAgain"), (_e, cx) => { this.engine = null; this.refresh(cx); cx.notify(); }))));
  }

  // The update the rail found for this window's machine (OrbStack or Docker Desktop here, or a Linux engine).
  /** @returns {Update | null} */
  update() { return /** @type {Record<string, Update> | null} */ (shared("containers.update"))?.[this.machine ?? ""] ?? null; }

  /** @param {Theme} t @param {UI} u @returns {Element} */
  updateBar(t, u) {
    const up = this.update(), version = up.latest.replace(/^\d+:/, "").split("-")[0];
    const PKGS = "docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin docker-ce-rootless-extras";
    /** @param {Context} cx */
    const start = (cx) => {
      if (up.kind === "desktop") {
        this.ask(tr("update.confirm.title", { version }), tr("update.confirm.body"), tr("action.update"),
          (cx) => this.act(cx, "update", ["desktop", "update", "--quiet"], () => { setShared("containers.update", { .../** @type {Record<string, Update> | null} */ (shared("containers.update")), [this.machine ?? ""]: undefined }); setShared("containers.recheck", true); this.say(tr("flash.desktopUpdated")); }), "accent", "download");
        return;
      }
      // OrbStack: Homebrew's cask when it was installed that way (--greedy: the cask updates itself otherwise), else its own updater.
      const cmd = up.kind === "orbstack" ? (up.pm === "brew" ? "brew upgrade --cask --greedy orbstack" : "orb update")
        : up.pm === "dnf" ? `sudo dnf upgrade -y ${PKGS}` : `sudo apt-get update && sudo apt-get install -y --only-upgrade ${PKGS}`;
      const go = () => {
        setShared("containers.recheck", Date.now() + 180000); // looked at again once the upgrade has had time to run
        this.term(["sh", "-c", `${cmd} && echo "$1"`, "sh", tr("update.done", { runtime: tr(`runtime.${up.kind}`) })]);
      };
      if (up.kind === "orbstack") this.ask(tr("update.orbConfirm.title", { version }), tr(up.pm === "brew" ? "update.orbConfirm.brew" : "update.orbConfirm.body"), tr("action.update"), go, "accent", "download");
      else go();
    };
    const text = up.kind === "desktop" ? tr("update.desktopAvailable", { version })
      : up.kind === "orbstack" ? tr(up.pm === "brew" ? "update.orbBrew" : "update.orbAvailable", { version })
      : tr("update.available", { version, pm: up.pm });
    return h_flex().h(40).flex_none().px(16).gap(10).items_center().bg(`${t.accent}14`).border_b(1).border_color(`${t.accent}33`)
      .child(stateIcon(t, "info"))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(text))
      .child(u.btn("update", this.busy.has("update") ? tr("update.running") : tr("action.update"), (_e, cx) => start(cx), "primary", this.busy.has("update")));
  }

  /** @returns {Element} */
  render() {
    const t = /** @type {Theme} */ (theme()), u = this.ui(t), close = () => closeOverlay(props().overlay);
    if (!this.filter) return div().size_full().bg(t.popover ?? t.surface);
    const up = this.engine?.state === "up";
    const cs = this.data.containers ?? [];
    /** @type {Partial<Record<Tab, string | number>>} */
    const counts = { containers: `${cs.filter((c) => c.State === "running").length}/${cs.length}`, images: this.data.df?.Images?.length, volumes: this.data.df?.Volumes?.length, networks: this.data.networks?.length };
    /** @type {[label: string, color: Color, icon: StateName]} */
    const pill = up ? [tr("pill.up"), t.ansi2, "success"] : this.engine ? [tr(`pill.${this.engine.state}`), this.engine.state === "absent" ? t.dim : t.ansi3, /** @type {Record<string, StateName>} */ ({ absent: "none", down: "stopped", denied: "failed", unreachable: "offline" })[this.engine.state]] : [tr("pill.searching"), t.dim, "refreshing"];
    if (this.flash && Date.now() - this.flash.at > 6000) this.flash = null;
    const main = !up ? this.stateView(t, u) : this.detail ? this.detailView(t, u)
      : { containers: () => this.containersView(t, u), images: () => this.imagesView(t, u), volumes: () => this.volumesView(t, u), networks: () => this.networksView(t, u), system: () => this.systemView(t, u) }[this.tab]();
    const running = cs.filter((c) => c.State === "running");
    const cpu = running.reduce((n, c) => n + (parseFloat(c.stats?.CPUPerc) || 0), 0);
    // Esc closes it (a confirmation first), whichever element has the keyboard.
    return v_flex().id("containers").size_full().min_h(0).relative().bg(t.popover ?? t.surface).text_color(t.foreground).text_size(13)
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.confirm) { this.confirm = null; cx.notify(); } else close();
        cx.stop_propagation();
      })
      .child(h_flex().id("containers-head").h(52).flex_none().pl(16).pr(14).gap(12).items_center().border_b(1).border_color(`${t.foreground}14`)
        .child(div().size(30).flex_none().rounded(8).bg(`${t.accent}26`).flex().items_center().justify_center().child(svg(I(this.icon())).size(17).text_color(t.accent)))
        .child(div().text_size(16).font_semibold().child(tr("head.title")))
        .child(h_flex().h(24).px(8).gap(6).items_center().rounded(12).bg(`${t.foreground}0d`).text_size(12).child(this.machine ?? (window()?.platform === "macos" ? "mac" : tr("state.where.here")))
          .child(div().text_color(t.dim).child(this.viaHost ? tr("head.viaHost", { name: this.viaHost }) : this.machine ? tr("head.remote") : tr("head.local"))))
        .when(up && this.engine.mode !== "plain", (el) => el.child(u.chip(this.engine.mode === "sudo" ? "via sudo" : "rootless", t.ansi3)))
        .child(h_flex().h(22).px(8).gap(6).items_center().rounded(11).bg(`${pill[1]}1f`).text_color(pill[1]).text_size(11.5).font_semibold().child(svg(`state-icons/${pill[2] ?? "none"}.svg`).size(12).flex_none()).child(pill[0]))
        .when(Boolean(this.engine?.runtime), (el) => el.child(u.sub(this.runtimeLabel())))
        .child(div().flex_1())
        .child(u.ib("refresh", "refresh", tr("head.refresh"), (_e, cx) => this.refresh(cx), null, this.loading).on_mouse_down("left", (_e, cx) => cx.stop_propagation()))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(`${t.foreground}24`).cursor_pointer().font_family(MONO).text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip(tr("head.close")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .when(Boolean(this.update()), (el) => el.child(this.updateBar(t, u)))
      .child(h_flex().flex_1().min_h(0)
        .child(v_flex().w(190).flex_none().h_full().px(8).py(12).gap(2).border_r(1).border_color(`${t.foreground}14`)
          .children(NAV.map(([id, icon]) => {
            const on = this.tab === id && up;
            return h_flex().id(`nav-${id}`).h(34).px(10).gap(10).items_center().rounded(8).cursor_pointer()
              .bg(on ? `${t.accent}1f` : "#00000000").text_color(on ? t.foreground : up ? t.muted : t.dim).when(on, (el) => el.font_semibold())
              .hover((s) => s.bg(on ? `${t.accent}1f` : `${t.foreground}0a`)).on_click((_e, cx) => { if (up) this.go(id, cx); })
              .child(u.icon(icon, 16, on ? t.accent : null)).child(div().flex_1().child(tr(`nav.${id}`)))
              .when(up && counts[id] !== undefined, (el) => el.child(div().font_family(MONO).text_size(11).text_color(t.dim).child(String(counts[id]))));
          })))
        .child(div().flex_1().min_w(0).h_full().child(main)))
      .child(h_flex().h(34).flex_none().px(16).gap(16).items_center().border_t(1).border_color(`${t.foreground}14`).text_size(11.5).text_color(t.dim)
        .when(up && cs.length > 0, (el) => el.child(h_flex().gap(6).items_center().child(stateIcon(t, "success", 10)).child(tr("footer.live")))
          .child(`${tr("containers.count", { n: cs.length })} · ${tr("containers.running", { count: running.length })}`).child(div().font_family(MONO).child(`CPU ${dec(cpu.toFixed(1))} %`)))
        .child(div().flex_1())
        .when(Boolean(this.flash), (el) => el.child(div().truncate().text_color(this.flash.error ? t.ansi1 : t.ansi2).child(this.flash.text)))
        .when(!this.flash, (el) => el.child(tr("footer.hint"))))
      .when(Boolean(this.confirm), (el) => el.child(div().id("confirm-veil").absolute().top(0).left(0).size_full().bg("#00000080").flex().items_center().justify_center()
        .on_click((_e, cx) => { this.confirm = null; cx.notify(); })
        .child(v_flex().id("confirm").w(400).gap(10).p(16).rounded(12).bg(t.popover ?? t.surface).border_1().border_color(t.border).shadow_lg()
          .on_click((_e, cx) => cx.stop_propagation())
          .child(h_flex().gap(10).items_center()
            .child(div().size(30).flex_none().rounded(8).bg(`${this.confirm.tone === "danger" ? t.ansi1 : t.accent}1f`).flex().items_center().justify_center().child(svg(I(this.confirm.icon)).size(15).text_color(this.confirm.tone === "danger" ? t.ansi1 : t.accent)))
            .child(div().flex_1().text_size(14).font_bold().child(this.confirm.title)))
          .child(div().text_size(12.5).text_color(t.dim).child(this.confirm.body))
          .child(h_flex().gap(8).justify_end().mt(4)
            .child(u.btn("confirm-no", tr("action.cancel"), (_e, cx) => { this.confirm = null; cx.notify(); }))
            .child(u.btn("confirm-yes", this.confirm.action, (_e, cx) => { const c = this.confirm; this.confirm = null; c.run(cx); }, this.confirm.tone === "danger" ? "danger" : "primary"))))));
  }
}
