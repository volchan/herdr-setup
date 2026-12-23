import { View, div, svg, PathBuilder } from "gpui-kit";
import { v_flex, h_flex, HoverCard, Switch, ScrollHandle, InputState, Input } from "gpui-base";
import { shared, setShared, theme, run, exec, checking, window, layout, props, nextCommand, openOverlay, closeOverlay, appHome } from "herdr";
import { activeMachine, readStats, readPublicIp, METRICS } from "./stats.js";
import { dragPress, dragOver } from "./drag.js";
import { t, loadStrings, lang } from "./i18n.js";
import { dialogKit, APPLIED_MS } from "./dialog.js";

const STATE_TOKEN = { working: "working", waiting: "blocked", done: "done", idle: "idle", queued: "ansi3", refresh: "dim", refreshing: "working", success: "ansi2", failed: "ansi1", warning: "ansi3", info: "accent", paused: "ansi3", stopped: "dim", offline: "dim", none: "dim" };
const stateIcon = (th, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(th[STATE_TOKEN[state]]);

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

const fr = (v, d = 1) => v.toFixed(d).replace(".", lang() === "fr" ? "," : ".");
const whole = (v) => fr(v).replace(/[.,]0$/, "");
const two = (v) => String(v).padStart(2, "0");
const thousands = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, lang() === "fr" ? " " : ",");
const rate = (b) => (b >= 1e6 ? `${fr(b / 1e6)} ${t("unit.mbs")}` : `${Math.round(b / 1000)} ${t("unit.kbs")}`);
const gb = (v) => `${v} ${t("unit.gb")}`;
const hm = (min) => `${Math.floor(min / 60)} h ${two(Math.round(min) % 60)}`;
const uptime = (sec) => {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return h ? `${d} ${t("unit.day")} ${h} h` : `${d} ${t("unit.day")}`;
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
  const c = { remote, name: remote ? o.machine : t("card.thisMachine"), os: "", up: "" };
  if (!s) return { ...c, mute: o.okAt ? t("card.lastReading", { ago: ago(now - o.okAt) }) : t("card.noReading") };
  if (!n) c.os = remote ? s.osv : `${o.label} · ${s.osv}`;
  if (s.up !== null) c.up = n ? uptime(s.up) : t("card.up", { time: uptime(s.up) });
  if (cfg.cpu) {
    const temp = cfg.temp && s.temp !== null ? s.temp : null, fan = cfg.fans && s.fan !== null ? s.fan : null;
    const load = s.load === null ? null : temp === null && fan === null ? t("card.load", { load: fr(s.load, 2) }) : fr(s.load, 2);
    c.cpu = { p: s.cpu, d: n ? "" : [s.cores ? t("card.cores", { n: s.cores }) : null, load].filter(Boolean).join(" · "), temp, fan: fan === null ? "" : thousands(fan), pts: o.cpu.map(([x, v]) => [x, v / 100]) };
  }
  if (cfg.gpu && s.gpu) {
    const g = s.gpu, apple = /^Apple /.test(g.name);
    const d = [g.name, apple ? t("card.unifiedMemory") : null, g.mem ? `${fr(g.mem[0] / 1024)} / ${gb(whole(g.mem[1] / 1024))}` : null, g.temp === null ? null : `${Math.round(g.temp)} °C`];
    c.gpu = { p: g.pct, d: n ? g.name.replace(/^Apple /, "") : d.filter(Boolean).join(" · ") };
  }
  if (cfg.mem && s.memTotal) {
    const used = s.memUsed / GIB, total = s.memTotal / GIB, of = total >= 2 ? String(Math.round(total)) : fr(total);
    let swap = "";
    if (cfg.swap && s.swapUsed !== null) {
      if (s.os !== "linux") swap = `swap ${gb(fr(s.swapUsed / 1024))}`;
      else if (s.swapTotal) swap = `swap ${fr(s.swapUsed / 1024)} / ${gb(whole(s.swapTotal / 1024))}`;
    }
    c.mem = { p: s.mem, d: n ? t("card.memOf", { total: gb(of) }) : swap, v: n ? gb(fr(used)) : `${fr(used)} / ${gb(of)}` };
  }
  if (cfg.disk && s.diskTotal) {
    // One line per disk, named when there are several. macOS counts a disk in billions of bytes, the others in GiB.
    const unit = s.os === "macos" ? 1e9 / 1024 : GIB;
    const list = s.disks?.length > 1 ? s.disks : [{ name: t("metric.disk"), pct: s.disk, total: s.diskTotal, free: s.diskFree }];
    c.disks = list.map((k) => {
      const total = k.total / unit, free = k.free / unit, used = Math.round(total - free);
      return { name: k.name, p: k.pct, d: n && list.length > 1 ? gb(Math.round(free)) : t("card.diskFree", { size: gb(Math.round(free)) }), v: n ? gb(used) : `${used} / ${gb(Math.round(total))}` };
    });
  }
  if (cfg.net && s.net) {
    const top = Math.max(1, ...o.down.map((p) => p[1]), ...o.up.map((p) => p[1])), scale = (list) => list.map(([x, v]) => [x, v / top]);
    const last = (list) => (list.length ? rate(list[list.length - 1][1]) : "–");
    const ping = cfg.ping && s.ping !== null ? `${n ? "" : "ping "}${s.ping < 1 ? "<1" : Math.round(s.ping)} ms` : "";
    c.net = { d: n ? "" : s.net.type, ip: s.net.ip ?? "", down: last(o.down), up: last(o.up), pub: cfg.pubip && o.pub ? (n ? o.pub : t("card.publicIp", { ip: o.pub })) : "", ping, dl: scale(o.down), ul: scale(o.up) };
  }
  if (cfg.batt && s.batt) {
    const b = s.batt, time = b.min ? hm(b.min) : null, cycles = b.cycles === null ? null : `${b.cycles} cycles`;
    const word = { discharging: t("batt.discharging"), charging: t("batt.charging"), full: t("batt.full") }[b.state];
    c.batt = { d: n ? (b.state === "discharging" && time ? t("batt.left", { time }) : word) : [word, time, cycles].filter(Boolean).join(" · "), v: `${b.pct} %` };
  }
  if (cfg.procs && s.procs.length) c.procs = s.procs.map((p) => ({ n: p.name, c: `${fr(p.cpu)} %`, m: p.rss >= GIB ? gb(fr(p.rss / GIB)) : `${Math.round(p.rss / 1024)} ${t("unit.mb")}` }));
  return c;
}

// Apple Silicon, ARM boards and Windows on ARM; before the first reading of the architecture, a Mac counts as Apple Silicon.
const isArm = (info) => /^(arm|aarch)/i.test(info.arch ?? (info.os === "macos" ? "arm64" : ""));
// What the dialogs' subtitle says of the system: "Ubuntu 24.04 · x86_64 · VM".
const system = (info) => [info?.osv, info?.arch, { vm: t("virt.vm"), container: t("virt.container") }[info?.virt]].filter(Boolean);

