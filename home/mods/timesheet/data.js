// Data side of the timesheet mod: config, the devpod backend (temps.py), git commits of linked spaces, day states.
import { exec, props, shared, setShared, readTextFile, writeTextFile, appHome, spaces, panes } from "herdr";
import { t as tr, lang } from "./i18n.js";

// Flat UI Colors, US palette.
export const VIOLET = "#6c5ce7"; // "Exodus Fruit"
export const HOLIDAY = "#b2bec3"; // "Soothing Breeze"
export const TODAY = "#ffeaa7"; // "Sour Lemon"
export const LONG_MONTH = (ym) => LONG_MONTHS()[Number(ym.slice(5)) - 1];
export const shiftMonth = (ym, delta) => { const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1 + delta, 1); return isoLocal(d).slice(0, 7); };
// Comma-separated names; blanks until the strings are read.
const names = (key, n) => { const a = tr(key).split(","); return a.length === n ? a : Array(n).fill(""); };
export const MONTHS = () => names("date.monthsShort", 12);
const DAYS = () => names("date.daysShort", 7);
const LONG_DAYS = () => names("date.daysLong", 7);
const LONG_MONTHS = () => names("date.monthsLong", 12);
// The lock word of a month's Atiméüs status; undefined while the month is open.
export const lockOf = (status) => (["Complete", "Validate", "Validated", "Closed"].includes(status) ? tr(`lock.${status}`) : undefined);
export const QTYS = [0.25, 0.5, 0.75, 1];
export const QTY_LABELS = () => ({ 0.25: "¼", 0.5: "½", 0.75: "¾", 1: tr("unit.days", { n: 1 }) });

export const round = (n) => Math.round(n * 100) / 100;
export const fmt = (n) => (lang() === "fr" ? String(round(n)).replace(".", ",") : String(round(n)));
const noon = (iso) => new Date(iso + "T12:00:00");
export const isoLocal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const today = () => isoLocal(new Date());
export const dayName = (iso) => `${DAYS()[noon(iso).getDay()]} ${noon(iso).getDate()}`;
export const longDay = (iso) => {
  const d = noon(iso), s = tr("date.longDay", { weekday: LONG_DAYS()[d.getDay()], day: d.getDate(), month: LONG_MONTHS()[d.getMonth()] });
  return s && s[0].toUpperCase() + s.slice(1);
};
export const isoWeek = (iso) => {
  const d = noon(iso);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const jan4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
};
export const isLeave = (label) => /cong[ée]/i.test(label ?? "");

// The islands' fill at the opacity set in shared "islands.opacity", like the other right-hand panels.
export const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

// ── config.json (edited from the settings dialog) ──────────────────────────────────────
// refresh / askToday: "HH:MM"; remind: notify after the daily update; links: { taskId: { space, name, folder, machine } };
// modes: { taskId: "auto" | "manual" } (manual: no commit reading, no generated comment).
const DEFAULTS = { refresh: "17:15", askToday: "17:15", remind: true, links: {}, modes: {} };
const CONFIG_PATH = () => `${appHome()}/mods/timesheet/config.json`;
export const CONFIG = { ...DEFAULTS };
export const setConfigLocal = (next) => {
  for (const k of Object.keys(CONFIG)) delete CONFIG[k];
  Object.assign(CONFIG, DEFAULTS, next);
};
export const loadConfig = async () => {
  try { setConfigLocal(JSON.parse(await readTextFile(CONFIG_PATH()))); } catch { setConfigLocal({}); }
};
// One write at a time: quick ± clicks would otherwise race on the compare-and-swap and drop a value.
let saving = Promise.resolve();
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
const at = (t) => { const [h, m] = String(t).split(":").map(Number), e = new Date(); e.setHours(h || 0, m || 0, 0, 0); return e.getTime(); };
export const hhmm = (v) => (lang() === "fr" ? String(v).replace(":", "h") : String(v));
export const shiftTime = (v, minutes) => {
  const [h, m] = String(v).split(":").map(Number), n = Math.min(23 * 60 + 45, Math.max(0, (h || 0) * 60 + (m || 0) + minutes));
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
};
export const parseTime = (text) => {
  const m = String(text).trim().match(/^(\d{1,2})\s*[:hH]?\s*(\d{2})$/);
  return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};
