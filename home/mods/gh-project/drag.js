// Moves a side-column block by dragging its header, into either side column. The same file sits in
// every movable mod (mods can't import each other): edit lib/drag.js, then run bin/herdr-sync-helpers.
// The dragged block hides; a drag-slot block (a skeleton) stands where it will land and moves as the
// pointer crosses the other blocks, which reflow around it. The drag-slot mod ends the drag.
import { shared, setShared, layout, run, exec } from "herdr";

/** @typedef {import("gpui-kit").MouseMoveEvent} MouseMoveEvent */
/** @typedef {import("gpui-kit").MouseButtonEvent} MouseButtonEvent */
/**
 * @typedef {object} LayoutNode a node of layout()'s tree (what this file reads of it)
 * @property {string} [id]
 * @property {string} [type]
 * @property {{ mod: string }} [content]
 * @property {{ weight?: number, px?: number }} [size]
 * @property {number} [min]
 * @property {boolean} [hidden]
 * @property {LayoutNode[]} [children]
 */
/** @typedef {{ node: LayoutNode, parent: LayoutNode | null }} Located */
/**
 * @typedef {object} DragState shared "drag": the block being dragged
 * @property {string} id
 * @property {string} title
 * @property {number} h its height when the drag started
 * @property {number} w its width
 * @property {{ id: string, after: boolean } | null} target the block the slot sits next to
 * @property {number} at when the drag started (ms)
 * @property {boolean} [busy] a layout change is being applied
 * @property {number} [vh] the window's height (set by drag-slot)
 */

const COLUMNS = ["right", "infos"];
const SLOT = "drag-slot";
const THRESHOLD = 5;
/** @type {{ id: string, title: string, x: number, y: number } | null} */
let press = null;

/** @type {(n: LayoutNode) => LayoutNode} */
const clone = (n) => JSON.parse(JSON.stringify(n));
/**
 * @param {LayoutNode} n
 * @param {(n: LayoutNode, parent: LayoutNode | null) => void} f
 * @param {LayoutNode | null} [parent]
 */
function walk(n, f, parent = null) { f(n, parent); for (const c of n.children ?? []) walk(c, f, n); }
/**
 * @param {LayoutNode} root
 * @param {string} id
 * @returns {Located | null}
 */
function locate(root, id) { /** @type {Located | null} */ let at = null; walk(root, (n, parent) => { if (n.id === id) at = { node: n, parent }; }); return at; }
/** @type {(at: Located | null) => boolean} */
const inColumn = (at) => Boolean(at?.parent && COLUMNS.includes(at.parent.id));
/** @type {(at: Located) => LayoutNode[]} */
const remove = (at) => at.parent.children.splice(at.parent.children.indexOf(at.node), 1);

// layout.set saves to the layout file: runtime hides (a block hiding itself) are put back after, not saved.
// The tree is deeper than a mod's host call takes (16 levels), so it goes through the herdr-app CLI.
/**
 * @param {LayoutNode} tree
 * @param {string[]} [keepHidden] blocks whose hide is saved
 * @returns {Promise<void>}
 */
async function apply(tree, keepHidden = []) {
  /** @type {string[]} */
  const hidden = [];
  walk(tree, (n) => { if (n.hidden && !keepHidden.includes(n.id)) { hidden.push(n.id); delete n.hidden; } });
  await exec("herdr-app", ["do", "layout.set", JSON.stringify({ layout: tree })]).catch(() => {});
  for (const id of hidden) run("layout.hide", { id });
}

// One layout change at a time: moves wait while one is applied.
/**
 * @param {DragState} d
 * @param {LayoutNode} tree
 */
function change(d, tree) {
  setShared("drag", { ...d, busy: true });
  apply(tree, [d.id]).finally(() => { const cur = /** @type {DragState | null} */ (shared("drag")); if (cur) setShared("drag", { ...cur, busy: false }); });
}

// The block hides and a slot of its size takes its place.
/**
 * @param {string} id
 * @param {string} title
 * @param {MouseMoveEvent} e
 */
function start(id, title, e) {
  const tree = clone(/** @type {LayoutNode} */ (layout())), at = locate(tree, id);
  if (!inColumn(at)) return;
  const h = Math.round(e.bounds.height), w = Math.round(e.bounds.width);
  at.parent.children.splice(at.parent.children.indexOf(at.node), 0, { id: SLOT, type: "block", content: { mod: SLOT }, size: at.node.size?.weight ? at.node.size : { px: h }, min: 0 }); // a weighted block keeps its share
  at.node.hidden = true;
  change({ id, title, h, w, target: null, at: Date.now() }, tree);
}

// The slot goes before or after the hovered block: the half of its visible part the pointer is in
// (a block running past the window's bottom keeps a reachable lower half).
/**
 * @param {DragState} d
 * @param {string} id the hovered block
 * @param {MouseMoveEvent} e
 */
function move(d, id, e) {
  // gpui-kit.d.ts's ElementBounds loses Point's x and y; the runtime sends them.
  const b = /** @type {{ x: number, y: number, width: number, height: number }} */ (e.bounds);
  const bottom = Math.min(b.y + b.height, d.vh ?? Infinity);
  const after = e.position.y > (b.y + bottom) / 2;
  if (d.target?.id === id && d.target.after === after) return;
  const tree = clone(/** @type {LayoutNode} */ (layout())), s = locate(tree, SLOT), at = locate(tree, id);
  if (!s || !inColumn(at)) return;
  remove(s);
  at.parent.children.splice(at.parent.children.indexOf(at.node) + (after ? 1 : 0), 0, s.node);
  change({ ...d, target: { id, after } }, tree);
}

// On the header: .on_mouse_down("left", (e) => dragPress(ID, "Title", e)).
/**
 * @param {string} id
 * @param {string} title
 * @param {MouseButtonEvent} e
 */
export function dragPress(id, title, e) { press = { id, title, x: e.position.x, y: e.position.y }; }

// On the block's root: .on_mouse_move((e) => dragOver(ID, e)). Starts past a few px, then moves the slot.
/**
 * @param {string} id
 * @param {MouseMoveEvent} e
 * @returns {void}
 */
export function dragOver(id, e) {
  const d = /** @type {DragState | null} */ (shared("drag"));
  // A drag whose slot never came (the app closed mid-drag) is dropped.
  if (d && !d.busy && Date.now() - d.at > 3000 && !locate(/** @type {LayoutNode} */ (layout()), SLOT)) return setShared("drag", null);
  if (d) return d.busy || d.id === id ? undefined : move(d, id, e);
  if (press?.id !== id) return;
  if (e.pressed_button !== "left") { press = null; return; }
  if (Math.hypot(e.position.x - press.x, e.position.y - press.y) < THRESHOLD) return;
  const { title } = press; press = null;
  start(id, title, e);
}

// The dragged block takes the slot's place (or the slot just goes, without a drag).
/** @returns {void} */
export function dragDrop() {
  const d = /** @type {DragState | null} */ (shared("drag"));
  setShared("drag", null);
  const tree = clone(/** @type {LayoutNode} */ (layout())), s = locate(tree, SLOT), src = d && locate(tree, d.id);
  if (!s) return;
  if (src) { remove(src); delete src.node.hidden; }
  s.parent.children.splice(s.parent.children.indexOf(s.node), 1, ...(src ? [src.node] : []));
  apply(tree);
}
