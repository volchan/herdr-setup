import { View, div, svg, PathBuilder } from "gpui-kit";
import { v_flex, h_flex, HoverCard, Switch, ScrollHandle, InputState, Input } from "gpui-base";
import { shared, setShared, theme, run, exec, checking, window, layout, props, nextCommand, openOverlay, closeOverlay, appHome } from "herdr";
import { activeMachine, readStats, readPublicIp, METRICS } from "./stats.js";
import { dragPress, dragOver } from "./drag.js";

const STATE_TOKEN = { working: "working", waiting: "blocked", done: "done", idle: "idle", queued: "ansi3", refresh: "dim", refreshing: "working", success: "ansi2", failed: "ansi1", warning: "ansi3", info: "accent", paused: "ansi3", stopped: "dim", offline: "dim", none: "dim" };
const stateIcon = (t, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

// "Cette machine": CPU, RAM and disk of the active space's machine. The block fits its height.
const BLOCK = "stats-row";

// The install dialog opens by itself once a day per machine while a sensor tool is missing.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const MOD = "stats-panel", MONO = "JetBrainsMono Nerd Font";
const SPAN = 300000, POINTS = 300, DRAWN = 80, PUBLIC_IP_MS = 600000, GIB = 1048576;
// A curve as DRAWN points at most: each keeps its slice's peak, the last one stays the latest reading.
const thin = (list) => {
  if (list.length <= DRAWN) return list;
  const k = list.length / DRAWN;
  return Array.from({ length: DRAWN }, (_, i) => {
    const slice = list.slice(Math.floor(i * k), Math.floor((i + 1) * k)), end = slice[slice.length - 1];
    return i === DRAWN - 1 ? end : [end[0], Math.max(...slice.map((p) => p[1]))];
  });
};
const DEFAULTS = Object.fromEntries(METRICS.map((k) => [k, k !== "pubip"]));

const fr = (v, d = 1) => v.toFixed(d).replace(".", ",");
const whole = (v) => fr(v).replace(",0", "");
const two = (v) => String(v).padStart(2, "0");
const thousands = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, " ");
const rate = (b) => (b >= 1e6 ? `${fr(b / 1e6)} Mo/s` : `${Math.round(b / 1000)} ko/s`);
const hm = (min) => `${Math.floor(min / 60)} h ${two(Math.round(min) % 60)}`;
const uptime = (sec) => {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return h ? `${d} j ${h} h` : `${d} j`;
  return h ? `${h} h ${two(m)}` : `${m} min`;
};
const ago = (ms) => (ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 3600000 ? `${Math.round(ms / 60000)} min` : `${Math.round(ms / 3600000)} h`);
const localLabel = () => ({ macos: "mac", windows: "pc" }[window()?.platform] ?? "local");
const metricsOf = (key) => ({ ...DEFAULTS, ...(shared("stats.metrics")?.[key] ?? {}) });
// How often a machine is read, in ms: its own setting, 2 s by default (an older choice snaps to the nearest).
const RATES = [1000, 2000, 3000, 4000, 5000];
// How long the last reading took, by machine: the bar reads, the settings dialog shows it.
const TOOK = {};
const rateOf = (key) => { const r = shared("stats.metrics")?.[key]?.rate ?? 2000; return RATES.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a)); };

// What the card says, as text: `o` is one machine's reading with its curves, `n` the short forms under 280 px.
function model(o, cfg, n, now = Date.now()) {
  const s = o.stats, remote = Boolean(o.machine);
  const c = { remote, name: remote ? o.machine : "Cette machine", os: "", up: "" };
  if (!s) return { ...c, mute: o.okAt ? `Dernier relevé il y a ${ago(now - o.okAt)}. Nouvel essai toutes les 4 s.` : "Aucun relevé pour l'instant. Nouvel essai toutes les 4 s." };
  if (!n) c.os = remote ? s.osv : `${o.label} · ${s.osv}`;
  if (s.up !== null) c.up = (n ? "" : "actif ") + uptime(s.up);
  if (cfg.cpu) {
    const temp = cfg.temp && s.temp !== null ? s.temp : null, fan = cfg.fans && s.fan !== null ? s.fan : null;
    const load = s.load === null ? null : (temp === null && fan === null ? "charge " : "") + fr(s.load, 2);
    c.cpu = { p: s.cpu, d: n ? "" : [s.cores ? `${s.cores} cœurs` : null, load].filter(Boolean).join(" · "), temp, fan: fan === null ? "" : thousands(fan), pts: o.cpu.map(([x, v]) => [x, v / 100]) };
  }
  if (cfg.gpu && s.gpu) {
    const g = s.gpu, apple = /^Apple /.test(g.name);
    const d = [g.name, apple ? "mémoire unifiée" : null, g.mem ? `${fr(g.mem[0] / 1024)} / ${whole(g.mem[1] / 1024)} Go` : null, g.temp === null ? null : `${Math.round(g.temp)} °C`];
    c.gpu = { p: g.pct, d: n ? g.name.replace(/^Apple /, "") : d.filter(Boolean).join(" · ") };
  }
  if (cfg.mem && s.memTotal) {
    const used = s.memUsed / GIB, total = s.memTotal / GIB, of = total >= 2 ? String(Math.round(total)) : fr(total);
    let swap = "";
    if (cfg.swap && s.swapUsed !== null) {
      if (s.os !== "linux") swap = `swap ${fr(s.swapUsed / 1024)} Go`;
      else if (s.swapTotal) swap = `swap ${fr(s.swapUsed / 1024)} / ${whole(s.swapTotal / 1024)} Go`;
    }
    c.mem = { p: s.mem, d: n ? `sur ${of} Go` : swap, v: n ? `${fr(used)} Go` : `${fr(used)} / ${of} Go` };
  }
  if (cfg.disk && s.diskTotal) {
    // macOS counts a disk in billions of bytes, the others in GiB.
    const unit = s.os === "macos" ? 1e9 / 1024 : GIB, total = s.diskTotal / unit, free = s.diskFree / unit, used = Math.round(total - free);
    c.disk = { p: s.disk, d: `${Math.round(free)} Go libres`, v: n ? `${used} Go` : `${used} / ${Math.round(total)} Go` };
  }
  if (cfg.net && s.net) {
    const top = Math.max(1, ...o.down.map((p) => p[1]), ...o.up.map((p) => p[1])), scale = (list) => list.map(([x, v]) => [x, v / top]);
    const last = (list) => (list.length ? rate(list[list.length - 1][1]) : "–");
    const ping = cfg.ping && s.ping !== null ? `${n ? "" : "ping "}${s.ping < 1 ? "<1" : Math.round(s.ping)} ms` : "";
    c.net = { d: s.net.type, ip: s.net.ip ?? "", down: last(o.down), up: last(o.up), pub: cfg.pubip && o.pub ? (n ? o.pub : `IP publique ${o.pub}`) : "", ping, dl: scale(o.down), ul: scale(o.up) };
  }
  if (cfg.batt && s.batt) {
    const b = s.batt, time = b.min ? hm(b.min) : null, cycles = b.cycles === null ? null : `${b.cycles} cycles`;
    const word = { discharging: "sur batterie", charging: "en charge", full: "sur secteur" }[b.state];
    c.batt = { d: n ? (b.state === "discharging" && time ? `reste ${time}` : word) : [word, time, cycles].filter(Boolean).join(" · "), v: `${b.pct} %` };
  }
  if (cfg.procs && s.procs.length) c.procs = s.procs.map((p) => ({ n: p.name, c: `${fr(p.cpu)} %`, m: p.rss >= GIB ? `${fr(p.rss / GIB)} Go` : `${Math.round(p.rss / 1024)} Mo` }));
  return c;
}

// Which metrics a machine can show: { sub } when it can, { need } when a tool is missing, { na } without the hardware.
function available(info, id) {
  if (!info) return {};
  if (id === "gpu" && !info.hw.gpu) return { na: "aucun GPU détecté" };
  if (id === "batt" && !info.hw.batt) return { na: "aucune batterie" };
  if (id !== "temp" && id !== "fans") return {};
  const has = (tool) => info.tools.includes(tool);
  let [tool, name] = { macos: id === "temp" ? ["macmon", "macmon"] : ["ismc", "iSMC"], linux: ["sensors", "lm-sensors"] }[info.os] ?? ["lhm", "LibreHardwareMonitor"];
  if (info.hw[id]) {
    if (!has(tool)) name = info.os === "macos" ? "macmon" : "le système";
    return { sub: `${id === "temp" ? "lue" : "lus"} par ${name}` };
  }
  if (!has(tool)) return { need: name };
  if (info.os === "windows") return { na: "LibreHardwareMonitor ne tourne pas" };
  if (id === "fans" && info.fanUnread) return { na: "vitesse non mesurée par la carte" };
  return { na: id === "temp" ? "aucun capteur" : "aucun ventilateur lisible" };
}

