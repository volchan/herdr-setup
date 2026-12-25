# -Start: what the task "Herdr core start" runs, unelevated, in the desktop session. The setup installs it on a PC that
# runs an SSH server, with the elevated task "Herdr core guard": at logon, that one stops a core Herdr on another machine
# started over SSH before the logon (session 0, elevated: the desktop Herdr is refused its pipe), then, when no core runs
# in the desktop session, runs this one, which starts it here. One line per start in %LOCALAPPDATA%\herdr-core\guard.log.
# The elevated task runs only Windows' own programs, never this file: without -Start (tasks of older versions ran it
# elevated) it does nothing.
param([switch]$Start)
if (-not $Start) { exit }
$ProgressPreference = "SilentlyContinue"
$hc = Join-Path $env:LOCALAPPDATA "Programs\herdr-core\hc.exe"
if (-not (Test-Path $hc)) { $hc = "hc" }
& $hc server start 2>$null | Out-Null
# On Windows, status never starts a core: its pid, or nothing.
$id = try { (& $hc server status --json 2>$null | ConvertFrom-Json).pid } catch { $null }
$core = if ($id) { Get-Process -Id $id -ErrorAction SilentlyContinue }
$line = "core started at logon: " + $(if ($core) { "core $($core.Id) in session $($core.SessionId)" } else { "no core" })

$log = Join-Path $env:LOCALAPPDATA "herdr-core\guard.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
@(Get-Content $log -ErrorAction SilentlyContinue | Select-Object -Last 99) + "$(Get-Date -Format s) $line" | Set-Content $log -Encoding UTF8