// Which metrics a machine can show: { sub } when it can, { need } when a tool is missing, { na } without the hardware.
function available(info, id) {
  if (!info) return {};
  if (id === "gpu" && !info.hw.gpu) return { na: t("avail.noGpu") };
  if (id === "batt" && !info.hw.batt) return { na: t("avail.noBattery") };
  if (id !== "temp" && id !== "fans") return {};
  const has = (tool) => info.tools.includes(tool), macmon = info.os === "macos" && id === "temp" && isArm(info);
  let [tool, name] = { macos: macmon ? ["macmon", "macmon"] : ["ismc", "iSMC"], linux: ["sensors", "lm-sensors"] }[info.os] ?? ["lhm", "LibreHardwareMonitor"];
  if (info.hw[id]) {
    if (!has(tool)) name = info.os !== "macos" ? t("avail.theSystem") : has("macmon") ? "macmon" : "iSMC";
    return { sub: id === "temp" ? t("avail.tempReadBy", { name }) : t("avail.fansReadBy", { name }) };
  }
  if (info.virt === "vm" || info.virt === "container") return { na: info.virt === "vm" ? t("avail.vm") : t("avail.container") };
  // No build of the tool for this machine, or no way to install it: nothing to ask for.
  const row = sensorRows(info, null).find((r) => r.id === tool);
  if (!has(tool) && row?.state !== "na") return { need: name };
  if (info.os === "windows") return { na: isArm(info) ? t("avail.lhmArm") : t("avail.lhmNotRunning") };
  if (row?.state === "na" && !isArm(info)) return { na: t("avail.noPm") };
  if (id === "fans" && info.fanUnread) return { na: t("avail.fanUnread") };
  return { na: id === "temp" ? t("avail.noSensor") : t("avail.noFan") };
}

// The tools of the machine's system, each with its state: ok, miss, wait (nothing to run yet), req, drv, run, fail.
function sensorRows(info, inst) {
  const has = (tool) => info.tools.includes(tool), rows = [];
  const live = (id, base) => (has(id) ? "ok" : inst?.status?.[id] ?? base);
  // A virtual machine or a container: no sensor to read, whatever is installed.
  if (info.virt === "vm" || info.virt === "container") rows.push({ id: "virt", name: info.virt === "vm" ? t("sensors.vm") : t("sensors.container"), state: "na", brings: t("sensors.virtBrings") });
  else if (info.os === "macos") {
    // macmon is Apple Silicon only; on an Intel Mac, iSMC reads the temperature too.
    const brew = has("brew"), base = brew ? "miss" : "wait", sudo = brew ? ` ${t("sensors.noSudo")}` : "", arm = isArm(info);
    if (!brew && !(has("ismc") && (has("macmon") || !arm))) rows.push({ id: "brew", name: "Homebrew", state: "req" });
    if (arm) rows.push({ id: "macmon", name: "macmon", brings: `${t("sensors.macmonBrings")}${sudo}`, cmd: brew ? "brew install macmon" : null, state: live("macmon", base) });
    rows.push({ id: "ismc", name: "iSMC", brings: `${t(arm ? "sensors.ismcBrings" : "sensors.ismcBringsIntel")}${sudo}`, cmd: brew ? "brew tap dkorunic/tap && brew trust --formula dkorunic/tap/ismc && brew install --formula dkorunic/tap/ismc" : null, state: live("ismc", base) });
  } else if (info.os === "linux") {
    // sensors-detect finds the fan controller's chip; in automatic mode it leaves its drivers out of the
    // modules loaded at boot, so they're taken from its summary, loaded now and kept for the next boots.
    // Without them, most boards show only the CPU temperature.
    const pkg = { apt: "sudo apt install -y lm-sensors", dnf: "sudo dnf install -y lm_sensors", pacman: "sudo pacman -S --noconfirm lm_sensors" }[info.pm];
    const detect = "t=$(mktemp) && trap 'rm -f \"$t\"' EXIT && sudo sensors-detect --auto | tee \"$t\"; m=$(sed -n '/#----cut here----/,/#----cut here----/p' \"$t\" | grep -v '^#'); [ -z \"$m\" ] || { printf '%s\\n' $m | sudo tee /etc/modules-load.d/herdr-sensors.conf >/dev/null && sudo modprobe -a $m && echo " + JSON.stringify(`${t("sensors.driversLoaded")} `) + "$m; }";
    const cmd = pkg ? `${pkg} && { ${detect}; }` : null;
    // ARM boards: the system's thermal zones and hwmon already give what lm-sensors would (sensors-detect probes x86 chips).
    // Without any package manager (a NAS's firmware), nothing can install it.
    if (isArm(info) && !has("sensors")) rows.push({ id: "sensors", name: "lm-sensors", state: "na", brings: t("sensors.lmArm") });
    else if (!info.pm && !has("sensors")) rows.push({ id: "sensors", name: "lm-sensors", state: "na", brings: t("sensors.noPmAtAll") });
    else rows.push({ id: "sensors", name: "lm-sensors", flag: "sudo", cmd, state: live("sensors", "miss"),
      brings: `${t("sensors.lmBrings")} ${cmd ? t("sensors.pmFound", { pm: info.pm }) : t("sensors.noPm", { pm: info.pm })}` });
  } else if (isArm(info) && !has("lhm")) {
    rows.push({ id: "lhm", name: "LibreHardwareMonitor", state: "na", brings: t("sensors.lhmArm") });
  } else {
    const cmd = has("winget") ? "winget install --accept-package-agreements --accept-source-agreements --disable-interactivity LibreHardwareMonitor.LibreHardwareMonitor" : null;
    rows.push({ id: "lhm", name: "LibreHardwareMonitor", flag: "admin", cmd, state: live("lhm", "miss"),
      brings: `${t("sensors.lhmBrings")}${cmd ? "" : ` ${t("sensors.noWinget")}`}` });
  }
  if (info.os !== "macos" && has("nvidia-smi")) rows.push({ id: "nvidia-smi", name: "nvidia-smi", state: "drv", brings: t("sensors.nvidia", { gpu: info.gpu || t("sensors.nvidiaCard") }) });
  return rows;
}

const SENSOR_NOTES = {
  macos: () => t("note.macos"),
  linux: (info) => t("note.linux", { machine: info.label }),
  windows: () => t("note.windows"),
};
function sensorNote(info, rows) {
  if (rows.some((r) => r.state === "run" || r.state === "fail")) return t("note.running");
  if (rows.every((r) => r.state === "na" || r.state === "drv")) return t("note.nothing");
  if (rows.some((r) => r.state === "req")) return t("note.brewRequired");
  return (SENSOR_NOTES[info.os] ?? SENSOR_NOTES.windows)(info);
}
const BREW_NOTE = () => [t("brew.before"), "brew.sh", t("brew.after")];
// The install's colored output: copied by tee, read back by the dialog.
// The console's unfolding: its time and full height (margin, tab bar, log, borders).
// The prompt sudo is given is in the setup's language; either language's is recognized (the language can change mid-install).
const SUDO_ASKS = /\[sudo\] (?:mot de passe :|password:)/;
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

// The metrics shown that the machine can read: what the dialog's state line and the summary count.
const activeCount = (info, cfg) => METRICS.filter((id) => { const a = available(info, id); return cfg[id] && !a.need && !a.na; }).length;

const failText = (code) => (code === null || code === undefined ? t("fail.closed") : t("fail.code", { code }));

const settingsRows = () => [
  ["cpu", t("metric.cpu"), t("metric.cpuSub")], ["net", t("metric.net"), t("metric.netSub")],
  ["temp", t("metric.temp"), ""], ["pubip", t("metric.pubip"), t("metric.pubipSub")],
  ["fans", t("metric.fans"), ""], ["ping", t("metric.ping"), t("metric.pingSub")],
  ["mem", t("metric.mem"), t("metric.memSub")], ["gpu", t("metric.gpu"), t("metric.gpuSub")],
  ["swap", t("metric.swap"), t("metric.swapSub")], ["batt", t("metric.batt"), t("metric.battSub")],
  ["disk", t("metric.disk"), t("metric.diskSub")], ["procs", t("metric.procs"), t("metric.procsSub")]];

