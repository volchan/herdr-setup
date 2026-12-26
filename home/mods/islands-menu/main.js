// Context menus (Herdr's items). Opened as a popup with
// props { tab: "pane" | "tab" | "space" | "global", target }. Set as the islands layout's terminal_menu, it also
// opens on terminal right-clicks: copy, paste and select all first, then Herdr's own pane items.
// ↑/↓ move, Enter runs, Esc closes. An item is [label, command, args];
// a command "worktree" opens the worktree dialog instead, "branch-cleanup" the Clean up branches dialog (git spaces only),
// "browsers" and "claude" Volchan's Herd's Rules by folder page on the space's folder and machine (the rule is a folder on
// a machine: a space's id changes when reopened), its row open for editing or a new one prefilled; "claude" shows when
// that machine has Claude Code, with the account new agents there get.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay, theme, keys, window, spaces, panes, terminals, exec, checking, shared } from "herdr";
import { t as tr, loadStrings } from "./i18n.js";
import { readRules, ruleFor, claudeAccounts } from "./claude-accounts.js";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("herdr").SpaceInfo} SpaceInfo */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {[label: string, command: string, args: Record<string, any>]} Item a menu row; args: the command's, as Herdr takes them */
/** @typedef {{ tab?: string, target?: Record<string, any>, overlay?: string }} MenuProps the popup's props (target: what was clicked) */
/** The account new agents in the space get (its machine has rules by folder); out: known and not signed in. @typedef {{ label: string, out: boolean }} SpaceAccount */

// Where a space is now: its first terminal's live folder, else where it was made.
/** @param {SpaceInfo} s @returns {string} */
function place(s) {
  // SpaceInfo's `tabs` aren't in the host's type: a space carries its tabs at run time.
  const tabs = new Set((/** @type {{ tabs?: { id: string }[] }} */ (s).tabs ?? []).map((c) => c.id));
  return panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}

// A space's checkout: "main" (a repo's own), "linked" (a worktree), or null.
/** @param {string} folder @param {string | null} on its machine (null: this one) @returns {Promise<"main" | "linked" | null>} */
async function checkout(folder, on) {
  const r = await exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"], { cwd: folder, on });
  const [top, common] = r.stdout.trim().split("\n");
  if (r.code !== 0 || !common) return null;
  return common === `${top}/.git` ? "main" : "linked";
}

// Claude Code on a space's machine, from the agents list Herdr's + menu (or Volchan's Herd) last kept for it: known
// from the first frame, so "Claude account…" never appears under the pointer.
/** @param {string | null | undefined} machine @param {Record<string, { key: string, installed?: boolean }[]> | null} known @returns {boolean} */
function claudeKnown(machine, known) {
  return Boolean(known?.[machine ?? ""]?.some((a) => a.key === "claude" && a.installed));
}

/**
 * The menu's items for what was clicked: [label, command, args].
 * @param {MenuProps | null} p
 * @param {"main" | "linked" | null} git the space's checkout, once known
 * @param {boolean} [claude] its machine has Claude Code or rules by folder
 * @returns {Item[]}
 */
