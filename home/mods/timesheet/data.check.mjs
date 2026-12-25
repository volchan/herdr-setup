// Self-check of data.js's pure logic (dates, times, quarter-day split, git log reading, day states) with stub modules: node mods/timesheet/data.check.mjs
// @ts-nocheck: a Node script (fs, assert, import.meta.url), not Herdr runtime code: the mod's jsconfig has no Node types.
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "timesheet-check-"));
fs.writeFileSync(path.join(dir, "herdr.mjs"), `
const store = {}; export let execs = [];
export const shared = (k) => store[k];
export const setShared = (k, v) => { store[k] = v; };
export const props = () => null;
export const appHome = () => "/app"; export const home = () => "/home";
export const readTextFile = async () => null; export const writeTextFile = async () => null;
export const spaces = () => [{ id: "sp1", folder: "", machine: "box", tabs: [{ id: "t1" }] }];
export const panes = () => [{ tab: "t1", cwd: "/work/repo" }];
export const exec = async (cmd, args, opts) => { execs.push({ cmd, args, opts }); return { stdout: globalThis.GIT_OUT ?? "", stderr: "" }; };`);
fs.writeFileSync(path.join(dir, "i18n.mjs"), `
export let LANG = "fr"; export const setLang = (l) => { LANG = l; };
export const lang = () => LANG;
const S = { "date.monthsLong": "janvier,février,mars,avril,mai,juin,juillet,août,septembre,octobre,novembre,décembre", "lock.Closed": "Clôturé" };
export const t = (key, vars = {}) => S[key] ?? key + (vars.n !== undefined ? ":" + vars.n : "");`);
fs.writeFileSync(path.join(dir, "accounts.mjs"), `export const claudeAccounts = async () => []; export const findAccount = () => null; export const signIn = () => null; export const useAccountSh = () => "";`);
const src = fs.readFileSync(new URL("./data.js", import.meta.url), "utf8")
  .replace('from "herdr"', 'from "./herdr.mjs"').replace('from "./i18n.js"', 'from "./i18n.mjs"').replace('from "./claude-accounts.js"', 'from "./accounts.mjs"');
fs.writeFileSync(path.join(dir, "data.mjs"), src);
const H = await import(path.join(dir, "herdr.mjs"));
const I = await import(path.join(dir, "i18n.mjs"));
const D = await import(path.join(dir, "data.mjs"));

// Dates: ISO weeks (around new year), months, local days.
assert.equal(D.isoWeek("2026-12-25"), 52);
assert.equal(D.isoWeek("2026-12-28"), 53);
assert.equal(D.isoWeek("2027-01-01"), 53, "1 Jan 2027 is a Friday: still week 53 of 2026");
assert.equal(D.isoWeek("2027-01-04"), 1);
assert.equal(D.isoWeek("2025-12-29"), 1, "29 Dec 2025 is the Monday of week 1 of 2026");
assert.equal(D.shiftMonth("2026-01", -1), "2025-12");
assert.equal(D.shiftMonth("2026-12", 1), "2027-01");
assert.equal(D.isoLocal(new Date(2026, 2, 29, 23, 30)), "2026-03-29", "a late hour stays on its local day");
assert.equal(D.LONG_MONTH("2026-08"), "août");
assert.equal(D.lockOf("Closed"), "Clôturé");
assert.equal(D.lockOf("Draft"), undefined);
assert.ok(D.isLeave("Congés payés") && D.isLeave("conge") && !D.isLeave("Projet") && !D.isLeave(undefined));

// Numbers and times in the language.
assert.equal(D.round(0.1 + 0.2), 0.3);
assert.equal(D.fmt(0.75), "0,75");
I.setLang("en"); assert.equal(D.fmt(0.75), "0.75"); assert.equal(D.hhmm("17:15"), "17:15");
I.setLang("fr"); assert.equal(D.hhmm("17:15"), "17h15");
for (const [text, want] of [["17:30", "17:30"], ["17h30", "17:30"], ["1730", "17:30"], ["930", "09:30"], [" 9 h 05 ", "09:05"], ["24:00", null], ["17:60", null], ["17", null], ["abc", null]])
  assert.equal(D.parseTime(text), want, text);
assert.equal(D.shiftTime("17:15", 15), "17:30");
assert.equal(D.shiftTime("00:10", -15), "00:00");
assert.equal(D.shiftTime("23:45", 15), "23:45", "no past 23:45");

