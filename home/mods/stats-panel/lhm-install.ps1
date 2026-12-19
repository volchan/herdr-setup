# LibreHardwareMonitor through an elevated SSH session (Windows gives an admin's SSH session full rights):
# no UAC prompt on the PC's screen. Then a logon task starts it with admin rights, which it needs to read
# the sensors. Read line by line from stdin (powershell -Command -): one statement per line.
# The task only ever starts a machine-wide copy under Program Files: a per-user copy sits in a folder the
# user can write, so anything running as the user could swap the exe the task elevates at each logon.
$ProgressPreference = "SilentlyContinue"
$id = "LibreHardwareMonitor.LibreHardwareMonitor"
$userCopy = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\LibreHardwareMonitor*" -Recurse -Filter LibreHardwareMonitor.exe -ErrorAction SilentlyContinue | Select-Object -First 1
if ($userCopy) { Write-Output "Copie par utilisateur trouvée ($($userCopy.FullName)) : désinstallée, remplacée par une installation pour toute la machine."; Unregister-ScheduledTask -TaskName "LibreHardwareMonitor" -Confirm:$false -ErrorAction SilentlyContinue; Stop-Process -Name LibreHardwareMonitor -Force -ErrorAction SilentlyContinue; winget uninstall --id $id --exact --scope user --disable-interactivity --accept-source-agreements }
winget install --id $id --exact --scope machine --accept-package-agreements --accept-source-agreements --disable-interactivity
$code = $LASTEXITCODE
# 0x8A15002B: already installed, nothing newer.
if ($code -eq -1978335189) { $code = 0 }
$exe = Get-ChildItem "$env:ProgramFiles\WinGet\Packages\LibreHardwareMonitor*", "$env:ProgramFiles\LibreHardwareMonitor*" -Recurse -Filter LibreHardwareMonitor.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
if ($code -eq 0 -and $exe -and -not $exe.StartsWith("$env:ProgramFiles\", [StringComparison]::OrdinalIgnoreCase)) { Write-Output "Refusé : $exe n'est pas sous $env:ProgramFiles, la tâche administrateur n'est pas créée."; $exe = $null; $code = 1 }
# Its sensors reach the stats card through its local web server (0.9.6 no longer publishes them in WMI),
# started minimized to the tray.
if ($code -eq 0 -and $exe) { Stop-Process -Name LibreHardwareMonitor -Force -ErrorAction SilentlyContinue; Set-Content -Path (Join-Path (Split-Path $exe) "LibreHardwareMonitor.config") -Encoding UTF8 -Value '<?xml version="1.0" encoding="utf-8"?><configuration><appSettings><add key="runWebServerMenuItem" value="true" /><add key="listenerPort" value="8085" /><add key="startMinMenuItem" value="true" /><add key="minTrayMenuItem" value="true" /><add key="minCloseMenuItem" value="true" /></appSettings></configuration>' }
if ($code -eq 0 -and $exe) { Register-ScheduledTask -TaskName "LibreHardwareMonitor" -Action (New-ScheduledTaskAction -Execute $exe) -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)) -RunLevel Highest -Force | Out-Null; Start-ScheduledTask -TaskName "LibreHardwareMonitor"; Write-Output "Lancé en administrateur, et à chaque connexion : $exe" }
if ($code -eq 0 -and -not $exe) { Write-Output "LibreHardwareMonitor.exe introuvable sous $env:ProgramFiles après l'installation."; $code = 1 }
Write-Output "== LibreHardwareMonitor : code $code =="
