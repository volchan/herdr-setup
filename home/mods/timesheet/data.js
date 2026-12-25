// Data side of the timesheet mod: config, the backend (temps.py, here), the agent accounts, git commits of linked spaces, day states.
import { exec, props, shared, setShared, readTextFile, writeTextFile, appHome, home, spaces, panes } from "herdr";
import { t as tr, lang } from "./i18n.js";
import { claudeAccounts as listAccounts, findAccount, signIn, useAccountSh } from "./claude-accounts.js";

/** @typedef {import("herdr").SpaceInfo} SpaceInfo */
/** @typedef {import("herdr").ExecResult} ExecResult */
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** A declared entry of a day, as temps.py reads it from Atiméüs.
 * @typedef {{ workId?: string, taskId: string, label: string, qty: number, comment: string }} Entry */
/** A declarable task (tasks.json), or one only seen in entries (kind "other").
 * @typedef {{ taskId: string, label: string, group: string, kind: "project" | "activity" | "other" }} Task */
/** What a day holds or is asked to hold: drafts, saves, the editor's values.
 * @typedef {{ taskId: string | null, qty: number, comment: string }} Row */
/** A project's commits on a day and the comment written from them.
 * @typedef {{ n: number, text?: string }} Proposal */
/**
 * `temps.py state` (also cached in ~/.local/state/herdr/atimeus-<month>.json).
 * @typedef {object} TimesheetData
 * @property {string} month "YYYY-MM" shown
 * @property {string[]} days the weekdays of the shown weeks, "YYYY-MM-DD", 5 per week
 * @property {string} today the day it was read
 * @property {string[]} pastTodo last month's open days left to fill
 * @property {Record<string, string>} status Atiméüs status per month ("YYYY-MM")
 * @property {Record<string, boolean>} editable per month
 * @property {string[]} locked days of months that can't be edited
 * @property {string[]} openDays working days (no holiday)
 * @property {Record<string, number>} declared days declared per day
 * @property {Record<string, Entry[]>} entries per day
 * @property {Task[]} tasks
 * @property {{ taskId: string, label: string } | null} defaultTask
 * @property {Record<string, Row[]>} drafts per day
 * @property {Record<string, Record<string, Proposal>>} projects day -> taskId -> proposal
 * @property {number} at read time (ms)
 * @property {string} [error]
 */
/** temps.py's answer: the asked command's fields (TimesheetData, { unchanged }, { text }), or { error }.
 * @typedef {{ error?: string, unchanged?: boolean, text?: string, [field: string]: any }} PyAnswer */
/** The space a project is linked to (its commits feed the comments).
 * @typedef {{ space: string, name: string, folder: string, machine: string | null }} Link */
/** Where a repository is: its folder on a machine (null: this computer).
 * @typedef {{ folder: string, machine: string | null }} Place */
/**
 * config.json.
 * @typedef {object} Config
 * @property {string} refresh "HH:MM" of the daily update
 * @property {string} askToday "HH:MM" from which today is asked
 * @property {boolean} remind notify after the daily update
 * @property {Record<string, Link>} links taskId -> linked space
 * @property {Record<string, "auto" | "manual">} modes taskId -> entry mode
 * @property {{ id: string, configDir?: string }} [agent] the Claude Code account that calls Atiméüs
 */
/** "ok" | "reconnect" | "absent" | "signedOut", null when not checked yet.
 * @typedef {"ok" | "reconnect" | "absent" | "signedOut" | null} AtimeusState */
/**
 * A Claude Code account (claude-accounts.js) with whether it reaches Atiméüs.
 * @typedef {object} Account
 * @property {string} dir its folder ("" = the default ~/.claude)
 * @property {string} path the folder, ~/.claude for the default
 * @property {string} label the organisation, else the folder's name
 * @property {string | null} [org]
 * @property {boolean} logged
 * @property {number | null} [expiresAt]
 * @property {string} [mcp] the Atiméüs connector's line of `claude mcp list` ("" without one)
 * @property {AtimeusState} atimeus
 * @property {number | null} at when Atiméüs was last checked (ms)
 */
/** The last answers per account dir, in STATE_FILE.
 * @typedef {Record<string, { label?: string, path?: string, atimeus?: AtimeusState, at?: number }>} Checks */
/** A day's save state.
 * @typedef {"saving" | "saved" | "unchanged" | { error: string }} SaveStatus */
/** A day's look, the key of STYLES.
 * @typedef {"commented" | "uncommented" | "partial" | "late" | "leave" | "holiday" | "today" | "future"} DayKind */
