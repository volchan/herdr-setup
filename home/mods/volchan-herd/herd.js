import { layout, appHome, window, readTextFile, writeTextFile } from "herdr";
import { MOD_ICON } from "./setup.js";
import { findAccount, sameAccount } from "./claude-accounts.js";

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
 * @property {string} [repo] the clone's public address (git remote origin), for the git clone command when it is gone
 * @property {string} [version]
 * @property {string} [lang] "fr" or "en"
 * @property {string[]} [agents] the agents this machine uses (setup/agents.json keys)
 * @property {string | null} [main_agent]
 * @property {string[]} [claude_accounts_off] Claude Code config folders left out of the setup
 * @property {string[]} [never] mods refused (an older version's Never: shown unchecked, never new)
 * @property {string[]} [later] mods seen in the Mods list (configure.py --later)
 * @property {string[]} [known] mods already offered or seen
 * @property {string[]} [skip] mods offered, before "known" existed
 * @property {boolean} [welcomed] the welcome showed (absent after a first install: the rail opens it once)
 */

/**
 * What readSetup knows without the network, plus the backup of the config from before the setup.
 * @typedef {object} SetupLocal
 * @property {"install" | "source" | null} role an installed copy, the machine it is published from, or neither
 * @property {string | null} clone
 * @property {string | null} version
 * @property {SetupAnswers | null} answers
 * @property {string | null} [backup] the backup folder, when there is one
 * @property {boolean} [cloneMissing] setup.json names a clone that is gone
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

/** A mod as configure.py --doctor sees it; recommended: pre-checked at the welcome. @typedef {{ id: string, installed: boolean, supported: boolean, missing: string[], recommended?: boolean }} DoctorMod */
/**
 * configure.py --doctor's answer (the fields read here): tools.outlook on Windows only, gh_auth only when gh is found.
 * @typedef {{ os?: string, tools?: Record<string, unknown>, gh_auth?: boolean, mods?: DoctorMod[] }} Doctor
 */
/** An agent the setup knows (setup/agents.json "agents"). @typedef {{ name: string, missing?: string[] }} AgentDef */
/** A mod's origin (home/upstream.json "mods"). @typedef {{ repo?: string }} ModOrigin */
/** An agent Herdr knows (programs.json entries with `run`), and whether it is installed on that machine. @typedef {import("herdr").Program & { run?: string[], installed?: boolean }} KnownAgent */
/** An agent icon's source: a KnownAgent, or a missing one drawn from its key. @typedef {Partial<KnownAgent>} AgentLike */
/** The agents chosen for this machine (setup.json, or shared "herd.agents"). @typedef {{ agents?: string[], main?: string | null }} AgentChoice */
/** A Claude Code account (lib/claude-accounts.js claudeAccounts()). @typedef {{ dir: string, path: string, label: string, org: string | null, logged: boolean, expiresAt: number | null, mcp?: string }} ClaudeAccount */

/**
 * .setup-run.json: a detached `configure.py --add|--remove … --progress` run, as it writes it (and as this window starts it).
 * @typedef {object} SetupRun
 * @property {string[]} [mods]
 * @property {string[]} [remove] the mods a --remove run takes out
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
// The installed mods with a settings window, opened directly (no block needed; Volchan's Herd makes way and the window's
// header links back): its width, a full height (maxDialogH) for the fixed ones, its props. Each mod may publish
// "<mod>.summary" ({ text, todo, state }) for its row; without it the row shows the catalogue's description.
/** @type {Record<string, { width: number, full?: boolean, props: Record<string, unknown> }>} */
export const SETTINGS_OPEN = { "calendar-day": { width: 640, full: true, props: { setup: true } }, "stats-panel": { width: 760, props: { settings: "local" } }, timesheet: { width: 640, full: true, props: { popup: "settings" } } };
// The prop of the block whose copy listens for "<mod>.<command>" (null: any copy): Overview's rows that run a command.
/** @type {Record<string, string | null>} */
const LISTENER = { "stats-panel": "bar" };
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
// The sections, top to bottom, with their Lucide icons; Revive is a page (its Mods row's Settings), not in the sidebar.
/** @typedef {"overview" | "mods" | "agents" | "rules" | "appearance" | "updates" | "general" | "revive"} Section */
/** @type {Record<Section, string>} */
export const SECTIONS = { overview: "house", mods: "package", agents: "bot", rules: "folder", appearance: "image", updates: "refresh-cw", general: "sliders-horizontal", revive: MOD_ICON.revive };
/** @type {Section[]} */
export const SIDEBAR = ["overview", "mods", "agents", "rules", "appearance", "updates", "general"];
// Older page names (islands-menu, revive, an older mod-updates) open the section that took them over.
/** @type {Record<string, Section>} */
export const PAGE_ALIAS = { browsers: "rules", claude: "rules", machines: "general", backup: "general", connections: "overview" };
/** @param {unknown} page @returns {Section} */
export const pageOf = (page) => {
  const own = (/** @type {object} */ o, /** @type {string} */ k) => Object.prototype.hasOwnProperty.call(o, k);
  const p = typeof page === "string" ? (own(PAGE_ALIAS, page) ? PAGE_ALIAS[page] : page) : "";
  return own(SECTIONS, p) ? /** @type {Section} */ (p) : "overview";
};
export const CONNECTIONS = ["gh", "calendars", "sensors"];
// The window, clamped to the app less 40 px; under NARROW_W the sidebar keeps only its icons.
export const HERD_W = 960, SIDEBAR_W = 216, SIDEBAR_NARROW = 56, NARROW_W = 760;
// The sensor tools stats-panel reads, per system (its own table): missing ones make "Installer les capteurs".
/** @type {Record<string, string[]>} */
export const SENSOR_TOOLS = { macos: ["macmon", "ismc"], linux: ["sensors"], windows: ["lhm"] };

// The word for the machine Herdr runs on: "ce Mac" / "ce PC" (Windows) / "cette machine" (Linux), as key suffixes.
/** @returns {"mac" | "pc" | "linux"} */
export const machineWord = () => {
  const p = window()?.platform;
  if (p === "macos") return "mac";
  return p === "windows" ? "pc" : "linux";
};
// How to install a tool, per system: a command to copy, or a page when no command is safe.
/** @type {Record<string, Record<string, { cmd?: string, url?: string }>>} */
export const INSTALL_HINT = {
  gh: { macos: { cmd: "brew install gh" }, windows: { cmd: "winget install GitHub.cli" }, linux: { url: "https://cli.github.com" } },
  az: { macos: { cmd: "brew install azure-cli" }, windows: { cmd: "winget install Microsoft.AzureCLI" }, linux: { url: "https://learn.microsoft.com/cli/azure/install-azure-cli-linux" } },
  devpod: { macos: { cmd: "brew install devpod" }, linux: { url: "https://devpod.sh/docs/getting-started/install" } },
};
/**
 * A mod's requirement line, from the doctor's real checks (never the catalogue's words): ok (found), later (to set
 * after the install) or missing (the checkbox stays off; cmd to copy or url to open for tool). key and vars: its text.
 * @typedef {{ tone: "ok" | "later" | "missing", key: string, vars?: Record<string, string>, tool?: string, cmd?: string, url?: string }} NeedLine
 */
/**
 * @param {{ id: string, needs?: string[][] }} mod a catalogue mod
 * @param {Doctor | null} doctor
 * @param {string} os the checked machine's system: macos, windows or linux
 * @param {string | null} [machine] the remote checked; none: this machine
 * @returns {NeedLine}
 */
export function needLine(mod, doctor, os, machine = null) {
  const tools = doctor?.tools ?? {}, word = { macos: "mac", windows: "pc" }[os] ?? "linux", on = machine ? { machine } : {};
  if (mod.id === "calendar-day") {
    if (os === "macos") return { tone: "ok", key: "need.cal.macos" };
    if (os === "windows") return tools.outlook ? { tone: "ok", key: "need.cal.outlook" } : { tone: "later", key: "need.cal.icalPc" };
    return { tone: "later", key: "need.cal.ical" };
  }
  /** @type {NeedLine} */
  let line = { tone: "ok", key: "need.none" };
  for (const alts of mod.needs ?? []) {
    const found = alts.filter((a) => tools[a]);
    if (!found.length) {
      const hint = alts.map((a) => ({ tool: a, ...INSTALL_HINT[a]?.[os] })).find((h) => h.cmd || h.url) ?? { tool: alts[0] };
      if (alts.length > 1) return { tone: "missing", key: machine ? "need.noneOfOn" : `need.noneOf.${word}`, vars: { a: alts[0], b: alts[1], ...on }, ...hint };
      return { tone: "missing", key: machine ? "need.absentOn" : `need.absent.${word}`, vars: { tool: alts[0], ...on }, ...hint };
    }
    if (line.tone !== "ok") continue;
    const tool = found.includes("gh") ? "gh" : found[0];
    if (tool === "gh" && doctor?.gh_auth === false) line = { tone: "later", key: "need.notSignedIn", vars: { tool } };
    else line = { tone: "ok", key: tool === "gh" && doctor?.gh_auth ? "need.signedIn" : "need.found", vars: { tool } };
  }
  return line;
}
/**
 * An installed mod's line in Mods: what the mod says of itself ("<mod>.summary"), GitHub's sign-in for the mods that read
 * it, else its description (text). todo: it needs the person (listed first, in the accent colour); act: its soft action.
 * @typedef {{ id: string, key?: string, text?: string, todo: boolean, act?: "settings" | "access" | "github" }} InstalledLine
 */
/**
 * @param {{ id: string, text: string }[]} mods the installed mods, each with its description
 * @param {{ summary: (id: string) => { text?: string, todo?: boolean, state?: string } | null, gh: boolean | null }} o gh: signed in (null: not asked)
 * @returns {InstalledLine[]} to-do first, else in the given order
 */
export function installedLines(mods, { summary, gh }) {
  const lines = mods.map(({ id, text }) => {
    const s = summary(id);
    /** @type {InstalledLine} */
    let line = { id, text, todo: false };
    if (id === "calendar-day" && s?.state === "denied") line = { id, key: "mods.calDenied", todo: true, act: "access" };
    else if (s?.text) line = { id, text: s.text, todo: Boolean(s.todo), ...(s.todo ? { act: /** @type {const} */ ("settings") } : {}) };
    else if ((id === "pull-requests" || id === "gh-project") && gh !== null) line = gh ? { id, key: "row.githubConnected", todo: false } : { id, key: "mods.githubOff", todo: true, act: "github" };
    return line;
  });
  return [...lines.filter((l) => l.todo), ...lines.filter((l) => !l.todo)];
}
// The welcome's checked mods: those that run here, aren't installed and lack nothing; the doctor's recommended ones
// unless a click there (choice) says otherwise.
/** @param {Doctor | null} doctor @param {Record<string, boolean>} choice @returns {string[]} */
export const welcomeChecked = (doctor, choice) => (doctor?.mods ?? [])
  .filter((d) => d.supported && !d.installed && !d.missing?.length && (choice[d.id] ?? Boolean(d.recommended))).map((d) => d.id);
// What follows the machine of a remote space and what stays on this one (General › Machines), from each mod's page:
// the blocks that read the space's machine, and Revive and the blocks that show this machine's data whatever the space.
export const FOLLOWS = { follows: ["stats-panel", "filetree", "git-graph", "session-bar", "containers", "pull-requests", "gh-project", "port-forward"],
  local: ["revive", "calendar-day", "devpod-controls", "timesheet"] };
/** @param {(id: string) => boolean} has a mod is installed @returns {{ follows: string[], local: string[] }} */
export const follows = (has) => ({ follows: FOLLOWS.follows.filter(has), local: FOLLOWS.local.filter(has) });
// The optional mods another machine's setup.json lists ("mods"; written before that field: known less skip), null
// without a readable one.
/** @param {string | null} raw @returns {string[] | null} */
export function setupMods(raw) {
  /** @type {{ mods?: unknown, known?: unknown, skip?: unknown } | null} */
  let s = null;
  try { s = JSON.parse(raw ?? ""); } catch { return null; }
  if (Array.isArray(s?.mods)) return s.mods.map(String);
  if (!Array.isArray(s?.known)) return null;
  const skip = new Set(Array.isArray(s.skip) ? s.skip : []);
  return s.known.map(String).filter((m) => !skip.has(m));
}
// "Same selection as {machine}" at the welcome: each mod offered here checked when that machine has it (welcomeChecked
// then leaves out what doesn't run here or lacks something).
/** @param {Doctor | null} doctor @param {string[]} mods @returns {Record<string, boolean>} */
export const likeChoice = (doctor, mods) => Object.fromEntries((doctor?.mods ?? []).map((d) => [d.id, mods.includes(d.id)]));
// Agents' line under Claude Code (this machine): a rule on a signed-out account first, then another tool that picks the
// account by folder (no rule yet), one account, several without rules, several with rules. dir: the account to name.
/** @typedef {{ kind: "out" | "way" | "one" | "none" | "rules", dir?: string, n?: number, rules?: number, tool?: string, hook?: boolean }} ClaudeLine */
/** @param {{ accounts: ClaudeAccount[], cfg: { default: string, rules: { dir: string }[] } | null, ways: { kind: string, tool: string, folders: unknown[] | null }[] }} here @returns {ClaudeLine | null} */
export function claudeLine({ accounts, cfg, ways }) {
  if (!cfg || !accounts.length) return null;
  const out = cfg.rules.filter((r) => r.dir && !findAccount(accounts, r.dir)?.logged);
  if (out.length) return { kind: "out", n: out.length, dir: out[0].dir };
  const way = ways.find((w) => ["direnv", "mise", "hook", "tool"].includes(w.kind) && w.folders?.length);
  if (way && !cfg.rules.length) return { kind: "way", tool: way.tool, hook: way.kind === "hook", n: way.folders.length };
  if (accounts.length === 1 && !cfg.rules.length) return { kind: "one", dir: accounts[0].dir };
  if (!cfg.rules.length) return { kind: "none", dir: cfg.default };
  return { kind: "rules", n: accounts.length, dir: cfg.default, rules: cfg.rules.length };
}
// The Claude part shows for a machine where Claude Code is installed, or a rules file exists (raw: the file as read,
// null when there is none, undefined while unread), or that a space's menu asked for.
/** @param {{ agents?: { key: string, installed?: boolean }[] | null, raw?: string | null, asked?: boolean }} m @returns {boolean} */
export const claudeHere = ({ agents, raw, asked }) => Boolean(asked) || typeof raw === "string" || Boolean(agents?.some((a) => a.key === "claude" && a.installed));
// The rule that keeps an account's "Setup settings" on (a rule uses it), else null.
/** @template {{ dir: string }} R @param {R[]} rules @param {string} dir @returns {R | null} */
export const setupLock = (rules, dir) => rules.find((r) => sameAccount(r.dir, dir)) ?? null;
// What Machines says of a remote machine: the agents installed there, from this window's check, else the last list
// Herdr's + menu kept. fresh: undefined while the check runs, null when it failed (stale: the machine didn't answer).
/** @param {KnownAgent[] | null | undefined} fresh @param {KnownAgent[] | null | undefined} cached @returns {{ names: string[] | null, stale: boolean }} */
export function machineAgents(fresh, cached) {
  const list = fresh ?? cached ?? null;
  return { names: list ? list.filter((a) => a.installed).map((a) => a.name) : null, stale: fresh === null };
}
// The config from before the setup: its folder, empty or not (a first install into an empty home leaves it empty), under
// its name or its older one; null when there is none (General's uninstall then says Herdr starts from its own settings).
/** @param {string} home the app's home @param {(path: string) => Promise<boolean>} isDir @returns {Promise<string | null>} */
export async function findBackup(home, isDir) {
  for (const name of ["backup-before-volchan-herd", "backup-avant-setup"]) if (await isDir(`${home}.${name}`)) return `${home}.${name}`;
  return null;
}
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