function items(p, git, claude = false) {
  p = p ?? {};
  const tg = p.target ?? {};
  switch (p.tab) {
    case "pane": {
      const all = terminals();
      const term = all.find((x) => x.address === tg.terminal);
      const parent = term?.parent && all.find((x) => x.address === term.parent);
      const inTab = panes().some((x) => x.pane === tg.pane);
      const toProgram = term?.labels?.["herdr.right-click"] === "program";
      // Casts: tsc widens the conditional spreads' rows to any[], not to Item.
      return /** @type {Item[]} */ ([
        // Always offered: the menu doesn't see a selection made before the right-click, terminal.copy does.
        ...(term ? [[tr("pane.copy"), "terminal.copy", {}]] : []),
        ...(term ? [[tr("pane.paste"), "terminal.paste", {}], [tr("pane.selectAll"), "terminal.select_all", { terminal: term.address }]] : []),
        ...(inTab ? [[tr("rename"), "pane.rename", { pane: tg.pane }], [tr("pane.splitRight"), "pane.split", { direction: "right", pane: tg.pane }], [tr("pane.splitDown"), "pane.split", { direction: "down", pane: tg.pane }], [tr("pane.zoom"), "pane.zoom", { pane: tg.pane }]] : []),
        ...(term ? [toProgram ? [tr("pane.menuClicks"), "terminal.right_click", { terminal: term.address, to: "menu" }] : [tr("pane.programClicks"), "terminal.right_click", { terminal: term.address, to: "program" }]] : []),
        ...(parent ? [[tr("pane.sendBack", { name: parent.name || parent.address }), "terminal.park", { terminal: term.address }]] : []),
        ...(inTab ? [[tr("pane.close"), "pane.close", { pane: tg.pane }]] : []),
      ]);
    }
    case "tab":
      return [
        [tr("rename"), "tab.rename", { id: tg.id }],
        [tr("tab.new"), "tab.new", { space: tg.space }],
        [tr("tab.close"), "tab.close", { id: tg.id }],
      ];
    case "space":
      return /** @type {Item[]} */ ([
        [tr("rename"), "space.rename", { id: tg.id }],
        ...(git ? [[tr("space.newWorktree"), "worktree", { space: tg.id, action: "new" }], [tr("space.openWorktree"), "worktree", { space: tg.id, action: "open" }]] : []),
        ...(git === "linked" ? [[tr("space.removeWorktree"), "worktree", { space: tg.id, action: "remove" }]] : []),
        ...(git ? [[tr("space.cleanBranches"), "branch-cleanup", { space: tg.id }]] : []),
        [tr("space.browser"), "browsers", { space: tg.id }],
        ...(claude ? [[tr("space.claude"), "claude", { space: tg.id }]] : []),
        [tr("space.close"), "space.close", { id: tg.id }],
      ]);
    default:
      return [];
  }
}

// Volchan's Herd on its Rules by folder page, as its other openers size it (960 x 720, less 40 px than the app); claude:
// opened from the account item, the Claude column shows even before that machine's agents are known.
/** @param {string} id the space's @param {boolean} [claude] @returns {void} */
function openBrowsers(id, claude = false) {
  const s = spaces().find((x) => x.id === id);
  if (!s) return;
  const v = /** @type {{ width: number, height: number } | null} */ (shared("app.viewport")) ?? { width: 1440, height: 900 }, width = Math.min(960, v.width - 40);
  const prefill = { folder: place(s) || "~", machine: s.machine ?? null, space: s.name, claude };
  openOverlay({ mod: "volchan-herd", kind: "dialog", width, height: Math.min(720, v.height - 40), props: { page: "rules", prefill, width } });
}

/** @type {Record<string, string>} command -> this mod's own icon */
const OWN_ICONS = { "terminal.copy": "copy", "terminal.paste": "clipboard-paste", "terminal.select_all": "text-select", browsers: "globe", claude: "key-round", "branch-cleanup": "eraser" };

/** @param {string} command @param {Record<string, any>} [args] @returns {string} the icon's path */
function menuIcon(command, args) {
  if (OWN_ICONS[command]) return `mods/islands-menu/${OWN_ICONS[command]}.svg`;
  const name = command.endsWith(".close") ? "x" : command.endsWith(".rename") ? "square-pen" : command.endsWith(".new") ? "plus" : command === "worktree" ? "git-branch" : command === "app.help" ? "terminal" : command === "app.theme" ? "settings" : command === "pane.split" ? (args?.direction === "down" ? "panel-bottom" : "panel-right") : command === "pane.zoom" ? "square" : "terminal";
  return `mods/workspace-chrome/${name}.svg`;
}

