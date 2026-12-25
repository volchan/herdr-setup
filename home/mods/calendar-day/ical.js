// An iCalendar (RFC 5545) feed read down to today's events and the next working-day one.
// No Intl in the mod runtime: a TZID is converted with the feed's own VTIMEZONE, else read as local time.
import { t } from "./i18n.js";

/** @typedef {{ name: string, params: Record<string, string>, value: string }} Prop A content line, unfolded. */
/** @typedef {{ type: string, props: Prop[], children: Comp[] }} Comp A component (VCALENDAR, VEVENT, VTIMEZONE…). */
/** @typedef {{ wall: number, kind: "date" | "utc" | "tz" | "float", tzid?: string }} DateValue */
/**
 * An RRULE; the other parts (WKST…) are kept as their text.
 * @typedef {{ FREQ: string | null, INTERVAL: number, COUNT?: number, BYDAY?: { n: number, wd: number }[], BYMONTHDAY?: number[],
 *   BYMONTH?: number[], BYSETPOS?: number[], UNTIL?: DateValue | null, WKST?: string, [part: string]: unknown }} Rule
 */
/** @typedef {{ offset: number, start: number, rule: Rule | undefined }} Observance */
/** @typedef {{ title: string, start: number, end: number, allDay: boolean, location: string, notes: string, url: string }} Occurrence */
/** @typedef {Omit<Occurrence, "start" | "end"> & { start: string, end: string }} IcsEvent An occurrence with ISO times. */
/** @typedef {() => Promise<void>} Rest */

const DAY = 86400000, HOUR = 3600000;
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const CAP = 20000;
// Herdr stops a script that runs ~0.5 s without a break: a long feed hands control back every 100 ms.
/** @param {() => Promise<unknown>} pause @returns {Rest} */
const breather = (pause) => { let last = Date.now(); return async () => { if (Date.now() - last > 100) { await pause(); last = Date.now(); } }; };

/** @param {string} v */
const unescape = (v) => v.replace(/\\([\\;,nN])/g, (_m, c) => (c === "n" || c === "N" ? "\n" : c));
/** @param {number} day a day number (days since 1970-01-01) @returns {number} 0 = Sunday */
const weekday = (day) => (((day + 4) % 7) + 7) % 7;
/** @param {number} y @param {number} m 0-based */
const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
/** @param {number} y @param {number} m 0-based @param {number} d */
const dayOf = (y, m, d) => Math.floor(Date.UTC(y, m, d) / DAY);

// "NAME;P=v;Q="a:b":value" → { name, params, value }: the value starts at the first colon outside quotes.
/** @param {string} line @returns {Prop} */
function property(line) {
  let quoted = false, i = 0;
  for (; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ":" && !quoted) break;
  }
  const [name, ...rest] = line.slice(0, i).split(";");
  /** @type {Record<string, string>} */
  const params = {};
  for (const p of rest) { const at = p.indexOf("="); if (at > 0) params[p.slice(0, at).toUpperCase()] = p.slice(at + 1).replace(/^"|"$/g, ""); }
  return { name: name.toUpperCase(), params, value: line.slice(i + 1) };
}

// Components as nested { type, props: [property], children }.
// Walked line by line (a whole-text regex on a multi-MB feed outlasts Herdr's budget); folded lines are joined.
/** @param {string} text @param {Rest} rest @returns {Promise<Comp>} */
async function components(text, rest) {
  /** @type {Comp} */
  const root = { type: "ROOT", props: [], children: [] }, stack = [root];
  /** @param {string} line */
  const add = (line) => {
    const p = property(line), top = stack[stack.length - 1];
    if (p.name === "BEGIN") { const c = /** @type {Comp} */ ({ type: p.value.toUpperCase(), props: [], children: [] }); top.children.push(c); stack.push(c); }
    else if (p.name === "END") { if (stack.length > 1) stack.pop(); }
    else top.props.push(p);
  };
  let at = 0, n = 0, line = "";
  while (at < text.length) {
    let end = text.indexOf("\n", at);
    if (end < 0) end = text.length;
    const raw = text.slice(at, text[end - 1] === "\r" ? end - 1 : end);
    at = end + 1;
    if ((++n & 511) === 0) await rest();
    if (raw[0] === " " || raw[0] === "\t") { line += raw.slice(1); continue; }
    if (line) add(line);
    line = raw;
  }
  if (line) add(line);
  return root;
}

