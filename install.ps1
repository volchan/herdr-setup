# Installs Herdr (if missing) and this setup on Windows. Run from the cloned repository, in PowerShell:
#   .\install.ps1                 asks which optional mods to keep
#   .\install.ps1 --all           every mod
#   .\install.ps1 --mods a,b      only these (.\install.ps1 --list for the ids)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Have($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
# The real Python, not the Microsoft Store shortcut that only opens the Store.
function Have-Python { (Have python) -and ((& python -c "print(1)" 2>$null) -eq "1") }

# Git for Windows brings sh, bash and the usual tools the mods run; Python runs the setup's scripts.
if (-not (Have git)) { winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements; Refresh-Path }
if (-not (Have-Python)) { winget install --id Python.Python.3.12 -e --silent --accept-package-agreements --accept-source-agreements; Refresh-Path }
if (-not (Have-Python)) { throw "Python introuvable : installe Python 3 (python.org), puis relance .\install.ps1" }

# sh and bash on the PATH (Git's usr\bin), for the mods that run shell scripts.
$gitBin = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) "usr\bin"
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ((Test-Path $gitBin) -and (($userPath -split ";") -notcontains $gitBin)) {
    [Environment]::SetEnvironmentVariable("Path", "$($userPath.TrimEnd(';'));$gitBin", "User")
    Refresh-Path
}

if (-not (Have herdr-app)) {
    Write-Host "Installation de Herdr…"
    powershell -c "irm https://releases.herdr.dev/app/install.ps1 | iex"
    Refresh-Path
}

# PowerShell turns "--mods a,b" into an array: hand it back as "a,b".
$pass = @($args | ForEach-Object { if ($_ -is [array]) { $_ -join "," } else { "$_" } })
python setup/configure.py @pass
if ($LASTEXITCODE) { exit $LASTEXITCODE }

& herdr-app do layout.switch '{\"name\":\"islands\"}' 2>$null | Out-Null
if ($LASTEXITCODE) { Write-Host "Ouvre Herdr, puis choisis le layout « islands » (ctrl-shift-l)." }
Write-Host "Terminé. Ouvre un nouveau terminal pour que le PATH soit à jour."
