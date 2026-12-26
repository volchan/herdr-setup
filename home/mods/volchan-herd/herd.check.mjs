// Self-check of Volchan's Herd's pure logic (browsers.js paths and rules file, herd.js run and layout helpers, agents.js picks, revive-fr.js): node mods/volchan-herd/herd.check.mjs
// @ts-nocheck: a Node script (fs, assert, import.meta.url), not Herdr runtime code: the mod's jsconfig has no Node types.
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert";

// The mod's files in a scratch folder, Herdr's modules swapped for stubs whose answers the checks set (state).
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "volchan-herd-check-"));
const here = path.dirname(new URL(import.meta.url).pathname);
fs.writeFileSync(path.join(dir, "herdr.mjs"), `export const state = { shared: {}, layout: null, platform: "linux", home: "/home/me" };
const none = () => null, later = async () => null;
export const shared = (k) => state.shared[k] ?? null, setShared = (k, v) => { state.shared[k] = v; return null; };
export const layout = () => state.layout, window = () => ({ platform: state.platform }), home = () => state.home, appHome = () => state.home + "/.config/herdr-app";
export const exec = async () => ({ code: 1, stdout: "", stderr: "" }), hc = exec, readTextFile = later, writeTextFile = later, knownAgents = async () => [];
export const theme = () => ({}), props = () => ({}), checking = () => false, run = none, machines = () => [], spaces = () => [], pickFolder = later, pickFiles = later;
export const settings = () => ({}), openOverlay = () => "", closeOverlay = none, terminals = () => [], notify = none;`);
fs.writeFileSync(path.join(dir, "gpui.mjs"), `const el = () => new Proxy({}, { get: () => el });
export class View {}
export const div = el, svg = el, image = el, v_flex = el, h_flex = el, Popup = {}, InputState = {}, Input = {}, Switch = {}, TextareaState = {}, Textarea = {}, ScrollHandle = {};
export const Slider = {}, SliderTrack = {}, SliderIndicator = {}, SliderThumb = {}, SliderState = {};`);
for (const f of fs.readdirSync(here).filter((f) => f.endsWith(".js"))) {
  fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(here, f), "utf8")
    .replace(/from "herdr"/g, 'from "./herdr.mjs"').replace(/from "gpui-(kit|base)"/g, 'from "./gpui.mjs"'));
}
const imp = (f) => import(path.join(dir, f));
const { state } = await imp("herdr.mjs");
const br = await imp("browsers.js"), herd = await imp("herd.js"), { reviveText } = await imp("revive-fr.js"), agents = (await imp("agents.js")).default;

// Folders: forward slashes, no trailing one, lower case only for Windows paths.
assert.equal(br.norm("/a/b/"), "/a/b");
assert.equal(br.norm("/"), "/");
assert.equal(br.norm("C:\\Code\\Repo\\"), "c:/code/repo");
assert.equal(br.norm("/Code/Repo"), "/Code/Repo");
assert.ok(br.absolute("/x") && br.absolute("C:\\x") && br.absolute("d:/x"));
assert.ok(!br.absolute("~/x") && !br.absolute("code") && !br.absolute("/a\nb"));
assert.equal(br.keyOf({ folder: "/a/b/", kind: "all" }), br.keyOf({ folder: "/a/b", machine: null, kind: "all" }));
assert.notEqual(br.keyOf({ folder: "/a", kind: "all" }), br.keyOf({ folder: "/a", machine: "build-box", kind: "all" }));

// browsers.json: a default only with a browser, rules only with a folder, a known kind and a browser; junk gives none.
assert.deepEqual(br.parseCfg(null), { default: null, rules: [] });
assert.deepEqual(br.parseCfg("{oops"), { default: null, rules: [] });
assert.deepEqual(br.parseCfg('{"default":{"profile":"p"},"rules":{}}'), { default: null, rules: [] });
const cfg = br.parseCfg(JSON.stringify({ default: { browser: "helium", profile: null }, rules: [
  { folder: "/w", kind: "all", browser: "chrome" }, { folder: "/w", kind: "mail", browser: "chrome" }, { kind: "all", browser: "chrome" },
  { folder: "/x", kind: "ports" }, null, { folder: "/y", kind: "claude", browser: "system", machine: "build-box" }] }));
