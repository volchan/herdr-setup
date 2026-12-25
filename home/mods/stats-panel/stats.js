import { exec, spaces, window, appHome, readTextFile } from "herdr";

// One reading of the active space's machine: the three island gauges and what the hover card adds.
// Every script prints "key=value" lines; a metric that is switched off skips its commands.

/** @typedef {{ pct: number, name: string, mem: [number, number] | null, temp: number | null }} Gpu usage %, model, MiB used / total, °C */
/** @typedef {{ pct: number, state: "discharging" | "charging" | "full", min: number | null, cycles: number | null }} Battery min: minutes left */
/** @typedef {{ name: string, pct: number, total: number, free: number }} Disk sizes in KiB */
/** @typedef {{ dev: string, type: string, ip: string | null, rx: number | null, tx: number | null }} Net the default route's interface, bytes received / sent */
/** @typedef {{ cpu: number, rss: number, name: string }} Proc a top process: CPU %, resident KiB */
/**
 * One reading of a machine (parseStats). Memory in KiB, swap in MiB, uptime in s, temperatures in °C.
 * @typedef {{ os: string, osv: string, cpu: number, mem: number, disk: number, cores: number | null, load: number | null, up: number | null,
 *   temp: number | null, fan: number | null, fanUnread: boolean, gpu: Gpu | null, memUsed: number | null, memTotal: number | null,
 *   swapUsed: number | null, swapTotal: number | null, diskTotal: number | null, diskFree: number | null, disks: Disk[], net: Net | null,
 *   ping: number | null, batt: Battery | null, procs: Proc[], tools: string[], pm: string | null, arch: string | null, virt: string | null }} Stats
 */
/** @typedef {{ quantity?: number, value?: string }} SmcValue an iSMC reading */
/** @typedef {{ temp?: { cpu_temp_avg?: number }, fans?: { rpm: number }[], gpu_active_ratio?: number }} Macmon the part of `macmon pipe` read here */

// The Windows reading lives in stats.ps1, sent as the -Command text (a remote machine has no copy). Read once.
/** @type {string | null} */
let WINDOWS = null;
/** @returns {Promise<string>} */
const windowsScript = async () => (WINDOWS ??= await readTextFile(`${appHome()}/mods/stats-panel/stats.ps1`).catch(() => /** @type {null} */ (null))) ?? "";