/** @typedef {{ bg: Color, line: Color, fg: Color, label?: string }} DayStyle */

/** A colour with an alpha suffix ("1f", "80"…). @param {Color} c @param {string} alpha @returns {Color} */
export const tint = (c, alpha) => /** @type {Color} */ (c + alpha);

// Flat UI Colors, US palette.
/** @type {Color} */
export const VIOLET = "#6c5ce7"; // "Exodus Fruit"
/** @type {Color} */
export const HOLIDAY = "#b2bec3"; // "Soothing Breeze"
/** @type {Color} */
export const TODAY = "#ffeaa7"; // "Sour Lemon"
/** @param {string} ym "YYYY-MM" @returns {string} */
export const LONG_MONTH = (ym) => LONG_MONTHS()[Number(ym.slice(5)) - 1];
/** @param {string} ym "YYYY-MM" @param {number} delta months @returns {string} */
export const shiftMonth = (ym, delta) => { const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1 + delta, 1); return isoLocal(d).slice(0, 7); };
// Comma-separated names; blanks until the strings are read.
/** @param {string} key @param {number} n @returns {string[]} */
const names = (key, n) => { const a = tr(key).split(","); return a.length === n ? a : Array(n).fill(""); };
export const MONTHS = () => names("date.monthsShort", 12);
const DAYS = () => names("date.daysShort", 7);
const LONG_DAYS = () => names("date.daysLong", 7);
const LONG_MONTHS = () => names("date.monthsLong", 12);
// The lock word of a month's Atiméüs status; undefined while the month is open.
/** @param {string | undefined} status @returns {string | undefined} */
export const lockOf = (status) => (["Complete", "Validate", "Validated", "Closed"].includes(status) ? tr(`lock.${status}`) : undefined);
/** @type {number[]} */
export const QTYS = [0.25, 0.5, 0.75, 1];
/** @returns {Record<number, string>} */
export const QTY_LABELS = () => ({ 0.25: "¼", 0.5: "½", 0.75: "¾", 1: tr("unit.days", { n: 1 }) });

/** @param {number} n @returns {number} */
export const round = (n) => Math.round(n * 100) / 100;
/** @param {number} n @returns {string} */
export const fmt = (n) => (lang() === "fr" ? String(round(n)).replace(".", ",") : String(round(n)));
/** @param {string} iso @returns {Date} */
const noon = (iso) => new Date(iso + "T12:00:00");
/** @param {Date} d @returns {string} the local day, "YYYY-MM-DD" */
export const isoLocal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** @returns {string} */
export const today = () => isoLocal(new Date());
/** @param {string} iso @returns {string} */
export const dayName = (iso) => `${DAYS()[noon(iso).getDay()]} ${noon(iso).getDate()}`;
/** @param {string} iso @returns {string} */
export const longDay = (iso) => {
  const d = noon(iso), s = tr("date.longDay", { weekday: LONG_DAYS()[d.getDay()], day: d.getDate(), month: LONG_MONTHS()[d.getMonth()] });
  return s && s[0].toUpperCase() + s.slice(1);
};
/** @param {string} iso @returns {number} */
export const isoWeek = (iso) => {
  const d = noon(iso);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const jan4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - jan4.getTime()) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
};
/** @param {string | undefined} label @returns {boolean} */
export const isLeave = (label) => /cong[ée]/i.test(label ?? "");

// The islands' fill at the opacity set in shared "islands.opacity", like the other right-hand panels.
/** @param {Color} c @returns {Color} */
export const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return tint(c, Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0"));
};

