import { exec, spaces, window } from "herdr";

// One reading of the active space's machine: the three island gauges and what the hover card adds.
// Every script prints "key=value" lines; a metric that is switched off skips its commands.

const WINDOWS = String.raw`$ErrorActionPreference = 'SilentlyContinue'
$M = " $env:SP_M "
$cpu0 = Get-CimInstance Win32_PerfRawData_PerfOS_Processor -Filter "Name='_Total'"
$pp0 = @{}; if ($M.Contains(' procs ')) { Get-CimInstance Win32_PerfRawData_PerfProc_Process | ForEach-Object { $pp0[$_.IDProcess] = $_ } }
$o = Get-CimInstance Win32_OperatingSystem
$ds = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Where-Object Size | Sort-Object { $_.DeviceID -ne $env:SystemDrive }, DeviceID)
$d = $ds | Where-Object DeviceID -eq $env:SystemDrive
"os=windows"; "osv=$($o.Caption)"
if ($M.Contains(' ident ')) { $a = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment').PROCESSOR_ARCHITECTURE; if ($a -eq 'AMD64') { $a = 'x86_64' } elseif ($a -eq 'ARM64') { $a = 'arm64' }; "arch=$a"; $c = Get-CimInstance Win32_ComputerSystem; "virt=$(if ("$($c.Manufacturer) $($c.Model)" -match 'Virtual|VMware|KVM|QEMU|Xen|Parallels|Bochs') { 'vm' } else { 'none' })" }
 "cores=$env:NUMBER_OF_PROCESSORS"; "up=$([int]((Get-Date) - $o.LastBootUpTime).TotalSeconds)"
"mem=$([int](100 * (1 - $o.FreePhysicalMemory / $o.TotalVisibleMemorySize)))"; "memtotal=$($o.TotalVisibleMemorySize)"; "memused=$($o.TotalVisibleMemorySize - $o.FreePhysicalMemory)"
$pf = Get-CimInstance Win32_PageFileUsage
"swapused=$(($pf | Measure-Object CurrentUsage -Sum).Sum)M"; "swaptotal=$(($pf | Measure-Object AllocatedBaseSize -Sum).Sum)M"
"disk=$([int](100 * (1 - $d.FreeSpace / $d.Size)))"; "disktotal=$([long]($d.Size / 1024))"; "diskfree=$([long]($d.FreeSpace / 1024))"
$ds | ForEach-Object { "vol=$([int](100 * (1 - $_.FreeSpace / $_.Size))) $([long]($_.Size / 1024)) $([long]($_.FreeSpace / 1024)) $($_.DeviceID)" }
$n = if ($M.Contains(' net ')) { [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' -and $_.GetIPProperties().GatewayAddresses.Count } | Select-Object -First 1 }
if ($n) { $s = $n.GetIPStatistics(); "netdev=$($n.Name)"; "ip=$(($n.GetIPProperties().UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | Select-Object -First 1).Address)"; "rx=$($s.BytesReceived)"; "tx=$($s.BytesSent)"; "nettype=$($n.NetworkInterfaceType)" }
if ($M.Contains(' ping ')) { $p = Test-Connection 1.1.1.1 -Count 1; if ($p) { "ping=$($p.ResponseTime)" } }
$b = Get-CimInstance Win32_Battery | Select-Object -First 1
if ($b) { "battpct=$($b.EstimatedChargeRemaining)"; "battstate=$(if ($b.BatteryStatus -eq 1) { 'Discharging' } elseif ($b.BatteryStatus -eq 2 -or $b.BatteryStatus -eq 3) { 'Full' } else { 'Charging' })"; if ($b.BatteryStatus -eq 1 -and $b.EstimatedRunTime -lt 71582788) { "battmin=$($b.EstimatedRunTime)" } }
$nv = Get-Command nvidia-smi
if ($M.Contains(' gpu ') -and $nv) { "nvidia=$(nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits | Select-Object -First 1)" }
if ($M.Contains(' gpu ') -and -not $nv) { $g = (Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.Name -like '*engtype_3D' } | Measure-Object UtilizationPercentage -Sum).Sum; $v = Get-CimInstance Win32_VideoController | Select-Object -First 1; if ($v -and $g -ne $null) { "gpu=$([int][math]::Min(100, $g))"; "gpuname=$($v.Name)" } }
$lhm = @(Get-CimInstance -Namespace root/LibreHardwareMonitor -ClassName Sensor -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{ t = $_.SensorType; id = $_.Identifier; v = [double]$_.Value } })
if (-not $lhm) { try { $q = [System.Collections.Queue]::new(); $q.Enqueue((Invoke-RestMethod http://localhost:8085/data.json -TimeoutSec 1)); while ($q.Count) { $x = $q.Dequeue(); $v = (($x.Value -replace ',', '.') -replace '[^0-9.\-]', '') -as [double]; if ($x.SensorId -and $v -ne $null) { $lhm += [pscustomobject]@{ t = $x.Type; id = $x.SensorId; v = $v } }; foreach ($c in $x.Children) { $q.Enqueue($c) } } } catch {} }
if ($lhm) { $t = ($lhm | Where-Object { $_.t -eq 'Temperature' -and $_.id -match '^/(amd|intel)cpu/' } | Measure-Object v -Maximum).Maximum; if ($t) { "temp=$t" }; $f = ($lhm | Where-Object { $_.t -eq 'Fan' } | Measure-Object v -Maximum).Maximum; if ($f -ne $null) { "fan=$f" } }
$tl = @(); if ($nv) { $tl += 'nvidia-smi' }; if (Get-Command winget) { $tl += 'winget' }; if ($lhm -or (Get-Process LibreHardwareMonitor -ErrorAction SilentlyContinue) -or (Test-Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\LibreHardwareMonitor*") -or (Test-Path "$env:ProgramFiles\WinGet\Packages\LibreHardwareMonitor*") -or (Test-Path "$env:ProgramFiles\LibreHardwareMonitor*")) { $tl += 'lhm' }
"tools=$($tl -join ' ')"
$cpu1 = Get-CimInstance Win32_PerfRawData_PerfOS_Processor -Filter "Name='_Total'"
"cpu=$([int][math]::Max(0, 100 * (1 - ($cpu1.PercentProcessorTime - $cpu0.PercentProcessorTime) / ($cpu1.Timestamp_Sys100NS - $cpu0.Timestamp_Sys100NS))))"
if ($M.Contains(' procs ')) { Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $_.Name -ne '_Total' -and $_.Name -ne 'Idle' -and $_.IDProcess -ne $PID -and $pp0.ContainsKey($_.IDProcess) } | ForEach-Object { $a = $pp0[$_.IDProcess]; [pscustomobject]@{ c = [int](100 * ($_.PercentProcessorTime - $a.PercentProcessorTime) / ($_.Timestamp_Sys100NS - $a.Timestamp_Sys100NS)); r = $_.WorkingSetPrivate; n = $_.Name } } | Sort-Object c -Descending | Select-Object -First 3 | ForEach-Object { "proc=$($_.c) $([long]($_.r / 1024)) $($_.n)" } }
`;

