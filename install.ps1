# Installs Herdr (if missing) and this setup on Windows. Run from the cloned repository, in PowerShell:
#   .\install.ps1                 asks which optional mods to keep (in a console)
#   .\install.ps1 --all           every mod
#   .\install.ps1 --mods a,b      only these (.\install.ps1 --list for the ids)
# Never waits for an answer when not in a console (an agent): it installs every mod unless --mods is given.
# Exit codes: 0 done; 2 a person must do something first, said on a last line starting with "ACTION:"; 1 failure.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Have($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
function Action($text) { Write-Host "ACTION: $text"; exit 2 }
# The real Python, not the Microsoft Store shortcut that only opens the Store.
# The Store shortcut writes to stderr: with ErrorActionPreference Stop, Windows PowerShell 5.1 would end the script.
function Have-Python { if (-not (Have python)) { return $false }; try { (& python -c "print(1)" 2>$null) -eq "1" } catch { $false } }
# Not named Winget: PowerShell names are case-insensitive, the function would call itself instead of winget.exe.
function Install-Package($id, $scope) {
    if (-not (Have winget)) { Action "installer $id à la main (winget absent), puis relancer .\install.ps1" }
    $extra = if ($scope) { @("--scope", $scope) } else { @() }
    winget install --id $id -e --silent --disable-interactivity --accept-package-agreements --accept-source-agreements @extra | Out-Host
    Refresh-Path
}

# PowerShell turns "--mods a,b" into an array: hand it back as "a,b".
$pass = @($args | ForEach-Object { if ($_ -is [array]) { $_ -join "," } else { "$_" } })

# --list and --doctor only look: they never install anything.
$look = $pass -contains "--list" -or $pass -contains "--doctor"
if ($look -and -not ((Have git) -and (Have-Python))) { Action "installer Git et Python 3 : relancer .\install.ps1 sans option les installe" }

# Git for Windows brings sh, bash and the usual tools the mods run; Python runs the setup's scripts.
if (-not (Have git)) { Install-Package "Git.Git" $null }
if (-not (Have git)) { Action "installer Git for Windows (winget install Git.Git, peut demander une élévation), puis relancer .\install.ps1" }
if (-not (Have-Python)) { Install-Package "Python.Python.3.12" "user" }
if (-not (Have-Python)) { Action "installer Python 3 (winget install Python.Python.3.12 --scope user), puis relancer .\install.ps1" }

if ($pass -contains "--list" -or $pass -contains "--doctor") { python setup/configure.py @pass; exit $LASTEXITCODE }

# sh and bash on the PATH (Git's usr\bin), for the mods that run shell scripts.
$gitBin = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) "usr\bin"
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ((Test-Path $gitBin) -and (($userPath -split ";") -notcontains $gitBin)) {
    [Environment]::SetEnvironmentVariable("Path", "$($userPath.TrimEnd(';'));$gitBin", "User")
    Refresh-Path
}

if (-not (Have herdr-app)) {
    Write-Host "Installation de Herdr…"
    powershell -NoProfile -c "irm https://releases.herdr.dev/app/install.ps1 | iex"
    Refresh-Path
}

python setup/configure.py @pass
if ($LASTEXITCODE) { exit $LASTEXITCODE }

# With no Herdr window it writes to stderr, which Windows PowerShell 5.1 turns into a stopping error.
$switched = $false
# Windows PowerShell 5.1 (and PowerShell 7 in Legacy mode) drop unescaped quotes handed to a program; PowerShell 7.3+ keeps them.
$json = if ($PSNativeCommandArgumentPassing -and $PSNativeCommandArgumentPassing -ne "Legacy") { '{"name":"islands"}' } else { '{\"name\":\"islands\"}' }
try { & herdr-app do layout.switch $json 2>$null | Out-Null; $switched = $LASTEXITCODE -eq 0 } catch {}
if (-not $switched) { Write-Host "Ouvre Herdr, puis choisis le layout « islands » (ctrl-shift-l)." }
Write-Host "Terminé. Ouvre un nouveau terminal pour que le PATH soit à jour."
