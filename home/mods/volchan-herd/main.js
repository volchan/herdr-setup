import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Slider, SliderTrack, SliderIndicator, SliderThumb, SliderState, Switch, TextareaState, Textarea } from "gpui-base";
import { exec, theme, props, layout, appHome, openOverlay, closeOverlay, checking, run, window, shared, setShared, readTextFile, writeTextFile, knownAgents, pickFiles, settings } from "herdr";
import { t, loadStrings, lang } from "./i18n.js";
import { reviveText } from "./revive-fr.js";

// The window of the shared setup, in sections along a sidebar: Overview (what is left to do, then what is in place),
// Agents, Connections (GitHub, calendars, sensors), Appearance (wallpaper, islands opacity), Revive, Mods (catalogue and
// install), Machines (remote machines), Backup (the config from before the setup). Opened from the rail (marked while
// something is left to do), from Mises à jour, and in small at the first launch of a space on a remote machine
// (props.remote) to choose the agents installed there. props.page opens it on a section.
const HERD = "Volchan's Herd";
const MODAL_KEY = "volchan-herd.modal";
const CLOSE_KEY = "volchan-herd.close";
const runFile = () => `${appHome()}/.setup-run.json`;
// A run that stopped writing for 15 min died with its process (machine asleep, killed).
const dead = (run) => run.state === "running" && Date.now() / 1000 - (run.at ?? 0) > 900;
// The last agents each machine reported, kept by Herdr's + menu (new-menu): shown at once while checked again.
const KNOWN = "new-menu.agents";
const STATUS = "volchan-herd.status";
const PATHENV = "PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin";
const GH_LOGIN = ["gh", "auth", "login", "-h", "github.com", "-s", "read:project"];
const MOD_ICON = { filetree: "folder-tree", "git-graph": "git-branch", "stats-panel": "cpu", "session-bar": "panel-bottom", "pull-requests": "git-pull-request",
  "gh-project": "square-kanban", "devpod-controls": "container", "port-forward": "arrow-right-left", "calendar-day": "calendar", timesheet: "clock", "auto-title": "type", revive: "rotate-ccw-clock" };
// The installed mods with a settings window, and the command that opens it (Volchan's Herd closes first). Each mod may
// publish "<mod>.summary" ({ text, todo }) for its row; without it the row shows the catalogue's description.
const SETTINGS_CMD = { "calendar-day": "calendar-day.setup", "stats-panel": "stats-panel.settings", timesheet: "timesheet.settings" };
// The sections, top to bottom, with their Lucide icons.
const SECTIONS = { overview: "house", agents: "bot", connections: "plug", appearance: "image", revive: MOD_ICON.revive, mods: "package", machines: "server", backup: "archive" };
const CONNECTIONS = ["gh", "calendars", "sensors"];
// The window, clamped to the app less 40 px; under NARROW_W the sidebar keeps only its icons.
const HERD_W = 960, HERD_H = 720, SIDEBAR_W = 216, SIDEBAR_NARROW = 56, NARROW_W = 760;
// The sensor tools stats-panel reads, per system (its own table): missing ones make "Installer les capteurs".
const SENSOR_TOOLS = { macos: ["macmon", "ismc"], linux: ["sensors"], windows: ["lhm"] };

const windows = () => window()?.platform === "windows";
const machineWord = () => (window()?.platform === "macos" ? "mac" : "pc");
// A tool from the Windows PATH, else through Homebrew's and the system's PATH (an app started from the Dock lacks them).
const tool = (cmd, args, opts) => (windows() ? exec(cmd, args, opts) : exec("env", [PATHENV, cmd, ...args], opts));
const py = (script, args, timeout) => tool(windows() ? "python" : "python3", ["-X", "utf8", script, ...args], { timeout });
// A command that couldn't run, as a failed one.
const failure = (e) => ({ code: 1, stderr: String(e?.message ?? e) });
const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } };
const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
const loc = (m, k) => (lang() === "en" ? m[`${k}_en`] : null) ?? m[k];
const repoName = (url) => (url ?? "").replace(/^https?:\/\//, "").replace(/\.git$/, "");

// setup.json changed in place (lang), only if nobody wrote it meanwhile.
async function editSetup(change) {
  const path = `${appHome()}/setup.json`, raw = await readTextFile(path).catch(() => null);
  let setup;
  try { setup = JSON.parse(raw); } catch { return; }
  if (!setup || change(setup) === false) return;
  await writeTextFile(path, `${JSON.stringify(setup, null, 2)}\n`, raw).catch(() => {});
}

// The wallpaper is the layout's background: an image copied into backgrounds/ (with its fit), else the theme colour.
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;
// The images this page copied into backgrounds/: the only ones it may delete (never the setup's own wallpaper).
const COPIES = "volchan-herd.wallpaperCopies";
const wallpaper = () => {
  const bg = layout()?.background;
  return bg && typeof bg === "object" && bg.image ? { image: bg.image, fit: bg.fit ?? "cover" } : null;
};
// The previews' shape (16:9) and size: kept as they were, their file names carry it.
const PREVIEW_W = 860, PREVIEW_H = 484, PREVIEW_MAX = 640;
const fileName = (path) => path.split(/[\\/]/).pop();
// Small copies per image ("cover" cropped to the preview's shape, "fit" whole): the full-size image is never drawn here.
const PREVIEW_PX = [PREVIEW_W * 2, PREVIEW_H * 2];
const previewOf = (image, kind) => `backgrounds/previews/${fileName(image).replace(/\.[^.]+$/, "")}-${kind}-${PREVIEW_PX.join("x")}.jpg`;
// Prints the image's "width height", then makes both previews unless they exist. "$1[0]": an animated GIF's first frame.
const SHRINK_SH = String.raw`W=$4 H=$5 m=
if command -v sips >/dev/null; then s=$(sips -g pixelWidth -g pixelHeight "$1" 2>/dev/null | awk '/pixelWidth/ { w = $2 } /pixelHeight/ { h = $2 } END { print w, h }')
else m=$(command -v magick || command -v convert) || exit 1; s=$("$m" "$1[0]" -format "%w %h" info:) || exit 1; fi
set -- "$1" "$2" "$3" $(echo "$s" | awk -v W="$W" -v H="$H" '$1 > 0 && $2 > 0 { a = W / $1; b = H / $2; k = a > b ? a : b; f = a < b ? a : b; if (f > 1) f = 1
  cw = $1 * k; ch = $2 * k; fw = int($1 * f + 0.5); fh = int($2 * f + 0.5)
  print $1, $2, int(cw) + (cw > int(cw)), int(ch) + (ch > int(ch)), (fw > 1 ? fw : 1), (fh > 1 ? fh : 1) }')
[ -n "$9" ] || exit 1
echo "$4 $5"
[ -s "$2" ] && [ -s "$3" ] && exit 0
mkdir -p "$(dirname "$2")"
if [ -z "$m" ]; then sips -s format jpeg -s formatOptions 82 -z "$7" "$6" "$1" --out "$2" >/dev/null && sips -c "$H" "$W" "$2" >/dev/null && sips -s format jpeg -s formatOptions 82 -z "$9" "$8" "$1" --out "$3" >/dev/null
else "$m" "$1[0]" -resize "$6x$7!" -gravity center -extent "$W"x"$H" -quality 82 "$2" && "$m" "$1[0]" -resize "$8x$9!" -quality 82 "$3"; fi`;
const SHRINK_PS = `param($src, $cover, $fit)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$s = [System.Drawing.Image]::FromFile($src)
$w = $s.Width; $h = $s.Height; "$w $h"
if ((Test-Path -LiteralPath $cover) -and (Test-Path -LiteralPath $fit)) { $s.Dispose(); exit 0 }
[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($cover))
function Shrink($bw, $bh, $dw, $dh, $p) { $b = New-Object System.Drawing.Bitmap([int]$bw, [int]$bh); $g = [System.Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.DrawImage($s, [int](($bw - $dw) / 2), [int](($bh - $dh) / 2), [int]$dw, [int]$dh); $b.Save($p, [System.Drawing.Imaging.ImageFormat]::Jpeg); $g.Dispose(); $b.Dispose() }
$k = [Math]::Max(${PREVIEW_PX[0]} / $w, ${PREVIEW_PX[1]} / $h); $f = [Math]::Min([Math]::Min(${PREVIEW_PX[0]} / $w, ${PREVIEW_PX[1]} / $h), 1)
$fw = [Math]::Max(1, [Math]::Round($w * $f)); $fh = [Math]::Max(1, [Math]::Round($h * $f))
Shrink ${PREVIEW_PX[0]} ${PREVIEW_PX[1]} ([Math]::Ceiling($w * $k)) ([Math]::Ceiling($h * $k)) $cover; Shrink $fw $fh $fw $fh $fit; $s.Dispose()`;
// powershell -Command joins its arguments into one script: values go in as a script block's parameters, quoted.
const psq = (v) => `'${String(v).replace(/['‘’‚‛]/g, "$&$&")}'`;
const ps = (script, args, timeout = 60000) => exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", `& { ${script} } ${args.map(psq).join(" ")}`], { timeout });
// Windows has no mkdir / cp / rm on exec's PATH: .NET there.
const copyFile = (src, dest) => (windows()
  ? ps("param($s, $d) [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($d)); [IO.File]::Copy($s, $d, $true)", [src, dest])
  : exec("mkdir", ["-p", dest.replace(/\/[^/]*$/, "")]).catch(() => null).then(() => exec("hc", ["exec", "cp", "-f", src, dest], { timeout: 60000 })));
const removeFiles = (rels) => (windows()
  ? ps("foreach ($p in $args) { Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue }", rels.map((f) => `${appHome()}/${f}`))
  : exec("rm", ["-f", ...rels.map((f) => `${appHome()}/${f}`)])).catch(() => {});
// Every image's ratio once its previews exist, 0 after a failure: the current wallpaper's stays while a new one is made.
const PREVIEWS = "volchan-herd.wallpaperPreviews";
const retryAt = {};
async function makePreviews(image) {
  const src = `${appHome()}/${image}`, cover = `${appHome()}/${previewOf(image, "cover")}`, fit = `${appHome()}/${previewOf(image, "fit")}`;
  const r = await (windows() ? ps(SHRINK_PS, [src, cover, fit])
    : tool("sh", ["-c", SHRINK_SH, "sh", src, cover, fit, ...PREVIEW_PX.map(String)], { timeout: 60000 })).catch(() => null);
  const [w, h] = r?.code === 0 ? r.stdout.trim().split(/\s+/).map(Number) : [];
  const ok = w > 0 && h > 0;
  // After a failure the image is tried again only every 10 min.
  if (!ok) retryAt[image] = Date.now() + 600000;
  setShared(PREVIEWS, { ...(shared(PREVIEWS) ?? {}), [image]: ok ? w / h : 0 });
  return ok;
}
const ratioOf = (c) => (c && shared(PREVIEWS)?.[c.image]) || null;
const noPreview = (c) => Boolean(c) && shared(PREVIEWS)?.[c.image] === 0;
// An old wallpaper's previews always go (its file only when this page copied it in), once the layout no longer uses it.
function dropWallpaper(image) {
  const copies = shared(COPIES) ?? [], own = copies.includes(image);
  removeFiles([...(own ? [image] : []), previewOf(image, "cover"), previewOf(image, "fit")]);
  if (own) setShared(COPIES, copies.filter((x) => x !== image));
  const { [image]: _gone, ...rest } = shared(PREVIEWS) ?? {};
  setShared(PREVIEWS, rest);
}
// Revive (an external mod) is driven through its CLI, as its own dialog runs it (its lib/runtime.js engineRunner):
// its install check (doctor), install, and the reboot messages. Its last state is shared, so a reopened window shows it.
const REVIVE_KEY = "volchan-herd.revive";
// A message is saved this long after the last keystroke, as Revive's own page did.
const REVIVE_SAVE_MS = 600;
// Revive's agents (its lib/core.js AGENTS): name, what Revive installs in it, the other keys Herdr may know it by.
const REVIVE_AGENTS = {
  claude: ["Claude Code", "hooks", ["claude-code"]], codex: ["Codex", "hooks"], pi: ["pi", "extension"], omp: ["omp", "extension", ["oh-my-pi"]],
  droid: ["Droid", "hooks", ["factory-droid"]], cursor: ["Cursor", "hooks", ["cursor-agent"]], copilot: ["Copilot CLI", "hooks", ["copilot-cli"]],
  agy: ["Antigravity CLI", "hooks", ["antigravity", "antigravity-cli"]], grok: ["Grok", "hooks"], muse: ["Muse", "plugin"], opencode: ["OpenCode", "plugin"],
};
// Herdr inside WSL runs exec() in the distro while appHome() names the Windows folder.
const inWsl = () => { try { return Boolean(settings()?.wsl); } catch { return false; } };
async function reviveRun(args) {
  let path = `${appHome()}/mods/revive/revive.mjs`, r;
  try {
    if (inWsl()) {
      const c = await exec("wslpath", ["-u", path]);
      path = c.stdout.trim();
      if (c.code !== 0 || !path.startsWith("/")) return { ok: false, error: c.stderr.trim() || t("rv.error.wsl") };
    }
    r = await exec("node", [path, ...args], { timeout: 60000 });
  } catch (e) { return { ok: false, error: t("rv.error.run", { error: e?.message ?? e }) }; }
  if (r.code !== 0) return { ok: false, error: reviveText((r.stderr || r.stdout).trim()) || t("rv.error.exit", { code: r.code }) };
  return { ok: true, out: r.stdout };
}
const parseOut = (r) => { if (!r?.ok) return null; try { return JSON.parse(r.out); } catch { return null; } };

// A #rrggbb colour at an opacity (0..1), as the islands draw their fill (islands-workspace-chrome's fade).
const fade = (c, o) => (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c) ? c : c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0"));

// Whole-layout writes take turns with islands-workspace-chrome's (its writeLayout) through this shared lock: each
// writes from the layout() it reads after taking it, and holds it until layout() shows its write.
const LAYOUT_LOCK = "layout.lock";
async function withLayoutLock(cx, fn) {
  for (;;) {
    const l = shared(LAYOUT_LOCK);
    if (!l || l.until < Date.now()) break;
    await cx.sleep(200);
  }
  const id = `volchan-herd-${Date.now()}-${Math.random()}`;
  setShared(LAYOUT_LOCK, { id, until: Date.now() + 40000 });
  try { return await fn(); } finally { if (shared(LAYOUT_LOCK)?.id === id) setShared(LAYOUT_LOCK, null); }
}

// The islands layout nests deeper than a host call takes (16 levels): it goes through the herdr-app CLI.
// layout.set saves the file, so runtime hides (a block hiding itself) are put back after a save, not saved.
async function setBackground(background) {
  const next = JSON.parse(JSON.stringify(layout())), hidden = [];
  next.background = background;
  const walk = (n) => { if (n.hidden) { hidden.push(n.id); delete n.hidden; } (n.children ?? []).forEach(walk); };
  walk(next);
  const r = await exec("herdr-app", ["do", "layout.set", JSON.stringify({ layout: next })], { timeout: 30000 });
  if (r.code !== 0) throw new Error(lastLine(r));
  for (const id of hidden) run("layout.hide", { id });
}

// layout() follows the saved file a moment later: true once it shows that image (undefined: the theme colour).
async function layoutShows(image, cx) {
  for (let i = 0; i < 30; i++) {
    if (layout()?.background?.image === image) return true;
    await cx.sleep(100);
  }
  return false;
}

// A window, so it can be moved; a frameless window over the app dims it as a dialog's backdrop does.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

function openModal(width, height, p) {
  // The veil already up (this mod's, another's, or one a window just closed is handing over) carries over to the
  // new window: one veil the whole time, no flash between two windows.
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const before = [modalId, shared(MODAL_KEY)?.modal, prev?.modal, props()?.overlay]; // props().overlay: the dialog it reopens from
  backdropId = veil ?? openOverlay({ mod: "volchan-herd", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "volchan-herd", kind: "window", width, height, props: { ...p, width, backdropId } });
  for (const id of new Set(before)) if (id && id !== modalId && id !== backdropId) closeOverlay(id);
  if (prev?.key && prev.key !== MODAL_KEY) setShared(prev.key, null);
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId, remote: p.remote ?? null });
  setShared("ui.modal", { key: MODAL_KEY, modal: modalId, backdrop: backdropId });
}

