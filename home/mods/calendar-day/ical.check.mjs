// Self-check of ical.js (parse, recurrences, time zones, the day's read): node mods/calendar-day/ical.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert, URL or Buffer types there)
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ical-check-"));
fs.writeFileSync(path.join(dir, "i18n.mjs"), "export const t = (key) => key;");
fs.writeFileSync(path.join(dir, "ical.mjs"), fs.readFileSync(new URL("./ical.js", import.meta.url), "utf8").replace('from "./i18n.js"', 'from "./i18n.mjs"'));
const { occurrences, readIcs } = await import(path.join(dir, "ical.mjs"));

const MIN = 60000;
const cal = (...lines) => ["BEGIN:VCALENDAR", ...lines, "END:VCALENDAR"].join("\r\n");
const ev = (...lines) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"];
const read = async (body, from, to) => (await occurrences(body, from, to)).events;
const starts = (events) => events.map((e) => new Date(e.start).toISOString());

// One event: CRLF lines, a folded line, escapes, the calendar's name.
let r = await occurrences(cal("X-WR-CALNAME:Work", ...ev("UID:a", "DTSTART:20260105T090000Z", "DTEND:20260105T093000Z", "SUMMARY:Stand\\, up", "  meeting", "LOCATION:Room\\n2")),
  Date.UTC(2026, 0, 5), Date.UTC(2026, 0, 6));
assert.equal(r.name, "Work");
assert.deepEqual(r.events, [{ title: "Stand, up meeting", allDay: false, location: "Room\n2", notes: "", url: "", start: Date.UTC(2026, 0, 5, 9), end: Date.UTC(2026, 0, 5, 9, 30) }]);
assert.equal((await read(cal(...ev("DTSTART:20260105T090000Z", "STATUS:CANCELLED")), Date.UTC(2026, 0, 5), Date.UTC(2026, 0, 6))).length, 0, "a cancelled event is left out");

// Weekly on two days with COUNT, an EXDATE and a moved occurrence (RECURRENCE-ID).
const weekly = cal(...ev("UID:w", "DTSTART:20260105T100000Z", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5", "EXDATE:20260107T100000Z"),
  ...ev("UID:w", "RECURRENCE-ID:20260112T100000Z", "DTSTART:20260112T140000Z", "DTEND:20260112T150000Z", "SUMMARY:moved"));
let events = await read(weekly, Date.UTC(2026, 0, 1), Date.UTC(2026, 1, 1));
assert.deepEqual(starts(events), ["2026-01-05T10:00:00.000Z", "2026-01-12T14:00:00.000Z", "2026-01-14T10:00:00.000Z", "2026-01-19T10:00:00.000Z"]);
assert.equal(events[1].title, "moved");
assert.equal(events[0].end - events[0].start, 60 * MIN);

// Monthly on the last Friday, up to UNTIL.
events = await read(cal(...ev("DTSTART:20260130T080000Z", "RRULE:FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20260430T000000Z")), Date.UTC(2026, 0, 1), Date.UTC(2026, 6, 1));
assert.deepEqual(starts(events), ["2026-01-30T08:00:00.000Z", "2026-02-27T08:00:00.000Z", "2026-03-27T08:00:00.000Z", "2026-04-24T08:00:00.000Z"]);
// Monthly on the 31st skips the shorter months; every other day, INTERVAL=2.
events = await read(cal(...ev("DTSTART:20260131T080000Z", "RRULE:FREQ=MONTHLY;COUNT=3")), Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1));
assert.deepEqual(starts(events), ["2026-01-31T08:00:00.000Z", "2026-03-31T08:00:00.000Z", "2026-05-31T08:00:00.000Z"]);
events = await read(cal(...ev("DTSTART:20260101T080000Z", "RRULE:FREQ=DAILY;INTERVAL=2")), Date.UTC(2026, 0, 3), Date.UTC(2026, 0, 8));
assert.deepEqual(starts(events), ["2026-01-03T08:00:00.000Z", "2026-01-05T08:00:00.000Z", "2026-01-07T08:00:00.000Z"]);

// Yearly in two months listed out of order: the year's days still come in order (the walk stops past the window).
events = await read(cal(...ev("DTSTART:20250115T080000Z", "RRULE:FREQ=YEARLY;BYMONTH=12,1;BYMONTHDAY=15")), Date.UTC(2027, 0, 1), Date.UTC(2027, 0, 31));
assert.deepEqual(starts(events), ["2027-01-15T08:00:00.000Z"]);

// A TZID read with the feed's VTIMEZONE: winter, summer, and a weekly event across the March change.
const paris = ["BEGIN:VTIMEZONE", "TZID:Europe/Paris",
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "END:VTIMEZONE"];
events = await read(cal(...paris, ...ev("DTSTART;TZID=Europe/Paris:20260115T100000"), ...ev("DTSTART;TZID=\"Europe/Paris\":20260715T100000")), Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1));
assert.deepEqual(starts(events), ["2026-01-15T09:00:00.000Z", "2026-07-15T08:00:00.000Z"]);
events = await read(cal(...paris, ...ev("DTSTART;TZID=Europe/Paris:20260323T090000", "DURATION:PT30M", "RRULE:FREQ=WEEKLY;COUNT=2")), Date.UTC(2026, 2, 1), Date.UTC(2026, 4, 1));
assert.deepEqual(starts(events), ["2026-03-23T08:00:00.000Z", "2026-03-30T07:00:00.000Z"]);

// An all-day event spans whole local days, and counts on each of them.
events = await read(cal(...ev("DTSTART;VALUE=DATE:20260105", "DTEND;VALUE=DATE:20260107", "SUMMARY:Off")), new Date(2026, 0, 6).getTime(), new Date(2026, 0, 7).getTime());
assert.equal(events.length, 1);
assert.equal(events[0].allDay, true);
assert.equal(events[0].start, new Date(2026, 0, 5).getTime());
assert.equal(events[0].end, new Date(2026, 0, 7).getTime());

// The day's read (floating times are local): today's events, the next timed one on a working day.
const day = await readIcs(cal(...ev("DTSTART:20260109T100000", "DTEND:20260109T110000"), ...ev("DTSTART:20260110T100000", "SUMMARY:Saturday"),
  ...ev("DTSTART:20260112T090000", "SUMMARY:Monday")), new Date(2026, 0, 9, 8));
assert.deepEqual(day.events.map((e) => [e.title, e.start]), [["untitled", new Date(2026, 0, 9, 10).toISOString()]]);
assert.equal(day.next.title, "Monday");
assert.equal(day.next.start, new Date(2026, 0, 12, 9).toISOString());
await assert.rejects(readIcs("<html>", new Date()), /err\.notIcal/);

fs.rmSync(dir, { recursive: true, force: true });
console.log("ical check: ok");