assert.deepEqual(cfg.default, { browser: "helium", profile: null });
assert.deepEqual(cfg.rules.map((r) => r.folder), ["/w", "/y"]);

// Rules by folder: this machine's tab joins every browser rule (remote folders included, after its own) with its Claude
// rules; a remote tab shows only that machine's Claude rules. Try marks the winning rows (machine + folder).
const rules = await imp("rules.js");
const bRules = [{ folder: "/Users/me/work/acme/", kind: "plannotator", browser: "helium" }, { folder: "/Users/me/work/acme", kind: "all", browser: "chrome" },
  { folder: "/Users/me/perso", kind: "all", browser: "firefox" }, { folder: "/home/me/acme", machine: "build-box", kind: "all", browser: "chrome" },
  { folder: "/Users/me/oss", machine: "build-box", kind: "all", browser: "chrome" }];
const cRules = [{ folder: "/Users/me/work/acme", dir: "/Users/me/.claude-acme", label: "Acme" }, { folder: "/Users/me/oss", dir: "/Users/me/.claude", label: "Me" }];
const mac = rules.joinRules(bRules, cRules, null);
assert.deepEqual(mac.map((r) => [r.machine, r.key]), [[null, "/Users/me/oss"], [null, "/Users/me/perso"], [null, "/Users/me/work/acme"], ["build-box", "/home/me/acme"], ["build-box", "/Users/me/oss"]]);
assert.deepEqual(mac[2].browsers.map((r) => r.kind), ["all", "plannotator"]);
assert.equal(mac[2].claude.label, "Acme");
assert.ok(mac[0].browsers.length === 0 && mac[0].claude.label === "Me");
assert.ok(mac[1].claude === null && mac[1].browsers[0].browser === "firefox");
assert.ok(mac[4].claude === null && mac[4].browsers.length === 1, "a remote folder's row never takes this machine's account");
const boxClaude = [{ folder: "/home/me/acme", dir: "/home/me/.claude-acme", label: "Acme" }];
const boxRows = rules.joinRules(bRules, boxClaude, "build-box");
assert.deepEqual(boxRows.map((r) => [r.machine, r.key, r.browsers.length, r.claude.label]), [["build-box", "/home/me/acme", 0, "Acme"]]);
assert.deepEqual(rules.joinRules(bRules, [], "build-box"), []);
assert.deepEqual([...rules.tryWinners({ level: "rule", rule: bRules[1] }, { level: "rule", rule: cRules[0], dir: "/Users/me/.claude-acme" })], [rules.rowId(null, "/Users/me/work/acme")]);
assert.deepEqual([...rules.tryWinners({ level: "default" }, { level: "rule", rule: cRules[1], dir: "/Users/me/.claude" })], [rules.rowId(null, "/Users/me/oss")]);
assert.deepEqual([...rules.tryWinners({ level: "rule", rule: bRules[4] }, null, "build-box")], [mac[4].id]);
assert.equal(rules.tryWinners({ bad: true }, { bad: true }).size, 0);

// Updates: a release note's area, the new mods checked at first (recommended, never refused), configure.py's arguments.
const up = await imp("updates.js");
assert.deepEqual(up.noteParts("Volchan's Herd: rules by folder in one table"), { area: "Volchan's Herd", text: "Rules by folder in one table" });
assert.deepEqual(up.noteParts("Islands : rail plus léger"), { area: "Islands", text: "Rail plus léger" });
assert.deepEqual(up.noteParts("No area here"), { area: null, text: "No area here" });
assert.deepEqual([...up.firstPick([{ id: "a", recommended: true }, { id: "b" }, { id: "c", recommended: true, never: true }])], ["a"]);
assert.deepEqual(up.updateArgs(new Set()), ["--update"]);
assert.deepEqual(up.updateArgs(new Set(["port-forward", "git-graph"])), ["--update", "--add", "git-graph,port-forward"]);