// ── config.json (edited from the settings dialog) ──────────────────────────────────────
// refresh / askToday: "HH:MM"; remind: notify after the daily update; links: { taskId: { space, name, folder, machine } };
// modes: { taskId: "auto" | "manual" } (manual: no commit reading, no generated comment);
// agent: { id: "claude", configDir } (the Claude Code account that calls Atiméüs; no configDir: the default ~/.claude).
/** @type {Config} */
const DEFAULTS = { refresh: "17:15", askToday: "17:15", remind: true, links: {}, modes: {} };
const CONFIG_PATH = () => `${appHome()}/mods/timesheet/config.json`;
/** @type {Config} */
export const CONFIG = { ...DEFAULTS };
/** @param {Partial<Config>} next @returns {void} */
export const setConfigLocal = (next) => {
  for (const k of Object.keys(CONFIG)) delete CONFIG[/** @type {keyof Config} */ (k)];
  Object.assign(CONFIG, DEFAULTS, next);
};
/** @returns {Promise<void>} */
export const loadConfig = async () => {
  try { setConfigLocal(JSON.parse(await readTextFile(CONFIG_PATH()))); } catch { setConfigLocal({}); }
};
// One write at a time: quick ± clicks would otherwise race on the compare-and-swap and drop a value.
/** @type {Promise<unknown>} */
let saving = Promise.resolve();
/** @param {Config} next @returns {Promise<void>} */
export const saveConfig = (next) => {
  const write = async () => {
    let prev = null;
    try { prev = await readTextFile(CONFIG_PATH()); } catch {}
    await writeTextFile(CONFIG_PATH(), JSON.stringify(next, null, 2) + "\n", prev);
  };
  const run = saving.then(write, write);
  saving = run.catch(() => {});
  return run;
};
/** @param {string} t "HH:MM" @returns {number} today at that time (ms) */
const at = (t) => { const [h, m] = String(t).split(":").map(Number), e = new Date(); e.setHours(h || 0, m || 0, 0, 0); return e.getTime(); };
/** @param {string} v "HH:MM" @returns {string} */
export const hhmm = (v) => (lang() === "fr" ? String(v).replace(":", "h") : String(v));
/** @param {string} v "HH:MM" @param {number} minutes @returns {string} */
export const shiftTime = (v, minutes) => {
  const [h, m] = String(v).split(":").map(Number), n = Math.min(23 * 60 + 45, Math.max(0, (h || 0) * 60 + (m || 0) + minutes));
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
};
/** @param {string} text 17:30, 17h30 or 1730 @returns {string | null} "HH:MM" */
export const parseTime = (text) => {
  const m = String(text).trim().match(/^(\d{1,2})\s*[:hH]?\s*(\d{2})$/);
  return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};
/** @returns {number} */
export const evening = () => (Date.now() >= at(CONFIG.refresh) ? at(CONFIG.refresh) : 0);
/** @returns {boolean} */
const askToday = () => Date.now() >= at(CONFIG.askToday);

// ── backend: temps.py on this computer, signed in to Atiméüs through the agent account chosen in the settings ──
/** @param {string} script @param {string[]} [args] @param {number} [timeout] @returns {Promise<ExecResult>} */
export const sh = (script, args = [], timeout = 120000) => exec("bash", ["-lc", script, "_", ...args], { timeout });
// temps.py prints its result on stdout, or exits with {"error": ...} on stderr.
/** @param {string} text @returns {PyAnswer | null} */
const lastJson = (text) => { try { return JSON.parse(String(text).trim().split("\n").pop()); } catch { return null; } };
// Windows: python3 is the Microsoft Store shortcut that only opens the Store; the real one is python.
const RUN_PY = `py=python3; "$py" -c "" 2>/dev/null || py=python; f=$1; d=$2; shift 2; ${useAccountSh('"$d"')}; "$py" "$f" "$@" </dev/null`;
/** @param {string[]} args @param {number} [timeout] @returns {Promise<PyAnswer>} */
export const runPy = (args, timeout = 900000) => sh(RUN_PY, [`${appHome()}/mods/timesheet/temps.py`, CONFIG.agent?.configDir ?? "", ...args], timeout)
  .then((r) => lastJson(r.stdout) ?? lastJson(r.stderr) ?? { error: (r.stderr || r.stdout || tr("error.pySilent")).trim().split("\n").pop() })
  .catch((e) => ({ error: String(e) }));
/** @param {string} month @returns {Promise<TimesheetData>} */
export const readCache = async (month) => JSON.parse((await sh('cat "$HOME/.local/state/herdr/atimeus-$1.json"', [month])).stdout);
// An expired Claude login: the panel and the settings offer to sign in again.
/** @param {string | null | undefined} error @returns {boolean} */
export const expired = (error) => /claude auth login|Connexion Claude expirée/i.test(String(error ?? ""));

