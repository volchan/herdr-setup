import { lang } from "./i18n.js";

// The Revive engine's English output this window can show (install, errors), in French: a copy of the lines it needs
// from mods/revive/engine-fr.js (mods can't import each other). Unknown texts stay English.
const FR = [
  ["Updated:", "Mis à jour :"],
  ["Nothing to change.", "Rien à changer."],
  ["Codex asks to trust new hooks the next time it starts.", "Codex demandera d'approuver les nouveaux hooks à son prochain démarrage."],
  ["Skipped {agent}: {file} is not valid JSON; fix it and run install again.", "{agent} ignoré : {file} n'est pas du JSON valide. Le corriger et relancer l'installation."],
  ["{agent} loads the extension the next time it starts (or at /reload).", "{agent} chargera l'extension à son prochain démarrage (ou avec /reload)."],
  ["{agent} loads the extension the next time it starts.", "{agent} chargera l'extension à son prochain démarrage."],
  ["Muse loads the plugin the next time a session starts.", "Muse chargera le plugin au démarrage de la prochaine session."],
  ["OpenCode loads the plugin the next time it starts.", "OpenCode chargera le plugin à son prochain démarrage."],
  ["{n} running session isn't remembered yet: revive.mjs adopt --dry-run lists it, and revive.mjs adopt remembers it.", "{n} session en cours n'est pas encore retenue : revive.mjs adopt --dry-run l'affiche, revive.mjs adopt la retient."],
  ["{n} running sessions aren't remembered yet: revive.mjs adopt --dry-run lists them, and revive.mjs adopt remembers them.", "{n} sessions en cours ne sont pas encore retenues : revive.mjs adopt --dry-run les affiche, revive.mjs adopt les retient."],
];

const RULES = FR.map(([en, fr]) => ({
  pattern: new RegExp(`^${en.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, "(?<$1>.+?)")}$`),
  fr,
}));

/** @param {string} line @returns {string} */
function translateLine(line) {
  for (const { pattern, fr } of RULES) {
    const match = pattern.exec(line);
    if (match) return fr.replace(/\{(\w+)\}/g, (_, name) => translateLine(match.groups[name]));
  }
  return line;
}

/** @param {string} text @returns {string} */
export const reviveText = (text) => (text && lang() === "fr" ? text.split("\n").map(translateLine).join("\n") : text);
