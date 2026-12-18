// Moves a side-column block by dragging its header, into either side column. The same file sits in
// every movable mod (mods can't import each other): edit mods/drag-slot/drag.js, then copy it over.
// The dragged block hides; a drag-slot block (a skeleton) stands where it will land and moves as the
// pointer crosses the other blocks, which reflow around it. The drag-slot mod ends the drag.
import { shared, setShared, layout, run, exec } from "herdr";

const COLUMNS = ["right", "infos"];
const SLOT = "drag-slot";
const THRESHOLD = 5;
let press = null;

const clone = (n) => JSON.parse(JSON.stringify(n));
function walk(n, f, parent = null) { f(n, parent); for (const c of n.children ?? []) walk(c, f, n); }
function locate(root, id) { let at = null; walk(root, (n, parent) => { if (n.id === id) at = { node: n, parent }; }); return at; }
const inColumn = (at) => Boolean(at?.parent && COLUMNS.includes(at.parent.id));
const remove = (at) => at.parent.children.splice(at.parent.children.indexOf(at.node), 1);

// layout.set saves to the layout file: runtime hides (a block hiding itself) are put back after, not saved.
// The tree is deeper than a mod's host call takes (16 levels), so it goes through the herdr-app CLI.
async function apply(tree, keepHidden = []) {
  const hidden = [];
  walk(tree, (n) => { if (n.hidden && !keepHidden.includes(n.id)) { hidden.push(n.id); delete n.hidden; } });
  await exec("herdr-app", ["do", "layout.set", JSON.stringify({ layout: tree })]).catch(() => {});
  for (const id of hidden) run("layout.hide", { id });
}

// One layout change at a time: moves wait while one is applied.
function change(d, tree) {
  setShared("drag", { ...d, busy: true });
  apply(tree, [d.id]).finally(() => { const cur = shared("drag"); if (cur) setShared("drag", { ...cur, busy: false }); });
}

// The block hides and a slot of its size takes its place.
function start(id, title, e) {
  const tree = clone(layout()), at = locate(tree, id);
  if (!inColumn(at)) return;
  const h = Math.round(e.bounds.height), w = Math.round(e.bounds.width);
  at.parent.children.splice(at.parent.children.indexOf(at.node), 0, { id: SLOT, type: "block", content: { mod: SLOT }, size: at.node.size?.weight ? at.node.size : { px: h }, min: 0 }); // a weighted block keeps its share
  at.node.hidden = true;
  change({ id, title, h, w, target: null, at: Date.now() }, tree);
}

// The slot goes before or after the hovered block: the half of its visible part the pointer is in
// (a block running past the window's bottom keeps a reachable lower half).
function move(d, id, e) {
  const bottom = Math.min(e.bounds.y + e.bounds.height, d.vh ?? Infinity);
  const after = e.position.y > (e.bounds.y + bottom) / 2;
  if (d.target?.id === id && d.target.after === after) return;
  const tree = clone(layout()), s = locate(tree, SLOT), at = locate(tree, id);
  if (!s || !inColumn(at)) return;
  remove(s);
  at.parent.children.splice(at.parent.children.indexOf(at.node) + (after ? 1 : 0), 0, s.node);
  change({ ...d, target: { id, after } }, tree);
}

// On the header: .on_mouse_down("left", (e) => dragPress(ID, "Title", e)).
export function dragPress(id, title, e) { press = { id, title, x: e.position.x, y: e.position.y }; }

// On the block's root: .on_mouse_move((e) => dragOver(ID, e)). Starts past a few px, then moves the slot.
export function dragOver(id, e) {
  const d = shared("drag");
  // A drag whose slot never came (the app closed mid-drag) is dropped.
  if (d && !d.busy && Date.now() - d.at > 3000 && !locate(layout(), SLOT)) return setShared("drag", null);
  if (d) return d.busy || d.id === id ? undefined : move(d, id, e);
  if (press?.id !== id) return;
  if (e.pressed_button !== "left") { press = null; return; }
  if (Math.hypot(e.position.x - press.x, e.position.y - press.y) < THRESHOLD) return;
  const { title } = press; press = null;
  start(id, title, e);
}

// The dragged block takes the slot's place (or the slot just goes, without a drag).
export function dragDrop() {
  const d = shared("drag");
  setShared("drag", null);
  const tree = clone(layout()), s = locate(tree, SLOT), src = d && locate(tree, d.id);
  if (!s) return;
  if (src) { remove(src); delete src.node.hidden; }
  s.parent.children.splice(s.parent.children.indexOf(s.node), 1, ...(src ? [src.node] : []));
  apply(tree);
}