// macOS and Linux; on Windows through Git Bash it hands over to PowerShell. __PS__ is stats.ps1.
const SCRIPT = String.raw`
if uname -s | grep -qiE 'mingw|msys|cygwin'; then exec powershell.exe -NoProfile -Command - <<'PS'
__PS__
PS
fi
export LC_ALL=C; PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
want() { case "$M" in *" $1 "*) return 0;; esac; return 1; }
has() { command -v "$1" >/dev/null 2>&1; }
T=$(mktemp -d) || exit 1
# Without the script's own ps and top, which would lead the list.
procs() { awk 'NR>1 && $3 != "ps" && $3 != "top" && n++ < 3 {c=$1; r=$2; $1=$2=""; sub(/^ +/,""); print "proc=" c " " r " " $0}'; }
if [ "$(uname -s)" = Darwin ]; then
  echo os=macos
  # Apple Silicon even from a Rosetta shell; a macOS guest of a virtual machine has no SMC sensors.
  if want ident; then a=$(uname -m); [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] && a=arm64; echo "arch=$a"
    if [ "$(sysctl -n kern.hv_vmm_present 2>/dev/null)" = 1 ]; then echo virt=vm; else echo virt=none; fi; fi
  if has macmon && { want temp || want fans || want gpu; }; then macmon pipe -s 1 -i 100 >"$T/mm" 2>/dev/null & fi
  if want ping; then ping -c 1 -t 1 1.1.1.1 >"$T/ping" 2>/dev/null & fi
  ps -Aceo pcpu,rss,comm -r >"$T/ps"
  awk -v n="$(sysctl -n hw.ncpu)" 'NR>1 {s+=$1} END {s/=n; printf "cpu=%d\n", (s > 100 ? 100 : s)}' "$T/ps"
  echo "osv=macOS $(sw_vers -productVersion)"
  echo "up=$(( $(date +%s) - $(sysctl -n kern.boottime | sed 's/.*{ sec = \([0-9]*\).*/\1/') ))"
  echo "cores=$(sysctl -n hw.ncpu)"; echo "load=$(sysctl -n vm.loadavg | awk '{print $2}')"
  vm_stat | awk -v total="$(sysctl -n hw.memsize)" '/page size of/ {ps=$8} /Pages active/ {a=$3} /Pages wired/ {w=$4} /occupied by compressor/ {c=$5} END {u=(a+w+c)*ps; printf "mem=%d\nmemused=%.0f\nmemtotal=%.0f\n", u*100/total, u/1024, total/1024}'
  sysctl -n vm.swapusage | awk '{print "swaptotal=" $3 "\nswapused=" $6}'
  df -k /System/Volumes/Data | awk 'NR==2 {print "disk=" $5+0 "\ndisktotal=" $2 "\ndiskfree=" $4}'
  # Every disk: the data volume (named like "/"), then the writable volumes under /Volumes that aren't disk images or backups.
  root=$(for v in /Volumes/*; do [ -L "$v" ] && [ "$(readlink "$v")" = / ] && basename "$v"; done | head -1)
  skip=$({ hdiutil info 2>/dev/null | awk '/^\/dev\/disk/ {print $1}'; mount | awk '/read-only/ {print $1}'; } | tr '\n' ' ')
  df -kP | awk -v skip="$skip" -v root="$root" '
    BEGIN { n = split(skip, s, " "); for (i = 1; i <= n; i++) bad[s[i]] = 1; if (root == "") root = "Macintosh HD" }
    NR > 1 && $1 ~ /^\/dev\/disk/ && !($1 in bad) && $2 > 0 { m = $6; for (i = 7; i <= NF; i++) m = m " " $i
      if (m == "/System/Volumes/Data") print "vol=" $5+0 " " $2 " " $4 " " root
      else if (m ~ /^\/Volumes\/[^.]/ && m !~ /TimeMachine|Backups of|Simulator|com\.apple/) { sub(/^\/Volumes\//, "", m); o = o "vol=" $5+0 " " $2 " " $4 " " m "\n" } }
    END { printf "%s", o }'
  dev=$(route -n get default 2>/dev/null | awk '/interface:/ {print $2}')
  if want net && [ -n "$dev" ]; then
    echo "netdev=$dev"; echo "ip=$(ipconfig getifaddr "$dev")"
    netstat -ibn -I "$dev" | awk '$3 ~ /Link/ {print "rx=" $(NF-4) "\ntx=" $(NF-1); exit}'
    echo "nettype=$(networksetup -listallhardwareports | awk -v d="$dev" '/Hardware Port/ {p=$0; sub(/.*: /,"",p)} $0 == "Device: " d {print p}')"
  fi
  if want batt; then
    echo "pmset=$(pmset -g batt | grep -o '[0-9]*%;.*')"
    ioreg -rn AppleSmartBattery | awk '/"CycleCount" = [0-9]/ {print "cycles=" $NF; exit}'
  fi
  if want gpu; then ioreg -r -d 1 -c IOAccelerator | sed -n 's/.*"Device Utilization %"=\([0-9]*\).*/gpu=\1/p; s/.*"model" = "\(.*\)"/gpuname=\1/p'; fi
  if want procs; then procs <"$T/ps"; fi
  wait
  [ -s "$T/mm" ] && echo "macmon=$(head -1 "$T/mm")"
  # Without macmon (Intel Macs), iSMC reads the CPU temperature too.
  if has ismc && want temp && [ ! -s "$T/mm" ]; then echo "ismct=$(ismc temp -o json 2>/dev/null | tr -d '\n')"; fi
  if has ismc && want fans; then echo "ismc=$(ismc fans -o json 2>/dev/null | tr -d '\n')"; fi
  tl=""; for t in macmon ismc brew; do has "$t" && tl="$tl $t"; done; echo "tools=$tl"
else
  echo os=linux
  # A virtual machine or a container has no hardware sensors to read.
  if want ident; then echo "arch=$(uname -m)"; v=none
    if has systemd-detect-virt; then systemd-detect-virt -q -v && v=vm; systemd-detect-virt -q -c && v=container
    elif grep -qw hypervisor /proc/cpuinfo 2>/dev/null; then v=vm; fi
    if [ -f /.dockerenv ] || [ -f /run/.containerenv ]; then v=container; fi
    echo "virt=$v"; fi
  if want ping; then ping -c 1 -W 1 1.1.1.1 >"$T/ping" 2>/dev/null & fi
  # Processes: CPU ticks of each one over the same window as the total (ps only knows lifetime averages).
  if want procs; then cat /proc/[0-9]*/stat >"$T/p1" 2>/dev/null; fi
  read -r _ u1 n1 s1 i1 rest < /proc/stat; sleep 0.25; read -r _ u2 n2 s2 i2 rest < /proc/stat
  if want procs; then cat /proc/[0-9]*/stat >"$T/p2" 2>/dev/null; fi
  wait
  busy=$(( (u2+n2+s2)-(u1+n1+s1) )); idle=$(( i2-i1 )); echo "cpu=$(( 100*busy/(busy+idle+1) ))"
  echo "osv=$(. /etc/os-release 2>/dev/null; echo "$NAME $VERSION_ID")"
  echo "up=$(cut -d. -f1 /proc/uptime)"; echo "cores=$(nproc)"; echo "load=$(cut -d' ' -f1 /proc/loadavg)"
  awk '/^MemTotal/ {t=$2} /^MemAvailable/ {a=$2} /^SwapTotal/ {st=$2} /^SwapFree/ {sf=$2} END {printf "mem=%d\nmemused=%d\nmemtotal=%d\nswapused=%dK\nswaptotal=%dK\n", (t-a)*100/t, t-a, t, st-sf, st}' /proc/meminfo
  df -Pk / | awk 'NR==2 {print "disk=" $5+0 "\ndisktotal=" $2 "\ndiskfree=" $4}'
  # Every disk: block devices once each ("/" first), without boot, snaps, container files and virtual file systems.
  df -Pk 2>/dev/null | awk 'NR > 1' | sort -k6 | awk '$1 ~ /^\/dev\// && $1 !~ /^\/dev\/(loop|sr|ram|zram)/ && $2 > 0 { m = $6; for (i = 7; i <= NF; i++) m = m " " $i
    if (m !~ /^\/(snap|efi|etc|proc|sys|run|dev)(\/|$)/ && m !~ /^\/boot/ && !seen[$1]++) print "vol=" $5+0 " " $2 " " $4 " " m }'
  dev=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i=1; i<NF; i++) if ($i == "dev") print $(i+1)}')
  if want net && [ -n "$dev" ]; then
    echo "netdev=$dev"; echo "ip=$(ip -4 route get 1.1.1.1 | awk '{for (i=1; i<NF; i++) if ($i == "src") print $(i+1)}')"
    echo "rx=$(cat "/sys/class/net/$dev/statistics/rx_bytes")"; echo "tx=$(cat "/sys/class/net/$dev/statistics/tx_bytes")"
    if [ -d "/sys/class/net/$dev/wireless" ]; then echo nettype=Wi-Fi; else echo nettype=Ethernet; fi
  fi
  if want temp || want fans; then
    if has sensors; then echo "sensors=$(sensors -j 2>/dev/null | tr -d '\n')"; fi
    for z in /sys/class/thermal/thermal_zone*; do [ -r "$z/temp" ] && echo "zone=$(cat "$z/type") $(cat "$z/temp")"; done
    echo "fanin=$(cat /sys/class/hwmon/hwmon*/fan*_input 2>/dev/null | sort -n | tail -1)"
  fi
  if want gpu; then
    if has nvidia-smi; then echo "nvidia=$(nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits 2>/dev/null | head -1)"
    else g=$(cat /sys/class/drm/card*/device/gpu_busy_percent 2>/dev/null | head -1); [ -n "$g" ] && echo "gpu=$g"; fi
  fi
  if want batt; then
    for b in /sys/class/power_supply/BAT*; do
      [ -r "$b/capacity" ] || continue
      echo "battpct=$(cat "$b/capacity")"; echo "battstate=$(cat "$b/status")"; echo "cycles=$(cat "$b/cycle_count" 2>/dev/null)"
      e=$(cat "$b/energy_now" 2>/dev/null || cat "$b/charge_now" 2>/dev/null); p=$(cat "$b/power_now" 2>/dev/null || cat "$b/current_now" 2>/dev/null)
      [ "$p" -gt 0 ] 2>/dev/null && echo "battmin=$(( e * 60 / p ))"
      break
    done
  fi
  if want procs; then
    { echo "%CPU RSS COMMAND"; awk -v tot=$(( (u2+n2+s2+i2)-(u1+n1+s1+i1) )) -v n="$(nproc)" -v kb=$(( $(getconf PAGESIZE) / 1024 )) '
      { p = 0; while ((j = index(substr($0, p + 1), ")")) > 0) p += j; o = index($0, "(")
        split(substr($0, p + 2), f, " "); t = f[12] + f[13] }
      FNR == NR { was[$1] = t; next }
      ($1 in was) && tot > 0 { printf "%.1f %d %s\n", 100 * (t - was[$1]) * n / tot, f[22] * kb, substr($0, o + 1, p - o - 1) }' "$T/p1" "$T/p2" | sort -rn; } | procs
  fi
  tl=""; for t in sensors nvidia-smi; do has "$t" && tl="$tl $t"; done; echo "tools=$tl"
  for p in apt dnf pacman zypper apk; do if has "$p"; then echo "pm=$p"; break; fi; done
fi
awk -F/ '/min\/avg/ {print "ping=" $5}' "$T/ping" 2>/dev/null
rm -f "$T/mm" "$T/ping" "$T/ps" "$T/p1" "$T/p2"; rmdir "$T"
`;