// A run file that stopped being written 15 min ago died with its process; a finished one never is.
const now = Date.now() / 1000;
assert.ok(herd.dead({ state: "running", at: now - 1000 }));
assert.ok(herd.dead({ state: "running" }));
assert.ok(!herd.dead({ state: "running", at: now - 10 }) && !herd.dead({ state: "done", at: 0 }));
assert.equal(herd.repoName("https://github.com/someone/herdr-mods.git"), "github.com/someone/herdr-mods");
assert.equal(herd.repoName(null), "");
assert.equal(herd.failure(new Error("no git")).stderr, "no git");

// Seven sections; older page names open the section that took them over, anything else the Overview.
assert.deepEqual(herd.SIDEBAR, ["overview", "mods", "agents", "rules", "appearance", "updates", "general"]);
for (const [page, want] of [["browsers", "rules"], ["claude", "rules"], ["machines", "general"], ["backup", "general"], ["connections", "overview"], ["revive", "revive"], ["mods", "mods"], ["welcome", "overview"], [undefined, "overview"], ["toString", "overview"]]) assert.equal(herd.pageOf(page), want, String(page));
assert.ok(herd.SIDEBAR.every((s) => s in herd.SECTIONS) && !herd.SIDEBAR.includes("revive"));

// The machine word: Mac, PC on Windows, "this machine" on Linux.
for (const [platform, word] of [["macos", "mac"], ["windows", "pc"], ["linux", "linux"]]) { state.platform = platform; assert.equal(herd.machineWord(), word); }
state.platform = "linux";

// Requirement lines from the doctor: the machine named, alternatives named, gh's sign-in, the calendar per system.
const en = JSON.parse(fs.readFileSync(path.join(here, "i18n/en.json"), "utf8"));
const need = (mod, tools, os, extra = {}, machine = null) => herd.needLine(mod, { tools, ...extra }, os, machine);
const pr = { id: "pull-requests", needs: [["gh", "az"]] }, devpod = { id: "devpod-controls", needs: [["devpod"]] }, cal = { id: "calendar-day" };
const lines = [
  [need(pr, { gh: "/opt/homebrew/bin/gh", az: "/opt/homebrew/bin/az" }, "macos", { gh_auth: true }), { tone: "ok", key: "need.signedIn", vars: { tool: "gh" } }],
  [need(pr, { gh: "/usr/bin/gh" }, "linux", { gh_auth: false }), { tone: "later", key: "need.notSignedIn", vars: { tool: "gh" } }],
  [need(pr, { gh: "/usr/bin/gh" }, "linux"), { tone: "ok", key: "need.found", vars: { tool: "gh" } }],
  [need(pr, { az: "C:\\Users\\x\\az.cmd" }, "windows"), { tone: "ok", key: "need.found", vars: { tool: "az" } }],
  [need(pr, {}, "windows"), { tone: "missing", key: "need.noneOf.pc", vars: { a: "gh", b: "az" }, tool: "gh", cmd: "winget install GitHub.cli" }],
  [need(pr, {}, "linux", {}, "build-box"), { tone: "missing", key: "need.noneOfOn", vars: { a: "gh", b: "az", machine: "build-box" }, tool: "gh", url: "https://cli.github.com" }],
  [need(devpod, {}, "macos"), { tone: "missing", key: "need.absent.mac", vars: { tool: "devpod" }, tool: "devpod", cmd: "brew install devpod" }],
  [need(devpod, {}, "linux", {}, "homelab"), { tone: "missing", key: "need.absentOn", vars: { tool: "devpod", machine: "homelab" }, tool: "devpod", url: "https://devpod.sh/docs/getting-started/install" }],
  [need(devpod, { devpod: "/opt/homebrew/bin/devpod" }, "macos"), { tone: "ok", key: "need.found", vars: { tool: "devpod" } }],
  [need({ id: "port-forward", needs: [["ssh"]] }, {}, "linux"), { tone: "missing", key: "need.absent.linux", vars: { tool: "ssh" }, tool: "ssh" }],
  [need({ id: "filetree" }, {}, "linux"), { tone: "ok", key: "need.none" }],
  [need(cal, {}, "macos"), { tone: "ok", key: "need.cal.macos" }],
  [need(cal, { outlook: true }, "windows"), { tone: "ok", key: "need.cal.outlook" }],
  [need(cal, { outlook: false }, "windows"), { tone: "later", key: "need.cal.icalPc" }],
  [need(cal, {}, "linux"), { tone: "later", key: "need.cal.ical" }],
];
for (const [got, want] of lines) { assert.deepEqual(got, want); assert.ok(got.key in en, got.key); }
assert.equal(herd.failure("boom").code, 1);