export const evening = () => (Date.now() >= at(CONFIG.refresh) ? at(CONFIG.refresh) : 0);
const askToday = () => Date.now() >= at(CONFIG.askToday);

// ── backend: temps.py on the machine where claude has the Atiméüs connector signed in ─────────
// Where the Atimeus connector runs: the layout block's props.machine, else config.json's "machine",
// a Herdr machine name; null or absent means this computer.
export const machineOf = () => (props()?.machine !== undefined ? props().machine : CONFIG.machine ?? null);
const DEVPOD = "/Applications/DevPod.app/Contents/MacOS/devpod-cli";
// The devpod's state, asked at most once a minute (each ask starts devpod-cli).
let devpodSeen = { m: null, at: 0, state: "" };
export const devpodUp = async () => {
  const m = machineOf();
  if (!m) return;
  if (devpodSeen.m !== m || Date.now() - devpodSeen.at > 60000) {
    let state = "";
    try { state = JSON.parse((await exec(DEVPOD, ["status", m, "--output", "json"], { timeout: 30000 })).stdout).state ?? ""; } catch {}
    devpodSeen = { m, at: Date.now(), state };
  }
  if (devpodSeen.state && devpodSeen.state !== "Running") throw new Error(tr("err.devpodStopped", { machine: m }));
};
export const sh = async (script, args = [], timeout = 120000) => {
  await devpodUp();
  return exec("bash", ["-lc", script, "_", ...args], { on: machineOf(), timeout });
};
// A stopped devpod is told by its last asked state, not by the error's words (they follow the language).
export const stopped = () => devpodSeen.m === machineOf() && Boolean(devpodSeen.state) && devpodSeen.state !== "Running";
// A remote space or devcontainer still connecting (or a stopped devpod): wait and retry, it's not an error.
export const offline = (error) => stopped() || /unreachable|cannot reach|timed out|connection refused/i.test(String(error));
// temps.py prints its result on stdout, or exits with {"error": ...} on stderr.
const lastJson = (text) => { try { return JSON.parse(String(text).trim().split("\n").pop()); } catch { return null; } };
// Windows: python3 is the Microsoft Store shortcut that only opens the Store; the real one is python.
export const runPy = (args, timeout = 900000) => sh('py=python3; "$py" -c "" 2>/dev/null || py=python; "$py" "$HOME/.local/state/herdr/temps.py" "$@" </dev/null', args, timeout)
  .then((r) => lastJson(r.stdout) ?? lastJson(r.stderr) ?? { error: (r.stderr || r.stdout || tr("error.pySilent")).trim().split("\n").pop() })
  .catch((e) => ({ error: String(e) }));
export const readCache = async (month) => JSON.parse((await sh('cat "$HOME/.local/state/herdr/atimeus-$1.json"', [month])).stdout);

// The data the panel last read: the editor and settings dialogs follow it through shared state.
export const dataOf = () => { const s = shared("timesheet.data"); return s?.entries ? s : props()?.data; };
// A day's save state: "saving", "saved", "unchanged" or { error }; statusText says it in the language.
export const setStatus = (day, st) => setShared("timesheet.status", { ...(shared("timesheet.status") ?? {}), [day]: st });
export const statusOf = (day) => (shared("timesheet.status") ?? {})[day];
export const statusText = (st) => (st?.error !== undefined ? tr("status.error", { error: st.error }) : st ? tr(`status.${st}`) : "");
export const dropStatus = (...values) =>
  setShared("timesheet.status", Object.fromEntries(Object.entries(shared("timesheet.status") ?? {}).filter(([, v]) => !values.includes(v))));