// The tools of the machine's system, each with its state: ok, miss, wait (nothing to run yet), req, drv, run, fail.
function sensorRows(info, inst) {
  const has = (tool) => info.tools.includes(tool), rows = [];
  const live = (id, base) => (has(id) ? "ok" : inst?.status?.[id] ?? base);
  if (info.os === "macos") {
    const brew = has("brew"), base = brew ? "miss" : "wait", sudo = brew ? " Sans sudo." : "";
    if (!brew && !(has("macmon") && has("ismc"))) rows.push({ id: "brew", name: "Homebrew", state: "req" });
    rows.push({ id: "macmon", name: "macmon", brings: `Température CPU et GPU, usage GPU, puissance.${sudo}`, cmd: brew ? "brew install macmon" : null, state: live("macmon", base) });
    rows.push({ id: "ismc", name: "iSMC", brings: `Ventilateurs, températures, détails de la batterie.${sudo}`, cmd: brew ? "brew tap dkorunic/tap && brew trust --formula dkorunic/tap/ismc && brew install --formula dkorunic/tap/ismc" : null, state: live("ismc", base) });
  } else if (info.os === "linux") {
    // sensors-detect finds the fan controller's chip; in automatic mode it leaves its drivers out of the
    // modules loaded at boot, so they're taken from its summary, loaded now and kept for the next boots.
    // Without them, most boards show only the CPU temperature.
    const pkg = { apt: "sudo apt install -y lm-sensors", dnf: "sudo dnf install -y lm_sensors", pacman: "sudo pacman -S --noconfirm lm_sensors" }[info.pm];
    const detect = "t=$(mktemp) && trap 'rm -f \"$t\"' EXIT && sudo sensors-detect --auto | tee \"$t\"; m=$(sed -n '/#----cut here----/,/#----cut here----/p' \"$t\" | grep -v '^#'); [ -z \"$m\" ] || { printf '%s\\n' $m | sudo tee /etc/modules-load.d/herdr-sensors.conf >/dev/null && sudo modprobe -a $m && echo \"Pilotes chargés, et à chaque démarrage : \"$m; }";
    const cmd = pkg ? `${pkg} && { ${detect}; }` : null;
    rows.push({ id: "sensors", name: "lm-sensors", flag: "sudo", cmd, state: live("sensors", "miss"),
      brings: `Température CPU et ventilateurs. ${cmd ? `${info.pm} détecté sur cette machine.` : "Aucun gestionnaire reconnu : à installer à la main."}` });
  } else {
    const cmd = has("winget") ? "winget install --accept-package-agreements --accept-source-agreements --disable-interactivity LibreHardwareMonitor.LibreHardwareMonitor" : null;
    rows.push({ id: "lhm", name: "LibreHardwareMonitor", flag: "admin", cmd, state: live("lhm", "miss"),
      brings: `Températures et ventilateurs. À lancer en administrateur pour exposer ses capteurs.${cmd ? "" : " winget est absent : à installer à la main."}` });
  }
  if (info.os !== "macos" && has("nvidia-smi")) rows.push({ id: "nvidia-smi", name: "nvidia-smi", state: "drv", brings: `${info.gpu || "Carte NVIDIA"} détectée : usage, VRAM et température du GPU. Rien à installer.` });
  return rows;
}

const SENSOR_NOTES = {
  macos: () => "Les commandes tournent en arrière-plan, leur sortie s'affiche ici. Sans ces outils, la carte marche quand même, sans température ni ventilateurs.",
  linux: (info) => `Le terminal s'ouvre sur ${info.label} ; sudo y demandera le mot de passe. Sur un serveur virtuel, les capteurs manquent souvent même après installation : les valeurs restent alors masquées.`,
  windows: () => "Après l'installation, lance LibreHardwareMonitor en administrateur et laisse-le tourner : sans lui, température et ventilateurs restent masqués.",
};
function sensorNote(info, rows) {
  if (rows.some((r) => r.state === "run" || r.state === "fail")) return "La sortie de l'installation s'affiche ci-dessous. Une ligne en échec ne bloque pas les autres.";
  if (rows.some((r) => r.state === "req")) return "Herdr n'installe pas Homebrew à ta place. La fenêtre revient à la prochaine ouverture tant qu'un outil manque.";
  return (SENSOR_NOTES[info.os] ?? SENSOR_NOTES.windows)(info);
}
const BREW_NOTE = ["Nécessaire pour installer macmon et iSMC. Installe-le depuis ", "brew.sh", ", puis reviens ici."];
// The install's colored output: copied by tee, read back by the dialog.
// The console's unfolding: its time and full height (margin, tab bar, log, borders).
const SUDO_PROMPT = "[sudo] mot de passe :";
const SWEEP_MS = 1400;
const CONSOLE_MS = 320, CONSOLE_H = 12 + 38 + 1 + 348 + 2;