export const METRICS = ["cpu", "temp", "fans", "mem", "swap", "disk", "net", "pubip", "ping", "gpu", "batt", "procs"];

/** @returns {string | null} the active space's machine, null for this computer */
export const activeMachine = () => spaces().find((s) => s.active)?.machine ?? null;

/** @param {string | undefined} v @returns {number | null} */
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
// "1684.06M", "2097148K" or "3.00G" in MiB.
/** @param {string | undefined} v @returns {number | null} */
const mib = (v) => { const n = num(v); return n === null ? null : n * ({ K: 1 / 1024, G: 1024 }[String(v).trim().slice(-1)] ?? 1); };
/** @param {number[]} list @returns {number | null} the largest positive value */
const max = (list) => { const l = list.filter((v) => Number.isFinite(v) && v > 0); return l.length ? Math.max(...l) : null; };
/** @param {string | undefined} text @returns {any} parsed JSON of a tool's output, whatever its shape; null when it isn't JSON */
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };

// `sensors -j`: { chip: { feature: { temp1_input: 45 } } }. CPU chips only for the temperature, every fan.
/** @param {Record<string, Record<string, Record<string, number>>> | null} j @returns {{ temp: number | null, fan: number | null }} */
function lmSensors(j) {
  /** @type {number[]} */
  const temps = [], fans = [];
  for (const [chip, features] of Object.entries(j ?? {})) for (const f of Object.values(features ?? {})) {
    if (!f || typeof f !== "object") continue;
    for (const [k, v] of Object.entries(f)) {
      if (/^temp\d+_input$/.test(k) && /coretemp|k10temp|zenpower|cpu|soc|acpitz/i.test(chip)) temps.push(v);
      if (/^fan\d+_input$/.test(k)) fans.push(v);
    }
  }
  return { temp: max(temps), fan: max(fans) };
}