// Sample machines for the demo commands (no real data): the ones the design board shows.
const even = (vals, k = 1) => vals.map((v, i) => [i / (vals.length - 1), v * k]);
const sample = (machine, label, stats, cpu, down, up) => ({ machine, label, stats: { load: null, temp: null, fan: null, gpu: null, batt: null, swapTotal: null, tools: [], pm: null, ...stats }, cpu: even(cpu), down: even(down, 1e5), up: even(up, 1e5), pub: stats.pub, okAt: 0 });
const proc = (name, cpu, mib) => ({ name, cpu, rss: mib * 1024 });
const SAMPLES = [
  sample(null, "mac", { os: "macos", osv: "macOS 15.2", up: 205200, cpu: 28, mem: 68, disk: 71, cores: 12, load: 2.29, temp: 52, fan: 1850, gpu: { pct: 20, name: "Apple M3 Pro", mem: null, temp: null },
    memUsed: 21.8 * GIB, memTotal: 32 * GIB, swapUsed: 1.6 * 1024, diskTotal: 994e9 / 1024, diskFree: 288e9 / 1024,
    disks: [{ name: "Macintosh HD", pct: 71, total: 994e9 / 1024, free: 288e9 / 1024 }, { name: "Photos SSD", pct: 42, total: 2000e9 / 1024, free: 1160e9 / 1024 }], net: { type: "Wi-Fi", ip: "192.168.1.24" }, ping: 17, pub: "203.0.113.7",
    batt: { pct: 78, state: "discharging", min: 452, cycles: 246 }, procs: [proc("Google Chrome Helper", 26.3, 317), proc("claude", 8.9, 407), proc("WindowServer", 8.7, 64)] },
  [12, 14, 11, 15, 13, 18, 22, 19, 16, 14, 17, 21, 34, 52, 61, 58, 47, 39, 31, 26, 24, 29, 33, 27, 22, 19, 23, 26, 30, 28],
  [2, 3, 2, 4, 3, 2, 5, 9, 14, 22, 31, 28, 19, 12, 8, 6, 5, 7, 9, 12, 16, 13, 10, 8, 9, 11, 13, 12, 11, 12], [1, 1, 2, 1, 1, 2, 1, 2, 3, 2, 2, 3, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 0.84]),
  sample("vps-ubuntu", "vps-ubuntu", { os: "linux", osv: "Ubuntu 24.04", up: 41 * 86400, cpu: 84, mem: 96, disk: 64, cores: 4, load: 3.82,
    memUsed: 7.7 * GIB, memTotal: 8 * GIB, swapUsed: 1.9 * 1024, swapTotal: 2048, diskTotal: 96 * GIB, diskFree: 35 * GIB, net: { type: "Ethernet", ip: "10.0.0.12" }, ping: 2, pub: "198.51.100.42",
    procs: [proc("node", 61.2, 1843), proc("postgres", 14, 2150), proc("dockerd", 4.3, 310)] },
  [38, 41, 36, 44, 47, 52, 49, 55, 61, 58, 63, 67, 72, 69, 74, 78, 81, 77, 83, 86, 82, 79, 85, 88, 84, 81, 86, 83, 87, 84],
  [3, 4, 3, 5, 4, 3, 4, 5, 4, 3, 4, 5, 6, 4, 3, 4, 5, 4, 3, 4, 4, 5, 3, 4, 3, 4, 5, 4, 3, 3.4], [6, 8, 7, 9, 11, 10, 12, 9, 8, 10, 13, 12, 10, 9, 11, 12, 14, 11, 10, 9, 12, 13, 11, 10, 12, 11, 10, 12, 11, 11]),
  sample("pc-windows", "pc-windows", { os: "windows", osv: "Windows 11", up: 3 * 86400 + 7200, cpu: 14, mem: 47, disk: 58, cores: 16, gpu: { pct: 9, name: "RTX 4070", mem: [3174, 12288], temp: 54 },
    memUsed: 15 * GIB, memTotal: 32 * GIB, swapUsed: 0.8 * 1024, diskTotal: 931 * GIB, diskFree: 391 * GIB,
    disks: [{ name: "C:", pct: 58, total: 931 * GIB, free: 391 * GIB }, { name: "D:", pct: 34, total: 931 * GIB, free: 614 * GIB }], net: { type: "Ethernet", ip: "192.168.1.50" }, ping: 14, pub: "203.0.113.7",
    procs: [proc("chrome", 5.1, 1229), proc("MsMpEng", 3.4, 280), proc("Code", 2.2, 640)] },
  [9, 8, 11, 10, 9, 12, 14, 11, 9, 8, 10, 13, 12, 10, 9, 11, 15, 18, 14, 12, 10, 9, 11, 12, 10, 13, 16, 14, 15, 14],
  [1, 1, 2, 1, 1, 1, 3, 2, 1, 1, 1, 2, 1, 1, 4, 2, 1, 1, 1, 2, 1, 1, 1, 3, 1, 1, 2, 1, 1, 0.12], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.04]),
  { machine: "projet.devpod", label: "projet.devpod", stats: null, cpu: [], down: [], up: [], okAt: -120000 },
];
const DEMO_CFG = { ...DEFAULTS, pubip: true };
const DEMO_INFOS = {
  local: { label: "mac", os: "macos", osv: "macOS 15.2", arch: "arm64", virt: "none", tools: ["brew", "macmon"], pm: null, hw: { temp: true, fans: false, gpu: true, batt: true }, gpu: "Apple M3 Pro" },
  "pc-windows": { label: "pc-windows", os: "windows", osv: "Windows 11", arch: "x86_64", virt: "none", tools: ["winget", "nvidia-smi"], pm: null, hw: { temp: false, fans: false, gpu: true, batt: false }, gpu: "RTX 4070" },
  "vps-ubuntu": { label: "vps-ubuntu", os: "linux", osv: "Ubuntu 24.04", arch: "x86_64", virt: "vm", tools: [], pm: "apt", hw: { temp: false, fans: false, gpu: false, batt: false }, gpu: "" },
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
  // The veil already up (this mod's, another's, or one a window just closed is handing over) carries over to the
  // new window: one veil the whole time, no flash between two windows.
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const before = [modalId, shared(MODAL_KEY)?.modal, prev?.modal, props()?.overlay]; // props().overlay: the dialog it reopens from
  backdropId = veil ?? openOverlay({ mod: MOD, kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: MOD, kind: "window", width, props: { ...p, backdropId } });
  for (const id of new Set(before)) if (id && id !== modalId && id !== backdropId) closeOverlay(id);
  if (prev?.key && prev.key !== MODAL_KEY) setShared(prev.key, null);
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
  setShared("ui.modal", { key: MODAL_KEY, modal: modalId, backdrop: backdropId });
}

function closeModal(keepVeil = false) {
  // keepVeil: the next window (opened right after, by this mod or another) takes the veil over; unclaimed, it goes in 1.5 s.
  const kept = shared(MODAL_KEY) ?? {}, u = shared("ui.modal"), veil = keepVeil ? u?.backdrop ?? null : null;
  const current = u && (u.key === MODAL_KEY || u.backdrop === props()?.overlay);
  const ids = [modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId, ...(current ? [u.modal, u.backdrop] : [])];
  for (const id of new Set(ids)) if (id && id !== veil) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
  if (current) {
    if (u.key && u.key !== MODAL_KEY) setShared(u.key, null);
    setShared("ui.modal", veil ? { key: null, modal: null, backdrop: veil, until: Date.now() + 1500 } : null);
  }
}

