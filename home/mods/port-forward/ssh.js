// The same file in filetree, file-viewer, port-forward and stats-panel (mods can't import each other).
// Machines' ssh targets, the Ports card's shared connection, and copies that never let a remote shell read a path.
import { exec, hc, home, window } from "herdr";

/** @typedef {import("herdr").ExecResult} ExecResult */
/**
 * @typedef {object} Machine one `hc machine ls --json` entry
 * @property {string} name
 * @property {string} target its ssh target
 * @property {string} state connected, connecting, disconnected…
 * @property {string} [id]
 * @property {string} [host]
 * @property {boolean} [temporary]
 * @property {string} [version] its herdr-core's
 */

/** @type {Map<string, string>} machine -> its ssh target */
const targets = new Map();
/**
 * `hc machine ls` (every machine, with its state); refreshes the targets sshTarget answers from.
 * @returns {Promise<Machine[]>}
 */
export async function machineList() {
  /** @type {Machine[]} */
  const list = JSON.parse((await hc(["machine", "ls", "--json"])).stdout).machines ?? [];
  for (const m of list) targets.set(m.name, m.target);
  return list;
}
/**
 * @param {string} name a machine
 * @returns {Promise<string | null>}
 */
export async function sshTarget(name) {
  if (!targets.has(name)) await machineList();
  return targets.get(name) ?? null;
}

// The ssh master port-forward keeps per machine.
/** @type {(name: string) => string} */
export const sockOf = (name) => `${home()}/.local/state/herdr-ports/${name.replace(/[^\w-]/g, "_")}.sock`;
// Windows' OpenSSH has no shared connections: ssh and scp exit 255 with a ControlPath there.
/** @type {(name: string) => string[]} */
export const masterOpts = (name) => (window()?.platform === "windows" ? [] : ["-o", `ControlPath=${sockOf(name)}`, "-o", "ControlMaster=no"]);
/** @type {(s: string) => string} a word sh reads as is */
export const shQuote = (s) => "'" + s.replace(/'/g, "'\\''") + "'";

// Through herdr-core: macOS keeps Downloads, Documents and Desktop closed to the window app. exec, not hc(): hc() stops
// after 30 s, a copy may take minutes.
/** @type {(args: string[]) => Promise<ExecResult>} */
const local = (args) => exec("hc", ["exec", "--timeout", "600", ...args], { timeout: 600000 });
// Before OpenSSH 9, scp hands remote paths to the remote shell (a space splits them, $(…) in a name runs).
// SFTP mode (-s) sends them as they are; without it, ssh runs cat or tar on a quoted path.
/** @type {Promise<boolean> | null} */
let sftp = null;
/** @type {() => Promise<boolean>} */
const hasSftp = () => (sftp ??= local(["scp", "-s"]).then((r) => /usage: scp \[-\w*s/.test(r.stderr), () => false));
// SFTP mode still expands * ? [ in a source path.
/** @type {(p: string) => string} */
const unglob = (p) => p.replace(/[[\]*?\\]/g, "\\$&");
const BASE = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10"];

/**
 * Remote file -> local file.
 * @param {string} on the machine (its shared connection)
 * @param {string} target its ssh target
 * @param {string} remote
 * @param {string} file
 * @returns {Promise<ExecResult>}
 */
export async function download(on, target, remote, file) {
  if (await hasSftp()) return local(["scp", "-s", "-q", ...BASE, ...masterOpts(on), `${target}:${unglob(remote)}`, file]);
  return local(["sh", "-c", 'f=$1; shift; ssh "$@" > "$f"', "sh", file, ...BASE, ...masterOpts(on), "--", target, `cat -- ${shQuote(remote)}`]);
}
/**
 * Local file or folder -> into a remote folder.
 * @param {string} on the machine (its shared connection)
 * @param {string} target its ssh target
 * @param {string} src
 * @param {string} dir
 * @returns {Promise<ExecResult>}
 */
export async function upload(on, target, src, dir) {
  if (await hasSftp()) return local(["scp", "-s", "-r", "-q", ...BASE, ...masterOpts(on), src, `${target}:${dir}/`]);
  const p = src.replace(/\\/g, "/").replace(/\/+$/, "");
  return local(["sh", "-c", 'cd "$1" && tar -cf - "./$2" | { shift 2; ssh "$@"; }', "sh", p.slice(0, p.lastIndexOf("/")) || "/", p.split("/").pop(),
    ...BASE, ...masterOpts(on), "--", target, `tar -C ${shQuote(dir)} -xf -`]);
}