// ── agents ─────────────────────────────────────────────────────────────────────────────
// The agents installed here; only Claude Code reaches Atiméüs (a claude.ai connector).
/** @type {[string, string][]} */
export const AGENTS = [["claude", "Claude Code"], ["opencode", "OpenCode"], ["codex", "Codex"], ["gemini", "Gemini CLI"]];
/** @returns {Promise<string[]>} */
export const installedAgents = async () => {
  const r = await sh('for a in "$@"; do command -v "$a" >/dev/null 2>&1 || [ -x "$HOME/.local/bin/$a" ] && echo "$a"; done', AGENTS.map(([id]) => id), 20000);
  return r.stdout.split("\n").filter(Boolean);
};
// Claude Code accounts here (claude-accounts.js), each with whether it reaches Atiméüs: "ok" | "reconnect" | "absent" |
// "signedOut" | null (not checked yet). `claude mcp list` takes up to 12 s per account, so only the chosen one is asked,
// and the last answers are kept in STATE_FILE: the settings show them at once, then check again in the background.
const STATE_FILE = () => `${home()}/.local/state/herdr/timesheet-agent.json`;
const FRESH_MS = 3600000;
/** @param {{ logged: boolean, mcp?: string }} a @returns {AtimeusState} */
const atimeusOf = (a) => {
  if (!a.logged) return "signedOut";
  if (a.mcp === undefined) return null;
  return !a.mcp ? "absent" : /connected/i.test(a.mcp) && !/needs|fail/i.test(a.mcp) ? "ok" : "reconnect";
};
// { [dir]: { label, path, atimeus, at } }
/** @returns {Promise<Checks>} */
export const readChecks = async () => { try { return JSON.parse(await readTextFile(STATE_FILE())) ?? {}; } catch { return {}; } };
/** @param {Checks} patch @returns {Promise<void>} */
const writeChecks = async (patch) => {
  let prev = null;
  try { prev = await readTextFile(STATE_FILE()); } catch {}
  /** @type {Checks} */
  let all = {};
  try { all = JSON.parse(prev) ?? {}; } catch {}
  for (const [dir, v] of Object.entries(patch)) all[dir] = { ...all[dir], ...v };
  await writeTextFile(STATE_FILE(), JSON.stringify(all) + "\n", prev).catch(() => {});
};
// Signed in or not, for every account (0.1 s each); Atiméüs from the last check.
/** @param {Checks} [checks] @returns {Promise<Account[]>} */
export const claudeAccounts = async (checks = {}) => {
  const out = (await listAccounts({ extra: [CONFIG.agent?.configDir].filter(Boolean) })).map((a) => ({ ...a, atimeus: a.logged ? checks[a.dir]?.atimeus ?? null : "signedOut", at: checks[a.dir]?.at ?? null }));
  await writeChecks(Object.fromEntries(out.map((a) => [a.dir, { label: a.label, path: a.path, ...(a.logged ? {} : { atimeus: "signedOut" }) }])));
  return out;
};
// Asks one account's connectors; skipped when it was seen reaching Atiméüs less than an hour ago, unless forced.
/** @param {Account} a @param {boolean} [force] @returns {Promise<Account>} */
export const checkAtimeus = async (a, force = false) => {
  if (!a.logged) return a;
  if (!force && a.atimeus === "ok" && Date.now() - (a.at ?? 0) < FRESH_MS) return a;
  const [r] = await listAccounts({ dirs: [a.dir], mcp: "atim" });
  const next = { ...a, logged: r?.logged ?? false, atimeus: r ? atimeusOf(r) : "signedOut", at: Date.now() };
  await writeChecks({ [a.dir]: { atimeus: next.atimeus, at: next.at } });
  return next;
};
// A read of Atiméüs went through: the account in use reaches it.
/** @returns {Promise<void>} */
export const sawAtimeus = () => writeChecks({ [CONFIG.agent?.configDir ?? ""]: { atimeus: "ok", at: Date.now() } });
// The account in use: the chosen one, else the first that reaches Atiméüs, else the default one.
/** @param {Account[]} accounts @returns {Account | null} */
export const chosenAccount = (accounts) => {
  if (CONFIG.agent) return findAccount(accounts, CONFIG.agent.configDir ?? "");
  return accounts.find((a) => a.atimeus === "ok") ?? accounts.find((a) => !a.dir) ?? accounts[0] ?? null;
};
// Before the first call, without a choice yet: keep the account that reaches Atiméüs.
/** @returns {Promise<void>} */
export const pickAccount = async () => {
  if (CONFIG.agent) return;
  const a = (await listAccounts({ mcp: "atim" })).find((x) => atimeusOf(x) === "ok");
  if (!a) return;
  const next = { ...CONFIG, agent: { id: "claude", ...(a.dir ? { configDir: a.dir } : {}) } };
  setConfigLocal(next);
  await saveConfig(next);
};
export { signIn };
/** @returns {Promise<ExecResult | null>} */
export const openConnectors = () => exec("open", ["https://claude.ai/settings/connectors"]).catch(/** @returns {null} */ () => null);

