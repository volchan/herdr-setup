import { exec, readTextFile, writeTextFile, home, appHome, window, run } from "herdr";

// Claude Code's accounts on this computer, the same list in every mod (mods can't import each other: edit
// lib/claude-accounts.js, then run bin/herdr-sync-helpers). The installer finds the same one (configure.py, claude_dirs).
// An account is a config folder. dir "" is the default one (~/.claude, CLAUDE_CONFIG_DIR unset: setting it to ~/.claude
// is another login on macOS), else the folder Claude Code runs with in CLAUDE_CONFIG_DIR. Found, without duplicates:
// ~/.claude, each ~/.claude-* holding a .claude.json, each folder a shell profile or programs.json sets
// CLAUDE_CONFIG_DIR to (a hook by folder, an alias, an `env CLAUDE_CONFIG_DIR=… claude` agent), and the extra ones given.
// Rules by folder (Volchan's Herd › Claude accounts): each machine keeps its own in RULES, with a generated sh (or
// PowerShell) file beside it that one marked line at the top of ~/.zshenv, ~/.bashrc and a login file (or the PowerShell
// profiles) sources. It defines claude(), which picks the account of the current folder (the deepest rule, then the
// default) unless CLAUDE_CONFIG_DIR came from elsewhere, and runs once when the shell starts, so agents Herdr starts in a
// folder (menus, Revive) get it too. ponytail: fish isn't covered; add a conf.d file if someone needs it.

/**
 * @typedef {object} ClaudeAccount one Claude Code login on this computer
 * @property {string} dir "" for the default one (CLAUDE_CONFIG_DIR unset), else its config folder
 * @property {string} path the folder (~/.claude for the default)
 * @property {string} label the organisation, else the folder's name
 * @property {string | null} org
 * @property {boolean} logged signed in
 * @property {number | null} expiresAt when the login ends (ms)
 * @property {string} [mcp] with opts.mcp: the connector's `claude mcp list` line, "" when it has none
 */
/** @typedef {{ loggedIn?: boolean, orgName?: string, loginExpiresAt?: string }} AuthStatus `claude auth status`'s JSON (what is read of it) */
/** A rule: agents started in folder (or below) run on account dir ("" = the default one); label: the account's, for when it isn't found. @typedef {{ folder: string, dir: string, label?: string }} AccountRule */
/** RULES as read: the default account ("" = ~/.claude) and the rules. @typedef {{ default: string, rules: AccountRule[] }} AccountRules */
/** The account a folder gets: from a rule, else the default. @typedef {{ level: "rule" | "default", rule: AccountRule | null, dir: string }} RuleHit */
/** Where it runs: on that machine (a space's `machine`), this one by default. @typedef {{ on?: string | null }} OnOpts */

/** @returns {boolean} */
const windows = () => window()?.platform === "windows";

// Relative to the home. ponytail: a Documents folder moved elsewhere (OneDrive) hides the PowerShell profiles; add
// [Environment]::GetFolderPath('MyDocuments') if someone needs it.
/** @type {string[]} */
export const PROFILES = [".zshrc", ".zprofile", ".zshenv", ".bashrc", ".bash_profile", ".profile", ".config/fish/config.fish",
  ".config/powershell/Microsoft.PowerShell_profile.ps1", "Documents/PowerShell/Microsoft.PowerShell_profile.ps1",
  "Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1"];

// `CLAUDE_CONFIG_DIR=x` (sh, env, programs.json), `set -gx CLAUDE_CONFIG_DIR x` (fish), `$env:CLAUDE_CONFIG_DIR = 'x'`
// (PowerShell); not `$CLAUDE_CONFIG_DIR` or `${CLAUDE_CONFIG_DIR…}`, which read it.
const SETS = /(?<![\w${])CLAUDE_CONFIG_DIR(?:[ \t]*=[ \t]*|[ \t]+)(?:"([^"\n]*)"|'([^'\n]*)'|([^\s"';|&)]+))/g;

/**
 * A folder as written there, with the home put in; null when it can't be told here (another variable, relative).
 * @param {unknown} raw
 * @param {string} [h] the home
 * @returns {string | null}
 */
