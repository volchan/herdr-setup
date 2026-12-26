// The Plannotator reviews waiting on every machine, shared as "reviews.queue" (the rail's Reviews button, the reviews
// popup, the violet mark on space tiles). The same file in every mod that uses it (mods can't import each other):
// edit lib/reviews-queue.js, then run bin/herdr-sync-helpers.
// A waiting review is a ~/.plannotator/sessions/<pid>.json file of a live process. Each new one is read once more:
// its command line (--gate), the terminal it was started from (HC_TERMINAL_ID, from its environment: Linux and macOS
// only), its folder and its plan (GET <url>/api/plan: first heading, gate, agent).
import { exec, home, machines, panes, agents, spaces, shared as readShared, setShared, window, watchFolder } from "herdr";

/**
 * @typedef {object} SessionFile what Plannotator writes in ~/.plannotator/sessions/<pid>.json
 * @property {number} pid
 * @property {number} port
 * @property {string} url
 * @property {string} mode plan, review, annotate, annotate-last, goal-setup or archive
 * @property {string} project
 * @property {string} startedAt ISO time
 * @property {string} label e.g. "plan-boutique", "review-api", "annotate-notes.md"
 */
/**
 * @typedef {object} Enrichment read once per review
 * @property {string} args its command line
 * @property {string | null} term HC_TERMINAL_ID, on its own machine
 * @property {string | null} cwd its folder
 * @property {string | null} heading the plan's first heading
 * @property {boolean} planGate GET /api/plan said gate: true
 * @property {string | null} origin the agent that started it (claude-code, codex…)
 * @property {number} version the plan's version (0: none)
 * @property {string | null} projectRoot
 */
/**
 * @typedef {object} SessionBlock one review in the script's output
 * @property {SessionFile} session
 * @property {Enrichment | null} enrich null when its pid was already known
 */
/**
 * @typedef {object} ReviewItem one waiting review, as shared in "reviews.queue"
 * @property {string} key "<machine or ''>|<pid>"
 * @property {string | null} machine null: this computer
 * @property {number} pid
 * @property {number} port its port on its machine
 * @property {string} url
 * @property {string} mode
 * @property {string} label
 * @property {string} project
 * @property {number} startedAt ms since the epoch
 * @property {string | null} heading
 * @property {boolean} gate the agent waits for approve or deny (else for feedback)
 * @property {string | null} origin
 * @property {number} version
 * @property {string | null} projectRoot
 * @property {string | null} terminal the agent's terminal address ("t3", "nas/t3") when Herdr shows it
 * @property {string | null} space the space id it belongs to
 * @property {string | null} spaceName
 * @property {string | null} agent "Claude Code"…
 * @property {boolean} stale its machine stopped answering: the last known row
 * @property {number | null} seenAt when a stale row's machine last answered
 */
/** @typedef {(key: string, vars?: Record<string, string | number>) => string} Translate */
/** @typedef {{ pane: string, terminal: string | null, tab: string }} PaneLike */
/** @typedef {{ address: string, program?: { name?: string } }} AgentLike */
/** @typedef {{ id: string, name: string, folder: string, machine: string | null, tabs: { id: string }[] }} SpaceLike */

const POLL_MS = 10000, HIDDEN_MS = 60000;
/** @type {Record<string, string>} Plannotator's agent ids, as people know them */
const AGENT_NAMES = { "claude-code": "Claude Code", codex: "Codex", opencode: "OpenCode", pi: "Pi", "gemini-cli": "Gemini CLI", droid: "Droid", amp: "Amp" };

