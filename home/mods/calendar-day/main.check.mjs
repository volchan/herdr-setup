// Self-check of main.js's day maths (focus, frieze range, meeting links): node mods/calendar-day/main.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert, URL or Buffer types there)
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const pick = (re) => re.exec(src)[0];
const parts = [
  /const MEETING = .*;/, /const firstLink = .*;/, /const timed = .*;/, /const hours = .*;/, /function dayHours[\s\S]*?\n}\n/, /function focus[\s\S]*?\n}\n/,
  /function range[\s\S]*?\n}\n/, /const place = .*;/, /const summaryState = .*;/,
].map(pick).join("\n");
const { firstLink, focus, range, place, summaryState } = new Function("t", `${parts}; return { firstLink, focus, range, place, summaryState };`)((key) => key);

// The summary's state for Volchan's Herd: no source, macOS access refused, else ok (another error opens nothing).
assert.equal(summaryState({ sources: [] }, { error: null }), "none");
assert.equal(summaryState({ sources: [{ id: "macos" }] }, { error: "err.denied" }), "denied");
assert.equal(summaryState({ sources: [{ id: "macos" }] }, { error: null }), "ok");
assert.equal(summaryState({ sources: [{ id: "ical-1" }] }, { error: "offline" }), "ok");

const at = (h, m = 0, d = 23) => new Date(2026, 11, d, h, m);
const e = (title, from, to, extra = {}) => ({ title, start: from.toISOString(), end: to.toISOString(), allDay: false, url: "", location: "", notes: "", ...extra });
const day = [e("Off", at(0), at(0, 0, 24), { allDay: true }), e("Standup", at(9), at(9, 15)), e("Review", at(14), at(15))];

// Under way: the time left; between two: the time to the next; after the last: nothing.
assert.deepEqual(focus(day, at(9, 5)), { e: day[1], word: "focus.left", ms: 10 * 60000, live: true });
assert.deepEqual(focus(day, at(10)), { e: day[2], word: "focus.in", ms: 4 * 3600000, live: false });
assert.equal(focus(day, at(16)), null);

// The frieze spans the work day, wider for an early or late event; all-day events don't count.
assert.deepEqual(range(day, { start: 540, end: 1080 }, at(12)), { from: 9, to: 18 });
assert.deepEqual(range([...day, e("Early", at(7, 30), at(8))], { start: 540, end: 1080 }, at(12)), { from: 7, to: 18 });
assert.deepEqual(range([e("Night", at(22), at(6, 0, 24))], { start: 540, end: 1080 }, at(12)), { from: 9, to: 24 });

// A meeting link wherever the invitation put it, else the event's own web address.
assert.equal(firstLink(e("x", at(9), at(10), { notes: "Join: https://meet.google.com/abc-defg-hij)" })), "https://meet.google.com/abc-defg-hij");
assert.equal(firstLink(e("x", at(9), at(10), { location: "https://acme.zoom.us/j/123?pwd=x" })), "https://acme.zoom.us/j/123?pwd=x");
assert.equal(firstLink(e("x", at(9), at(10), { url: "https://example.com/event" })), "https://example.com/event");
assert.equal(firstLink(e("x", at(9), at(10), { url: "message://abc" })), null);
assert.equal(place(e("x", at(9), at(10), { location: "Room 2\nFloor 3" })), "Room 2");
assert.equal(place(e("x", at(9), at(10), { location: "https://example.com" })), "");

console.log("main check: ok");