// `ismc fans -o json`: { "Fan 1 Current Speed": { value, quantity, unit }, "Fan Count": ... }; the fastest fan's current speed.
// Stopped fans have no current speed (iSMC 0.19 on an M3 Pro at rest): 0 while the machine has fans.
/** @param {{ fans?: Record<string, SmcValue> } & Record<string, SmcValue> | null} j @returns {number | null} */
function ismcFans(j) {
  /** @type {Record<string, SmcValue>} */
  const all = j?.fans ?? j ?? {}, speed = (/** @type {SmcValue} */ s) => (typeof s?.quantity === "number" ? s.quantity : num(s?.value));
  const entries = Object.entries(all).filter(([name]) => !/min|max|target|safe|mode|count|test/i.test(name));
  return max(entries.map(([, s]) => speed(s))) ?? (speed(all["Fan Count"]) > 0 ? 0 : null);
}

// `ismc temp -o json`: { "CPU Core 2": { quantity: 67 }, ... }. The cores' average (Intel), else the CPU die.
/** @param {Record<string, SmcValue> | null} j @returns {number | null} */
function ismcTemp(j) {
  const all = Object.entries(j ?? {}).filter(([, s]) => typeof s?.quantity === "number"), pick = (/** @type {RegExp} */ re) => all.filter(([name]) => re.test(name)).map(([, s]) => s.quantity);
  const cores = pick(/^CPU Core \d+$/);
  return cores.length ? cores.reduce((a, b) => a + b, 0) / cores.length : max(pick(/^CPU (Die|Diode|Package|Virtual Die)/));
}

