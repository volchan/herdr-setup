// Where the day's events come from (the macOS Calendar, iCal addresses, Outlook on Windows) and the
// calendar setup, kept in data/calendar-day.json: iCal addresses are secrets, so never in the mod folder
// (tracked, exported, and a write there reloads the mod).
import { exec, hc, appHome, readTextFile, writeTextFile, window, settings, spaces } from "herdr";
import { readIcs } from "./ical.js";
import { t } from "./i18n.js";
import { openLink } from "./open-url.js";

const MIN = 60000;
export const KINDS = () => [["10", t("kinds.10")], ["1", t("kinds.1")], ["now", t("kinds.now")], ["overlap", t("kinds.overlap"), t("kinds.overlapSub")]];
export const typeName = (type) => ({ macos: t("types.macos"), ical: t("types.ical"), outlook: t("types.outlook") })[type];
export const platform = () => window()?.platform ?? "macos";
const configPath = () => `${appHome()}/data/calendar-day.json`;

function normalize(c) {
  const alerts = { enabled: true, sound: true, ...c?.alerts };
  alerts.kinds = Object.fromEntries(KINDS().map(([k]) => [k, c?.alerts?.kinds?.[k] !== false]));
  const hours = workHours(c?.hours?.start, c?.hours?.end) ? c.hours : { ...WORK_DAY };
  return { sources: c?.sources ?? [], hidden: c?.hidden ?? [], alerts, hours };
}

// The work day, "HH:MM" each way: the frieze spans it, and past its end the bar says the day is over.
export const WORK_DAY = { start: "09:00", end: "18:00" };
// "9", "9:30", "09h30", "18h" → minutes since midnight; null when it isn't a time of day.
export function minutesOf(text) {
  const m = /^(\d{1,2})(?:\s*[:hH.]\s*(\d{2})?)?$/.exec(String(text ?? "").trim());
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2] ?? 0);
  return Number(m[2] ?? 0) < 60 && v <= 24 * 60 ? v : null;
}
// Both ends as minutes, or null when either is unreadable or the end isn't after the start.
export function workHours(start, end) {
  const s = minutesOf(start), e = minutesOf(end);
  return s !== null && e !== null && e > s ? { start: s, end: e } : null;
}

// What writeTextFile compares against: the file as last read or written.
let snapshot = null;

// null: nothing set up yet.
export async function readConfig() {
  const raw = await readTextFile(configPath()).catch(() => null);
  snapshot = raw;
  try { return raw ? normalize(JSON.parse(raw)) : null; } catch { return null; }
}

export async function writeConfig(cfg) {
  const text = `${JSON.stringify(cfg, null, 2)}\n`;
  try { await writeTextFile(configPath(), text, snapshot); }
  catch { snapshot = await readTextFile(configPath()).catch(() => null); await writeTextFile(configPath(), text, snapshot); }
  snapshot = text;
  // The iCal addresses are secrets: the file for its owner only (Windows: the profile folder is already private).
  if (platform() !== "windows") await exec("chmod", ["600", configPath()]).catch(() => {});
}

// The first setup: the macOS Calendar where there is one, keeping the calendars the old
// mods/calendar-day/config.json listed. `migrated`: there was such a list, so nothing to ask.
export async function firstConfig(cx) {
  const cfg = normalize({ sources: platform() === "macos" ? [{ id: "macos", type: "macos", enabled: true }] : [] });
  let legacy = null;
  try { legacy = JSON.parse(await readTextFile(`${appHome()}/mods/calendar-day/config.json`) ?? "null")?.calendars; } catch {}
  if (!legacy?.length || platform() !== "macos") return { cfg, migrated: false };
  const { calendars = [] } = await readSource(cfg.sources[0], cx).catch(() => ({}));
  cfg.hidden = calendars.filter((c) => !legacy.includes(c)).map((c) => `macos|${c}`);
  return { cfg, migrated: true };
}

// Shared by every copy (the island and the side block both poll): one read per source at a time.
const cache = new Map();
function cached(key, ms, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}

const within = (cx, ms, p) => Promise.race([p, new Promise((_ok, no) => cx.timer.after(ms, () => no(new Error(t("err.noAnswer")))))]);
const today = () => new Date().toDateString();

async function readMac() {
  // through herdr-core: macOS grants Calendar access to it, not to the window app
  const raw = JSON.parse((await hc(["exec", `${appHome()}/data/calendar/today`])).stdout);
  if (raw.error) throw new Error(raw.error === "denied" ? t("err.denied") : raw.error);
  return { calendars: [...new Set((raw.calendars ?? []).map((c) => c.title))], events: raw.events ?? [], next: raw.next ?? null };
}

