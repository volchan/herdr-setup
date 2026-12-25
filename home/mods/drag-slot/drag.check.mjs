// Self-check of drag.js with a fake "herdr" and layout: node mods/drag-slot/drag.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert, URL or setTimeout types there)
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "drag-check-"));
fs.writeFileSync(path.join(dir, "herdr.mjs"), `
let store = {}; export let tree;
export const init = (t) => { tree = t; };
export const shared = (k) => store[k];
export const setShared = (k, v) => { store[k] = v; };
export const layout = () => tree;
const hide = (n, id) => { if (n.id === id) n.hidden = true; (n.children ?? []).forEach((c) => hide(c, id)); };
export const run = (cmd, a) => { if (cmd === "layout.hide") hide(tree, a.id); };
export const exec = async (_cmd, args) => { tree = JSON.parse(args[2]).layout; };`);
fs.writeFileSync(path.join(dir, "drag.mjs"), fs.readFileSync(new URL("./drag.js", import.meta.url), "utf8").replace('from "herdr"', 'from "./herdr.mjs"'));
const H = await import(path.join(dir, "herdr.mjs"));
const { dragPress, dragOver, dragDrop } = await import(path.join(dir, "drag.mjs"));

const b = (id) => ({ id, type: "block", content: { mod: id }, size: { px: 100 } });
H.init({ id: "root", type: "row", children: [
  { id: "right", type: "column", children: [b("stats"), b("ports")] },
  { id: "work", type: "column", children: [b("main")] },
  { id: "infos", type: "column", children: [b("calendar"), b("timesheet"), { ...b("project"), hidden: true }] },
] });
const ids = (col) => H.layout().children.find((c) => c.id === col).children.map((c) => c.id + (c.hidden ? "(h)" : ""));
const tick = () => new Promise((r) => setTimeout(r, 5));
const ev = (y, top, height, btn = "left") => ({ position: { x: 10, y }, bounds: { x: 0, y: top, width: 300, height }, pressed_button: btn });

dragPress("ports", "Ports", { position: { x: 10, y: 150 } });
dragOver("ports", ev(152, 100, 100)); await tick();
assert.equal(H.shared("drag"), undefined, "no drag under the threshold");
dragOver("ports", ev(160, 100, 100)); await tick();
assert.deepEqual(ids("right"), ["stats", "drag-slot", "ports(h)"]);
assert.deepEqual(ids("infos"), ["calendar", "timesheet", "project(h)"], "runtime hide kept");
dragOver("timesheet", ev(120, 100, 100)); await tick();
assert.deepEqual(ids("infos"), ["calendar", "drag-slot", "timesheet", "project(h)"], "upper half: before");
dragOver("main", ev(150, 0, 900)); await tick();
assert.deepEqual(ids("infos"), ["calendar", "drag-slot", "timesheet", "project(h)"], "not a side column");
H.setShared("drag", { ...H.shared("drag"), vh: 1000 });
dragOver("timesheet", ev(960, 900, 400)); await tick();
assert.deepEqual(ids("infos"), ["calendar", "timesheet", "drag-slot", "project(h)"], "visible lower half: after");
dragDrop(); await tick();
assert.deepEqual(ids("right"), ["stats"]);
assert.deepEqual(ids("infos"), ["calendar", "timesheet", "ports", "project(h)"]);
assert.equal(H.shared("drag"), null);
fs.rmSync(dir, { recursive: true });
console.log("drag.js ok");
