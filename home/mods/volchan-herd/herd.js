import { layout, appHome, window, readTextFile, writeTextFile } from "herdr";
import { MOD_ICON } from "./setup.js";

// Volchan's Herd's own constants and helpers, shared by main.js and its section files, and the shapes of the data it
// reads (setup.json, the catalogue, the doctor, the run file, the agents) as typedefs.

/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("herdr").ExecResult} ExecResult */

/**
 * setup.json: an installed copy's answers, written by configure.py (absent on the machine the setup is published from).
 * @typedef {object} SetupAnswers
 * @property {string} [source] the clone configure.py runs from
 * @property {string} [version]
 * @property {string} [lang] "fr" or "en"
 * @property {string[]} [agents] the agents this machine uses (setup/agents.json keys)
 * @property {string | null} [main_agent]
 * @property {string[]} [claude_accounts_off] Claude Code config folders left out of the setup
 * @property {string[]} [never] mods refused
 * @property {string[]} [later] mods put off
 * @property {string[]} [known] mods already offered
 * @property {string[]} [skip] mods offered, before "known" existed
 */

/**
 * What readSetup knows without the network, plus the backup of the config from before the setup.
 * @typedef {object} SetupLocal
 * @property {"install" | "source" | null} role an installed copy, the machine it is published from, or neither
 * @property {string | null} clone
 * @property {string | null} version
 * @property {SetupAnswers | null} answers
 * @property {string | null} [backup] the backup folder, when there is one
 */

/**
 * An optional mod of the catalogue (setup/mods.json "optional").
 * @typedef {object} CatalogueMod
 * @property {string} id
 * @property {string} [label]
 * @property {string} [label_en]
 * @property {string} [desc]
 * @property {string} [desc_en]
 * @property {string[][]} [needs] the tools it needs, each a list of alternatives
 * @property {string[]} [os] the systems it runs on (none: all)
 */

/** A mod as configure.py --doctor sees it. @typedef {{ id: string, installed: boolean, supported: boolean, missing: string[] }} DoctorMod */
/** configure.py --doctor's answer (the fields read here). @typedef {{ tools?: Record<string, unknown>, mods?: DoctorMod[] }} Doctor */
/** An agent the setup knows (setup/agents.json "agents"). @typedef {{ name: string, missing?: string[] }} AgentDef */
/** A mod's origin (home/upstream.json "mods"). @typedef {{ repo?: string }} ModOrigin */
/** An agent Herdr knows (programs.json entries with `run`), and whether it is installed on that machine. @typedef {import("herdr").Program & { run?: string[], installed?: boolean }} KnownAgent */
/** An agent icon's source: a KnownAgent, or a missing one drawn from its key. @typedef {Partial<KnownAgent>} AgentLike */
/** The agents chosen for a machine (setup.json, or shared "herd.agents" / "herd.machines"); none: chose none; later: put off. @typedef {{ agents?: string[], main?: string | null, none?: boolean, later?: boolean }} AgentChoice */
/** A Claude Code account (lib/claude-accounts.js claudeAccounts()). @typedef {{ dir: string, path: string, label: string, org: string | null, logged: boolean, expiresAt: number | null, mcp?: string }} ClaudeAccount */

/**
 * .setup-run.json: a detached `configure.py --add … --progress` run, as it writes it (and as this window starts it).
 * @typedef {object} SetupRun
 * @property {string[]} [mods]
 * @property {"running" | "done" | "failed"} state
 * @property {string} [step] "start", a download, then "install"
 * @property {string | null} [current] the mod handled now
 * @property {string[]} [fetched] the mods downloaded
 * @property {number} [started] the run's start (s), written by configure.py
 * @property {number} [at] the last write (s)
 * @property {string} [error]
 * @property {boolean} [seen] its end was shown
 */

/** The doctor and gh's sign-in, cached with the agents. @typedef {[Doctor | null, boolean | null]} DoctorStatus */
/** What the window remembers per machine (shared STATUS): the agents, then (here only) the doctor and gh. @typedef {[KnownAgent[] | null, DoctorStatus | null]} HerdStatus */

/** A layout node, as far as shownBlock reads it. @typedef {{ id?: string, type?: string, hidden?: boolean, active?: string, content?: { mod?: string, props?: Record<string, unknown> }, children?: LayoutNode[] }} LayoutNode */