/** @param {Comp} c @param {string} name @returns {Prop | undefined} */
const prop = (c, name) => c.props.find((p) => p.name === name);
/** @param {Comp} c @param {string} name @returns {string} */
const text = (c, name) => { const p = prop(c, name); return p ? unescape(p.value) : ""; };

// A date or date-time as wall-clock ms (its fields read as UTC) and how to place it in time.
/** @param {Pick<Prop, "value" | "params">} p @returns {DateValue | null} */
function dateValue(p) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(p.value.trim());
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  if (!m[4]) return { wall, kind: "date" };
  if (m[7]) return { wall, kind: "utc" };
  return p.params.TZID ? { wall, kind: "tz", tzid: p.params.TZID } : { wall, kind: "float" };
}

/** @param {string} value @returns {Rule} */
function rule(value) {
  /** @type {Rule} */
  const r = { FREQ: null, INTERVAL: 1 };
  for (const part of value.split(";")) {
    const [k, v] = part.split("=");
    if (!v) continue;
    if (k === "INTERVAL" || k === "COUNT") r[k] = Math.max(1, +v || 1);
    else if (k === "BYDAY") r.BYDAY = v.split(",").map((d) => { const x = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(d.trim()); return x && { n: +(x[1] ?? 0), wd: WD[/** @type {keyof typeof WD} */ (x[2])] }; }).filter(Boolean);
    else if (k === "BYMONTHDAY" || k === "BYMONTH" || k === "BYSETPOS") r[k] = v.split(",").map(Number).filter((n) => n);
    else if (k === "UNTIL") r.UNTIL = dateValue({ value: v, params: {} });
    else r[k] = v;
  }
  return r;
}

// The days of month m (0-based) of year y a MONTHLY or YEARLY rule picks, as day numbers.
/** @param {number} y @param {number} m @param {Rule} r @param {number} startDate DTSTART's day of month @returns {number[]} */
function monthDays(y, m, r, startDate) {
  const n = daysIn(y, m), first = dayOf(y, m, 1);
  let list = r.BYMONTHDAY ? r.BYMONTHDAY.map((v) => (v > 0 ? v : n + 1 + v)).filter((v) => v >= 1 && v <= n) : null;
  if (r.BYDAY) {
    /** @type {Set<number>} */
    const picked = new Set();
    for (const { n: nth, wd } of r.BYDAY) {
      /** @type {number[]} */
      const all = [];
      for (let d = 1; d <= n; d++) if (weekday(first + d - 1) === wd) all.push(d);
      if (!nth) all.forEach((d) => picked.add(d));
      else { const d = nth > 0 ? all[nth - 1] : all[all.length + nth]; if (d) picked.add(d); }
    }
    list = list ? list.filter((d) => picked.has(d)) : [...picked];
  }
  list ??= startDate <= n ? [startDate] : [];
  return [...new Set(list)].sort((a, b) => a - b).map((d) => first + d - 1);
}

// Every wall-clock start the rule gives from DTSTART on, in order (the caller stops it).
/** @param {number} start DTSTART, wall-clock ms @param {Rule} r @returns {Generator<number, void, unknown>} */
function* walls(start, r) {
  const s = new Date(start), sy = s.getUTCFullYear(), sm = s.getUTCMonth(), sd = s.getUTCDate();
  const startDay = Math.floor(start / DAY), tod = start - startDay * DAY, step = r.INTERVAL;
  const wkst = WD[/** @type {keyof typeof WD} */ (r.WKST)] ?? 1, wds = r.BYDAY ? new Set(r.BYDAY.map((b) => b.wd)) : null;
  /** @param {number} d */
  const keep = (d) => {
    const dt = new Date(d * DAY);
    return (!r.BYMONTH || r.BYMONTH.includes(dt.getUTCMonth() + 1)) && (!r.BYMONTHDAY || r.BYMONTHDAY.includes(dt.getUTCDate()) || r.BYMONTHDAY.includes(dt.getUTCDate() - daysIn(dt.getUTCFullYear(), dt.getUTCMonth()) - 1));
  };
  for (let k = 0; k < CAP; k++) {
    /** @type {number[]} */
    let days;
    if (r.FREQ === "DAILY") days = [startDay + k * step].filter((d) => (!wds || wds.has(weekday(d))) && keep(d));
    else if (r.FREQ === "WEEKLY") {
      const from = startDay - ((weekday(startDay) - wkst + 7) % 7) + k * 7 * step;
      days = [0, 1, 2, 3, 4, 5, 6].map((i) => from + i).filter((d) => (wds ? wds.has(weekday(d)) : weekday(d) === weekday(startDay)) && (!r.BYMONTH || keep(d)));
    } else if (r.FREQ === "MONTHLY") {
      const total = sm + k * step, y = sy + Math.floor(total / 12), m = total % 12;
      days = !r.BYMONTH || r.BYMONTH.includes(m + 1) ? monthDays(y, m, r, sd) : [];
    } else if (r.FREQ === "YEARLY") {
      // ponytail: BYDAY/BYMONTHDAY apply within BYMONTH (or DTSTART's month); BYWEEKNO, BYYEARDAY and "20MO of the year" aren't read
      const y = sy + k * step;
      days = (r.BYMONTH ?? [sm + 1]).flatMap((m) => monthDays(y, m - 1, r, sd)).sort((a, b) => a - b);
    } else return;
    if (r.BYSETPOS) days = r.BYSETPOS.map((p) => (p > 0 ? days[p - 1] : days[days.length + p])).filter((d) => d !== undefined).sort((a, b) => a - b);
    for (const d of days) { const w = d * DAY + tod; if (w >= start) yield w; }
  }
}