// macOS and Linux; on Windows through Git Bash it hands over to PowerShell. __PS__ is the script above.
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

export const activeMachine = () => spaces().find((s) => s.active)?.machine ?? null;

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
// "1684.06M", "2097148K" or "3.00G" in MiB.
const mib = (v) => { const n = num(v); return n === null ? null : n * ({ K: 1 / 1024, G: 1024 }[String(v).trim().slice(-1)] ?? 1); };
const max = (list) => { const l = list.filter((v) => Number.isFinite(v) && v > 0); return l.length ? Math.max(...l) : null; };
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };

// `sensors -j`: { chip: { feature: { temp1_input: 45 } } }. CPU chips only for the temperature, every fan.
function lmSensors(j) {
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
function ismcFans(j) {
  const all = j?.fans ?? j ?? {}, speed = (s) => (typeof s?.quantity === "number" ? s.quantity : num(s?.value));
  const entries = Object.entries(all).filter(([name]) => !/min|max|target|safe|mode|count|test/i.test(name));
  return max(entries.map(([, s]) => speed(s))) ?? (speed(all["Fan Count"]) > 0 ? 0 : null);
}

// `ismc temp -o json`: { "CPU Core 2": { quantity: 67 }, ... }. The cores' average (Intel), else the CPU die.
function ismcTemp(j) {
  const all = Object.entries(j ?? {}).filter(([, s]) => typeof s?.quantity === "number"), pick = (re) => all.filter(([name]) => re.test(name)).map(([, s]) => s.quantity);
  const cores = pick(/^CPU Core \d+$/);
  return cores.length ? cores.reduce((a, b) => a + b, 0) / cores.length : max(pick(/^CPU (Die|Diode|Package|Virtual Die)/));
}

// "NVIDIA GeForce RTX 4070, 9, 3174, 12282, 54": name, %, MiB used, MiB total, °C.
function nvidia(line) {
  const [name, pct, used, total, temp] = (line ?? "").split(",").map((s) => s.trim());
  if (num(pct) === null) return null;
  return { pct: num(pct), name: name.replace(/^NVIDIA (GeForce )?/, ""), mem: num(used) !== null && num(total) ? [num(used), num(total)] : null, temp: num(temp) };
}

// "75%; discharging; 8:02 remaining present: true", "100%; charged; 0:00 remaining", "54%; charging; (no estimate)".
function pmset(line, cycles) {
  const pct = num(/(\d+)%/.exec(line ?? "")?.[1]);
  if (pct === null) return null;
  const left = /(\d+):(\d\d) remaining/.exec(line), min = left ? Number(left[1]) * 60 + Number(left[2]) : 0;
  const state = /discharging/.test(line) ? "discharging" : /; (charging|finishing)/.test(line) ? "charging" : "full";
  return { pct, state, min: min || null, cycles };
}

export function parseStats(stdout) {
  const kv = {}, multi = { proc: [], zone: [], vol: [] };
  for (const line of stdout.split("\n")) {
    const i = line.indexOf("=");
    if (i < 1) continue;
    const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
    if (multi[k]) multi[k].push(v); else kv[k] = v;
  }
  const cpu = num(kv.cpu), mem = num(kv.mem), disk = num(kv.disk);
  if (cpu === null || mem === null || disk === null) return null;
  const mm = json(kv.macmon), lm = lmSensors(json(kv.sensors));
  const zones = multi.zone.map((z) => z.split(" ")).filter(([type]) => /x86_pkg_temp|cpu|soc|acpitz/i.test(type)).map(([, v]) => Number(v) / 1000);
  const nv = nvidia(kv.nvidia), cycles = num(kv.cycles);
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
export async function readStats(machine, metrics = METRICS, os = null, ident = false) {
  const m = [...metrics.filter((k) => METRICS.includes(k)), ...(ident ? ["ident"] : [])].join(" "), ps = `$env:SP_M = '${m}'\n${WINDOWS}`;
  const r = os === "windows" || (!machine && window()?.platform === "windows")
    ? await exec("powershell", ["-NoProfile", "-Command", ps], { on: machine, timeout: 15000 })
    : await exec("sh", ["-c", `M=" ${m} "\n${SCRIPT.replace("__PS__", () => ps)}`], { on: machine, timeout: 15000 });
  return r.code === 0 ? parseStats(r.stdout) : null;
}

// The address the machine reaches the internet from. It calls an outside service: only when asked for.
export async function readPublicIp(machine) {
  const r = await exec("curl", ["-s", "-m", "2", "https://api.ipify.org"], { on: machine, timeout: 5000 });
  const ip = r.stdout.trim();
  return r.code === 0 && /^[0-9a-f.:]{7,45}$/i.test(ip) ? ip : null;
}