// A GPUI keystroke list ("cmd-shift-p g") as shown: ⌘⇧P, G on macOS, "Ctrl ⇧ P" elsewhere.
/** @param {string | undefined} keys @param {boolean} mac @returns {string} */
function formatShortcut(keys, mac) {
  /** @type {Record<string, string>} */
  const labels = mac
    ? { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" }
    : { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
  const modifier = new Map([
    ["ctrl", "control"], ["alt", "alt"], ["shift", "shift"], ["fn", "function"],
    ["cmd", "platform"], ["super", "platform"], ["win", "platform"],
    ["secondary", mac ? "platform" : "control"],
  ]);
  const keyLabels = new Map([...Object.entries(labels), ["escape", "Esc"], ["pageup", "Page Up"], ["pagedown", "Page Down"]]);
  /** @param {string} text */
  const lowerAscii = text => text.replace(/[A-Z]/g, letter => letter.toLowerCase());

  return (keys ?? "").split(/\p{White_Space}+/u).filter(Boolean).map(stroke => {
    const parts = stroke.split("-");
    /** @type {Set<string>} */
    const held = new Set();
    /** @type {string | undefined} */
    let key;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const lower = lowerAscii(part);
      const mod = modifier.get(lower);
      if (mod) {
        held.add(mod);
      } else if (i === parts.length - 1) {
        if (/^[A-Z]$/.test(part)) held.add("shift");
        key = lower;
      } else if (parts[i + 1] === "" && stroke.endsWith("-")) {
        key = "-";
        break;
      } else if (parts[i + 1].length > 1 && parts[i + 1].startsWith(">")) {
        key = part;
        i++;
      } else {
        return stroke;
      }
    }
    // A modifier-only stroke presses the first held key in GPUI's priority order.
    if (key === undefined) {
      key = ["shift", "control", "alt", "platform", "function"].find(mod => held.has(mod));
      if (key === undefined) return stroke;
      held.delete(key);
    }
    const first = [...key][0] ?? "";
    const label = keyLabels.get(key) ?? first.toUpperCase() + key.slice(first.length);
    return [...Object.keys(labels).filter(mod => held.has(mod)).map(mod => labels[mod]), label].join(mac ? "" : " ");
  }).join(", ");
}

// The key bound to a command, for the hint on the right.
/** @param {string} name @param {Record<string, any>} [args] @returns {string} */
function shortcut(name, args) {
  // `pane.split:right` binds pane.split with { direction: "right" }.
  const value = args && Object.values(args)[0];
  const k = keys().find((b) => b.section === "global" && (b.action === name || b.action === `${name}:${value}`));
  return formatShortcut(k?.keys, window()?.platform === "macos");
}

export default class Menu extends View {
  /** @param {import("gpui-shell").Props} _props @param {AsyncContext} cx */
  init(_props, cx) {
    /** @type {number} the selected row */
    this.at = Math.max(0, items(props(), null).findIndex((it) => it[1]));
    /** @type {SpaceAccount | null} the space's Claude account, once its machine's rules are read */
    this.claude = null;
    /** @type {boolean} the space's machine has Claude Code (cached agents list) */
    this.claudeHere = false;
    /** @type {"main" | "linked" | null} the space's checkout, once known */
    this.git = null;
    /** @type {number | undefined} when the worktree rows appeared */
    this.shiftedAt = undefined;
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (!checking()) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    const p = /** @type {MenuProps | null} */ (props());
    const space = p?.tab === "space" && spaces().find((s) => s.id === p.target?.id);
    const folder = space && place(space);
    if (space) this.claudeHere = claudeKnown(space.machine, /** @type {Record<string, { key: string, installed?: boolean }[]> | null} */ (shared("new-menu.agents")));
    if (folder)
      cx.spawn(async (cx) => {
        this.git = await checkout(folder, space.machine).catch(() => /** @type {null} */ (null));
        if (this.git) this.shiftedAt = Date.now(); // rows just moved under the pointer
        cx.notify();
      });
    // Never waited for: the row comes when the rules are read. Accounts are asked of this machine only (a remote one
    // shows the rule's label).
    if (folder && !checking())
      cx.spawn(async (cx) => {
        const { raw, cfg } = await readRules({ on: space.machine });
        if (raw === null) return;
        const hit = ruleFor(cfg, folder);
        const [a] = space.machine ? [] : await claudeAccounts({ dirs: [hit.dir], timeout: 20000 });
        this.claude = { label: a?.label ?? hit.rule?.label ?? (hit.dir ? hit.dir.split(/[\\/]/).pop() : tr("space.claudeDefault")), out: a ? !a.logged : false };
        this.shiftedAt = Date.now();
        cx.notify();
      });
  }

  /**
   * Runs item i: Herdr's command, or one of the dialogs the menu opens.
   * @param {number} i
   * @param {Context} cx
   * @returns {void}
   */
  choose(i, cx) {
    // A click or Enter right after the worktree rows appeared was aimed at the row that moved away.
    if (Date.now() - (this.shiftedAt ?? 0) < 400) return;
    const it = items(props(), this.git, this.claudeHere || Boolean(this.claude))[i];
    if (!it?.[1]) return;
    closeOverlay(props()?.overlay);
    // Copy and paste act on the focused terminal: the clicked one is focused first.
    const term = props()?.target?.terminal;
    if ((it[1] === "terminal.copy" || it[1] === "terminal.paste") && term) cx.spawn(async () => { await run("pane.focus", { terminal: term }); await run(it[1], {}); });
    else if (it[1] === "browsers") openBrowsers(it[2].space);
    else if (it[1] === "claude") openBrowsers(it[2].space, true);
    else if (it[1] === "branch-cleanup") {
      const vw = /** @type {{ width?: number } | null} */ (shared("app.viewport"))?.width ?? 1440, width = Math.max(640, Math.min(960, vw - 80));
      openOverlay({ mod: "branch-cleanup", kind: "dialog", width, props: { ...it[2], width } });
    }
    else if (it[1] === "worktree") openOverlay({ mod: "worktree", kind: "dialog", ...(it[2].action === "open" ? { width: 560, height: 480 } : { width: 440, height: 260 }), props: it[2] });
    else run(it[1], it[2]);
  }

  /** @param {Context} cx @returns {Element} */
  render(cx) {
    const t = /** @type {Theme} */ (theme());
    const list = items(props(), this.git, this.claudeHere || Boolean(this.claude));
    return v_flex()
      .id("menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(5)
      .bg(t.popover)
      .text_size(12.5)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % list.length;
        else if (e.key === "up") this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "enter") this.choose(this.at, cx);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.notify();
      })
      .children(
        list.map((it, i) =>
          v_flex()
            .when(i > 0 && (it[1].endsWith(".close") || it[1] === "browsers" || (it[1] === "pane.rename" && list[i - 1][1].startsWith("terminal.")) || it[1] === "app.help" || (it[1] === "app.theme" && list[i - 1][1] !== "app.theme")), el => el.child(div().mx(6).my(4).h(1).bg(`${t.foreground}14`)))
            .child(h_flex()
            .id(`mi-${i}`)
            .h(28)
            .px(10)
            .gap(9)
            .rounded(7)
            .items_center()
            .text_color(it[1].endsWith(".close") ? t.ansi1 : it[1] ? t.foreground : t.dim)
            .when(i === this.at && Boolean(it[1]), (el) => el.bg(it[1].endsWith(".close") ? `${t.ansi1}1a` : `${t.accent}26`))
            .when(Boolean(it[1]), (el) => el.hover((s) => s.bg(it[1].endsWith(".close") ? `${t.ansi1}1a` : `${t.accent}26`)))
            .on_click((_e, cx) => this.choose(i, cx))
            .child(svg(menuIcon(it[1], it[2])).size(14).flex_none().text_color(it[1].endsWith(".close") ? t.ansi1 : t.muted))
            .child(div().flex_1().min_w(0).truncate().child(it[0]))
            .when(it[1] === "claude" && Boolean(this.claude), (el) => el.child(div().flex_none().max_w(150).truncate().text_size(11.5)
              .text_color(this.claude.out ? t.ansi3 : t.dim).child(this.claude.out ? tr("space.claudeOut", { account: this.claude.label }) : this.claude.label)))
            .when(Boolean(shortcut(it[1], it[2])), (el) => el.child(div().flex_none().px(5).rounded(5).border_1().border_color(`${t.foreground}24`)
              .font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim).child(shortcut(it[1], it[2]))))),
        ),
      );
  }
}
