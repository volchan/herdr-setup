import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, spaces, theme, checking } from "herdr";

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

export default class SysStats extends View {
  init(_props, cx) {
    this.stats = null;
    this.machine = undefined;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(4000, (cx) => this.refresh(cx));
  }

  refresh(cx) {
    const machine = spaces().find((s) => s.active)?.machine ?? null;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("sh", ["-c", SCRIPT], { on: machine });
        const [cpu, mem, disk] = r.stdout.trim().split(/\s+/).map(Number);
        if (r.code === 0 && [cpu, mem, disk].every(Number.isFinite)) {
          this.stats = { cpu, mem, disk, machine };
          cx.notify();
        }
      } catch {}
    });
  }

  render(cx) {
    const t = theme();
    const active = spaces().find((s) => s.active)?.machine ?? null;
    if (active !== this.machine) { this.machine = active; this.stats = null; this.refresh(cx); }
    const color = (v, base) => (v >= 95 ? t.ansi1 : v >= 80 ? t.ansi3 : base);
    const cell = (label, v, base) =>
      v_flex().flex_1().min_w(0).gap(5)
        .child(h_flex().items_center().justify_between()
          .child(div().text_size(11).text_color(t.dim).child(label))
          .child(div().text_size(12).font_medium().text_color(t.foreground).child(`${v}%`)))
        .child(div().w_full().h(4).rounded(2).bg(t.raised)
          .child(div().h(4).rounded(2).bg(color(v, base)).w(`${Math.max(2, Math.min(v, 100))}%`)));
    const s = this.stats;
    return v_flex().size_full().rounded(13).overflow_hidden().bg(t.background).px(14).py(10).gap(8).justify_center().text_color(t.foreground)
      .child(div().text_size(10.5).font_semibold().text_color(t.dim).child((this.machine ?? "this computer").toUpperCase()))
      .child(s
        ? h_flex().gap(16).child(cell("CPU", s.cpu, t.ansi6)).child(cell("RAM", s.mem, t.ansi5)).child(cell("DISK", s.disk, t.ansi2))
        : div().text_size(11.5).text_color(t.dim).child("Reading…"));
  }
}
