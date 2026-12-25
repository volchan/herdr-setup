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
export const settings = () => ({}), openOverlay = () => "", closeOverlay = none;`);
fs.writeFileSync(path.join(dir, "gpui.mjs"), `const el = () => new Proxy({}, { get: () => el });
export class View {}
export const div = el, svg = el, image = el, v_flex = el, h_flex = el, Popup = {}, InputState = {}, Input = {}, Switch = {}, TextareaState = {}, Textarea = {};
export const Slider = {}, SliderTrack = {}, SliderIndicator = {}, SliderThumb = {}, SliderState = {};`);
for (const f of fs.readdirSync(here).filter((f) => f.endsWith(".js"))) {
  fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(here, f), "utf8")
    .replace(/from "herdr"/g, 'from "./herdr.mjs"').replace(/from "gpui-(kit|base)"/g, 'from "./gpui.mjs"'));
}
const imp = (f) => import(path.join(dir, f));
const { state } = await imp("herdr.mjs");
const br = await imp("browsers.js"), herd = await imp("herd.js"), { reviveText } = await imp("revive-fr.js"), agents = (await imp("agents.js")).default;

// Folders: forward slashes, no trailing one, lower case only for Windows paths; "within" stops at folder boundaries.
assert.equal(br.norm("/a/b/"), "/a/b");
assert.equal(br.norm("/"), "/");
assert.equal(br.norm("C:\\Code\\Repo\\"), "c:/code/repo");
assert.equal(br.norm("/Code/Repo"), "/Code/Repo");
assert.ok(br.within("/a/b/c", "/a/b") && br.within("/a/b", "/a/b/") && br.within("/x", "/"));
assert.ok(!br.within("/a/bc", "/a/b") && !br.within("/a", "/a/b"));
assert.ok(br.within("c:\\code\\repo\\sub", "C:/Code/Repo"));
assert.equal(br.depth("/a/b/"), 2);
assert.equal(br.depth("/"), 0);
assert.ok(br.absolute("/x") && br.absolute("C:\\x") && br.absolute("d:/x"));
assert.ok(!br.absolute("~/x") && !br.absolute("code") && !br.absolute("/a\nb"));
assert.equal(br.keyOf({ folder: "/a/b/", kind: "all" }), br.keyOf({ folder: "/a/b", machine: null, kind: "all" }));
assert.notEqual(br.keyOf({ folder: "/a", kind: "all" }), br.keyOf({ folder: "/a", machine: "build-box", kind: "all" }));
assert.ok(br.overlaps("all", "ports") && br.overlaps("claude", "claude") && !br.overlaps("claude", "ports"));

// browsers.json: a default only with a browser, rules only with a folder, a known kind and a browser; junk gives none.
assert.deepEqual(br.parseCfg(null), { default: null, rules: [] });
assert.deepEqual(br.parseCfg("{oops"), { default: null, rules: [] });
assert.deepEqual(br.parseCfg('{"default":{"profile":"p"},"rules":{}}'), { default: null, rules: [] });
const cfg = br.parseCfg(JSON.stringify({ default: { browser: "helium", profile: null }, rules: [
  { folder: "/w", kind: "all", browser: "chrome" }, { folder: "/w", kind: "mail", browser: "chrome" }, { kind: "all", browser: "chrome" },
  { folder: "/x", kind: "ports" }, null, { folder: "/y", kind: "claude", browser: "system", machine: "build-box" }] }));
assert.deepEqual(cfg.default, { browser: "helium", profile: null });
assert.deepEqual(cfg.rules.map((r) => r.folder), ["/w", "/y"]);

// A run file that stopped being written 15 min ago died with its process; a finished one never is.
const now = Date.now() / 1000;
assert.ok(herd.dead({ state: "running", at: now - 1000 }));
assert.ok(herd.dead({ state: "running" }));
assert.ok(!herd.dead({ state: "running", at: now - 10 }) && !herd.dead({ state: "done", at: 0 }));
assert.equal(herd.repoName("https://github.com/someone/herdr-mods.git"), "github.com/someone/herdr-mods");
assert.equal(herd.repoName(null), "");
assert.equal(herd.failure(new Error("no git")).stderr, "no git");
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
assert.ok(herd.reachable("timesheet.settings") && !herd.reachable("calendar-day.setup") && herd.reachable("islands-menu.open"));

// Agents: the checked ones (the choice still installed, else all), the main one, a toggle keeps the installed order.
const installed = [{ key: "claude" }, { key: "codex" }, { key: "pi" }];
const view = (over = {}) => Object.assign(Object.create(agents), { remote: null, pick: null, main: null, local: null, accounts: null, accountPick: null, ...over });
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
state.shared["herd.machines"] = { "build-box": { agents: ["codex"], main: "codex" } };
assert.deepEqual(view({ remote: "build-box" }).chosen(), { agents: ["codex"], main: "codex" });
assert.equal(view({ remote: "desktop-pc" }).chosen(), null);

// Claude accounts: all on but those setup.json leaves out (~/.claude however written); a toggle keeps the found order.
const accounts = [{ path: "/home/me/.claude" }, { path: "/home/me/.claude-work" }, { path: "/home/me/.claude-perso" }];
const acc = view({ accounts, local: { role: "install", answers: { claude_accounts_off: ["/home/me/.claude/", "/home/me/.claude-perso"] } } });
assert.deepEqual(acc.accountsOn(), ["/home/me/.claude-work"]);
acc.toggleAccount("/home/me/.claude", cx);
assert.deepEqual(acc.accountPick, ["/home/me/.claude", "/home/me/.claude-work"]);
assert.ok(acc.accountChoice());
assert.deepEqual(acc.accountArgs(["claude"]), ["--claude-accounts", "/home/me/.claude,/home/me/.claude-work"]);
assert.deepEqual(acc.accountArgs(["codex"]), []);
assert.ok(!view({ accounts: accounts.slice(0, 1), local: { role: "install" } }).accountChoice());

// Revive's English output in French line by line, placeholders translated too; English and unknown lines stay.
state.shared["i18n.lang"] = "fr";
assert.match(reviveText("Updated:\nsomething else"), /^Mis à jour\s:\nsomething else$/);
assert.match(reviveText("Codex loads the extension the next time it starts."), /^Codex chargera l'extension à son prochain démarrage\.$/);
assert.match(reviveText("1 running session isn't remembered yet: revive.mjs adopt --dry-run lists it, and revive.mjs adopt remembers it."), /^1 session en cours/);
assert.equal(reviveText(""), "");
state.shared["i18n.lang"] = "en";
assert.equal(reviveText("Updated:"), "Updated:");

// Claude accounts: a new account's folder name from its name.
const ca = await imp("claude.js");
assert.equal(ca.slug("  Acme Corp "), "acme-corp");
assert.equal(ca.slug("Équipe/Ops!"), "equipe-ops");
assert.equal(ca.slug("..."), "");
// The Agents step: another way by folder is kept (switch off) until its folders are copied; a swapper alone leaves it off.
const step = (ways, st = {}) => Object.assign(Object.create(ca.default), { ca: { by: { "": { ways } }, step: { on: null, way: "keep", ...st } } });
const direnv = { kind: "direnv", tool: "direnv", where: [], folders: [], shellOnly: true };
assert.equal(step([direnv]).caFound().byFolder, direnv);
assert.equal(step([direnv]).caStepOn(), false);
assert.equal(step([direnv], { on: true }).caStepOn(), false);
assert.equal(step([direnv], { way: "import" }).caStepOn(), true);
assert.equal(step([{ kind: "swapper", tool: "cswap" }]).caStepOn(), false);
assert.equal(step([{ kind: "alias", tool: "c2" }], { on: true }).caStepOn(), true);
fs.rmSync(dir, { recursive: true, force: true });
console.log("herd check: ok");
