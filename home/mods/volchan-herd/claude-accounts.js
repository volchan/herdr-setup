import { exec, readTextFile, home, appHome, window, run } from "herdr";

// Claude Code's accounts on this computer, the same list in every mod (mods can't import each other: edit
// lib/claude-accounts.js, then run bin/herdr-sync-helpers). The installer finds the same one (configure.py, claude_dirs).
// An account is a config folder. dir "" is the default one (~/.claude, CLAUDE_CONFIG_DIR unset: setting it to ~/.claude
// is another login on macOS), else the folder Claude Code runs with in CLAUDE_CONFIG_DIR. Found, without duplicates:
// ~/.claude, each ~/.claude-* holding a .claude.json, each folder a shell profile or programs.json sets
// CLAUDE_CONFIG_DIR to (a hook by folder, an alias, an `env CLAUDE_CONFIG_DIR=… claude` agent), and the extra ones given.

const windows = () => window()?.platform === "windows";

// Relative to the home. ponytail: a Documents folder moved elsewhere (OneDrive) hides the PowerShell profiles; add
// [Environment]::GetFolderPath('MyDocuments') if someone needs it.
export const PROFILES = [".zshrc", ".zprofile", ".zshenv", ".bashrc", ".bash_profile", ".profile", ".config/fish/config.fish",
  ".config/powershell/Microsoft.PowerShell_profile.ps1", "Documents/PowerShell/Microsoft.PowerShell_profile.ps1",
  "Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1"];

// `CLAUDE_CONFIG_DIR=x` (sh, env, programs.json), `set -gx CLAUDE_CONFIG_DIR x` (fish), `$env:CLAUDE_CONFIG_DIR = 'x'`
// (PowerShell); not `$CLAUDE_CONFIG_DIR` or `${CLAUDE_CONFIG_DIR…}`, which read it.
const SETS = /(?<![\w${])CLAUDE_CONFIG_DIR(?:[ \t]*=[ \t]*|[ \t]+)(?:"([^"\n]*)"|'([^'\n]*)'|([^\s"';|&)]+))/g;

