import { exec, appHome, window, readTextFile } from "herdr";
import { lang } from "./i18n.js";

// The shared setup as Volchan's Herd and Mod updates read it: an installed copy (setup.json, written by its installer)
// runs its clone's configure.py; the machine it is published from (.publish-repo) runs the published version.
// The same file in both (mods can't import each other): edit lib/setup.js, then run bin/herdr-sync-helpers.

/** @typedef {import("herdr").ExecResult} ExecResult */
/** @typedef {Parameters<typeof exec>[2]} ExecOptions */
/**
 * @typedef {{ id: string, label?: string, desc?: string, label_en?: string, desc_en?: string, os?: string[], [k: string]: unknown }} CatalogueMod
 * an optional mod of setup/mods.json
 */
/** @typedef {{ id: string, installed: boolean, supported: boolean, missing: string[] }} DoctorMod a mod as configure.py --doctor sees it */
/** @typedef {{ id: string, installed?: boolean, supported?: boolean, missing?: string[] }} DoctorModRead what doctorMod reads of a mod (each mod has its own Doctor type) */
/** @typedef {{ tools?: Record<string, unknown>, mods: DoctorMod[] }} Doctor configure.py --doctor's answer (the fields read here) */
/**
 * @typedef {{ source?: string, version?: string, lang?: string, [k: string]: any }} SetupAnswers setup.json, written by
 * the installer (any: each mod reads the answers it knows)
 */
/**
 * @typedef {object} SetupLocal what readSetup knows without the network
 * @property {"install" | "source" | null} role an installed copy, the machine it is published from, or neither
 * @property {string | null} clone
 * @property {string | null} version
 * @property {SetupAnswers | null} answers
 * @property {CatalogueMod[]} catalogue
 * @property {boolean} cloneMissing setup.json names a clone whose configure.py can't be read (moved or deleted)
 */

// The setup's name: never translated.
export const HERD = "Volchan's Herd";
/** @returns {boolean} */
export const windows = () => window()?.platform === "windows";

// The app's PATH, extended (not replaced): brew's folders on macOS/Linux, so gh, git and az are found from the app;
// snap, nix or ~/.local/bin tools stay found.
const PATH_SH = 'PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" exec "$@"';
/** @type {(cmd: string, args: string[], opts?: ExecOptions) => Promise<ExecResult>} */
export const tool = (cmd, args, opts) => (windows() ? exec(cmd, args, opts) : exec("sh", ["-c", PATH_SH, "sh", cmd, ...args], opts));
// -X utf8: output in UTF-8, not the Windows code page (accents in errors were garbled).
/** @type {(script: string, args: string[], timeout?: number) => Promise<ExecResult>} */
export const py = (script, args, timeout) => tool(windows() ? "python" : "python3", ["-X", "utf8", script, ...args], { timeout });

/** @type {(path: string) => Promise<any>} parsed JSON (any: the caller knows its shape), null when missing or broken */
export const readJson = async (path) => { try { return JSON.parse(await readTextFile(path)); } catch { return null; } };
/** @type {(r: ExecResult) => string} */
export const lastLine = (r) => (r.stderr || r.stdout).trim().split("\n").pop();
// A catalogue entry's label or desc in the language shown (setup/mods.json: label_en, desc_en).
/** @type {(m: CatalogueMod, k: "label" | "desc") => string} */
export const loc = (m, k) => /** @type {string} */ ((lang() === "en" ? m[`${k}_en`] : null) ?? m[k]);

// Each mod's Lucide icon, the same in every window that lists them.
/** @type {Record<string, string>} */
export const MOD_ICON = { filetree: "folder-tree", "git-graph": "git-branch", "stats-panel": "cpu", "session-bar": "panel-bottom", "pull-requests": "git-pull-request",
  "gh-project": "square-kanban", "devpod-controls": "container", "port-forward": "arrow-right-left", "calendar-day": "calendar", timesheet: "clock", "auto-title": "type",
  revive: "rotate-ccw-clock", containers: "box" };

/**
 * What is known without the network: the answers (setup.json), the clone, the role, the version and the catalogue.
 * @returns {Promise<SetupLocal>}
 */
export async function readSetup() {
  const home = appHome();
  const answers = await readJson(`${home}/setup.json`);
  const publish = answers ? null : ((await readTextFile(`${home}/.publish-repo`).catch(() => /** @type {null} */ (null))) ?? "").trim() || null;
  const clone = answers?.source ?? publish;
  const catalogue = clone ? await readJson(`${clone}/setup/mods.json`) : null;
  const version = answers?.version ?? (clone ? ((await readTextFile(`${clone}/VERSION`).catch(() => /** @type {null} */ (null))) ?? "").trim() : null);
  const cloneMissing = Boolean(answers?.source) && !(await readTextFile(`${answers.source}/setup/configure.py`).catch(() => /** @type {null} */ (null)));
  return { role: answers ? "install" : publish ? "source" : null, clone, version, answers, catalogue: catalogue?.optional ?? [], cloneMissing };
}

/**
 * configure.py --doctor: { tools, mods: [{ id, installed, supported, missing, ... }] }, or null.
 * @param {string | null} clone
 * @returns {Promise<Doctor | null>}
 */
export async function readDoctor(clone) {
  if (!clone) return null;
  try { return JSON.parse((await py(`${clone}/setup/configure.py`, ["--doctor", "--home", appHome()], 60000)).stdout); } catch { return null; }
}
/** @type {(doctor: { mods?: DoctorModRead[] } | null, id: string) => DoctorModRead | null} */
export const doctorMod = (doctor, id) => doctor?.mods?.find((m) => m.id === id) ?? null;
// Whether a catalogue mod runs here: the doctor's answer, else the catalogue's os list.
/** @type {(m: { id: string, os?: string[] }, doctor: { mods?: { id: string, supported?: boolean }[] } | null) => boolean} */
export const supported = (m, doctor) => doctorMod(doctor, m.id)?.supported ?? (!m.os?.length || m.os.includes(window()?.platform));