// VTIMEZONE → [{ offset, start, rule }]: the offset (ms) in force from each observance's onsets.
/** @param {string | undefined} v "+0100" @returns {number | null} */
const offsetMs = (v) => { const m = /^([+-])(\d\d)(\d\d)(\d\d)?$/.exec(v?.trim() ?? ""); return m ? (m[1] === "-" ? -1 : 1) * ((+m[2] * 60 + +m[3]) * 60 + +(m[4] ?? 0)) * 1000 : null; };
/** @param {Comp} cal @returns {Map<string, Observance[]>} */
function zones(cal) {
  const map = new Map();
  for (const tz of cal.children.filter((c) => c.type === "VTIMEZONE")) {
    const id = text(tz, "TZID"), obs = [];
    for (const o of tz.children) {
      const start = prop(o, "DTSTART") && dateValue(prop(o, "DTSTART")), offset = offsetMs(prop(o, "TZOFFSETTO")?.value);
      if (start && offset !== null) obs.push({ offset, start: start.wall, rule: prop(o, "RRULE") && rule(prop(o, "RRULE").value) });
    }
    if (obs.length) map.set(id, obs);
  }
  return map;
}

// The offset of the latest onset at or before wall: a yearly rule is checked in that year and the one before.
/** @param {Observance[]} obs @param {number} wall @returns {number | null} */
function offsetAt(obs, wall) {
  let best = null, bestAt = -Infinity;
  const y = new Date(wall).getUTCFullYear();
  for (const o of obs) {
    const onsets = [o.start];
    if (o.rule?.FREQ === "YEARLY") for (const yy of [y - 1, y]) {
      const s = new Date(o.start), tod = o.start - Math.floor(o.start / DAY) * DAY;
      for (const m of o.rule.BYMONTH ?? [s.getUTCMonth() + 1]) for (const d of monthDays(yy, m - 1, o.rule, s.getUTCDate())) {
        const at = d * DAY + tod;
        if (at >= o.start && (!o.rule.UNTIL || at <= o.rule.UNTIL.wall + o.offset + DAY)) onsets.push(at);
      }
    }
    for (const at of onsets) if (at <= wall && at > bestAt) { bestAt = at; best = o.offset; }
  }
  return best;
}

/** @param {number} wall @returns {number} */
const local = (wall) => { const d = new Date(wall); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()).getTime(); };

/** @param {DateValue} v how to place it @param {number} wall @param {Map<string, Observance[]>} tzs @returns {number} */
function instant(v, wall, tzs) {
  if (v.kind === "utc") return wall;
  // ponytail: a TZID without its VTIMEZONE reads as local time; add a zone table if feeds from other zones lack it
  if (v.kind === "tz" && tzs.has(v.tzid)) { const off = offsetAt(tzs.get(v.tzid), wall); if (off !== null) return wall - off; }
  return local(wall);
}

/** @param {string | undefined} v "PT1H30M" @returns {number | null} ms */
function duration(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v?.trim() ?? "");
  if (!m) return null;
  return (m[1] === "-" ? -1 : 1) * ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * DAY + +(m[4] ?? 0) * HOUR + +(m[5] ?? 0) * 60000 + +(m[6] ?? 0) * 1000);
}

// Every occurrence overlapping [from, to) (ms), as { title, start, end (ms), allDay, location, notes, url }.
/**
 * @param {string} body @param {number} from @param {number} to @param {Rest} [rest]
 * @returns {Promise<{ name: string, events: Occurrence[] }>}
 */
