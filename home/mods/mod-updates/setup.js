import { exec, appHome, window, readTextFile } from "herdr";
import { lang } from "./i18n.js";

// The shared setup as Volchan's Herd and Mod updates read it: an installed copy (setup.json, written by its installer)
// runs its clone's configure.py; the machine it is published from (.publish-repo) runs the published version.
// The same file in both (mods can't import each other): edit lib/setup.js, then run bin/herdr-sync-helpers.

// The setup's name: never translated.
export const HERD = "Volchan's Herd";
export const windows = () => window()?.platform === "windows";

// The app's PATH, extended (not replaced): brew's folders on macOS/Linux, so gh, git and az are found from the app;
// snap, nix or ~/.local/bin tools stay found.
const PATH_SH = 'PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" exec "$@"';
export const tool = (cmd, args, opts) => (windows() ? exec(cmd, args, opts) : exec("sh", ["-c", PATH_SH, "sh", cmd, ...args], opts));
// -X utf8: output in UTF-8, not the Windows code page (accents in errors were garbled).
export const py = (script, args, timeout) => tool(windows() ? "python" : "python3", ["-X", "utf8", script, ...args], { timeout });

export const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } };
export const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
// A catalogue entry's label or desc in the language shown (setup/mods.json: label_en, desc_en).
export const loc = (m, k) => (lang() === "en" ? m[`${k}_en`] : null) ?? m[k];

// Each mod's Lucide icon, the same in every window that lists them.
export const MOD_ICON = { filetree: "folder-tree", "git-graph": "git-branch", "stats-panel": "cpu", "session-bar": "panel-bottom", "pull-requests": "git-pull-request",
  "gh-project": "square-kanban", "devpod-controls": "container", "port-forward": "arrow-right-left", "calendar-day": "calendar", timesheet: "clock", "auto-title": "type",
  revive: "rotate-ccw-clock", containers: "box" };

// What is known without the network: the answers (setup.json), the clone, the role, the version and the catalogue.
export async function readSetup() {
  const home = appHome();
  const answers = await readJson(`${home}/setup.json`);
  const publish = answers ? null : ((await readTextFile(`${home}/.publish-repo`).catch(() => null)) ?? "").trim() || null;
  const clone = answers?.source ?? publish;
  const catalogue = clone ? await readJson(`${clone}/setup/mods.json`) : null;
  const version = answers?.version ?? (clone ? ((await readTextFile(`${clone}/VERSION`).catch(() => null)) ?? "").trim() : null);
  return { role: answers ? "install" : publish ? "source" : null, clone, version, answers, catalogue: catalogue?.optional ?? [] };
}

// configure.py --doctor: { tools, mods: [{ id, installed, supported, missing, ... }] }, or null.
export async function readDoctor(clone) {
  if (!clone) return null;
  try { return JSON.parse((await py(`${clone}/setup/configure.py`, ["--doctor", "--home", appHome()], 60000)).stdout); } catch { return null; }
}
export const doctorMod = (doctor, id) => doctor?.mods?.find((m) => m.id === id) ?? null;
// Whether a catalogue mod runs here: the doctor's answer, else the catalogue's os list.
export const supported = (m, doctor) => doctorMod(doctor, m.id)?.supported ?? (!m.os?.length || m.os.includes(window()?.platform));