/** @returns {string} */
export const runFile = () => `${appHome()}/.setup-run.json`;
// A run that stopped writing for 15 min died with its process (machine asleep, killed).
/** @param {SetupRun} run @returns {boolean} */
export const dead = (run) => run.state === "running" && Date.now() / 1000 - (run.at ?? 0) > 900;
// The last agents each machine reported, kept by Herdr's + menu (new-menu): shown at once while checked again.
export const KNOWN = "new-menu.agents";
export const STATUS = "volchan-herd.status";
export const GH_LOGIN = ["gh", "auth", "login", "-h", "github.com", "-s", "read:project"];
// The installed mods with a settings window, and the command that opens it (Volchan's Herd closes first). Each mod may
// publish "<mod>.summary" ({ text, todo }) for its row; without it the row shows the catalogue's description.
/** @type {Record<string, string>} */
export const SETTINGS_CMD = { "calendar-day": "calendar-day.setup", "stats-panel": "stats-panel.settings", timesheet: "timesheet.settings" };
// The prop of the block whose copy listens for "<mod>.<command>" (null: any copy).
/** @type {Record<string, string | null>} */
const LISTENER = { "calendar-day": "bar", "stats-panel": "bar", timesheet: null };
// A "<mod>.<command>" reaches shown copies only: whether the layout shows a block of that mod (with that prop).
/** @param {string} mod @param {string | null} prop @param {LayoutNode} [root] the layout (the shown one by default) @returns {boolean} */
export function shownBlock(mod, prop, root = /** @type {LayoutNode} */ (layout())) {
  /** @param {LayoutNode} n @returns {boolean} */
  const shown = (n) => {
    if (!n || n.hidden) return false;
    if (n.content?.mod === mod && (!prop || n.content.props?.[prop])) return true;
    const kids = n.children ?? [];
    return (n.type === "stack" ? kids.filter((c) => c.id === (n.active ?? kids[0]?.id)) : kids).some(shown);
  };
  return shown(root);
}
/** @param {string} cmd @returns {boolean} */
export const reachable = (cmd) => { const mod = cmd.split(".")[0]; return !(mod in LISTENER) || shownBlock(mod, LISTENER[mod]); };
// The sections, top to bottom, with their Lucide icons.
/** @typedef {"overview" | "agents" | "connections" | "browsers" | "claude" | "appearance" | "revive" | "mods" | "machines" | "backup"} Section */
/** @type {Record<Section, string>} */
export const SECTIONS = { overview: "house", agents: "bot", connections: "plug", browsers: "globe", claude: "key-round", appearance: "image", revive: MOD_ICON.revive, mods: "package", machines: "server", backup: "archive" };
export const CONNECTIONS = ["gh", "calendars", "sensors"];
// The window, clamped to the app less 40 px; under NARROW_W the sidebar keeps only its icons.
export const HERD_W = 960, SIDEBAR_W = 216, SIDEBAR_NARROW = 56, NARROW_W = 760;
// The sensor tools stats-panel reads, per system (its own table): missing ones make "Installer les capteurs".
/** @type {Record<string, string[]>} */
export const SENSOR_TOOLS = { macos: ["macmon", "ismc"], linux: ["sensors"], windows: ["lhm"] };

/** @returns {"mac" | "pc"} */
export const machineWord = () => (window()?.platform === "macos" ? "mac" : "pc");
// A command that couldn't run, as a failed one.
/** @param {unknown} e @returns {ExecResult} */
export const failure = (e) => ({ code: 1, stdout: "", stderr: String(/** @type {Error} */ (e)?.message ?? e) });
/** @param {string | null | undefined} url @returns {string} */
export const repoName = (url) => (url ?? "").replace(/^https?:\/\//, "").replace(/\.git$/, "");

// setup.json changed in place (lang), only if nobody wrote it meanwhile.
/** @param {(setup: SetupAnswers) => void | false} change @returns {Promise<void>} */
export async function editSetup(change) {
  const path = `${appHome()}/setup.json`, raw = await readTextFile(path).catch(() => /** @type {null} */ (null));
  /** @type {SetupAnswers | null} */
  let setup;
  try { setup = JSON.parse(raw); } catch { return; }
  if (!setup || change(setup) === false) return;
  await writeTextFile(path, `${JSON.stringify(setup, null, 2)}\n`, raw).catch(() => {});
}