export async function occurrences(body, from, to, rest = async () => {}) {
  const root = await components(body, rest), cal = root.children.find((c) => c.type === "VCALENDAR") ?? root, tzs = zones(cal);
  const events = cal.children.filter((c) => c.type === "VEVENT");
  /** @param {Pick<Prop, "value" | "params"> | undefined} p */
  const at = (p) => { const v = p && dateValue(p); return v && instant(v, v.wall, tzs); };
  // RECURRENCE-ID copies replace the occurrence they name; they are events of their own.
  /** @type {Map<string, Set<number>>} */
  const moved = new Map();
  for (const e of events) {
    const rid = prop(e, "RECURRENCE-ID");
    if (rid) { const uid = text(e, "UID"); if (!moved.has(uid)) moved.set(uid, new Set()); moved.get(uid).add(at(rid)); }
  }
  /** @type {Occurrence[]} */
  const out = [];
  for (const e of events) {
    await rest();
    const sp = prop(e, "DTSTART"), sv = sp && dateValue(sp);
    if (!sv || text(e, "STATUS").toUpperCase() === "CANCELLED") continue;
    const allDay = sv.kind === "date", start = instant(sv, sv.wall, tzs);
    const ep = prop(e, "DTEND"), ev = ep && dateValue(ep), dur = duration(prop(e, "DURATION")?.value);
    // An all-day event spans whole local days; a timed one a fixed length.
    const days = allDay ? Math.max(1, Math.round(((ev ? ev.wall : sv.wall + (dur ?? DAY)) - sv.wall) / DAY)) : 0;
    const length = allDay ? 0 : Math.max(0, ev ? instant(ev, ev.wall, tzs) - start : dur ?? 0);
    const base = { title: text(e, "SUMMARY"), allDay, location: text(e, "LOCATION"), notes: text(e, "DESCRIPTION"), url: text(e, "URL") };
    /** @param {number} wall */
    const push = (wall) => {
      const s = instant(sv, wall, tzs), end = allDay ? instant(sv, wall + days * DAY, tzs) : s + length;
      if (s < to && (end > from || (end === s && s >= from))) out.push({ ...base, start: s, end });
    };
    const rr = !prop(e, "RECURRENCE-ID") && prop(e, "RRULE");
    if (!rr) { push(sv.wall); continue; }
    const r = rule(rr.value);
    const skip = new Set(moved.get(text(e, "UID")) ?? []);
    for (const p of e.props.filter((x) => x.name === "EXDATE")) for (const v of p.value.split(",")) { const x = at({ ...p, value: v }); if (x !== null) skip.add(x); }
    const span = (allDay ? days * DAY : length) + 2 * DAY, lo = from - span, hi = to + 2 * DAY;
    // UNTIL as a wall-clock bound in the event's zone (exact but at a DST change).
    const until = r.UNTIL && (r.UNTIL.kind === "utc" ? r.UNTIL.wall + (sv.wall - start) : r.UNTIL.kind === "date" ? r.UNTIL.wall + DAY - 1 : r.UNTIL.wall);
    let n = 0;
    for (const wall of walls(sv.wall, r)) {
      if ((r.COUNT && ++n > r.COUNT) || (until !== undefined && until !== null && wall > until) || wall > hi) break;
      if (wall < lo) continue;
      if (!skip.has(instant(sv, wall, tzs))) push(wall);
    }
  }
  return { name: text(cal, "X-WR-CALNAME"), events: out.sort((a, b) => a.start - b.start) };
}

// Today's events and the first timed one of a later working day within two weeks, as the macOS helper gives them.
/**
 * @param {string} body @param {Date} [now] @param {() => Promise<unknown>} [pause]
 * @returns {Promise<{ name: string, events: IcsEvent[], next: IcsEvent | null }>}
 */
export async function readIcs(body, now = new Date(), pause = () => Promise.resolve()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const horizon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 15).getTime();
  if (!/BEGIN:VCALENDAR/i.test(body)) throw new Error(t("err.notIcal"));
  const { name, events } = await occurrences(body, today, horizon, breather(pause));
  /** @param {Occurrence} e @returns {IcsEvent} */
  const iso = (e) => ({ ...e, title: e.title || t("untitled"), start: new Date(e.start).toISOString(), end: new Date(e.end).toISOString() });
  const next = events.find((e) => !e.allDay && e.start >= tomorrow && ![0, 6].includes(new Date(e.start).getDay()));
  return { name, events: events.filter((e) => e.start < tomorrow).map(iso), next: next ? iso(next) : null };
}