// A block is shown unless hidden, or in a stack on another tab; a prop narrows it to the copy that listens.
const block = (mod, extra = {}) => ({ id: `${mod}-b`, content: { mod, props: {} }, ...extra });
const tree = { children: [{ type: "stack", active: "s2", children: [{ id: "s1", children: [block("calendar-day")] }, { id: "s2", children: [block("timesheet")] }] },
  block("stats-panel", { content: { mod: "stats-panel", props: { bar: true } } }), block("filetree", { hidden: true })] };
assert.ok(herd.shownBlock("timesheet", null, tree));
assert.ok(!herd.shownBlock("calendar-day", null, tree));
assert.ok(herd.shownBlock("stats-panel", "bar", tree) && !herd.shownBlock("stats-panel", "popup", tree));
assert.ok(!herd.shownBlock("filetree", null, tree));
assert.ok(herd.shownBlock("calendar-day", null, { type: "stack", children: [{ id: "a", children: [block("calendar-day")] }, { id: "b" }] }));
state.layout = tree;
assert.ok(herd.reachable("stats-panel.sensors") && herd.reachable("islands-menu.open"));
// Settings windows open directly: nothing about them depends on a shown block.
assert.ok(Object.values(herd.SETTINGS_OPEN).every((o) => o.width > 0 && o.props) && !("SETTINGS_CMD" in herd));
state.layout = { children: [block("calendar-day", { hidden: true })] };
assert.ok(herd.reachable("calendar-day.setup") && !herd.reachable("stats-panel.sensors"));

// Agents: the checked ones (the choice still installed, else all), the main one, a toggle keeps the installed order.
const installed = [{ key: "claude" }, { key: "codex" }, { key: "pi" }];
const view = (over = {}) => Object.assign(Object.create(agents), { pick: null, main: null, local: null, accounts: null, accountPick: null, ...over });
assert.deepEqual(view().picked(installed), ["claude", "codex", "pi"]);
assert.deepEqual(view({ local: { answers: { agents: ["pi", "gone"], main_agent: "pi" } } }).picked(installed), ["pi"]);
assert.deepEqual(view({ local: { answers: { agents: ["gone"] } } }).picked(installed), ["claude", "codex", "pi"]);
assert.deepEqual(view({ pick: ["codex", "gone"] }).picked(installed), ["codex"]);
assert.equal(view({ local: { answers: { agents: ["pi"], main_agent: "pi" } } }).mainOf(["claude", "pi"]), "pi");
assert.equal(view({ main: "codex" }).mainOf(["claude", "pi"]), "claude");
assert.equal(view().mainOf([]), null);
const v = view({ pick: ["pi"] }), cx = { notify() {} };
v.toggle("claude", installed, cx);
assert.deepEqual(v.pick, ["claude", "pi"]);
v.toggle("pi", installed, cx);
assert.deepEqual(v.pick, ["claude"]);

// Machines, read-only: the agents installed on a remote machine, fresh else the + menu's last list; a failed check is stale.
const box = [{ key: "codex", name: "Codex", installed: true }, { key: "pi", name: "Pi", installed: false }];
assert.deepEqual(herd.machineAgents(box, undefined), { names: ["Codex"], stale: false });
assert.deepEqual(herd.machineAgents(undefined, box), { names: ["Codex"], stale: false });
assert.deepEqual(herd.machineAgents(null, box), { names: ["Codex"], stale: true });
assert.deepEqual(herd.machineAgents([], box), { names: [], stale: false });
assert.deepEqual(herd.machineAgents(undefined, undefined), { names: null, stale: false });
assert.deepEqual(herd.machineAgents(null, undefined), { names: null, stale: true });
state.shared["herd.machines"] = { homelab: { later: true } };
assert.equal(view().chosen(), null);

