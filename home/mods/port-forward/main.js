import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared, setShared, exec, home, theme, checking, run, layout, knownAgents, spaces } from "herdr";
import { dragPress, dragOver } from "./drag.js";
import { t, loadStrings } from "./i18n.js";
import { machineList, sockOf } from "./ssh.js";
import { openLink } from "./open-url.js";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("gpui-kit").Task} Task */
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("herdr").ExecResult} ExecResult */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {{ name: string, target: string, state: string, temporary?: boolean }} Machine a row of `hc machine ls --json` */
/** @typedef {{ kind?: string, folder?: string | null, machine?: string | null }} Where where a link comes from (bin/herdr-open-url) */
/** @typedef {{ url: string, kind: string, folder: string | null }} QueuedUrl a line of the remote open-urls queue */
/** @typedef {{ to: string, proc: string }} Listener where a listening port is reached on its machine, and its process name */

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
/** @param {Color} c @returns {Color} */
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return `${c}${Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0")}`;
};



// Forwards the TCP ports that user processes listen on, on each connected remote machine,
// to 127.0.0.1 over one persistent ssh master per machine, and opens Plannotator's review servers (found by their
// process name, each on a free port) in the browser when they first appear. Also opens here the URLs
// remote programs queue in ~/.local/state/herdr/open-urls (Claude Code artifacts, see TAKE_URLS). Every page opens
// through bin/herdr-open-url, in the browser chosen for its kind and the folder it comes from on that machine.
const PLANNOTATOR = "plannotator";
/** @typedef {{ spec: string, local: number }} Forward an ssh -L spec and the port it opens here */
/** @typedef {{ forwarded: Map<number, Forward>, failed: Set<number> }} Forwards a machine's forwards, by remote port */
/** @typedef {Record<string, Record<string, number>>} ForwardedMap shared("ports.forwarded"): machine -> remote port -> local port */
/**
 * A connected machine's tunnel: its master's state, forwards, and the last Plannotator line from its queue.
 * @typedef {Forwards & { up: boolean, checkedAt: number, baselined: boolean, target?: string, listFailed?: boolean,
 *   plannotator?: { folder: string | null, at: number } }} MachineState
 */
// A Plannotator review whose port is taken here moves to P+1..P+MOVES, then to RANDOM picks in 20000-29999: Windows
// reserves whole ranges of the dynamic ports (49152-65535) for Hyper-V and WSL, where Plannotator's free port often lands.
const MOVES = 8, RANDOM = 8;

/**
 * The local ports to try for a remote port, in order: its own number; for a Plannotator review also the next MOVES,
 * then RANDOM picks below the dynamic range.
 * @param {number} p
 * @param {boolean} plan
 * @param {() => number} [rnd]
 * @returns {number[]}
 */
function localPorts(p, plan, rnd = Math.random) {
  if (!plan) return [p];
  return [...Array.from({ length: MOVES + 1 }, (_, i) => p + i), ...Array.from({ length: RANDOM }, () => 20000 + Math.floor(rnd() * 10000))];
}
const BLOCK = "ports", PAD_Y = 10;
// Coding agents' own servers (IDE bridges, local MCP) aren't the person's: every agent Herdr knows, by command and process name.
// ssh listeners are forwards (this mod's own on a machine running Herdr) and devpod-cli's are its ssh proxy: forwarding them chains tunnels.
/** @type {Set<string>} */
const IGNORED_PROCESSES = new Set(["claude", "ssh", "devpod-cli"]);
const OPTS = "-o BatchMode=yes -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=3";
const dir = () => `${home()}/.local/state/herdr-ports`;

