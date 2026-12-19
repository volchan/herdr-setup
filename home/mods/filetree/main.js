// filetree: an IDE-style file tree for any Herdr layout. A port of claude-code-filetree
// (MIT, Kurt Buhler): git status with line and file counts, a branch row, search across
// unopened folders, date or size column, keyboard navigation, previews, and Claude's reads,
// writes and git actions shimmering in the tree (fed by mods/filetree/bridge.ts).
// Layout-neutral: colors come from theme(), corners and header height from the shown
// layout's pane frame, fonts from settings().
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState, InputState, Input, Scrollbar, v_virtual_list, VirtualListScrollHandle, TextView } from "gpui-base";
import ICONS from "./icons.js"; // copied from the file-icons mod (mods cannot import across folders)
import { spaces, panes, agents, focused, exec, readTextFile, watchFolder, theme, settings, window, layout, home, appHome, props, run, notify, openOverlay, closeOverlay, shared, setShared } from "herdr";

const NAME = "filetree";
const ICON = (name) => `mods/${NAME}/${name}.svg`;
const ACTION_STATE = { running: "working", done: "success", failed: "failed" };
const ROW = 26;
const PER_FOLDER = 2000;
const FIND_LIMIT = 200;
const FLASH_MS = 2700, TINT_MS = 45000, RUNNING_MS = 600000, CHIP_MS = 45000;
const READ_REVEAL = 12, SEARCH_REVEAL = 60;
const PRUNE = [".git", "node_modules", "target", ".venv", "__pycache__", "dist", ".next"];
const HOME_PRUNE = ["Library", "AppData", ".Trash"];
const DEFAULTS = { activity: "reads and writes", follow: true, column: "date", open: "pane" };
// Reads write nothing under .git (no index refresh or lock, no fsmonitor cookie): the folder
// watch would see it, and every refresh would start the next one.
const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false"];
const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", cjs: "js", toml: "yaml", yml: "yaml", jsonc: "json", svelte: "html", vue: "html", htm: "html", sh: "bash", zsh: "bash" };
const RANK = { "?": 1, A: 2, C: 2, R: 3, T: 3, M: 3, D: 4, U: 5 };
// Natural order, case-insensitive ("file2" before "file10"); this runtime has no Intl.
const collator = {
  compare(a, b) {
    const x = a.toLowerCase().match(/\d+|\D+/g) ?? [], y = b.toLowerCase().match(/\d+|\D+/g) ?? [];
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
      if (x[i] === y[i]) continue;
      const nx = /^\d/.test(x[i]), ny = /^\d/.test(y[i]);
      if (nx && ny) return Number(x[i]) - Number(y[i]) || x[i].length - y[i].length;
      return x[i] < y[i] ? -1 : 1;
    }
    return x.length - y.length || (a < b ? -1 : a > b ? 1 : 0);
  },
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ── paths ──────────────────────────────────────────────────────────────────────────────
const dirOf = (rel) => (rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "");
const baseOf = (path) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;
const join = (root, rel) => (rel ? (/[\\/]$/.test(root) ? root + rel : `${root}/${rel}`) : root);
function ancestors(rel) {
  const out = [];
  for (let d = dirOf(rel); d; d = dirOf(d)) out.push(d);
  return out;
}
function relTo(root, abs) {
  if (!root || !abs) return null;
  const a = abs.replace(/\\/g, "/"), r = root.replace(/\\/g, "/").replace(/\/+$/, "");
  if (a === r) return "";
  return a.startsWith(r + "/") ? a.slice(r.length + 1) : null;
}
const stronger = (a, b) => (!a ? b : (RANK[b] ?? 0) > (RANK[a] ?? 0) ? b : a);

// ── formatting ─────────────────────────────────────────────────────────────────────────
function formatSize(bytes) {
  if (bytes == null || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["K", "M", "G", "T"];
  let v = bytes / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v < 100 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}
function stamp(ms) {
  if (!ms) return "";
  const d = new Date(ms), now = new Date(), p = (v) => String(v).padStart(2, "0");
  if (d.toDateString() === now.toDateString()) return `${p(d.getHours())}:${p(d.getMinutes())}`;
  const month = MONTHS[d.getMonth()];
  return d.getFullYear() === now.getFullYear() ? `${month} ${d.getDate()}` : `${month} ${d.getFullYear()}`;
}
function words(command) {
  const out = [];
  let word = null, quote = "";
  for (const ch of command) {
    if (quote) { if (ch === quote) quote = ""; else word = (word ?? "") + ch; }
    else if (ch === '"' || ch === "'") { quote = ch; word ??= ""; }
    else if (/\s/.test(ch)) { if (word !== null) out.push(word); word = null; }
    else word = (word ?? "") + ch;
  }
  if (word !== null) out.push(word);
  return out;
}

// ── the active setup's look ────────────────────────────────────────────────────────────
// Corners and header height follow the shown layout's pane frame, so the tree sits in
// whatever layout it is put in: square in a flush layout, rounded in a card layout.
function frameLook() {
  let pane = null;
  const walk = (n) => {
    if (!n || pane) return;
    if (n.content?.tab && n.content.pane) pane = n.content.pane;
    for (const c of n.children ?? []) walk(c);
  };
  try { walk(layout()); } catch {}
  const radius = Number(pane?.radius ?? 6);
  return { radius: Math.max(0, Math.min(6, Number.isFinite(radius) ? radius : 6)), header: Math.max(26, Math.min(40, Number(pane?.header?.height) || 30)) };
}
// A theme color at some opacity, for tinted backgrounds. Themes may give #rgb, #rrggbb or
// #rrggbbaa; anything else is returned as is.
function alpha(color, a) {
  const hex = /^#([0-9a-f]{3})$/i.test(color ?? "") ? "#" + [...color.slice(1)].map((c) => c + c).join("") : color;
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex ?? "")) return color;
  return hex.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, "0");
}
// Writes are orange (ansi 3), modified is yellow (ansi 11), so the two never read alike.
const tones = (t) => ({ purple: t.ansi5, orange: t.ansi3, green: t.ansi2, teal: t.ansi6, blue: t.ansi4, red: t.ansi1, cyan: t.ansi14 ?? t.ansi6, yellow: t.ansi11 ?? t.ansi3 });
const gitColor = (t, s) => (!s ? null : s === "D" || s === "U" ? t.ansi1 : s === "?" || s === "A" || s === "C" ? t.ansi2 : s === "R" ? t.ansi4 : t.ansi11 ?? t.ansi3);
const KIND = { purple: "read", orange: "write", green: "commit" };
const VIEWS = [["tree", "Tree", "folder"], ["recent", "Recent", "clock"]];
function ago(ms) {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 10 ? "now" : s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}
// File and folder icons: Material Icon Theme, from the file-icons mod (icons.js copied here,
// the SVGs read from its icons/ folder), matched the way VS Code does. Names are compared in lower case; a
// path rule (".github/workflows") beats a name, a name beats an extension, the longest
// extension wins ("spec.ts" over "ts"). Light themes check the light table first.
const ICON_DIR = "mods/file-icons/icons";
const bare = (name) => name.replace(/^__(.+)__$/, "$1").replace(/^[._-]/, "");
const opened = (id) => (id.endsWith("_light") ? `${id.slice(0, -6)}-open_light` : `${id}-open`);
const lookup = (table, key, dark) => (dark ? undefined : ICONS.light[table][key]) ?? ICONS[table][key];
function fileIcon(path, dir, open, dark) {
  const parts = path.toLowerCase().split("/"), name = parts[parts.length - 1];
  const table = dir ? "folderNames" : "fileNames", find = (key) => lookup(table, key, dark) ?? (dir ? lookup(table, bare(key), dark) : undefined);
  let id;
  for (let i = 0; !id && i < parts.length - 1; i++) id = find(parts.slice(i).join("/"));
  if (dir) {
    id ??= find(name) ?? ICONS.folder;
    return `${ICON_DIR}/${open ? opened(id) : id}.svg`;
  }
  id ??= lookup(table, name, dark);
  for (let dot = name.indexOf("."); !id && dot !== -1; dot = name.indexOf(".", dot + 1)) id = lookup("fileExtensions", name.slice(dot + 1), dark);
  return `${ICON_DIR}/${id ?? ICONS.file}.svg`;
}

// ── where to look ──────────────────────────────────────────────────────────────────────
// The focused pane's folder; when the focused pane is a mod (this tree opened as a pane,
// say), the first terminal beside it.
function location() {
  const space = spaces().find((s) => s.active), f = focused();
  let pane = f?.pane ? panes().find((p) => p.pane === f.pane) : null;
  if (pane && !pane.terminal) pane = panes().find((p) => p.tab === pane.tab && p.terminal && p.cwd) ?? null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder || null, on, space: space?.id ?? null };
}
const windows = (on) => !on && window()?.platform === "windows";
// PowerShell also ends a quoted string at the typographic quotes U+2018-U+201B.
const psQuote = (s) => "'" + s.replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&") + "'";

async function listDir(path, on) {
  if (windows(on)) {
    const r = await exec("powershell", ["-NoProfile", "-Command", `& { param($p) @(Get-ChildItem -LiteralPath $p -Force -ErrorAction Stop | Where-Object Name -ne '.git' | Select-Object -First ${PER_FOLDER + 1} | ForEach-Object { $rp = [bool]($_.Attributes -band [IO.FileAttributes]::ReparsePoint); @{ name=$_.Name; dir=($_.PSIsContainer -and -not $rp); link=$rp; size=$(if ($_.PSIsContainer) {0} else {$_.Length}); mtime=[DateTimeOffset]::new($_.LastWriteTimeUtc).ToUnixTimeMilliseconds() } }) | ConvertTo-Json -Compress } ${psQuote(path)}`]);
    if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
    const raw = JSON.parse(r.stdout || "[]"), list = Array.isArray(raw) ? raw : [raw];
    return { entries: sortEntries(list.slice(0, PER_FOLDER)), more: list.length > PER_FOLDER };
  }
  const r = await exec("sh", ["-c", LIST_SH, NAME, path], { on });
  if (r.code === 3) throw new Error("Cannot open this folder");
  return parseList(r.stdout);
}
// One stat call for the folder: GNU's -c, else BSD's -f. "/" can't be in a name, so it splits.
const LIST_SH = `cd "$1" 2>/dev/null || exit 3; set --; for p in * .[!.]* ..?*; do [ -e "$p" ] || [ -L "$p" ] || continue; [ "$p" = .git ] && continue; set -- "$@" "$p"; [ $# -gt ${PER_FOLDER} ] && break; done; [ $# -eq 0 ] && exit 0; if stat -c %s . >/dev/null 2>&1; then stat -c '%F/%s/%Y/%n' -- "$@"; else stat -f '%HT/%z/%m/%N' -- "$@"; fi; exit 0`;
function parseList(stdout) {
  const list = [];
  for (const line of stdout.split("\n")) {
    const m = /^([^/]*)\/(\d+)\/(\d+)\/(.+)$/.exec(line);
    if (!m) continue;
    const kind = m[1].toLowerCase();
    list.push({ name: m[4], dir: kind === "directory", link: kind.includes("link"), size: Number(m[2]), mtime: Number(m[3]) * 1000 });
  }
  return { entries: sortEntries(list.slice(0, PER_FOLDER)), more: list.length > PER_FOLDER };
}
const sortEntries = (list) => list.sort((a, b) => Number(b.dir) - Number(a.dir) || collator.compare(a.name, b.name));