export const httpUrl = (url) => url.trim().replace(/^webcal:/i, "https:");
const host = (url) => /^[a-z]+:\/\/([^/?#:]+)/i.exec(url.trim())?.[1] ?? "";
export const masked = (url) => `${host(url) || t("err.address")}/…`;

async function download(url) {
  const u = httpUrl(url);
  if (!/^https?:\/\/[^/]+/i.test(u)) throw new Error(t("err.badScheme"));
  // A network error quotes the whole address (a secret): only its host is shown.
  let r, body;
  try { r = await fetch(u); body = r.ok ? await r.text() : null; }
  catch (e) { throw new Error(/byte limit/.test(String(e)) ? t("err.tooBig") : t("err.unreachable", { host: host(u) })); }
  if (!r.ok) throw new Error(r.status === 404 || r.status === 401 || r.status === 403 ? t("err.refused", { host: host(u), status: r.status }) : t("err.status", { host: host(u), status: r.status }));
  return body;
}

async function fromIcal(body, src, cx) {
  const r = await readIcs(body, new Date(), () => cx.sleep(0)), name = r.name || src.name || "iCal", tag = (e) => ({ ...e, calendar: name, attendees: [] });
  return { calendars: [name], events: r.events.map(tag), next: r.next && tag(r.next) };
}

// The setup's test: always a fresh download, which the polling then reuses.
export async function testIcal(src, cx) {
  const value = within(cx, 20000, download(src.url)).then((body) => fromIcal(body, src, cx));
  const r = await value;
  cache.set(`ical|${src.url}|${today()}`, { at: Date.now(), value });
  return r;
}

// Classic Outlook through COM, from Windows PowerShell. The new Outlook has no COM: it shows as missing.
// Sent as -EncodedCommand: no quoting to survive on the way.
const OUTLOOK = `$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (-not (Test-Path 'Registry::HKEY_CLASSES_ROOT\\Outlook.Application\\CLSID')) { '{"error":"missing"}'; exit }
try {
  $root = (New-Object -ComObject Outlook.Application).GetNamespace('MAPI').GetDefaultFolder(9)
  $folders = @($root) + @($root.Folders | ForEach-Object { $_ })
  $day = [datetime]::Today
  function Between($f, $from, $to) {
    $items = $f.Items; $items.Sort('[Start]'); $items.IncludeRecurrences = $true
    $items.Restrict("[Start] < '" + $to.ToString('g') + "' AND [End] > '" + $from.ToString('g') + "'")
  }
  function Ev($i, $cal) {
    $body = [string]$i.Body
    [ordered]@{ title = [string]$i.Subject; start = ([datetimeoffset]$i.Start).ToString('o'); end = ([datetimeoffset]$i.End).ToString('o'); allDay = [bool]$i.AllDayEvent
      calendar = $cal; location = [string]$i.Location; notes = $body.Substring(0, [Math]::Min(2000, $body.Length)); url = ''; organizer = [string]$i.Organizer }
  }
  $events = @(); $next = $null; $nextCal = $null
  foreach ($f in $folders) {
    foreach ($i in (Between $f $day $day.AddDays(1))) { $events += Ev $i $f.Name }
    foreach ($i in (Between $f $day.AddDays(1) $day.AddDays(15))) {
      if (-not $i.AllDayEvent -and $i.Start.DayOfWeek -ne 'Saturday' -and $i.Start.DayOfWeek -ne 'Sunday') {
        if (-not $next -or $i.Start -lt $next.Start) { $next = $i; $nextCal = $f.Name }
        break
      }
    }
  }
  @{ calendars = @($folders | ForEach-Object { $_.Name }); events = $events; next = $(if ($next) { Ev $next $nextCal } else { $null }) } | ConvertTo-Json -Depth 4 -Compress
} catch { '{"error":"com"}' }`;

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function utf16Base64(s) {
  const b = [];
  for (let i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 255, s.charCodeAt(i) >> 8);
  let out = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=");
  }
  return out;
}
export const outlookCommand = () => ["powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", utf16Base64(OUTLOOK)]];

export const outlookMissing = () => t("err.outlookMissing");
async function readOutlook() {
  const [cmd, args] = outlookCommand();
  const raw = JSON.parse((await exec(cmd, args, { timeout: 60000 })).stdout.trim() || "{}");
  if (raw.error) throw new Error(raw.error === "missing" ? outlookMissing() : t("err.outlookDown"));
  return { calendars: raw.calendars ?? [], events: raw.events ?? [], next: raw.next ?? null };
}

// Whether classic Outlook (the one with COM) is installed: a registry key, no Outlook start.
export async function outlookInstalled() {
  if (platform() !== "windows") return false;
  return (await exec("reg", ["query", "HKCR\\Outlook.Application\\CLSID"]).catch(() => ({ code: 1 }))).code === 0;
}

