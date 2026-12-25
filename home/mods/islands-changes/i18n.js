// The same file in every Volchan's Herd mod but for I18N_MOD (mods can't import each other). Texts come from
// i18n/<lang>.json; the language is Volchan's Herd's FR / EN switch (shared "i18n.lang", every mod redraws at once),
// else setup.json's "lang", else the system's (French when it can't be told).
import { readTextFile, appHome, exec, window, shared } from "herdr";

const I18N_MOD = "islands-changes";
/** @typedef {"fr" | "en"} Lang */
/** @typedef {Record<string, string>} Strings one language's texts: flat dotted keys */
/** @type {Lang} */
let LANG = "fr";
/** @type {{ fr: Strings, en: Strings } | null} */
let STRS = null;
/** @type {Lang | null} */
let SYS_LANG = null;

/** @returns {Lang} */
export const lang = () => (shared("i18n.lang") === "en" || shared("i18n.lang") === "fr" ? /** @type {Lang} */ (shared("i18n.lang")) : LANG);

/**
 * t("key", { name }) fills {name}; with { n } it takes "key.one" or "key.other" when they exist.
 * @param {string} key
 * @param {Record<string, unknown>} [vars] n: a count (a number, or one already formatted: "0,5")
 * @returns {string}
 */
export const t = (key, vars = {}) => {
  if (!STRS) return "";
  const l = lang(), STR = STRS[l];
  const n = /** @type {number} the comparisons coerce a formatted count */ (vars.n), form = n === undefined ? key : `${key}.${(l === "fr" ? n < 2 : n === 1) ? "one" : "other"}`;
  return (STR[form] ?? STR[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => String(vars[k] ?? m));
};

/**
 * Once per view, every await before the strings change (a render never sees half of them).
 * @returns {Promise<void>}
 */
export async function loadStrings() {
  /** @type {(p: string) => Promise<any>} JSON, null when missing or broken */
  const read = async (p) => { try { return JSON.parse(await readTextFile(p)); } catch { return null; } };
  let lang = (await read(`${appHome()}/setup.json`))?.lang;
  if (lang !== "fr" && lang !== "en") lang = SYS_LANG ??= await systemLang();
  const dir = `${appHome()}/mods/${I18N_MOD}/i18n`, fr = await read(`${dir}/fr.json`), en = await read(`${dir}/en.json`);
  LANG = lang; STRS = { fr: fr ?? {}, en: en ?? {} };
}

/** @returns {Promise<Lang>} */
async function systemLang() {
  const os = window()?.platform;
  const r = await (os === "macos" ? exec("defaults", ["read", "-g", "AppleLanguages"], { timeout: 5000 })
    : os === "windows" ? exec("reg", ["query", "HKCU\\Control Panel\\International", "/v", "LocaleName"], { timeout: 5000 })
    : exec("sh", ["-c", 'echo "${LC_ALL:-${LC_MESSAGES:-$LANG}}"'], { timeout: 5000 })).catch(() => /** @type {null} */ (null));
  const code = /(?:^|[\s"(])([a-z]{2})(?:[-_][A-Za-z]+)?(?=[\s".,]|$)/m.exec(r?.stdout ?? "")?.[1];
  return code === "fr" ? "fr" : "en";
}
