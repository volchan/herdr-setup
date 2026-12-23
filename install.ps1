# Installs Herdr (if missing) and this setup on Windows. Run from the cloned repository, in PowerShell:
#   .\install.ps1                 the base of the setup, no optional mod (Herdr offers them; python setup/configure.py --add a,b)
#   .\install.ps1 --all           also every optional mod
#   .\install.ps1 --mods a,b      also these (.\install.ps1 --list for the ids)
#   --lang fr|en                  the language (messages, mods); without it a first install in a terminal asks it,
#                                 with the system's preselected; otherwise the installed one, else the system's.
# Asks nothing else, and nothing when not run from a terminal.
# Exit codes: 0 done; 2 a person must do something first, said on a last line starting with "ACTION:"; 1 failure.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Have($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
function Action($text) { Write-Host "ACTION: $text"; exit 2 }
# A message of setup/i18n/<lang>.json, {id} filled in.
function Msg($key, $id) { $m = $strings.$key; if ($id) { $m = $m.Replace("{id}", $id) }; $m }
# The real Python, 3.9 or later, not the Microsoft Store shortcut that only opens the Store.
# The Store shortcut writes to stderr: with ErrorActionPreference Stop, Windows PowerShell 5.1 would end the script.
function Have-Python { if (-not (Have python)) { return $false }; try { (& python -c "import sys; print(int(sys.version_info >= (3, 9)))" 2>$null) -eq "1" } catch { $false } }
# Not named Winget: PowerShell names are case-insensitive, the function would call itself instead of winget.exe.
function Install-Package($id, $scope) {
    if (-not (Have winget)) { Action (Msg "ps.action.manual" $id) }
    $extra = if ($scope) { @("--scope", $scope) } else { @() }
    winget install --id $id -e --silent --disable-interactivity --accept-package-agreements --accept-source-agreements @extra | Out-Host
    Refresh-Path
}

# PowerShell turns "--mods a,b" into an array: hand it back as "a,b".
$pass = @($args | ForEach-Object { if ($_ -is [array]) { $_ -join "," } else { "$_" } })

# Language: --lang, else the installed one, else the system's (asked on a first install from a terminal).
$i = [array]::IndexOf($pass, "--lang")
$lang = if ($i -ge 0 -and $i + 1 -lt $pass.Count) { $pass[$i + 1] } else { $null }
$ask = $false
if ($lang -notin @("fr", "en")) {
    $home_ = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME ".config\herdr-app" }
    $setupJson = Join-Path $home_ "setup.json"
    $lang = if (Test-Path $setupJson) { try { (Get-Content $setupJson -Raw -Encoding UTF8 | ConvertFrom-Json).lang } catch { $null } } else { $null }
    if ($lang -notin @("fr", "en")) {
        $lang = if ((Get-Culture).TwoLetterISOLanguageName -eq "fr" -or -not (Get-Culture).Name) { "fr" } else { "en" }
        $ask = -not ($pass -contains "--list" -or $pass -contains "--doctor")
    }
}
$strings = Get-Content (Join-Path $PSScriptRoot "setup\i18n\$lang.json") -Raw -Encoding UTF8 | ConvertFrom-Json
if ($ask -and [Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
    # Arrows (or 1 / 2) move the choice, Enter takes it; the system's language starts selected.
    $codes = @("fr", "en"); $names = @("Français", "English")
    $sel = [array]::IndexOf($codes, $lang); $sysAt = $sel
    Write-Host (Msg "lang.title")
    while ($true) {
        for ($k = 0; $k -lt 2; $k++) {
            $line = "  " + $(if ($k -eq $sel) { ">" } else { " " }) + " " + $names[$k].PadRight(10) + $(if ($k -eq $sysAt) { Msg "lang.system" } else { "" })
            if ($k -eq $sel) { Write-Host $line.PadRight(64) -ForegroundColor Cyan } else { Write-Host $line.PadRight(64) }
        }
        Write-Host (Msg "lang.enterKeeps")
        $key = [Console]::ReadKey($true)
        if ($key.Key -eq "Enter") { break }
        if ($key.Key -eq "UpArrow" -or $key.KeyChar -eq "1") { $sel = 0 }
        if ($key.Key -eq "DownArrow" -or $key.KeyChar -eq "2") { $sel = 1 }
        [Console]::SetCursorPosition(0, [Console]::CursorTop - 3)
    }
    Write-Host ""
    $lang = $codes[$sel]
    $strings = Get-Content (Join-Path $PSScriptRoot "setup\i18n\$lang.json") -Raw -Encoding UTF8 | ConvertFrom-Json
} elseif ($ask) {
    Write-Host (Msg "lang.auto")
}
$pass = @($pass) + @("--lang", $lang)

# --list and --doctor only look: they never install anything.
$look = $pass -contains "--list" -or $pass -contains "--doctor"
if ($look -and -not ((Have git) -and (Have-Python))) { Action (Msg "ps.action.lookPrereqs") }

# Git for Windows brings sh, bash and the usual tools the mods run; Python runs the setup's scripts.
if (-not (Have git)) { Install-Package "Git.Git" $null }
if (-not (Have git)) { Action (Msg "ps.action.git") }
if (-not (Have-Python)) { Install-Package "Python.Python.3.12" "user" }
if (-not (Have-Python)) { Action (Msg "ps.action.python") }

if ($pass -contains "--list" -or $pass -contains "--doctor") { python setup/configure.py @pass; exit $LASTEXITCODE }

# sh and bash on the PATH (Git's usr\bin), for the mods that run shell scripts.
$gitBin = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) "usr\bin"
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ((Test-Path $gitBin) -and (($userPath -split ";") -notcontains $gitBin)) {
    [Environment]::SetEnvironmentVariable("Path", "$($userPath.TrimEnd(';'));$gitBin", "User")
    Refresh-Path
}

if (-not (Have herdr-app)) {
    Write-Host (Msg "sh.installingHerdr")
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
if (-not $switched) { Write-Host (Msg "sh.openLayout") }
Write-Host (Msg "ps.doneNewTerminal")
