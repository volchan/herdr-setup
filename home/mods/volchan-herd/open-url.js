// Links open through bin/herdr-open-url: the browser Volchan's Herd › Rules by folder chose for where they come from (a folder
// on a machine, a kind of link). The same file in every mod that opens links (mods can't import each other): edit
// lib/open-url.js, then run bin/herdr-sync-helpers.
import { exec, appHome, window } from "herdr";

/** @typedef {import("herdr").ExecResult} ExecResult */

// The app's PATH, extended with brew's folders on macOS/Linux, where node often is.
const PATH_SH = 'PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" exec "$@"';

/**
 * herdr-open-url with these arguments, run by node (argv only, no shell sees them).
 * @param {string[]} args
 * @param {number} [timeout] ms
 * @returns {Promise<ExecResult>}
 */
export function openUrlTool(args, timeout = 30000) {
  const argv = [`${appHome()}/bin/herdr-open-url`, ...args];
  return window()?.platform === "windows" ? exec("node", argv, { timeout }) : exec("sh", ["-c", PATH_SH, "sh", "node", ...argv], { timeout });
}

/**
 * kind: all, claude, plannotator or ports; folder: where the link comes from, on machine (null: this one).
 * fallback: the mod's own way (awaited), when the script can't run.
 * @param {string} url
 * @param {{ kind?: string, folder?: string | null, machine?: string | null }} [where]
 * @param {() => unknown} [fallback]
 * @returns {Promise<void>}
 */
export async function openLink(url, { kind = "all", folder = null, machine = null } = {}, fallback = () => {}) {
  const args = ["--open", url, "--kind", kind, ...(folder ? ["--folder", folder] : []), ...(machine ? ["--machine", machine] : [])];
  const r = await openUrlTool(args).catch(() => /** @type {null} */ (null));
  if (r?.code !== 0) await fallback();
}