// The data the panel last read: the editor and settings dialogs follow it through shared state.
/** @returns {TimesheetData} */
export const dataOf = () => { const s = /** @type {TimesheetData} */ (shared("timesheet.data")); return s?.entries ? s : props()?.data; };
// A day's save state: "saving", "saved", "unchanged" or { error }; statusText says it in the language.
/** @returns {Record<string, SaveStatus>} */
const statuses = () => /** @type {Record<string, SaveStatus>} */ (shared("timesheet.status")) ?? {};
/** @param {string} day @param {SaveStatus} st @returns {void} */
export const setStatus = (day, st) => { setShared("timesheet.status", { ...statuses(), [day]: st }); };
/** @param {string} day @returns {SaveStatus | undefined} */
export const statusOf = (day) => statuses()[day];
/** @param {SaveStatus | undefined} st @returns {string} */
/** @param {SaveStatus | undefined} st @returns {string | undefined} the error of a failed save */
export const errorOf = (st) => /** @type {{ error?: string }} */ (st)?.error;
/** @param {SaveStatus | undefined} st @returns {string} */
export const statusText = (st) => (errorOf(st) !== undefined ? tr("status.error", { error: errorOf(st) }) : st ? tr(`status.${st}`) : "");
/** @param {...SaveStatus} values @returns {void} */
export const dropStatus = (...values) => {
  setShared("timesheet.status", Object.fromEntries(Object.entries(statuses()).filter(([, v]) => !values.includes(v))));
};

// ── projects ↔ spaces ──────────────────────────────────────────────────────────────────
/** @param {string} taskId @returns {Link | null} */
export const linkOf = (taskId) => CONFIG.links?.[taskId] ?? null;
/** @param {string} taskId @returns {"auto" | "manual"} */
export const modeOf = (taskId) => CONFIG.modes?.[taskId] ?? "auto";
/** @param {string} spaceId @param {string} [except] @returns {string | undefined} the taskId linked to it */
export const linkedTo = (spaceId, except) => Object.keys(CONFIG.links ?? {}).find((id) => id !== except && linkOf(id)?.space === spaceId);
/** @param {TimesheetData | null} d @returns {Task[]} */
export const unlinked = (d) => (d?.tasks ?? []).filter((x) => x.kind === "project" && modeOf(x.taskId) === "auto" && !linkOf(x.taskId));
// A space's repository: its folder, else one of its terminals' folder; the saved place when the space is gone.
/** @param {SpaceInfo} sp @returns {Place} */
export const placeOf = (sp) => {
  const tabs = new Set(sp.tabs.map((x) => x.id));
  return { folder: sp.folder || panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd || "", machine: sp.machine ?? null };
};
/** @param {Link} l @returns {Place} */
export const linkPlace = (l) => {
  const sp = spaces().find((x) => x.id === l.space);
  return sp ? { ...placeOf(sp), folder: placeOf(sp).folder || l.folder } : { folder: l.folder, machine: l.machine };
};

const GIT_LOG = 'cd "$1" 2>/dev/null && cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || exit 0; ' +
  'git log --all --no-merges --author="$(git config user.name)" --since="$2T00:00" --until="$3T23:59" --source --date=short --pretty="%ad%x09%S%x09%s"';