async function buildIndex(root, on) {
  const atHome = root === home() || root === "/";
  const depth = atHome ? 5 : 12;
  if (windows(on)) {
    const r = await exec("powershell", ["-NoProfile", "-Command", `& { param($p) $b = (Resolve-Path -LiteralPath $p).Path.TrimEnd('\\'); Get-ChildItem -LiteralPath $b -Recurse -Force -Depth ${depth} -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '[\\\\/](\\.git|node_modules|target|\\.venv|__pycache__|dist|\\.next)([\\\\/]|$)' } | Select-Object -First 40000 | ForEach-Object { $(if ($_.PSIsContainer) {'d'} else {'f'}) + ($_.FullName.Substring($b.Length + 1) -replace '\\\\', '/') } } ${psQuote(root)}`]);
    const dirs = new Set(), all = [];
    for (const line of r.stdout.split(/\r?\n/)) if (line.length > 1) { const rel = line.slice(1); all.push(rel); if (line[0] === "d") dirs.add(rel); }
    return { dirs, all };
  }
  const names = [...PRUNE, ...(atHome ? HOME_PRUNE : [])].map((n) => `-name '${n}'`).join(" -o ");
  const script = `cd "$1" || exit 3; find . -maxdepth ${depth} \\( ${names} \\) -prune -o -type d -print 2>/dev/null | head -n 20000; echo //; find . -maxdepth ${depth} \\( ${names} \\) -prune -o ! -type d -print 2>/dev/null | head -n 40000`;
  const r = await exec("sh", ["-c", script, NAME, root], { on });
  const dirs = new Set(), all = [];
  let inDirs = true;
  for (const line of r.stdout.split("\n")) {
    if (line === "//") { inDirs = false; continue; }
    if (!line.startsWith("./")) continue;
    const rel = line.slice(2);
    all.push(rel);
    if (inDirs) dirs.add(rel);
  }
  return { dirs, all };
}

// ── git ────────────────────────────────────────────────────────────────────────────────
const emptyGit = () => ({ top: "", prefix: "", branch: null, status: new Map(), files: new Map(), ignored: new Set(), untracked: new Set(), diff: new Map(), counts: new Map() });

function parseBranch(record) {
  const body = record.replace(/^## /, "");
  if (body.startsWith("HEAD (no branch)")) return { head: "detached", upstream: "", ahead: 0, behind: 0 };
  return {
    head: body.match(/^(?:No commits yet on |Initial commit on )?(.+?)(?:\.\.\.|\s|$)/)?.[1] ?? body,
    upstream: body.match(/\.\.\.(\S+)/)?.[1] ?? "",
    ahead: Number(body.match(/ahead (\d+)/)?.[1] ?? 0),
    behind: Number(body.match(/behind (\d+)/)?.[1] ?? 0),
  };
}

function setTop(git, stdout) {
  const [dir, prefix = ""] = stdout.split("\n");
  git.top = dir.trim(); git.prefix = prefix.trim();
}

function parseStatus(stdout, git) {
  const map = (p) => (p.startsWith(git.prefix) ? p.slice(git.prefix.length).replace(/\/$/, "") : null);
  const up = (rel, fn) => { for (const d of [...ancestors(rel), ""]) fn(d); };
  for (const rec of stdout.split("\0")) {
    if (rec.startsWith("## ")) { git.branch = parseBranch(rec); continue; }
    if (rec.length < 4) continue;
    const xy = rec.slice(0, 2), raw = rec.slice(3), rel = map(raw);
    if (!rel) continue;
    if (xy === "!!") { if (git.ignored.size < 5000) git.ignored.add(rel); continue; }
    const change = xy === "??" || (xy.includes("A") && !xy.includes("D")) ? 0 : xy.includes("D") && !xy.includes("U") ? 2 : 1;
    if (xy === "??" && raw.endsWith("/")) git.untracked.add(rel);
    else git.files.set(rel, change);
    up(rel, (d) => { const c = git.counts.get(d) ?? [0, 0, 0]; c[change]++; git.counts.set(d, c); });
    const letter = xy === "??" ? "?" : /U/.test(xy) || xy === "AA" || xy === "DD" ? "U" : ["D", "M", "R", "C", "A", "T"].find((c) => xy.includes(c)) ?? "";
    if (!letter) continue;
    git.status.set(rel, stronger(git.status.get(rel), letter));
    up(rel, (d) => git.status.set(d, stronger(git.status.get(d), letter)));
  }
}

function parseNumstat(stdout, git) {
  for (const rec of stdout.split("\0")) {
    const m = /^(-|\d+)\t(-|\d+)\t(.+)$/s.exec(rec);
    if (!m || !m[3].startsWith(git.prefix)) continue;
    const rel = m[3].slice(git.prefix.length), add = Number(m[1]) || 0, del = Number(m[2]) || 0;
    for (const d of [rel, ...ancestors(rel), ""]) { const v = git.diff.get(d) ?? [0, 0]; git.diff.set(d, [v[0] + add, v[1] + del]); }
  }
}

// A remote refresh in one exec: the listing of every open folder, then the git reads, each
// part closed by NUL, US and its exit code (stat lines hold no NUL, a -z record never starts with US).
const REMOTE_SH = `e() { printf '\\0\\037%s\\n' "$1"; }; g() { git ${READ.map((a) => `'${a}'`).join(" ")} "$@"; }; `
  + `for d; do (set -- "$d"; ${LIST_SH}); e $?; done; `
  + `cd "$1" 2>/dev/null && g rev-parse --show-toplevel --show-prefix; t=$?; e $t; [ $t -eq 0 ] || exit 0; `
  + `g status --porcelain=v1 -z -b --no-renames --untracked-files=normal -- .; e $?; `
  + `g rev-parse --verify -q HEAD >/dev/null && g diff HEAD --numstat -z --no-renames -- .; e $?`;

// ── opening files ──────────────────────────────────────────────────────────────────────
async function openExternal(abs) {
  const platform = window()?.platform;
  const r = platform === "macos" ? await exec("open", ["--", abs])
    : platform === "windows" ? await exec("powershell", ["-NoProfile", "-Command", `Invoke-Item -LiteralPath ${psQuote(abs)}`])
    : await exec("xdg-open", [abs]);
  if (r.code !== 0) throw new Error(r.stderr.trim() || "No app opens this file");
}
async function revealExternal(abs) {
  const platform = window()?.platform;
  if (platform === "macos") await exec("open", ["-R", "--", abs]);
  else if (platform === "windows") await exec("explorer.exe", [`/select,${abs.replace(/\//g, "\\")}`]);
  else await exec("xdg-open", [abs.replace(/\/[^/]*$/, "") || "/"]);
}
function copy(cx, text) {
  cx.write_to_clipboard(text);
  notify({ title: "Copied", body: text, level: "info", timeout: 2000 });
}
// Types "@path " into the agent of the shown tab, through the clipboard, then puts the
// clipboard back. The agent's pane takes the keyboard so the question can follow.
function sendToAgent(cx, abs) {
  const f = focused(), fp = f?.pane ? panes().find((p) => p.pane === f.pane) : null;
  const inTab = agents().filter((a) => a.tab === f?.tab);
  const address = (fp?.status && fp.terminal) || (inTab.find((a) => a.focused) ?? inTab[0])?.address || agents().find((a) => a.focused)?.address;
  if (!address) { notify({ title: "No agent in this tab", body: "Start one, then send the path again", level: "warning", timeout: 3000 }); return; }
  const cwd = panes().find((p) => p.terminal === address)?.cwd;
  const rel = relTo(cwd, abs), path = rel || abs;
  const text = `@${/\s/.test(path) ? `"${path}"` : path} `;
  const before = cx.read_from_clipboard();
  cx.write_to_clipboard(text);
  run("pane.focus", { terminal: address });
  run("terminal.paste");
  cx.timer.after(600, (cx) => { if (before !== undefined) cx.write_to_clipboard(before); });
}

// ssh target of a machine, for scp.
const sshTargets = new Map();
async function sshTarget(name) {
  if (!sshTargets.has(name)) {
    const r = await exec("hc", ["machine", "ls", "--json"]);
    for (const m of JSON.parse(r.stdout).machines ?? []) sshTargets.set(m.name, m.target);
  }
  return sshTargets.get(name) ?? null;
}

// Copies files dropped from the Finder into a folder, never over an existing name.
// Another machine gets them over scp, through the ssh master the Ports card keeps when it is up.
async function copyInto({ root, on }, rel, paths) {
  const dest = join(root, rel);
  let copied = 0; const skipped = [], failed = [];
  try {
    const target = on ? await sshTarget(on) : null;
    if (on && !target) throw new Error(`no ssh target for ${on}`);
    for (const src of paths) {
      const name = src.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
      const exists = await fsRun(on, "test", ["-e", `${dest}/${name}`]);
      if (exists.code === 0) { skipped.push(name); continue; }
      const r = on
        ? await fsRun(null, "scp", ["-r", "-q", "-o", "BatchMode=yes", "-o", `ControlPath=${home()}/.local/state/herdr-ports/${on}.sock`, "-o", "ControlMaster=no", src, `${target}:${dest}/`])
        : await fsRun(null, "cp", ["-R", "-n", src, `${dest}/`]);
      if (r.code === 0) copied++; else failed.push(`${name}: ${r.stderr.trim().split("\n").pop()}`);
    }
  } catch (e) { failed.push(String(e?.message ?? e)); }
  const parts = [];
  if (copied) parts.push(`${copied} copied to ${rel || "the root folder"}`);
  if (skipped.length) parts.push(`${skipped.length} already there: ${skipped.slice(0, 3).join(", ")}`);
  if (failed.length) parts.push(`failed: ${failed.slice(0, 2).join("; ")}`);
  notify({ title: failed.length ? "Drop incomplete" : "Dropped", body: parts.join(" · "), level: failed.length ? "error" : skipped.length ? "warning" : "info", timeout: failed.length ? 6000 : 3500 });
}

// ── create and delete ─────────────────────────────────────────────────────────────────
const validName = (n) => Boolean(n) && n !== "." && n !== ".." && !/[\\/\0]/.test(n);
// On this computer the commands go through herdr-core: macOS keeps Downloads, Documents and the Trash closed to the window app.
const fsRun = (on, cmd, args) => (on ? exec(cmd, args, { on }) : exec("hc", ["exec", cmd, ...args]));
const last = (r) => r.stderr.trim().split("\n").pop() || `exit ${r.code}`;

async function createEntry({ root, on }, dirRel, name, kind) {
  if (!validName(name)) throw new Error("Invalid name");
  const path = `${join(root, dirRel)}/${name}`;
  if ((await fsRun(on, "test", ["-e", path])).code === 0) throw new Error(`${name} already exists`);
  const r = await fsRun(on, kind === "dir" ? "mkdir" : "touch", [path]);
  if (r.code !== 0) throw new Error(last(r));
}

// Local: moved to the Trash (macOS), the Recycle Bin (Windows) or the desktop's trash (Linux, gio), so it can be
// put back. Another machine has no Trash: removed for good.
async function removeEntry({ root, on }, rel) {
  if (!rel) throw new Error("Refusing to delete the root folder");
  const path = join(root, rel), name = rel.split("/").pop(), platform = window()?.platform;
  const recycle = "& { param($p) Add-Type -AssemblyName Microsoft.VisualBasic; $f = [Microsoft.VisualBasic.FileIO.FileSystem]; "
    + "if (Test-Path -LiteralPath $p -PathType Container) { $f::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin') } "
    + "else { $f::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin') } }";
  const r = on ? await fsRun(on, "rm", ["-rf", path])
    : platform === "windows" ? await exec("powershell", ["-NoProfile", "-Command", `${recycle} ${psQuote(path.replace(/\//g, "\\"))}`])
    : platform === "linux" ? await exec("gio", ["trash", "--", path])
    : await fsRun(null, "mv", [path, `${home()}/.Trash/${name} ${new Date().toISOString().replace(/[:.]/g, "-")}`]);
  if (r.code !== 0) throw new Error(last(r));
}

const asksRefresh = () => setShared(`${NAME}.refresh`, { n: Date.now() });

const MD_RE = /\.(md|markdown|mdx)$/i;
const IMG_RE = /\.(png|jpe?g|gif|webp|bmp|ico|svg|avif)$/i;
// Windows (Git Bash's sh): the official zip in the user's programs folder, no admin rights needed.
const INSTALL_NVIM = 'if uname -s | grep -qiE "mingw|msys|cygwin"; then d="$(cygpath "$LOCALAPPDATA")/Programs"; mkdir -p "$d" '
  + '&& curl -fL -o "$d/nvim-win64.zip" https://github.com/neovim/neovim/releases/latest/download/nvim-win64.zip '
  + '&& unzip -oq "$d/nvim-win64.zip" -d "$d" && rm -f "$d/nvim-win64.zip" && echo "Neovim installed in $d/nvim-win64"; '
  + 'elif command -v brew >/dev/null 2>&1; then brew install neovim; '
  + 'elif command -v apt-get >/dev/null 2>&1; then sudo apt-get update && sudo apt-get install -y neovim; '
  + 'elif command -v dnf >/dev/null 2>&1; then sudo dnf install -y neovim; '
  + 'elif command -v apk >/dev/null 2>&1; then sudo apk add neovim; '
  + 'else echo "No supported package manager: install neovim by hand."; fi; echo; echo "Finished. Press Enter to close."; read _';
// Windows paths for Windows: an MSYS /c/... path doesn't start a program there.
const FIND_NVIM = 'p=$(command -v nvim || for p in /opt/homebrew/bin/nvim /usr/local/bin/nvim /usr/bin/nvim "$HOME/.local/bin/nvim" "$LOCALAPPDATA/Programs/nvim-win64/bin/nvim.exe"; do [ -x "$p" ] && { echo "$p"; break; }; done); '
  + '[ -n "$p" ] || exit 1; if command -v cygpath >/dev/null; then cygpath -w "$p"; else echo "$p"; fi';

// The file-viewer mod in a pane beside the focused one; a viewer already open in this tab is replaced.
function openViewer(abs, on) {
  const all = panes(), cur = all.find((p) => p.focused) ?? all[0];
  if (!cur) return;
  const viewers = all.filter((p) => p.mod === "file-viewer" && p.tab === cur.tab);
  const target = cur.mod !== "file-viewer" ? cur : all.find((p) => p.tab === cur.tab && p.mod !== "file-viewer");
  if (!target) return;
  for (const v of viewers) run("pane.close", { pane: v.pane });
  run("pane.split", { direction: "right", pane: target.pane, mod: "file-viewer", props: { file: abs, on: on ?? null } });
}

// Neovim in a new pane beside the focused one, on the file's machine; without nvim a dialog offers to install it.
const NVIM_CLEAR = "autocmd ColorScheme * for g in ['Normal','NormalNC','EndOfBuffer','SignColumn','LineNr','FoldColumn'] | exe 'hi '.g.' guibg=NONE ctermbg=NONE' | endfor";

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%)
// and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = `${NAME}.modal`;

