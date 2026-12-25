// Self-check of the folder explorer's pure logic (folders.js) and of its sh listing run for real: node mods/volchan-herd/folders.check.mjs
// @ts-nocheck: a Node script (fs, assert, child_process), not Herdr runtime code: the mod's jsconfig has no Node types.
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert"; import { execFileSync, spawnSync } from "child_process";

// The mod's files in a scratch folder, Herdr's modules swapped for stubs.
const tmp = process.env.CHECK_TMP || os.tmpdir();
const dir = fs.mkdtempSync(path.join(tmp, "volchan-herd-folders-"));
const here = path.dirname(new URL(import.meta.url).pathname);
fs.writeFileSync(path.join(dir, "herdr.mjs"), `export const state = { spaces: [], platform: "linux" };
const none = () => null, later = async () => null;
export const shared = () => null, setShared = none, layout = none, window = () => ({ platform: state.platform }), home = () => "/home/me", appHome = () => "/home/me/.config/herdr-app";
export const exec = async () => ({ code: 1, stdout: "", stderr: "" }), hc = exec, readTextFile = later, writeTextFile = later, knownAgents = async () => [];
export const theme = () => ({}), props = () => ({}), checking = () => false, run = none, machines = () => [], spaces = () => state.spaces, pickFiles = later;
export const settings = () => ({}), openOverlay = () => "", closeOverlay = none;`);
fs.writeFileSync(path.join(dir, "gpui.mjs"), `const el = () => new Proxy({}, { get: () => el });
export class View {}
export const div = el, svg = el, image = el, v_flex = el, h_flex = el, Popup = {}, InputState = {}, Input = {}, Switch = {}, TextareaState = {}, Textarea = {}, ScrollHandle = {};
export const Slider = {}, SliderTrack = {}, SliderIndicator = {}, SliderThumb = {}, SliderState = {};`);
for (const f of fs.readdirSync(here).filter((f) => f.endsWith(".js"))) {
  fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(here, f), "utf8")
    .replace(/from "herdr"/g, 'from "./herdr.mjs"').replace(/from "gpui-(kit|base)"/g, 'from "./gpui.mjs"'));
}
const { state } = await import(path.join(dir, "herdr.mjs"));
const fx = await import(path.join(dir, "folders.js"));

// Listing output: home, folder, then d/ (shown) and h/ (hidden) lines, sorted without case; CRLF and stray lines ignored.
const l = fx.parseListing("/home/me\r\n/home/me/code\r\nd/zeta\r\nd/Alpha\r\nh/.cache\r\nd/beta two\r\ngarbage\r\nh/Windows-Hidden\r\n");
assert.equal(l.home, "/home/me");
assert.equal(l.path, "/home/me/code");
assert.deepEqual(l.dirs.map((d) => d.name), [".cache", "Alpha", "beta two", "Windows-Hidden", "zeta"]);
assert.deepEqual(l.dirs.filter((d) => d.hidden).map((d) => d.name), [".cache", "Windows-Hidden"]);
assert.equal(fx.parseListing(""), null);
assert.equal(fx.parseListing("/home/me\n"), null);
assert.deepEqual(fx.parseListing("/home/me\n/\n").dirs, []);
// A dot folder is hidden even when PowerShell marks it d/.
assert.equal(fx.parseListing("C:\\Users\\x\nC:\\Users\\x\nd/.ssh").dirs[0].hidden, true);

// ~ for the home: folder boundaries, Windows paths without case and with either slash.
assert.equal(fx.tilde("/home/me", "/home/me"), "~");
assert.equal(fx.tilde("/home/me/code/infra", "/home/me"), "~/code/infra");
assert.equal(fx.tilde("/home/me/code/", "/home/me/"), "~/code");
assert.equal(fx.tilde("/home/me-old/x", "/home/me"), "/home/me-old/x");
assert.equal(fx.tilde("/srv/data", "/home/me"), "/srv/data");
assert.equal(fx.tilde("/x", "/"), "/x");
assert.equal(fx.tilde("/x", null), "/x");
assert.equal(fx.tilde("C:\\Users\\X\\code", "c:\\users\\x"), "~\\code");
assert.equal(fx.tilde("C:/Users/x/code", "C:\\Users\\x"), "~/code");
assert.equal(fx.tilde("/c/Users/me/code", "/c/Users/me"), "~/code");

// Breadcrumb: ~ then the folders under it; the root ("/" or the drive) outside the home.
const labels = (p, h) => fx.crumbs(p, h).map((c) => `${c.label}=${c.path}`);
assert.deepEqual(labels("/home/me/code/infra", "/home/me"), ["~=/home/me", "code=/home/me/code", "infra=/home/me/code/infra"]);
assert.deepEqual(labels("/home/me", "/home/me"), ["~=/home/me"]);
assert.deepEqual(labels("/srv/media stack", "/home/me"), ["/=/", "srv=/srv", "media stack=/srv/media stack"]);
assert.deepEqual(labels("/", "/home/me"), ["/=/"]);
assert.deepEqual(labels("C:\\Users\\x\\code", "C:\\Users\\x"), ["~=C:\\Users\\x", "code=C:\\Users\\x\\code"]);
assert.deepEqual(labels("D:\\data\\x", "C:\\Users\\x"), ["D:=D:\\", "data=D:\\data", "x=D:\\data\\x"]);
assert.deepEqual(labels("D:\\", "C:\\Users\\x"), ["D:=D:\\"]);
assert.deepEqual(fx.crumbs(null, "/home/me"), []);