// ── projects ↔ spaces ──────────────────────────────────────────────────────────────────
export const linkOf = (taskId) => CONFIG.links?.[taskId] ?? null;
export const modeOf = (taskId) => CONFIG.modes?.[taskId] ?? "auto";
export const linkedTo = (spaceId, except) => Object.keys(CONFIG.links ?? {}).find((id) => id !== except && linkOf(id)?.space === spaceId);
export const unlinked = (d) => (d?.tasks ?? []).filter((x) => x.kind === "project" && modeOf(x.taskId) === "auto" && !linkOf(x.taskId));
// A space's repository: its folder, else one of its terminals' folder; the saved place when the space is gone.
export const placeOf = (sp) => {
  const tabs = new Set(sp.tabs.map((x) => x.id));
  return { folder: sp.folder || panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd || "", machine: sp.machine ?? null };
};
export const linkPlace = (l) => {
  const sp = spaces().find((x) => x.id === l.space);
  return sp ? { ...placeOf(sp), folder: placeOf(sp).folder || l.folder } : { folder: l.folder, machine: l.machine };
};

const GIT_LOG = 'cd "$1" 2>/dev/null && cd "$(git rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null || exit 0; ' +
  'git log --all --no-merges --author="$(git config user.name)" --since="$2T00:00" --until="$3T23:59" --source --date=short --pretty="%ad%x09%S%x09%s"';
// { day: ["TICKET subject"] }; the ticket comes from the subject, else the branch. Azure's merge commits are skipped.
const parseLog = (stdout) => {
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
const commitsOf = async (taskId, since, until) => {
  const l = modeOf(taskId) === "auto" ? linkOf(taskId) : null, { folder, machine } = l ? linkPlace(l) : {};
  if (!folder) return {};
  return parseLog((await exec("sh", ["-c", GIT_LOG, "_", folder, since, until], { on: machine, timeout: 30000 })).stdout);
};
export const commitsOn = async (taskId, day) => (await commitsOf(taskId, day, day))[day] ?? [];
// { taskId: { day: lines } } for every project in automatic entry, since `since`.
export const gatherCommits = async (since) => {
  const out = {};
  for (const taskId of Object.keys(CONFIG.links ?? {})) {
    try { out[taskId] = await commitsOf(taskId, since, today()); } catch {}
  }
  return out;
};
// A day shared between projects by their commit counts, in quarter days.
export const split = (counts) => {
  const sum = counts.reduce((a, b) => a + b, 0), q = counts.map((n) => Math.max(1, Math.round((4 * n) / sum)));
  while (q.reduce((a, b) => a + b, 0) > 4) q[q.indexOf(Math.max(...q))]--;
  while (q.reduce((a, b) => a + b, 0) < 4) q[counts.indexOf(Math.max(...counts))]++;
  return q.map((x) => x / 4);
};
export const rowsKey = (rows) => JSON.stringify(rows.map((r) => [r.taskId, round(r.qty), (r.comment ?? "").trim()]).sort());

// ── days ───────────────────────────────────────────────────────────────────────────────
export const todoDays = (d, now = today()) => {
  const locked = new Set(d.locked ?? []);
  return d.openDays.filter((x) => (x < now || (x === now && askToday())) && (d.declared[x] ?? 0) < 0.999 && !locked.has(x));
};
// The one look of a day, shared by the panel squares, the editor's week strip and the legend.
export const STYLES = (t) => {
  const look = { commented: [t.done, "80"], uncommented: [t.ansi2, "80"], partial: [t.working, "40"], late: [t.blocked, "40"], leave: [VIOLET, "80"], holiday: [HOLIDAY, "40"] };
  const out = { today: { bg: t.surface, line: TODAY, fg: t.dim }, future: { bg: t.surface, line: t.border, fg: t.dim } };
  for (const [k, [c, alpha]] of Object.entries(look)) out[k] = { bg: c + alpha, line: c, fg: k === "holiday" ? t.dim : t.foreground };
  for (const k of Object.keys(out)) out[k].label = tr(`day.${k}`);
  return out;
};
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
export const dayLabel = (d, x, kind) => {
  if (kind === "partial") return tr("day.partOf", { n: fmt(d.declared[x]) });
  if (kind === "today") return askToday() ? tr("day.todayToEnter") : tr("day.todayToEnterAfter", { time: hhmm(CONFIG.askToday) });
  return tr(`day.${kind}`).toLowerCase();
};