// Mods, two states: new = offered and never shown (not known), never a refused or installed one; nothing starts checked,
// a missing requirement can't be checked.
const modsView = (await imp("mods.js")).default;
const catalogue = ["filetree", "git-graph", "timesheet", "port-forward", "devpod-controls"].map((id) => ({ id, label: id }));
const doctor = { os: "linux", tools: {}, mods: [{ id: "filetree", installed: true, supported: true, missing: [] }, { id: "git-graph", installed: false, supported: true, missing: [] },
  { id: "timesheet", installed: false, supported: true, missing: [] }, { id: "port-forward", installed: false, supported: true, missing: [] }, { id: "devpod-controls", installed: false, supported: true, missing: ["devpod"] }] };
const modsOf = (answers, choice = {}, role = "install") => Object.assign(Object.create(modsView), { catalogue, doctor, origins: {}, results: {}, choice, local: { role, answers } }).mods();
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
const ans = { known: ["filetree", "git-graph", "timesheet"], later: ["git-graph"], never: ["timesheet"] };
let rows = byId(modsOf(ans));
assert.deepEqual(Object.values(rows).filter((r) => r.pending).map((r) => r.id), ["port-forward", "devpod-controls"]);
assert.ok(!rows["git-graph"].pending && !rows.timesheet.pending && !rows.filetree.pending);
assert.ok(Object.values(rows).every((r) => !r.checked));
rows = byId(modsOf(ans, { timesheet: true, "devpod-controls": true }));
assert.ok(rows.timesheet.checked && !rows["devpod-controls"].checked);
assert.ok(modsOf(ans, {}, "source").every((r) => !r.pending));
assert.deepEqual(modsOf({ skip: ["port-forward"] }).filter((r) => r.pending).map((r) => r.id), ["git-graph", "timesheet", "devpod-controls"]);

// The welcome checks the doctor's recommended mods that run here, aren't installed and lack nothing; a click wins.
const RECOMMENDED = ["filetree", "git-graph", "stats-panel", "session-bar", "pull-requests", "auto-title", "revive", "calendar-day"];
const docOf = (os) => ({ os, mods: [...RECOMMENDED, "gh-project", "port-forward", "timesheet", "devpod-controls"].map((id) => ({ id, supported: true, installed: false,
  missing: id === "devpod-controls" ? ["devpod"] : [], recommended: RECOMMENDED.includes(id) && (id !== "calendar-day" || os !== "linux") })) });
assert.equal(herd.welcomeChecked(docOf("macos"), {}).length, 8);
assert.deepEqual(herd.welcomeChecked(docOf("linux"), {}), RECOMMENDED.filter((id) => id !== "calendar-day"));
assert.deepEqual(herd.welcomeChecked(docOf("linux"), { "calendar-day": true, filetree: false, "devpod-controls": true }).sort(), RECOMMENDED.filter((id) => id !== "filetree").sort());
assert.deepEqual(herd.welcomeChecked({ mods: [{ id: "revive", supported: true, installed: true, missing: [], recommended: true }] }, {}), []);
assert.deepEqual(herd.welcomeChecked(null, {}), []);
// General › Machines: what follows a remote machine and what stays here, among the installed mods (containers is base),
// each with its short name in both languages.
const inst5 = new Set(["containers", "stats-panel", "pull-requests", "revive", "timesheet"]);
assert.deepEqual(herd.follows((id) => inst5.has(id)), { follows: ["stats-panel", "containers", "pull-requests"], local: ["revive", "timesheet"] });
assert.deepEqual(herd.follows(() => false), { follows: [], local: [] });
const fr = JSON.parse(fs.readFileSync(path.join(here, "i18n/fr.json"), "utf8"));
for (const id of [...herd.FOLLOWS.follows, ...herd.FOLLOWS.local]) assert.ok(en[`follows.${id}`] && fr[`follows.${id}`], id);
// "Same selection as build-box": its mods checked here, those that don't run here or lack something left out; a
// setup.json from before "mods" gives known less skip; none, or junk, gives no button.
const boxSetup = JSON.stringify({ lang: "en", mods: ["devpod-controls", "git-graph", "timesheet"], agents: ["codex"] });
assert.deepEqual(herd.setupMods(boxSetup), ["devpod-controls", "git-graph", "timesheet"]);
assert.deepEqual(herd.setupMods(JSON.stringify({ known: ["filetree", "git-graph"], skip: ["filetree"] })), ["git-graph"]);
assert.equal(herd.setupMods(null), null);
assert.equal(herd.setupMods("{oops"), null);
assert.equal(herd.setupMods("{}"), null);
const onLinux = { os: "linux", mods: docOf("linux").mods.map((m) => (m.id === "timesheet" ? { ...m, supported: false } : m)) };
assert.deepEqual(herd.welcomeChecked(onLinux, herd.likeChoice(onLinux, herd.setupMods(boxSetup))), ["git-graph"]);
assert.deepEqual(herd.welcomeChecked(docOf("macos"), herd.likeChoice(docOf("macos"), herd.setupMods(boxSetup))).sort(), ["git-graph", "timesheet"]);