// Up and down a level.
assert.equal(fx.parentOf("/home/me/code"), "/home/me");
assert.equal(fx.parentOf("/home/me/code/"), "/home/me");
assert.equal(fx.parentOf("/home"), "/");
assert.equal(fx.parentOf("/"), null);
assert.equal(fx.parentOf("C:\\Users\\x"), "C:\\Users");
assert.equal(fx.parentOf("C:\\Users"), "C:\\");
assert.equal(fx.parentOf("C:\\"), null);
assert.equal(fx.parentOf("C:/Users"), "C:/");
assert.equal(fx.parentOf(null), null);
assert.equal(fx.childOf("/home/me", "code"), "/home/me/code");
assert.equal(fx.childOf("/", "srv"), "/srv");
assert.equal(fx.childOf("C:\\Users", "x"), "C:\\Users\\x");
assert.equal(fx.childOf("C:\\", "Users"), "C:\\Users");

// Where it starts: the folder typed when it is a path, else the home.
assert.equal(fx.startOf(""), "~");
assert.equal(fx.startOf("code/infra"), "~");
assert.equal(fx.startOf("  ~/code  "), "~/code");
assert.equal(fx.startOf("~"), "~");
assert.equal(fx.startOf("/srv/x"), "/srv/x");
assert.equal(fx.startOf("C:\\code"), "C:\\code");
assert.equal(fx.startOf("/a\nb"), "~");

// Rows: ".." under the root only, hidden folders when asked.
const x = { path: "/home/me", dirs: [{ name: ".cache", hidden: true }, { name: "code", hidden: false }], hidden: false };
assert.deepEqual(fx.rowsOf(x).map((r) => r.name), ["..", "code"]);
assert.deepEqual(fx.rowsOf({ ...x, hidden: true }).map((r) => r.name), ["..", ".cache", "code"]);
assert.deepEqual(fx.rowsOf({ ...x, path: "/" }).map((r) => r.name), ["code"]);

// The spaces' folders of that machine, once each, the home ones ("") left out.
state.spaces = [{ machine: null, folder: "/home/me/code/a" }, { machine: "homelab", folder: "/srv/b" }, { machine: null, folder: "/home/me/code/a/" }, { machine: null, folder: "" }];
assert.deepEqual(fx.spaceFolders(null), ["/home/me/code/a"]);
assert.deepEqual(fx.spaceFolders("homelab"), ["/srv/b"]);

// PowerShell: the folder quoted (' doubled), the home fallback as asked.
assert.ok(fx.psList("C:\\it's", true).includes("$d = 'C:\\it''s'") && fx.psList("x", true).includes("if ($true)") && fx.psList("x", false).includes("if ($false)"));

// The sh listing, for real, on a scratch tree: spaces, quotes, a link to a folder, a file and a hidden folder.
const root = fs.mkdtempSync(path.join(tmp, "volchan-herd-tree-"));
for (const d of ["with space", "it's quoted", 'dq"name', "Beta", "alpha", ".hidden", "locked", "sub/deep"]) fs.mkdirSync(path.join(root, d), { recursive: true });
fs.writeFileSync(path.join(root, "file.txt"), "x");
fs.symlinkSync(path.join(root, "alpha"), path.join(root, "link-to-alpha"));
fs.symlinkSync(path.join(root, "file.txt"), path.join(root, "link-to-file"));
fs.symlinkSync(path.join(root, "gone"), path.join(root, "broken-link"));
const env = { ...process.env, HOME: root };
const list = (d, fb = "") => spawnSync("sh", ["-c", fx.LIST_SH, "sh", d, fb], { env, encoding: "utf8" });
const real = fs.realpathSync(root);
let r = list(root);
assert.equal(r.status, 0, r.stderr);
let got = fx.parseListing(r.stdout);
assert.equal(got.home, root);
assert.equal(fs.realpathSync(got.path), real);
assert.deepEqual(got.dirs.map((d) => `${d.hidden ? "h" : "d"}:${d.name}`), ["h:.hidden", "d:alpha", "d:Beta", 'd:dq"name', "d:it's quoted", "d:link-to-alpha", "d:locked", "d:sub", "d:with space"]);
// ~ and ~/… are the home's; a missing folder is 3, or the home with the fallback.
got = fx.parseListing(list("~/sub").stdout);
assert.deepEqual(got.dirs.map((d) => d.name), ["deep"]);
assert.equal(fx.parseListing(list("~").stdout).dirs.length, 9);
assert.equal(list(path.join(root, "nope")).status, 3);
assert.equal(list(path.join(root, "file.txt")).status, 3);
assert.equal(fs.realpathSync(fx.parseListing(list(path.join(root, "nope"), "1").stdout).path), real);
assert.deepEqual(fx.parseListing(list(path.join(root, "it's quoted")).stdout).dirs, []);
// An unreadable folder is 4 (root reads everything: skipped then).
if (process.getuid?.() !== 0) {
  fs.chmodSync(path.join(root, "locked"), 0o311);
  assert.equal(list(path.join(root, "locked")).status, 4);
  fs.chmodSync(path.join(root, "locked"), 0o755);
}
execFileSync("rm", ["-rf", root, dir]);
console.log("folders check: ok");
