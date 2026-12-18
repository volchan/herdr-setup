import { exec, spaces, window } from "herdr";

// CPU, RAM and disk of the active space's machine, shared by stats-panel and the islands-tabs top bar
// (mods can't import each other: identical copies, the canonical one in stats-panel).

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

export const activeMachine = () => spaces().find((s) => s.active)?.machine ?? null;

// { cpu, mem, disk } in %, or null when the machine doesn't answer.
export async function readStats(machine) {
  const r = !machine && window()?.platform === "windows"
    ? await exec("powershell", ["-NoProfile", "-Command", WINDOWS])
    : await exec("sh", ["-c", SCRIPT], { on: machine });
  const [cpu, mem, disk] = r.stdout.trim().split(/\s+/).map(Number);
  return r.code === 0 && [cpu, mem, disk].every(Number.isFinite) ? { cpu, mem, disk } : null;
}