// "NVIDIA GeForce RTX 4070, 9, 3174, 12282, 54": name, %, MiB used, MiB total, °C.
/** @param {string | undefined} line @returns {Gpu | null} */
function nvidia(line) {
  const [name, pct, used, total, temp] = (line ?? "").split(",").map((s) => s.trim());
  if (num(pct) === null) return null;
  return { pct: num(pct), name: name.replace(/^NVIDIA (GeForce )?/, ""), mem: num(used) !== null && num(total) ? [num(used), num(total)] : null, temp: num(temp) };
}

// "75%; discharging; 8:02 remaining present: true", "100%; charged; 0:00 remaining", "54%; charging; (no estimate)".
/** @param {string | undefined} line @param {number | null} cycles @returns {Battery | null} */
function pmset(line, cycles) {
  const pct = num(/(\d+)%/.exec(line ?? "")?.[1]);
  if (pct === null) return null;
  const left = /(\d+):(\d\d) remaining/.exec(line), min = left ? Number(left[1]) * 60 + Number(left[2]) : 0;
  const state = /discharging/.test(line) ? "discharging" : /; (charging|finishing)/.test(line) ? "charging" : "full";
  return { pct, state, min: min || null, cycles };
}

/** @param {string} stdout the script's key=value lines @returns {Stats | null} null without CPU, memory or disk */
export function parseStats(stdout) {
  /** @type {Record<string, string>} */
  const kv = {};
  /** @type {Record<string, string[]>} keys a line can repeat */
  const multi = { proc: [], zone: [], vol: [] };
  for (const line of stdout.split("\n")) {
    const i = line.indexOf("=");
    if (i < 1) continue;
    const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
    if (multi[k]) multi[k].push(v); else kv[k] = v;
  }
  const cpu = num(kv.cpu), mem = num(kv.mem), disk = num(kv.disk);
  if (cpu === null || mem === null || disk === null) return null;
  const mm = /** @type {Macmon | null} */ (json(kv.macmon)), lm = lmSensors(json(kv.sensors));
  const zones = multi.zone.map((z) => z.split(" ")).filter(([type]) => /x86_pkg_temp|cpu|soc|acpitz/i.test(type)).map(([, v]) => Number(v) / 1000);
  const nv = nvidia(kv.nvidia), cycles = num(kv.cycles);
  /** @type {Gpu | null} */
  let gpu = nv;
  if (!gpu && num(kv.gpu) !== null) gpu = { pct: num(kv.gpu), name: kv.gpuname ?? "", mem: null, temp: null };
  if (!gpu && typeof mm?.gpu_active_ratio === "number") gpu = { pct: Math.round(mm.gpu_active_ratio * 100), name: "", mem: null, temp: null };
  let batt = pmset(kv.pmset, cycles);
  if (!batt && num(kv.battpct) !== null) {
    const s = (kv.battstate ?? "").toLowerCase();
    batt = { pct: num(kv.battpct), state: s === "discharging" ? "discharging" : s === "charging" ? "charging" : "full", min: s === "discharging" ? num(kv.battmin) : null, cycles };
  }
  return {
    os: kv.os, osv: kv.os === "windows" ? /Windows( Server)? \d+/.exec(kv.osv ?? "")?.[0] ?? "Windows" : (kv.osv ?? "").trim(),
    cpu, mem, disk, cores: num(kv.cores), load: num(kv.load), up: num(kv.up),
    temp: num(kv.temp) ?? mm?.temp?.cpu_temp_avg ?? ismcTemp(json(kv.ismct)) ?? lm.temp ?? max(zones),
    fan: num(kv.fan) ?? ismcFans(json(kv.ismc)) ?? max((mm?.fans ?? []).map((f) => f.rpm)) ?? (lm.fan || max([num(kv.fanin)]) || null),
    // Linux: fan inputs that all read 0 (no tachometer wire, or a fan powered outside the board): not measured.
    fanUnread: lm.fan === 0 || num(kv.fanin) === 0,
    gpu, memUsed: num(kv.memused), memTotal: num(kv.memtotal), swapUsed: mib(kv.swapused), swapTotal: mib(kv.swaptotal),
    diskTotal: num(kv.disktotal), diskFree: num(kv.diskfree),
    // Every local disk, the system one first: { name, pct, total, free } (KiB).
    disks: multi.vol.map((v) => { const [p, total, free, ...name] = v.split(" "); return { name: name.join(" "), pct: num(p), total: num(total), free: num(free) }; }).filter((d) => d.pct !== null && d.total && d.name),
    net: kv.netdev ? { dev: kv.netdev, type: /wi-?fi|802\.11|wireless|airport/i.test(kv.nettype ?? "") ? "Wi-Fi" : /ethernet|802\.3|lan|thunderbolt/i.test(kv.nettype ?? "") ? "Ethernet" : kv.netdev, ip: kv.ip || null, rx: num(kv.rx), tx: num(kv.tx) } : null,
    ping: num(kv.ping), batt,
    procs: multi.proc.map((p) => { const [c, r, ...name] = p.split(" "); return { cpu: num(c), rss: num(r), name: name.join(" ").replace(/ \(.*\)$/, "") }; }).filter((p) => p.cpu !== null && p.name),
    tools: (kv.tools ?? "").split(" ").filter(Boolean), pm: kv.pm ?? null, arch: kv.arch || null, virt: kv.virt || null,
  };
}