function openModal(width, height, p) {
  closeModal();
  backdropId = openOverlay({ mod: NAME, kind: "window", frame: "none", width: viewport.width, height: viewport.height, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: NAME, kind: "window", width, height, props: { ...p, backdropId } });
  // Also kept where every view (and a reloaded mod) finds them: a backdrop must never outlive its dialog.
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
}

function closeModal() {
  const kept = shared(MODAL_KEY) ?? {};
  for (const id of new Set([modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId])) if (id) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
}

async function openNvim(abs, on) {
  let nvim = "";
  try { const r = await exec("sh", ["-c", FIND_NVIM], { on }); if (r.code === 0) nvim = r.stdout.trim().split("\n")[0]; } catch {}
  if (!nvim) { openModal(430, 160, { install: { on: on ?? null } }); return; }
  const all = panes(), cur = all.find((p) => p.focused) ?? all[0];
  if (cur) run("pane.split", { direction: "right", pane: cur.pane, argv: [nvim, "--cmd", NVIM_CLEAR, "-c", "doautocmd ColorScheme", abs] });
}

const NVIM_KEYS = [
  ["Modes", [["i", "insert before the cursor"], ["a", "insert after the cursor"], ["o / O", "new line below / above"], ["Esc", "back to normal mode"], ["v / V / Ctrl-v", "select characters / lines / a block"]]],
  ["Save and quit", [[":w", "save"], [":q", "quit"], [":wq  or  ZZ", "save and quit"], [":q!", "quit without saving"], [":e path", "open another file"]]],
  ["Move", [["h j k l", "left, down, up, right"], ["w / b", "next / previous word"], ["0 / $", "start / end of the line"], ["gg / G", "top / bottom of the file"], ["Ctrl-d / Ctrl-u", "half a page down / up"], ["{ / }", "previous / next paragraph"], ["%", "matching bracket"], [":42", "go to line 42"]]],
  ["Edit", [["x", "delete the character"], ["dd", "delete the line"], ["yy", "copy the line"], ["p / P", "paste after / before"], ["u / Ctrl-r", "undo / redo"], ["ciw", "change the word under the cursor"], [".", "repeat the last change"], [">> / <<", "indent / unindent the line"], ["J", "join with the next line"]]],
  ["Search", [["/text", "search forward"], ["?text", "search backward"], ["n / N", "next / previous match"], ["*", "search the word under the cursor"], [":%s/old/new/g", "replace everywhere"]]],
  ["Windows and tabs", [["Ctrl-w v / s", "split vertically / horizontally"], ["Ctrl-w h j k l", "move between splits"], [":tabnew", "new tab"], ["gt / gT", "next / previous tab"]]],
  ["Help", [[":help topic", "open the manual"], [":set number", "show line numbers"], [":Ex", "browse files"]]],
];
const openNvimKeys = () => openModal(540, 620, { nvimKeys: true, modal: true });

function openCreateDialog(ctx, dir, kind) {
  openModal(430, 190, { create: { root: ctx.root, on: ctx.on ?? null, dir, kind } });
}
function openRemoveDialog(ctx, rel, isDir) {
  openModal(430, 176, { remove: { root: ctx.root, on: ctx.on ?? null, rel, isDir } });
}

