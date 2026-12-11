import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared, exec, readTextFile, focused, panes, spaces, theme, home, run, checking, layout, window, props } from "herdr";

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = seeThroughOpacity() ?? shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

function seeThroughOpacity() {
  const s = shared("backgrounds.seeThrough");
  if (!s || typeof s !== "object" || s.layout !== shared("layout")) return null;
  const root = layout();
  if (!root || typeof root.background !== "object" || typeof root.background?.image !== "string") return null;
  const o = Number(s.opacity);
  return Number.isFinite(o) && o < 1 ? Math.max(0, o) : null;
}


// Two cards, machine stats first and Claude quotas second. Side by side when the block is
// wide enough, stacked otherwise; the block resizes itself to the height of the layout it needs.
const cap = (x) => x[0].toUpperCase() + x.slice(1);
const BLOCK = "stats-row", CARD_H = 84, GAP = 12, CARD_MIN_W = 230;

// Prints "<cpu%> <mem%> <disk%>" for the machine it runs on (macOS or Linux).
const SCRIPT = `
if [ "$(uname -s)" = Darwin ]; then
  cpu=$(top -l 2 -s 1 -n 0 | awk '/CPU usage/ {u=$3+$5} END {printf "%d", u}')
  total=$(sysctl -n hw.memsize)
  mem=$(vm_stat | awk -v total="$total" '/page size of/ {ps=$8} /Pages active/ {a=$3} /Pages wired/ {w=$4} /occupied by compressor/ {c=$5} END {printf "%d", (a+w+c)*ps*100/total}')
  disk=$(df -k /System/Volumes/Data | awk 'NR==2 {print $5+0}')
else
  read -r _ u1 n1 s1 i1 rest < /proc/stat; sleep 1; read -r _ u2 n2 s2 i2 rest < /proc/stat
  busy=$(( (u2+n2+s2)-(u1+n1+s1) )); idle=$(( i2-i1 )); cpu=$(( 100*busy/(busy+idle+1) ))
  mem=$(awk '/MemTotal/ {t=$2} /MemAvailable/ {a=$2} END {printf "%d", (t-a)*100/t}' /proc/meminfo)
  disk=$(df -k / | awk 'NR==2 {print $5+0}')
fi
echo "$cpu $mem $disk"
`;

// The same three numbers on Windows, for This computer (remote machines run SCRIPT).
const WINDOWS = `$c = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
$o = Get-CimInstance Win32_OperatingSystem
$d = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$env:SystemDrive'"
"{0} {1} {2}" -f [int]$c, [int](100 * (1 - $o.FreePhysicalMemory / $o.TotalVisibleMemorySize)), [int](100 * (1 - $d.FreeSpace / $d.Size))`;

