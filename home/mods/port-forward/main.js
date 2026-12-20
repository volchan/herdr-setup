import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared, exec, home, theme, checking, run, window, layout, knownAgents } from "herdr";
import { dragPress, dragOver } from "./drag.js";
import { t, loadStrings } from "./i18n.js";

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};



// Forwards the TCP ports that user processes listen on, on each connected remote machine,
// to 127.0.0.1 over one persistent ssh master per machine, and opens the ones in AUTO_OPEN
// in the browser when they first appear (Plannotator's review server). Also opens here the URLs
// remote programs queue in ~/.local/state/herdr/open-urls (Claude Code artifacts, see TAKE_URLS).
const AUTO_OPEN = new Set([19432]);
const BLOCK = "ports", PAD_Y = 10;
// Coding agents' own servers (IDE bridges, local MCP) aren't the person's: every agent Herdr knows, by command and process name.
const IGNORED_PROCESSES = new Set(["claude"]);
const OPTS = "-o BatchMode=yes -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=3";
const dir = () => `${home()}/.local/state/herdr-ports`;
const sockOf = (name) => `${dir()}/${name.replace(/[^\w-]/g, "_")}.sock`;

// Windows (Git Bash's sh) has no ss: netstat's listening ports of processes started in Herdr
// terminals (under herdr-core), printed as ss rows.
const LIST_PORTS = `if command -v ss >/dev/null 2>&1; then exec ss -ltnpH 2>/dev/null; fi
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

// `ss -ltnpH` rows: State Recv-Q Send-Q Local Peer Process. Only ports of a visible
// (same-user) process count: that leaves out the machine's own services.
function parsePorts(out) {
  const ports = new Map();
  for (const line of out.split("\n")) {
    const f = line.trim().split(/\s+/);
    const m = f.length >= 5 ? /^(.*):(\d+)$/.exec(f[3]) : null;
    const proc = /\(\("([^"]+)"/.exec(line)?.[1];
    if (!m || !proc || IGNORED_PROCESSES.has(proc)) continue;
    const port = Number(m[2]);
    if (port < 1024 || (/^127\./.test(m[1]) && m[1] !== "127.0.0.1")) continue;
    // An IPv6-only listener is reached at ::1; anything else at 127.0.0.1 (Windows resolves localhost to ::1 first).
    ports.set(port, m[1].startsWith("[") && m[1] !== "[::ffff:127.0.0.1]" ? "[::1]" : "127.0.0.1");
  }
  return ports;
}

// One set for every view of this mod: each view drains the queue, a URL opens once.
const opened = new Set();
const openUrl = (url) => {
  const os = window()?.platform;
  // Not `cmd /c start`: cmd would interpret & | ^ in the URL.
  const [cmd, args] = os === "windows" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : [os === "linux" ? "xdg-open" : "open", [url]];
  exec(cmd, args).catch(() => {});
};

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

export default class PortForward extends View {
  init(_props, cx) {
    this.machines = new Map();
    this.busy = false;
    this.tick = 0;
    if (checking()) return;
    cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    cx.spawn(async () => { for (const a of await knownAgents().catch(() => [])) for (const n of [a.run?.[0], ...(a.match ?? [])]) if (n) IGNORED_PROCESSES.add(n); });
    this.poll(cx);
    cx.timer.every(URL_MS, (cx) => this.poll(cx));
  }

  poll(cx) {
    if (this.busy) return;
    this.busy = true;
    const portsTick = this.tick++ % PORTS_EVERY === 0;
    cx.spawn(async (cx) => {
      try {
        await (this.dirMade ??= exec("mkdir", ["-p", dir()]).catch(() => {}));
        const r = await exec("hc", ["machine", "ls", "--json"]);
        const list = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary && m.state === "connected");
        for (const [name, st] of [...this.machines]) {
          if (list.some((m) => m.name === name)) continue;
          if (st.target) await exec("ssh", ["-S", sockOf(name), "-O", "exit", "--", st.target]).catch(() => {});
          this.machines.delete(name);
        }
        for (const m of list) await this.sync(m, portsTick || !this.machines.has(m.name)).catch(() => {});
      } catch {}
      this.busy = false;
      cx.notify();
    });
  }

  async sync(m, withPorts) {
    const st = this.machines.get(m.name) ?? { up: false, checkedAt: 0, forwarded: new Map(), failed: new Set(), baselined: false };
    st.target = m.target;
    this.machines.set(m.name, st);
    const remote = await exec("sh", ["-c", withPorts ? TAKE_URLS_AND_PORTS : TAKE_URLS], { on: m.name }).catch(() => null);
    const [queued, listed] = (remote?.stdout ?? "").split(SEP);
    for (const url of queued.split(/\r?\n/)) {
      if (QUEUED_URL.test(url) && !opened.has(url)) { opened.add(url); openUrl(url); }
    }
    if (!withPorts) return;
    const sock = sockOf(m.name);
    // /usr/bin/ssh: on Windows a bare "ssh" is Windows' OpenSSH, which has no control master (-M, -S, -O); Git's has.
    const ssh = (...args) => exec("sh", ["-c", '/usr/bin/ssh "$@"', "ssh", "-S", sock, ...args, "--", m.target]);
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
    if (!st.up || remote?.code !== 0 || listed === undefined) return;
    const ports = parsePorts(listed);
    for (const p of [...st.forwarded.keys()]) {
      if (!ports.has(p)) { await ssh("-O", "cancel", "-L", st.forwarded.get(p)); st.forwarded.delete(p); }
    }
    for (const p of [...st.failed]) if (!ports.has(p)) st.failed.delete(p);
    for (const [p, to] of ports) {
      if (st.forwarded.has(p) || st.failed.has(p)) continue;
      const spec = `127.0.0.1:${p}:${to}:${p}`;
      const r = await ssh("-O", "forward", "-L", spec);
      // A failed forward may mean the master died since the last check.
      if (r.code !== 0) { st.failed.add(p); st.checkedAt = 0; continue; }
      st.forwarded.set(p, spec);
      if (st.baselined && AUTO_OPEN.has(p)) openUrl(`http://localhost:${p}`);
    }
    st.baselined = true;
  }

  render(cx) {
    const th = theme();
    const rows = [...this.machines.entries()];
    const mono = "JetBrainsMono Nerd Font";
    const chip = (port) =>
      div().id(`pf-${port}`).px(7).rounded_full().bg(th.ansi10 + "1a").font_family(mono).text_size(11).text_color(th.ansi10)
        .cursor_pointer().hover((s) => s.bg(th.ansi10 + "33")).tooltip(`http://localhost:${port}`).on_click((_e, cx) => cx.open_url(`http://localhost:${port}`)).child(`:${port}`);
    const total = rows.reduce((n, [, st]) => n + st.forwarded.size, 0);
    const shown = rows.filter(([, st]) => st.forwarded.size > 0 || !st.up);
    const content = v_flex().id("pf-content").flex_none().gap(7).on_size_change((size, cx) => this.fit(size.height, cx))
      .child(h_flex().items_center().gap(8).cursor_grab().on_mouse_down("left", (e) => dragPress(BLOCK, t("header.title"), e))
        .child(div().flex_1().text_size(13).font_bold().text_color(th.foreground).child(t("header.title")))
        .child(div().px(7).rounded_full().bg(th.foreground + "0d").text_size(11).text_color(th.muted).child(t("header.forwarded", { n: total }))))
      .children(rows.length === 0
        ? [div().text_size(11.5).text_color(th.dim).child(t("empty.noMachine"))]
        : shown.length === 0 ? [div().text_size(11.5).text_color(th.dim).child(t("empty.noPort"))]
        : shown.map(([name, st]) =>
            h_flex().gap(6).items_center().flex_wrap()
              .child(div().w(84).flex_none().truncate().font_family(mono).text_size(11.5).text_color(st.up ? th.dim : th.ansi1).tooltip(st.up ? name : t("machine.tunnelDown", { name })).child(st.up ? name : `${name} ✕`))
              .children([...st.forwarded.keys()].sort((a, b) => a - b).map(chip))));
    return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(th.chrome)).px(12).py(PAD_Y).justify_center().text_color(th.foreground).on_mouse_move((e) => dragOver(BLOCK, e))
      .child(content);
  }

  fit(contentHeight, cx) {
    const px = Math.ceil(contentHeight) + 2 * PAD_Y + 2;
    if (checking() || px === this.fittedPx) return;
    this.fittedPx = px;
    slideBlock(this, cx, BLOCK, px);
  }
}