// Listening TCP ports of processes started in Herdr terminals (under herdr-core; on Linux and macOS also those that left
// that tree, like Plannotator's detached server or a background agent's, found by their HC_TERMINAL_ID), as `ss -ltnpH` rows: the machine's
// own services and apps stay out. Linux: ss, else netstat (net-tools, BusyBox); macOS: lsof; Windows (Git Bash's sh):
// PowerShell and netstat. Exit 3: nothing here can list them.
const LIST_PORTS = `u=$(uname -s 2>/dev/null)
rows() { awk '{ a = $1; k = split(a, x, ":"); if (k > 2 && a !~ /^[[]/) a = "[" substr(a, 1, length(a) - length(x[k]) - 1) "]:" x[k]; printf "LISTEN 0 0 %s 0.0.0.0:* users:((\\"%s\\",pid=%s,fd=0))\\n", a, $2, $3 }'; }
procs() { ps -axo pid=,ppid=,comm= 2>/dev/null || ps -o pid,ppid,comm 2>/dev/null; [ "$u" = Linux ] && grep -ls HC_TERMINAL_ID= /proc/[0-9]*/environ | sed 's|^/proc/\\([0-9]*\\)/.*|term \\1|'
  [ "$u" = Darwin ] && ps -wwEax -o pid=,command= 2>/dev/null | awk '/ HC_TERMINAL_ID=/ { print "term", $1 }'; echo ---; }
herdr() { awk '
  $0 == "---" { ps = 1; for (n = 1; n;) { n = 0; for (k in up) if (!(k in mine) && (up[k] in mine)) { mine[k] = 1; n = 1 } } next }
  !ps && $1 == "term" { mine[$2] = 1; next }
  !ps { up[$1] = $2; c = $0; sub(/^ *[0-9]+ +[0-9]+ +/, "", c); if (c ~ /herdr-core$/) mine[$1] = 1; next }
  { s = $0; while (match(s, /pid=[0-9]+/)) { p = substr(s, RSTART + 4, RLENGTH - 4); if (p in mine) { print; next } s = substr(s, RSTART + RLENGTH) } }'; }
if [ "$u" = Linux ]; then
  if command -v ss >/dev/null 2>&1; then l=$(ss -ltnpH 2>/dev/null) || exit 3
  else n=$(netstat -ltnp 2>/dev/null) || exit 3; l=$(printf '%s\\n' "$n" | awk '$6 == "LISTEN" && split($7, p, "/") == 2 { print $4, p[2], p[1] }' | rows); fi
  { procs; printf '%s\\n' "$l"; } | herdr; exit 0
fi
if [ "$u" = Darwin ]; then
  command -v lsof >/dev/null 2>&1 || exit 3
  l=$(lsof +c0 -nP -iTCP -sTCP:LISTEN 2>/dev/null | awk '$10 == "(LISTEN)" { a = $9; if ($5 == "IPv6" && a ~ /^[*]:/) a = "[::]" substr(a, 2); print a, $1, $2 }' | rows)
  { procs; printf '%s\\n' "$l"; } | herdr; exit 0
fi
case "$u" in (MINGW*|MSYS*|CYGWIN*) ;; (*) exit 3 ;; esac
exec powershell.exe -NoProfile -Command - <<'PS'
$ps = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name
$kids = @{}; foreach ($p in $ps) { $kids[[int]$p.ParentProcessId] += @($p) }
$mine = @{}; $todo = [Collections.Queue]::new(); $ps | ? Name -eq 'herdr-core.exe' | % { $todo.Enqueue($_) }
while ($todo.Count) { $p = $todo.Dequeue(); foreach ($k in $kids[[int]$p.ProcessId]) { if (-not $mine.ContainsKey([int]$k.ProcessId)) { $mine[[int]$k.ProcessId] = $k.Name -replace '\\.exe$',''; $todo.Enqueue($k) } } }
netstat -ano -p tcp | % { $f = -split $_; if ($f[3] -eq 'LISTENING' -and $mine.ContainsKey([int]$f[4])) { 'LISTEN 0 0 {0} 0.0.0.0:* users:(("{1}",pid={2},fd=0))' -f $f[1], $mine[[int]$f[4]], $f[4] } }
PS`;

