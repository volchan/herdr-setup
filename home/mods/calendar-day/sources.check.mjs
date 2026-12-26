// Self-check of sources.js's pure parts (work hours, addresses, the setup's defaults, Outlook's command): node mods/calendar-day/sources.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert, URL or Buffer types there)
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./sources.js", import.meta.url), "utf8");
const pick = (re) => re.exec(src)[0];
const parts = [
  /export const KINDS = .*;/, /export const WORK_DAY = .*;/, /export function minutesOf[\s\S]*?\n}\n/, /export function workHours[\s\S]*?\n}\n/,
  /function normalize[\s\S]*?\n}\n/, /export const httpUrl = .*;/, /const host = .*;/, /export const masked = .*;/, /const B64 = .*;/, /function utf16Base64[\s\S]*?\n}\n/,
].map((re) => pick(re).replace(/^export /, "")).join("\n");
const { minutesOf, workHours, normalize, httpUrl, masked, utf16Base64 } = new Function("t", `${parts}; return { minutesOf, workHours, normalize, httpUrl, masked, utf16Base64 };`)((key) => key);

assert.equal(minutesOf("9"), 540);
assert.equal(minutesOf(" 09h30 "), 570);
assert.equal(minutesOf("18h"), 1080);
assert.equal(minutesOf("17.45"), 1065);
assert.equal(minutesOf("24:00"), 1440);
for (const bad of ["24:01", "9:75", "abc", "", null, "123"]) assert.equal(minutesOf(bad), null, `${bad} isn't a time`);
assert.deepEqual(workHours("9", "18h"), { start: 540, end: 1080 });
assert.equal(workHours("18:00", "09:00"), null, "the end comes after the start");
assert.equal(workHours("9", "?"), null);

// The setup read back: defaults filled in, a kind turned off kept off, unreadable hours replaced.
const cfg = normalize({ sources: [{ id: "macos", type: "macos", enabled: true }], alerts: { sound: false, kinds: { overlap: false } }, hours: { start: "18:00", end: "09:00" } });
assert.deepEqual(cfg, { sources: [{ id: "macos", type: "macos", enabled: true }], hidden: [],
  alerts: { enabled: true, sound: false, kinds: { 10: true, 1: true, now: true, overlap: false } }, hours: { start: "09:00", end: "18:00" }, morning: false });
// The programme of the day: off by default, on for a calendar whose programme already showed, an explicit value kept.
assert.equal(normalize({}).morning, false);
assert.equal(normalize({}, true).morning, true);
assert.equal(normalize({ morning: false }, true).morning, false);
assert.equal(normalize({ morning: true }).morning, true);
assert.deepEqual(normalize(null).hours, { start: "09:00", end: "18:00" });
assert.deepEqual(normalize({ hours: { start: "8", end: "17h" } }).hours, { start: "8", end: "17h" }, "readable hours are kept as typed");

// iCal addresses: webcal is https, and only the host is ever shown.
assert.equal(httpUrl(" webcal://example.com/cal.ics "), "https://example.com/cal.ics");
assert.equal(masked("https://calendar.example.com:443/private-abc/basic.ics"), "calendar.example.com/…");
assert.equal(masked("not an address"), "err.address/…");

// -EncodedCommand is base64 of UTF-16LE.
for (const s of ["", "a", "ab", "abc", "Get-Date; 'é€'"]) assert.equal(utf16Base64(s), Buffer.from(s, "utf16le").toString("base64"));

// The first setup: the macOS Calendar on a Mac, classic Outlook on a PC that has it, nothing on Linux or without Outlook.
const first = async (os, outlook) => new Function("platform", "outlookInstalled", "normalize", "readTextFile", "appHome", "readSource",
  `${pick(/export async function firstConfig[\s\S]*?\n}\n/).replace(/^export /, "")}; return firstConfig;`)(
  () => os, async () => os === "windows" && outlook, normalize, async () => null, () => "/Users/me/.config/herdr-app", async () => ({}))(null);
assert.deepEqual((await first("macos", false)).cfg.sources, [{ id: "macos", type: "macos", enabled: true }]);
assert.deepEqual((await first("windows", true)).cfg.sources, [{ id: "outlook", type: "outlook", enabled: true }]);
assert.deepEqual((await first("windows", false)).cfg.sources, []);
assert.deepEqual((await first("linux", false)).cfg.sources, []);
assert.equal((await first("windows", true)).migrated, false);

console.log("sources check: ok");