export const expandDir = (raw, h = home()) => {
  const d = String(raw).trim().replace(/^~(?=$|[\\/])/, h).replace(/\$\{HOME\}|\$HOME\b|\$env:(?:HOME|USERPROFILE)\b|%USERPROFILE%/gi, h);
  return /[$%`]/.test(d) || !/^(\/|[a-z]:[\\/]|\\\\)/i.test(d) ? null : d.replace(/(?<=.)[\\/]+$/, "");
};

/**
 * The folders these texts set CLAUDE_CONFIG_DIR to, in order (commented lines left out).
 * @param {(string | null | undefined)[]} texts
 * @param {string} [h] the home
 * @returns {string[]}
 */
export const dirsIn = (texts, h = home()) => texts.flatMap((text) => String(text ?? "").split("\n").filter((l) => !/^\s*#/.test(l))
  .flatMap((l) => [...l.matchAll(SETS)].map((m) => expandDir(m[1] ?? m[2] ?? m[3], h)))).filter(Boolean);

/**
 * The account a folder is: "" for ~/.claude (however written), else the folder.
 * @param {string | null | undefined} d
 * @param {string} [h] the home
 * @param {boolean} [win] compared without case
 * @returns {string}
 */
const keyOf = (d, h = home(), win = windows()) => {
  /** @type {(s: string) => string} */
  const k = (s) => { const v = String(s ?? "").replace(/\\/g, "/").replace(/(?<=.)\/+$/, ""); return win ? v.toLowerCase() : v; };
  return !d || k(d) === k(`${h}/.claude`) ? "" : k(d);
};
/** @type {(a: string | null | undefined, b: string | null | undefined) => boolean} */
export const sameAccount = (a, b) => keyOf(a) === keyOf(b);
/** @type {<A extends { dir: string } = ClaudeAccount>(accounts: A[], dir: string | null | undefined) => A | null} */
export const findAccount = (accounts, dir) => accounts.find((a) => sameAccount(a.dir, dir)) ?? null;

/** @type {Record<string, string>} */
const homes = {};
/**
 * That machine's home (asked once per machine), this one's without `on`; null when it has no sh or doesn't answer.
 * @param {string | null | undefined} on
 * @returns {Promise<string | null>}
 */
export async function homeOf(on) {
  if (!on) return home();
  if (!homes[on]) {
    const r = await exec("sh", ["-c", 'printf %s "$HOME"'], { on, timeout: 15000 }).catch(() => /** @type {null} */ (null));
    if (r?.code === 0 && r.stdout.startsWith("/")) homes[on] = r.stdout;
  }
  return homes[on] ?? null;
}

/**
 * The folders to ask about, without duplicates: the default one, then ~/.claude-*, the profiles, programs.json, the
 * rules by folder, extra. on: another machine's (macOS or Linux: its home, sh).
 * @param {string[]} [extra]
 * @param {OnOpts} [opts]
 * @returns {Promise<string[]>}
 */
export async function accountDirs(extra = [], { on = null } = {}) {
  const h = await homeOf(on), win = !on && windows();
  if (!h) return [];
  const listed = await (win
    ? exec("powershell", ["-NoProfile", "-NonInteractive", "-Command",
      "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); Get-ChildItem -LiteralPath $HOME -Directory -Force -Filter '.claude-*' | ? { Test-Path -LiteralPath (Join-Path $_.FullName '.claude.json') } | % FullName"], { timeout: 20000 })
    : exec("sh", ["-c", 'for d in "$HOME"/.claude-*; do [ -f "$d/.claude.json" ] && printf "%s\\n" "$d"; done; true'], { on, timeout: 20000 })).catch(() => ({ stdout: "" }));
  const files = [`${h}/${RULES}`, ...PROFILES.map((p) => `${h}/${p}`), `${on ? `${h}/.config/herdr-app` : appHome()}/programs.json`];
  const [rules, ...texts] = await Promise.all(files.map((p) => readTextFile(p, { on }).catch(() => /** @type {null} */ (null))));
  const cfg = parseRules(rules), seen = new Set(), out = [];
  for (const d of ["", ...listed.stdout.split(/\r?\n/).filter(Boolean), ...dirsIn(texts, h), cfg.default, ...cfg.rules.map((r) => r.dir), ...extra.map((e) => expandDir(e, h)).filter(Boolean)]) {
    const k = keyOf(d, h, win);
    if (!seen.has(k)) { seen.add(k); out.push(k ? d : ""); }
  }
  return out;
}

/** @type {(s: string) => string} a PowerShell single-quoted string (the curly quotes PowerShell also ends one on, doubled) */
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
/** @type {(dirs: string[], p: string) => string} */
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
// opts.on: another machine's accounts (macOS or Linux), [] when it has no sh or doesn't answer.
/**
 * @param {{ extra?: string[], mcp?: string, dirs?: string[] | null, timeout?: number, on?: string | null }} [opts]
 * @returns {Promise<ClaudeAccount[]>}
 */
export async function claudeAccounts({ extra = [], mcp = "", dirs = null, timeout = 180000, on = null } = {}) {
  const h = await homeOf(on), win = !on && windows();
  if (!h) return [];
  dirs = dirs ? dirs.map((d) => (keyOf(d, h, win) ? d : "")) : await accountDirs(extra, { on });
  const r = await (win
    ? exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", statusPs(dirs, mcp)], { timeout })
    : exec("sh", ["-c", STATUS_SH, "sh", mcp, ...dirs], { on, timeout })).catch(() => ({ stdout: "" }));
  /** @type {ClaudeAccount[]} */
  const out = [];
  for (const line of r.stdout.split(/\r?\n/).filter(Boolean)) {
    const [dir, status, found = ""] = line.split("\t");
    /** @type {AuthStatus} */
    let st = {};
    try { st = JSON.parse(status); } catch {}
    let org = st.orgName || null;
    if (!org) {
      try { org = JSON.parse(await readTextFile(dir ? `${dir}/.claude.json` : `${h}/.claude.json`, { on }))?.oauthAccount?.organizationName || null; } catch {}
    }
    const path = dir || `${h}/.claude`, expires = Date.parse(st.loginExpiresAt ?? "");
    out.push({ dir, path, label: org ?? path.split(/[\\/]/).pop(), org, logged: st.loggedIn === true, expiresAt: Number.isNaN(expires) ? null : expires,
      ...(mcp ? { mcp: found.trim() } : {}) });
  }
  return out;
}

// sh that runs the rest under an account, whatever the profile exported: `${useAccountSh('"$1"')}; claude …`.
/** @type {(v: string) => string} */
export const useAccountSh = (v) => `if [ -n ${v} ]; then export CLAUDE_CONFIG_DIR=${v}; else unset CLAUDE_CONFIG_DIR; fi`;

// A terminal tab that signs the account in again, opened in the account's folder. The account is set in the command
// (no profile loaded on Windows), so a profile that picks the account by folder can't swap it.
const SIGN_IN_SH = `${useAccountSh('"$1"')}; c=$(command -v claude || echo "$HOME/.local/bin/claude"); exec "$c" auth login`;
/** @type {(dir: string | null, win?: boolean) => string[]} */
export const signInArgv = (dir, win = windows()) => (win
  ? ["powershell", "-NoProfile", "-Command", `${dir ? `$env:CLAUDE_CONFIG_DIR = ${psQuote(dir)}` : "Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue"}; claude auth login`]
  : ["sh", "-c", SIGN_IN_SH, "sh", dir ?? ""]);
/** @type {(dir: string | null) => null} */
export const signIn = (dir) => run("terminal.open", { argv: signInArgv(dir), folder: dir || home(), name: "Claude" });

// ---------- rules by folder ----------

// Relative to the machine's home.
export const RULES = ".local/state/herdr/claude-accounts.json";
const SH_FILE = ".local/state/herdr/claude-accounts.sh", PS_FILE = ".local/state/herdr/claude-accounts.ps1";
export const MARK = "# herdr claude accounts";
export const HOOK_SH = `[ -f "$HOME/${SH_FILE}" ] && . "$HOME/${SH_FILE}" ${MARK}`;
export const HOOK_PS = `if (Test-Path "$HOME\\${PS_FILE.replace(/\//g, "\\")}") { . "$HOME\\${PS_FILE.replace(/\//g, "\\")}" } ${MARK}`;
const PS_PROFILES = ["Documents/PowerShell/Microsoft.PowerShell_profile.ps1", "Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1"];

/** @param {string} p @returns {boolean} */
export const winPath = (p) => /^[a-z]:[\\/]/i.test(p);
/** A folder compared: forward slashes, no trailing one, lower case on Windows. @param {string} p @returns {string} */
export const norm = (p) => { let s = String(p).replace(/\\/g, "/"); if (s.length > 1) s = s.replace(/\/+$/, "") || "/"; return winPath(p) ? s.toLowerCase() : s; };
/** @param {string} folder @param {string} top @returns {boolean} */
export const within = (folder, top) => { const f = norm(folder), r = norm(top); return f === r || f.startsWith(r === "/" ? "/" : `${r}/`); };
/** @param {string} f @returns {number} */
export const depth = (f) => norm(f).split("/").filter(Boolean).length;
/** @param {string} f @returns {boolean} */
export const absolute = (f) => !/[\x00-\x1f\x7f]/.test(f) && (f.startsWith("/") || winPath(f));

/**
 * RULES's text as used: absolute folders, accounts "" or absolute.
 * @param {string | null | undefined} raw
 * @returns {AccountRules}
 */
export function parseRules(raw) {
  /** @type {{ default?: unknown, rules?: unknown } | null} */
  let c = null;
  try { c = JSON.parse(raw ?? ""); } catch {}
  const ok = (/** @type {unknown} */ d) => typeof d === "string" && (d === "" || absolute(d));
  const rules = Array.isArray(c?.rules) ? /** @type {Partial<AccountRule>[]} */ (c.rules) : [];
  return { default: ok(c?.default) ? /** @type {string} */ (c.default) : "",
    rules: rules.filter((r) => typeof r?.folder === "string" && absolute(r.folder) && ok(r.dir))
      .map((r) => ({ folder: r.folder, dir: r.dir, ...(r.label ? { label: String(r.label) } : {}) })) };
}

/** The rules, deepest folder first (same depth: as written). @param {AccountRules} cfg @returns {AccountRule[]} */
const deepestFirst = (cfg) => [...cfg.rules].sort((a, b) => depth(b.folder) - depth(a.folder));

/**
 * The account an agent started in folder gets: the deepest rule above it, else the default.
 * @param {AccountRules} cfg
 * @param {string | null | undefined} folder
 * @returns {RuleHit}
 */
export function ruleFor(cfg, folder) {
  const rule = folder ? deepestFirst(cfg).find((r) => within(folder, r.folder)) ?? null : null;
  return rule ? { level: "rule", rule, dir: rule.dir } : { level: "default", rule: null, dir: cfg.default };
}

/** @type {(s: string) => string} a sh single-quoted string */
const shQuote = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;

/**
 * The sh file (zsh, bash, dash) for the Unix rules: claude() and the account of the current folder, set at load.
 * Shells a running Claude Code starts (CLAUDECODE=1: status line, hooks, Bash tool) keep its account, whatever their folder.
 * @param {AccountRules} cfg
 * @returns {string}
 */
export function shellOf(cfg) {
  const arms = deepestFirst(cfg).filter((r) => !winPath(r.folder)).map((r) => `    ${shQuote(`${norm(r.folder).replace(/\/$/, "")}/`)}*) __herdr_d=${shQuote(r.dir)} ;;`);
  return `# Volchan's Herd › Claude accounts writes this file from claude-accounts.json: changes here are lost.
__herdr_claude_account() {
  if [ -n "\${CLAUDECODE-}" ]; then return 0; fi
  if [ -n "\${CLAUDE_CONFIG_DIR+x}" ] && [ "$CLAUDE_CONFIG_DIR" != "\${__HERDR_CLAUDE_DIR-}" ]; then return 0; fi
  case "$(pwd -P 2>/dev/null)/" in
${[...arms, `    *) __herdr_d=${shQuote(winPath(cfg.default) ? "" : cfg.default)} ;;`].join("\n")}
  esac
  if [ -n "$__herdr_d" ]; then CLAUDE_CONFIG_DIR=$__herdr_d; export CLAUDE_CONFIG_DIR; else unset CLAUDE_CONFIG_DIR; fi
  __HERDR_CLAUDE_DIR=\${CLAUDE_CONFIG_DIR-}; export __HERDR_CLAUDE_DIR; unset __herdr_d
}
claude() { __herdr_claude_account; command claude "$@"; }
__herdr_claude_account
`;
}

/**
 * The PowerShell file for the Windows rules (compared without case, the folder's wildcards escaped).
 * @param {AccountRules} cfg
 * @returns {string}
 */
export function psOf(cfg) {
  const pat = (/** @type {string} */ f) => psQuote(`${f.replace(/\//g, "\\").replace(/\\+$/, "").replace(/[`*?[\]]/g, "`$&")}\\*`);
  const arms = deepestFirst(cfg).filter((r) => winPath(r.folder)).map((r, i) => `  ${i ? "elseif" : "if"} ($p -like ${pat(r.folder)}) { $d = ${psQuote(r.dir)} }`);
  return `# Volchan's Herd › Claude accounts writes this file from claude-accounts.json: changes here are lost.
function global:__HerdrClaudeAccount {
  if ($env:CLAUDECODE) { return }
  if ($env:CLAUDE_CONFIG_DIR -and $env:CLAUDE_CONFIG_DIR -ne $env:__HERDR_CLAUDE_DIR) { return }
  $p = "$((Get-Location).ProviderPath)\\"
  $d = ${psQuote(winPath(cfg.default) ? cfg.default : "")}
${arms.join("\n")}
  if ($d) { $env:CLAUDE_CONFIG_DIR = $d } else { Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue }
  $env:__HERDR_CLAUDE_DIR = $d
}
function global:claude {
  __HerdrClaudeAccount
  $c = Get-Command claude -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { & $c.Source @args } else { Write-Error "claude: not found" }
}
__HerdrClaudeAccount
`;
}

/**
 * The rules of a machine (this one by default): the text as read (null: none) and what is used of it.
 * @param {OnOpts} [opts]
 * @returns {Promise<{ raw: string | null, cfg: AccountRules }>}
 */
export async function readRules({ on = null } = {}) {
  const h = await homeOf(on);
  const raw = h ? await readTextFile(`${h}/${RULES}`, { on }).catch(() => /** @type {null} */ (null)) : null;
  return { raw, cfg: parseRules(raw) };
}

/**
 * A folder as that machine names it for good (symbolic links followed); null when it isn't one there.
 * @param {string} folder
 * @param {OnOpts} [opts]
 * @returns {Promise<string | null>}
 */
export async function realFolder(folder, { on = null } = {}) {
  if (!on && windows()) {
    const r = await exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); (Resolve-Path -LiteralPath ${psQuote(folder)} -ErrorAction Stop).ProviderPath`], { timeout: 20000 }).catch(() => /** @type {null} */ (null));
    return r?.code === 0 && r.stdout.trim() ? norm(r.stdout.trim()) : null;
  }
  const r = await exec("sh", ["-c", 'cd -- "$1" 2>/dev/null && pwd -P', "sh", folder], { on, timeout: 20000 }).catch(() => /** @type {null} */ (null));
  return r?.code === 0 && r.stdout.trim().startsWith("/") ? r.stdout.trim() : null;
}

// The rules file and the sh file, written through temp files; the marked line put first in ~/.zshenv, in ~/.bashrc
// (when there is one or bash is the shell) and the first login file bash reads, where it isn't yet. An rc file is
// rewritten in place (cat >), which keeps a symbolic link to managed dotfiles.
const WRITE_SH = `d="$HOME/.local/state/herdr"; line=$3; mark=$4; mkdir -p "$d" || exit 1
printf '%s' "$1" > "$d/.claude-accounts.json.tmp" && mv -f "$d/.claude-accounts.json.tmp" "$d/claude-accounts.json" || exit 1
printf '%s' "$2" > "$d/.claude-accounts.sh.tmp" && mv -f "$d/.claude-accounts.sh.tmp" "$d/claude-accounts.sh" || exit 1
add() {
  grep -qF "$mark" "$1" 2>/dev/null && return 0
  { printf '%s\\n' "$line"; cat "$1" 2>/dev/null || :; } > "$d/.rc.tmp" && cat "$d/.rc.tmp" > "$1"; r=$?; rm -f "$d/.rc.tmp"; return $r
}
add "$HOME/.zshenv" || exit 1
if [ -f "$HOME/.bashrc" ] || [ "\${SHELL##*/}" = bash ]; then add "$HOME/.bashrc" || exit 1; fi
for f in .bash_profile .bash_login .profile; do if [ -f "$HOME/$f" ]; then add "$HOME/$f" || exit 1; break; fi; done`;

/**
 * Writes a machine's rules (this one by default) and what applies them; rejects when it couldn't.
 * @param {AccountRules} cfg
 * @param {OnOpts} [opts]
 * @returns {Promise<void>}
 */
export async function writeRules(cfg, { on = null } = {}) {
  const json = `${JSON.stringify({ default: cfg.default, rules: cfg.rules }, null, 2)}\n`;
  if (on || !windows()) {
    const r = await exec("sh", ["-c", WRITE_SH, "sh", json, shellOf(cfg), HOOK_SH, MARK], { on, timeout: 30000 });
    if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
    return;
  }
  const h = home(), dirs = [`${h}/.local/state/herdr`, ...PS_PROFILES.map((p) => `${h}/${p.replace(/\/[^/]+$/, "")}`)];
  await exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", `New-Item -ItemType Directory -Force -Path ${dirs.map(psQuote).join(", ")} | Out-Null`], { timeout: 20000 });
  /** @type {(p: string, text: (old: string | null) => string | null) => Promise<void>} */
  const put = async (p, text) => { const old = await readTextFile(p).catch(() => /** @type {null} */ (null)), next = text(old); if (next !== null) await writeTextFile(p, next, old); };
  await put(`${h}/${RULES}`, () => json);
  // PowerShell 5.1 reads a file without a BOM as ANSI.
  await put(`${h}/${PS_FILE}`, () => `\uFEFF${psOf(cfg)}`);
  for (const p of PS_PROFILES) await put(`${h}/${p}`, (old) => (old?.includes(MARK) ? null : `\uFEFF${HOOK_PS}\r\n${(old ?? "").replace(/^\uFEFF/, "")}`));
}

// ---------- other ways that pick an account ----------

/**
 * Something else that picks the Claude Code account. kind: direnv, mise, hook (a profile's hook by folder), tool (one
 * that picks by folder: kept), swapper (swaps who is signed in: warned about), cca (the Claude Accounts mod), alias (by
 * command), export (one value for every shell). folders: what it sets per folder, when it can be read (copied into
 * rules on demand); shellOnly: it acts only in an interactive shell, so agents Herdr starts itself skip it.
 * @typedef {object} OtherWay
 * @property {"direnv" | "mise" | "hook" | "tool" | "swapper" | "cca" | "alias" | "export"} kind
 * @property {string} tool its name (the command, "direnv", the alias names for alias)
 * @property {string[]} where the files (or folders) it was found in
 * @property {AccountRule[] | null} folders
 * @property {string | null} [fallback] a hook's account for the other folders ("" = the default one)
 * @property {boolean} shellOnly
 */

// Tools that pick by folder in a shell, and swappers (they change who is signed in to a config folder).
const BY_FOLDER = ["csw", "claudenv", "claude-profile", "claude-code-profiles", "cloak", "claudewho"];
const SWAPPERS = ["cswap", "ccswap", "caam", "aisw"];
// One line per finding: kind, file, the line that sets it (direnv's allowed .envrc files, mise's trusted configs), the
// commands found, the Claude Accounts mod's folder.
const WAYS_SH = `PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
grab() { grep -E 'CLAUDE_CONFIG_DIR' "$2" 2>/dev/null | while IFS= read -r l; do printf '%s\\t%s\\t%s\\n' "$1" "$2" "$l"; done; }
for f in "\${XDG_DATA_HOME:-$HOME/.local/share}"/direnv/allow/*; do [ -f "$f" ] || continue; e=$(head -n 1 "$f"); [ -f "$e" ] && grab direnv "$e"; done
for f in "$HOME"/.local/state/mise/trusted-configs/*; do [ -e "$f" ] || continue; r=$(readlink "$f" 2>/dev/null || printf %s "$f"); grab mise "$r"; done
for t in ${[...BY_FOLDER, ...SWAPPERS].join(" ")}; do command -v "$t" >/dev/null 2>&1 && printf 'cmd\\t%s\\t\\n' "$t"; done
[ -d "$HOME/.claude-accounts" ] && printf 'cca\\t%s\\t\\n' "$HOME/.claude-accounts"
true`;

/**
 * A line's account: "" for unset or ~/.claude, the folder it sets, null when it can't be told.
 * @param {string} line
 * @param {string} h the home
 * @returns {string | null}
 */
const lineDir = (line, h) => {
  if (/\bunset\s+CLAUDE_CONFIG_DIR\b|set\s+-e\s+CLAUDE_CONFIG_DIR|Remove-Item\s+Env:CLAUDE_CONFIG_DIR/.test(line)) return "";
  const d = dirsIn([line], h)[0];
  return d ? (keyOf(d, h, false) ? d : "") : null;
};

// The folder a config sits in, for a mise file (~/x/.mise.toml, ~/x/.config/mise.toml, ~/x/mise/config.toml…).
/** @param {string} f @returns {string} */
const configFolder = (f) => f.replace(/\/[^/]+$/, "").replace(/\/(\.config\/mise|\.mise|\.config|mise)$/, "");

/**
 * A case "$PWD" hook's arms, read when simple: `pattern[|pattern]) unset… | export CLAUDE_CONFIG_DIR=…`; `*)` is the
 * fallback. ponytail: a pattern like ~/perso* becomes the folder ~/perso (it also matches ~/personal); read by hand
 * past that.
 * @param {string} text
 * @param {string} h the home
 * @returns {{ folders: AccountRule[], fallback: string | null }}
 */
export function caseArms(text, h) {
  /** @type {AccountRule[]} */
  const folders = [];
  /** @type {string | null} */
  let fallback = null, inside = false;
  for (const line of text.split("\n")) {
    if (/\bcase\s+"?\$\{?PWD\}?"?\s+in\b/.test(line)) { inside = true; continue; }
    if (!inside) continue;
    if (/^\s*esac\b/.test(line)) { inside = false; continue; }
    const m = line.match(/^\s*\(?([^)]+)\)\s*(.*?);;/);
    const dir = m ? lineDir(m[2], h) : null;
    if (dir === null) continue;
    for (const raw of m[1].split("|").map((p) => p.trim().replace(/["']/g, ""))) {
      if (raw === "*") { fallback = dir; continue; }
      const f = raw.replace(/^~(?=\/|$)/, h).replace(/\$\{HOME\}|\$HOME\b/g, h).replace(/\*$/, "").replace(/(?<=.)\/+$/, "");
      if (f.startsWith("/") && !/[*?[\]$]/.test(f) && !folders.some((x) => x.folder === f)) folders.push({ folder: f, dir });
    }
  }
  return { folders, fallback };
}

/**
 * What the profiles tell: a hook by folder (with its arms), aliases by command, one export for every shell, tools named.
 * @param {{ file: string, text: string | null }[]} profiles
 * @param {string} h the home
 * @returns {OtherWay[]}
 */
export function profileWays(profiles, h) {
  /** @type {OtherWay[]} */
  const out = [];
  /** @type {string[]} */
  const aliases = [];
  /** @type {string[]} */
  const aliasFiles = [];
  for (const { file, text } of profiles) {
    if (!text || !text.includes("CLAUDE_CONFIG_DIR") && !/\b(csw hook|claudenv|\.claude-profile|cloak)\b/.test(text)) continue;
    const lines = text.split("\n").filter((l) => !/^\s*#/.test(l)), short = file.replace(h, "~");
    for (const l of lines) {
      const a = l.match(/^\s*alias\s+([\w.-]+)=.*CLAUDE_CONFIG_DIR/);
      if (a) { aliases.push(a[1]); if (!aliasFiles.includes(short)) aliasFiles.push(short); }
    }
    const body = lines.filter((l) => !/^\s*alias\s/.test(l)).join("\n");
    if (/CLAUDE_CONFIG_DIR/.test(body) && /\b(chpwd|precmd|PROMPT_COMMAND|function\s+prompt)\b|case\s+"?\$\{?PWD/.test(body)) {
      const { folders, fallback } = caseArms(body, h);
      out.push({ kind: "hook", tool: "hook", where: [short], folders: folders.length ? folders : null, fallback, shellOnly: true });
    } else if (lines.some((l) => /^(export\s+|set\s+-gx\s+|\$env:)?CLAUDE_CONFIG_DIR\s*=?\s*\S/.test(l))) {
      out.push({ kind: "export", tool: "export", where: [short], folders: null, shellOnly: false });
    }
    for (const [re, tool] of /** @type {[RegExp, string][]} */ ([[/\bcsw hook\b/, "csw"], [/\bclaudenv\b/, "claudenv"], [/\.claude-profile\b/, "claude-code-profiles"], [/\bcloak\b/, "cloak"]])) {
      if (re.test(body)) out.push({ kind: "tool", tool, where: [short], folders: null, shellOnly: true });
    }
  }
  if (aliases.length) out.push({ kind: "alias", tool: aliases.join(", "), where: aliasFiles, folders: null, shellOnly: false });
  return out;
}

/**
 * The findings of WAYS_SH, merged by tool (one direnv for every .envrc, one entry per command).
 * @param {string} stdout
 * @param {string} h the home
 * @returns {OtherWay[]}
 */
export function parseWays(stdout, h) {
  /** @type {Map<string, OtherWay>} */
  const by = new Map();
  for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
    const [kind, where = "", raw = ""] = line.split("\t");
    if (kind === "direnv" || kind === "mise") {
      const w = by.get(kind) ?? { kind, tool: kind, where: [], folders: [], shellOnly: true };
      const folder = kind === "direnv" ? where.replace(/\/[^/]+$/, "") : configFolder(where), dir = lineDir(raw, h);
      if (!w.where.includes(where.replace(h, "~"))) w.where.push(where.replace(h, "~"));
      if (dir !== null && folder.startsWith("/") && !w.folders.some((f) => f.folder === folder)) w.folders.push({ folder, dir });
      by.set(kind, w);
    } else if (kind === "cmd") {
      const swapper = SWAPPERS.includes(where), tool = where === "claude-profile" ? "claude-code-profiles" : where;
      if (!by.has(tool)) by.set(tool, { kind: swapper ? "swapper" : "tool", tool, where: [], folders: null, shellOnly: !swapper });
    } else if (kind === "cca") by.set("cca", { kind: "cca", tool: "Claude Accounts", where: [where.replace(h, "~")], folders: null, shellOnly: false });
  }
  return [...by.values()];
}

/**
 * The other ways that pick an account on a machine (this one by default): direnv, mise, a profile's hook, tools by
 * folder, swappers, the Claude Accounts mod, aliases, a global export. On Windows: what the profiles say.
 * @param {OnOpts} [opts]
 * @returns {Promise<OtherWay[]>}
 */
export async function otherWays({ on = null } = {}) {
  const h = await homeOf(on);
  if (!h) return [];
  const files = PROFILES.map((p) => `${h}/${p}`);
  const texts = await Promise.all(files.map((f) => readTextFile(f, { on }).catch(() => /** @type {null} */ (null))));
  const found = !on && windows() ? [] : parseWays((await exec("sh", ["-c", WAYS_SH], { on, timeout: 20000 }).catch(() => ({ stdout: "" }))).stdout, h);
  const profile = profileWays(files.map((file, i) => ({ file, text: texts[i] })), h);
  return [...found, ...profile.filter((p) => p.kind !== "tool" || !found.some((f) => f.tool === p.tool))];
}