// One log per install run, so an earlier run's result line is never taken for this one's: made by mktemp
// (unguessable, readable by the user alone) on the machine whose shell writes it, the earlier runs' removed.
const newLog = async (id, on) => {
  const res = await exec("sh", ["-c", `d="$HOME/.local/state/herdr"; mkdir -p "$d" && rm -f "$d"/capteurs-${id}-* && mktemp "$d/capteurs-${id}-XXXXXX"`], on ? { on } : {});
  if (res.code !== 0 || !res.stdout.trim()) throw new Error(res.stderr);
  return res.stdout.trim();
};
const ESC = /\x1b\][^\x07]*\x07|\x1b\[[0-9;?]*[A-Za-ln-z]|\x1b[()][0-9A-Za-z]/g;
const plain = (text) => text.replace(/\x1b\[[0-9;]*m/g, "").replace(ESC, "");
// One output line as colored runs: SGR colors 30-37 / 90-97 (theme ansi0-15), bold, dim. A \r redraw keeps its last state.
function ansi(raw) {
  // A lone \r redraws the line (progress bars): only its last state shows. Windows ends lines with \r\n.
  const line = raw.replace(ESC, "").replace(/\r+$/, "").split("\r").pop().trimEnd(), runs = [];
  let fg = null, bold = false, dim = false, last = 0;
  for (const m of line.matchAll(/\x1b\[([0-9;]*)m/g)) {
    if (m.index > last) runs.push({ text: line.slice(last, m.index), fg, bold, dim });
    for (const c of (m[1] || "0").split(";").map(Number)) {
      if (c === 0) { fg = null; bold = false; dim = false; }
      else if (c === 1) bold = true;
      else if (c === 2) dim = true;
      else if (c === 22) { bold = false; dim = false; }
      else if (c === 39) fg = null;
      else if (c >= 30 && c <= 37) fg = c - 30;
      else if (c >= 90 && c <= 97) fg = c - 82;
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) runs.push({ text: line.slice(last), fg, bold, dim });
  return runs;
}

const failText = (code) => (code === null || code === undefined ? "Le terminal s'est fermé avant la fin de l'installation." : `L'installation a échoué (code ${code}). Le détail est dans la sortie ci-dessous.`);

const SETTINGS_ROWS = [
  ["cpu", "CPU", "%, cœurs, charge, courbe"], ["net", "Réseau", "débit, interface, IP locale"],
  ["temp", "Température CPU", ""], ["pubip", "IP publique", "appelle api.ipify.org"],
  ["fans", "Ventilateurs", ""], ["ping", "Latence", "ping vers 1.1.1.1"],
  ["mem", "Mémoire", "utilisée / totale"], ["gpu", "GPU", "usage, nom"],
  ["swap", "Swap", "à côté de la mémoire"], ["batt", "Batterie", "niveau, reste, cycles"],
  ["disk", "Disque", "utilisé / total, libre"], ["procs", "Processus", "les 3 premiers par CPU"]];

// Sample machines for the demo commands (no real data): the ones the design board shows.
const even = (vals, k = 1) => vals.map((v, i) => [i / (vals.length - 1), v * k]);
const sample = (machine, label, stats, cpu, down, up) => ({ machine, label, stats: { load: null, temp: null, fan: null, gpu: null, batt: null, swapTotal: null, tools: [], pm: null, ...stats }, cpu: even(cpu), down: even(down, 1e5), up: even(up, 1e5), pub: stats.pub, okAt: 0 });
const proc = (name, cpu, mib) => ({ name, cpu, rss: mib * 1024 });
const SAMPLES = [
  sample(null, "mac", { os: "macos", osv: "macOS 15.2", up: 205200, cpu: 28, mem: 68, disk: 71, cores: 12, load: 2.29, temp: 52, fan: 1850, gpu: { pct: 20, name: "Apple M3 Pro", mem: null, temp: null },
    memUsed: 21.8 * GIB, memTotal: 32 * GIB, swapUsed: 1.6 * 1024, diskTotal: 994e9 / 1024, diskFree: 288e9 / 1024, net: { type: "Wi-Fi", ip: "192.168.1.24" }, ping: 17, pub: "203.0.113.7",
    batt: { pct: 78, state: "discharging", min: 452, cycles: 246 }, procs: [proc("Google Chrome Helper", 26.3, 317), proc("claude", 8.9, 407), proc("WindowServer", 8.7, 64)] },
  [12, 14, 11, 15, 13, 18, 22, 19, 16, 14, 17, 21, 34, 52, 61, 58, 47, 39, 31, 26, 24, 29, 33, 27, 22, 19, 23, 26, 30, 28],
  [2, 3, 2, 4, 3, 2, 5, 9, 14, 22, 31, 28, 19, 12, 8, 6, 5, 7, 9, 12, 16, 13, 10, 8, 9, 11, 13, 12, 11, 12], [1, 1, 2, 1, 1, 2, 1, 2, 3, 2, 2, 3, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 0.84]),
  sample("vps-ubuntu", "vps-ubuntu", { os: "linux", osv: "Ubuntu 24.04", up: 41 * 86400, cpu: 84, mem: 96, disk: 64, cores: 4, load: 3.82,
    memUsed: 7.7 * GIB, memTotal: 8 * GIB, swapUsed: 1.9 * 1024, swapTotal: 2048, diskTotal: 96 * GIB, diskFree: 35 * GIB, net: { type: "Ethernet", ip: "10.0.0.12" }, ping: 2, pub: "198.51.100.42",
    procs: [proc("node", 61.2, 1843), proc("postgres", 14, 2150), proc("dockerd", 4.3, 310)] },
  [38, 41, 36, 44, 47, 52, 49, 55, 61, 58, 63, 67, 72, 69, 74, 78, 81, 77, 83, 86, 82, 79, 85, 88, 84, 81, 86, 83, 87, 84],
  [3, 4, 3, 5, 4, 3, 4, 5, 4, 3, 4, 5, 6, 4, 3, 4, 5, 4, 3, 4, 4, 5, 3, 4, 3, 4, 5, 4, 3, 3.4], [6, 8, 7, 9, 11, 10, 12, 9, 8, 10, 13, 12, 10, 9, 11, 12, 14, 11, 10, 9, 12, 13, 11, 10, 12, 11, 10, 12, 11, 11]),
  sample("pc-windows", "pc-windows", { os: "windows", osv: "Windows 11", up: 3 * 86400 + 7200, cpu: 14, mem: 47, disk: 58, cores: 16, gpu: { pct: 9, name: "RTX 4070", mem: [3174, 12288], temp: 54 },
    memUsed: 15 * GIB, memTotal: 32 * GIB, swapUsed: 0.8 * 1024, diskTotal: 931 * GIB, diskFree: 391 * GIB, net: { type: "Ethernet", ip: "192.168.1.50" }, ping: 14, pub: "203.0.113.7",
    procs: [proc("chrome", 5.1, 1229), proc("MsMpEng", 3.4, 280), proc("Code", 2.2, 640)] },
  [9, 8, 11, 10, 9, 12, 14, 11, 9, 8, 10, 13, 12, 10, 9, 11, 15, 18, 14, 12, 10, 9, 11, 12, 10, 13, 16, 14, 15, 14],
  [1, 1, 2, 1, 1, 1, 3, 2, 1, 1, 1, 2, 1, 1, 4, 2, 1, 1, 1, 2, 1, 1, 1, 3, 1, 1, 2, 1, 1, 0.12], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.04]),
  { machine: "projet.devpod", label: "projet.devpod", stats: null, cpu: [], down: [], up: [], okAt: -120000 },
];
const DEMO_CFG = { ...DEFAULTS, pubip: true };
const DEMO_INFOS = {
  local: { label: "mac", os: "macos", osv: "macOS 15.2", tools: ["brew", "macmon"], pm: null, hw: { temp: true, fans: false, gpu: true, batt: true }, gpu: "Apple M3 Pro" },
  "pc-windows": { label: "pc-windows", os: "windows", osv: "Windows 11", tools: ["winget", "nvidia-smi"], pm: null, hw: { temp: false, fans: false, gpu: true, batt: false }, gpu: "RTX 4070" },
  "vps-ubuntu": { label: "vps-ubuntu", os: "linux", osv: "Ubuntu 24.04", tools: [], pm: "apt", hw: { temp: false, fans: false, gpu: false, batt: false }, gpu: "" },
};
const DEMO_METRICS = { "vps-ubuntu": { pubip: true } };
const DEMO_SENSORS = [
  { info: { ...DEMO_INFOS.local, tools: ["brew"] } },
  { info: DEMO_INFOS["vps-ubuntu"] },
  { info: DEMO_INFOS["pc-windows"] },
  { info: { ...DEMO_INFOS.local, tools: ["brew"] }, inst: { terminal: null, status: { macmon: "run", ismc: "fail" }, code: { ismc: 1 } } },
  { info: { ...DEMO_INFOS.local, tools: [] } },
];

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Herdr's layout doesn't animate: resizes block `id` to `to` px by steps (220 ms, ease-out) so its neighbours
// slide. Starts from the block's current size; a newer slide on the same owner stops this one. The first one is instant.
function slideBlock(owner, cx, id, to, done) {
  owner.slideTask?.cancel();
  const from = find(layout(), id)?.size?.px ?? to, start = Date.now();
  if (!owner.slid || from === to) { owner.slid = true; run("layout.resize", { id, px: to }); return done?.(); }
  owner.slideTask = cx.timer.every(16, () => {
    const k = Math.min(1, (Date.now() - start) / 220), eased = 1 - Math.pow(1 - k, 3);
    run("layout.resize", { id, px: Math.round(from + (to - from) * eased) });
    if (k < 1) return;
    owner.slideTask.cancel(); owner.slideTask = null; done?.();
  });
}

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%,
// measured on a native dialog) and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = `${MOD}.modal`;

function openModal(width, p) {
  closeModal();
  backdropId = openOverlay({ mod: MOD, kind: "window", frame: "none", width: viewport.width, height: viewport.height, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: MOD, kind: "window", width, props: { ...p, backdropId } });
  // Also kept where every view (and a reloaded mod) finds them: a backdrop must never outlive its dialog.
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
}

function closeModal() {
  const kept = shared(MODAL_KEY) ?? {};
  for (const id of new Set([modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId])) if (id) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
}

export default class StatsPanel extends View {
  init(_props, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(1000, () => { if (shared(MODAL_KEY)?.backdrop !== props().overlay) closeOverlay(props().overlay); });
    this.m = new Map(); this.machine = undefined; this.asked = new Set();
    const p = props() ?? {};
    this.demoCfg = {}; this.logScroll = ScrollHandle.new();
    if (p.settings || p.sensors) {
      this.keys = cx.focus_handle(); this.keys.focus();
      this.pw = InputState.new({ placeholder: "Mot de passe" }); this.pw.set_masked(true);
      this.pw.on("change", (_e, cx) => cx.notify());
      this.pw.on("submit", (_e, cx) => this.sendPassword(cx));
    }
    if (p.settings && !p.demo && !checking()) cx.timer.every(1000, (cx) => this.pollInstall(cx));
    if (checking() || p.cards || p.settings) return;
    if (p.sensors) { if (!p.demo) cx.timer.every(1000, (cx) => this.pollInstall(cx)); return; }
    this.refreshStats(cx);
    if (p.bar) cx.spawn(async (cx) => { for (;;) this.command(await nextCommand(), cx); });
    if (p.bar) cx.timer.every(1000, (cx) => { for (const key of Object.keys(shared("stats.install") ?? {})) this.pollInstall(cx, key, true); });
  }

  // One machine's reading and its curves: 75 readings at most, 5 minutes back.
  state(key) {
    let st = this.m.get(key);
    if (!st) this.m.set(key, st = { stats: null, cpu: [], down: [], up: [], prev: null, okAt: 0, fails: 0, pub: null });
    return st;
  }

  // One timer per view, armed for the next reading: after each one, and again by render when the machine,
  // its rate or the window's visibility changes. A hidden window only checks back every second.
  refreshStats(cx, force = false) {
    if (this.reading) return;
    const machine = activeMachine(), key = machine ?? "local", st = this.state(key), cfg = metricsOf(key), start = Date.now(), rate = rateOf(key);
    this.nextRead?.cancel();
    this.paused = window()?.visible === false; this.armed = rate;
    const wait = this.paused ? 1000 : force ? 0 : rate - (start - (st.readAt ?? 0));
    if (wait > 0) { this.nextRead = cx.timer.after(wait, (cx) => { this.nextRead = null; this.refreshStats(cx); }); return; }
    this.nextRead = null; this.reading = true; st.readAt = start;
    const on = props()?.bar ? METRICS.filter((k) => cfg[k]) : ["cpu", "mem", "disk"];
    cx.spawn(async (cx) => {
      let stats = null;
      try { stats = await readStats(machine, on, shared("stats.info")?.[key]?.os); } catch {}
      TOOK[key] = Date.now() - start;
      // A slow answer from the machine of a space left since then is dropped: render already started its read.
      if (activeMachine() !== machine) return;
      this.reading = false;
      if (stats) this.record(key, machine, st, stats, on, cfg, cx);
      else if (++st.fails >= 2) st.stats = null;
      this.refreshStats(cx);
      cx.notify();
    });
  }

  record(key, machine, st, stats, on, cfg, cx) {
    const now = Date.now(), n = stats.net, p = st.prev;
    const keep = (list, v) => { list.push([now, v]); while (list.length > POINTS || list[0][0] < now - SPAN) list.shift(); };
    Object.assign(st, { stats, okAt: now, fails: 0 });
    keep(st.cpu, stats.cpu);
    if (n && p && p.dev === n.dev && now > p.at && n.rx >= p.rx && n.tx >= p.tx) {
      keep(st.down, ((n.rx - p.rx) * 1000) / (now - p.at));
      keep(st.up, ((n.tx - p.tx) * 1000) / (now - p.at));
    }
    st.prev = n ? { ...n, at: now } : null;
    if (!props()?.bar) return;
    // The public address goes through an outside service: only when switched on, once every 10 minutes.
    if (cfg.pubip && cfg.net && (!st.pub || now - st.pub.at > PUBLIC_IP_MS)) {
      st.pub = { ip: st.pub?.ip ?? null, at: now };
      cx.spawn(async (cx) => { try { st.pub.ip = await readPublicIp(machine); } catch {} cx.notify(); });
    }
    const infos = shared("stats.info") ?? {}, prev = infos[key];
    // A metric that is switched off isn't read: what was known about its hardware stays.
    const hw = (id, found) => (on.includes(id) ? found : prev?.hw?.[id] ?? true);
    const info = { fanUnread: on.includes("fans") ? Boolean(stats.fanUnread) : prev?.fanUnread ?? false, label: machine ?? localLabel(), os: stats.os, osv: stats.osv, tools: stats.tools, pm: stats.pm, gpu: stats.gpu?.name || prev?.gpu || "",
      hw: { temp: hw("temp", stats.temp !== null), fans: hw("fans", stats.fan !== null), gpu: hw("gpu", Boolean(stats.gpu)), batt: hw("batt", Boolean(stats.batt)) } };
    if (JSON.stringify(info) !== JSON.stringify(prev)) setShared("stats.info", { ...infos, [key]: info });
    this.offerSensors(key, info);
  }

  // Once a day per machine, when a tool can be installed. Without Homebrew it comes back at the next start.
  offerSensors(key, info) {
    const rows = sensorRows(info, null), asked = shared("stats.sensors") ?? {}, brewless = rows.some((r) => r.state === "req");
    if (!brewless && !rows.some((r) => r.state === "miss" && r.cmd)) return;
    const day = today(), seen = `${key}:${day}`;
    if (this.asked.has(seen) || asked[key] === "never" || asked[key] === day || window()?.visible === false) return;
    this.asked.add(seen);
    // Shown once a day while a tool is missing (Plus tard, or closed without a choice); Ne plus demander stops it.
    if (!brewless) setShared("stats.sensors", { ...asked, [key]: day });
    this.openSensors(key);
  }

  openSensors(key, demo = null) {
    openModal(720, { sensors: key, demo });
  }

  openSettings(key, demo = false) {
    openModal(760, { settings: key, demo });
  }

  // Esc closes it, as it did a dialog. Only a press on the header moves the window: the header marks
  // its presses (children see them first), the root stops every other one.
  modal(el) {
    return el.track_focus(this.keys).on_key_down((e, cx) => { if (e.key === "escape") { closeModal(); cx.stop_propagation(); } })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; });
  }


  // stats-panel.settings and stats-panel.sensors open the two dialogs for the shown machine.
  // stats-panel.card pins the shown machine's card in a dialog, at 336 and 240 px.
  // stats-panel.demo walks the island (and its card) through the sample machines, then back to the real one;
  // demo-cards, demo-settings and demo-sensors open the card and the dialogs on sample data.
  command(c, cx) {
    const key = activeMachine() ?? "local", info = shared("stats.info")?.[key];
    if (c === "settings") return this.openSettings(key);
    if (c === "sensors" && info) return this.openSensors(key);
    if (c === "demo") { this.demo = ((this.demo ?? 0) + 1) % (SAMPLES.length + 1); return cx.notify(); }
    if (c === "card") return openOverlay({ mod: MOD, kind: "dialog", width: 640, height: 520, props: { cards: [[this.view(activeMachine()), 336], [this.view(activeMachine()), 240]], cfg: metricsOf(key) } });
    if (c === "demo-cards") return openOverlay({ mod: MOD, kind: "dialog", width: 1680, height: 520, props: { cards: [[SAMPLES[0], 336], [SAMPLES[0], 240], [SAMPLES[1], 336], [SAMPLES[2], 336], [SAMPLES[3], 336]], cfg: DEMO_CFG } });
    if (c === "demo-settings") { this.demoSettings = !this.demoSettings; return this.openSettings(this.demoSettings ? "local" : "vps-ubuntu", true); }
    if (c !== "demo-sensors") return;
    this.demoSensors = ((this.demoSensors ?? -1) + 1) % DEMO_SENSORS.length;
    const d = DEMO_SENSORS[this.demoSensors];
    this.openSensors(d.info.label === "mac" ? "local" : d.info.label, d);
  }

  // The shown machine as the card reads it, or the sample stats-panel.demo is on.
  view(machine) {
    if (this.demo) return { ...SAMPLES[this.demo - 1], okAt: Date.now() - 120000, silent: true };
    const st = this.state(machine ?? "local"), now = Date.now();
    const since = (list) => thin(list.map(([at, v]) => [1 - (now - at) / SPAN, v]).filter(([x]) => x >= 0));
    return { machine, label: machine ?? localLabel(), stats: st.stats, cpu: since(st.cpu), down: since(st.down), up: since(st.up), pub: st.pub?.ip ?? null, okAt: st.okAt, silent: st.fails >= 2 };
  }

  render(cx) {
    const t = theme(), p = props() ?? {};
    if (p.backdrop) return div().id("stats-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    try { viewport = globalThis.window.viewport_size(); } catch {}
    if (p.cards) return this.renderCards(t);
    if (p.settings) return this.modal(this.renderSettings(t));
    if (p.sensors) return this.modal(this.renderSensors(t));
    const machine = activeMachine();
    if (machine !== this.machine) { this.machine = machine; this.state(machine ?? "local").stats = null; this.reading = false; this.refreshStats(cx, true); }
    else if ((this.paused && window()?.visible !== false) || rateOf(machine ?? "local") !== this.armed) this.refreshStats(cx);
    if (p.bar) {
      const bar = this.bar(t, machine);
      // The waiting meters' light sweeps by re-rendering: only while a first reading is awaited.
      if (this.sweeping !== Boolean(this.sweepTask)) { this.sweepTask?.cancel(); this.sweepTask = this.sweeping ? cx.timer.every(40, (cx) => cx.notify()) : null; }
      return bar;
    }
    const s = this.state(machine ?? "local").stats;
    const level = (v, base) => (v >= 95 ? t.ansi9 : v >= 80 ? t.ansi3 : base);
    const stat = (label, v, base) => v_flex().flex_1().min_w(0)
      .child(div().font_family(MONO).text_size(15).font_bold().text_color(t.foreground).child(`${v}%`))
      .child(div().text_size(11).text_color(t.dim).child(label))
      .child(div().mt(5).w_full().h(3).rounded(2).bg(t.foreground + "14")
        .child(div().h(3).rounded(2).bg(level(v, base)).w(`${Math.max(2, Math.min(v, 100))}%`)));
    const fit = (h, cx) => { const px = Math.ceil(h) + 2; if (checking() || px === this.fittedPx) return; this.fittedPx = px; slideBlock(this, cx, BLOCK, px); };
    return v_flex().id("stats-panel").on_mouse_move((e) => dragOver(BLOCK, e)).size_full().rounded(14).border_1().border_color(t.border).bg(islandFill(t.chrome)).text_color(t.foreground)
      .child(v_flex().id("stats-content").flex_none().p(12).gap(9).on_size_change((size, cx) => fit(size.height, cx))
        .child(h_flex().items_center().gap(8).cursor_grab().on_mouse_down("left", (e) => dragPress(BLOCK, "Machine", e))
          .child(div().flex_1().text_size(13).font_bold().text_color(t.foreground).child(machine ? "Machine distante" : "Cette machine"))
          .child(div().px(7).py(2).rounded_full().bg(t.foreground + "0d").text_size(11).text_color(t.muted).child(machine ?? localLabel())))
        .child(s ? h_flex().gap(8).child(stat("CPU", s.cpu, t.ansi10)).child(stat("RAM", s.mem, t.accent)).child(stat("Disque", s.disk, t.done))
          : div().text_size(11.5).text_color(t.dim).child("Lecture…")));
  }

  icon(name, color, size = 13) {
    return svg(`mods/${MOD}/${name}.svg`).size(size).flex_none().text_color(color);
  }

  // One row of mini gauges: the island beside the top bar. A remote machine gets a server icon.
  island(t, o, cfg) {
    const s = o.stats, tone = (v, base) => (v >= 95 ? t.ansi9 : v >= 80 ? t.ansi3 : base);
    const meter = (icon, v, base) => h_flex().flex_1().min_w(0).gap(5).items_center()
      .child(this.icon(icon, t.dim, 12))
      .child(div().flex_1().min_w(10).h(4).rounded(2).bg(t.foreground + "14").child(div().h(4).rounded(2).bg(tone(v, base)).w(`${Math.max(4, Math.min(v, 100))}%`)))
      .child(div().flex_none().font_family(MONO).text_size(11).text_color(v >= 95 ? t.ansi9 : t.foreground).child(`${v}%`));
    // Before the first reading: the same meters, a light sweeping across their tracks, no values yet.
    const phase = (Date.now() % SWEEP_MS) / SWEEP_MS;
    const waiting = (icon, i) => h_flex().flex_1().min_w(0).gap(5).items_center()
      .child(this.icon(icon, t.dim, 12).opacity(0.6))
      .child(div().relative().flex_1().min_w(10).h(4).rounded(2).bg(t.foreground + "0f").overflow_hidden()
        .child(div().absolute().top(0).h(4).w("40%").rounded(2).bg(t.foreground + "2e").left(`${Math.round((((phase + i * 0.12) % 1) * 140) - 40)}%`)))
      .child(div().flex_none().w(24).h(8).rounded(3).bg(t.foreground + "0f"));
    this.sweeping = !s && !o.silent;
    const icons = [cfg.cpu ? "cpu" : null, cfg.mem ? "memory-stick" : null, cfg.disk ? "hard-drive" : null].filter(Boolean);
    const meters = s ? [cfg.cpu ? meter("cpu", s.cpu, t.ansi10) : null, cfg.mem ? meter("memory-stick", s.mem, t.accent) : null, cfg.disk ? meter("hard-drive", s.disk, t.done) : null].filter(Boolean) : icons.map(waiting);
    return h_flex().w_full().h(this.bh ?? 44).px(12).gap(10).items_center().rounded(14).border_1().border_color(t.border).bg(islandFill(t.chrome))
      .when(Boolean(o.machine), (el) => el.child(this.icon("server", t.accent)))
      .children(meters);
  }

  // props.bar: the island, and on hover the card under it. No card while a block is dragged.
  bar(t, machine) {
    const o = this.view(this.demo ? SAMPLES[this.demo - 1].machine : machine), key = o.machine ?? "local", cfg = this.demo ? DEMO_CFG : metricsOf(key);
    const ready = Boolean(o.stats) || this.demo || o.silent, island = this.island(t, o, cfg).id("stats-bar");
    if (!ready || shared("drag")) return island.size_full();
    const w = this.bw ?? 336;
    // The card is only built while the pointer is on the island or the card, and a little after it leaves
    // (the card's close delay): built closed, it was half of each render.
    const hover = (part) => (on, cx) => {
      this.over = { ...this.over, [part]: on };
      this.coolTask?.cancel(); this.coolTask = null;
      if (on && !this.hot) { this.hot = true; cx.notify(); }
      if (!this.over.island && !this.over.card) this.coolTask = cx.timer.after(400, (cx) => { this.coolTask = null; this.hot = false; cx.notify(); });
    };
    const card = this.hot ? this.card(t, model(o, cfg, w < 280), w, this.demo ? null : () => this.openSettings(key)).id("stats-card-root").on_hover(hover("card")) : div();
    return div().size_full().on_size_change((size, cx) => { const h = Math.round(size.height), bw = Math.round(size.width); if (h !== this.bh || bw !== this.bw) { this.bh = h; this.bw = bw; cx.notify(); } })
      .child(HoverCard.new("stats-card").w_full().anchor("top_left").open_delay(150).close_delay(250)
        .trigger(island.hover((s) => s.border_color(t.accent + "8c")).on_hover(hover("island")))
        .content(card.mt(6)));
  }

  // Curves are drawn in % of their box: x from the left, y as a share of the height (0 at the bottom).
  curve(points, builder, close) {
    const at = ([x, y]) => [`${(x * 100).toFixed(1)}%`, `${(((33 - Math.min(1, y) * 32) / 34) * 100).toFixed(1)}%`];
    let path = points.reduce((b, p, i) => (i ? b.line_to(...at(p)) : b.move_to(...at(p))), builder);
    if (close) path = path.line_to(at(points[points.length - 1])[0], "100%").line_to(at(points[0])[0], "100%").close();
    return path.build();
  }

  paint(path, color) {
    return globalThis.window.paint_path(path, color).absolute().top(0).left(0).size_full();
  }

  card(t, c, w, onSettings) {
    const n = w < 280, tone = (v, base) => (v >= 95 ? t.ansi9 : v >= 80 ? t.ansi3 : base), ink = (v) => (v >= 95 ? t.ansi9 : t.foreground);
    const mono = (text, color = t.foreground) => div().flex_none().font_family(MONO).text_size(12).text_color(color).child(text);
    const line = (icon, label, detail, value, color, extras = []) => h_flex().h(20).flex_none().gap(6).items_center()
      .child(this.icon(icon, t.dim)).child(div().flex_none().font_semibold().child(label))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(detail))
      .children(extras).child(mono(value, color));
    const track = (v, color) => div().mt(4).w_full().h(4).flex_none().rounded(2).bg(t.foreground + "14").child(div().h(4).rounded(2).bg(color).w(`${Math.max(0, Math.min(v, 100))}%`));
    const section = (...children) => v_flex().flex_none().px(8).py(4).children(children);
    const head = h_flex().h(30).flex_none().px(8).gap(8).items_center()
      .when(c.remote, (el) => el.child(this.icon("server", t.accent)))
      .child(div().flex_none().max_w(w - 110).truncate().font_semibold().child(c.name))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(c.os))
      .child(div().flex_none().text_size(12).text_color(c.mute ? t.ansi3 : t.muted).child(c.mute ? "sans réponse" : c.up))
      .child(div().id("stats-gear").size(22).mr(-4).flex_none().rounded(6).flex().items_center().justify_center().cursor_pointer().hover((s) => s.bg(t.foreground + "14"))
        .on_click(() => onSettings?.()).child(this.icon("settings", t.dim)));
    const root = v_flex().w(w).max_h(420).p(8).rounded(14).border_1().border_color(t.border).bg(t.popover).shadow_lg().text_size(13).text_color(t.foreground).child(head);
    if (c.mute) return root.child(v_flex().flex_none().px(8).pt(22).pb(20).gap(6).items_center()
      .child(this.icon("server", t.dim, 24))
      .child(div().line_height("18px").font_semibold().child("La machine ne répond pas"))
      .child(div().w_full().text_center().whitespace_normal().text_size(12).line_height("18px").text_color(t.muted).child(c.mute)));
    const body = [];
    if (c.cpu) {
      const color = tone(c.cpu.p, t.ansi10), pts = c.cpu.pts, last = pts[pts.length - 1];
      const extras = [];
      if (c.cpu.temp !== null) extras.push(mono(`${Math.round(c.cpu.temp)} °C`, c.cpu.temp >= 95 ? t.ansi9 : c.cpu.temp >= 80 ? t.ansi3 : t.muted).mr(4));
      if (c.cpu.fan) extras.push(h_flex().flex_none().mr(4).gap(4).items_center().child(this.icon("fan", t.dim)).child(mono(c.cpu.fan, t.muted)));
      body.push(section(line("cpu", "CPU", c.cpu.d, `${c.cpu.p} %`, ink(c.cpu.p), extras),
        div().relative().mt(4).w_full().h(26).flex_none()
          .child(div().absolute().left(0).right(0).top(13).h(0).border_t(1).border_dashed().border_color(t.foreground + "1f"))
          .children(pts.length > 1 ? [this.paint(this.curve(pts, PathBuilder.fill(), true), color + "26"), this.paint(this.curve(pts, PathBuilder.stroke(1.5)), color)] : [])
          .when(Boolean(last), (el) => el.child(div().absolute().right(-3).top(Math.round((1 - Math.min(1, last[1])) * 26 - 3)).size(6).rounded_full().bg(color)))
          .child(div().absolute().left(0).top(0).text_size(12).line_height("14px").text_color(t.dim).child("5 min"))));
    }
    if (c.gpu) body.push(section(line("gpu", "GPU", c.gpu.d, `${c.gpu.p} %`), track(c.gpu.p, t.foreground + "8c")));
    if (c.mem) body.push(section(line("memory-stick", "Mémoire", c.mem.d, c.mem.v, ink(c.mem.p)), track(c.mem.p, tone(c.mem.p, t.accent))));
    if (c.disk) body.push(section(line("hard-drive", "Disque", c.disk.d, c.disk.v, ink(c.disk.p)), track(c.disk.p, tone(c.disk.p, t.done))));
    if (c.net) {
      const { dl, ul } = c.net;
      body.push(section(line("network", "Réseau", c.net.d, c.net.ip),
        h_flex().h(20).mt(4).flex_none().gap(5).items_center()
          .child(this.icon("arrow-down", t.dim)).child(mono(c.net.down))
          .child(div().relative().flex_1().min_w(20).mx(4).h(20)
            .children(dl.length > 1 ? [this.paint(this.curve(dl, PathBuilder.fill(), true), t.foreground + "1f"), this.paint(this.curve(dl, PathBuilder.stroke(1.5)), t.foreground + "bf"), this.paint(this.curve(ul, PathBuilder.stroke(1)), t.dim)] : []))
          .child(this.icon("arrow-up", t.dim)).child(mono(c.net.up)),
        ...(c.net.pub || c.net.ping ? [h_flex().h(16).flex_none().gap(8).justify_between().items_center().child(mono(c.net.pub, t.dim).flex_shrink(1).min_w(0).truncate()).child(mono(c.net.ping, t.dim))] : [])));
    }
    if (c.batt) body.push(section(line("battery-medium", "Batterie", c.batt.d, c.batt.v)));
    if (c.procs) {
      const col = (text, width, color) => div().w(width).flex_none().text_right().font_family(MONO).text_size(12).text_color(color).child(text);
      body.push(div().h(1).flex_none().mx(8).my(4).bg(t.foreground + "14"));
      body.push(h_flex().h(22).flex_none().px(8).gap(8).items_center().text_size(12).text_color(t.dim).child(div().flex_1().child("Processus")).child(col("CPU", 48, t.dim)).child(col("Mém.", 52, t.dim)));
      c.procs.forEach((p) => body.push(h_flex().h(24).flex_none().px(8).gap(8).items_center().rounded(8)
        .child(div().flex_1().min_w(0).truncate().child(p.n)).child(col(p.c, 48, t.foreground)).child(col(p.m, 52, t.muted))));
    }
    return root.child(v_flex().id("stats-card-body").flex_1().min_h(0).overflow_y_scrollbar().children(body));
  }

  button(t, id, label, kind, onClick, sm = false) {
    const text = kind === "text";
    return div().id(id).flex_none().h(sm ? 28 : 34).px(text ? 4 : sm ? 10 : 14).flex().items_center().rounded(sm ? 7 : 9).cursor_pointer().text_size(sm ? 12 : 13)
      .when(text, (el) => el.font_medium().text_color(t.muted).hover((s) => s.text_color(t.foreground)))
      .when(!text, (el) => el.font_semibold().bg(kind === "primary" ? t.accent : t.foreground + "12").text_color(kind === "primary" ? t.accent_foreground ?? t.background : t.foreground).hover((s) => s.opacity(0.88)))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(label);
  }

  // The handle the window is moved by, an open hand over it: it reaches over the dialog's padding (pad)
  // to the top, left and right edges.
  dialogHead(t, title, sub, close, pad) {
    return h_flex().id("stats-head").h(48 + pad).flex_none().mt(-pad).mx(-pad).pt(pad).px(pad).gap(8).items_start().cursor_grab()
      .on_mouse_down("left", () => { this.headPress = true; })
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(18).line_height("24px").font_bold().child(title))
        .child(div().truncate().text_size(12).line_height("18px").text_color(t.muted).child(sub)))
      .child(div().id("stats-x").size(28).flex_none().rounded(8).flex().items_center().justify_center().text_color(t.muted).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child(svg(`mods/${MOD}/x.svg`).size(15)));
  }

  // Cards side by side in a dialog, as they open under the island: props.cards is a list of [machine view, width].
  renderCards(t) {
    const cfg = props().cfg, now = Date.now(), at = (o) => (o.okAt < 0 ? { ...o, okAt: now + o.okAt } : o);
    return h_flex().id("stats-cards").size_full().p(16).gap(16).items_start().bg(t.background).text_color(t.foreground)
      .children(props().cards.map(([o, w]) => v_flex().w(w).flex_none().child(this.island(t, o, cfg).border_color(t.accent + "8c")).child(this.card(t, model(at(o), cfg, w < 280, now), w).mt(6))));
  }

  // Which metrics show, machine by machine: what the card's gear opens.
  renderSettings(t) {
    const demo = props().demo, close = () => closeModal();
    const infos = demo ? DEMO_INFOS : shared("stats.info") ?? {};
    // Only the machine of the space it was opened from.
    const key = props().settings ?? "local", info = infos[key], label = info?.label ?? (key === "local" ? localLabel() : key);
    const cfg = demo ? { ...DEFAULTS, ...DEMO_METRICS[key], ...this.demoCfg[key] } : metricsOf(key);
    const set = (values, cx) => {
      if (demo) { this.demoCfg[key] = { ...this.demoCfg[key], ...values }; return cx.notify(); }
      const all = shared("stats.metrics") ?? {};
      setShared("stats.metrics", { ...all, [key]: { ...all[key], ...values } });
    };
    const state = (id) => available(info, id), usable = (id) => { const a = state(id); return !a.need && !a.na; };
    const active = METRICS.filter((id) => cfg[id] && usable(id)).length;
    const row = ([id, name, sub]) => {
      const a = state(id), ok = !a.need && !a.na, on = ok && cfg[id];
      return h_flex().h(44).flex_none().px(8).gap(10).items_center().rounded(10).bg(t.foreground + "0a")
        .child(Switch.new(`sw-${id}`).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).checked(on).disabled(!ok).on_change((v, cx) => set({ [id]: v }, cx))
          .w(30).h(18).p(2).flex().flex_none().rounded_full().bg(on ? t.accent : t.foreground + "24").when(on, (el) => el.justify_end()).when(ok, (el) => el.cursor_pointer()).when(!ok, (el) => el.opacity(0.45))
          .child(div().size(14).rounded_full().bg(on ? t.accent_foreground ?? t.background : t.muted)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_size(13).line_height("17px").font_semibold().text_color(ok ? t.foreground : t.muted).child(name))
          .child(div().truncate().text_size(12).line_height("15px").text_color(a.need ? t.ansi3 : t.muted).child(a.need ? `nécessite ${a.need}` : a.na ?? a.sub ?? sub)))
        .when(!demo && Boolean(a.na) && info?.os === "linux" && (id === "temp" || (id === "fans" && !info.fanUnread)) && this.install()?.status?.sensors !== "ok", (el) => el.child(this.detectButton(t, id, info)))
        .when(Boolean(a.need), (el) => el.child(this.toolButton(t, id, info, demo, () => { close(); this.openSensors(key, demo ? { info } : null); })));
    };
    const column = (rows) => v_flex().flex_1().min_w(0).gap(4).children(rows.map(row));
    return v_flex().id("stats-settings").w(760).p(20).bg(t.popover).text_color(t.foreground)
      .child(this.dialogHead(t, "Métriques affichées", [label, info?.osv, `${active} métrique${active > 1 ? "s" : ""} active${active > 1 ? "s" : ""} sur ${METRICS.length}`].filter(Boolean).join(" · "), close, 20))
      .child(h_flex().flex_none().mt(16).gap(16).items_start()
        .child(column(SETTINGS_ROWS.filter((_r, i) => i % 2 === 0))).child(column(SETTINGS_ROWS.filter((_r, i) => i % 2 === 1))))
      .child(this.rateRow(t, key, demo, set))
      .when(!demo, (el) => el.child(this.console(t, info, this.install())))
      .child(h_flex().h(34).flex_none().mt(16).gap(8).items_center()
        .child(h_flex().flex_1().gap(5).items_center().text_size(12).text_color(t.muted)
          .child(div().px(6).py(1).rounded(5).bg(t.foreground + "12").font_family(MONO).child("Échap")).child("pour fermer"))
        // Everything but the public address, which calls an outside service: that one is switched on by hand.
        .child(this.button(t, "st-all", "Tout réactiver", "secondary", (cx) => set(Object.fromEntries(METRICS.filter((id) => id !== "pubip").map((id) => [id, true])), cx)))
        .child(this.button(t, "st-close", "Fermer", "primary", close)));
  }

  // The machine the dialog (sensors or settings) is about.
  mkey() {
    return props().sensors ?? props().settings;
  }

  install() {
    return props().demo ? props().demo.inst : shared("stats.install")?.[this.mkey()];
  }

  // Each tool installs in its own background terminal of the machine, all at once; its output goes to its
  // own log and ends with a "== name : code n ==" line.
  startInstall(info, list, cx, key = this.mkey()) {
    const machine = key === "local" ? null : key, ps = info.os === "windows" && !machine;
    const save = (fn) => { const now = shared("stats.install")?.[key] ?? {}; setShared("stats.install", { ...(shared("stats.install") ?? {}), [key]: fn({ status: {}, code: {}, terminals: {}, ...now }) }); };
    list = list.filter((r) => shared("stats.install")?.[key]?.status?.[r.id] !== "run");
    if (!list.length) return;
    const stamp = Date.now();
    save((v) => ({ ...v, logs: { ...v.logs, ...Object.fromEntries(list.map((r) => [r.id, null])) }, status: { ...v.status, ...Object.fromEntries(list.map((r) => [r.id, "run"])) }, code: Object.fromEntries(Object.entries(v.code).filter(([id]) => !list.some((r) => r.id === id))) }));
    this.tab = list[0].id;
    for (const r of list) {
      if (r.id === "lhm" && machine) { this.installOverSsh(r, machine, stamp, save, cx); continue; }
      // sudo asks for its password in the log (-S: from stdin, prompt on stderr), and the dialog sends it to
      // the terminal; the terminal doesn't echo it.
      const cmd = r.flag === "sudo" ? `stty -echo 2>/dev/null; ${r.cmd.replace(/(^|&& |\| |\|\| |; |\{ )sudo /g, `$1sudo -S -p '${SUDO_PROMPT} ' `)}` : r.cmd;
      const step = ps ? `Write-Host "== ${r.name} =="; ${cmd}; Write-Host "== ${r.name} : code $LASTEXITCODE =="` : `printf '== ${r.name} ==\\n'; ${cmd}; echo "== ${r.name} : code $? =="`;
      cx.spawn(async (cx) => {
        let terminal = null;
        try {
          let argv = ["powershell", "-NoProfile", "-Command", step];
          if (!ps) {
            const log = await newLog(r.id, machine);
            save((v) => ({ ...v, logs: { ...v.logs, [r.id]: log } }));
            argv = ["sh", "-c", `PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"; export HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_COLOR=1 CLICOLOR_FORCE=1; { ${step}; } 2>&1 | tee '${log}'`];
          }
          const res = await exec("hc", ["run", "--bg", "--json", "--no-parent", "--name", `capteurs-${r.id}-${stamp % 100000}`, ...(machine ? ["--on", machine] : []), "--", ...argv]);
          terminal = JSON.parse(res.stdout).address;
        } catch {}
        save((v) => ({ ...v, status: { ...v.status, [r.id]: terminal ? "run" : "fail" }, terminals: { ...v.terminals, [r.id]: terminal } }));
        cx.notify();
      });
    }
    cx.notify();
  }

  // LibreHardwareMonitor on another Windows machine: its script runs in an SSH session from here, which
  // Windows gives an admin's full rights (no prompt on the PC's screen). The log is written here.
  installOverSsh(r, machine, stamp, save, cx) {
    cx.spawn(async (cx) => {
      let terminal = null;
      try {
        const target = JSON.parse((await exec("hc", ["machine", "ls", "--json"])).stdout).machines.find((m) => m.name === machine)?.target;
        if (!target) throw new Error("no ssh target");
        const log = await newLog(r.id, null);
        save((v) => ({ ...v, logs: { ...v.logs, [r.id]: log } }));
        const sh = `{ printf '== ${r.name} ==\n'; ssh -o BatchMode=yes -o ConnectTimeout=10 ${target} powershell -NoProfile -NonInteractive -Command - < '${appHome()}/mods/${MOD}/lhm-install.ps1' 2>/dev/null; } 2>&1 | tee '${log}'`;
        const res = await exec("hc", ["run", "--bg", "--json", "--no-parent", "--name", `capteurs-${r.id}-${stamp % 100000}`, "--", "sh", "-c", sh]);
        terminal = JSON.parse(res.stdout).address;
      } catch {}
      save((v) => ({ ...v, here: { ...v.here, [r.id]: Boolean(terminal) }, status: { ...v.status, [r.id]: terminal ? "run" : "fail" }, terminals: { ...v.terminals, [r.id]: terminal } }));
      cx.notify();
    });
  }

  // A settings row's install button for the tool its metric needs: installs that tool alone, here, next to
  // any other install. Without a command (no Homebrew), the sensors dialog explains.
  toolButton(t, id, info, demo, fallback) {
    const name = available(info, id).need, r = sensorRows(info, this.install()).find((x) => x.name === name);
    const busy = (label, spin) => h_flex().id(`in-${id}`).flex_none().h(28).px(10).gap(6).items_center().rounded(7).text_size(12).font_semibold().bg(t.foreground + "12").text_color(t.muted)
      .child(stateIcon(t, spin ? "working" : "success")).child(label);
    if (!r?.cmd || demo) return this.button(t, `in-${id}`, "Installer", "secondary", fallback, true);
    if (r.state === "run") return busy("Installation…", true);
    if (r.state === "ok") return busy("Installé", false).text_color(t.ansi2);
    return this.button(t, `in-${id}`, r.state === "fail" ? "Réessayer" : "Installer", "secondary", (cx) => this.startInstall(info, [r], cx), true);
  }

  // How often the machine is read: a segmented choice, with how long one reading takes there.
  rateRow(t, key, demo, set) {
    const rate = demo ? this.demoCfg[key]?.rate ?? 2000 : rateOf(key), took = TOOK[key];
    const label = (ms) => `${String(ms / 1000).replace(".", ",")} s`;
    return h_flex().flex_none().mt(12).h(52).px(12).gap(12).items_center().rounded(10).bg(t.foreground + "0a")
      .child(this.icon("refresh", t.dim, 15))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(13).line_height("17px").font_semibold().child("Fréquence de lecture"))
        .child(div().truncate().text_size(12).line_height("15px").text_color(t.muted)
          .child(took ? `une lecture prend ${(took / 1000).toFixed(1).replace(".", ",")} s sur cette machine` : "plus court : courbes plus fines, machine plus sollicitée")))
      .child(h_flex().flex_none().p(2).gap(2).rounded(8).bg(t.foreground + "0d").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .children(RATES.map((ms) => div().id(`rate-${ms}`).h(26).px(10).flex().items_center().rounded(6).cursor_pointer().text_size(12).font_semibold()
          .bg(ms === rate ? t.accent : t.foreground + "00").text_color(ms === rate ? t.accent_foreground ?? t.background : t.muted)
          .when(ms !== rate, (el) => el.hover((st) => st.bg(t.foreground + "12").text_color(t.foreground)))
          .on_click((_e, cx) => set({ rate: ms }, cx)).child(label(ms)))));
  }

  // lm-sensors is there but finds no sensor: sensors-detect again (the install's command), with its console.
  // Once it has run here, the button goes: what it didn't find, the board doesn't expose.
  detectButton(t, id, info) {
    const r = sensorRows(info, null).find((x) => x.id === "sensors"), st = this.install()?.status?.sensors;
    if (!r?.cmd) return div();
    if (st === "run") return h_flex().id(`dt-${id}`).flex_none().h(28).px(10).gap(6).items_center().rounded(7).text_size(12).font_semibold().bg(t.foreground + "12").text_color(t.muted)
      .child(stateIcon(t, "refreshing")).child("Détection…");
    return this.button(t, `dt-${id}`, "Détecter", "secondary", (cx) => this.startInstall(info, [r], cx), true);
  }

  // The password the log asks for goes to the install's terminal, as if typed; nothing keeps it. Only to
  // the same terminal, still live, whose log still ends on sudo's prompt: otherwise it is dropped.
  sendPassword(cx) {
    const key = this.mkey(), id = this.tab, inst = shared("stats.install")?.[key], term = inst?.terminals?.[id], pw = this.pw.value();
    if (!term || !pw) return;
    this.pw.set_value("");
    this.pwAt = { ...this.pwAt, [id]: this.logs[id]?.lines.length ?? 0 };
    cx.spawn(async () => {
      const live = await exec("hc", ["get", term]).then((g) => JSON.parse(g.stdout).state === "live").catch(() => false);
      const out = live ? await this.readLog(key, id, inst) : null;
      const last = (out ?? "").split("\n").map((l) => plain(l).replace(/\r+$/, "").split("\r").pop()).filter((l) => l.trim()).at(-1) ?? "";
      if (live && /^\[sudo\] mot de passe : ?$/.test(last.replace(/^.*(?=\[sudo\] )/, "")) && shared("stats.install")?.[key]?.terminals?.[id] === term) exec("hc", ["send", term, pw]).catch(() => {});
    });
    cx.notify();
  }

  // An install's output: its log (colored copy, sh), or for a local PowerShell install the terminal's plain text.
  async readLog(key, id, inst) {
    const ps = shared("stats.info")?.[key]?.os === "windows" && key === "local", here = inst.here?.[id];
    try {
      const res = ps && !here ? await exec("hc", ["read", inst.terminals?.[id] ?? "", "--lines", "500"]) : await exec("cat", [inst.logs?.[id] ?? ""], here || key === "local" ? {} : { on: key });
      return res.code === 0 ? res.stdout : null;
    } catch { return null; }
  }

  // While a tool is installing, reads its log every second. The bar (always there) drives the installs:
  // each tool's exit code. A dialog only shows the logs, read until their result line.
  pollInstall(cx, key = this.mkey(), drive = false) {
    const inst = shared("stats.install")?.[key], info = shared("stats.info")?.[key];
    if (!info || !inst?.status) return;
    this.polling ??= new Set(); this.logs ??= {};
    for (const r of sensorRows(info, null)) {
      const id = r.id, done = this.logs[id]?.done, run = inst.status[id] === "run";
      if (this.polling.has(`${key}:${id}`) || (drive ? !run : !run && (done || !this.logs[id]))) continue;
      this.polling.add(`${key}:${id}`);
      cx.spawn(async (cx) => {
        const out = await this.readLog(key, id, inst);
        this.polling.delete(`${key}:${id}`);
        const result = out === null ? null : new RegExp(`== ${r.name} : code (-?\\d+) ==`).exec(plain(out));
        if (!drive) {
          if (out === null) return;
          this.logs[id] = { lines: out.split("\n").map(ansi).filter((l) => l.some((g) => g.text.trim())).slice(-500), done: Boolean(result) };
          // The console's first output: it unfolds over a few frames.
          if (!this.consoleAt) {
            this.consoleAt = Date.now();
            const unfold = cx.timer.every(16, (cx) => { cx.notify(); if (Date.now() - this.consoleAt > CONSOLE_MS) unfold.cancel(); });
          }
          if (this.tab === id) this.followLog();
          if (this.askPassword(id, inst)) this.pw?.focus();
          return cx.notify();
        }
        // No output yet: the run is still starting. Still none after 20 s: it never started.
        this.misses ??= {};
        if (out === null && (this.misses[`${key}:${id}`] = (this.misses[`${key}:${id}`] ?? 0) + 1) < 20) return;
        delete this.misses[`${key}:${id}`];
        if (out !== null && !result) {
          const term = shared("stats.install")?.[key]?.terminals?.[id];
          const live = !term || (await exec("hc", ["get", term]).then((g) => JSON.parse(g.stdout).state === "live").catch(() => true));
          if (live) return;
        }
        const now = shared("stats.install")?.[key] ?? inst;
        if (now.terminals?.[id]) exec("hc", ["rm", now.terminals[id]]).catch(() => {});
        setShared("stats.install", { ...(shared("stats.install") ?? {}), [key]: { ...now, status: { ...now.status, [id]: result?.[1] === "0" ? "ok" : "fail" }, code: { ...now.code, ...(result ? { [id]: Number(result[1]) } : {}) }, terminals: { ...now.terminals, [id]: null } } });
        cx.notify();
      });
    }
  }

  // sudo waits for its password: the log ends on its prompt, written after the last password sent.
  askPassword(id, inst) {
    const lines = this.logs?.[id]?.lines ?? [], last = lines.at(-1)?.map((g) => g.text).join("") ?? "";
    return inst?.status?.[id] === "run" && last.includes(SUDO_PROMPT) && this.pwAt?.[id] !== lines.length;
  }

  // The view follows the output until it's scrolled up, and again once it's back at the end.
  followLog() {
    const sc = this.logScroll, y = sc.offset().y, n = this.logs[this.tab]?.lines.length ?? 0;
    if (y < (this.logY ?? 0) - 2) this.follow = false;
    if (y + sc.viewport_size().height >= sc.content_size().height - 24) this.follow = true;
    this.logY = y;
    if (this.follow !== false && n) sc.scroll_to_item(n - 1);
  }

  // The installs' output, read-only: one tab per tool with its state, then its colored lines, ending on a
  // result line ("== name : code n ==").
  console(t, info, inst) {
    const tabs = sensorRows(info, null).filter((r) => this.logs?.[r.id] && inst?.status?.[r.id]);
    if (!tabs.length) { this.consoleAt = null; return div(); }
    const cur = tabs.find((r) => r.id === this.tab) ?? tabs[0], lines = this.logs[cur.id].lines;
    const look = (id) => ({ run: [t.accent, "En cours"], fail: [t.ansi1, "Échec"], ok: [t.ansi2, "Terminé"] })[inst.status[id]] ?? [t.muted, ""];
    const mark = (id, size) => stateIcon(t, { run: "working", fail: "failed", ok: "success" }[inst.status[id]] ?? "none", size);
    const line = (runs, i) => {
      const text = runs.map((r) => r.text).join("").trim(), result = /^== (.+) : code (-?\d+) ==$/.exec(text);
      if (/^== (.+) ==$/.test(text) && !result) return div().id(`lg-${i}`).h(0);
      if (result) {
        const ok = result[2] === "0", tone = ok ? t.ansi2 : t.ansi1;
        return h_flex().id(`lg-${i}`).mt(4).mb(2).gap(6).items_center().text_color(tone).font_semibold()
          .child(stateIcon(t, ok ? "success" : "failed")).child(ok ? `${result[1]} installé` : `${result[1]} en échec (code ${result[2]})`);
      }
      // A question sensors-detect answers itself (automatic mode: the capitalised default).
      const auto = /\((YES|yes|NO|no)\/(YES|yes|NO|no)(\/selectively)?\):?\s*$/.exec(text), answer = auto && (/YES/.test(auto[0]) ? "oui" : "non");
      return h_flex().id(`lg-${i}`).w_full().min_w(0).flex_wrap().children(runs.map((r) => div().max_w_full().whitespace_normal().text_color(r.fg === null ? t.foreground + "b3" : t[`ansi${r.fg}`] ?? t.foreground)
        .when(r.bold, (el) => el.font_semibold()).when(r.dim, (el) => el.opacity(0.6)).child(r.text)))
        .when(Boolean(answer), (el) => el.child(div().ml(6).text_color(t.accent).child(`→ ${answer}, automatique`)));
    };
    const tab = (r) => {
      const on = r.id === cur.id;
      return h_flex().id(`sn-tab-${r.id}`).h_full().px(4).gap(7).items_center().cursor_pointer().border_b_2().border_color(on ? t.accent : t.foreground + "00")
        .text_size(12).font_semibold().text_color(on ? t.foreground : t.muted).hover((st) => st.text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { this.tab = r.id; this.follow = true; this.logY = 0; this.logScroll.scroll_to_item(Math.max(0, (this.logs[r.id]?.lines.length ?? 1) - 1)); cx.notify(); })
        .child(mark(r.id, 11)).child(r.name);
    };
    const state = look(cur.id), uac = inst.status[cur.id] === "run" && lines.some((l) => /Expect a prompt|run as administrator/i.test(l.map((g) => g.text).join("")));
    const box = v_flex().id("sn-console").flex_none().mt(12).rounded(10).border_1().border_color(t.foreground + "14").bg(t.background).overflow_hidden()
      .child(h_flex().h(38).flex_none().px(14).gap(14).items_center().border_b(1).border_color(t.foreground + "0f")
        .child(svg("mods/stats-panel/square-terminal.svg").size(13).flex_none().text_color(t.muted))
        .children(tabs.map(tab))
        .child(div().flex_1())
        .child(div().font_family(MONO).text_size(11).text_color(t.muted).child(`${lines.length} lignes`))
        // The output as plain text, to paste elsewhere.
        .child(h_flex().id("sn-copy").flex_none().h(24).px(7).gap(5).items_center().rounded(6).cursor_pointer().text_size(11.5).font_semibold()
          .text_color(this.copied === cur.id ? t.ansi2 : t.muted).hover((st) => st.bg(t.foreground + "12").text_color(t.foreground))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => {
            cx.write_to_clipboard(lines.map((l) => l.map((g) => g.text).join("")).join("\n"));
            this.copied = cur.id; cx.notify();
            cx.timer.after(1500, (cx) => { this.copied = null; cx.notify(); });
          })
          .child(this.icon(this.copied === cur.id ? "check" : "copy", this.copied === cur.id ? t.ansi2 : t.dim, 12)).child(this.copied === cur.id ? "Copié" : "Copier"))
        .child(h_flex().gap(5).items_center().px(8).py(1).rounded_full().bg(state[0] + "1f").text_size(11).font_semibold().text_color(state[0])
          .child(mark(cur.id, 11)).child(state[1])))
      .when(uac, (el) => el.child(h_flex().flex_none().px(16).py(8).gap(8).items_center().bg(t.ansi3 + "14").border_b(1).border_color(t.foreground + "0f")
        .text_size(12).line_height("16px").text_color(t.ansi3).child(div().size(6).flex_none().rounded_full().bg(t.ansi3))
        .child(div().flex_1().whitespace_normal().child(`Windows attend ton accord : accepte la demande administrateur sur l'écran de ${info.label ?? "la machine"}.`))))
      .when(Boolean(this.pw) && this.askPassword(cur.id, inst), (el) => {
        const retry = lines.slice(-3).some((l) => /try again|réessayez|incorrect/i.test(l.map((g) => g.text).join("")));
        return el.child(h_flex().flex_none().px(16).py(10).gap(10).items_center().bg(t.accent + "12").border_b(1).border_color(t.foreground + "0f")
          .child(v_flex().flex_1().min_w(0).text_size(12).line_height("16px")
            .child(div().font_semibold().text_color(retry ? t.ansi1 : t.foreground).child(retry ? "Mot de passe refusé, réessaie" : `sudo demande le mot de passe de ${info.label ?? "la machine"}`))
            .child(div().text_color(t.muted).child("Envoyé au terminal de l'installation, sans être affiché ni gardé.")))
          .child(div().w(200).h(30).flex_none().px(10).flex().items_center().rounded(7).bg(t.foreground + "0d").border_1().border_color(t.foreground + "24")
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .child(Input.new(this.pw).flex_1().text_size(12.5).text_color(t.foreground)))
          .child(this.button(t, "sn-pw", "Envoyer", "primary", (cx) => this.sendPassword(cx), true)));
      })
      .child(div().flex_none().py(14).child(v_flex().id("sn-log").h(320).px(18).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).overflow_y_scrollbar().track_scroll(this.logScroll)
        .font_family(MONO).text_size(11.5).line_height("18px").children(lines.map(line))));
    // Unfolds: its height and opacity ease in (cubic) from nothing.
    const k = Math.min(1, (Date.now() - (this.consoleAt ?? 0)) / CONSOLE_MS), eased = 1 - Math.pow(1 - k, 3);
    if (k >= 1) return box;
    return div().flex_none().overflow_hidden().h(Math.round(eased * CONSOLE_H)).opacity(eased).child(box);
  }

  // The tools the machine's system can install, and their state: opened once a day, or from the settings.
  renderSensors(t) {
    const key = props().sensors, demo = props().demo, close = () => closeModal();
    const info = demo ? demo.info : shared("stats.info")?.[key], inst = this.install();
    if (!info) return div().w(720).h(120).bg(t.popover);
    const rows = sensorRows(info, inst), count = (state) => rows.filter((r) => r.state === state).length;
    const todo = rows.filter((r) => r.state === "miss" && r.cmd), busy = count("run") + count("fail") > 0, brewless = count("req") > 0;
    const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
    let status = "tout est installé";
    if (count("run")) status = "installation en cours";
    else if (brewless) status = "Homebrew requis";
    else if (count("miss")) status = plural(count("miss"), "outil manquant", "outils manquants");
    else if (count("fail")) status = `${count("fail")} en échec`;
    const CHIPS = { ok: [t.ansi2, "1f", "Installé"], miss: [t.ansi3, "1f", "Manquant"], run: [t.accent, "26", "En cours"], fail: [t.ansi1, "1f", "Échec"], req: [t.ansi3, "1f", "Requis"], drv: [t.ansi2, "1f", "Fourni par le pilote"] };
    const chip = (text, color, alpha) => div().flex_none().px(9).py(2).rounded_full().bg(color ? color + alpha : t.foreground + "12").text_size(12).line_height("16px").font_semibold().text_color(color ?? t.muted).child(text);
    const act = (fn) => (cx) => { if (!demo) fn(cx); };
    const never = act(() => { setShared("stats.sensors", { ...(shared("stats.sensors") ?? {}), [key]: "never" }); close(); });
    const tool = (r) => {
      const [color, alpha, word] = CHIPS[r.state] ?? [null, "", "En attente"];
      const brings = r.state === "req"
        ? h_flex().flex_wrap().text_size(12).line_height("18px").text_color(t.muted).child(BREW_NOTE[0])
          .child(div().id("brew-link").cursor_pointer().underline().text_color(t.accent).on_click((_e, cx) => cx.open_url("https://brew.sh")).child(BREW_NOTE[1])).child(BREW_NOTE[2])
        : div().whitespace_normal().text_size(12).line_height("18px").text_color(t.muted).child(r.brings);
      return v_flex().flex_none().p(12).rounded(10).bg(t.foreground + "0a").border_1().border_color(r.state === "fail" ? t.ansi1 + "66" : t.foreground + "00")
        .child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(14).line_height("20px").font_bold().child(r.name))
          .when(Boolean(r.flag), (el) => el.child(chip(r.flag)))
          .child(chip(word, color, alpha)))
        .child(brings)
        .when(Boolean(r.cmd), (el) => el.child(div().mt(8).px(8).py(6).rounded(6).bg(t.background).whitespace_normal().font_family(MONO).text_size(12).line_height("18px").child(r.cmd)))
        .when(r.state === "fail", (el) => el.child(h_flex().mt(8).gap(8).items_center()
          .child(div().flex_1().min_w(0).whitespace_normal().text_size(12).line_height("18px").text_color(t.ansi1).child(failText(inst?.code?.[r.id])))
          .when(Boolean(r.cmd), (el) => el.child(this.button(t, `retry-${r.id}`, "Réessayer", "secondary", act((cx) => this.startInstall(info, [r], cx)), true)))));
    };
    const ask = (last) => [this.button(t, "sn-never", "Ne plus demander", "text", never), div().flex_1(), this.button(t, "sn-later", "Plus tard", "secondary", close), last];
    let foot = [div().flex_1(), this.button(t, "sn-close", "Fermer", "primary", close)];
    const loading = h_flex().id("sn-install").flex_none().h(34).px(14).gap(8).items_center().rounded(9).text_size(13).font_semibold().bg(t.accent).opacity(0.7).text_color(t.accent_foreground ?? t.background)
      .child(svg("state-icons/working.svg").size(14).flex_none()).child("Installation…");
    if (count("run")) foot = [div().flex_1(), this.button(t, "sn-close", "Fermer", "secondary", close), loading];
    else if (busy) foot = [div().flex_1().text_size(12).text_color(t.muted).child(`${count("fail")} en échec`), this.button(t, "sn-close", "Fermer", "primary", close)];
    else if (brewless) foot = ask(this.button(t, "sn-brew", "Ouvrir brew.sh", "primary", (cx) => cx.open_url("https://brew.sh")));
    else if (todo.length) foot = ask(this.button(t, "sn-install", "Installer", "primary", act((cx) => this.startInstall(info, todo, cx))));
    return v_flex().id("stats-sensors").w(720).p(24).bg(t.popover).text_color(t.foreground)
      .child(this.dialogHead(t, "Installer les capteurs", [info.label, info.osv, status].filter(Boolean).join(" · "), close, 24))
      .child(v_flex().flex_none().mt(12).gap(8).children(rows.map(tool)))
      .child(div().flex_none().mt(12).whitespace_normal().text_size(12).line_height("18px").text_color(t.muted).child(sensorNote(info, rows)))
      .when(!demo, (el) => el.child(this.console(t, info, inst)))
      .child(h_flex().h(34).flex_none().mt(16).gap(8).items_center().children(foot));
  }
}