// On Windows (no other process's environment there): the command line and the plan only. KNOWN: pids already read.
// A pid that started after its session is another process (pids come back after a reboot): left out.
const SESSIONS_PS = String.raw`$known = ' @KNOWN@ '
$base = if ($env:PLANNOTATOR_DATA_DIR) { $env:PLANNOTATOR_DATA_DIR } else { Join-Path $HOME '.plannotator' }
Get-ChildItem -Path (Join-Path $base 'sessions') -Filter '*.json' -ErrorAction SilentlyContinue | ForEach-Object {
  $p = $_.BaseName
  if ($p -notmatch '^\d+$') { return }
  $proc = Get-Process -Id ([int]$p) -ErrorAction SilentlyContinue
  if (-not $proc) { return }
  $raw = Get-Content -Raw -LiteralPath $_.FullName
  if ($raw -match '"mode":\s*"archive"') { return }
  try { if ($proc.StartTime.ToUniversalTime() -gt ([datetime]($raw | ConvertFrom-Json).startedAt).ToUniversalTime().AddMinutes(1)) { return } } catch {}
  "@@ $p"; $raw
  if ($known.Contains(" $p ")) { return }
  "@@args"; (Get-CimInstance Win32_Process -Filter "ProcessId=$p").CommandLine
  "@@cwd"
  "@@plan"
  try { $u = ($raw | ConvertFrom-Json).url; if ($u -like 'http://*') { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri "$u/api/plan").Content } } catch {}
}`;

// Linux and macOS (and Git's sh on Windows, which hands over to SESSIONS_PS). Steady state: the session files only.
// An archive (Plannotator's browser of past plans) waits for nobody: left out; so is a pid that isn't Plannotator's (reused).
const SESSIONS_SH = String.raw`known=" @KNOWN@ "
case "$(uname -s 2>/dev/null)" in MINGW*|MSYS*|CYGWIN*) exec powershell.exe -NoProfile -NonInteractive -Command - <<'PS'
@PS@
PS
;; esac
d="$PLANNOTATOR_DATA_DIR"; [ -n "$d" ] || d="$HOME/.plannotator"
for f in "$d"/sessions/*.json; do
  [ -f "$f" ] || continue
  p=$(basename "$f" .json)
  case "$p" in ''|*[!0-9]*) continue;; esac
  kill -0 "$p" 2>/dev/null || continue
  ps -o args= -p "$p" 2>/dev/null | grep -qi plannotator || continue
  grep -q '"mode": *"archive"' "$f" && continue
  echo "@@ $p"; cat "$f"; echo
  case "$known" in *" $p "*) continue;; esac
  echo "@@args"; ps -o args= -p "$p" 2>/dev/null
  echo "@@term"
  if [ -r "/proc/$p/environ" ]; then tr '\0' '\n' < "/proc/$p/environ" | sed -n 's/^HC_TERMINAL_ID=//p' | head -1
  else ps -wwE -o command= -p "$p" 2>/dev/null | tr ' ' '\n' | sed -n 's/^HC_TERMINAL_ID=//p' | head -1; fi
  echo "@@cwd"; readlink "/proc/$p/cwd" 2>/dev/null || lsof -a -p "$p" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1
  echo "@@plan"; url=$(sed -n 's/.*"url": *"\([^"]*\)".*/\1/p' "$f" | head -1)
  case "$url" in http://*) curl -fsS --max-time 2 "$url/api/plan" 2>/dev/null | head -c 4000000;; esac
  echo
done
exit 0`;

/**
 * The script that lists a machine's reviews.
 * @param {number[]} known pids already read (whole numbers only)
 * @param {"sh" | "ps"} kind sh (Linux, macOS, Git's sh) or PowerShell (this computer on Windows)
 * @returns {string}
 */
export function sessionsScript(known, kind = "sh") {
  const pids = known.filter((p) => Number.isInteger(p) && p > 0).join(" ");
  const ps = SESSIONS_PS.replace("@KNOWN@", () => pids);
  return kind === "ps" ? ps : SESSIONS_SH.replace("@KNOWN@", () => pids).replace("@PS@", () => ps);
}

/**
 * The plan's first heading (#, ## or ###).
 * @param {unknown} plan
 * @returns {string | null}
 */
function firstHeading(plan) {
  if (typeof plan !== "string") return null;
  return /^#{1,3}[ \t]+(.+?)[ \t#]*$/m.exec(plan)?.[1] ?? null;
}

/**
 * Reads the script's output: "@@ <pid>", the session file, then for a new pid "@@args", "@@term", "@@cwd", "@@plan".
 * @param {string} out
 * @returns {SessionBlock[]}
 */