export function readSource(src, cx) {
  if (src.type === "macos") return within(cx, 30000, cached("macos", 20000, readMac));
  if (src.type === "outlook") return within(cx, 70000, cached("outlook", 2 * MIN, readOutlook));
  if (src.type === "ical") return within(cx, 25000, cached(`ical|${src.url}|${today()}`, 10 * MIN, () => download(src.url).then((body) => fromIcal(body, src, cx))));
  return Promise.reject(new Error(t("err.unknownSource")));
}

// Every enabled source, merged: hidden calendars left out, the same title at the same time kept once.
// `sources`: what each one gave, for the setup ({ calendars, count, error }).
export async function readAll(cfg, cx) {
  const hidden = new Set(cfg.hidden), on = cfg.sources.filter((s) => s.enabled);
  const results = await Promise.all(on.map((s) => readSource(s, cx).then((r) => ({ s, ...r }), (e) => ({ s, error: e?.message ?? String(e), calendars: [], events: [] }))));
  const shown = (s, e) => !hidden.has(`${s.id}|${e.calendar}`);
  const seen = new Set(), events = [];
  for (const { s, events: list } of results) for (const e of list) {
    const key = `${e.title}|${new Date(e.start).getTime()}`;
    if (!shown(s, e) || seen.has(key)) continue;
    seen.add(key);
    events.push({ ...e, source: s.id, title: e.title || t("untitled") });
  }
  events.sort((a, b) => new Date(a.start) - new Date(b.start));
  const next = results.filter((r) => r.next && shown(r.s, r.next)).map((r) => r.next).sort((a, b) => new Date(a.start) - new Date(b.start))[0] ?? null;
  const failed = results.filter((r) => r.error);
  return {
    events, next, none: !on.length,
    error: on.length && failed.length === on.length ? failed[0].error : null,
    sources: Object.fromEntries(results.map((r) => [r.s.id, { calendars: r.calendars, count: r.events.length, error: r.error ?? null }])),
  };
}

// Through the browser chosen for the active space's folder (Volchan's Herd › Browsers), else as before.
export function openUrl(url) {
  const s = spaces().find((x) => x.active);
  openLink(url, { kind: "all", folder: s?.folder || null, machine: s?.machine ?? null }, () => openDirect(url));
}

function openDirect(url) {
  const p = platform();
  // never cmd /c start: it reads & in a URL as a command separator
  const [cmd, args] = p === "windows" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : [p === "linux" ? "xdg-open" : "open", [url]];
  exec(cmd, args).catch(() => {});
}

const WEB = [[/(^|\.)google\.com$/i, "https://calendar.google.com/"], [/^outlook\.live\.com$/i, "https://outlook.live.com/calendar/"],
  [/^outlook\.office(365)?\.com$/i, "https://outlook.office.com/calendar/"], [/(^|\.)icloud\.com$/i, "https://www.icloud.com/calendar/"]];

// "Ouvrir le calendrier": the calendar app of an enabled source, else the web page of the first iCal one; null: no button.
export function calendarApp(cfg) {
  const on = (type) => cfg?.sources.some((s) => s.type === type && s.enabled);
  if (platform() === "macos" && on("macos")) return () => exec("open", ["-a", "Calendar"]).catch(() => {});
  if (platform() === "windows" && on("outlook")) return () => exec("powershell", ["-NoProfile", "-Command", "Start-Process outlook.exe -ArgumentList '/select','outlook:calendar'"]).catch(() => {});
  const web = (cfg?.sources ?? []).filter((s) => s.type === "ical" && s.enabled).map((s) => WEB.find(([re]) => re.test(host(httpUrl(s.url))))?.[1]).find(Boolean);
  return web ? () => openUrl(web) : null;
}

// A light sound ahead, a clearer one at the start, a low one for an overrun. Herdr's sound setting wins.
export function playAlert(kind, cfg) {
  if (settings()?.sounds?.enabled === false || cfg?.alerts?.sound === false) return;
  const tone = { 10: 0, 1: 1, now: 1, overlap: 2 }[kind] ?? 1, p = platform();
  if (p === "macos") return exec("afplay", [`/System/Library/Sounds/${["Tink", "Glass", "Basso"][tone]}.aiff`]).catch(() => {});
  if (p === "windows") return exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", `(New-Object Media.SoundPlayer 'C:\\Windows\\Media\\${["Windows Notify Calendar", "Windows Notify System Generic", "Windows Exclamation"][tone]}.wav').PlaySync()`]).catch(() => {});
  const name = ["message-new-instant", "complete", "dialog-warning"][tone];
  exec("canberra-gtk-play", ["-i", name]).catch(() => exec("paplay", [`/usr/share/sounds/freedesktop/stereo/${name}.oga`])).catch(() => {});
}