// Mods › Installed: a mod that needs the person comes first (its summary's todo, a refused calendar, GitHub not signed in).
const sums = { "stats-panel": { text: "11 of 12 sensors" }, "calendar-day": { text: "No source", todo: true, state: "none" }, revive: { text: "Ready" } };
const inst = (gh, extra = {}) => herd.installedLines([{ id: "filetree", text: "Files" }, { id: "stats-panel", text: "Stats" }, { id: "pull-requests", text: "PRs" }, { id: "calendar-day", text: "Day" }, { id: "revive", text: "Sessions" }],
  { summary: (id) => ({ ...sums, ...extra })[id] ?? null, gh });
assert.deepEqual(inst(true).map((l) => l.id), ["calendar-day", "filetree", "stats-panel", "pull-requests", "revive"]);
assert.deepEqual(inst(true)[0], { id: "calendar-day", text: "No source", todo: true, act: "settings" });
assert.deepEqual(inst(true).find((l) => l.id === "pull-requests"), { id: "pull-requests", key: "row.githubConnected", todo: false });
assert.deepEqual(inst(false).map((l) => l.id), ["pull-requests", "calendar-day", "filetree", "stats-panel", "revive"]);
assert.deepEqual(inst(null).find((l) => l.id === "pull-requests"), { id: "pull-requests", text: "PRs", todo: false });
assert.deepEqual(inst(true, { "calendar-day": { text: "1 source", todo: false, state: "denied" } })[0], { id: "calendar-day", key: "mods.calDenied", todo: true, act: "access" });
assert.deepEqual(inst(true, { "calendar-day": { text: "1 source", state: "ok" } }).filter((l) => l.todo), []);

// Agents' Claude line: a rule on a signed-out account first, another tool by folder, one account, several without and with rules.
const me = { dir: "/Users/me/.claude", label: "Me", logged: true }, acme = { dir: "/Users/me/.claude-acme", label: "Acme", logged: true };
const rule = { folder: "/Users/me/code/acme", dir: acme.dir }, direnvWay = { kind: "direnv", tool: "direnv", folders: [rule, rule] };
assert.equal(herd.claudeLine({ accounts: [], cfg: { default: "", rules: [] }, ways: [] }), null);
assert.equal(herd.claudeLine({ accounts: [me], cfg: null, ways: [] }), null);
assert.deepEqual(herd.claudeLine({ accounts: [me, { ...acme, logged: false }], cfg: { default: me.dir, rules: [rule] }, ways: [] }), { kind: "out", n: 1, dir: acme.dir });
assert.deepEqual(herd.claudeLine({ accounts: [me, acme], cfg: { default: me.dir, rules: [] }, ways: [direnvWay] }), { kind: "way", tool: "direnv", hook: false, n: 2 });
assert.deepEqual(herd.claudeLine({ accounts: [me], cfg: { default: "", rules: [] }, ways: [] }), { kind: "one", dir: me.dir });
assert.deepEqual(herd.claudeLine({ accounts: [me, acme], cfg: { default: acme.dir, rules: [] }, ways: [{ kind: "alias", tool: "c2", folders: null }] }), { kind: "none", dir: acme.dir });
assert.deepEqual(herd.claudeLine({ accounts: [me, acme], cfg: { default: me.dir, rules: [rule] }, ways: [direnvWay] }), { kind: "rules", n: 2, dir: me.dir, rules: 1 });
// The Claude part: Claude Code installed there, a rules file, or asked from a space's menu; not while rules are unread.
assert.ok(herd.claudeHere({ agents: [{ key: "codex", installed: true }, { key: "claude", installed: true }] }));
assert.ok(!herd.claudeHere({ agents: [{ key: "claude", installed: false }], raw: null }));
assert.ok(herd.claudeHere({ agents: null, raw: '{"default": "", "rules": []}' }));
assert.ok(herd.claudeHere({ asked: true }));
assert.ok(!herd.claudeHere({ agents: [], raw: undefined }));
// build-box only: this machine has no Claude Code, the remote one has.
const kn = { "": [{ key: "codex", installed: true }], "build-box": [{ key: "claude", installed: true }] };
assert.deepEqual([null, "build-box"].filter((m) => herd.claudeHere({ agents: kn[m ?? ""] })), ["build-box"]);
// "Setup settings" stays on while a rule uses the account (however its folder is written).
assert.equal(herd.setupLock([rule], "/Users/me/.claude-acme/"), rule);
assert.equal(herd.setupLock([rule], me.dir), null);