export default class StatsPanel extends View {
  init(_props, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(250, () => {
      // Kept while it is the veil of the open window, or for the moment a window hands it over to the next one.
      const u = shared("ui.modal"), id = props().overlay;
      if (u?.backdrop === id && (u.modal || (u.until ?? 0) > Date.now())) return;
      if (u?.backdrop === id) setShared("ui.modal", null);
      closeOverlay(id);
    });
    this.m = new Map(); this.machine = undefined; this.asked = new Set();
    const p = props() ?? {};
    this.demoCfg = {}; this.logScroll = ScrollHandle.new();
    if (p.settings || p.sensors) { this.keys = cx.focus_handle(); this.keys.focus(); }
    // The password field's placeholder needs the strings: it is made once they are read.
    if (!checking() && !p.backdrop) cx.spawn(async (cx) => {
      await loadStrings();
      if (p.settings || p.sensors) {
        this.pw = InputState.new({ placeholder: t("console.password") }); this.pw.set_masked(true);
        this.pw.on("change", (_e, cx) => cx.notify());
        this.pw.on("submit", (_e, cx) => this.sendPassword(cx));
      }
      cx.notify();
    });
    if (p.settings && !p.demo && !checking()) cx.timer.every(1000, (cx) => this.pollInstall(cx));
    if (checking() || p.cards || p.settings) return;
    if (p.sensors) { if (!p.demo) cx.timer.every(1000, (cx) => this.pollInstall(cx)); return; }
    this.refreshStats(cx);
    if (p.bar) cx.spawn(async (cx) => { for (;;) this.command(await nextCommand(), cx); });
    if (p.bar) cx.timer.every(1000, (cx) => { for (const key of Object.keys(shared("stats.install") ?? {})) this.pollInstall(cx, key, true); this.publishSummary(activeMachine()); });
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
      const known = shared("stats.info")?.[key];
      try { stats = await readStats(machine, on, known?.os, Boolean(props()?.bar) && !known?.arch); } catch {}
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
    const info = { fanUnread: on.includes("fans") ? Boolean(stats.fanUnread) : prev?.fanUnread ?? false, label: machine ?? localLabel(), os: stats.os, osv: stats.osv, arch: stats.arch ?? prev?.arch ?? null, virt: stats.virt ?? prev?.virt ?? null, tools: stats.tools, pm: stats.pm, gpu: stats.gpu?.name || prev?.gpu || "",
      hw: { temp: hw("temp", stats.temp !== null), fans: hw("fans", stats.fan !== null), gpu: hw("gpu", Boolean(stats.gpu)), batt: hw("batt", Boolean(stats.batt)) } };
    if (JSON.stringify(info) !== JSON.stringify(prev)) setShared("stats.info", { ...infos, [key]: info });
    this.offerSensors(key, info);
  }

  // Volchan's Herd's Mod settings row says it in one line, checked every second (machine, metrics, rate, language): only
  // written when it changes (a shared write redraws every mod).
  publishSummary(machine) {
    const key = machine ?? "local", info = shared("stats.info")?.[key];
    if (!t("summary.text", { n: 2 })) return;
    const summary = t("summary.text", { machine: machine ?? t("card.thisMachine"), n: activeCount(info, metricsOf(key)), total: METRICS.length, s: fr(rateOf(key) / 1000).replace(/[.,]0$/, "") });
    if (shared("stats-panel.summary")?.text !== summary) setShared("stats-panel.summary", { text: summary });
  }

  // Once a day per machine, when a tool can be installed. Without Homebrew it comes back at the next start.
  offerSensors(key, info) {
    const rows = sensorRows(info, null), asked = shared("stats.sensors") ?? {}, brewless = rows.some((r) => r.state === "req");
    if (!brewless && !rows.some((r) => r.state === "miss" && r.cmd)) return;
    const day = today(), seen = `${key}:${day}`;
    if (this.asked.has(seen) || asked[key] === "never" || asked[key] === day || window()?.visible === false) return;
    this.asked.add(seen);
    // Shown once a day while a tool is missing (closed without a choice); Don't ask again stops it.
    if (!brewless) setShared("stats.sensors", { ...asked, [key]: day });
    this.openSensors(key);
  }