export function parseSessions(out) {
  /** @type {{ pid: number, file: string, args: string | null, term: string | null, cwd: string | null, plan: string | null }[]} */
  const raw = [];
  /** @type {typeof raw[number] | null} */
  let cur = null;
  /** @type {"file" | "args" | "term" | "cwd" | "plan"} */
  let sec = "file";
  for (const line of out.split(/\r?\n/)) {
    const head = /^@@ (\d+)$/.exec(line);
    if (head) { cur = { pid: Number(head[1]), file: "", args: null, term: null, cwd: null, plan: null }; raw.push(cur); sec = "file"; continue; }
    const mark = /^@@(args|term|cwd|plan)$/.exec(line);
    if (!cur) continue;
    if (mark) { sec = /** @type {typeof sec} */ (mark[1]); cur[sec] = ""; continue; }
    cur[sec] = cur[sec] ? `${cur[sec]}\n${line}` : line;
  }
  /** @type {SessionBlock[]} */
  const blocks = [];
  for (const r of raw) {
    /** @type {SessionFile} */
    let session;
    try { session = JSON.parse(r.file); } catch { continue; }
    // archive: Plannotator's browser of past plans, nothing waits on it.
    if (!session || typeof session !== "object" || typeof session.url !== "string" || session.mode === "archive") continue;
    session.pid = r.pid;
    if (r.args === null) { blocks.push({ session, enrich: null }); continue; }
    /** @type {any} */
    let plan = null;
    try { plan = JSON.parse((r.plan ?? "").trim() || "null"); } catch {}
    blocks.push({ session, enrich: {
      args: r.args.trim(),
      term: r.term?.trim() || null,
      cwd: r.cwd?.trim() || null,
      heading: firstHeading(plan?.plan),
      planGate: plan?.gate === true,
      origin: typeof plan?.origin === "string" ? plan.origin : null,
      version: typeof plan?.versionInfo?.version === "number" ? plan.versionInfo.version : 0,
      projectRoot: typeof plan?.projectRoot === "string" ? plan.projectRoot : null,
    } });
  }
  return blocks;
}

/**
 * Whether the agent waits for approve or deny: plan and goal-setup always, others with --gate (or a hook).
 * @param {string} mode
 * @param {string} args its command line
 * @param {boolean} planGate GET /api/plan answered gate: true
 * @returns {boolean}
 */
export function isGate(mode, args, planGate) {
  return mode === "plan" || mode === "goal-setup" || /(^|\s)--(gate|hook)(\s|$)/.test(args ?? "") || planGate === true;
}

/**
 * A row from a session and what was read of it once.
 * @param {string | null} machine
 * @param {SessionFile} s
 * @param {Enrichment} e
 * @returns {ReviewItem}
 */
export function toItem(machine, s, e) {
  return {
    key: `${machine ?? ""}|${s.pid}`, machine, pid: s.pid, port: Number(s.port) || 0, url: s.url, mode: String(s.mode ?? ""),
    label: String(s.label ?? ""), project: String(s.project ?? ""), startedAt: Date.parse(s.startedAt) || 0,
    heading: e.heading, gate: isGate(String(s.mode ?? ""), e.args, e.planGate), origin: e.origin, version: e.version,
    projectRoot: e.projectRoot ?? e.cwd, terminal: e.term ? (machine ? `${machine}/${e.term}` : e.term) : null,
    space: null, spaceName: null, agent: null, stale: false, seenAt: null,
  };
}

/**
 * A folder compared across systems: "\" as "/", no trailing "/", case ignored on Windows drives.
 * @param {string} f
 * @returns {string}
 */
const normFolder = (f) => { const s = f.replace(/\\/g, "/").replace(/\/+$/, ""); return /^[a-z]:/i.test(s) ? s.toLowerCase() : s; };