export default class FileTree extends View {
  init(_props, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(1000, () => { if (shared(MODAL_KEY)?.backdrop !== props().overlay) closeOverlay(props().overlay); });
    this.menu = props()?.menu ?? null;
    this.picker = props()?.picker ?? null;
    this.create = props()?.create ?? null;
    this.remove = props()?.remove ?? null;
    this.install = props()?.install ?? null;
    this.nvimKeys = props()?.nvimKeys ?? false;
    this.busy = false; this.problem = null;
    if (props()?.backdrop) return;
    if (this.create) {
      this.handle = cx.focus_handle();
      this.input = InputState.new({ placeholder: this.create.kind === "dir" ? "Folder name" : "File name" });
      this.input.on("submit", (_e, cx) => this.submitCreate(cx));
      this.input.focus();
      return;
    }
    if (this.remove || this.install || this.nvimKeys) { this.handle = cx.focus_handle(); this.handle.focus(); return; }
    if (this.picker) {
      this.handle = cx.focus_handle(); this.handle.focus();
      this.sel = this.picker.current ?? ""; this.kids = new Map(); this.openDirs = new Set([""]);
      const parts = this.sel ? this.sel.split("/") : [];
      for (let i = 1; i <= parts.length; i++) this.openDirs.add(parts.slice(0, i).join("/"));
      for (const rel of this.openDirs) this.loadKids(rel, cx);
      return;
    }
    if (this.menu) return;
    this.handle = cx.focus_handle();
    this.scroll = VirtualListScrollHandle.new();
    this.config = { ...DEFAULTS };
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem("prefs") ?? "{}"); } catch {}
    this.showHidden = prefs.showHidden ?? true;
    this.showSize = prefs.showSize ?? null;
    this.follow = true; this.pinned = null;
    this.view = VIEWS.some(([v]) => v === prefs.view) ? prefs.view : "tree";
    try { this.history = JSON.parse(localStorage.getItem("history") ?? "[]"); } catch { this.history = []; }
    this.agoAt = 0;
    this.saved = new Map(); this.flashes = new Map(); this.bashStarts = new Map(); this.recent = [];
    this.sizes = new Map(); this.sizing = new Set(); this.visible = [];
    this.chip = null; this.branchFlash = null; this.width = 320; this.query = ""; this.hits = null; this.searchSeq = 0;
    this.seenAt = Date.now() - 2000; this.seenPreview = shared(`${NAME}.preview`)?.n ?? 0; this.seenView = shared(`${NAME}.view`)?.n ?? 0; this.seenSend = shared(`${NAME}.send`)?.n ?? 0;
    this.input = InputState.new({ placeholder: props()?.bare ? "Filtrer" : "Filter files" });
    this.input.on("change", (_e, cx) => this.search(this.input.value(), cx));
    this.input.on("submit", (_e, cx) => this.jump(cx));
    this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    this.reset(null, null);
    cx.spawn(async (cx) => {
      try {
        const text = await readTextFile(`${appHome()}/mods/${NAME}/config.json`);
        if (text) this.config = { ...DEFAULTS, ...JSON.parse(text) };
      } catch (e) { notify({ title: "filetree: config.json is invalid", body: String(e), level: "warning", timeout: 4000 }); }
      this.showSize ??= this.config.column === "size";
      cx.notify();
    });
    this.watchActivity(cx);
    // A watched local folder refreshes on its own changes: the timer is then a once-a-minute safety net.
    // Remote folders have no watch: every 20 s, and their search index is rebuilt on the next search.
    cx.timer.every(10000, (cx) => {
      if (window()?.visible === false) return;
      const wait = this.on ? 20000 : this.watched === this.root ? 60000 : 0;
      if (Date.now() - (this.polledAt ?? 0) < wait - 1000) return; // ticks land a few ms early or late
      this.polledAt = Date.now();
      if (this.on && !this.query) this.index = null;
      this.refresh(cx);
    });
    cx.timer.every(1000, (cx) => this.tick(cx));
  }

  savePrefs() {
    try { localStorage.setItem("prefs", JSON.stringify({ showHidden: this.showHidden, showSize: this.showSize, view: this.view })); } catch {}
  }

  setView(view, cx) {
    if (view === this.view) return;
    this.view = view;
    this.savePrefs();
    this.hits = null; this.searchSeq++;
    if (view === "tree" && this.query.trim()) this.search(this.query, cx);
    this.scrollTo = this.cursor || null;
    cx.notify();
  }

  // ── the folder shown ─────────────────────────────────────────────────────────────────
  wanted() {
    const loc = location();
    if (!this.follow && this.pinned && this.pinnedSpace !== loc.space) { this.follow = true; this.pinned = null; }
    if (!this.follow && this.pinned) return { root: this.pinned, on: this.pinnedOn };
    return { root: loc.cwd, on: loc.on };
  }

  reset(root, on) {
    if (this.ctx?.root) this.saved.set(this.ctx.key, { folders: this.folders, cursor: this.cursor });
    const key = JSON.stringify([root, on]), s = this.saved.get(key);
    this.ctx = { key, root, on }; this.root = root; this.on = on;
    this.entries = new Map(); this.folders = new Set(s?.folders); this.pending = new Set();
    this.cursor = s?.cursor ?? ""; this.git = emptyGit(); this.index = null; this.hits = null;
    this.sizes = new Map(); this.sizing = new Set(); this.error = null; this.limited = false;
    this.loading = false; this.again = false; this.watched = null; this.watchHandle?.cancel(); this.watchHandle = null; this.scrollTo = this.cursor || null;
    if (this.query) { this.query = ""; this.input?.set_value(""); }
    this.closePreview();
  }

  current(ctx) { return this.ctx === ctx; }

  sync(cx) {
    const { root, on } = this.wanted();
    if (root === this.root && on === this.on) return;
    this.reset(root, on);
    this.refresh(cx);
  }

  // gitOnly: only .git changed, the folders shown are the same.
  refresh(cx, gitOnly = false) {
    if (!this.root) return;
    if (this.loading) { this.again = gitOnly && this.again !== true ? "git" : true; return; }
    const ctx = this.ctx;
    this.loading = true;
    if (!gitOnly) this.limited = false;
    cx.spawn(async (cx) => {
      try {
        if (gitOnly) await this.readGit(ctx);
        else if (ctx.on) await this.loadRemote(ctx);
        else {
          for (const path of ["", ...this.folders]) {
            if (!this.current(ctx)) return;
            try { await this.loadFolder(path, ctx); }
            catch (e) { if (!path) throw e; this.folders.delete(path); this.entries.delete(path); }
          }
          await this.readGit(ctx);
        }
        if (!this.current(ctx)) return;
        if (!gitOnly) this.error = null;
        this.watch(cx);
      } catch (e) { if (this.current(ctx)) this.error = String(e?.message ?? e); }
      finally {
        if (this.current(ctx)) {
          this.loading = false;
          if (this.again) { const again = this.again; this.again = false; this.refresh(cx, again === "git"); }
        }
        cx.notify();
      }
    });
  }

  async loadFolder(path, ctx) {
    const { entries, more } = await listDir(join(ctx.root, path), ctx.on);
    if (!this.current(ctx) || (path && !this.folders.has(path))) return;
    this.entries.set(path, entries);
    if (more) this.limited = true;
  }

  async loadRemote(ctx) {
    const paths = ["", ...this.folders];
    const r = await exec("sh", ["-c", REMOTE_SH, NAME, ...paths.map((p) => join(ctx.root, p))], { on: ctx.on });
    if (!this.current(ctx)) return;
    const parts = r.stdout.split(/\0\x1f(\d+)\n/); // [output, code, output, code, ...]
    if (parts.length < 2) throw new Error(r.stderr.trim() || "Cannot list this folder");
    paths.forEach((path, i) => {
      const out = parts[2 * i], code = parts[2 * i + 1];
      if (code === "3") { if (!path) throw new Error("Cannot open this folder"); this.folders.delete(path); this.entries.delete(path); return; }
      if (code === undefined || (path && !this.folders.has(path))) return;
      const { entries, more } = parseList(out ?? "");
      this.entries.set(path, entries);
      if (more) this.limited = true;
    });
    const git = emptyGit(), at = 2 * paths.length, ok = (k) => parts[at + 2 * k + 1] === "0";
    if (ok(0)) {
      setTop(git, parts[at]);
      if (ok(1)) parseStatus(parts[at + 2], git);
      if (ok(2)) parseNumstat(parts[at + 4], git);
    }
    this.git = git;
  }

  async readGit(ctx) {
    const g = (args) => exec("git", [...READ, ...args], { cwd: ctx.root, on: ctx.on });
    const git = emptyGit();
    const top = await g(["rev-parse", "--show-toplevel", "--show-prefix"]).catch(() => null);
    if (top?.code === 0) {
      setTop(git, top.stdout);
      const status = await g(["status", "--porcelain=v1", "-z", "-b", "--no-renames", "--untracked-files=normal", ...(ctx.on ? [] : ["--ignored=traditional"]), "--", "."]); // ignored files are skipped on remote machines: scanning them exceeds the 30s exec limit on big repos
      if (status.code === 0) parseStatus(status.stdout, git);
      const head = await g(["rev-parse", "--verify", "-q", "HEAD"]);
      if (head.code === 0) {
        const numstat = await g(["diff", "HEAD", "--numstat", "-z", "--no-renames", "--", "."]);
        if (numstat.code === 0) parseNumstat(numstat.stdout, git);
      }
    }
    if (this.current(ctx)) this.git = git;
  }

  watch(cx) {
    if (this.on || this.watched === this.root) return;
    const ctx = this.ctx, root = this.root;
    this.watched = root;
    cx.spawn(async (cx) => {
      try {
        while (this.current(ctx)) {
          this.watchHandle = watchFolder(root);
          const paths = await this.watchHandle;
          if (!this.current(ctx)) return;
          this.changed(paths, cx);
        }
      } catch { if (this.current(ctx)) this.watched = null; }
    });
  }

  changed(paths, cx) {
    const now = Date.now();
    this.recent = this.recent.filter((r) => now - r.at < 15000);
    this.recent.push({ at: now, paths });
    let structural = false, gitOnly = paths.length > 0;
    for (const abs of paths) {
      const rel = relTo(this.root, abs), inGit = rel === ".git" || rel?.startsWith(".git/");
      if (!inGit) gitOnly = false;
      if (rel === null || inGit) continue;
      structural = true;
      for (const d of [...ancestors(rel), ""]) this.sizes.delete(d);
    }
    if (structural && !this.query) { this.index = null; this.indexing = null; } // a scan already running misses these
    this.refresh(cx, gitOnly);
  }

  toggle(path, cx) {
    if (this.folders.has(path)) {
      for (const folder of [...this.folders]) if (folder === path || folder.startsWith(path + "/")) { this.folders.delete(folder); this.entries.delete(folder); }
    } else this.open([path], cx);
    cx.notify();
  }

  // Opens folders (and their parents) and loads what they hold.
  open(paths, cx, then) {
    const ctx = this.ctx, todo = [];
    for (const p of paths) for (const d of [...ancestors(p).reverse(), p]) if (d && !this.folders.has(d)) { this.folders.add(d); todo.push(d); }
    cx.spawn(async (cx) => {
      for (const d of todo) {
        if (!this.current(ctx)) return;
        if (this.entries.has(d) || this.pending.has(d)) continue;
        this.pending.add(d);
        try { await this.loadFolder(d, ctx); }
        catch { this.folders.delete(d); }
        finally { this.pending.delete(d); }
      }
      if (this.current(ctx)) then?.();
      cx.notify();
    });
  }

  collapseAll(cx) { this.folders = new Set(); for (const k of [...this.entries.keys()]) if (k) this.entries.delete(k); cx.notify(); }

  // ── search ───────────────────────────────────────────────────────────────────────────
  search(query, cx) {
    this.query = query;
    const q = query.trim().toLowerCase();
    // Recent filters its own short list in rows(); only the tree searches disk.
    if (!q || this.view !== "tree") { this.hits = null; cx.notify(); return; }
    const seq = ++this.searchSeq, ctx = this.ctx;
    this.searching = true;
    cx.spawn(async (cx) => {
      try {
        if (!this.index) {
          // One scan at a time: keystrokes typed while it runs wait for the same one.
          if (this.indexing?.ctx !== ctx) this.indexing = { ctx, scan: buildIndex(ctx.root, ctx.on).finally(() => { if (this.indexing?.ctx === ctx) this.indexing = null; }) };
          const index = await this.indexing.scan;
          if (!this.current(ctx)) return;
          this.index = index;
        }
        if (seq !== this.searchSeq) return;
        const matches = this.index.all.filter((rel) => rel.toLowerCase().includes(q) && (this.showHidden || !rel.split("/").some((s) => s.startsWith("."))));
        const named = matches.filter((rel) => baseOf(rel).toLowerCase().includes(q));
        this.hits = [...new Set([...named, ...matches])].slice(0, FIND_LIMIT);
        this.cursor = this.hits[0] ?? "";
        this.scrollTo = this.cursor;
      } catch (e) { if (seq === this.searchSeq) this.hits = []; this.error = String(e?.message ?? e); }
      finally { if (seq === this.searchSeq) this.searching = false; cx.notify(); }
    });
  }

  clearSearch(cx) {
    this.query = ""; this.hits = null; this.searchSeq++;
    this.input.set_value("");
    cx.notify();
  }

  jump(cx) {
    if (this.view !== "tree") {
      const first = this.rows().find((r) => r.rel === this.cursor) ?? this.rows()[0];
      if (first) { this.cursor = first.rel; this.handle.focus(); this.openFile(first.rel, cx); }
      return;
    }
    const target = this.hits?.includes(this.cursor) ? this.cursor : this.hits?.[0];
    this.clearSearch(cx);
    if (!target) return;
    this.cursor = target;
    this.handle.focus();
    this.open(ancestors(target), cx, () => { this.scrollTo = target; });
  }

  // ── rows ─────────────────────────────────────────────────────────────────────────────
  rows() {
    const out = [], q = this.query.trim().toLowerCase();
    if (this.view === "recent") return this.recentRows(q);
    if (this.hits) {
      const keep = new Set(), kids = new Map(), dirs = this.index?.dirs ?? new Set();
      for (const h of this.hits) { keep.add(h); for (const a of ancestors(h)) keep.add(a); }
      for (const rel of keep) { const p = dirOf(rel); if (!kids.has(p)) kids.set(p, []); kids.get(p).push(rel); }
      const entryOf = (rel) => this.entries.get(dirOf(rel))?.find((e) => e.name === baseOf(rel)) ?? { name: baseOf(rel), dir: dirs.has(rel), size: null, mtime: 0 };
      const walk = (p, depth) => {
        const list = (kids.get(p) ?? []).sort((a, b) => Number(dirs.has(b)) - Number(dirs.has(a)) || collator.compare(baseOf(a), baseOf(b)));
        for (const rel of list) { const e = entryOf(rel); out.push({ rel, e, depth, open: kids.has(rel) }); if (kids.has(rel)) walk(rel, depth + 1); }
      };
      walk("", 0);
      return out;
    }
    const walk = (prefix, depth) => {
      for (const e of this.entries.get(prefix) ?? []) {
        if (!this.showHidden && e.name.startsWith(".")) continue;
        const rel = prefix ? `${prefix}/${e.name}` : e.name, open = e.dir && this.folders.has(rel);
        out.push({ rel, e, depth, open });
        if (open && depth < 40) walk(rel, depth + 1);
      }
    };
    walk("", 0);
    return out;
  }

  // Recent: what Claude read, wrote or committed here, newest first, one row per file.
  recentRows(q) {
    const seen = new Set(), out = [];
    for (let i = this.history.length - 1; i >= 0; i--) {
      const h = this.history[i], rel = relTo(this.root, h.abs);
      if (!rel || seen.has(rel) || (q && !rel.toLowerCase().includes(q))) continue;
      seen.add(rel);
      const e = this.entries.get(dirOf(rel))?.find((x) => x.name === baseOf(rel)) ?? { name: baseOf(rel), dir: false, size: null, mtime: 0 };
      out.push({ rel, e, depth: 0, flat: true, recent: h });
    }
    return out;
  }

  isIgnored(rel) {
    if (!this.git.ignored.size) return false;
    for (let r = rel; r; r = dirOf(r)) if (this.git.ignored.has(r)) return true;
    return false;
  }
  underUntracked(rel) {
    if (!this.git.untracked.size) return false;
    for (let r = rel; r; r = dirOf(r)) if (this.git.untracked.has(r)) return true;
    return false;
  }

  // ── Claude activity, from the hook bridge ────────────────────────────────────────────
  watchActivity(cx) {
    const dir = `${home()}/.local/state/herdr-filetree`;
    cx.spawn(async (cx) => {
      try { await exec("mkdir", ["-p", dir]); } catch {}
      // A failed watch or read is retried after a pause instead of ending the loop.
      for (;;) {
        try {
          await watchFolder(dir);
          await this.readActivity(`${dir}/activity.jsonl`, cx);
        } catch { await new Promise((r) => cx.timer.after(5000, () => r())); }
      }
    });
  }

  async readActivity(file, cx) {
    const text = await readTextFile(file).catch(() => null);
    if (!text) return;
    const fresh = [];
    for (const line of text.split("\n")) {
      if (!line) continue;
      try { const e = JSON.parse(line); if (e.at > this.seenAt) fresh.push(e); } catch {}
    }
    if (!fresh.length) return;
    this.seenAt = Math.max(...fresh.map((e) => e.at));
    const mode = this.config.activity, reads = mode === "reads and writes" || mode === "reads", writes = mode === "reads and writes" || mode === "writes";
    for (const e of fresh) {
      if (e.kind === "read" && reads) this.flash(e.paths ?? [], "purple", cx, e.paths?.length > 1 ? SEARCH_REVEAL : READ_REVEAL);
      else if (e.kind === "write" && writes) this.flash(e.paths ?? [], "orange", cx, READ_REVEAL);
      else if (e.kind === "mention") this.reveal(e.paths ?? [], cx);
      else if (e.kind === "bash-start") this.bashStarts.set(e.id, e.at);
      else if (e.kind === "bash-end" && writes) {
        const start = this.bashStarts.get(e.id) ?? e.at - 5000;
        this.bashStarts.delete(e.id);
        // The folder watch reports Bash's writes a moment later; take what changed while it ran.
        cx.timer.after(1200, (cx) => {
          const paths = new Set();
          for (const r of this.recent) if (r.at >= start - 300 && r.at <= e.at + 1200) for (const p of r.paths) {
            const rel = relTo(this.root, p);
            if (rel && rel !== ".git" && !rel.startsWith(".git/") && !this.isIgnored(rel)) paths.add(p);
          }
          this.flash([...paths].slice(0, 60), "orange", cx, READ_REVEAL);
        });
      } else if (e.kind === "git") this.gitEvent(e, cx);
    }
    cx.notify();
  }

  related(cwd) {
    const base = this.git.top || this.root;
    return Boolean(base && cwd && (relTo(base, cwd) !== null || relTo(cwd, base) !== null));
  }

  gitEvent(e, cx) {
    if (!this.related(e.cwd)) return;
    const a = e.actions?.[e.actions.length - 1];
    if (!a) return;
    this.chip = { label: e.actions.map((x) => x.label).join(" · "), tone: a.tone, state: e.state, detail: e.detail ?? "", at: e.at };
    if (e.state !== "running") {
      this.branchFlash = { tone: a.tone, at: Date.now() };
      if (e.paths?.length) this.flash(e.paths, "green", cx, READ_REVEAL);
      this.refresh(cx);
    }
  }

  flash(paths, tone, cx, limit) {
    const now = Date.now(), inside = [];
    for (const abs of paths) {
      const path = abs.replace(/\\/g, "/");
      this.flashes.set(path, { tone, at: now });
      this.history.push({ abs: path, kind: KIND[tone] ?? "write", at: now });
      const rel = relTo(this.root, abs);
      if (rel) inside.push(rel);
    }
    if (this.history.length > 120) this.history = this.history.slice(-80);
    try { localStorage.setItem("history", JSON.stringify(this.history)); } catch {}
    if (!inside.length || !this.config.follow || this.hits || this.view !== "tree") { cx.notify(); return; }
    const shown = inside.slice(0, limit), last = shown[shown.length - 1];
    this.open(shown.flatMap((rel) => ancestors(rel)), cx, () => { this.scrollTo = last; });
  }

  reveal(paths, cx) {
    const rels = paths.map((p) => relTo(this.root, p)).filter(Boolean);
    if (!rels.length) return;
    const last = rels[rels.length - 1];
    this.cursor = last;
    this.open(rels.flatMap((rel) => ancestors(rel)), cx, () => { this.scrollTo = last; });
  }

  flashOf(rel, open, now) {
    const abs = join(this.root, rel).replace(/\\/g, "/");
    const f = this.flashes.get(abs);
    if (f && now - f.at < TINT_MS) return { tone: f.tone, bright: now - f.at < FLASH_MS };
    // A folder that is closed over something lit glows faintly.
    if (!open && this.flashes.size) {
      const prefix = abs + "/";
      let best = null;
      for (const [p, v] of this.flashes) if (now - v.at < FLASH_MS && p.startsWith(prefix) && (!best || v.at > best.at)) best = v;
      if (best) return { tone: best.tone, bright: false };
    }
    return null;
  }

  // Redraws only when a highlight changes state (bright → tinted → gone), not every second.
  tick(cx) {
    const now = Date.now();
    let dirty = false;
    const asked = shared(`${NAME}.refresh`)?.n ?? 0;
    if (asked > (this.seenRefresh ?? 0)) { this.seenRefresh = asked; this.refresh(cx); }
    for (const [p, v] of this.flashes) {
      const age = now - v.at;
      if (age >= TINT_MS) { this.flashes.delete(p); dirty = true; }
      else if (age >= FLASH_MS && age < FLASH_MS + 1000) dirty = true;
    }
    if (this.chip && now - this.chip.at > (this.chip.state === "running" ? RUNNING_MS : CHIP_MS)) { this.chip = null; dirty = true; }
    if (this.branchFlash && now - this.branchFlash.at > FLASH_MS) { this.branchFlash = null; dirty = true; }
    if (this.showSize && this.view === "tree") this.pumpSizes(cx);
    // Recent shows "4m ago"-style times; refresh them twice a minute, only while shown.
    if (this.view === "recent" && now - this.agoAt > 30000) { this.agoAt = now; dirty = true; }
    if (dirty) cx.notify();
  }

  // ── sizes ────────────────────────────────────────────────────────────────────────────
  pumpSizes(cx) {
    if (windows(this.on)) return;
    const ctx = this.ctx;
    for (const rel of this.visible) {
      if (this.sizing.size >= 2) break;
      if (this.sizes.has(rel) || this.sizing.has(rel)) continue;
      this.sizing.add(rel);
      cx.spawn(async (cx) => {
        try {
          const r = await exec("du", ["-sk", "--", join(ctx.root, rel)], { on: ctx.on });
          const kb = Number(r.stdout.split(/\s/)[0]);
          if (this.current(ctx)) this.sizes.set(rel, Number.isFinite(kb) ? kb * 1024 : -1);
        } catch { if (this.current(ctx)) this.sizes.set(rel, -1); }
        finally { this.sizing.delete(rel); cx.notify(); }
      });
    }
  }

  // ── preview and opening ──────────────────────────────────────────────────────────────
  closePreview() {
    this.code?.release();
    this.code = null; this.md = null; this.file = null; this.fileError = null;
  }

  // inRender: called while drawing (a request from another mod), where notify is refused.
  show(rel, cx, inRender = false) {
    if (/\.(png|jpe?g|gif|webp|bmp|ico|svg|avif)$/i.test(rel) && !inRender) { this.openInPane(rel); return; }
    this.closePreview();
    this.file = rel;
    const ctx = this.ctx;
    cx.spawn(async (cx) => {
      try {
        const text = await readTextFile(join(ctx.root, rel), { on: ctx.on });
        if (this.file !== rel || !this.current(ctx)) return;
        if (text === null) { this.fileError = "This file is no longer available"; return; }
        if (text.includes("\0")) { this.fileError = "Binary file · no text preview"; return; }
        const value = text.length > 400000 ? text.slice(0, 400000) + "\n… (file truncated)" : text;
        const ext = rel.includes(".") ? rel.split(".").pop().toLowerCase() : "txt";
        if (ext === "md" || ext === "markdown" || ext === "mdx") { this.md = value; return; }
        const t = theme();
        this.code = EditorState.new({ language: LANG[ext] ?? ext, readonly: true, value,
          font_family: settings().font_family, font_size: 12,
          syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 } });
      } catch { if (this.file === rel && this.current(ctx)) this.fileError = "Cannot preview this file (binary, too large, or unreadable)"; }
      finally { cx.notify(); }
    });
    if (!inRender) cx.notify();
  }

  // The file-viewer mod in a pane beside the focused one; a viewer already open in this tab is replaced.
  openInPane(rel) { openViewer(join(this.root, rel), this.on); }

  // Double-click and Enter: config.json's "open". "preview" shows it here; "" the default
  // app; anything else is a command with {path} and {dir}, run without a shell.
  openFile(rel, cx) {
    const how = String(this.config.open ?? "pane").trim(), abs = join(this.root, rel);
    if (how === "nvim") { if (IMG_RE.test(rel)) this.openInPane(rel); else openNvim(abs, this.on); return; }
    if (how === "pane") { this.openInPane(rel); return; }
    if (how === "preview" || this.on) { this.show(rel, cx); return; }
    cx.spawn(async (cx) => {
      try {
        if (!how) await openExternal(abs);
        else {
          const argv = words(how), dir = abs.replace(/[\\/][^\\/]*$/, "");
          const filled = argv.map((w) => w.replace(/\{(path|dir)\}/g, (_, k) => (k === "path" ? abs : dir)));
          const r = await exec(filled[0], [...filled.slice(1), ...(argv.some((w) => w.includes("{path}")) ? [] : [abs])], { cwd: dir });
          if (r.code !== 0) throw new Error(r.stderr.trim() || `${filled[0]} exited ${r.code}`);
        }
      } catch (e) { notify({ title: "Could not open the file", body: String(e?.message ?? e), level: "error", timeout: 4000 }); this.show(rel, cx); }
      cx.notify();
    });
  }

  openMenu(rel, dir) {
    const abs = join(this.root, rel);
    openOverlay({ mod: NAME, kind: "popup", width: 210, height: ((dir ? 7 : 9) + (!dir && MD_RE.test(rel) ? 1 : 0)) * 28 + 10 + 18, props: { menu: { root: this.root, on: this.on ?? null, rel, abs, dir, local: !this.on } } });
  }

  // Where a drop lands: the selected folder, the folder of the selected file, else the root.
  // (The drop event carries no pointer position, so the selection stands in for it.)
  dropTarget() {
    if (this.view !== "tree" || !this.cursor) return "";
    const r = this.rows().find((x) => x.rel === this.cursor);
    return r?.e?.dir ? r.rel : dirOf(this.cursor);
  }

  // New file / folder: in the selected folder (or beside the selected file), by n and N or the menu.
  newEntry(kind) {
    if (!this.root) return;
    openCreateDialog(this.ctx, this.dropTarget(), kind);
  }
  removeSelected() {
    const cur = this.rows().find((r) => r.rel === this.cursor);
    if (cur) openRemoveDialog(this.ctx, cur.rel, Boolean(cur.e.dir));
  }

  submitCreate(cx) {
    const c = this.create, name = this.input.value().trim();
    if (!validName(name)) { this.problem = "A name can't be empty or contain /"; cx.notify(); return; }
    this.busy = true; cx.notify();
    cx.spawn(async (cx) => {
      try {
        await createEntry(c, c.dir, name, c.kind);
        asksRefresh();
        closeModal();
      } catch (e) { this.problem = String(e?.message ?? e); this.busy = false; cx.notify(); }
    });
  }

  // The redesign's dialog: tinted icon tile, title, Esc key, body, then buttons over a bordered footer.
  dialog(id, { icon, tone, title, body, buttons }) {
    const t = theme(), close = () => closeModal();
    return v_flex().id(id).size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().id(`${id}-head`).flex_none().px(16).pt(14).pb(10).items_center().gap(10).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .when(Boolean(icon), (el) => el.child(div().size(28).flex_none().rounded(8).bg(tone + "26").flex().items_center().justify_center().child(svg(icon).size(15).text_color(tone))))
        .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().child(title))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip("Fermer").on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .child(v_flex().flex_1().min_h(0).px(16).pb(10).gap(6).text_size(12.5).line_height(1.5).text_color(t.muted).children(body))
      .child(h_flex().px(16).py(12).gap(8).justify_end().border_t(1).border_color(t.foreground + "14").children(buttons));
  }

  dialogButton(id, label, kind, onClick) {
    const t = theme();
    const bg = kind === "primary" ? t.accent : kind === "danger" ? t.ansi1 : t.foreground + "12";
    const fg = kind === "primary" ? t.accent_foreground ?? t.background : kind === "danger" ? t.background : t.foreground;
    return div().id(id).h(30).px(14).flex().items_center().rounded(8).cursor_pointer().bg(bg).text_color(fg).text_size(12.5).font_semibold()
      .hover((s) => s.opacity(0.88)).on_click(onClick);
  }

  renderCreate() {
    const t = theme(), c = this.create, close = () => closeModal();
    const where = c.dir || baseOf(c.root);
    return this.dialog("ft-create", {
      icon: "mods/filetree/file-plus.svg", tone: t.accent, title: c.kind === "dir" ? "Nouveau dossier" : "Nouveau fichier",
      body: [
        div().text_size(11.5).text_color(t.dim).truncate().child(`Dans ${where}`),
        div().h(32).px(10).flex().items_center().rounded(8).bg(t.foreground + "0a").border_1().border_color(this.problem ? t.ansi1 : t.foreground + "1f")
          .child(Input.new(this.input).flex_1().h_full().font_family("JetBrainsMono Nerd Font").text_size(12.5).text_color(t.foreground)),
        div().text_size(11.5).text_color(t.ansi1).child(this.problem ?? ""),
      ],
      buttons: [
        this.dialogButton("ft-create-cancel", "Annuler", "ghost", () => close()).child("Annuler"),
        this.dialogButton("ft-create-go", "Créer", "primary", (_e, cx) => this.submitCreate(cx)).child(this.busy ? "Création…" : "Créer"),
      ],
    });
  }

  submitRemove(cx) {
    const r = this.remove;
    this.busy = true; cx.notify();
    cx.spawn(async (cx) => {
      try {
        await removeEntry(r, r.rel);
        asksRefresh();
        notify({ title: r.on ? "Deleted" : "Moved to the Trash", body: r.rel, level: "info", timeout: 2500 });
        closeModal();
      } catch (e) { this.problem = String(e?.message ?? e); this.busy = false; cx.notify(); }
    });
  }

  renderRemove() {
    const t = theme(), r = this.remove, close = () => closeModal();
    const name = r.rel.split("/").pop();
    return this.dialog("ft-remove", {
      icon: "mods/filetree/trash.svg", tone: t.ansi1, title: `Supprimer ${r.isDir ? "le dossier" : "le fichier"} ${name} ?`,
      body: [
        div().text_color(r.on ? t.ansi1 : t.muted).child(r.on ? "Sur une machine distante il n'y a pas de corbeille : c'est définitif." : "Il part à la corbeille."),
        div().text_size(11.5).text_color(t.ansi1).child(this.problem ?? (r.isDir ? "Tout son contenu part avec lui." : "")),
      ],
      buttons: [
        this.dialogButton("ft-remove-cancel", "Annuler", "ghost", () => close()).child("Annuler"),
        this.dialogButton("ft-remove-go", "Supprimer", "danger", (_e, cx) => this.submitRemove(cx)).child(this.busy ? "Suppression…" : "Supprimer"),
      ],
    });
  }

  // The install runs in a visible pane, so its output and any sudo prompt are seen.
  submitInstall() {
    const all = panes(), cur = all.find((p) => p.focused) ?? all[0];
    run("pane.split", { direction: "right", ...(cur ? { pane: cur.pane } : {}), argv: ["sh", "-lc", INSTALL_NVIM] });
    closeModal();
  }

  renderNvimKeys() {
    const t = theme(), close = () => closeModal();
    const section = ([title, rows]) => v_flex().gap(2).pb(10)
      .child(div().pt(4).pb(4).text_size(11).font_bold().text_color(t.dim).child(title.toUpperCase()))
      .children(rows.map(([key, what]) => h_flex().gap(10).h(24).items_center()
        .child(div().w(150).flex_none().truncate().text_size(12.5).font_semibold().text_color(t.accent).child(key))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.muted).child(what))));
    return v_flex().id("ft-nvimkeys").size_full().min_h(0).p(16).gap(8).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().id("ft-nvimkeys-head").flex_none().mt(-16).mx(-16).pt(16).px(16).items_center().gap(10).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(div().flex_1().text_size(14).font_semibold().child("Neovim keys"))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child(svg("mods/pane/close.svg").size(13))))
      .child(div().text_size(11.5).text_color(t.dim).child("In normal mode. Press Esc first if a key types text."))
      .child(v_flex().id("ft-nvimkeys-list").flex_1().min_h(0).justify_start().overflow_y_scrollbar().children(NVIM_KEYS.map(section)));
  }

  renderInstall() {
    const t = theme(), i = this.install, close = () => closeModal();
    return this.dialog("ft-install", {
      icon: "mods/filetree/keyboard.svg", tone: t.accent, title: "Neovim n'est pas installé",
      body: [div().child(`L'installer${i.on ? ` sur ${i.on}` : ""} maintenant ? Ça se passe dans un nouveau pane.`)],
      buttons: [
        this.dialogButton("ft-install-cancel", "Annuler", "ghost", () => close()).child("Annuler"),
        this.dialogButton("ft-install-go", "Installer", "primary", () => this.submitInstall()).child("Installer"),
      ],
    });
  }

  drop(paths, cx) {
    if (!paths?.length || !this.root) return;
    const at = Date.now();
    if (this.lastDrop && at - this.lastDrop < 500) return; // the same drop, seen by two levels
    this.lastDrop = at;
    openModal(460, 540, { picker: { root: this.root, on: this.on ?? null, paths, current: this.dropTarget() } });
  }

  // The dialog's folders, listed one level at a time as they are opened.
  loadKids(rel, cx) {
    const p = this.picker;
    cx.spawn(async (cx) => {
      try {
        const { entries } = await listDir(join(p.root, rel), p.on);
        this.kids.set(rel, entries.filter((e) => e.dir).map((e) => e.name).sort((a, b) => a.localeCompare(b)));
      } catch { this.kids.set(rel, []); }
      cx.notify();
    });
  }

  dropGo(cx) {
    if (this.busy) return;
    this.busy = true; cx.notify();
    const p = this.picker, sel = this.sel;
    cx.spawn(async () => {
      await copyInto(p, sel, p.paths);
      asksRefresh();
      closeModal();
    });
  }

  renderPicker() {
    const t = theme(), p = this.picker, close = () => closeModal();
    const base = (x) => x.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
    const names = p.paths.slice(0, 3).map(base).join(", ") + (p.paths.length > 3 ? ` +${p.paths.length - 3}` : "");
    const rows = [];
    const walk = (rel, depth) => {
      const isOpen = this.openDirs.has(rel), kids = this.kids.get(rel);
      const label = rel ? rel.split("/").pop() : `${base(p.root)} (racine)`;
      rows.push(h_flex().id(`pick-${rel || "root"}`).h(28).flex_none().pl(4 + depth * 14).pr(10).gap(2).items_center().rounded(6)
        .when(rel === this.sel, (el) => el.bg(t.selected))
        .child(div().id(`pick-chev-${rel || "root"}`).size(20).flex_none().flex().items_center().justify_center().cursor_pointer().rounded(4)
          .hover((st) => st.bg(t.hover))
          .on_click((_e, cx) => {
            if (isOpen) this.openDirs.delete(rel); else { this.openDirs.add(rel); if (!this.kids.has(rel)) this.loadKids(rel, cx); }
            cx.notify();
          })
          .child(svg(ICON(`chevron-${isOpen ? "down" : "right"}`)).size(12).text_color(t.dim)))
        .child(h_flex().id(`pick-name-${rel || "root"}`).flex_1().min_w(0).h_full().gap(8).items_center().cursor_pointer()
          .on_click((_e, cx) => { this.sel = rel; cx.notify(); })
          .child(image(fileIcon(rel || "folder", true, isOpen, settings().dark !== false)).size(16).flex_none())
          .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(label))));
      if (isOpen) for (const k of kids ?? []) walk(rel ? `${rel}/${k}` : k, depth + 1);
    };
    walk("", 0);
    const target = this.sel ? this.sel : `${base(p.root)} (racine)`;
    return v_flex().id("ft-picker").size_full().min_h(0).p(16).gap(10).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().id("ft-picker-head").flex_none().mt(-16).mx(-16).pt(16).px(16).items_start().gap(10).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(14).font_semibold().child("Déposer dans…"))
          .child(div().text_size(11.5).text_color(t.dim).truncate().child(names)))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child(svg("mods/pane/close.svg").size(13))))
      .child(v_flex().id("ft-picker-list").flex_1().min_h(0).overflow_y_scrollbar().gap(1).children(rows))
      .child(h_flex().items_center().gap(10)
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(`→ ${target}`))
        .child(div().id("ft-picker-go").h(32).px(14).flex().items_center().rounded(8).cursor_pointer().bg(t.accent).text_color(t.accent_foreground ?? t.background)
          .text_size(12.5).font_medium().hover((st) => st.opacity(0.88))
          .on_click((_e, cx) => this.dropGo(cx)).child(this.busy ? "Copie…" : "Déposer ici")));
  }

  // A virtual list's rows can't hold handlers, so the list reports the row and
  // a second press on the same row within 450 ms is the double-click.
  press(rel, cx) {
    const r = this.rows().find((x) => x.rel === rel);
    if (!r) return;
    const now = Date.now(), double = this.lastPress?.rel === rel && now - this.lastPress.at < 450;
    this.lastPress = double ? null : { rel, at: now };
    this.handle.focus();
    this.cursor = rel;
    if (r.flat && r.e.dir) this.revealInTree(rel, cx);
    else if (r.e.dir) { if (this.hits) this.jump(cx); else if (!double) this.toggle(rel, cx); }
    else if (double) this.openFile(rel, cx);
    cx.notify();
  }

  // ── keyboard ─────────────────────────────────────────────────────────────────────────
  move(rows, delta) {
    if (!rows.length) return;
    const at = rows.findIndex((r) => r.rel === this.cursor);
    const next = Math.max(0, Math.min(rows.length - 1, at < 0 ? (delta > 0 ? 0 : rows.length - 1) : at + delta));
    this.cursor = rows[next].rel;
    this.scroll.scroll_to_item(next);
  }

  revealInTree(rel, cx) {
    this.setView("tree", cx);
    if (this.query) this.clearSearch(cx);
    this.cursor = rel;
    this.open(ancestors(rel), cx, () => { this.scrollTo = rel; });
  }

  key(e, cx) {
    const k = e.key, rows = this.rows(), cur = rows.find((r) => r.rel === this.cursor);
    if (this.typing) {
      if (k === "escape") { if (this.query) this.clearSearch(cx); else this.handle.focus(); }
      else if (k === "down" || k === "up") this.move(rows, k === "down" ? 1 : -1);
      else return;
      cx.stop_propagation(); cx.notify(); return;
    }
    if (this.file) {
      if (k === "escape" || k === "left" || k === "h") this.closePreview();
      else if (k === "o" && !this.on) openExternal(join(this.root, this.file)).catch(() => {});
      else return;
      cx.stop_propagation(); cx.notify(); return;
    }
    const shift = e.modifiers?.shift;
    if (k === "up" || k === "k") this.move(rows, -1);
    else if (k === "down" || k === "j") this.move(rows, 1);
    else if (k === "pageup") this.move(rows, -10);
    else if (k === "pagedown") this.move(rows, 10);
    else if (k === "home") this.move(rows, -rows.length);
    else if (k === "end") this.move(rows, rows.length);
    else if (k === "/") { this.input.focus(); }
    else if (k === "n") this.newEntry(shift ? "dir" : "file");
    else if ((k === "delete" || k === "backspace") && cur) this.removeSelected();
    else if (k === ".") { this.showHidden = !this.showHidden; this.savePrefs(); }
    else if (k === "escape") { if (this.query) this.clearSearch(cx); else this.cursor = ""; }
    else if (/^[1-9]$/.test(k) && VIEWS[Number(k) - 1]) this.setView(VIEWS[Number(k) - 1][0], cx);
    else if (!cur) return;
    else if (cur.flat && (k === "right" || k === "l")) this.revealInTree(cur.rel, cx);
    else if (cur.flat && (k === "left" || k === "h")) return;
    else if (cur.flat && cur.e.dir && (k === "enter" || k === "space")) this.revealInTree(cur.rel, cx);
    else if ((k === "right" || k === "l") && cur.e.dir && !cur.open) this.toggle(cur.rel, cx);
    else if (k === "left" || k === "h") { if (cur.e.dir && cur.open && !this.hits) this.toggle(cur.rel, cx); else if (dirOf(cur.rel) || cur.depth) { this.cursor = dirOf(cur.rel); this.scrollTo = this.cursor; } }
    else if (k === "enter") { if (this.hits) this.jump(cx); else if (cur.e.dir) this.toggle(cur.rel, cx); else this.openFile(cur.rel, cx); }
    else if (k === "space") { if (cur.e.dir) this.toggle(cur.rel, cx); else this.show(cur.rel, cx); }
    else if (k === "p" && !cur.e.dir) this.show(cur.rel, cx);
    else if (k === "y") copy(cx, shift ? join(this.root, cur.rel) : cur.rel);
    else if (k === "a") sendToAgent(cx, join(this.root, cur.rel));
    else return;
    cx.stop_propagation(); cx.notify();
  }

  // ── drawing ──────────────────────────────────────────────────────────────────────────
  button(id, label, tip, on, onClick, t, R) {
    return div().id(id).h(20).min_w(20).px(4).flex_none().flex().items_center().justify_center().rounded(R).cursor_pointer()
      .text_size(12).text_color(on ? t.foreground : t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { onClick(cx); cx.notify(); })
      .child(label);
  }

  pill(letter, color, R) {
    return div().size(16).flex_none().flex().items_center().justify_center().rounded(Math.min(R, 3)).bg(alpha(color, 0.15)).text_color(color).text_size(10).font_semibold().child(letter);
  }

  // A row of Recent: a status pill, the name, then what happened to it.
  flatRow(r, t, R, now) {
    const { rel, e } = r, tone = tones(t), selected = rel === this.cursor;
    const fl = this.flashOf(rel, true, now), lit = fl ? tone[fl.tone] : null;
    const h = r.recent, color = h.kind === "read" ? tone.purple : h.kind === "commit" ? tone.green : tone.orange;
    return h_flex().id(`ft-${rel}`).h(ROW).flex_none().pl(8).pr(10).gap(7).items_center().rounded(R).cursor_pointer()
      .when(selected, (el) => el.bg(t.selected)).when(!selected, (el) => el.hover((s) => s.bg(t.hover)))
      .when(Boolean(fl?.bright), (el) => el.bg(alpha(lit, 0.13)))
      .child(this.pill(h.kind === "read" ? "R" : h.kind === "commit" ? "C" : "W", color, R))
      .child(div().flex_none().max_w(Math.max(80, this.width * 0.5)).truncate().text_color(lit ?? t.foreground).child(e.name))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(dirOf(rel)))
      .child(div().flex_none().text_size(11).text_color(color).child(h.kind === "read" ? "read" : h.kind === "commit" ? "committed" : "wrote"))
      .child(div().flex_none().w(26).text_size(11).text_color(t.dim).text_right().child(ago(h.at)));
  }

  row(r, t, R, now) {
    if (r.flat) return this.flatRow(r, t, R, now);
    const { rel, e, depth, open } = r, g = this.git, tone = tones(t);
    const status = g.status.get(rel) ?? (this.underUntracked(rel) ? "?" : null);
    const ignored = !status && this.isIgnored(rel);
    const fl = this.flashOf(rel, open, now), lit = fl ? tone[fl.tone] : null;
    const gc = gitColor(t, status), hidden = e.name.startsWith(".");
    const nameColor = lit ?? (ignored ? t.dim : gc ?? (hidden ? t.muted : t.foreground));
    const loc = !e.dir ? g.diff.get(rel) : null, counts = e.dir ? g.counts.get(rel) : null;
    const meta = this.showSize
      ? (e.dir ? (this.sizes.has(rel) ? formatSize(this.sizes.get(rel)) : "…") : formatSize(e.size))
      : (!e.dir && !loc && this.width > 250 ? stamp(e.mtime) : "");
    const selected = rel === this.cursor;
    return h_flex().id(`ft-${rel}`).h(ROW).flex_none().pl(6 + depth * 14).pr(10).gap(6).items_center().rounded(R).cursor_pointer()
      .drag_paths([join(this.root, rel)], { on: this.on ?? null })
      .when(selected, (el) => el.bg(t.selected)).when(!selected, (el) => el.hover((s) => s.bg(t.hover)))
      .when(Boolean(fl?.bright), (el) => el.bg(alpha(lit, 0.13)))
      .child(e.dir ? svg(ICON(`chevron-${open ? "down" : "right"}`)).size(12).flex_none().text_color(t.dim) : div().w(12).flex_none())
      .child(image(fileIcon(rel, e.dir, open, settings().dark !== false)).size(16).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_color(nameColor).when(selected, (el) => el.font_medium())
        .when(status === "D" && !e.dir, (el) => el.line_through()).child(e.name + (e.link ? " ↪" : "")))
      .when(Boolean(meta), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(meta)))
      .when(Boolean(loc?.[0]), (el) => el.child(div().flex_none().text_size(11).text_color(t.ansi2).child(`+${loc[0]}`)))
      .when(Boolean(loc?.[1]), (el) => el.child(div().flex_none().text_size(11).text_color(t.ansi1).child(`−${loc[1]}`)))
      .when(Boolean(counts), (el) => el.children(this.countChips(counts, t)))
      .when(!counts && Boolean(status), (el) => el.child(div().flex_none().w(10).text_size(11).font_semibold().text_color(gc).child(status)))
      .when(!counts && !status && ignored, (el) => el.child(div().flex_none().w(10).text_size(11).text_color(t.dim).child("⊘")));
  }

  countChips(c, t) {
    const out = [];
    if (c[0]) out.push(div().flex_none().text_size(11).text_color(t.ansi2).child(`?:${c[0]}`));
    if (c[1]) out.push(div().flex_none().text_size(11).text_color(t.ansi11 ?? t.ansi3).child(`M:${c[1]}`));
    if (c[2]) out.push(div().flex_none().text_size(11).text_color(t.ansi1).child(`D:${c[2]}`));
    return out;
  }

  // Branch, totals, a bar of modified / new / deleted, and its legend.
  summary(t) {
    if (props()?.bare) return this.branchLine(t);
    const g = this.git, b = g.branch, tone = tones(t);
    if (!g.top) return h_flex().h(28).flex_none().px(10).gap(6).items_center().text_size(11.5).text_color(t.dim).border_b(1).border_color(t.border)
      .child(div().truncate().child(this.root ? "± no git repo · git status starts after git init" : ""));
    const lit = this.branchFlash ? tone[this.branchFlash.tone] : null, totals = g.diff.get("") ?? [0, 0];
    const c = g.counts.get("") ?? [0, 0, 0], total = c[0] + c[1] + c[2];
    const parts = [[c[1], tone.yellow, "modified"], [c[0], tone.green, "new"], [c[2], tone.red, "deleted"]].filter(([n]) => n > 0);
    const room = Math.max(40, this.width - 20 - 2 * (parts.length - 1));
    return v_flex().flex_none().px(10).pt(9).pb(8).gap(6).border_b(1).border_color(t.border)
      .child(h_flex().gap(6).items_center().text_size(12)
        .child(svg(ICON("git-branch")).size(12).flex_none().text_color(lit ?? t.foreground))
        .child(div().min_w(0).truncate().font_medium().text_color(lit ?? t.foreground).child(b?.head ?? "…"))
        .when(Boolean(b?.ahead), (el) => el.child(div().flex_none().text_color(tone.teal).child(`↑${b.ahead}`)))
        .when(Boolean(b?.behind), (el) => el.child(div().flex_none().text_color(tone.blue).child(`↓${b.behind}`)))
        .child(div().flex_1())
        .when(Boolean(totals[0]), (el) => el.child(div().flex_none().text_size(11.5).text_color(t.ansi2).child(`+${totals[0]}`)))
        .when(Boolean(totals[1]), (el) => el.child(div().flex_none().text_size(11.5).text_color(t.ansi1).child(`−${totals[1]}`))))
      .child(total
        ? h_flex().h(4).gap(2).children(parts.map(([n, color]) => div().h_full().w(Math.max(3, (room * n) / total)).bg(color)))
        : div().h(4).w_full().bg(t.raised))
      .child(h_flex().gap(12).items_center().text_size(11).text_color(t.dim)
        .when(!total, (el) => el.child(div().child("clean · nothing to commit")))
        .children(parts.map(([n, color, label]) => h_flex().flex_none().gap(4).items_center().child(div().size(7).bg(color)).child(`${n} ${label}`)))
        .child(div().flex_1().min_w(0).truncate().text_right().child(b?.upstream ?? "")));
  }

  // Redesign: the branch, ahead/behind, change counts and line totals on one mono line.
  branchLine(t) {
    const g = this.git, b = g.branch;
    const line = h_flex().h(24).flex_none().px(12).gap(6).items_center().border_t(1).border_b(1).border_color(t.border)
      .font_family("JetBrainsMono Nerd Font").text_size(11).text_color(t.dim);
    if (!g.top) return line.child(div().truncate().child(this.root ? "pas de dépôt git" : ""));
    const c = g.counts.get("") ?? [0, 0, 0], totals = g.diff.get("") ?? [0, 0];
    const parts = [[c[1], "modifié"], [c[0], "nouveau"], [c[2], "supprimé"]].filter(([n]) => n > 0)
      .map(([n, w]) => `${n} ${w}${n > 1 ? (w === "nouveau" ? "x" : "s") : ""}`);
    return line.tooltip(b?.upstream ?? "")
      .child(div().flex_none().text_color(t.accent).child(b?.head ?? "…"))
      .when(Boolean(b?.ahead), (el) => el.child(div().flex_none().child(`↑${b.ahead}`)))
      .when(Boolean(b?.behind), (el) => el.child(div().flex_none().child(`↓${b.behind}`)))
      .child(div().min_w(0).truncate().child(parts.length ? `· ${parts.join(" · ")}` : "· propre"))
      .when(Boolean(totals[0] || totals[1]), (el) => el.child(div().flex_none().child(`· +${totals[0]} −${totals[1]}`)));
  }

  footer(t) {
    const c = this.chip, tone = tones(t);
    if (!this.cursor && !c) return null;
    const color = c ? (c.state === "failed" ? tone.red : tone[c.tone] ?? t.accent) : null;
    const hash = c?.state === "done" ? c.detail.split(" ")[0] : "";
    return h_flex().h(24).flex_none().px(10).gap(8).items_center().text_size(11).border_t(1).border_color(t.border)
      .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(this.cursor ? this.cursor : ""))
      .when(Boolean(c), (el) => el.child(h_flex().flex_none().gap(4).items_center().text_color(color)
        .when(Boolean(ACTION_STATE[c.state]), (d) => d.child(svg(`state-icons/${ACTION_STATE[c.state]}.svg`).size(11).flex_none()))
        .child(div().when(c.state === "running", (d) => d.font_semibold()).child(c.state === "running" ? `${c.label}…` : c.label))
        .when(Boolean(hash), (d) => d.child(div().text_color(t.dim).child(hash)))));
  }

  renderMenu(cx) {
    const t = theme(), m = this.menu, R = frameLook().radius;
    const close = () => closeOverlay(props().overlay);
    const item = (id, label, act, icon, danger) => h_flex().id(id).h(28).px(10).gap(9).items_center().rounded(7).cursor_pointer().text_size(12.5)
      .text_color(danger ? t.ansi1 : t.foreground).hover((s) => s.bg(danger ? t.ansi1 + "1a" : t.accent + "26"))
      .on_click((_e, cx) => { close(); act(cx); })
      .child(svg(ICON(icon)).size(14).flex_none().text_color(danger ? t.ansi1 : t.muted)).child(label);
    const sep = () => div().h(1).mx(6).my(4).bg(t.foreground + "14");
    const items = [];
    if (!m.dir && MD_RE.test(m.rel)) items.push(item("m-md", "Aperçu formaté", () => openViewer(m.abs, m.on), "book-open"));
    if (!m.dir) items.push(item("m-preview", "Aperçu", () => setShared(`${NAME}.preview`, { root: m.root, rel: m.rel, n: Date.now() }), "eye"));
    if (!m.dir && m.local) items.push(item("m-open", "Ouvrir avec l'app par défaut", () => openExternal(m.abs).catch((e) => notify({ title: "Impossible d'ouvrir le fichier", body: String(e?.message ?? e), level: "error" })), "external-link"));
    if (m.local) items.push(item("m-reveal", window()?.platform === "macos" ? "Afficher dans le Finder" : "Afficher dans le dossier", () => revealExternal(m.abs).catch(() => {}), "folder-open"));
    items.push(item("m-rel", "Copier le chemin relatif", (cx) => copy(cx, m.rel), "copy"));
    items.push(item("m-abs", "Copier le chemin absolu", (cx) => copy(cx, m.abs), "copy"));
    // The panel sends it: the menu's timers end with the menu, so it couldn't put the clipboard back.
    items.push(item("m-send", "Envoyer à l'agent", () => setShared(`${NAME}.send`, { abs: m.abs, n: Date.now() }), "send"));
    const into = m.dir ? m.rel : dirOf(m.rel);
    items.push(sep());
    items.push(item("m-newfile", "Nouveau fichier…", () => openCreateDialog(m, into, "file"), "file-plus"));
    items.push(item("m-newdir", "Nouveau dossier…", () => openCreateDialog(m, into, "dir"), "folder-plus"));
    items.push(sep());
    items.push(item("m-delete", "Supprimer…", () => openRemoveDialog(m, m.rel, m.dir), "trash", true));
    return v_flex().id("ft-menu").size_full().p(5).gap(0).bg(t.popover ?? t.surface).text_color(t.foreground).children(items);
  }

  // Only a press on the header moves the window: the header marks its presses (children see them
  // first), the root stops every other one.
  modal(el) {
    return el.on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; });
  }

  render(cx) {
    if (props()?.backdrop) return div().id("ft-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    // The keys opened as a dialog by another mod (the pane header's button): reopened here as a window.
    if (this.nvimKeys && !props().modal) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) { this.reopened = true; openNvimKeys(); }
      return div();
    }
    if (this.create) return this.modal(this.renderCreate(cx));
    if (this.remove) return this.modal(this.renderRemove(cx));
    if (this.install) return this.modal(this.renderInstall(cx));
    if (this.nvimKeys) return this.modal(this.renderNvimKeys(cx));
    if (this.picker) return this.modal(this.renderPicker(cx));
    if (this.menu) return this.renderMenu(cx);
    try { viewport = globalThis.window.viewport_size(); } catch {}
    this.sync(cx);
    const send = shared(`${NAME}.send`);
    if (send && send.n !== this.seenSend) { this.seenSend = send.n; sendToAgent(cx, send.abs); }
    const req = shared(`${NAME}.preview`);
    if (req && req.n !== this.seenPreview) { this.seenPreview = req.n; if (req.root === this.root) this.show(req.rel, cx, true); }
    // Another mod (session-bar's changed chip) asks for a view.
    const want = shared(`${NAME}.view`);
    if (want && want.n !== this.seenView) {
      this.seenView = want.n;
      if (VIEWS.some(([v]) => v === want.view) && want.view !== this.view) { this.view = want.view; this.hits = null; this.closePreview(); this.savePrefs(); }
    }
    const t = theme(), look = frameLook(), R = look.radius, now = Date.now();
    const rows = this.file ? [] : this.rows();
    if (this.scrollTo !== null && this.scrollTo !== undefined) {
      const at = rows.findIndex((r) => r.rel === this.scrollTo);
      if (at >= 0) { this.scroll.scroll_to_item(at, "center"); this.scrollTo = null; }
      else if (!this.pending.size && !this.loading) this.scrollTo = null;
    }
    const title = this.file ?? (this.root ? baseOf(this.root) : "Files");
    const btn = (id, label, tip, on, fn) => this.button(id, label, tip, on, fn, t, R);
    const header = h_flex().h(look.header).flex_none().px(8).gap(4).items_center().bg(t.chrome).border_b(1).border_color(t.border).text_size(12)
      .when(Boolean(this.file), (el) => el.child(btn("ft-back", svg(ICON("chevron-left")).size(12), "Back to the tree (Esc)", false, () => this.closePreview())))
      .when(Boolean(this.file), (el) => el.child(image(fileIcon(this.file, false, false, settings().dark !== false)).size(14).flex_none()))
      .child(div().flex_1().min_w(0).truncate().font_medium().text_color(this.file ? t.foreground : t.muted).child(title))
      .when(Boolean(this.file), (el) => el
        .when(!this.on, (el) => el.child(btn("ft-ext", "↗", "Open in default app (o)", false, () => openExternal(join(this.root, this.file)).catch(() => {}))))
        .child(btn("ft-copy", "⧉", "Copy path", false, (cx) => copy(cx, this.file)))
        .child(btn("ft-send", "@", "Send to agent", false, (cx) => sendToAgent(cx, join(this.root, this.file)))))
      .when(!this.file, (el) => el.child(h_flex().flex_none().gap(2).items_center().children(VIEWS.map(([id, label, icon], i) => {
        const on = this.view === id;
        return h_flex().id(`ft-tab-${id}`).h(22).px(7).gap(5).flex_none().items_center().rounded(R).cursor_pointer().text_size(11.5)
          .text_color(on ? t.foreground : t.dim).when(on, (el) => el.bg(t.selected)).when(!on, (el) => el.hover((s) => s.bg(t.hover).text_color(t.foreground)))
          .tooltip(`${label} (${i + 1})`).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.setView(id, cx))
          .child(svg(ICON(icon)).size(12).flex_none())
          .when(on || this.width >= 300, (el) => el.child(label));
      }))));

    // Tools sit beside the filter box and change with the view.
    const tools = this.view === "tree" ? [
      btn("ft-up", "↑", "Up a folder", false, () => { if (!this.root) return; this.follow = false; this.pinned = this.root.replace(/[\\/][^\\/]+[\\/]?$/, "") || "/"; this.pinnedOn = this.on; this.pinnedSpace = location().space; }),
      btn("ft-home", "⌂", this.follow ? "Following the focused pane" : "Back to the focused pane's folder", this.follow, () => { this.follow = true; this.pinned = null; }),
      btn("ft-hidden", this.showHidden ? "◉" : "○", this.showHidden ? "Hide dotfiles (.)" : "Show dotfiles (.)", this.showHidden, () => { this.showHidden = !this.showHidden; this.savePrefs(); }),
      btn("ft-size", "Σ", this.showSize ? "Show dates" : "Show sizes", Boolean(this.showSize), () => { this.showSize = !this.showSize; this.savePrefs(); }),
      btn("ft-collapse", "⊟", "Collapse all", false, (cx) => this.collapseAll(cx)),
    ] : [
      btn("ft-forget", "⊘", "Clear the list", false, () => { this.history = []; try { localStorage.setItem("history", "[]"); } catch {} }),
    ];

    const bare = props()?.bare === true;
    const viewChips = h_flex().flex_none().gap(4).items_center().children(VIEWS.map(([id, label]) => {
      const on = this.view === id;
      return div().id(`ft-chip-${id}`).px(7).rounded_full().text_size(11).cursor_pointer()
        .bg(on ? t.accent + "26" : t.foreground + "0d").text_color(on ? t.foreground : t.muted)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.setView(id, cx))
        .child(id === "tree" ? "Tree" : "Récents");
    }));
    const root = v_flex().id(NAME).size_full().min_h(0).rounded(14).overflow_hidden().on_drop((e, cx) => this.drop(e.paths, cx)).when(!props()?.bare, (el) => el.bg(t.background).border_1().border_color(t.border)).text_color(t.foreground).text_size(13)
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .on_size_change((size, cx) => { if (Math.abs(size.width - this.width) > 4) { this.width = size.width; cx.notify(); } })
      .when(!bare || Boolean(this.file), (el) => el.child(header));

    if (this.file) {
      return root.child(this.code ? Editor.new(this.code).flex_1().min_h(0)
        : this.md !== null ? div().id("ft-md").flex_1().min_h(0).overflow_y_scrollbar().px(14).py(10).child(TextView.markdown("ft-md-text", this.md).selectable(true))
        : div().p(12).text_color(t.dim).child(this.fileError || "Loading file…"));
    }

    const q = this.query.trim();
    const note = this.error || (!this.root ? "No folder"
      : this.view === "recent" ? (rows.length ? null : q ? "No matches" : "Files Claude reads and writes here show up in this list")
      : this.searching && !rows.length ? "Searching…" : this.hits ? (rows.length ? null : "No matches") : this.loading && !rows.length ? "Loading files…" : !rows.length ? "Empty folder" : null);
    const filterRow = h_flex().flex_none().mx(bare ? 10 : 6).mt(bare ? 0 : 6).mb(bare ? 8 : 4).gap(bare ? 6 : 2).items_center()
        .child(h_flex().flex_1().min_w(0).h(26).px(8).gap(6).items_center().rounded(R).bg(t.canvas ?? t.background).border_1().border_color(this.typing ? t.accent : t.input ?? t.border).cursor_text()
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(svg(ICON("search")).size(12).flex_none().text_color(t.dim))
          .child(Input.new(this.input).flex_1().h_full().text_size(12).text_color(t.foreground))
          .when(Boolean(this.query), (el) => el.child(div().id("ft-clear").flex_none().text_size(12).text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => this.clearSearch(cx)).child("×"))))
        .when(bare, (el) => el.child(viewChips).child(btn("ft-more", "⋯", "Outils", Boolean(this.showTools), (cx) => { this.showTools = !this.showTools; cx?.notify?.(); })))
        .when(!bare, (el) => el.children(tools));
    const toolsRow = () => h_flex().flex_none().mx(10).mb(6).gap(2).items_center().children(tools);
    return root
      .when(bare, (el) => el.child(filterRow).when(Boolean(this.showTools), (el) => el.child(toolsRow())).child(this.summary(t)))
      .when(!bare, (el) => el.child(this.summary(t)).child(filterRow))
      .child(div().flex_1().min_h(0).relative().px(4).on_drop((e, cx) => this.drop(e.paths, cx))
        .child(v_virtual_list("ft-rows", rows.length, ROW, (i) => rows[i]?.rel ?? String(i), (range) => {
          const shown = rows.slice(range.start, range.end);
          this.visible = shown.filter((r) => !r.flat && r.e?.dir).map((r) => r.rel);
          return shown.map((r) => this.row(r, t, R, now));
        }).track_scroll(this.scroll).size_full().on_drop((e, cx) => this.drop(e.paths, cx))
          .on_item_click((rel, cx) => this.press(rel, cx))
          .on_item_secondary_click((rel, _e, cx) => { const r = this.rows().find((x) => x.rel === rel); if (!r) return; this.cursor = rel; this.openMenu(rel, r.e.dir); cx.notify(); }))
        .child(Scrollbar.vertical("ft-rows").viewport_from_layout().absolute().inset_0())
        .when(Boolean(note), (el) => el.child(div().absolute().top(4).left(0).right(0).px(10).text_size(12).text_color(t.dim).child(note))))
      .when(this.limited, (el) => el.child(div().px(10).py(3).text_size(11).text_color(t.dim).child(`Folders show their first ${PER_FOLDER} entries`)))
      .when(Boolean(this.hits?.length >= FIND_LIMIT), (el) => el.child(div().px(10).py(3).text_size(11).text_color(t.dim).child(`First ${FIND_LIMIT} matches · Enter jumps to the selected one`)))
      .when(Boolean(this.cursor || this.chip), (el) => el.child(this.footer(t)));
  }
}