// The reading of `machine` (null: this computer), or null when it doesn't answer. `metrics`: the ones switched on.
// `os`: the machine's, once known: a Windows machine runs PowerShell straight away, without Git Bash first.
// `ident`: also its architecture and virtualization, which don't change: read once per machine.
/** @param {string | null} machine @param {string[]} [metrics] @param {string | null} [os] @param {boolean} [ident] @returns {Promise<Stats | null>} */
export async function readStats(machine, metrics = METRICS, os = null, ident = false) {
  const m = [...metrics.filter((k) => METRICS.includes(k)), ...(ident ? ["ident"] : [])].join(" "), ps = `$env:SP_M = '${m}'\n${await windowsScript()}`;
  const r = os === "windows" || (!machine && window()?.platform === "windows")
    ? await exec("powershell", ["-NoProfile", "-Command", ps], { on: machine, timeout: 15000 })
    : await exec("sh", ["-c", `M=" ${m} "\n${SCRIPT.replace("__PS__", () => ps)}`], { on: machine, timeout: 15000 });
  return r.code === 0 ? parseStats(r.stdout) : null;
}

// The address the machine reaches the internet from. It calls an outside service: only when asked for.
/** @param {string | null} machine @returns {Promise<string | null>} */
export async function readPublicIp(machine) {
  const r = await exec("curl", ["-s", "-m", "2", "https://api.ipify.org"], { on: machine, timeout: 5000 });
  const ip = r.stdout.trim();
  return r.code === 0 && /^[0-9a-f.:]{7,45}$/i.test(ip) ? ip : null;
}