/**
 * Where a review belongs: its terminal's pane, tab and space; without one (Windows, a closed terminal) the space on
 * its machine whose folder holds its project, the deepest first.
 * @param {ReviewItem} item
 * @param {{ panes: PaneLike[], agents: AgentLike[], spaces: SpaceLike[] }} live
 * @returns {ReviewItem}
 */
export function locate(item, live) {
  const pane = item.terminal ? live.panes.find((p) => p.terminal === item.terminal) : null;
  let space = pane ? live.spaces.find((s) => s.tabs.some((t) => t.id === pane.tab)) : null;
  if (!space && item.projectRoot) {
    const root = normFolder(item.projectRoot);
    const holds = (/** @type {SpaceLike} */ s) => { const f = normFolder(s.folder); return Boolean(f) && (root === f || root.startsWith(f + "/")); };
    space = live.spaces.filter((s) => (s.machine ?? null) === item.machine && holds(s))
      .sort((a, b) => normFolder(b.folder).length - normFolder(a.folder).length)[0] ?? null;
  }
  const agent = (pane && live.agents.find((a) => a.address === item.terminal)?.program?.name) || AGENT_NAMES[item.origin ?? ""] || item.origin || null;
  return { ...item, terminal: pane ? item.terminal : null, space: space?.id ?? null, spaceName: space?.name ?? (item.project || null), agent };
}

/**
 * Machines that answer first, then the review waiting longest.
 * @param {ReviewItem[]} items
 * @returns {ReviewItem[]}
 */
export const sortQueue = (items) => [...items].sort((a, b) => Number(a.stale) - Number(b.stale) || a.startedAt - b.startedAt || a.key.localeCompare(b.key));

/**
 * The review's title: "Plan: <first heading>", "Code review: <repo>", "Annotate <file>"…
 * @param {ReviewItem} item
 * @param {Translate} t the mod's i18n (keys title.plan, title.review, title.annotate, title.goal)
 * @returns {string}
 */
export function reviewTitle(item, t) {
  const name = item.label.replace(/^(?:[a-z]+-)?(?:plan|review|annotate(?:-last)?|goal-setup)-/, "") || item.project || item.label;
  if (item.mode === "plan") return t("title.plan", { name: item.heading ?? name });
  if (item.mode === "review") return t("title.review", { name });
  if (item.mode === "annotate" || item.mode === "annotate-last") return t("title.annotate", { name });
  if (item.mode === "goal-setup") return t("title.goal", { name });
  return item.heading ?? item.label;
}

/**
 * A short age: "now", "4 min", "2 h".
 * @param {number} since ms since the epoch
 * @param {Translate} t the mod's i18n (keys age.now, age.min, age.h)
 * @param {number} [now]
 * @returns {string}
 */
export function age(since, t, now = Date.now()) {
  const min = Math.floor(Math.max(0, now - since) / 60000);
  if (min < 1) return t("age.now");
  return min < 60 ? t("age.min", { n: min }) : t("age.h", { n: Math.floor(min / 60) });
}

/**
 * Whether this collector may publish: one collector at a time (each rail foot starts one, and each keeps its own
 * view of unreachable machines, so two would overwrite each other's queue). A lease not renewed for 3 polls is free.
 * @param {{ id: string, at: number } | null | undefined} lease shared("reviews.collector")
 * @param {string} id this collector
 * @param {number} now
 * @returns {boolean}
 */
export function holdsLease(lease, id, now) {
  return !lease || lease.id === id || now - lease.at > 3 * POLL_MS;
}

/**
 * Starts collecting (the rail's foot, always shown): this computer when its sessions folder changes and every 10 s,
 * each ready remote machine every 10 s through its core (every 60 s while the window is hidden). Shares the queue
 * only when it changed.
 * @param {import("gpui-kit").Context} cx the view's context (timer, spawn)
 * @returns {void}
 */