function closeModal(keepVeil = false) {
  // keepVeil: the next window (opened right after, by this mod or another) takes the veil over; unclaimed, it goes in 1.5 s.
  const kept = shared(MODAL_KEY) ?? {}, u = shared("ui.modal"), veil = keepVeil ? u?.backdrop ?? null : null;
  const current = u && (u.key === MODAL_KEY || u.backdrop === props()?.overlay);
  const ids = [modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId, ...(current ? [u.modal, u.backdrop] : [])];
  for (const id of new Set(ids)) if (id && id !== veil) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
  if (current) {
    if (u.key && u.key !== MODAL_KEY) setShared(u.key, null);
    setShared("ui.modal", veil ? { key: null, modal: null, backdrop: veil, until: Date.now() + 1500 } : null);
  }
}

export default class VolchanHerd extends View {
  init(_p, cx) {
    if (props()?.backdrop) {
      cx.timer.every(250, () => {
      // A close request no window took within 2 s (it is gone): the veil closes everything. Older ones are stale.
      const age = Date.now() - (shared(CLOSE_KEY)?.at ?? 0);
      if (age > 2000 && age < 5000) { setShared(CLOSE_KEY, null); closeModal(); return; }
      // Kept while it is the veil of the open window, or for the moment a window hands it over to the next one.
      const u = shared("ui.modal"), id = props().overlay;
      if (u?.backdrop === id && (u.modal || (u.until ?? 0) > Date.now())) return;
      if (u?.backdrop === id) setShared("ui.modal", null);
      closeOverlay(id);
    });
      return;
    }
    this.keys = cx.focus_handle();
    if (!checking()) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    if (!props()?.modal && !checking()) return;
    if (props()?.modal) this.keys.focus();
    this.remote = props()?.remote ?? null;
    this.section = SECTIONS[props()?.page] ? props().page : "overview";
    this.local = null; this.catalogue = []; this.defs = {}; this.origins = {}; this.doctor = null; this.calendars = null; this.gh = null;
    this.known = shared(KNOWN)?.[this.remote ?? ""] ?? null; this.agentsChecking = true;
    this.pick = null; this.main = null; this.expanded = false; this.editing = false; this.applying = false; this.applyError = null;
    this.choice = {}; this.queue = []; this.results = {}; this.fresh = new Set(); this.busy = null;
    this.rvPending = {};
    if (!this.remote) { this.initWallpaper(); this.initRevive(); }
    if (checking()) return;
    // The backdrop asks for the window to close: it goes the way Esc does (typed text saved first).
    if (props()?.modal) {
      cx.timer.every(250, (cx) => {
        const ask = shared(CLOSE_KEY);
        if (ask?.id === props().overlay && Date.now() - ask.at < 2000) { setShared(CLOSE_KEY, null); this.dismiss(cx); }
      });
    }
    this.start(cx);
  }

  initWallpaper() {
    this.wpBusy = null; this.wpSaving = false; this.wpError = null; this.wpOver = false; this.opChain = Promise.resolve();
    this.opacity = SliderState.new({ min: 40, max: 100, step: 5, value: Math.round((shared("islands.opacity") ?? 1) * 100) });
    this.opacity.on("change", (_v, cx) => cx.notify());
    this.opacity.on("release", (v, cx) => this.saveOpacity(v, cx));
  }

  initRevive() {
    this.rv = checking() ? { version: "0.0.0", doctor: { claude: true, opencode: false, shell: { zsh: true } }, msgs: { pre: "", post: "", postOn: true, defaults: { pre: "", post: "" } } }
      : shared(REVIVE_KEY) ?? null;
    this.rvRevs = {}; this.rvChain = Promise.resolve(); this.rvQueued = 0; this.rvGen = 0; this.rvTyping = null;
    this.rvError = null; this.rvNote = null; this.rvBusy = false; this.rvAreas = {};
    for (const k of ["post", "pre"]) {
      const area = TextareaState.new({ value: this.rv?.msgs?.[k] ?? "" });
      area.set_auto_grow(2, 6);
      area.on("change", (_e, cx) => this.rvEdit(k, cx));
      area.on("focus", (_e, cx) => { this.rvTyping = k; cx.notify(); });
      area.on("blur", (_e, cx) => { if (this.rvTyping === k) this.rvTyping = null; cx.notify(); });
      this.rvAreas[k] = area;
    }
  }

  // ---------- data ----------
  async readLocal() {
    const home = appHome();
    const answers = await readJson(`${home}/setup.json`);
    const publish = answers ? null : ((await readTextFile(`${home}/.publish-repo`).catch(() => null)) ?? "").trim() || null;
    const clone = answers?.source ?? publish;
    const catalogue = clone ? await readJson(`${clone}/setup/mods.json`) : null;
    const defs = clone ? await readJson(`${clone}/setup/agents.json`) : null;
    const upstream = clone ? await readJson(`${clone}/home/upstream.json`) : null;
    const version = answers?.version ?? (clone ? ((await readTextFile(`${clone}/VERSION`).catch(() => null)) ?? "").trim() : null);
    const cal = await readJson(`${home}/data/calendar-day.json`);
    let backup = null;
    for (const name of ["backup-before-volchan-herd", "backup-avant-setup"]) {
      if (!backup && answers && await readTextFile(`${home}.${name}/AGENTS.md`).catch(() => null)) backup = `${home}.${name}`;
    }
    return { local: { role: answers ? "install" : publish ? "source" : null, clone, version, answers, backup },
      catalogue: catalogue?.optional ?? [], defs: defs?.agents ?? {}, origins: upstream?.mods ?? {}, calendars: cal?.sources?.length ?? 0 };
  }

  async readDoctor(local = this.local) {
    if (!local?.clone) return null;
    try {
      const r = await py(`${local.clone}/setup/configure.py`, ["--doctor", "--home", appHome()], 60000);
      return JSON.parse(r.stdout);
    } catch { return null; }
  }

  setupRun(args) { return py(`${this.local.clone}/setup/configure.py`, [...args, "--home", appHome()], 600000); }

  start(cx) {
    if (!this.remote) this.loadRevive(cx);
    cx.spawn(async (cx) => {
      const d = await this.readLocal();
      // The last statuses (agents, mods, GitHub) stay in memory: the window shows them at once, whole, and
      // only redraws if the fresh check finds something different. The first open waits for the check (up to 4 s).
      const key = this.remote ?? "", cached = shared(STATUS)?.[key];
      const agents = this.fetchAgents();
      const rest = this.remote ? null : this.readDoctor(d.local).then(async (doctor) => [doctor, await this.githubOk(doctor, d.local)]);
      const all = Promise.all([agents, rest]);
      const first = cached ?? await Promise.race([all, cx.sleep(4000).then(() => null)]);
      Object.assign(this, d);
      if (first) this.settle(first);
      // A run started before a reload (or one whose end nobody saw yet): shown again, followed to its end.
      const run = this.remote ? null : await readJson(runFile());
      if (run && (run.state === "running" || !run.seen)) {
        this.follow(run, cx);
        if (!props()?.page) this.section = "mods";
        if (this.run.state !== "running") this.finish(cx);
      }
      this.ready = true;
      cx.notify();
      const fresh = await all;
      if (JSON.stringify(fresh) !== JSON.stringify(first)) { this.settle(fresh); cx.notify(); }
      this.remember();
    });
    // The rail's button marks what is left here; the wallpaper needs its previews.
    if (!this.remote) {
      this.measure(cx);
      cx.timer.every(1000, (cx) => { this.publishTodo(); this.poll(cx); this.measure(cx); });
    }
  }

  async fetchAgents() {
    let list = null;
    try { list = await knownAgents({ on: this.remote }); } catch {}
    if (list) setShared(KNOWN, { ...(shared(KNOWN) ?? {}), [this.remote ?? ""]: list });
    return list;
  }

  remember() {
    setShared(STATUS, { ...(shared(STATUS) ?? {}), [this.remote ?? ""]: [this.known, this.remote ? null : [this.doctor, this.gh]] });
  }

  settle([list, rest]) {
    this.known = list ?? this.known ?? [];
    this.agentsChecking = false;
    if (rest) [this.doctor, this.gh] = rest;
  }

  checkAgents(cx) {
    this.agentsChecking = true;
    cx.spawn(async (cx) => {
      const list = await this.fetchAgents();
      this.known = list ?? this.known ?? [];
      this.agentsChecking = false;
      this.remember();
      cx.notify();
    });
  }

  // gh signed in, for the GitHub row: only asked when a mod that needs it is installed and gh is there.
  async githubOk(doctor, local) {
    const installed = (id) => Boolean(doctor?.mods?.find((m) => m.id === id)?.installed);
    if (!local || (!installed("pull-requests") && !installed("gh-project")) || !doctor?.tools?.gh) return null;
    try { return (await tool("gh", ["auth", "status"], { timeout: 20000 })).code === 0; } catch { return null; }
  }

  has(id) { return Boolean(this.doctor?.mods?.find((m) => m.id === id)?.installed) || this.results[id]?.ok === true; }

  // ---------- agents ----------
  chosen() {
    if (this.remote) return shared("herd.machines")?.[this.remote] ?? null;
    const a = this.local?.answers;
    return a?.agents ? { agents: a.agents, main: a.main_agent } : shared("herd.agents") ?? null;
  }

  agentLists() {
    const known = this.known ?? [], byKey = new Map(known.map((a) => [a.key, a]));
    const installed = known.filter((a) => a.installed && this.defs[a.key]);
    const missing = Object.keys(this.defs).filter((id) => !byKey.get(id)?.installed)
      .map((id) => byKey.get(id) ?? { key: id, name: this.defs[id].name, icon: `icons/${id}.svg`, tint: false });
    return { installed, missing, others: known.filter((a) => !this.defs[a.key]).length };
  }

  // The checked agents: what was chosen (still installed), else every installed one.
  picked(installed) {
    if (this.pick) return this.pick.filter((id) => installed.some((a) => a.key === id));
    const was = this.chosen()?.agents?.filter((id) => installed.some((a) => a.key === id));
    return was?.length ? was : installed.map((a) => a.key);
  }

  mainOf(pick) {
    const m = this.main ?? this.chosen()?.main;
    return pick.includes(m) ? m : pick[0] ?? null;
  }

  toggle(id, installed, cx) {
    const pick = this.picked(installed);
    this.pick = pick.includes(id) ? pick.filter((x) => x !== id) : installed.map((a) => a.key).filter((x) => x === id || pick.includes(x));
    cx.notify();
  }