  openSensors(key, demo = null) {
    openModal(640, { sensors: key, demo });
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
    if (c === "card") return openOverlay({ mod: MOD, kind: "dialog", width: 640, height: 620, props: { cards: [[this.view(activeMachine()), 336], [this.view(activeMachine()), 240]], cfg: metricsOf(key) } });
    if (c === "demo-cards") return openOverlay({ mod: MOD, kind: "dialog", width: 1680, height: 620, props: { cards: [[SAMPLES[0], 336], [SAMPLES[0], 240], [SAMPLES[1], 336], [SAMPLES[2], 336], [SAMPLES[3], 336]], cfg: DEMO_CFG } });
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
    const th = theme(), p = props() ?? {};
    if (p.backdrop) return div().id("stats-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    try { viewport = globalThis.window.viewport_size(); } catch {}
    if (p.cards) return this.renderCards(th);
    if (p.settings) return this.modal(this.renderSettings(th));
    if (p.sensors) return this.modal(this.renderSensors(th));
    const machine = activeMachine();
    if (machine !== this.machine) { this.machine = machine; this.state(machine ?? "local").stats = null; this.reading = false; this.refreshStats(cx, true); }
    else if ((this.paused && window()?.visible !== false) || rateOf(machine ?? "local") !== this.armed) this.refreshStats(cx);
    if (p.bar) {
      const bar = this.bar(th, machine);
      // The waiting meters' light sweeps by re-rendering: only while a first reading is awaited.
      if (this.sweeping !== Boolean(this.sweepTask)) { this.sweepTask?.cancel(); this.sweepTask = this.sweeping ? cx.timer.every(40, (cx) => cx.notify()) : null; }
      return bar;
    }
    const s = this.state(machine ?? "local").stats;
    const level = (v, base) => (v >= 95 ? th.ansi9 : v >= 80 ? th.ansi3 : base);
    const stat = (label, v, base) => v_flex().flex_1().min_w(0)
      .child(div().font_family(MONO).text_size(15).font_bold().text_color(th.foreground).child(`${v}%`))
      .child(div().text_size(11).text_color(th.dim).child(label))
      .child(div().mt(5).w_full().h(3).rounded(2).bg(th.foreground + "14")
        .child(div().h(3).rounded(2).bg(level(v, base)).w(`${Math.max(2, Math.min(v, 100))}%`)));
    const fit = (h, cx) => { const px = Math.ceil(h) + 2; if (checking() || px === this.fittedPx) return; this.fittedPx = px; slideBlock(this, cx, BLOCK, px); };
    return v_flex().id("stats-panel").on_mouse_move((e) => dragOver(BLOCK, e)).size_full().rounded(14).border_1().border_color(th.border).bg(islandFill(th.chrome)).text_color(th.foreground)
      .child(v_flex().id("stats-content").flex_none().p(12).gap(9).on_size_change((size, cx) => fit(size.height, cx))
        .child(h_flex().items_center().gap(8).cursor_grab().on_mouse_down("left", (e) => dragPress(BLOCK, t("island.drag"), e))
          .child(div().flex_1().text_size(13).font_bold().text_color(th.foreground).child(machine ? t("island.remote") : t("card.thisMachine")))
          .child(div().px(7).py(2).rounded_full().bg(th.foreground + "0d").text_size(11).text_color(th.muted).child(machine ?? localLabel())))
        .child(s ? h_flex().gap(8).child(stat("CPU", s.cpu, th.ansi10)).child(stat("RAM", s.mem, th.accent)).child(stat(t("metric.disk"), s.disk, th.done))
          : div().text_size(11.5).text_color(th.dim).child(t("island.reading"))));
  }

  icon(name, color, size = 13) {
    return svg(`mods/${MOD}/${name}.svg`).size(size).flex_none().text_color(color);
  }

  // One row of mini gauges: the island beside the top bar. A remote machine gets a server icon.
  island(th, o, cfg) {
    const s = o.stats, tone = (v, base) => (v >= 95 ? th.ansi9 : v >= 80 ? th.ansi3 : base);
    const meter = (icon, v, base) => h_flex().flex_1().min_w(0).gap(5).items_center()
      .child(this.icon(icon, th.dim, 12))
      .child(div().flex_1().min_w(10).h(4).rounded(2).bg(th.foreground + "14").child(div().h(4).rounded(2).bg(tone(v, base)).w(`${Math.max(4, Math.min(v, 100))}%`)))
      .child(div().flex_none().font_family(MONO).text_size(11).text_color(v >= 95 ? th.ansi9 : th.foreground).child(`${v}%`));
    // Before the first reading: the same meters, a light sweeping across their tracks, no values yet.
    const phase = (Date.now() % SWEEP_MS) / SWEEP_MS;
    const waiting = (icon, i) => h_flex().flex_1().min_w(0).gap(5).items_center()
      .child(this.icon(icon, th.dim, 12).opacity(0.6))
      .child(div().relative().flex_1().min_w(10).h(4).rounded(2).bg(th.foreground + "0f").overflow_hidden()
        .child(div().absolute().top(0).h(4).w("40%").rounded(2).bg(th.foreground + "2e").left(`${Math.round((((phase + i * 0.12) % 1) * 140) - 40)}%`)))
      .child(div().flex_none().w(24).h(8).rounded(3).bg(th.foreground + "0f"));
    this.sweeping = !s && !o.silent;
    const icons = [cfg.cpu ? "cpu" : null, cfg.mem ? "memory-stick" : null, cfg.disk ? "hard-drive" : null].filter(Boolean);
    const meters = s ? [cfg.cpu ? meter("cpu", s.cpu, th.ansi10) : null, cfg.mem ? meter("memory-stick", s.mem, th.accent) : null, cfg.disk ? meter("hard-drive", s.disk, th.done) : null].filter(Boolean) : icons.map(waiting);
    return h_flex().w_full().h(this.bh ?? 44).px(12).gap(10).items_center().rounded(14).border_1().border_color(th.border).bg(islandFill(th.chrome))
      .when(Boolean(o.machine), (el) => el.child(this.icon("server", th.accent)))
      .children(meters);
  }

  // props.bar: the island, and on hover the card under it. No card while a block is dragged.
  bar(th, machine) {
    const o = this.view(this.demo ? SAMPLES[this.demo - 1].machine : machine), key = o.machine ?? "local", cfg = this.demo ? DEMO_CFG : metricsOf(key);
    const ready = Boolean(o.stats) || this.demo || o.silent, island = this.island(th, o, cfg).id("stats-bar");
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
    const card = this.hot ? this.card(th, model(o, cfg, w < 280), w, this.demo ? null : () => this.openSettings(key)).id("stats-card-root").on_hover(hover("card")) : div();
    return div().size_full().on_size_change((size, cx) => { const h = Math.round(size.height), bw = Math.round(size.width); if (h !== this.bh || bw !== this.bw) { this.bh = h; this.bw = bw; cx.notify(); } })
      .child(HoverCard.new("stats-card").w_full().anchor("top_left").open_delay(150).close_delay(250)
        .trigger(island.hover((s) => s.border_color(th.accent + "8c")).on_hover(hover("island")))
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

  card(th, c, w, onSettings) {
    const n = w < 280, tone = (v, base) => (v >= 95 ? th.ansi9 : v >= 80 ? th.ansi3 : base), ink = (v) => (v >= 95 ? th.ansi9 : th.foreground);
    const mono = (text, color = th.foreground) => div().flex_none().font_family(MONO).text_size(12).text_color(color).child(text);
    const line = (icon, label, detail, value, color, extras = []) => h_flex().h(20).flex_none().gap(6).items_center()
      .child(this.icon(icon, th.dim)).child(div().flex_none().max_w(n ? 96 : 150).truncate().font_semibold().child(label))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(th.muted).child(detail))
      .children(extras).child(typeof value === "string" ? mono(value, color) : value);
    const track = (v, color) => div().mt(4).w_full().h(4).flex_none().rounded(2).bg(th.foreground + "14").child(div().h(4).rounded(2).bg(color).w(`${Math.max(0, Math.min(v, 100))}%`));
    const section = (...children) => v_flex().flex_none().px(8).py(4).children(children);
    const head = h_flex().h(30).flex_none().px(8).gap(8).items_center()
      .when(c.remote, (el) => el.child(this.icon("server", th.accent)))
      .child(div().flex_none().max_w(w - 110).truncate().font_semibold().child(c.name))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(th.muted).child(c.os))
      .child(div().flex_none().text_size(12).text_color(c.mute ? th.ansi3 : th.muted).child(c.mute ? t("card.noAnswer") : c.up))
      .child(div().id("stats-gear").size(22).mr(-4).flex_none().rounded(6).flex().items_center().justify_center().cursor_pointer().hover((s) => s.bg(th.foreground + "14"))
        .on_click(() => onSettings?.()).child(this.icon("settings", th.dim)));
    const root = v_flex().w(w).p(8).rounded(14).border_1().border_color(th.border).bg(th.popover).shadow_lg().text_size(13).text_color(th.foreground).child(head);
    if (c.mute) return root.child(v_flex().flex_none().px(8).pt(22).pb(20).gap(6).items_center()
      .child(this.icon("server", th.dim, 24))
      .child(div().line_height("18px").font_semibold().child(t("card.notResponding")))
      .child(div().w_full().text_center().whitespace_normal().text_size(12).line_height("18px").text_color(th.muted).child(c.mute)));
    const body = [];
    if (c.cpu) {
      const color = tone(c.cpu.p, th.ansi10), pts = c.cpu.pts, last = pts[pts.length - 1];
      const extras = [];
      if (c.cpu.temp !== null) extras.push(mono(`${Math.round(c.cpu.temp)} °C`, c.cpu.temp >= 95 ? th.ansi9 : c.cpu.temp >= 80 ? th.ansi3 : th.muted).mr(4));
      if (c.cpu.fan) extras.push(h_flex().flex_none().mr(4).gap(4).items_center().child(this.icon("fan", th.dim)).child(mono(c.cpu.fan, th.muted)));
      body.push(section(line("cpu", "CPU", c.cpu.d, `${c.cpu.p} %`, ink(c.cpu.p), extras),
        div().relative().mt(4).w_full().h(26).flex_none()
          .child(div().absolute().left(0).right(0).top(13).h(0).border_t(1).border_dashed().border_color(th.foreground + "1f"))
          .children(pts.length > 1 ? [this.paint(this.curve(pts, PathBuilder.fill(), true), color + "26"), this.paint(this.curve(pts, PathBuilder.stroke(1.5)), color)] : [])
          .when(Boolean(last), (el) => el.child(div().absolute().right(-3).top(Math.round((1 - Math.min(1, last[1])) * 26 - 3)).size(6).rounded_full().bg(color)))
          .child(div().absolute().left(0).top(0).text_size(12).line_height("14px").text_color(th.dim).child("5 min"))));
    }
    if (c.gpu) body.push(section(line("gpu", "GPU", c.gpu.d, `${c.gpu.p} %`), track(c.gpu.p, th.foreground + "8c")));
    if (c.mem) body.push(section(line("memory-stick", t("metric.mem"), c.mem.d, c.mem.v, ink(c.mem.p)), track(c.mem.p, tone(c.mem.p, th.accent))));
    c.disks?.forEach((k) => body.push(section(line("hard-drive", k.name, k.d, k.v, ink(k.p)), track(k.p, tone(k.p, th.done)))));
    if (c.net) {
      const { dl, ul } = c.net, copied = this.copied === "ip";
      // The local IP as an accent chip: a click copies it.
      const ip = !c.net.ip ? "" : h_flex().id("stats-ip").flex_none().h(20).px(7).gap(5).items_center().rounded_full().cursor_pointer()
        .bg(th.accent + "26").hover((st) => st.bg(th.accent + "40")).tooltip(copied ? t("card.ipCopied") : t("card.copyIp"))
        .on_click((_e, cx) => {
          cx.write_to_clipboard(c.net.ip);
          this.copied = "ip"; cx.notify();
          cx.timer.after(1500, (cx) => { this.copied = null; cx.notify(); });
        })
        .child(mono(c.net.ip).font_semibold()).child(this.icon(copied ? "check" : "copy", copied ? th.ansi2 : th.accent, 12));
      body.push(section(line("network", t("metric.net"), c.net.d, ip),
        h_flex().h(20).mt(4).flex_none().gap(5).items_center()
          .child(this.icon("arrow-down", th.dim)).child(mono(c.net.down))
          .child(div().relative().flex_1().min_w(20).mx(4).h(20)
            .children(dl.length > 1 ? [this.paint(this.curve(dl, PathBuilder.fill(), true), th.foreground + "1f"), this.paint(this.curve(dl, PathBuilder.stroke(1.5)), th.foreground + "bf"), this.paint(this.curve(ul, PathBuilder.stroke(1)), th.dim)] : []))
          .child(this.icon("arrow-up", th.dim)).child(mono(c.net.up)),
        ...(c.net.pub || c.net.ping ? [h_flex().h(16).flex_none().gap(8).justify_between().items_center().child(mono(c.net.pub, th.dim).flex_shrink(1).min_w(0).truncate()).child(mono(c.net.ping, th.dim))] : [])));
    }
    if (c.batt) body.push(section(line("battery-medium", t("metric.batt"), c.batt.d, c.batt.v)));
    if (c.procs) {
      const col = (text, width, color) => div().w(width).flex_none().text_right().font_family(MONO).text_size(12).text_color(color).child(text);
      body.push(div().h(1).flex_none().mx(8).my(4).bg(th.foreground + "14"));
      body.push(h_flex().h(22).flex_none().px(8).gap(8).items_center().text_size(12).text_color(th.dim).child(div().flex_1().child(t("metric.procs"))).child(col("CPU", 48, th.dim)).child(col(t("card.memShort"), 52, th.dim)));
      c.procs.forEach((p) => body.push(h_flex().h(24).flex_none().px(8).gap(8).items_center().rounded(8)
        .child(div().flex_1().min_w(0).truncate().child(p.n)).child(col(p.c, 48, th.foreground)).child(col(p.m, 52, th.muted))));
    }
    return root.child(v_flex().id("stats-card-body").children(body));
  }

  button(th, id, label, kind, onClick, sm = false) {
    const text = kind === "text";
    return div().id(id).flex_none().h(sm ? 26 : 30).px(text ? 4 : sm ? 10 : 14).flex().items_center().rounded(8).cursor_pointer().text_size(sm ? 12 : 12.5)
      .when(text, (el) => el.font_medium().text_color(th.muted).hover((s) => s.text_color(th.foreground)))
      .when(!text, (el) => el.font_semibold().bg(kind === "primary" ? th.accent : th.foreground + "12").text_color(kind === "primary" ? th.accent_foreground ?? th.background : th.foreground).hover((s) => s.opacity(0.88)))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(label);
  }

  // Cards side by side in a dialog, as they open under the island: props.cards is a list of [machine view, width].
  renderCards(th) {
    const cfg = props().cfg, now = Date.now(), at = (o) => (o.okAt < 0 ? { ...o, okAt: now + o.okAt } : o);
    return h_flex().id("stats-cards").size_full().p(16).gap(16).items_start().bg(th.background).text_color(th.foreground)
      .children(props().cards.map(([o, w]) => v_flex().w(w).flex_none().child(this.island(th, o, cfg).border_color(th.accent + "8c")).child(this.card(th, model(at(o), cfg, w < 280, now), w).mt(6))));
  }

  // The shared dialog pieces for this render (dialog.js).
  kit(th) {
    return dialogKit(th, { close: () => closeModal(), press: () => { this.headPress = true; }, esc: t("footer.esc"), toClose: t("footer.toClose"), closeTip: t("common.close") });
  }

  // Which metrics show, machine by machine: what the card's gear opens.
  renderSettings(th) {
    const k = this.kit(th), demo = props().demo, close = () => closeModal();
    const infos = demo ? DEMO_INFOS : shared("stats.info") ?? {};
    // Only the machine of the space it was opened from.
    const key = props().settings ?? "local", info = infos[key], label = info?.label ?? (key === "local" ? localLabel() : key);
    const cfg = demo ? { ...DEFAULTS, ...DEMO_METRICS[key], ...this.demoCfg[key] } : metricsOf(key);
    const set = (values, cx) => {
      this.appliedAt = Date.now();
      cx.timer.after(APPLIED_MS + 50, (cx) => cx.notify());
      if (demo) { this.demoCfg[key] = { ...this.demoCfg[key], ...values }; return cx.notify(); }
      const all = shared("stats.metrics") ?? {};
      setShared("stats.metrics", { ...all, [key]: { ...all[key], ...values } });
    };
    const state = (id) => available(info, id);
    const active = activeCount(info, cfg);
    const row = ([id, name, sub]) => {
      const a = state(id), ok = !a.need && !a.na, on = ok && cfg[id];
      const controls = [
        !demo && Boolean(a.na) && info?.os === "linux" && (id === "temp" || (id === "fans" && !info.fanUnread)) && this.install()?.status?.sensors !== "ok" ? this.detectButton(th, id, info) : null,
        a.need ? this.toolButton(th, id, info, demo, () => { close(); this.openSensors(key, demo ? { info } : null); }) : null,
        k.toggle(`sw-${id}`, on, (v, cx) => set({ [id]: v }, cx), ok),
      ];
      return k.row(`st-${id}`, { title: name, desc: a.need ? t("settings.needs", { tool: a.need }) : a.na ?? a.sub ?? sub, descColor: a.need ? th.ansi3 : th.dim, off: Boolean(a.na), controls });
    };
    const column = (rows) => k.list(rows.map(row)).flex_1().min_w(0);
    const applied = Date.now() - (this.appliedAt ?? 0) < APPLIED_MS;
    const header = k.head({ title: t("settings.title"), meta: [label, ...system(info)].filter(Boolean).join(" · "),
      ...(applied ? { state: t("settings.applied"), tone: th.ansi2, stateMark: "success" } : { state: t("settings.active", { n: active, total: METRICS.length }) }) });
    const inst = demo ? null : this.install(), out = !demo && this.console(th, info, inst);
    return k.frame("stats-settings", { width: 760, header,
      body: [
        k.section(t("settings.metrics"), h_flex().flex_none().gap(12).items_start()
          .child(column(settingsRows().filter((_r, i) => i % 2 === 0))).child(column(settingsRows().filter((_r, i) => i % 2 === 1)))),
        k.section(t("settings.reading"), this.rateRow(th, k, key, demo, set)),
        out ? k.section(t("settings.output"), out) : null,
      ],
      // Everything but the public address, which calls an outside service: that one is switched on by hand.
      foot: k.footer(k.button("st-all", t("settings.enableAll"), (cx) => set(Object.fromEntries(METRICS.filter((id) => id !== "pubip").map((id) => [id, true])), cx))) });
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
      const cmd = r.flag === "sudo" ? `stty -echo 2>/dev/null; ${r.cmd.replace(/(^|&& |\| |\|\| |; |\{ )sudo /g, `$1sudo -S -p '${t("console.sudoPrompt")} ' `)}` : r.cmd;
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
  toolButton(th, id, info, demo, fallback) {
    const name = available(info, id).need, r = sensorRows(info, this.install()).find((x) => x.name === name);
    const busy = (label, spin) => h_flex().id(`in-${id}`).flex_none().h(26).px(10).gap(6).items_center().rounded(8).text_size(12).font_semibold().bg(th.foreground + "12").text_color(th.muted)
      .child(stateIcon(th, spin ? "working" : "success")).child(label);
    if (!r?.cmd || demo) return this.button(th, `in-${id}`, t("common.install"), "secondary", fallback, true);
    if (r.state === "run") return busy(t("common.installing"), true);
    if (r.state === "ok") return busy(t("common.installed"), false).text_color(th.ansi2);
    return this.button(th, `in-${id}`, r.state === "fail" ? t("common.retry") : t("common.install"), "secondary", (cx) => this.startInstall(info, [r], cx), true);
  }

  // How often the machine is read: a segmented choice, with how long one reading takes there.
  rateRow(th, k, key, demo, set) {
    const rate = demo ? this.demoCfg[key]?.rate ?? 2000 : rateOf(key), took = TOOK[key];
    const label = (ms) => `${fr(ms / 1000).replace(/[.,]0$/, "")} s`;
    return k.list(k.row("st-rate", { title: t("rate.title"), desc: took ? t("rate.took", { s: fr(took / 1000) }) : t("rate.hint"), lead: this.icon("refresh", th.dim, 14),
      controls: [k.segmented("rate", RATES.map((ms) => [ms, label(ms)]), rate, (ms, cx) => set({ rate: ms }, cx))] }));
  }

  // lm-sensors is there but finds no sensor: sensors-detect again (the install's command), with its console.
  // Once it has run here, the button goes: what it didn't find, the board doesn't expose.
  detectButton(th, id, info) {
    const r = sensorRows(info, null).find((x) => x.id === "sensors"), st = this.install()?.status?.sensors;
    if (!r?.cmd) return div();
    if (st === "run") return h_flex().id(`dt-${id}`).flex_none().h(26).px(10).gap(6).items_center().rounded(8).text_size(12).font_semibold().bg(th.foreground + "12").text_color(th.muted)
      .child(stateIcon(th, "refreshing")).child(t("detect.running"));
    return this.button(th, `dt-${id}`, t("detect.button"), "secondary", (cx) => this.startInstall(info, [r], cx), true);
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
      if (live && /^\[sudo\] (?:mot de passe :|password:) ?$/.test(last.replace(/^.*(?=\[sudo\] )/, "")) && shared("stats.install")?.[key]?.terminals?.[id] === term) exec("hc", ["send", term, pw]).catch(() => {});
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
    return inst?.status?.[id] === "run" && SUDO_ASKS.test(last) && this.pwAt?.[id] !== lines.length;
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
  console(th, info, inst) {
    const tabs = sensorRows(info, null).filter((r) => this.logs?.[r.id] && inst?.status?.[r.id]);
    if (!tabs.length) { this.consoleAt = null; return null; }
    const cur = tabs.find((r) => r.id === this.tab) ?? tabs[0], lines = this.logs[cur.id].lines;
    const look = (id) => ({ run: [th.accent, t("state.run")], fail: [th.ansi1, t("state.fail")], ok: [th.ansi2, t("state.ok")] })[inst.status[id]] ?? [th.muted, ""];
    const mark = (id, size) => stateIcon(th, { run: "working", fail: "failed", ok: "success" }[inst.status[id]] ?? "none", size);
    const line = (runs, i) => {
      const text = runs.map((r) => r.text).join("").trim(), result = /^== (.+) : code (-?\d+) ==$/.exec(text);
      if (/^== (.+) ==$/.test(text) && !result) return div().id(`lg-${i}`).h(0);
      if (result) {
        const ok = result[2] === "0", tone = ok ? th.ansi2 : th.ansi1;
        return h_flex().id(`lg-${i}`).mt(4).mb(2).gap(6).items_center().text_color(tone).font_semibold()
          .child(stateIcon(th, ok ? "success" : "failed")).child(ok ? t("console.installed", { name: result[1] }) : t("console.failed", { name: result[1], code: result[2] }));
      }
      // A question sensors-detect answers itself (automatic mode: the capitalised default).
      const auto = /\((YES|yes|NO|no)\/(YES|yes|NO|no)(\/selectively)?\):?\s*$/.exec(text), answer = auto && (/YES/.test(auto[0]) ? t("console.yes") : t("console.no"));
      return h_flex().id(`lg-${i}`).w_full().min_w(0).flex_wrap().children(runs.map((r) => div().max_w_full().whitespace_normal().text_color(r.fg === null ? th.foreground + "b3" : th[`ansi${r.fg}`] ?? th.foreground)
        .when(r.bold, (el) => el.font_semibold()).when(r.dim, (el) => el.opacity(0.6)).child(r.text)))
        .when(Boolean(answer), (el) => el.child(div().ml(6).text_color(th.accent).child(t("console.auto", { answer }))));
    };
    const tab = (r) => {
      const on = r.id === cur.id;
      return h_flex().id(`sn-tab-${r.id}`).h_full().px(4).gap(7).items_center().cursor_pointer().border_b_2().border_color(on ? th.accent : th.foreground + "00")
        .text_size(12).font_semibold().text_color(on ? th.foreground : th.muted).hover((st) => st.text_color(th.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { this.tab = r.id; this.follow = true; this.logY = 0; this.logScroll.scroll_to_item(Math.max(0, (this.logs[r.id]?.lines.length ?? 1) - 1)); cx.notify(); })
        .child(mark(r.id, 11)).child(r.name);
    };
    const state = look(cur.id), uac = inst.status[cur.id] === "run" && lines.some((l) => /Expect a prompt|run as administrator/i.test(l.map((g) => g.text).join("")));
    const box = v_flex().id("sn-console").flex_none().rounded(10).border_1().border_color(th.foreground + "14").bg(th.background).overflow_hidden()
      .child(h_flex().h(38).flex_none().px(14).gap(14).items_center().border_b(1).border_color(th.foreground + "0f")
        .child(svg("mods/stats-panel/square-terminal.svg").size(13).flex_none().text_color(th.muted))
        .children(tabs.map(tab))
        .child(div().flex_1())
        .child(div().font_family(MONO).text_size(11).text_color(th.muted).child(t("console.lines", { n: lines.length })))
        // The output as plain text, to paste elsewhere.
        .child(h_flex().id("sn-copy").flex_none().h(24).px(7).gap(5).items_center().rounded(6).cursor_pointer().text_size(11.5).font_semibold()
          .text_color(this.copied === cur.id ? th.ansi2 : th.muted).hover((st) => st.bg(th.foreground + "12").text_color(th.foreground))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => {
            cx.write_to_clipboard(lines.map((l) => l.map((g) => g.text).join("")).join("\n"));
            this.copied = cur.id; cx.notify();
            cx.timer.after(1500, (cx) => { this.copied = null; cx.notify(); });
          })
          .child(this.icon(this.copied === cur.id ? "check" : "copy", this.copied === cur.id ? th.ansi2 : th.dim, 12)).child(this.copied === cur.id ? t("console.copied") : t("console.copy")))
        .child(h_flex().gap(5).items_center().px(8).py(1).rounded_full().bg(state[0] + "1f").text_size(11).font_semibold().text_color(state[0])
          .child(mark(cur.id, 11)).child(state[1])))
      .when(uac, (el) => el.child(h_flex().flex_none().px(16).py(8).gap(8).items_center().bg(th.ansi3 + "14").border_b(1).border_color(th.foreground + "0f")
        .text_size(12).line_height("16px").text_color(th.ansi3).child(div().size(6).flex_none().rounded_full().bg(th.ansi3))
        .child(div().flex_1().whitespace_normal().child(t("console.uac", { machine: info.label ?? t("console.theMachine") })))))
      .when(Boolean(this.pw) && this.askPassword(cur.id, inst), (el) => {
        const retry = lines.slice(-3).some((l) => /try again|réessayez|incorrect/i.test(l.map((g) => g.text).join("")));
        return el.child(h_flex().flex_none().px(16).py(10).gap(10).items_center().bg(th.accent + "12").border_b(1).border_color(th.foreground + "0f")
          .child(v_flex().flex_1().min_w(0).text_size(12).line_height("16px")
            .child(div().font_semibold().text_color(retry ? th.ansi1 : th.foreground).child(retry ? t("console.pwRefused") : t("console.sudoAsks", { machine: info.label ?? t("console.theMachine") })))
            .child(div().text_color(th.muted).child(t("console.pwNote"))))
          .child(div().w(200).h(30).flex_none().px(10).flex().items_center().rounded(7).bg(th.foreground + "0d").border_1().border_color(th.foreground + "24")
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .child(Input.new(this.pw).flex_1().text_size(12.5).text_color(th.foreground)))
          .child(this.button(th, "sn-pw", t("console.send"), "primary", (cx) => this.sendPassword(cx), true)));
      })
      .child(div().flex_none().py(14).child(v_flex().id("sn-log").h(320).px(18).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).overflow_y_scrollbar().track_scroll(this.logScroll)
        .font_family(MONO).text_size(11.5).line_height("18px").children(lines.map(line))));
    // Unfolds: its height and opacity ease in (cubic) from nothing.
    const k = Math.min(1, (Date.now() - (this.consoleAt ?? 0)) / CONSOLE_MS), eased = 1 - Math.pow(1 - k, 3);
    if (k >= 1) return box;
    return div().flex_none().overflow_hidden().h(Math.round(eased * CONSOLE_H)).opacity(eased).child(box);
  }

  // The tools the machine's system can install, and their state: opened once a day, or from the settings.
  // Esc (or the backdrop) puts it off to tomorrow, as Plus tard did.
  renderSensors(th) {
    const k = this.kit(th), key = props().sensors, demo = props().demo, close = () => closeModal();
    const info = demo ? demo.info : shared("stats.info")?.[key], inst = this.install();
    if (!info) return div().w(640).h(120).bg(th.popover);
    const rows = sensorRows(info, inst), count = (state) => rows.filter((r) => r.state === state).length;
    const todo = rows.filter((r) => r.state === "miss" && r.cmd), brewless = count("req") > 0;
    const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
    let st = { state: t("sensors.allInstalled"), tone: th.ansi2, stateMark: "success" };
    if (count("run")) st = { state: t("sensors.installing"), tone: th.working, stateMark: "working" };
    else if (brewless) st = { state: t("sensors.brewRequired"), tone: th.ansi3, stateMark: "warning" };
    else if (count("miss")) st = { state: t("sensors.missing", { n: count("miss") }), tone: th.accent };
    else if (count("fail")) st = { state: t("sensors.failedCount", { n: count("fail") }), tone: th.ansi1, stateMark: "failed" };
    else if (count("na") && !count("ok")) st = { state: t("sensors.nothing"), tone: th.dim };
    const CHIPS = { ok: [th.ansi2, "1f", t("chip.ok")], miss: [th.ansi3, "1f", t("chip.miss")], run: [th.accent, "26", t("chip.run")], fail: [th.ansi1, "1f", t("chip.fail")], req: [th.ansi3, "1f", t("chip.req")], drv: [th.ansi2, "1f", t("chip.drv")], na: [null, "", t("chip.na")] };
    const chip = (text, color, alpha) => div().flex_none().px(7).py(1).rounded_full().bg(color ? color + alpha : th.foreground + "0d").text_size(11).font_semibold().text_color(color ?? th.muted).child(text);
    const act = (fn) => (cx) => { if (!demo) fn(cx); };
    const never = act(() => { setShared("stats.sensors", { ...(shared("stats.sensors") ?? {}), [key]: "never" }); close(); });
    const tool = (r) => {
      const [color, alpha, word] = CHIPS[r.state] ?? [null, "", t("chip.waiting")];
      const brings = r.state === "req"
        ? h_flex().flex_wrap().text_size(11.5).line_height("16px").text_color(th.muted).child(BREW_NOTE()[0])
          .child(div().id("brew-link").cursor_pointer().underline().text_color(th.accent).on_click((_e, cx) => cx.open_url("https://brew.sh")).child(BREW_NOTE()[1])).child(BREW_NOTE()[2])
        : div().whitespace_normal().text_size(11.5).line_height("16px").text_color(th.muted).child(r.brings);
      return v_flex().id(`sn-tool-${r.id}`).flex_none().p(12).gap(8).rounded(10).bg(th.foreground + "0d").border_1().border_color(r.state === "fail" ? th.ansi1 + "66" : th.foreground + "24")
        .child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(13).line_height("18px").font_semibold().child(r.name))
          .when(Boolean(r.flag), (el) => el.child(chip(r.flag)))
          .child(chip(word, color, alpha)))
        .child(brings)
        .when(Boolean(r.cmd), (el) => el.child(div().px(8).py(6).rounded(6).bg(th.background).whitespace_normal().font_family(MONO).text_size(11.5).line_height("17px").child(r.cmd)))
        .when(r.state === "fail", (el) => el.child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).whitespace_normal().text_size(11.5).line_height("16px").text_color(th.ansi1).child(failText(inst?.code?.[r.id])))
          .when(Boolean(r.cmd), (el) => el.child(k.button(`retry-${r.id}`, t("common.retry"), act((cx) => this.startInstall(info, [r], cx)), { sm: true })))));
    };
    const ask = (last) => [k.button("sn-never", t("sensors.never"), never, { kind: "ghost" }), last];
    let foot = [];
    if (count("run")) foot = [k.button("sn-install", t("common.installing"), () => {}, { kind: "primary", busy: true })];
    else if (brewless) foot = ask(k.button("sn-brew", t("sensors.openBrew"), (cx) => cx.open_url("https://brew.sh"), { kind: "primary" }));
    else if (todo.length) foot = ask(k.button("sn-install", t("common.install"), act((cx) => this.startInstall(info, todo, cx)), { kind: "primary" }));
    const out = !demo && this.console(th, info, inst);
    return k.frame("stats-sensors", { width: 640,
      header: k.head({ title: t("sensors.title"), ...st, state: cap(st.state), meta: [info.label, ...system(info)].filter(Boolean).join(" · ") }),
      body: [
        k.section(t("sensors.tools"), rows.map(tool), k.help(sensorNote(info, rows), th.muted)),
        out ? k.section(t("settings.output"), out) : null,
      ],
      foot: k.footer(...foot) });
  }
}