// Revive's English output in French line by line, placeholders translated too; English and unknown lines stay.
state.shared["i18n.lang"] = "fr";
assert.match(reviveText("Updated:\nsomething else"), /^Mis à jour\s:\nsomething else$/);
assert.match(reviveText("Codex loads the extension the next time it starts."), /^Codex chargera l'extension à son prochain démarrage\.$/);
assert.match(reviveText("1 running session isn't remembered yet: revive.mjs adopt --dry-run lists it, and revive.mjs adopt remembers it."), /^1 session en cours/);
assert.equal(reviveText(""), "");
state.shared["i18n.lang"] = "en";
assert.equal(reviveText("Updated:"), "Updated:");

// The backup from before the setup: its folder, even empty, under its name or its older one; none without either.
const dirs = (...names) => async (p) => names.some((n) => p === `/Users/me/.config/herdr-app.${n}`);
assert.equal(await herd.findBackup("/Users/me/.config/herdr-app", dirs("backup-before-volchan-herd")), "/Users/me/.config/herdr-app.backup-before-volchan-herd");
assert.equal(await herd.findBackup("/Users/me/.config/herdr-app", dirs("backup-avant-setup")), "/Users/me/.config/herdr-app.backup-avant-setup");
assert.equal(await herd.findBackup("/Users/me/.config/herdr-app", dirs()), null);

// Overview's to-do rows: the setup folder gone first, GitHub to connect, the calendars to choose; done rows stay for the
// health lines, sensors only with stats-panel and a missing tool; Revive absent adds nothing.
const Herd = (await imp("main.js")).default;
state.layout = { children: [] };
const herdOf = (over = {}) => Object.assign(Object.create(Herd.prototype), { local: { answers: { source: "/Users/me/herdr-setup" } },
  doctor: { tools: { gh: "/usr/bin/gh" }, mods: [{ id: "pull-requests", installed: true }, { id: "calendar-day", installed: true }] }, gh: false, calendars: 0, results: {}, fresh: new Set(), rv: { version: null }, ...over });
assert.deepEqual(herdOf().todo().map((r) => [r.id, Boolean(r.done)]), [["gh", false], ["calendars", false]]);
assert.deepEqual(herdOf({ gh: true, calendars: 2 }).todo().map((r) => [r.id, Boolean(r.done)]), [["gh", true], ["calendars", true]]);
assert.deepEqual(herdOf({ local: { cloneMissing: true, answers: { source: "/Users/me/herdr-setup" } }, gh: null, doctor: { tools: {}, mods: [] } }).todo().map((r) => r.id), ["clone"]);
assert.deepEqual(herdOf({ doctor: { tools: {}, mods: [{ id: "pull-requests", installed: true }] } }).todo(), []);

// Claude accounts: a new account's folder name from its name.
const ca = await imp("claude.js");
assert.equal(ca.slug("  Acme Corp "), "acme-corp");
assert.equal(ca.slug("Équipe/Ops!"), "equipe-ops");
assert.equal(ca.slug("..."), "");
fs.rmSync(dir, { recursive: true, force: true });
console.log("herd check: ok");