// { day: ["TICKET subject"] }; the ticket comes from the subject, else the branch. Azure's merge commits are skipped.
/** @param {string} stdout @returns {Record<string, string[]>} */
const parseLog = (stdout) => {
  /** @type {Record<string, string[]>} */
  const out = {};
  for (const line of (stdout ?? "").split("\n")) {
    const [day, ref = "", subj] = line.split("\t");
    if (!subj || /^Merge (pull request|branch|remote-tracking)/.test(subj)) continue;
    const ticket = (subj.match(/\b[A-Z][A-Z0-9]+-\d+\b/) ?? ref.match(/[A-Za-z][A-Za-z0-9]+-\d+/))?.[0]?.toUpperCase() ?? "-";
    const lines = (out[day] ??= []), text = `${ticket} ${subj}`;
    if (!lines.includes(text)) lines.push(text);
  }
  return out;
};
/** @param {string} taskId @param {string} since @param {string} until @returns {Promise<Record<string, string[]>>} */
const commitsOf = async (taskId, since, until) => {
  const l = modeOf(taskId) === "auto" ? linkOf(taskId) : null, { folder, machine } = l ? linkPlace(l) : /** @type {Partial<Place>} */ ({});
  if (!folder) return {};
  return parseLog((await exec("sh", ["-c", GIT_LOG, "_", folder, since, until], { on: machine, timeout: 30000 })).stdout);
};
/** @param {string} taskId @param {string} day @returns {Promise<string[]>} */
export const commitsOn = async (taskId, day) => (await commitsOf(taskId, day, day))[day] ?? [];
// { taskId: { day: lines } } for every project in automatic entry, since `since`.
// { taskId: { machine, folder } } of the spaces linked to the projects in automatic entry: their comments are written there.
/** @returns {Record<string, Place>} */
export const placesOf = () => Object.fromEntries(Object.keys(CONFIG.links ?? {}).filter((id) => modeOf(id) === "auto").map((id) => [id, linkPlace(linkOf(id))]));
/** @param {string} since @returns {Promise<Record<string, Record<string, string[]>>>} */
export const gatherCommits = async (since) => {
  /** @type {Record<string, Record<string, string[]>>} */
  const out = {};
  for (const taskId of Object.keys(CONFIG.links ?? {})) {
    try { out[taskId] = await commitsOf(taskId, since, today()); } catch {}
  }
  return out;
};
// A day shared between projects by their commit counts, in quarter days.
/** @param {number[]} counts @returns {number[]} */
export const split = (counts) => {
  const sum = counts.reduce((a, b) => a + b, 0), q = counts.map((n) => Math.max(1, Math.round((4 * n) / sum)));
  while (q.reduce((a, b) => a + b, 0) > 4) q[q.indexOf(Math.max(...q))]--;
  while (q.reduce((a, b) => a + b, 0) < 4) q[counts.indexOf(Math.max(...counts))]++;
  return q.map((x) => x / 4);
};
/** @param {Row[]} rows @returns {string} */
export const rowsKey = (rows) => JSON.stringify(rows.map((r) => [r.taskId, round(r.qty), (r.comment ?? "").trim()]).sort());

// ── days ───────────────────────────────────────────────────────────────────────────────
/** @param {TimesheetData} d @param {string} [now] @returns {string[]} */
export const todoDays = (d, now = today()) => {
  const locked = new Set(d.locked ?? []);
  return d.openDays.filter((x) => (x < now || (x === now && askToday())) && (d.declared[x] ?? 0) < 0.999 && !locked.has(x));
};
// The one look of a day, shared by the panel squares, the editor's week strip and the legend.
/** @param {Theme} t @returns {Record<DayKind, DayStyle>} */
export const STYLES = (t) => {
  /** @type {Record<string, [Color, string]>} */
  const look = { commented: [t.done, "80"], uncommented: [t.ansi2, "80"], partial: [t.working, "40"], late: [t.blocked, "40"], leave: [VIOLET, "80"], holiday: [HOLIDAY, "40"] };
  /** @type {Record<string, DayStyle>} */
  const out = { today: { bg: t.surface, line: TODAY, fg: t.dim }, future: { bg: t.surface, line: t.border, fg: t.dim } };
  for (const [k, [c, alpha]] of Object.entries(look)) out[k] = { bg: tint(c, alpha), line: c, fg: k === "holiday" ? t.dim : t.foreground };
  for (const k of Object.keys(out)) out[k].label = tr(`day.${k}`);
  return /** @type {Record<DayKind, DayStyle>} */ (out);
};
/** @param {TimesheetData} d @param {string} x the day @param {string} [now] @returns {DayKind} */
export const dayKind = (d, x, now = today()) => {
  const entries = d.entries?.[x] ?? [], v = d.declared?.[x] ?? 0;
  if (!d.status?.[x.slice(0, 7)]) return "future"; // a neighbour month Atiméüs has no timesheet for yet
  if (!d.openDays.includes(x)) return "holiday";
  if (entries.some((e) => isLeave(e.label))) return "leave";
  if (v >= 0.999) return entries.some((e) => e.comment) ? "commented" : "uncommented";
  if (v > 0) return "partial";
  if (x < now && !d.locked?.includes(x)) return "late";
  if (x === now) return "today";
  return "future";
};
/** @param {TimesheetData} d @param {string} x @param {DayKind} kind @returns {string} */
export const dayLabel = (d, x, kind) => {
  if (kind === "partial") return tr("day.partOf", { n: fmt(d.declared[x]) });
  if (kind === "today") return askToday() ? tr("day.todayToEnter") : tr("day.todayToEnterAfter", { time: hhmm(CONFIG.askToday) });
  return tr(`day.${kind}`).toLowerCase();
};
