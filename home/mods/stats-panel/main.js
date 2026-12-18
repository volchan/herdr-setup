import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared, exec, spaces, theme, run, checking, window, layout } from "herdr";
import { dragPress, dragOver } from "./drag.js";

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

// "Cette machine": CPU, RAM and disk of the active space's machine. The block fits its height.
const BLOCK = "stats-row";

// The same three numbers on Windows: this computer runs it directly, a remote one through Git Bash's sh.
const WINDOWS = `$c = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
$o = Get-CimInstance Win32_OperatingSystem
$d = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$env:SystemDrive'"
"{0} {1} {2}" -f [int]$c, [int](100 * (1 - $o.FreePhysicalMemory / $o.TotalVisibleMemorySize)), [int](100 * (1 - $d.FreeSpace / $d.Size))`;

// Prints "<cpu%> <mem%> <disk%>" for the machine it runs on (macOS, Linux, or Windows through Git Bash).
const SCRIPT = `
if uname -s | grep -qiE 'mingw|msys|cygwin'; then exec powershell.exe -NoProfile -Command - <<'PS'
${WINDOWS}
PS
fi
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

const activeMachine = () => spaces().find((s) => s.active)?.machine ?? null;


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

export default class StatsPanel extends View {
  init(_props, cx) {
    this.stats = null; this.machine = undefined;
    if (checking()) return;
    this.refreshStats(cx);
    cx.timer.every(4000, (cx) => this.refreshStats(cx));
  }

  refreshStats(cx) {
    if (this.reading) return;
    this.reading = true;
    const machine = activeMachine();
    cx.spawn(async (cx) => {
      try {
        const r = !machine && window()?.platform === "windows"
          ? await exec("powershell", ["-NoProfile", "-Command", WINDOWS])
          : await exec("sh", ["-c", SCRIPT], { on: machine });
        const [cpu, mem, disk] = r.stdout.trim().split(/\s+/).map(Number);
        // A slow answer from the machine of a space left since then is dropped.
        if (r.code === 0 && [cpu, mem, disk].every(Number.isFinite) && activeMachine() === machine) { this.stats = { cpu, mem, disk }; cx.notify(); }
      } catch {}
      this.reading = false;
    });
  }

  render(cx) {
    const t = theme();
    const machine = activeMachine();
    if (machine !== this.machine) { this.machine = machine; this.stats = null; this.reading = false; this.refreshStats(cx); }
    const s = this.stats;
    const level = (v, base) => (v >= 95 ? t.ansi1 : v >= 80 ? t.ansi3 : base);
    const stat = (label, v, base) => v_flex().flex_1().min_w(0)
      .child(div().font_family("JetBrainsMono Nerd Font").text_size(15).font_bold().text_color(t.foreground).child(`${v}%`))
      .child(div().text_size(11).text_color(t.dim).child(label))
      .child(div().mt(5).w_full().h(3).rounded(2).bg(t.foreground + "14")
        .child(div().h(3).rounded(2).bg(level(v, base)).w(`${Math.max(2, Math.min(v, 100))}%`)));
    const fit = (h, cx) => { const px = Math.ceil(h) + 2; if (checking() || px === this.fittedPx) return; this.fittedPx = px; slideBlock(this, cx, BLOCK, px); };
    return v_flex().id("stats-panel").on_mouse_move((e) => dragOver(BLOCK, e)).size_full().rounded(14).border_1().border_color(t.border).bg(islandFill(t.chrome)).text_color(t.foreground)
      .child(v_flex().id("stats-content").flex_none().p(12).gap(9).on_size_change((size, cx) => fit(size.height, cx))
        .child(h_flex().items_center().gap(8).cursor_grab().on_mouse_down("left", (e) => dragPress(BLOCK, "Machine", e))
          .child(div().flex_1().text_size(13).font_bold().text_color(t.foreground).child(machine ? "Machine distante" : "Cette machine"))
          .child(div().px(7).py(2).rounded_full().bg(t.foreground + "0d").text_size(11).text_color(t.muted)
            .child(machine ?? (window()?.platform === "macos" ? "mac" : window()?.platform === "windows" ? "pc" : "local"))))
        .child(s ? h_flex().gap(8).child(stat("CPU", s.cpu, t.ansi10)).child(stat("RAM", s.mem, t.accent)).child(stat("Disque", s.disk, t.done))
          : div().text_size(11.5).text_color(t.dim).child("Lecture…")));
  }
}