// A day shared by commit counts, in quarter days that make a whole day.
assert.deepEqual(D.split([5]), [1]);
assert.deepEqual(D.split([1, 1]), [0.5, 0.5]);
assert.deepEqual(D.split([9, 1]), [0.75, 0.25], "each project keeps at least a quarter");
assert.deepEqual(D.split([1, 1, 1]), [0.5, 0.25, 0.25]);
assert.deepEqual(D.split([3, 1, 1, 1]), [0.25, 0.25, 0.25, 0.25]);
for (const c of [[1, 2, 3], [7, 2], [1, 1, 1, 1], [10, 1, 1]]) assert.equal(D.split(c).reduce((a, b) => a + b, 0), 1, String(c));
assert.equal(D.rowsKey([{ taskId: "b", qty: 0.5, comment: " x " }, { taskId: "a", qty: 0.5 }]), D.rowsKey([{ taskId: "a", qty: 0.5, comment: "" }, { taskId: "b", qty: 0.50001, comment: "x" }]));
assert.notEqual(D.rowsKey([{ taskId: "a", qty: 0.5, comment: "" }]), D.rowsKey([{ taskId: "a", qty: 0.75, comment: "" }]));

// Commits of a linked project: run on the space's machine, in a terminal's folder; ticket from the subject, else the branch.
D.setConfigLocal({ links: { p1: { space: "sp1", name: "repo", folder: "/old", machine: "box" }, p2: { space: "gone", name: "x", folder: "/x", machine: null } }, modes: { p2: "manual" } });
globalThis.GIT_OUT = [
  "2026-12-21\trefs/heads/feature/ABC-12-login\tFix the login",
  "2026-12-21\trefs/heads/main\tWEB-7 add page",
  "2026-12-21\trefs/heads/main\tWEB-7 add page",
  "2026-12-21\trefs/heads/main\tMerge pull request #4 from x",
  "2026-12-22\trefs/heads/main\tTidy up",
  "",
].join("\n");
assert.deepEqual(await D.commitsOn("p1", "2026-12-21"), ["ABC-12 Fix the login", "WEB-7 WEB-7 add page"]);
assert.equal(H.execs[0].opts.on, "box");
assert.equal(H.execs[0].args[3], "/work/repo", "the space's terminal folder comes before the saved one");
assert.deepEqual(await D.commitsOn("p1", "2026-12-22"), ["- Tidy up"]);
assert.deepEqual(await D.commitsOn("p2", "2026-12-21"), [], "manual entry: no commit reading");
assert.deepEqual(D.placesOf(), { p1: { folder: "/work/repo", machine: "box" } });
assert.deepEqual(D.linkPlace({ space: "gone", folder: "/x", machine: "m" }), { folder: "/x", machine: "m" });

// Day states.
D.setConfigLocal({ askToday: "00:00" });
const d = {
  days: ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"], openDays: ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"],
  status: { "2026-12": "Open" }, locked: [], declared: { "2026-12-21": 1, "2026-12-22": 0.5, "2026-12-23": 1 },
  entries: { "2026-12-21": [{ taskId: "a", label: "P · T", qty: 1, comment: "done" }], "2026-12-22": [{ taskId: "a", label: "P · T", qty: 0.5, comment: "" }],
    "2026-12-23": [{ taskId: "l", label: "Congés payés", qty: 1, comment: "" }] },
};
const now = "2026-12-24";
assert.deepEqual(d.days.map((x) => D.dayKind(d, x, now)), ["commented", "partial", "leave", "today", "holiday"]);
assert.equal(D.dayKind(d, "2026-12-24", "2026-12-28"), "late");
assert.equal(D.dayKind({ ...d, locked: ["2026-12-24"] }, "2026-12-24", "2026-12-28"), "future", "a locked empty day isn't late");
assert.equal(D.dayKind({ ...d, status: {} }, "2026-12-21", now), "future", "a month Atiméüs has no timesheet for");
assert.deepEqual(D.todoDays(d, now), ["2026-12-22", "2026-12-24"]);
D.setConfigLocal({ askToday: "23:59" });
if (Date.now() < new Date().setHours(23, 59, 0, 0)) assert.deepEqual(D.todoDays(d, now), ["2026-12-22"], "today only once askToday is past");

// Save states.
D.setStatus("2026-12-21", "saved"); D.setStatus("2026-12-22", { error: "boom" }); D.setStatus("2026-12-23", "saving");
assert.equal(D.errorOf(D.statusOf("2026-12-22")), "boom");
assert.equal(D.errorOf(D.statusOf("2026-12-21")), undefined);
D.dropStatus("saved", "unchanged");
assert.deepEqual(Object.keys(H.shared("timesheet.status")), ["2026-12-22", "2026-12-23"]);

fs.rmSync(dir, { recursive: true, force: true });
console.log("timesheet data check: ok");
