# At logon, elevated (task "Herdr core guard", installed by the setup on a PC that runs an SSH server): a core that
# Herdr on another machine started over SSH before the logon runs in another Windows session, elevated, and the desktop
# Herdr is refused its pipe. Stop it, then start it again unelevated in this session through the task "Herdr core start"
# (an elevated process must not start the core). Nothing to do when the core already runs here or doesn't run.
# -Start: what "Herdr core start" runs (unelevated). One line per run in %LOCALAPPDATA%\herdr-core\guard.log.
param([switch]$Start, [string]$StartTask = "Herdr core start")
$ProgressPreference = "SilentlyContinue"
$hc = Join-Path $env:LOCALAPPDATA "Programs\herdr-core\hc.exe"
if (-not (Test-Path $hc)) { $hc = "hc" }
if ($Start) { & $hc server start 2>$null | Out-Null; exit }

$here = (Get-Process -Id $PID).SessionId
# On Windows, status never starts a core: its pid, or nothing.
function Core {
    $id = try { (& $hc server status --json 2>$null | ConvertFrom-Json).pid } catch { $null }
    if ($id) { Get-Process -Id $id -ErrorAction SilentlyContinue }
}
function Await($test) { for ($i = 0; $i -lt 40 -and -not (& $test); $i++) { Start-Sleep -Milliseconds 500 } }

$core = Core
$line = if (-not $core) { "no core" } else { "core $($core.Id) in session $($core.SessionId) (this one: $here)" }
# Herdr on the other machine may start it again over SSH between the stop and the start: up to 3 tries.
for ($try = 0; $try -lt 3 -and $core -and $core.SessionId -ne $here; $try++) {
    & $hc server stop 2>$null | Out-Null
    Await { $core.HasExited }
    if (-not $core.HasExited) { Stop-Process -Id $core.Id -Force }
    Start-ScheduledTask -TaskName $StartTask
    Await { ($script:core = Core) }
    $line += "; stopped, now " + $(if ($core) { "core $($core.Id) in session $($core.SessionId)" } else { "no core" })
}

$log = Join-Path $env:LOCALAPPDATA "herdr-core\guard.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
@(Get-Content $log -ErrorAction SilentlyContinue | Select-Object -Last 99) + "$(Get-Date -Format s) $line" | Set-Content $log -Encoding UTF8