// URLs queued on the machine by programs that should open them here (Claude Code's artifact hook):
// taken atomically so a URL written meanwhile waits for the next poll.
const TAKE_URLS = `f="$HOME/.local/state/herdr/open-urls"; [ -s "$f" ] || exit 0
mv -f "$f" "$f.$$" && cat "$f.$$" && rm -f "$f.$$"`;
// Both in one remote exec on port ticks; subshells because each script exits or execs.
const SEP = "---herdr-ports---";
const TAKE_URLS_AND_PORTS = `(${TAKE_URLS})\necho; echo ${SEP}\n(${LIST_PORTS}\n)`;
// Any process on a remote machine can write the queue: only Claude's own https pages, no shell metacharacters.
const QUEUED_URL = /^https:\/\/(?:claude\.ai|console\.anthropic\.com)\/[\w\-./?=&%#~:+]*$/;
const URL_MS = 5000, PORTS_EVERY = 3, CHECK_MS = 60000;
// A queue line: "url<TAB>kind<TAB>folder" (bin/herdr-open-url), or the URL alone. The folder: absolute, no control
// characters, else none. A plannotator line opens nothing: it says from where the next review server comes (within PLAN_MS).
const KINDS = new Set(["all", "claude", "plannotator", "ports"]), PLAN_MS = 30000;
/** @param {string} line @returns {QueuedUrl} */
function queued(line) {
  const [url = "", kind = "all", folder = ""] = line.split("\t");
  const ok = folder.length < 4096 && !/[\x00-\x1f\x7f]/.test(folder) && (folder.startsWith("/") || /^[a-z]:[\\/]/i.test(folder));
  return { url: url.trim(), kind: KINDS.has(kind) ? kind : "all", folder: ok ? folder : null };
}
// The active space's folder when it lives on that machine (where a clicked port most likely comes from).
/** @param {string | null} machine @returns {string | null} */
const spaceFolder = (machine) => { const s = spaces().find((x) => x.active); return s && (s.machine ?? null) === machine && s.folder ? s.folder : null; };
/** @param {Context} cx @param {string} url @param {Where} where @returns {Promise<void>} */
const open = (cx, url, where) => openLink(url, where, () => cx.open_url(url));

// `ss -ltnpH` rows: State Recv-Q Send-Q Local Peer Process, as port -> { to, proc }. Only ports of a visible
// (same-user) process count: that leaves out the machine's own services.
/**
 * @param {string} out
 * @returns {Map<number, Listener>}
 */
function parsePorts(out) {
  const ports = new Map();
  for (const line of out.split("\n")) {
    const f = line.trim().split(/\s+/);
    const m = f.length >= 5 ? /^(.*):(\d+)$/.exec(f[3]) : null;
    const proc = /\(\("([^"]+)"/.exec(line)?.[1];
    // Claude Code's native build runs as its version number (~/.local/share/claude/versions/2.1.357).
    if (!m || !proc || IGNORED_PROCESSES.has(proc) || /^\d+(\.\d+)+$/.test(proc)) continue;
    const port = Number(m[2]);
    if (port < 1024 || (/^127\./.test(m[1]) && m[1] !== "127.0.0.1")) continue;
    // An IPv6-only listener is reached at ::1; anything else at 127.0.0.1 (Windows resolves localhost to ::1 first).
    ports.set(port, { to: m[1].startsWith("[") && m[1] !== "[::ffff:127.0.0.1]" ? "[::1]" : "127.0.0.1", proc });
  }
  return ports;
}

// One set for every view of this mod: each view drains the queue, a URL opens once.
/** @type {Set<string>} */
const opened = new Set();

/** @typedef {{ id?: string, size?: { px?: number }, children?: LayoutNode[] }} LayoutNode */
/** @param {LayoutNode | null} node @param {string} id @returns {LayoutNode | null} */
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
/** @param {{ slideTask?: Task | null, slid?: boolean }} owner @param {Context} cx @param {string} id @param {number} to px @param {() => void} [done] */
function slideBlock(owner, cx, id, to, done) {
  owner.slideTask?.cancel();
  const from = find(/** @type {LayoutNode | null} */ (layout()), id)?.size?.px ?? to, start = Date.now();
  if (!owner.slid || from === to) { owner.slid = true; run("layout.resize", { id, px: to }); return done?.(); }
  owner.slideTask = cx.timer.every(16, () => {
    const k = Math.min(1, (Date.now() - start) / 220), eased = 1 - Math.pow(1 - k, 3);
    run("layout.resize", { id, px: Math.round(from + (to - from) * eased) });
    if (k < 1) return;
    owner.slideTask.cancel(); owner.slideTask = null; done?.();
  });
}

export default class PortForward extends View {
  /** @param {import("gpui-shell").Props} _props @param {AsyncContext} cx */
  init(_props, cx) {
    /** @type {Map<string, MachineState>} by machine name */
    this.machines = new Map();
    /** @type {boolean} a poll is running */
    this.busy = false;
    /** @type {number} polls so far: every PORTS_EVERY-th lists the ports */
    this.tick = 0;
    /** @type {Promise<unknown> | undefined} the state folder's mkdir, run once */
    this.dirMade = undefined;
    /** @type {number | undefined} the block's last fitted height */
    this.fittedPx = undefined;
    /** @type {Task | null} */
    this.slideTask = null;
    /** @type {boolean} the block was sized once (the first resize is instant) */
    this.slid = false;
    /** @type {string} the last ports.forwarded published, as JSON */
    this.published = "";
    if (checking()) return;
    cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    // `match` (other process names of an agent) is read when present: the host's Program type doesn't declare it.
    cx.spawn(async () => { for (const a of /** @type {{ run?: string[], match?: string[] }[]} */ (await knownAgents().catch(() => /** @type {never[]} */ ([])))) for (const n of [a.run?.[0], ...(a.match ?? [])]) if (n) IGNORED_PROCESSES.add(n); });
    this.poll(cx);
    cx.timer.every(URL_MS, (cx) => this.poll(cx));
  }

  /** @param {AsyncContext} cx @returns {void} */
  poll(cx) {
    if (this.busy) return;
    this.busy = true;
    const portsTick = this.tick++ % PORTS_EVERY === 0;
    cx.spawn(async (cx) => {
      try {
        await (this.dirMade ??= exec("mkdir", ["-p", dir()]).catch(() => {}));
        const list = /** @type {Machine[]} */ (await machineList()).filter((m) => !m.temporary && m.state === "connected");
        for (const [name, st] of [...this.machines]) {
          if (list.some((m) => m.name === name)) continue;
          if (st.target) await exec("sh", ["-c", '/usr/bin/ssh "$@"', "ssh", "-S", sockOf(name), "-O", "exit", "--", st.target]).catch(() => {});
          this.machines.delete(name);
        }
        for (const m of list) await this.sync(m, portsTick || !this.machines.has(m.name), cx).catch(() => {});
      } catch {}
      this.busy = false;
      this.publish();
      cx.notify();
    });
  }

  /** @param {Machine} m @param {boolean} withPorts list the ports too @param {AsyncContext} cx @returns {Promise<void>} */
  async sync(m, withPorts, cx) {
    const fresh = !this.machines.has(m.name);
    /** @type {MachineState} */
    const st = this.machines.get(m.name) ?? { up: false, checkedAt: 0, forwarded: new Map(), failed: new Set(), baselined: false };
    st.target = m.target;
    this.machines.set(m.name, st);
    const remote = await exec("sh", ["-c", withPorts ? TAKE_URLS_AND_PORTS : TAKE_URLS], { on: m.name }).catch(() => /** @type {ExecResult | null} */ (null));
    const [queue, listed] = (remote?.stdout ?? "").split(SEP);
    for (const { url, kind, folder } of (queue ?? "").split(/\r?\n/).map(queued)) {
      if (kind === "plannotator") { st.plannotator = { folder, at: Date.now() }; continue; }
      if (QUEUED_URL.test(url) && !opened.has(url)) { opened.add(url); open(cx, url, { kind, folder, machine: m.name }); }
    }
    if (!withPorts) return;
    const sock = sockOf(m.name);
    // /usr/bin/ssh: on Windows a bare "ssh" is Windows' OpenSSH, which has no control master (-M, -S, -O); Git's has.
    /** @param {...string} args @returns {Promise<ExecResult>} */
    const ssh = (...args) => exec("sh", ["-c", '/usr/bin/ssh "$@"', "ssh", "-S", sock, ...args, "--", m.target]);
    // A master left by an earlier load of this mod still holds forwards this one doesn't know: start it again empty.
    if (fresh) await ssh("-O", "exit").catch(() => {});
    if (!st.up || Date.now() - st.checkedAt >= CHECK_MS) {
      let check = await ssh("-O", "check");
      if (check.code !== 0) {
        st.forwarded.clear(); st.failed.clear();
        // A socket left by a dead master makes ssh fall back to a plain connection that never exits.
        await exec("sh", ["-c", 's=$1 t=$2; shift 2; rm -f "$s"; /usr/bin/ssh -fNM -S "$s" "$@" -- "$t" >/dev/null 2>&1', "sh", sock, m.target, ...OPTS.split(" ").filter(Boolean)]);
        check = await ssh("-O", "check");
      }
      st.up = check.code === 0;
      st.checkedAt = Date.now();
    }
    if (!st.up || !remote) return;
    st.listFailed = remote.code !== 0 || listed === undefined;
    if (st.listFailed) return;
    const ports = parsePorts(listed);
    for (const p of [...st.forwarded.keys()]) {
      if (!ports.has(p)) { await ssh("-O", "cancel", "-L", st.forwarded.get(p).spec); st.forwarded.delete(p); }
    }
    for (const p of [...st.failed]) if (!ports.has(p)) st.failed.delete(p);
    for (const [p, { to, proc }] of ports) {
      // Failed ports are tried again on every listing: the one holding the local port (often another machine) may let go.
      if (st.forwarded.has(p)) continue;
      // A dev server keeps its number here; a Plannotator review moves to a free port (its page uses relative paths).
      let spec = null, local = p;
      for (const q of localPorts(p, proc === PLANNOTATOR)) {
        const s = `127.0.0.1:${q}:${to}:${p}`;
        if ((await ssh("-O", "forward", "-L", s)).code === 0) { spec = s; local = q; break; }
      }
      // A failed forward may mean the master died since the last check.
      if (!spec) { if (!st.failed.has(p)) st.checkedAt = 0; st.failed.add(p); continue; }
      st.failed.delete(p);
      st.forwarded.set(p, { spec, local });
      if (!st.baselined || proc !== PLANNOTATOR) continue;
      const plan = st.plannotator && Date.now() - st.plannotator.at < PLAN_MS ? st.plannotator.folder : null;
      open(cx, `http://localhost:${local}`, { kind: "plannotator", folder: plan, machine: m.name });
    }
    st.baselined = true;
  }

  // { [machine]: { [remote port]: local port } } for the other mods (the reviews popup), published only when it changed.
  /** @returns {void} */
  publish() {
    /** @type {ForwardedMap} */
    const map = Object.fromEntries([...this.machines].map(([name, st]) => [name, Object.fromEntries([...st.forwarded].map(([p, f]) => [p, f.local]))]));
    /** @type {string} */
    const json = JSON.stringify(map);
    if (json === this.published) return;
    this.published = json;
    setShared("ports.forwarded", map);
  }

  /** @param {Context} cx @returns {Element} */
  render(cx) {
    const th = /** @type {Theme} */ (theme());
    const rows = [...this.machines.entries()];
    const mono = "JetBrainsMono Nerd Font";
    /** @type {(name: string, st: Forwards) => (port: number) => Element} */
    const chip = (name, st) => (port) => {
      const local = st.forwarded.get(port).local, url = `http://localhost:${local}`;
      return div().id(`pf-${name}-${port}`).px(7).rounded_full().bg(`${th.ansi10}1a`).font_family(mono).text_size(11).text_color(th.ansi10)
        .cursor_pointer().hover((s) => s.bg(`${th.ansi10}33`)).tooltip(local === port ? url : t("port.moved", { port, machine: name, local }))
        .on_click((_e, cx) => cx.spawn(async (cx) => open(cx, url, { kind: "ports", folder: spaceFolder(name), machine: name })))
        .child(local === port ? `:${port}` : `:${port} → :${local}`);
    };
    const total = rows.reduce((n, [, st]) => n + st.forwarded.size, 0);
    const shown = rows.filter(([, st]) => st.forwarded.size > 0 || st.failed.size > 0 || !st.up || st.listFailed);
    // A port another machine already forwards here can't be forwarded twice: its chip says which one holds it.
    /** @param {string} name @returns {(port: number) => Element} */
    const failedChip = (name) => (port) => {
      const other = rows.find(([n, o]) => n !== name && [...o.forwarded.values()].some((f) => f.local === port))?.[0];
      return h_flex().id(`pf-${name}-${port}-failed`).gap(4).items_center().px(7).rounded_full().bg(`${th.ansi1}1a`).font_family(mono).text_size(11).text_color(th.ansi1)
        .tooltip(other ? t("port.taken", { port, other }) : t("port.busy", { port }))
        .child(svg("state-icons/failed.svg").size(10).flex_none().text_color(th.ansi1)).child(`:${port}`);
    };
    const content = v_flex().id("pf-content").flex_none().gap(7).on_size_change((size, cx) => this.fit(size.height, cx))
      .child(h_flex().items_center().gap(8).cursor_grab().on_mouse_down("left", (e) => dragPress(BLOCK, t("header.title"), e))
        .child(div().flex_1().text_size(13).font_bold().text_color(th.foreground).child(t("header.title")))
        .child(div().px(7).rounded_full().bg(`${th.foreground}0d`).text_size(11).text_color(th.muted).child(t("header.forwarded", { n: total }))))
      .children(rows.length === 0
        ? [div().text_size(11.5).text_color(th.dim).child(t("empty.noMachine"))]
        : shown.length === 0 ? [div().text_size(11.5).text_color(th.dim).child(t("empty.noPort"))]
        : shown.map(([name, st]) =>
            h_flex().gap(6).items_center().flex_wrap()
              .child(h_flex().id(`pf-m-${name}`).w(84).flex_none().gap(4).items_center().font_family(mono).text_size(11.5).text_color(st.up && !st.listFailed ? th.dim : th.ansi1)
                .tooltip(!st.up ? t("machine.tunnelDown", { name }) : st.listFailed ? t("machine.listFailed", { name }) : name)
                .child(div().min_w(0).truncate().child(name))
                .when(!st.up || st.listFailed, (el) => el.child(svg("state-icons/failed.svg").size(11).flex_none().text_color(th.ansi1))))
              .children([...st.forwarded.keys()].sort((a, b) => a - b).map(chip(name, st)))
              .children([...st.failed].sort((a, b) => a - b).map(failedChip(name)))));
    return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(th.chrome)).px(12).py(PAD_Y).justify_center().text_color(th.foreground).on_mouse_move((e) => dragOver(BLOCK, e))
      .child(content);
  }

  /** @param {number} contentHeight @param {Context} cx @returns {void} */
  fit(contentHeight, cx) {
    const px = Math.ceil(contentHeight) + 2 * PAD_Y + 2;
    if (checking() || px === this.fittedPx) return;
    this.fittedPx = px;
    slideBlock(this, cx, BLOCK, px);
  }
}