export function startReviewQueue(cx) {
  /** @type {Map<string, { startedAt: string, enrich: Enrichment }>} "<machine>|<pid>" -> what was read once */
  const cache = new Map();
  /** @type {Map<string, ReviewItem[]>} machine ("" here) -> its rows, before locate() */
  const rows = new Map();
  /** @type {Map<string, number>} machine -> when it last answered */
  const okAt = new Map();
  let busy = false, again = false, lastFull = 0, shared = "";
  const id = `${Date.now()}-${Math.random()}`;
  /** @returns {boolean} this collector publishes */
  const holds = () => holdsLease(/** @type {{ id: string, at: number } | null} */ (readShared("reviews.collector")), id, Date.now());
  let owner = false;

  /**
   * @param {string | null} machine
   * @returns {Promise<ReviewItem[] | null>} null when the machine didn't answer
   */
  const collect = async (machine) => {
    const prefix = `${machine ?? ""}|`;
    const known = [...cache.keys()].filter((k) => k.startsWith(prefix)).map((k) => Number(k.slice(prefix.length)));
    const local = machine === null && window()?.platform === "windows";
    const r = await (local
      ? exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", sessionsScript(known, "ps")], { timeout: 15000 })
      : exec("sh", ["-c", sessionsScript(known)], { on: machine, timeout: 15000 })).catch(() => /** @type {null} */ (null));
    if (!r || r.code !== 0) return null;
    /** @type {ReviewItem[]} */
    const items = [];
    const alive = new Set();
    for (const { session, enrich } of parseSessions(r.stdout)) {
      const k = prefix + session.pid;
      alive.add(k);
      const was = cache.get(k);
      if (enrich) cache.set(k, { startedAt: session.startedAt, enrich });
      else if (!was || was.startedAt !== session.startedAt) { cache.delete(k); continue; } // a reused pid: read it next time
      items.push(toItem(machine, session, cache.get(k).enrich));
    }
    for (const k of [...cache.keys()]) if (k.startsWith(prefix) && !alive.has(k)) cache.delete(k);
    return items;
  };

  /**
   * @param {boolean} remote also ask the remote machines
   * @returns {Promise<void>}
   */
  const poll = async (remote) => {
    if (busy) { again = true; return; }
    if (!holds()) return;
    busy = true;
    try {
      const list = machines().filter((m) => m.name !== null);
      const names = new Set(list.map((m) => m.name));
      for (const k of [...rows.keys()]) if (k && !names.has(k)) rows.delete(k);
      const ask = [null, ...(remote ? list.filter((m) => m.layout !== "loading").map((m) => m.name) : [])];
      await Promise.all(ask.map(async (name) => {
        const down = name !== null && list.find((m) => m.name === name)?.layout === "unavailable";
        const got = down ? null : await collect(name);
        const k = name ?? "";
        if (got) { rows.set(k, got); okAt.set(k, Date.now()); return; }
        rows.set(k, (rows.get(k) ?? []).map((it) => ({ ...it, stale: true, seenAt: okAt.get(k) ?? null })));
      }));
      const live = { panes: panes(), agents: agents(), spaces: spaces() };
      const queue = sortQueue([...rows.values()].flat().map((it) => locate(it, live)));
      const json = JSON.stringify(queue);
      if (json !== shared) { shared = json; setShared("reviews.queue", queue); }
    } finally {
      busy = false;
    }
    if (again) { again = false; await poll(false); }
  };

  /**
   * Renews the lease every tick (even while hidden); a collector that just took it over asks every machine at once.
   * @returns {void}
   */
  const tick = () => {
    const was = owner;
    owner = holds();
    if (!owner) return;
    setShared("reviews.collector", { id, at: Date.now() });
    if (was && window()?.visible === false && Date.now() - lastFull < HIDDEN_MS) return;
    lastFull = Date.now();
    cx.spawn(() => poll(true));
  };
  tick();
  cx.timer.every(POLL_MS, tick);
  const dir = `${home()}/.plannotator/sessions`;
  // No sessions folder yet (Plannotator never ran here): the 10 s poll covers it until one appears.
  cx.spawn(async (cx) => {
    for (;;) {
      /** @type {string[]} */
      let changed;
      try { changed = await watchFolder(dir); } catch { await cx.sleep(POLL_MS); continue; }
      if (!changed.length) await cx.sleep(1000); // a reclaimed watch
      await poll(false);
    }
  });
}