// A folder as written there, with the home put in; null when it can't be told here (another variable, relative).
export const expandDir = (raw, h = home()) => {
  const d = String(raw).trim().replace(/^~(?=$|[\\/])/, h).replace(/\$\{HOME\}|\$HOME\b|\$env:(?:HOME|USERPROFILE)\b|%USERPROFILE%/gi, h);
  return /[$%`]/.test(d) || !/^(\/|[a-z]:[\\/]|\\\\)/i.test(d) ? null : d.replace(/(?<=.)[\\/]+$/, "");
};

// The folders these texts set CLAUDE_CONFIG_DIR to, in order (commented lines left out).
export const dirsIn = (texts, h = home()) => texts.flatMap((text) => String(text ?? "").split("\n").filter((l) => !/^\s*#/.test(l))
  .flatMap((l) => [...l.matchAll(SETS)].map((m) => expandDir(m[1] ?? m[2] ?? m[3], h)))).filter(Boolean);

// The account a folder is: "" for ~/.claude (however written), else the folder.
const keyOf = (d, h = home()) => {
  const k = (s) => { const v = String(s ?? "").replace(/\\/g, "/").replace(/(?<=.)\/+$/, ""); return windows() ? v.toLowerCase() : v; };
  return !d || k(d) === k(`${h}/.claude`) ? "" : k(d);
};
export const sameAccount = (a, b) => keyOf(a) === keyOf(b);
export const findAccount = (accounts, dir) => accounts.find((a) => sameAccount(a.dir, dir)) ?? null;

// The folders to ask about, without duplicates: the default one, then ~/.claude-*, the profiles, programs.json, extra.
export async function accountDirs(extra = []) {
  const h = home();
  const listed = await (windows()
    ? exec("powershell", ["-NoProfile", "-NonInteractive", "-Command",
      "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); Get-ChildItem -LiteralPath $HOME -Directory -Force -Filter '.claude-*' | ? { Test-Path -LiteralPath (Join-Path $_.FullName '.claude.json') } | % FullName"], { timeout: 20000 })
    : exec("sh", ["-c", 'for d in "$HOME"/.claude-*; do [ -f "$d/.claude.json" ] && printf "%s\\n" "$d"; done; true'], { timeout: 20000 })).catch(() => ({ stdout: "" }));
  const texts = await Promise.all([...PROFILES.map((p) => `${h}/${p}`), `${appHome()}/programs.json`].map((p) => readTextFile(p).catch(() => null)));
  const seen = new Set(), out = [];
  for (const d of ["", ...listed.stdout.split(/\r?\n/).filter(Boolean), ...dirsIn(texts, h), ...extra.map((e) => expandDir(e, h)).filter(Boolean)]) {
    const k = keyOf(d, h);
    if (!seen.has(k)) { seen.add(k); out.push(k ? d : ""); }
  }
  return out;
}

const psQuote = (s) => "'" + String(s).replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&") + "'";

// Per folder (missing ones skipped), one line: folder, `claude auth status`, and the `claude mcp list` line with mcp in
// it, a "Connected" one first (an organisation can hold the same service twice, one of them unauthenticated); asked only
// when signed in. Nothing when Claude Code isn't installed. (A `claude -p` that needs a connector runs with
// MCP_CONNECTION_NONBLOCKING=false, or the model answers before the connector is up.)
const STATUS_SH = `PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"; c=$(command -v claude) || exit 0
p=$1; shift
for d in "$@"; do
  if [ -z "$d" ]; then unset CLAUDE_CONFIG_DIR; elif [ -d "$d" ]; then export CLAUDE_CONFIG_DIR="$d"; else continue; fi
  s=$("$c" auth status 2>/dev/null | tr -d '\\r\\n'); m=""
  case "$s" in *'"loggedIn": true'*|*'"loggedIn":true'*) [ -n "$p" ] && { l=$("$c" mcp list 2>/dev/null | grep -i -F -- "$p"); m=$(printf '%s\\n' "$l" | grep -i -m1 'connected$' || printf '%s\\n' "$l" | head -1); } ;; esac
  printf '%s\\t%s\\t%s\\n' "$d" "$s" "$m"
done`;
const statusPs = (dirs, p) => `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$c = (Get-Command claude -ErrorAction SilentlyContinue).Source; if (-not $c) { $c = Join-Path $HOME '.local\\bin\\claude.exe' }
if (-not (Test-Path -LiteralPath $c)) { exit 0 }
$p = ${psQuote(p)}
foreach ($d in @(${dirs.map(psQuote).join(", ")})) {
  if (-not $d) { Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue } elseif (Test-Path -LiteralPath $d -PathType Container) { $env:CLAUDE_CONFIG_DIR = $d } else { continue }
  $s = (& $c auth status 2>$null) -join ''; $m = ''
  if ($p -and $s -match '"loggedIn":\\s*true') { $l = @(& $c mcp list 2>$null | Select-String -SimpleMatch $p | % Line); $m = "$(@($l | ? { $_ -match 'connected\\s*$' }) + $l | Select-Object -First 1)" }
  "$d\`t$s\`t$m"
}`;

// [{ dir ("" = default), path (the folder, ~/.claude for the default), label (the organisation, else the folder's
// name), org, logged, expiresAt (ms, or null), mcp (with opts.mcp: the connector's line, "" when it has none) }].
// [] when Claude Code isn't installed. opts.extra: other folders (a setting); opts.mcp: a connector name to look for
// (`claude mcp list` takes seconds: ask it of one account, with opts.dirs); opts.dirs: only these accounts ("" = default).
export async function claudeAccounts({ extra = [], mcp = "", dirs = null, timeout = 180000 } = {}) {
  const h = home();
  dirs = dirs ? dirs.map((d) => (keyOf(d, h) ? d : "")) : await accountDirs(extra);
  const r = await (windows()
    ? exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", statusPs(dirs, mcp)], { timeout })
    : exec("sh", ["-c", STATUS_SH, "sh", mcp, ...dirs], { timeout })).catch(() => ({ stdout: "" }));
  const out = [];
  for (const line of r.stdout.split(/\r?\n/).filter(Boolean)) {
    const [dir, status, found = ""] = line.split("\t");
    let st = {};
    try { st = JSON.parse(status); } catch {}
    let org = st.orgName || null;
    if (!org) {
      try { org = JSON.parse(await readTextFile(dir ? `${dir}/.claude.json` : `${h}/.claude.json`))?.oauthAccount?.organizationName || null; } catch {}
    }
    const path = dir || `${h}/.claude`, expires = Date.parse(st.loginExpiresAt ?? "");
    out.push({ dir, path, label: org ?? path.split(/[\\/]/).pop(), org, logged: st.loggedIn === true, expiresAt: Number.isNaN(expires) ? null : expires,
      ...(mcp ? { mcp: found.trim() } : {}) });
  }
  return out;
}

// sh that runs the rest under an account, whatever the profile exported: `${useAccountSh('"$1"')}; claude …`.
export const useAccountSh = (v) => `if [ -n ${v} ]; then export CLAUDE_CONFIG_DIR=${v}; else unset CLAUDE_CONFIG_DIR; fi`;

// A terminal tab that signs the account in again, opened in the account's folder. The account is set in the command
// (no profile loaded on Windows), so a profile that picks the account by folder can't swap it.
const SIGN_IN_SH = `${useAccountSh('"$1"')}; c=$(command -v claude || echo "$HOME/.local/bin/claude"); exec "$c" auth login`;
export const signInArgv = (dir, win = windows()) => (win
  ? ["powershell", "-NoProfile", "-Command", `${dir ? `$env:CLAUDE_CONFIG_DIR = ${psQuote(dir)}` : "Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue"}; claude auth login`]
  : ["sh", "-c", SIGN_IN_SH, "sh", dir ?? ""]);
export const signIn = (dir) => run("terminal.open", { argv: signInArgv(dir), folder: dir || home(), name: "Claude" });
