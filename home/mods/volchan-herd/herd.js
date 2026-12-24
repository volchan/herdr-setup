import { layout, appHome, window, readTextFile, writeTextFile } from "herdr";
import { MOD_ICON } from "./setup.js";

// Volchan's Herd's own constants and helpers, shared by main.js and its section files.

export const runFile = () => `${appHome()}/.setup-run.json`;
// A run that stopped writing for 15 min died with its process (machine asleep, killed).
export const dead = (run) => run.state === "running" && Date.now() / 1000 - (run.at ?? 0) > 900;
// The last agents each machine reported, kept by Herdr's + menu (new-menu): shown at once while checked again.
export const KNOWN = "new-menu.agents";
export const STATUS = "volchan-herd.status";
export const GH_LOGIN = ["gh", "auth", "login", "-h", "github.com", "-s", "read:project"];
// The installed mods with a settings window, and the command that opens it (Volchan's Herd closes first). Each mod may
// publish "<mod>.summary" ({ text, todo }) for its row; without it the row shows the catalogue's description.
export const SETTINGS_CMD = { "calendar-day": "calendar-day.setup", "stats-panel": "stats-panel.settings", timesheet: "timesheet.settings" };
// The prop of the block whose copy listens for "<mod>.<command>" (null: any copy).
const LISTENER = { "calendar-day": "bar", "stats-panel": "bar", timesheet: null };
// A "<mod>.<command>" reaches shown copies only: whether the layout shows a block of that mod (with that prop).
function shownBlock(mod, prop) {
  const shown = (n) => {
    if (!n || n.hidden) return false;
    if (n.content?.mod === mod && (!prop || n.content.props?.[prop])) return true;
    const kids = n.children ?? [];
    return (n.type === "stack" ? kids.filter((c) => c.id === (n.active ?? kids[0]?.id)) : kids).some(shown);
  };
  return shown(layout());
}
export const reachable = (cmd) => { const mod = cmd.split(".")[0]; return !(mod in LISTENER) || shownBlock(mod, LISTENER[mod]); };
// The sections, top to bottom, with their Lucide icons.
export const SECTIONS = { overview: "house", agents: "bot", connections: "plug", browsers: "globe", appearance: "image", revive: MOD_ICON.revive, mods: "package", machines: "server", backup: "archive" };
export const CONNECTIONS = ["gh", "calendars", "sensors"];
// The window, clamped to the app less 40 px; under NARROW_W the sidebar keeps only its icons.
export const HERD_W = 960, SIDEBAR_W = 216, SIDEBAR_NARROW = 56, NARROW_W = 760;
// The sensor tools stats-panel reads, per system (its own table): missing ones make "Installer les capteurs".
export const SENSOR_TOOLS = { macos: ["macmon", "ismc"], linux: ["sensors"], windows: ["lhm"] };

export const machineWord = () => (window()?.platform === "macos" ? "mac" : "pc");
// A command that couldn't run, as a failed one.
export const failure = (e) => ({ code: 1, stderr: String(e?.message ?? e) });
export const repoName = (url) => (url ?? "").replace(/^https?:\/\//, "").replace(/\.git$/, "");

// setup.json changed in place (lang), only if nobody wrote it meanwhile.
export async function editSetup(change) {
  const path = `${appHome()}/setup.json`, raw = await readTextFile(path).catch(() => null);
  let setup;
  try { setup = JSON.parse(raw); } catch { return; }
  if (!setup || change(setup) === false) return;
  await writeTextFile(path, `${JSON.stringify(setup, null, 2)}\n`, raw).catch(() => {});
}