  applyAgents(ids, main, cx) {
    if (this.applying) return;
    this.applying = true; this.applyError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      if (this.remote) {
        setShared("herd.machines", { ...(shared("herd.machines") ?? {}), [this.remote]: ids.length ? { agents: ids, main } : { none: true } });
        closeModal();
        return;
      }
      let error = null, answers = this.local.answers;
      if (this.local.role === "install") {
        try {
          const r = await this.setupRun(["--agents", ids.join(","), "--main", main]);
          if (r.code !== 0) error = lastLine(r);
        } catch (e) { error = String(e?.message ?? e); }
        if (!error) answers = await readJson(`${appHome()}/setup.json`);
      }
      if (!error) setShared("herd.agents", { agents: ids, main });
      this.applying = false; this.applyError = error;
      if (!error) { this.local = { ...this.local, answers }; this.editing = false; this.pick = null; this.main = null; this.expanded = false; }
      cx.notify();
    });
  }

  // ---------- optional mods ----------
  mods() {
    const doc = this.doctor, os = window()?.platform, ans = this.local?.answers ?? {};
    const state = new Map((doc?.mods ?? []).map((m) => [m.id, m]));
    return this.catalogue.filter((m) => state.get(m.id)?.supported ?? (!m.os?.length || m.os.includes(os))).map((m) => {
      const d = state.get(m.id), missing = d?.missing ?? [];
      const installed = Boolean(d?.installed) || this.results[m.id]?.ok === true;
      let recorded = null;
      if ((ans.never ?? []).includes(m.id)) recorded = "never";
      else if ((ans.later ?? []).includes(m.id)) recorded = "later";
      const choice = this.choice[m.id] ?? recorded ?? (missing.length ? "later" : "add");
      const needs = (m.needs ?? []).map((alts) => ({ label: alts.join(t("mods.or")), ok: doc ? !missing.includes(alts.join(" or ")) : null }));
      // Still to decide, as the rail's mark counts it: never offered, or put off; never the refused ones.
      const pending = this.local?.role === "install" && !installed && recorded !== "never" && (recorded === "later" || !(ans.known ?? ans.skip ?? []).includes(m.id));
      return { ...m, label: loc(m, "label") ?? m.id, desc: loc(m, "desc") ?? "", installed, missing, needs, choice, recorded, pending, repo: repoName(this.origins[m.id]?.repo) };
    });
  }

  // Plus tard and Jamais are recorded at once (no reinstall); Installer waits for the footer's button.
  answer(m, c, cx) {
    this.choice[m.id] = c;
    cx.notify();
    if (c === "add" || this.local?.role !== "install" || m.recorded === c) return;
    cx.spawn(async (cx) => {
      await this.setupRun([c === "never" ? "--never" : "--later", m.id]).catch(() => null);
      const answers = await readJson(`${appHome()}/setup.json`);
      this.local = { ...this.local, answers: answers ?? this.local.answers };
      cx.notify();
    });
  }

  // Every chosen mod in one run (one download pass, one backup), started detached with a progress file
  // (.setup-run.json): installing reloads mods and can reload the window, the file says where it is.
  // The agents checked on the setup page, not recorded yet: the install button records them with the mods.
  unsavedAgents() {
    if (this.remote || this.chosen() || this.local?.role !== "install") return [];
    const { installed } = this.agentLists(), pick = this.picked(installed);
    return pick.length ? ["--agents", pick.join(","), "--main", this.mainOf(pick)] : [];
  }

  install(ids, cx, extra = []) {
    if (this.busy || !ids.length) return;
    this.follow({ mods: ids, state: "running", step: "start", at: Date.now() / 1000 }, cx);
    cx.spawn(async (cx) => {
      const r = await this.setupRun(["--add", ids.join(","), ...extra, "--progress", "--detach"]).catch(failure);
      if (r.code !== 0) { this.follow({ mods: ids, state: "failed", error: lastLine(r) }, cx); this.finish(cx); }
    });
  }

  // The view of a run: its mods under way together, then all done or all failed together.
  follow(run, cx) {
    if (dead(run)) run = { ...run, state: "failed", error: t("progress.interrupted") };
    this.run = run;
    this.queue = run.mods ?? [];
    // One run for every mod: they are all under way together, at the run's step (a download, then the install).
    this.busy = run.state === "running";
    this.step = run.step; this.current = run.current ?? null; this.fetched = new Set(run.fetched ?? []);
    for (const id of this.queue) {
      if (run.state === "done") { this.results[id] = { ok: true }; this.fresh.add(id); }
      else if (run.state === "failed") this.results[id] = { ok: false, error: run.error ?? "" };
      else delete this.results[id];
    }
    cx.notify();
  }

  // Polled every second while a run is on; its end refreshes what the mods changed, once.
  async poll(cx) {
    if (this.run?.state !== "running" || this.polling) return;
    this.polling = true;
    const doc = await readJson(runFile());
    this.polling = false;
    // Until the new run writes its file, the one there is an older run's.
    const ours = doc && (this.run.started ? doc.started === this.run.started : (doc.started ?? 0) >= (this.run.at ?? 0) - 5);
    if (ours) this.follow(doc, cx);
    else if (this.run.state === "running") this.follow(this.run, cx);
    if (this.run.state !== "running") this.finish(cx);
  }

  finish(cx) {
    cx.spawn(async (cx) => {
      const doctor = await this.readDoctor();
      const answers = await readJson(`${appHome()}/setup.json`);
      const d = await this.readLocal();
      const gh = await this.githubOk(doctor ?? this.doctor, this.local);
      // Seen; a dead run is written as failed, so nothing (the rail at launch) takes it for one still going.
      const raw = await readTextFile(runFile()).catch(() => null);
      let doc = null;
      try { doc = JSON.parse(raw); } catch {}
      if (doc) {
        const end = dead(doc) ? { state: "failed", error: t("progress.interrupted") } : {};
        await writeTextFile(runFile(), JSON.stringify({ ...doc, ...end, seen: true }), raw).catch(() => {});
      }
      this.doctor = doctor ?? this.doctor; this.calendars = d.calendars; this.gh = gh ?? this.gh;
      this.local = { ...this.local, answers: answers ?? this.local.answers };
      this.remember();
      cx.notify();
    });
  }

  // ---------- what is left to set up ----------
  todo() {
    const rows = [], fresh = (id) => this.fresh.has(id);
    if (this.doctor?.tools?.gh && (this.has("pull-requests") || this.has("gh-project")) && this.gh !== null) {
      rows.push(this.gh
        ? { id: "gh", icon: "key-round", done: true, title: t("row.githubConnected"), text: t("row.githubConnectedText") }
        : { id: "gh", icon: "key-round", title: t("row.connectGithub"), text: t("row.connectGithubText"), action: t("row.connect"), primary: t("row.connectGithub"),
          isNew: fresh("pull-requests") || fresh("gh-project"), cmd: ["terminal.open", { argv: GH_LOGIN, place: "down", name: "GitHub" }] });
    }
    if (this.has("calendar-day")) {
      const open = ["calendar-day.setup"];
      rows.push(this.calendars
        ? { id: "calendars", icon: "calendar", done: true, title: t("row.calendarsActive", { n: this.calendars }), text: t("row.calendarsActiveText"), action: t("row.change"), cmd: open }
        : { id: "calendars", icon: "calendar", title: t("row.chooseCalendars"), text: t("row.chooseCalendarsText"), action: t("row.choose"), primary: t("row.chooseCalendars"), isNew: fresh("calendar-day"), cmd: open });
    }
    const os = window()?.platform, info = shared("stats.info")?.local;
    const missingTools = info ? (SENSOR_TOOLS[os] ?? []).filter((x) => !info.tools?.includes(x)) : [];
    if (this.has("stats-panel") && missingTools.length) {
      const open = ["stats-panel.sensors"];
      rows.push(shared("stats.sensors")?.local === "never"
        ? { id: "sensors", icon: "cpu", optional: true, quiet: true, title: t("row.sensorsSkipped"), text: t("row.sensorsSkippedText"), action: t("row.install"), cmd: open }
        : { id: "sensors", icon: "cpu", optional: true, title: t("row.installSensors"), text: t("row.installSensorsText"), action: t("row.install"), cmd: open });
    }
    for (const [machine, c] of Object.entries(shared("herd.machines") ?? {})) {
      if (c?.later) rows.push({ id: `machine-${machine}`, icon: "server", title: t("remote.laterRow", { machine }), text: t("remote.laterRowText"), action: t("row.choose"), primary: t("row.choose"), go: (cx) => this.openRemote(machine, cx) });
    }
    // Revive, when installed: one thing to do while its setup is incomplete (its section has Install).
    const rv = this.reviveState();
    if (rv.todo) rows.push({ id: "revive", icon: SECTIONS.revive, title: t("row.revive"), text: rv.line, action: t("rv.complete"), go: (cx) => this.openSection("revive", cx) });
    // A row's command runs in the app, once this window is closed.
    // A row opening another settings window hands it the veil (no flash); a terminal gets none.
    for (const r of rows) if (r.cmd) r.go = (cx) => this.flushThen(cx, () => { closeModal(r.cmd[0] !== "terminal.open"); run(...r.cmd); });
    return rows;
  }

  openSection(section, cx) {
    if (this.section === "mods" && section !== "mods" && !this.busy) this.queue = [];
    this.section = section; this.wpError = null;
    if (section === "revive") { this.rvError = null; this.rvNote = null; this.loadRevive(cx); }
    cx.notify();
  }

  // ---------- wallpaper ----------
  // One layout write at a time (image, fit, theme colour); `make` gives the new background or throws the error to show.
  // The old image and its previews go once the layout shows the new value and still does a moment later (no other
  // write put the old one back); a new image that didn't make it goes.
  writeWallpaper(cx, make, copying = null) {
    if (this.wpSaving) return;
    this.wpSaving = true; this.wpBusy = copying; this.wpError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      let old, image, shown = false, error = null;
      try {
        const background = await make();
        image = background?.image;
        await withLayoutLock(cx, async () => {
          old = wallpaper()?.image;
          await setBackground(background);
          shown = await layoutShows(image, cx);
        });
      } catch (e) { error = e?.title ? e : { title: t("wp.error.save"), text: t("wp.error.saveText"), detail: String(e?.message ?? e) }; }
      if (error && image && image !== old && layout()?.background?.image !== image) dropWallpaper(image);
      this.wpSaving = false; this.wpBusy = null; this.wpError = error;
      cx.notify();
      if (error || !shown || !old || old === image) return;
      await cx.sleep(2000);
      if (layout()?.background?.image !== old) dropWallpaper(old);
    });
  }

  // A picked or dropped file: copied into backgrounds/, its previews made, then the layout points at it.
  useImage(src, cx) {
    if (this.wpSaving) return;
    const name = fileName(src);
    if (!IMAGE_EXT.test(src)) { this.wpError = { title: t("wp.error.notImage", { name }), text: t("wp.error.notImageText") }; cx.notify(); return; }
    const rel = `backgrounds/bg-${Date.now().toString(36)}.${src.split(".").pop().toLowerCase()}`;
    this.writeWallpaper(cx, async () => {
      const c = await copyFile(src, `${appHome()}/${rel}`).catch(failure);
      if (c.code !== 0) {
        removeFiles([rel]);
        throw { title: t("wp.error.copy", { name }), text: t("wp.error.copyText"), detail: lastLine(c) };
      }
      setShared(COPIES, [...(shared(COPIES) ?? []), rel]);
      await makePreviews(rel);
      return { image: rel, fit: wallpaper()?.fit ?? "cover" };
    }, name);
  }

  pickImage(cx) {
    if (this.wpSaving) return;
    cx.spawn(async (cx) => {
      let paths = null;
      try { paths = await pickFiles({ prompt: t("wp.pick") }); } catch (e) {
        this.wpError = { title: t("wp.error.picker"), text: t("wp.error.pickerText"), detail: String(e?.message ?? e) };
        cx.notify();
        return;
      }
      if (paths?.[0]) this.useImage(paths[0], cx);
    });
  }

  setFit(fit, cx) {
    const c = wallpaper();
    if (c && c.fit !== fit) this.writeWallpaper(cx, () => ({ image: c.image, fit }));
  }

  useTheme(cx) {
    if (wallpaper()) this.writeWallpaper(cx, () => "canvas");
  }

  // islands-workspace-chrome watches this machine's choice (data/, over its settings.json): the islands and the
  // terminals' panel take the new opacity at once, and no mod reloads (a write in mods/ would reload every copy).
  // Saves go one after another; a failed one puts the slider back to the file's value.
  saveOpacity(v, cx) {
    const job = this.opChain.then(() => this.writeOpacity(v / 100));
    this.opChain = job.catch(() => {});
    cx.spawn(async (cx) => {
      const r = await job.catch((e) => ({ error: String(e?.message ?? e) }));
      if (!r) {
        if (this.wpError?.opacity) { this.wpError = null; cx.notify(); }
        return;
      }
      this.opacity.set_value(Math.round((r.now ?? shared("islands.opacity") ?? 1) * 100));
      this.wpError = { opacity: true, title: t("wp.error.opacity"), text: t("wp.error.opacityText"), detail: r.error };
      cx.notify();
    });
  }

  // A file changed between the read and the write is read again, once.
  async writeOpacity(o) {
    const path = `${appHome()}/data/islands-workspace-chrome/opacity.json`;
    let error = null, now;
    for (let i = 0; i < 2; i++) {
      const raw = await readTextFile(path).catch(() => null);
      let s;
      try { s = raw === null ? {} : JSON.parse(raw) ?? {}; } catch (e) { return { error: String(e?.message ?? e) }; }
      now = typeof s.opacity === "number" ? s.opacity : undefined;
      if (s.opacity === o && s.main_opacity === o) return null;
      try { await writeTextFile(path, `${JSON.stringify({ ...s, opacity: o, main_opacity: o }, null, 2)}\n`, raw); return null; } catch (e) { error = String(e?.message ?? e); }
    }
    return { error, now };
  }

  // The window's wallpaper behind small islands drawn at the chosen opacity: what the opacity lets through.
  wallpaperPreview(th, c) {
    const fill = fade(th.chrome ?? th.surface, this.opacity.value() / 100), bar = (w, color) => div().h(4).mx(6).mt(6).rounded(2).w(w).bg(color ?? th.foreground + "24");
    const isl = (l, tp, w, h, ...bars) => div().absolute().left(l).top(tp).w(w).h(h).rounded(6).bg(fill).border_1().border_color(th.border).children(bars);
    const pill = () => h_flex().absolute().left(10).bottom(10).h(24).px(10).gap(6).items_center().rounded_full().bg(fill).border_1().border_color(th.border).text_size(11.5);
    return div().id("vh-wp-preview").relative().w(this.previewW()).h(Math.round(this.previewW() * PREVIEW_H / PREVIEW_W)).flex_none().rounded(10).overflow_hidden().border_1().border_color(th.foreground + "24").bg(th.canvas ?? th.background)
      .on_mouse_down("left", () => { this.pressedHere = true; })
      // A press elsewhere in the window (the opacity slider) drags no file either.
      .on_mouse_down_out(() => { this.pressedOut = true; })
      .on_window_mouse_up("left", (_e, cx) => { this.pressedHere = this.pressedOut = false; if (this.wpOver) { this.wpOver = false; cx.notify(); } })
      // No event says that files are dragged over: a move with the button held that didn't start in the window is one.
      .on_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.pressedHere = this.pressedOut = false;
        const over = e.pressed_button === "left" && !this.pressedHere && !this.pressedOut;
        if (over !== this.wpOver) { this.wpOver = over; cx.notify(); }
      })
      .on_hover((h, cx) => { if (!h && this.wpOver) { this.wpOver = false; cx.notify(); } })
      .on_drop((e, cx) => { this.wpOver = false; if (e.paths?.[0]) this.useImage(e.paths[0], cx); else cx.notify(); })
      .when(Boolean(ratioOf(c)), (el) => el.child((c.fit === "contain" ? this.placed(image(previewOf(c.image, "fit")).absolute(), c) : image(previewOf(c.image, "cover")).absolute().left(0).top(0).size_full()).rounded(10)))
      .child(isl("1.5%", "3%", "5%", "94%"))
      .child(isl("8%", "3%", "24%", "9%"))
      .child(isl("8%", "14%", "24%", "83%", bar("60%"), bar("72%"), bar("48%")))
      .child(isl("33.5%", "3%", "40%", "9%"))
      .child(isl("33.5%", "14%", "40%", "83%", bar("40%", th.accent + "55"), bar("80%"), bar("66%"), bar("74%")))
      .child(isl("75%", "3%", "23.5%", "28%", bar("50%")))
      .child(isl("75%", "33%", "23.5%", "64%", bar("62%"), bar("44%")))
      .when(this.wpOver, (el) => el.child(v_flex().absolute().left(6).top(6).right(6).bottom(6).gap(8).items_center().justify_center().rounded(8)
        .border_2().border_dashed().border_color(th.accent).bg(fade(th.chrome ?? th.surface, 0.8))
        .child(this.ui.icon("upload", 22, th.accent)).child(div().text_size(13).font_semibold().child(t("wp.dropHere")))))
      .when(Boolean(this.wpBusy), (el) => el.child(pill().child(this.ui.mark("working", 12)).child(t("wp.copying", { name: this.wpBusy }))))
      .when(!this.wpBusy && noPreview(c), (el) => el.child(pill().text_size(11).text_color(th.muted).child(t("wp.noPreview"))));
  }

  // The preview: the section's width (the window less the sidebar and the padding), at most PREVIEW_MAX so the section
  // fits without scrolling, in the previews' shape.
  previewW() { return Math.min(this.winW() - this.sidebarW() - 40, PREVIEW_MAX); }

  // An image element always shows the whole picture: sized from its own proportions, it fills (cropped) or fits the preview
  // as the window does.
  placed(el, c) {
    const r = ratioOf(c), R = PREVIEW_W / PREVIEW_H;
    if (!r) return el.left(0).top(0).size_full();
    const wide = r > R, k = c.fit === "contain" ? !wide : wide, pct = (x) => `${x * 100}%`;
    return k ? el.top(0).h_full().w(pct(r / R)).left(pct((1 - r / R) / 2)) : el.left(0).w_full().h(pct(R / r)).top(pct((1 - R / r) / 2));
  }

  // The current wallpaper's previews, made once per image and shared, so a reopened window shows them at once.
  measure(cx) {
    const c = wallpaper();
    if (!c || ratioOf(c) || this.measuring === c.image || Date.now() < (retryAt[c.image] ?? 0)) return;
    this.measuring = c.image;
    cx.spawn(async (cx) => { await makePreviews(c.image); this.measuring = null; cx.notify(); });
  }

  appearanceView(th) {
    const { button, lbl, sub, message, mono } = this.ui, c = wallpaper(), saving = this.wpSaving, err = this.wpError;
    let state = c ? t("wp.state.image") : t("wp.state.theme"), tone = th.ansi2, mark = "success";
    if (this.wpBusy) { state = t("wp.copying", { name: this.wpBusy }); tone = th.working; mark = "working"; }
    else if (err) { state = t("wp.state.unchanged"); tone = th.ansi1; mark = "failed"; }
    const seg = (key) => {
      const on = c?.fit === key;
      return v_flex().id(`vh-wp-fit-${key}`).flex_1().min_w(0).px(8).py(6).gap(2).rounded(6)
        .when(on, (el) => el.bg(th.accent + "26"))
        .when(!on && Boolean(c) && !saving, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? th.foreground + "0d")).on_click((_e, cx) => this.setFit(key, cx)))
        .child(div().text_size(12.5).font_semibold().text_color(on ? th.foreground : th.dim).child(t(`wp.fit.${key}`)))
        .child(div().text_size(11).text_color(th.dim).line_height("14px").child(t(`wp.fit.${key}Text`)));
    };
    const slider = Slider.new(this.opacity).child(SliderTrack.new(this.opacity).flex().items_center().h(16).w_full().cursor_pointer().child(
      SliderIndicator.new(this.opacity).relative().w_full().h(4).rounded(2).bg(th.foreground + "24")
        .range_style((fill) => fill.rounded(2).bg(th.accent))
        .child(SliderThumb.new(this.opacity).size(14).rounded(7).bg(th.foreground).ml(-7).mt(-5))));
    const imageCol = v_flex().flex_1().min_w(0).gap(8)
      .child(lbl(t("wp.image")))
      .child(h_flex().gap(8).flex_wrap()
        .child(button("vh-wp-choose", t("wp.choose"), (_e, cx) => this.pickImage(cx), { kind: "soft", icon: "upload", off: saving, why: t("wp.busyWhy") }))
        .when(Boolean(c), (el) => el.child(button("vh-wp-theme", t("wp.theme"), (_e, cx) => this.useTheme(cx), { kind: "ghost", icon: "palette", off: saving, why: t("wp.busyWhy") }))))
      .when(!err, (el) => el.child(sub(t("wp.dropHint")).text_size(11)))
      .when(Boolean(err), (el) => el.child(message(th.ansi1, "failed", err.title, err.text, err.detail)));
    const labelRow = (label, right) => h_flex().gap(8).items_center().justify_between().child(lbl(label)).child(right);
    const fitCol = v_flex().flex_1().min_w(0).gap(8)
      .child(labelRow(t("wp.fit"), c ? div() : sub(t("wp.fitWhy")).text_size(11)))
      .child(h_flex().id("vh-wp-fit").gap(4).p(3).rounded(8).bg(th.foreground + "0a").children(["cover", "contain"].map(seg))
        .when(!c || saving, (el) => el.opacity(0.45).tooltip(c ? t("wp.busyWhy") : t("wp.fitWhy"))))
      .child(labelRow(t("wp.opacity"), div().font_family(mono).text_size(11).text_color(th.muted).child(t("wp.percent", { n: this.opacity.value() }))).mt(6))
      .child(slider)
      .child(sub(t("wp.opacityText")).text_size(11));
    const body = [v_flex().flex_none().gap(16).child(h_flex().justify_center().child(this.wallpaperPreview(th, c))).child(h_flex().gap(18).items_start().child(imageCol).child(fitCol))];
    return { state, tone, mark, body };
  }

  // ---------- revive ----------
  // Revive's version (its mod.json, which also says it is installed), its install check, its reboot messages.
  // A failed read keeps the last state and says so.
  loadRevive(cx, { messages = true } = {}) {
    if (this.remote || checking()) return;
    // One read at a time; asked meanwhile (an install just ended), one more read follows.
    if (this.rvLoading) { this.rvAgain = { messages: messages || Boolean(this.rvAgain?.messages) }; return; }
    this.rvLoading = true;
    // What is typed and not saved yet at the start stays, as does what is typed meanwhile; the read waits for the
    // saves already queued.
    const revs = { ...this.rvRevs }, dirty = ["pre", "post"].filter((k) => this.rvPending[k]);
    cx.spawn(async (cx) => {
      const raw = await readTextFile(`${appHome()}/mods/revive/mod.json`).catch(() => null);
      let version = null;
      if (raw !== null) try { version = String(JSON.parse(raw).version ?? ""); } catch { version = ""; }
      let msgs = null;
      if (version === null) this.rv = { version, doctor: null, msgs: null };
      else {
        const [d, m] = await Promise.all([reviveRun(["doctor"]), messages ? this.rvQueue(() => reviveRun(["messages"])) : null]);
        const doctor = parseOut(d);
        msgs = m ? parseOut(m) : null;
        this.rv = { version, doctor: doctor ?? this.rv?.doctor ?? null, msgs: this.rv?.msgs ?? null,
          failed: doctor ? null : d.error ?? t("rv.unreadable"), msgsFailed: !m || msgs ? null : m.error ?? t("rv.unreadable") };
      }
      if (msgs) this.rvApply(msgs, revs, dirty);
      this.rvLoading = false;
      this.rememberRevive();
      cx.notify();
      const again = this.rvAgain;
      this.rvAgain = null;
      if (again) this.loadRevive(cx, again);
    });
  }

  // Revive's messages as it answered, but a text typed since `revs` (or not saved yet, or `dirty` at the start) stays;
  // the text areas follow.
  rvApply(msgs, revs, dirty = []) {
    const typed = this.rv?.msgs;
    for (const k of ["pre", "post"]) if (typed && (dirty.includes(k) || this.rvPending[k] || (this.rvRevs[k] ?? 0) !== (revs[k] ?? 0))) msgs[k] = typed[k];
    this.rv = { ...this.rv, msgs };
    for (const k of ["pre", "post"]) if (this.rvAreas[k].value() !== msgs[k]) this.rvAreas[k].set_value(msgs[k]);
  }

  rememberRevive() {
    const { version, doctor, msgs } = this.rv ?? {};
    setShared(REVIVE_KEY, { version, doctor, msgs });
  }

  // What Revive set up and what it misses, as its own footer says it; null while unknown or when it isn't installed.
  reviveSetup() {
    const d = this.rv?.version != null ? this.rv.doctor : null;
    if (!d) return null;
    const agents = Object.keys(REVIVE_AGENTS).filter((k) => d[k] !== null && d[k] !== undefined);
    const shells = Object.entries(d.shell ?? {}).filter(([, on]) => on).map(([name]) => name);
    const missing = [...agents.filter((k) => !d[k]).map((k) => t(`rv.missing.${REVIVE_AGENTS[k][1]}`, { agent: REVIVE_AGENTS[k][0] })), ...(shells.length ? [] : [t("rv.missing.shell")])];
    const line = [t("rv.ready"), t("rv.agents", { n: agents.length }), ...shells, this.rv.msgs?.postOn ? t("rv.postOn") : null].filter(Boolean).join(" · ");
    return { agents, shells, missing, line };
  }

  // Revive's state in words, for its row, its section's header and its sidebar mark.
  reviveState() {
    const th = theme(), s = this.reviveSetup();
    if (this.rv?.version === null) return { absent: true, line: t("rv.absent"), state: t("rv.absent"), tone: th.dim, mark: null };
    if (s?.missing.length) return { s, todo: true, line: t("rv.incomplete", { missing: s.missing.join(", ") }), state: t("rv.state.incomplete"), tone: th.ansi3, mark: "warning" };
    if (s) return { s, line: s.line, state: t("rv.state.ready"), tone: th.ansi2, mark: "success" };
    if (this.rv?.failed) return { failed: true, line: t("rv.unreadable"), state: t("rv.unreadable"), tone: th.ansi1, mark: "failed" };
    return { line: t("rv.checking"), state: t("rv.checking"), tone: th.dim, mark: "refreshing" };
  }

  notSaved(error) { return { title: t("rv.notSaved"), text: t("rv.notSavedText"), detail: error }; }

  rvEdit(k, cx) {
    const m = this.rv?.msgs, value = this.rvAreas[k].value();
    if (!m || value === m[k]) return;
    this.rv = { ...this.rv, msgs: { ...m, [k]: value } };
    this.rvPending[k] = true;
    this.rvRevs[k] = (this.rvRevs[k] ?? 0) + 1;
    const gen = ++this.rvGen;
    cx.notify();
    cx.timer.after(REVIVE_SAVE_MS, (cx) => { if (gen === this.rvGen) this.rvSave(cx); });
  }

  // Every save, switch and reset after the ones before it: each reads Revive's file and writes it back.
  rvQueue(fn) {
    this.rvQueued++;
    const r = this.rvChain.then(fn, fn).finally(() => { this.rvQueued--; });
    this.rvChain = r.catch(() => {});
    return r;
  }

  // The edits not saved yet. One that fails stays pending: the next keystroke tries again with the latest text.
  async rvWrite() {
    const keys = ["pre", "post"].filter((k) => this.rvPending[k]);
    if (!keys.length) return { ok: true };
    for (const k of keys) this.rvPending[k] = false;
    const r = await reviveRun(["messages", "set", ...keys.flatMap((k) => [`--${k}`, this.rv.msgs[k]])]);
    if (!r.ok) for (const k of keys) this.rvPending[k] = true;
    else this.rememberRevive();
    return r.ok ? r : { ...r, saveError: true };
  }

  rvSave(cx) {
    cx.spawn(async (cx) => {
      const r = await this.rvQueue(() => this.rvWrite());
      this.rvError = r.ok ? null : this.notSaved(r.error);
      cx.notify();
    });
  }

  // The switch and the resets: Revive answers with the messages as they now apply. A reset that waited behind other
  // work is dropped if that message was typed in since.
  rvChange(args, cx, stale = () => false) {
    this.rvError = null;
    const revs = { ...this.rvRevs };
    cx.spawn(async (cx) => {
      const r = await this.rvQueue(async () => {
        const saved = await this.rvWrite();
        if (!saved.ok || stale()) return saved.ok ? { ok: true, skipped: true } : saved;
        return reviveRun(["messages", "set", ...args]);
      });
      if (r.skipped) return;
      const next = parseOut(r);
      if (!next) this.rvError = r.saveError ? this.notSaved(r.error) : { title: t("rv.notChanged"), text: t("rv.notChangedText"), detail: r.error };
      else {
        this.rvApply(next, revs);
        this.rememberRevive();
      }
      cx.notify();
    });
  }

  rvReset(k, cx) {
    const rev = this.rvRevs[k] ?? 0;
    this.rvChange(["--reset", k], cx, () => (this.rvRevs[k] ?? 0) !== rev);
  }

  rvInstall(cx) {
    if (this.rvBusy) return;
    this.rvBusy = true; this.rvNote = null;
    cx.notify();
    cx.spawn(async (cx) => {
      const r = await reviveRun(["install"]);
      this.rvBusy = false;
      this.rvNote = r.ok ? { ok: true, text: reviveText(r.out.trim()) } : { ok: false, text: r.error };
      this.loadRevive(cx, { messages: false });
      cx.notify();
    });
  }

  // An agent's icon as Herdr knows it, else its initial on a tile.
  reviveAgentIcon(k) {
    const [name, , alts = []] = REVIVE_AGENTS[k], a = (this.known ?? []).find((x) => [k, ...alts].includes(x.key));
    if (a?.icon) return this.ui.agentIcon(a);
    return this.ui.miniTile(div().text_size(11).font_semibold().text_color(theme().muted).child(name[0].toUpperCase()));
  }

  // The page's sections: install, after a reboot, before a reboot; one quiet line while Revive isn't installed.
  reviveBody(th) {
    const { sec, sub, button, mark, icon, message, miniTile, card } = this.ui, s = this.reviveSetup(), msgs = this.rv?.msgs, todo = Boolean(s?.missing.length);
    if (this.rv?.version === null) {
      return [h_flex().flex_none().gap(8).items_center().child(icon(SECTIONS.revive, 13, th.dim)).child(sub(t("rv.absent")).flex_1().min_w(0))
        .child(button("vh-rv-mods", t("ov.seeMods"), (_e, cx) => this.openSection("mods", cx), { kind: "soft", sm: true }))];
    }
    const status = (ok, okText, missText) => h_flex().flex_none().gap(6).items_center().child(mark(ok ? "success" : "warning", 12))
      .child(div().text_size(11.5).text_color(ok ? th.muted : th.ansi3).child(ok ? okText : missText));
    const line = (iconEl, name, right) => h_flex().h(30).gap(10).items_center().child(iconEl).child(div().flex_1().min_w(0).truncate().text_size(12.5).child(name)).child(right);
    const shellTile = () => miniTile(icon("square-terminal", 13, th.muted));

    let install;
    if (s) {
      install = card(todo).gap(2)
        .children(s.agents.map((k) => { const [name, type] = REVIVE_AGENTS[k]; return line(this.reviveAgentIcon(k), name, status(Boolean(this.rv.doctor[k]), t(`rv.${type}Ok`), t(`rv.${type}Missing`))); }))
        .children(s.shells.length ? s.shells.map((sh) => line(shellTile(), sh, status(true, t("rv.shellOk")))) : [line(shellTile(), t("rv.shell"), status(false, "", t("rv.shellMissing")))])
        .child(sub(t("rv.remembered")).mt(2))
        .when(todo, (el) => el.child(h_flex().gap(10).items_center().mt(8)
          .child(sub(t("rv.installHint"), th.muted).flex_1().min_w(0).whitespace_normal())
          .child(button("vh-rv-install", this.rvBusy ? t("rv.installing") : t("rv.install"), (_e, cx) => this.rvInstall(cx), { kind: "primary", sm: true, busy: this.rvBusy }))));
    } else if (this.rv?.failed) install = message(th.ansi1, "failed", t("rv.unreadable"), this.rv.failed);
    else install = sub(t("rv.checking"));
    const note = this.rvNote && (this.rvNote.ok ? message(th.ansi2, "success", t("rv.installed"), this.rvNote.text) : message(th.ansi1, "failed", t("rv.installFailed"), this.rvNote.text));

    const box = (k, dim) => div().id(`vh-rv-${k}`).w_full().px(10).py(8).rounded(7).bg(th.foreground + "0d").border_1()
      .border_color(this.rvTyping === k ? th.accent : th.foreground + "24").cursor_text().when(dim, (el) => el.opacity(0.55))
      .child(Textarea.new(this.rvAreas[k]).w_full().text_size(12.5).text_color(th.foreground));
    const differs = (k) => Boolean(msgs) && msgs[k] !== msgs.defaults?.[k];
    const reset = (k) => button(`vh-rv-reset-${k}`, t("rv.reset"), (_e, cx) => this.rvReset(k, cx), { kind: "ghost", sm: true, icon: "undo-2" });
    const unread = this.rv?.msgsFailed ? message(th.ansi1, "failed", t("rv.msgsUnreadable"), this.rv.msgsFailed) : sub(t("rv.loading"));
    const after = msgs ? card(false).gap(10)
      .child(h_flex().gap(12).items_center()
        .child(v_flex().flex_1().min_w(0).gap(2).child(div().text_size(12.5).child(t("rv.postSwitch"))).child(sub(t("rv.postHint"), th.muted).whitespace_normal()))
        // The base Switch draws nothing by itself: styled as calendar-day's and stats-panel's.
        .child(Switch.new("vh-rv-post-on").on_mouse_down("left", (_e, cx) => cx.stop_propagation()).checked(Boolean(msgs.postOn))
          .on_change((v, cx) => this.rvChange(["--post-on", v ? "on" : "off"], cx))
          .w(30).h(18).p(2).flex().flex_none().rounded_full().cursor_pointer().bg(msgs.postOn ? th.accent : th.foreground + "24").when(Boolean(msgs.postOn), (el) => el.justify_end())
          .child(div().size(14).rounded_full().bg(msgs.postOn ? th.accent_foreground ?? th.background : th.muted))))
      .child(box("post", !msgs.postOn))
      .when(differs("post"), (el) => el.child(h_flex().child(reset("post")))) : unread;
    const before = msgs ? card(false).gap(10)
      .child(sub(t("rv.preHint"), th.muted).whitespace_normal())
      .child(box("pre", false))
      .child(h_flex().gap(8).items_center()
        .child(h_flex().flex_1().min_w(0).gap(6).items_center().child(icon("megaphone", 12, th.dim)).child(sub(t("rv.preWhere")).min_w(0).truncate()))
        .when(differs("pre"), (el) => el.child(reset("pre")))) : null;
    return [
      this.rvError ? message(th.ansi1, "failed", this.rvError.title, this.rvError.text, this.rvError.detail) : null,
      sec(t("rv.sec.agents"), install, note),
      sec(t("rv.sec.after"), after),
      before ? sec(t("rv.sec.before"), before) : null,
    ];
  }

  reviveView(th) {
    const { button, mono } = this.ui, r = this.reviveState();
    let { state, tone, mark } = r;
    if (this.rvBusy) { state = t("rv.installing"); tone = th.working; mark = "working"; }
    else if (this.rvError) { state = this.rvError.title; tone = th.ansi1; mark = "failed"; }
    const right = this.rv?.version ? div().font_family(mono).text_size(10.5).text_color(th.dim).child(`v${this.rv.version}`) : null;
    return { state, tone, mark, right, body: this.reviveBody(th) };
  }

  openRemote(machine, cx) { this.flushThen(cx, () => openModal(640, 480, { modal: true, remote: machine })); }

  // Whether something is left to do here, for the rail's button (islands-workspace-chrome adds the mods to decide).
  publishTodo() {
    if (!this.ready || this.remote) return;
    const todo = this.todo().some((r) => !r.done && !r.quiet && !r.optional) || (!this.chosen() && this.agentLists().installed.length > 0);
    if (shared("herd.todo") !== todo) setShared("herd.todo", todo);
  }

  setLang(l, cx) {
    if (lang() === l) return;
    setShared("i18n.lang", l);
    if (this.local?.answers) cx.spawn(() => editSetup((s) => { s.lang = l; }));
  }

  // Back to the config from before the setup: asked once more, then configure.py --uninstall runs detached
  // (it moves this very mod away) and restarts Herdr.
  uninstallRow() {
    const { button, message } = this.ui, th = theme();
    if (this.uninstalling) return h_flex().gap(8).items_center().child(button("vh-uninstall", t("base.uninstalling"), () => {}, { kind: "danger", sm: true, busy: true }));
    if (!this.uninstallAsk) return h_flex().gap(10).items_center()
      .when(Boolean(this.uninstallError), (el) => el.child(this.ui.sub(this.uninstallError, th.ansi1).flex_1().min_w(0).whitespace_normal()))
      .child(button("vh-uninstall", t("base.uninstall"), (_e, cx) => { this.uninstallAsk = true; cx.notify(); }, { kind: "danger", sm: true, icon: "undo-2", off: Boolean(this.busy), why: t("mods.busyWhy") }));
    return v_flex().gap(8)
      .child(message(th.ansi1, "warning", t("base.uninstallTitle"), t("base.uninstallText")))
      .child(h_flex().gap(8).justify_end()
        .child(button("vh-uninstall-cancel", t("base.cancel"), (_e, cx) => { this.uninstallAsk = false; cx.notify(); }, { sm: true }))
        .child(button("vh-uninstall-go", t("base.uninstallGo"), (_e, cx) => {
          this.uninstalling = true; this.uninstallAsk = false; cx.notify();
          cx.spawn(async (cx) => {
            const r = await this.setupRun(["--uninstall", "--restart", "--detach"]).catch(failure);
            if (r.code !== 0) { this.uninstalling = false; this.uninstallError = lastLine(r); cx.notify(); }
          });
        }, { kind: "danger", sm: true, icon: "undo-2" })));
  }

  // ---------- render ----------
  render() {
    if (props()?.backdrop) {
      return div().id("vh-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => {
        cx.stop_propagation();
        // This mod's window closes itself (typed text saved first); another mod's window under this veil closes here.
        const u = shared("ui.modal");
        if (u?.key === MODAL_KEY && u.modal) setShared(CLOSE_KEY, { id: u.modal, at: Date.now() });
        else closeModal();
      });
    }
    // Opened as a dialog (mod.open, which takes no props): it measures the app and reopens itself as a window.
    if (!props()?.modal && !checking()) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) {
        this.reopened = true;
        openModal(Math.min(HERD_W, viewport.width - 40), Math.min(HERD_H, viewport.height - 40), { modal: true });
      }
      return div();
    }
    const th = theme();
    this.ui = this.kit(th);
    if (this.remote) return this.renderRemote(th);
    // herdr-app check draws only what render returns: every section goes along.
    if (checking()) return div().children(Object.keys(SECTIONS).map((s) => this.renderSection(th, s)));
    return this.renderSection(th, this.section);
  }

  // The width this window was opened at (props.width, given by openModal and the rail), else the full one.
  winW() { return props()?.width ?? HERD_W; }

  sidebarW() { return this.winW() < NARROW_W ? SIDEBAR_NARROW : SIDEBAR_W; }

  // The design system's pieces, for this render.
  kit(th) {
    const mono = "JetBrainsMono Nerd Font", line = th.foreground + "14";
    const TONE = { success: th.ansi2, failed: th.ansi1, warning: th.ansi3, working: th.working, refreshing: th.working, refresh: th.accent, queued: th.dim, none: th.dim, info: th.accent };
    const mark = (state, size = 14) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(TONE[state]);
    const icon = (name, size, color) => svg(`mods/volchan-herd/${name}.svg`).size(size).flex_none().text_color(color);
    const tile = (name, size, color) => div().size(size).flex_none().flex().items_center().justify_center().rounded(size > 30 ? 10 : 7).bg(color + "26").child(icon(name, Math.round(size / 2), color));
    const chip = (text, color, bg) => div().flex_none().px(7).py(1).rounded_full().text_size(11).font_semibold().text_color(color).bg(bg ?? color + "1f").child(text);
    const button = (id, label, onClick, { kind, busy, icon: ic, sm, off, why } = {}) => div().id(id).h(sm ? 26 : 30).px(sm ? 10 : 14).gap(6).flex().items_center().flex_none().rounded(8).text_size(sm ? 12 : 12.5).font_semibold()
      .bg(kind === "primary" ? th.accent : kind === "soft" ? th.accent + "33" : kind === "danger" ? th.ansi1 + "24" : kind === "ghost" ? th.foreground + "00" : th.foreground + "12")
      .text_color(kind === "primary" ? th.accent_foreground ?? th.background : kind === "danger" ? th.ansi1 : kind === "ghost" ? th.muted : th.foreground)
      .when(Boolean(off || busy), (el) => el.opacity(0.45).cursor_default().when(Boolean(why), (e2) => e2.tooltip(why)))
      .when(!off && !busy, (el) => el.cursor_pointer().hover((st) => (kind === "ghost" ? st.text_color(th.foreground).bg(th.hover ?? th.foreground + "0d") : st.opacity(0.9))).on_click(onClick))
      .when(Boolean(busy), (el) => el.child(mark("working", 12)))
      .when(Boolean(ic) && !busy, (el) => el.child(icon(ic, 12, kind === "primary" ? th.accent_foreground ?? th.background : kind === "danger" ? th.ansi1 : kind === "ghost" ? th.dim : th.foreground)))
      .child(label);
    const sub = (text, color) => div().text_size(11.5).text_color(color ?? th.dim).line_height("16px").child(text);
    const para = (text, color) => div().text_size(12.5).text_color(color ?? th.muted).whitespace_normal().line_height("18px").child(text);
    const lbl = (text) => div().text_size(11).font_semibold().text_color(th.dim).child(text.toUpperCase());
    const sec = (label, ...children) => v_flex().flex_none().gap(8).child(lbl(label)).children(children.flat().filter(Boolean));
    // A message card; `detail` (the raw error) goes in its tooltip.
    const message = (color, state, title, text, detail) => h_flex().flex_none().gap(10).items_start().px(12).py(10).rounded(8).bg(color + "14").border_1().border_color(color + "40")
      .when(Boolean(detail), (el) => el.tooltip(detail))
      .child(div().pt(1).child(mark(state, 14)))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().text_size(11.5).font_semibold().text_color(color).child(title))
        .when(Boolean(text), (el) => el.child(div().text_size(11.5).text_color(th.muted).whitespace_normal().line_height("16px").child(text))));
    const card = (hot) => v_flex().flex_none().p(12).rounded(10).bg(th.foreground + "0d").border_1().border_color(hot ? th.accent + "55" : th.foreground + "24");
    const miniTile = (child, size = 22, bg) => div().size(size).flex_none().flex().items_center().justify_center().rounded(5).bg(bg ?? th.foreground + "0d").border_1().border_color(th.foreground + "1f").child(child);
    const agentIcon = (a, size = 22) => miniTile(a.icon ? (a.tint ? svg(a.icon).size(Math.round(size * 0.6)).text_color(a.color ?? th.foreground) : image(a.icon).size(Math.round(size * 0.6))) : div(), size, a.tile);
    const iconButton = (id, child, tip, onClick) => div().id(id).size(28).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((st) => st.bg(th.hover ?? th.foreground + "0d")).tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick).child(child);
    const langSwitch = () => h_flex().flex_none().gap(6).items_center()
      .child(div().id("vh-lang-icon").tooltip(t("window.language")).child(icon("languages", 13, th.dim)))
      .child(h_flex().gap(2).p(2).rounded(7).bg(th.foreground + "0d").children(["fr", "en"].map((l) => {
        const on = lang() === l;
        return div().id(`vh-lang-${l}`).px(6).py(1).rounded(5).text_size(11).font_semibold().font_family(mono)
          .when(on, (el) => el.bg(th.accent + "33").text_color(th.foreground))
          .when(!on, (el) => el.text_color(th.dim).cursor_pointer().hover((st) => st.text_color(th.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.setLang(l, cx)))
          .child(l.toUpperCase());
      })));
    // Fixed height (a 30 px button + 12 px above and below + the border): it doesn't move with or without a button.
    const footer = (...actions) => h_flex().flex_none().h(55).px(20).gap(10).items_center().border_t(1).border_color(line)
      .child(h_flex().flex_none().gap(6).items_center().text_size(11.5).text_color(th.dim)
        .child(div().px(5).rounded(5).border_1().border_color(th.foreground + "24").font_family(mono).text_size(10.5).child(t("footer.esc"))).child(t("footer.toClose")))
      .child(div().flex_1())
      .children(actions.filter(Boolean));
    // A section's header (title given) has no tile and no language switch: the sidebar holds them.
    const head = (tileIcon, state, tone, right, stateMark, title) => h_flex().id("vh-head").flex_none().px(20).pt(18).pb(16).gap(12).items_start().border_b(1).border_color(line)
      .cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
      .when(!title, (el) => el.child(tile(tileIcon, 38, th.accent)))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(18).font_bold().line_height("24px").child(title ?? HERD))
        .child(h_flex().gap(6).items_center().when(Boolean(stateMark), (el) => el.child(mark(stateMark, 12))).child(div().min_w(0).truncate().text_size(12.5).text_color(tone).child(state))))
      .child(h_flex().flex_none().gap(10).items_center().pt(2).children(right.filter(Boolean)).when(!title, (el) => el.child(langSwitch()))
        .child(iconButton("vh-close", icon("x", 14, th.muted), t("window.close"), (_e, cx) => this.dismiss(cx))));
    const frame = (header, body, foot, side) => h_flex().id("volchan-herd").size_full().min_h(0).items_stretch().bg(th.popover ?? th.surface).text_color(th.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        cx.stop_propagation();
        // Esc in a text area leaves it (the text stays); the next one closes.
        if (this.rvTyping) { this.rvAreas[this.rvTyping].blur(); this.rvTyping = null; this.keys.focus(); cx.notify(); return; }
        this.dismiss(cx);
      })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .when(Boolean(side), (el) => el.child(side))
      .child(v_flex().flex_1().min_w(0).min_h(0)
        .child(header)
        .child(v_flex().id("vh-body").flex_1().min_h(0).overflow_y_scrollbar().child(v_flex().flex_none().p(20).gap(18).children(body.filter(Boolean))))
        .child(foot));
    return { mono, mark, icon, tile, chip, button, sub, para, lbl, sec, message, card, miniTile, agentIcon, iconButton, footer, head, frame, langSwitch, TONE };
  }

  // Closing the remote dialog without a choice puts it off: the main window lists it under "À configurer".
  dismiss(cx) {
    if (this.remote && !this.chosen()) setShared("herd.machines", { ...(shared("herd.machines") ?? {}), [this.remote]: { later: true } });
    this.flushThen(cx, () => closeModal());
  }

  // A Revive message typed less than REVIVE_SAVE_MS ago (or still being saved) is saved before the window goes;
  // a failed save keeps the window open on the Revive page with the error.
  flushThen(cx, done) {
    if (!this.rvPending.pre && !this.rvPending.post && !this.rvQueued) { done(); return; }
    cx.spawn(async (cx) => {
      const r = await this.rvQueue(() => this.rvWrite());
      if (r.ok) { done(); return; }
      this.rvError = this.notSaved(r.error); this.section = "revive";
      cx.notify();
    });
  }

  // The chosen agents in words, the main one marked when there are several.
  agentNames(c) {
    const ids = c?.agents ?? [];
    return ids.map((id) => (id === c.main && ids.length > 1 ? t("agents.mainSuffix", { agent: this.agentName(id) }) : this.agentName(id))).join(", ");
  }

  agentName(id) { return this.defs[id]?.name ?? id; }

  foundText(installed) { return installed.length > 1 ? t("agents.found", { n: installed.length }) : t("agents.foundOne", { agent: installed[0].name }); }

  useLabel(pick, installed) {
    return pick.length > 1 ? t("agents.use", { n: pick.length }) : t("agents.use", { n: 1, agent: installed.find((a) => a.key === pick[0])?.name ?? "" });
  }

  // One agent row: checkbox (when there is a choice), Herdr's icon, what the setup brings, "Principal" when 2+ are checked.
  agentRow(a, { pick, main, multi, off }) {
    const th = theme(), { agentIcon, icon } = this.ui, on = pick.includes(a.key), installed = this.agentLists().installed;
    const box = div().size(16).flex_none().flex().items_center().justify_center().rounded(4)
      .when(on && !off, (el) => el.bg(th.accent).child(icon("check", 11, th.accent_foreground ?? th.background)))
      .when(!on || off, (el) => el.border_1().border_color(th.foreground + "55"));
    const radio = on && pick.length > 1 && !off ? h_flex().id(`vh-main-${a.key}`).flex_none().gap(5).items_center().cursor_pointer()
      .on_click((_e, cx) => { cx.stop_propagation(); this.main = a.key; this.pick = pick; cx.notify(); })
      .child(div().size(12).rounded_full().when(main === a.key, (el) => el.border_4().border_color(th.accent)).when(main !== a.key, (el) => el.border_1().border_color(th.foreground + "55")))
      .child(div().text_size(11.5).text_color(main === a.key ? th.foreground : th.dim).child(t("agents.main"))) : null;
    return h_flex().id(`vh-agent-${a.key}`).flex_none().min_h(40).px(8).py(4).gap(10).items_center().rounded(7)
      .when(Boolean(off), (el) => el.opacity(0.45))
      .when(multi && !off, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? th.foreground + "0d")).on_click((_e, cx) => this.toggle(a.key, installed, cx)))
      .when(multi, (el) => el.child(box))
      .child(agentIcon(a))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(13).font_semibold().truncate().child(a.name))
        .child(this.ui.sub(off ? t("agents.notInstalled") : t(`agents.brings.${a.key}`)).truncate()))
      .when(Boolean(radio), (el) => el.child(radio));
  }

  // The Agents card: checking, applied, none, one, several, expanded (main window and remote dialog).
  agentsCard({ remote } = {}) {
    const th = theme(), { tile, sub, button, message, mark, card } = this.ui;
    const { installed, missing, others } = this.agentLists(), chosen = this.chosen(), mac = machineWord();
    const headOf = (title, text) => h_flex().gap(10).items_start().mb(4).child(tile("bot", 28, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(title)).child(sub(text)));
    if (this.known === null || (this.agentsChecking && !installed.length && !chosen)) {
      const ghost = () => h_flex().gap(10).items_center().px(8).h(40)
        .child(div().size(16).rounded(4).bg(th.foreground + "0d")).child(div().size(22).rounded(5).bg(th.foreground + "0d"))
        .child(v_flex().gap(6).child(div().w(90).h(8).rounded(4).bg(th.foreground + "12")).child(div().w(180).h(6).rounded(3).bg(th.foreground + "0d")));
      return card(false).gap(4).child(headOf(remote ? t("remote.title", { machine: this.remote }) : t(`agents.title.${mac}`), remote ? t("remote.checkingHint") : t("agents.checking"))).child(ghost()).child(ghost());
    }
    if (chosen && !this.editing && !remote) {
      const ids = chosen.agents ?? [], known = new Map((this.known ?? []).map((a) => [a.key, a]));
      const gaps = ids.filter((id) => this.defs[id]?.missing?.length);
      return v_flex().flex_none().gap(8).px(12).py(10).rounded(10).border_1().border_color(th.foreground + "14")
        .child(h_flex().gap(12).items_center()
          .child(mark(ids.length ? "success" : "none", 16))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().text_size(13).font_semibold().child(t("agents.applied", { n: ids.length, agent: this.agentName(ids[0]) })))
            .child(sub(t("agents.appliedText", { agents: this.agentNames(chosen) }))))
          .child(button("vh-agents-change", t("agents.change"), (_e, cx) => { this.editing = true; cx.notify(); }, { sm: true })))
        .children(gaps.map((id) => h_flex().gap(8).items_center().pl(28)
          .child(this.ui.agentIcon(known.get(id) ?? { icon: `icons/${id}.svg` }, 14))
          .child(sub(t("agents.missingLine", { agent: this.agentName(id), items: this.defs[id].missing.map((k) => t(`missing.${k}`)).join("; ") })).whitespace_normal())));
    }
    if (!installed.length) {
      if (remote) return message(th.ansi3, "warning", t("remote.noneTitle", { machine: this.remote }), t("remote.noneText"));
      return v_flex().flex_none().gap(8)
        .child(message(th.ansi3, "warning", t(`agents.noneTitle.${mac}`), t("agents.noneText")))
        .child(h_flex().justify_end().child(button("vh-agents-again", t("agents.checkAgain"), (_e, cx) => this.checkAgents(cx), { kind: "soft", sm: true, icon: "refresh-cw", busy: this.agentsChecking })));
    }
    const pick = this.picked(installed), main = this.mainOf(pick), multi = installed.length > 1;
    let title = t(multi || this.expanded ? `agents.title.${mac}` : `agents.titleOne.${mac}`), text = this.expanded && multi ? t("agents.pick") : this.foundText(installed);
    if (remote) { title = t("remote.title", { machine: this.remote }); text = t("remote.found", { n: installed.length }); }
    const body = card(true).gap(4).child(headOf(title, text))
      .children(installed.map((a) => this.agentRow(a, { pick, main, multi })))
      .when(this.expanded, (el) => el.child(div().h(1).mx(8).my(4).bg(th.foreground + "14"))
        .children(missing.map((a) => this.agentRow(a, { pick, main, multi: true, off: true })))
        .when(others > 0, (e2) => e2.child(sub(t("agents.moreKnown", { n: others })).pl(40).pt(2))))
      .when(pick.length > 1, (el) => el.child(sub(t("agents.mainHint")).px(8).pt(2).whitespace_normal()))
      .when(Boolean(this.applyError), (el) => el.child(sub(t("agents.applyFailed", { error: this.applyError }), th.ansi1).px(8).whitespace_normal()));
    if (remote) return body;
    return body.child(h_flex().gap(8).justify_end().items_center().mt(8)
      .child(button("vh-agents-more", this.expanded ? t("agents.hideOthers") : t("agents.showOthers"), (_e, cx) => { this.expanded = !this.expanded; cx.notify(); },
        { kind: "ghost", sm: true, icon: this.expanded ? "chevron-up" : "chevron-down" }))
      .child(button("vh-agents-use", this.useLabel(pick, installed), (_e, cx) => this.applyAgents(pick, main, cx), { kind: "soft", sm: true, busy: this.applying, off: !pick.length, why: t("agents.noneChecked") })));
  }

  todoRow(r) {
    const th = theme(), { tile, sub, button, mark, chip } = this.ui;
    return h_flex().id(`vh-todo-${r.id}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10)
      .bg(r.done || r.quiet ? th.foreground + "00" : th.foreground + "0d").border_1().border_color(r.done ? th.foreground + "14" : r.optional ? th.foreground + "24" : th.accent + "55")
      .child((r.done ? div().w(28).flex().justify_center().child(mark("success", 16)) : tile(r.icon, 28, r.quiet ? th.dim : th.accent)))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(8).items_center().child(div().text_size(13).font_semibold().child(r.title))
          .when(Boolean(r.isNew), (el) => el.child(chip(t("row.new"), th.accent, th.accent + "33")))
          .when(Boolean(r.optional && !r.quiet), (el) => el.child(chip(t("row.optional"), th.muted, th.foreground + "0d"))))
        .child(sub(r.text).whitespace_normal()))
      .when(Boolean(r.action), (el) => el.child(button(`vh-go-${r.id}`, r.action, (_e, cx) => r.go(cx), { kind: r.done || r.optional ? undefined : "soft", sm: true })));
  }

  modCard(m, source) {
    const th = theme(), { tile, sub, mark, icon } = this.ui, busy = Boolean(this.busy);
    let why = null;
    if (source) why = t("mods.sourceWhy");
    else if (busy) why = t("mods.busyWhy");
    const seg = h_flex().flex_none().gap(2).p(2).rounded(7).bg(th.foreground + "0d").children([["add", t("choice.add")], ["later", t("choice.later")], ["never", t("choice.never")]].map(([c, text]) => {
      const on = m.choice === c, blocked = why || (c === "add" && m.missing.length);
      return div().id(`vh-mod-${m.id}-${c}`).px(8).py(3).rounded(5).text_size(11).font_semibold()
        .when(on, (el) => el.bg((c === "never" ? th.ansi1 : th.accent) + "33").text_color(th.foreground))
        .when(!on && !blocked, (el) => el.text_color(th.dim).cursor_pointer().hover((st) => st.text_color(th.foreground)).on_click((_e, cx) => this.answer(m, c, cx)))
        .when(!on && Boolean(blocked), (el) => el.text_color(th.dim).opacity(0.45).tooltip(why ?? t("mods.missingWhy", { missing: m.missing.join(", ").replaceAll(" or ", t("mods.or")) })))
        .child(text);
    })).when(Boolean(source), (el) => el.opacity(0.6));
    const prereqs = !this.doctor ? div() : !m.needs.length ? sub(t("mods.noPrereq")).text_size(11)
      : h_flex().flex_wrap().gap_x(10).gap_y(2).children(m.needs.map((n) => h_flex().gap(5).items_center()
        .child(mark(n.ok ? "success" : "failed", 12)).child(div().text_size(11).text_color(n.ok ? th.muted : th.ansi1).child(t(n.ok ? "mods.found" : "mods.notFound", { label: n.label })))));
    return v_flex().flex_1().min_w(0).gap(8).p(12).rounded(10).bg(th.foreground + "0d").border_1().border_color(th.foreground + "24")
      .child(h_flex().gap(10).items_center()
        .child(tile(MOD_ICON[m.id] ?? "package", 28, m.missing.length ? th.dim : th.accent))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().truncate().child(m.label)).child(div().font_family(this.ui.mono).text_size(10.5).text_color(th.dim).truncate().child(m.id))))
      .child(div().h(32).overflow_hidden().text_size(11.5).text_color(th.muted).whitespace_normal().line_height("16px").child(m.desc ? m.desc[0].toUpperCase() + m.desc.slice(1) : ""))
      .child(h_flex().gap(6).items_start().child(icon(m.repo ? "git-fork" : "package", 12, th.dim))
        .child(sub(m.repo ? t("mods.fromOrigin", { repo: m.repo }) : t("mods.setupMod")).flex_1().min_w(0).text_size(11).whitespace_normal()))
      .child(h_flex().min_h(26).gap(8).items_center().child(div().flex_1().min_w(0).child(prereqs)).child(seg));
  }

  // The run's mods in the order it goes, from the start: the setup's own (nothing to download), then the
  // downloads in upstream.json's order. The base mods it also rebuilds come from the local cache, not shown.
  ordered() {
    const keys = Object.keys(this.origins), at = (id) => keys.indexOf(id);
    return [...this.queue].sort((a, b) => at(a) - at(b));
  }

  // Footer text while downloading: "Téléchargement 2 sur 4 : X" over the chosen mods that have an origin.
  downloadStep(all) {
    const downloads = this.ordered().filter((id) => this.origins[id]), i = downloads.indexOf(this.current);
    if (i < 0) return t("progress.baseMods");
    return t("progress.downloadingCount", { i: i + 1, n: downloads.length, name: all.find((x) => x.id === this.current)?.label ?? this.current });
  }

  // The mods being installed: done, the one running, queued, failed (with Réessayer).
  progressRows(all) {
    const th = theme(), { mark, icon, sub, button, message } = this.ui, byId = new Map(all.map((m) => [m.id, m]));
    const rows = [], cards = [];
    for (const id of this.ordered()) {
      const m = byId.get(id) ?? { id, label: id }, res = this.results[id];
      let state = "queued", text = t("progress.queued"), tone = th.dim, retry = null;
      // Each row its own state: the downloads go one by one (base mods too), then every mod installs in one copy.
      if (this.busy && !res) {
        if (this.step === "install") { state = "working"; tone = th.working; text = t("progress.installingMod", { mod: m.label }); }
        else if (this.current === id && m.repo) { state = "working"; tone = th.working; text = t("progress.downloading", { repo: m.repo }); }
        else if (!m.repo || this.fetched.has(id)) { state = "done"; text = m.repo ? t("progress.fetched") : t("progress.ready"); }
        else text = t("progress.waitDownload");
      }
      else if (res?.ok) { state = "success"; text = m.repo ? t("progress.activeOrigin", { repo: m.repo }) : t("progress.activeSetup"); }
      else if (res) {
        state = "failed"; text = t("progress.failed"); tone = th.ansi1;
        retry = button(`vh-retry-${id}`, t("button.retry"), (_e, cx) => this.install([id], cx), { kind: "soft", sm: true, icon: "refresh-cw", off: Boolean(this.busy), why: t("mods.busyWhy") });
        const ok = Object.values(this.results).filter((r) => r.ok).length;
        cards.push(m.repo && /resolve|connect|network|timed out|no answer|pas de réponse|unable to access|could not/i.test(res.error ?? "")
          ? message(th.ansi1, "failed", t("fail.title", { mod: m.label }), (ok > 1 ? t("fail.text", { repo: m.repo, n: ok }) : t("fail.textAlone", { repo: m.repo })))
          : message(th.ansi1, "failed", t("fail.installTitle", { mod: m.label }), t("fail.installText", { error: res.error ?? "" })));
      }
      rows.push(h_flex().id(`vh-progress-${id}`).flex_none().gap(10).items_center().px(10).py(4)
        .child(state === "done" ? icon("circle-check", 14, th.muted) : mark(state, 14)).child(icon(MOD_ICON[id] ?? "package", 13, th.dim))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().child(m.label)).child(sub(text, state === "success" ? th.dim : tone).truncate()))
        .when(Boolean(retry), (el) => el.child(retry)));
    }
    return [...cards, ...rows];
  }

  // What every section reads, once per render: the to-do list, the mods, the marks of the sidebar.
  model() {
    const ready = this.ready, source = this.local?.role === "source";
    const { installed } = this.agentLists(), chosen = this.chosen();
    const todo = ready ? this.todo() : [];
    const agentsTodo = ready && this.known !== null && installed.length > 0 && !chosen;
    const noAgent = ready && this.known !== null && !installed.length && !chosen;
    const all = ready ? this.mods() : [];
    const out = all.filter((m) => !m.installed), inMods = all.filter((m) => m.installed);
    const toAdd = out.filter((m) => m.choice === "add" && !m.missing.length);
    const undecided = all.filter((m) => m.pending).length;
    const failed = this.queue.find((id) => this.results[id] && !this.results[id].ok);
    const allIn = !this.busy && this.queue.length > 0 && this.queue.every((id) => this.results[id]?.ok);
    const conn = todo.filter((r) => CONNECTIONS.includes(r.id)), connTodo = conn.filter((r) => !r.done && !r.optional && !r.quiet);
    const later = todo.filter((r) => r.id.startsWith("machine-"));
    const machines = Object.entries(shared("herd.machines") ?? {}).filter(([, c]) => !c?.later);
    const rv = this.reviveState();

    // Overview's to-do list: the agents to choose, the settings left, the mods to decide, each leading to its section.
    const rows = [];
    if (agentsTodo) {
      rows.push({ id: "agents", icon: "bot", title: t(`ov.agents.${machineWord()}`), action: t("row.choose"), go: (cx) => this.openSection("agents", cx),
        text: this.foundText(installed) });
    }
    rows.push(...todo.filter((r) => !r.done && !r.quiet));
    if (undecided) rows.push({ id: "mods", icon: "package", title: t("ov.mods", { n: undecided }), text: t("ov.modsText"), action: t("ov.seeMods"), go: (cx) => this.openSection("mods", cx) });
    const open = rows.filter((r) => !r.optional);

    const marks = {
      overview: open.length ? { count: open.length } : null,
      agents: agentsTodo ? { dot: true } : noAgent ? { state: "warning" } : chosen ? { state: "success" } : null,
      connections: connTodo.length ? { dot: true } : conn.some((r) => r.done) ? { state: "success" } : null,
      revive: rv.todo ? { state: "warning" } : rv.failed ? { state: "failed" } : rv.s ? { state: "success" } : null,
      mods: this.busy ? { state: "working" } : failed ? { state: "failed" } : undecided ? { count: undecided } : null,
      machines: later.length ? { dot: true } : null,
    };
    const shown = Object.keys(SECTIONS).filter((s) => (s !== "revive" || this.rv?.version != null || this.section === "revive") && (s !== "backup" || Boolean(this.local?.backup)));
    return { ready, source, installed, chosen, agentsTodo, noAgent, all, out, inMods, toAdd, undecided, failed, allIn, conn, connTodo, later, machines, rv, rows, open, marks, shown };
  }

  renderSection(th, section) {
    const m = this.model();
    if (!m.shown.includes(section)) section = "overview";
    const { head, footer, frame, sub } = this.ui;
    const VIEWS = { overview: this.overviewView, agents: this.agentsView, connections: this.connectionsView, appearance: this.appearanceView, revive: this.reviveView,
      mods: this.modsView, machines: this.machinesView, backup: this.backupView };
    // Sections fed by the setup's state wait for it; the wallpaper and Revive have their own.
    const waits = !m.ready && !["appearance", "revive"].includes(section);
    const v = waits ? { state: t("state.checking"), tone: th.dim, body: [sub(t("state.checking"))] } : VIEWS[section].call(this, th, m);
    const header = head(null, v.state, v.tone, [v.right], v.mark, t(`nav.${section}`));
    return frame(header, v.body, footer(...(v.actions ?? [])), this.sidebar(th, m, section));
  }

  // The sections, each with its state: a count or a dot (to do), a state mark; the install, followed from any section.
  sidebar(th, m, section) {
    const { icon, mono, mark, tile, TONE, langSwitch, iconButton } = this.ui, narrow = this.winW() < NARROW_W;
    const other = lang() === "fr" ? "en" : "fr";
    const end = (k) => {
      const s = m.marks[k];
      if (s?.count) return div().flex_none().min_w(18).h(18).px(5).rounded_full().flex().items_center().justify_center().bg(th.accent)
        .font_family(mono).text_size(10.5).font_semibold().text_color(th.accent_foreground ?? th.background).child(String(s.count));
      if (s?.dot) return div().flex_none().size(7).rounded_full().bg(th.accent);
      return s?.state ? mark(s.state, 12) : null;
    };
    const item = (k) => {
      const on = section === k, label = t(`nav.${k}`), s = m.marks[k];
      return h_flex().id(`vh-nav-${k}`).relative().flex_none().h(34).gap(10).items_center().rounded(8).text_size(12.5)
        .when(narrow, (el) => el.justify_center().tooltip(label)).when(!narrow, (el) => el.px(10))
        .when(on, (el) => el.bg(th.accent + "1f").text_color(th.foreground).font_semibold())
        .when(!on, (el) => el.text_color(th.muted).cursor_pointer().hover((st) => st.bg(th.hover ?? th.foreground + "0d").text_color(th.foreground)).on_click((_e, cx) => this.openSection(k, cx)))
        .child(icon(SECTIONS[k], 15, on ? th.accent : th.dim))
        .when(!narrow, (el) => el.child(div().flex_1().min_w(0).truncate().child(label)).children([end(k)].filter(Boolean)))
        .when(narrow && Boolean(s), (el) => el.child(div().absolute().top(6).right(6).size(6).rounded_full().bg(s.state ? TONE[s.state] : th.accent)));
    };
    const version = this.local?.version;
    const brand = h_flex().flex_none().gap(10).items_center().pb(16).when(!narrow, (el) => el.px(4)).when(narrow, (el) => el.justify_center())
      .cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
      .child(tile("package-check", 32, th.accent))
      .when(!narrow, (el) => el.child(v_flex().min_w(0).child(div().text_size(14).font_bold().truncate().child(HERD))
        .when(Boolean(version), (e2) => e2.child(div().font_family(mono).text_size(10.5).text_color(th.dim).truncate().child(version)))));
    return v_flex().id("vh-sidebar").flex_none().w(narrow ? SIDEBAR_NARROW : SIDEBAR_W).h_full().gap(2).pt(18).pb(14).px(12).when(narrow, (el) => el.px(8))
      .border_r(1).border_color(th.foreground + "14").bg(th.foreground + "0d")
      .child(brand)
      .children(m.shown.map(item))
      .child(div().flex_1())
      .children([this.followPanel(th, m, narrow)].filter(Boolean))
      .when(!narrow, (el) => el.child(div().pt(8).px(4).child(langSwitch())))
      .when(narrow, (el) => el.child(h_flex().pt(8).justify_center()
        .child(iconButton("vh-lang", icon("languages", 15, th.dim), t("window.languageSwitch"), (_e, cx) => this.setLang(other, cx)))));
  }

  // The install under way (then done or failed), from any section: a click leads to Mods.
  followPanel(th, m, narrow) {
    if (!this.queue.length) return null;
    const { mark, sub } = this.ui;
    let state = "working", tone = th.working, title, line = null;
    if (this.busy) {
      // One counter, the footer's: here only the step and the mod handled.
      title = t("progress.installing");
      if (this.step === "install") line = t("progress.copying");
      else line = this.current ? m.all.find((x) => x.id === this.current)?.label ?? this.current : t("progress.preparing");
    } else if (m.allIn) { state = "success"; tone = th.ansi2; title = t("state.installed", { n: this.queue.length }); }
    else if (m.failed) { state = "failed"; tone = th.ansi1; title = t("follow.failed"); line = m.all.find((x) => x.id === m.failed)?.label ?? m.failed; }
    else return null;
    const panel = v_flex().id("vh-follow").flex_none().gap(2).rounded(8).bg(tone + "14").border_1().border_color(tone + "40").tooltip(t("follow.show"))
      .when(this.section !== "mods", (el) => el.cursor_pointer().on_click((_e, cx) => this.openSection("mods", cx)));
    if (narrow) return panel.h(30).items_center().justify_center().child(mark(state, 12));
    return panel.px(8).py(7)
      .child(h_flex().gap(6).items_center().child(mark(state, 12)).child(div().min_w(0).truncate().text_size(11.5).font_semibold().text_color(tone).child(title)))
      .when(Boolean(line), (el) => el.child(sub(line).text_size(11).pl(18).truncate()));
  }

  // The install's state for a header (Overview, Mods): under way, all installed, failed; null without one.
  runState(th, m) {
    if (this.busy) return { state: t("state.installing", { n: this.queue.length }), tone: th.working, mark: "working" };
    if (m.allIn) return { state: t("state.installed", { n: this.queue.length }), tone: th.ansi2, mark: "success" };
    if (m.failed) return { state: t("state.failed", { mod: m.all.find((x) => x.id === m.failed)?.label ?? m.failed }), tone: th.ansi1, mark: "failed" };
    return null;
  }

  overviewView(th, m) {
    const { sec, sub, button, mark, icon } = this.ui;
    const idle = () => {
      if (m.noAgent) return { state: t("state.noAgent"), tone: th.ansi3 };
      if (m.open.length) return { state: t("state.toDo", { n: m.open.length }), tone: th.accent };
      if (m.toAdd.length && !m.source) return { state: t("state.chooseMods"), tone: th.accent };
      return { state: t("state.done"), tone: th.ansi2, mark: "success" };
    };
    const head = this.runState(th, m) ?? idle();

    // What is in place: one line per section, a section with something left to do is in the list above.
    const summary = this.summaries(m);
    const lines = m.shown.filter((k) => k !== "overview" && summary[k] && !m.marks[k]?.dot && !m.marks[k]?.count && m.marks[k]?.state !== "warning");
    const list = v_flex().flex_none().rounded(10).border_1().border_color(th.foreground + "24").bg(th.foreground + "0d").children(lines.map((k, i) =>
      h_flex().id(`vh-ov-${k}`).h(38).px(12).gap(10).items_center().when(i > 0, (el) => el.border_t(1).border_color(th.foreground + "14"))
        .cursor_pointer().hover((st) => st.bg(th.hover ?? th.foreground + "0d")).on_click((_e, cx) => this.openSection(k, cx))
        .child(icon(SECTIONS[k], 14, th.dim))
        .child(div().flex_none().w(150).truncate().text_size(12.5).child(t(`nav.${k}`)))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(th.muted).child(summary[k]).tooltip(summary[k]))
        .child(icon("chevron-right", 14, th.dim))));
    const body = m.rows.length ? [sec(t("ov.todo"), m.rows.map((r) => this.todoRow(r))), lines.length ? sec(t("ov.inPlace"), list) : null, sub(t("ov.hint"))] : [
      h_flex().flex_none().gap(12).items_center().px(12).py(12).rounded(10).border_1().border_color(th.ansi2 + "40").bg(th.ansi2 + "14")
        .child(mark("success", 20))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(t("ov.allDone"))).child(sub(t("ov.allDoneText")).whitespace_normal())),
      sec(t("ov.settings"), list),
    ];
    return { ...head, body };
  }

  // One line of words per section, for Overview's list.
  summaries(m) {
    const c = wallpaper(), never = m.out.filter((x) => x.choice === "never").length;
    const conn = m.conn.filter((r) => r.done || r.quiet).map((r) => r.title).join(". ");
    return {
      agents: m.chosen?.agents?.length ? this.agentNames(m.chosen) : m.noAgent ? t("st.noAgent") : null,
      connections: conn || (m.conn.length ? null : t("conn.none")),
      appearance: t("sum.appearance", { wallpaper: c ? t(`row.wallpaperFit.${c.fit === "contain" ? "contain" : "cover"}`) : t("row.wallpaperTheme"), n: this.opacity.value() }),
      revive: m.rv.s ? m.rv.line : null,
      mods: m.all.length ? [t("sum.mods", { n: m.inMods.length }), never ? t("sum.never", { n: never }) : null].filter(Boolean).join(", ") : null,
      machines: m.machines.length ? m.machines.map(([k, v]) => t("sum.machine", { machine: k, agents: v?.agents?.length ? this.agentNames(v) : t("sum.noAgent") })).join(" · ") : t("machines.none"),
      backup: t("sum.backup"),
    };
  }

  agentsView(th, m) {
    let state = t("st.applied"), tone = th.ansi2, mark = "success";
    if (this.known === null || (this.agentsChecking && !m.installed.length && !m.chosen)) { state = t("agents.checking"); tone = th.dim; mark = "refreshing"; }
    else if (m.noAgent) { state = t("st.noAgent"); tone = th.ansi3; mark = "warning"; }
    else if (m.agentsTodo) { state = t("st.toChoose"); tone = th.accent; mark = null; }
    return { state, tone, mark, body: [this.agentsCard()] };
  }

  connectionsView(th, m) {
    const { sub } = this.ui;
    let state = t("conn.none"), tone = th.dim, mark = null;
    if (m.connTodo.length) { state = t("conn.toDo", { n: m.connTodo.length }); tone = th.accent; }
    else if (m.conn.some((r) => r.done)) { state = t("st.applied"); tone = th.ansi2; mark = "success"; }
    return { state, tone, mark, body: m.conn.length ? m.conn.map((r) => this.todoRow(r)) : [sub(t("conn.empty")).whitespace_normal()] };
  }

  machinesView(th, m) {
    const { sub, button, tile } = this.ui;
    const machineRow = ([k, c]) => h_flex().id(`vh-machine-${k}`).flex_none().gap(12).items_center().px(12).py(10).rounded(10).border_1().border_color(th.foreground + "14")
      .child(tile("server", 28, th.dim))
      .child(v_flex().flex_1().min_w(0).gap(1).child(div().font_family(this.ui.mono).text_size(12.5).font_semibold().child(k))
        .child(sub(c?.agents?.length ? t("remote.machineDone", { agents: this.agentNames(c) }) : t("remote.machineNone"))))
      .child(button(`vh-machine-go-${k}`, c?.agents?.length ? t("agents.change") : t("agents.checkAgain"), (_e, cx) => this.openRemote(k, cx), { sm: true }));
    let state = t("machines.none"), tone = th.dim;
    if (m.later.length) { state = t("machines.toChoose", { n: m.later.length }); tone = th.accent; }
    else if (m.machines.length) { state = t("machines.count", { n: m.machines.length }); tone = th.muted; }
    const body = [...m.later.map((r) => this.todoRow(r)), ...m.machines.map(machineRow), sub(t("machines.hint")).whitespace_normal()];
    return { state, tone, body };
  }

  backupView(th) {
    const { sub, button } = this.ui;
    const body = [
      h_flex().flex_none().gap(12).items_center()
        .child(v_flex().flex_1().min_w(0).gap(2).child(div().font_family(this.ui.mono).text_size(12).truncate().child(this.local.backup.replace(/^\/(Users|home)\/[^/]+/, "~"))).child(sub(t("base.backupText")).whitespace_normal()))
        .child(button("vh-backup-open", t("base.openFolder"), (_e, cx) => cx.spawn(async () => {
          const os = window()?.platform;
          await exec(os === "macos" ? "open" : os === "windows" ? "explorer" : "xdg-open", [this.local.backup]).catch(() => null);
        }), { sm: true, icon: "folder-open" })),
      this.uninstallRow(),
    ];
    return { state: t("sum.backup"), tone: th.ansi2, mark: "success", body };
  }

  // "Mod settings": one row per installed mod that has settings, its state in a line; a click closes this window and
  // opens the mod's own (Revive's settings are a section here). Hidden when no row.
  modSettings(th, m) {
    const { sec, sub, icon } = this.ui;
    const rows = m.inMods.filter((x) => SETTINGS_CMD[x.id]).map((x) => {
      const s = shared(`${x.id}.summary`), text = s?.text || (x.desc ? x.desc[0].toUpperCase() + x.desc.slice(1) : "");
      return { id: x.id, label: x.label, text, todo: Boolean(s?.todo), go: (cx) => this.flushThen(cx, () => { closeModal(true); run(SETTINGS_CMD[x.id]); }) };
    });
    if (this.rv?.version != null && m.rv.s) rows.push({ id: "revive", label: t("nav.revive"), text: m.rv.line, todo: Boolean(m.rv.todo), here: true, go: (cx) => this.openSection("revive", cx) });
    if (!rows.length) return null;
    const list = v_flex().flex_none().rounded(10).border_1().border_color(th.foreground + "24").bg(th.foreground + "0d").children(rows.map((r, i) =>
      h_flex().id(`vh-set-${r.id}`).h(38).px(12).gap(12).items_center().when(i > 0, (el) => el.border_t(1).border_color(th.foreground + "14"))
        .cursor_pointer().hover((st) => st.bg(th.hover ?? th.foreground + "0d")).on_click((_e, cx) => r.go(cx))
        .child(icon(MOD_ICON[r.id] ?? "package", 14, th.dim))
        .child(div().flex_none().w(150).truncate().text_size(12.5).font_semibold().child(r.label))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(r.todo ? th.accent : th.muted).child(r.text).tooltip(r.text))
        .when(r.todo, (el) => el.child(div().flex_none().size(7).rounded_full().bg(th.accent)))
        .when(Boolean(r.here), (el) => el.child(sub(t("mods.settingsHere")).flex_none()))
        .child(icon("chevron-right", 14, th.dim))));
    return sec(t("sec.modSettings"), list, sub(t("mods.settingsHint")));
  }

  modsView(th, m) {
    const { sec, sub, para, button, mark, icon } = this.ui, { all, out, inMods, toAdd, source } = m;
    const showProgress = this.queue.length > 0;
    // The install screen (mods under way, then all installed) stays until Suivant: nothing moves on by itself.
    const installScreen = this.busy || m.allIn;
    const idle = () => {
      if (m.undecided) return { state: t("mods.toDecide", { n: m.undecided }), tone: th.accent };
      if (toAdd.length && !source) return { state: t("mods.toInstall", { n: toAdd.length }), tone: th.accent };
      if (this.doctor && !out.length) return { state: t("mods.allInstalled"), tone: th.ansi2, mark: "success" };
      return { state: t("sum.mods", { n: inMods.length }), tone: th.muted };
    };
    const head = this.runState(th, m) ?? idle();

    const cards = out.filter((x) => !this.queue.includes(x.id) || this.results[x.id]?.ok === false), pairs = [];
    for (let i = 0; i < cards.length; i += 2) pairs.push(h_flex().flex_none().gap(10).items_stretch().child(this.modCard(cards[i], source)).child(cards[i + 1] ? this.modCard(cards[i + 1], source) : div().flex_1().min_w(0)));
    const chips = h_flex().flex_wrap().gap(6).children(inMods.map((x) => h_flex().gap(6).items_center().h(24).px(9).rounded_full().border_1().border_color(th.foreground + "24")
      .when(this.fresh.has(x.id), (el) => el.border_color(th.ansi2 + "55"))
      .child(icon(MOD_ICON[x.id] ?? "package", 12, th.dim)).child(div().text_size(12).text_color(th.muted).child(x.label))));
    const later = out.filter((x) => x.choice === "later").length, never = out.filter((x) => x.choice === "never").length;
    const step = this.busy && (this.step === "install" ? t("progress.copying") : this.current ? this.downloadStep(all) : t("progress.preparing"));
    // Without the mods' state every mod would look not installed: only the reading line until it is known.
    const body = !this.doctor ? [sub(t("mods.reading"))] : [
      this.modSettings(th, m),
      showProgress ? sec(this.busy ? t("sec.installing") : t("sec.install"), this.progressRows(all)) : null,
      installScreen ? sub(t("mods.othersOpen"), th.muted).whitespace_normal() : null,
      inMods.length ? sec(t("sec.installed"), chips) : null,
      installScreen ? (out.length ? sec(t("sec.toDecide"), sub(t("mods.backAfter")).whitespace_normal()) : null)
        : out.length ? sec(t("sec.toDecide"), para(t("mods.intro")).text_size(12), ...pairs, sub(t("mods.refusedStays")).whitespace_normal())
          : h_flex().gap(8).items_center().child(mark("success", 13)).child(sub(t("mods.allInstalled"))),
    ];

    // Footer: the one real action (install the chosen mods), or where the install is.
    let actions = [];
    if (this.busy) actions = [h_flex().gap(8).items_center().text_size(12).text_color(th.muted).child(mark("working", 13)).child(step)];
    else if (m.allIn) actions = [sub(t("progress.allActive")).text_size(12)];
    else if (toAdd.length && !source) actions = [sub(t("mods.hint", { add: toAdd.length, later, never })).text_size(12),
      button("vh-primary", t("mods.installCount", { n: toAdd.length }), (_e, cx) => this.install(toAdd.map((x) => x.id), cx, this.unsavedAgents()), { kind: "primary" })];
    return { ...head, body, actions };
  }

  renderRemote(th) {
    const { head, frame, footer, para, button, icon, mono } = this.ui;
    const { installed } = this.agentLists(), checkingNow = this.known === null || (this.agentsChecking && !installed.length);
    let state = t("remote.state", { machine: this.remote }), tone = th.accent, stateMark = null;
    if (checkingNow) { state = t("remote.checking", { machine: this.remote }); tone = th.muted; stateMark = "working"; }
    else if (!installed.length) tone = th.ansi3;
    const machineChip = h_flex().id("vh-machine-chip").flex_none().gap(5).items_center().h(22).px(8).rounded_full().border_1().border_color(th.foreground + "24").tooltip(t("remote.chip"))
      .child(icon("server", 11, th.dim)).child(div().font_family(mono).text_size(10.5).text_color(th.muted).child(this.remote));
    const header = head("server", state, tone, [machineChip], stateMark);
    const body = [para(t("remote.intro")), this.agentsCard({ remote: true })];
    const pick = this.picked(installed), main = this.mainOf(pick);
    let actions;
    if (checkingNow) actions = [button("vh-later", t("remote.later"), (_e, cx) => this.dismiss(cx), {})];
    else if (!installed.length) {
      actions = [button("vh-again", t("agents.checkAgain"), (_e, cx) => this.checkAgents(cx), { kind: "soft", icon: "refresh-cw" }),
        button("vh-primary", t("button.close"), (_e, cx) => this.applyAgents([], null, cx), { kind: "primary" })];
    } else {
      actions = [button("vh-later", t("remote.later"), (_e, cx) => this.dismiss(cx), {}),
        button("vh-primary", this.useLabel(pick, installed), (_e, cx) => this.applyAgents(pick, main, cx), { kind: "primary", busy: this.applying, off: !pick.length, why: t("agents.noneChecked") })];
    }
    return frame(header, body, footer(...actions));
  }
}
