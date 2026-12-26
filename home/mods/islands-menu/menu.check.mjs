// Self-check of the shortcut hint (GPUI keystrokes as shown) and the row icons: node mods/islands-menu/menu.check.mjs
// @ts-nocheck: a Node script (fs, assert, import.meta.url), not Herdr runtime code: the mod's jsconfig has no Node types.
import fs from "fs"; import assert from "assert";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const pull = (re, name, ...deps) => new Function(...deps.map(([n]) => n), `${re.exec(src)[0]}; return ${name};`)(...deps.map(([, v]) => v));
const formatShortcut = pull(/function formatShortcut[\s\S]*?\n}\n/, "formatShortcut");
const OWN_ICONS = pull(/const OWN_ICONS = .*;/, "OWN_ICONS");
const menuIcon = pull(/function menuIcon[\s\S]*?\n}\n/, "menuIcon", ["OWN_ICONS", OWN_ICONS]);

assert.equal(formatShortcut("cmd-shift-p", true), "⇧⌘P", "modifiers in GPUI's order, then the key");
assert.equal(formatShortcut("cmd-shift-p", false), "⇧ Super P");
assert.equal(formatShortcut("ctrl-alt-t", false), "Ctrl Alt T");
assert.equal(formatShortcut("secondary-w", true), "⌘W", "secondary: cmd on macOS");
assert.equal(formatShortcut("secondary-w", false), "Ctrl W", "secondary: ctrl elsewhere");
assert.equal(formatShortcut("cmd-P", true), "⇧⌘P", "an uppercase letter holds shift");
assert.equal(formatShortcut("cmd--", true), "⌘-", "the minus key");
assert.equal(formatShortcut("escape", false), "Esc");
assert.equal(formatShortcut("pageup", true), "Page Up");
assert.equal(formatShortcut("cmd-k cmd-s", true), "⌘K, ⌘S", "a sequence");
assert.equal(formatShortcut("shift", true), "⇧", "a modifier alone");
assert.equal(formatShortcut("weird-thing-k", true), "weird-thing-k", "not understood: shown as is");
assert.equal(formatShortcut(undefined, true), "");
assert.equal(formatShortcut("", false), "");

assert.equal(menuIcon("terminal.copy"), "mods/islands-menu/copy.svg");
assert.equal(menuIcon("branch-cleanup"), "mods/islands-menu/eraser.svg");
assert.equal(menuIcon("claude"), "mods/islands-menu/key-round.svg");
assert.equal(menuIcon("space.close"), "mods/workspace-chrome/x.svg");
assert.equal(menuIcon("tab.rename"), "mods/workspace-chrome/square-pen.svg");
assert.equal(menuIcon("pane.split", { direction: "down" }), "mods/workspace-chrome/panel-bottom.svg");
assert.equal(menuIcon("pane.split", { direction: "right" }), "mods/workspace-chrome/panel-right.svg");
assert.equal(menuIcon("worktree"), "mods/workspace-chrome/git-branch.svg");
assert.equal(menuIcon("something.else"), "mods/workspace-chrome/terminal.svg");
// "Claude account…": Claude Code in the cached agents list of the space's machine ("" = this one).
const claudeKnown = pull(/function claudeKnown[\s\S]*?\n}\n/, "claudeKnown");
const known = { "": [{ key: "claude", installed: true }], "build-box": [{ key: "codex", installed: true }, { key: "claude", installed: false }] };
assert.ok(claudeKnown(null, known) && claudeKnown(undefined, known));
assert.ok(!claudeKnown("build-box", known) && !claudeKnown("homelab", known) && !claudeKnown(null, null));
// Both space items open Volchan's Herd's Rules by folder page on the space's folder.
const opener = /function openBrowsers[\s\S]*?\n}\n/.exec(src)[0];
assert.ok(opener.includes('page: "rules"') && opener.includes("prefill"), "the space items open the rules page");
for (const name of Object.values(OWN_ICONS)) assert.ok(fs.existsSync(new URL(`./${name}.svg`, import.meta.url)), name);
console.log("menu check: ok");