const isClaude = (pane) => Boolean(pane && (pane.app === "claude-code" || pane.program?.key === "claude"));
function focusedTerminal() {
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
const activeMachine = () => spaces().find((s) => s.active)?.machine ?? null;

export default class StatsPanel extends View {
  init(_props, cx) {
    this.stats = null; this.machine = undefined;
    this.info = null; this.for = undefined;
    this.width = null; this.stacked = undefined;
    if (checking()) return;
    this.refreshStats(cx); this.readInfo(cx);
    cx.timer.every(4000, (cx) => { this.refreshStats(cx); this.readInfo(cx); });
  }

  refreshStats(cx) {
    const machine = activeMachine();
    cx.spawn(async (cx) => {
      try {
        const r = !machine && window()?.platform === "windows"
          ? await exec("powershell", ["-NoProfile", "-Command", WINDOWS])
          : await exec("sh", ["-c", SCRIPT], { on: machine });
        const [cpu, mem, disk] = r.stdout.trim().split(/\s+/).map(Number);
        if (r.code === 0 && [cpu, mem, disk].every(Number.isFinite)) { this.stats = { cpu, mem, disk }; cx.notify(); }
      } catch {}
    });
  }

  // What the session-bar Claude Code plugin writes: one JSON file per terminal.
  readInfo(cx) {
    const { pane, terminal } = focusedTerminal();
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
      if (focusedTerminal().terminal !== terminal) return;
      this.info = info; cx.notify();
    });
  }

  measured(width, cx) {
    if (props()?.machine) return;
    const w = Math.floor(width);
    if (w === this.width) return;
    this.width = w;
    const stacked = w < 2 * CARD_MIN_W + GAP;
    if (stacked !== this.stacked) {
      this.stacked = stacked;
      run("layout.resize", { id: BLOCK, px: stacked ? 2 * CARD_H + GAP : CARD_H });
    }
    cx.notify();
  }

  render(cx) {
    const t = theme();
    const machine = activeMachine();
    if (machine !== this.machine) { this.machine = machine; this.stats = null; this.refreshStats(cx); }
    const { terminal } = focusedTerminal();
    if (terminal !== this.for) { this.for = terminal; this.info = null; this.readInfo(cx); }

    // props.machine (redesign): only this machine, as the mockup's "Cette machine" card.
    if (props()?.machine) {
      const s = this.stats;
      const level = (v, base) => (v >= 95 ? t.ansi1 : v >= 80 ? t.ansi3 : base);
      const stat = (label, v, base) => v_flex().flex_1().min_w(0)
        .child(div().font_family("JetBrainsMono Nerd Font").text_size(15).font_bold().text_color(t.foreground).child(`${v}%`))
        .child(div().text_size(11).text_color(t.dim).child(label))
        .child(div().mt(5).w_full().h(3).rounded(2).bg(t.foreground + "14")
          .child(div().h(3).rounded(2).bg(level(v, base)).w(`${Math.max(2, Math.min(v, 100))}%`)));
      const local = !machine;
      const fit = (h) => { const px = Math.ceil(h) + 2; if (checking() || px === this.fittedPx) return; this.fittedPx = px; run("layout.resize", { id: BLOCK, px }); };
      return v_flex().id("stats-panel").size_full().rounded(14).border_1().border_color(t.border).bg(islandFill(t.chrome)).text_color(t.foreground)
        .child(v_flex().id("stats-content").flex_none().p(12).gap(9).on_size_change((size) => fit(size.height))
          .child(h_flex().items_center().gap(8)
            .child(div().flex_1().text_size(13).font_bold().text_color(t.foreground).child(local ? "Cette machine" : "Machine distante"))
            .child(div().px(7).py(2).rounded_full().bg(t.foreground + "0d").text_size(11).text_color(t.muted)
              .child(machine ?? (window()?.platform === "macos" ? "mac" : window()?.platform === "windows" ? "pc" : "local"))))
          .child(s ? h_flex().gap(8).child(stat("CPU", s.cpu, t.ansi10)).child(stat("RAM", s.mem, t.accent)).child(stat("Disque", s.disk, t.done))
            : div().text_size(11.5).text_color(t.dim).child("Lecture…")));
    }
    const stacked = this.stacked === true;
    const color = (v, base) => (v >= 95 ? t.ansi1 : v >= 80 ? t.ansi3 : base);
    const cell = (label, v, base) =>
      v_flex().flex_1().min_w(0).gap(5)
        .child(h_flex().items_center().justify_between()
          .child(div().text_size(11).text_color(t.dim).child(label))
          .child(div().text_size(12).font_medium().text_color(t.foreground).child(`${v}%`)))
        .child(div().w_full().h(4).rounded(2).bg(t.raised)
          .child(div().h(4).rounded(2).bg(color(v, base)).w(`${Math.max(2, Math.min(v, 100))}%`)));
    const card = (title, body) =>
      v_flex().h(CARD_H).min_w(0).when(stacked, (el) => el.w_full()).when(!stacked, (el) => el.flex_1())
        .rounded(14).border_1().border_color(t.border).overflow_hidden().bg(islandFill(t.chrome)).px(14).py(10).gap(8).justify_center().text_color(t.foreground)
        .child(div().text_size(13).font_bold().text_color(t.foreground).truncate().child(title))
        .child(body);

    const s = this.stats;
    const machineCard = card(cap(machine ?? "this computer"),
      s ? h_flex().gap(16).child(cell("CPU", s.cpu, t.ansi6)).child(cell("RAM", s.mem, t.ansi5)).child(cell("DISK", s.disk, t.ansi2))
        : div().text_size(11.5).text_color(t.dim).child("Reading…"));

    const i = this.info;
    const base = { ctx: t.ansi6, "5h": t.ansi5, "7d": t.ansi2 };
    const title = i ? [modelName(i.model), i.effort, windowLabel(i.window)].filter(Boolean).join(" · ") : "no claude session";
    const claudeCard = card(`Claude · ${title}`,
      i?.meters?.length
        ? h_flex().gap(16).children(i.meters.map((m) => cell(m.label, m.percent, base[m.label] ?? t.accent)))
        : div().text_size(11.5).text_color(t.dim).child(i ? "No usage yet" : "Focus a Claude Code pane"));

    const root = stacked ? v_flex() : h_flex();
    return root.id("stats-panel").size_full().gap(GAP)
      .on_size_change((size, cx) => this.measured(size.width, cx))
      .child(machineCard).child(claudeCard);
  }
}
