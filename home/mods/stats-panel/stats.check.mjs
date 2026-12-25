// Self-check of the reading's parser (stats.js) and the card's pure helpers (main.js): node mods/stats-panel/stats.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, os, path or assert types there)
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stats-check-"));
fs.writeFileSync(path.join(dir, "herdr.mjs"), "export const exec = async () => ({}), spaces = () => [], window = () => null, appHome = () => '', readTextFile = async () => null;");
fs.writeFileSync(path.join(dir, "stats.mjs"), fs.readFileSync(new URL("./stats.js", import.meta.url), "utf8").replace('from "herdr"', 'from "./herdr.mjs"'));
const { parseStats } = await import(path.join(dir, "stats.mjs"));

// macOS: macmon's temperature and GPU, iSMC's fans, pmset's battery, every disk, the top processes.
const mac = parseStats(`os=macos
arch=arm64
virt=none
cpu=12
osv=macOS 15.2
up=93784
cores=10
load=2.41
mem=63
memused=10485760
memtotal=16777216
swaptotal=2048.00M
swapused=1684.06M
disk=41
disktotal=488245288
diskfree=250000000
vol=41 488245288 250000000 Macintosh HD
vol=12 1000000 880000 Backup Disk
vol=x 1 1 broken
netdev=en0
ip=192.168.1.20
rx=123456
tx=654321
nettype=Wi-Fi
pmset=75%; discharging; 8:02 remaining present: true
cycles=211
proc=35.0 409600 WindowServer
proc=12.5 2097152 node (v22)
proc=nope 1 x
macmon={"temp":{"cpu_temp_avg":48.5},"fans":[],"gpu_active_ratio":0.234}
ismc={"Fan 1 Current Speed":{"quantity":1830},"Fan 1 Max Speed":{"quantity":5900},"Fan Count":{"quantity":1}}
tools= macmon ismc brew
ping=14.2`);
assert.equal(mac.os, "macos");
assert.equal(mac.osv, "macOS 15.2");
assert.deepEqual([mac.cpu, mac.mem, mac.disk, mac.cores, mac.load, mac.up], [12, 63, 41, 10, 2.41, 93784]);
assert.equal(mac.temp, 48.5);
assert.equal(mac.fan, 1830, "the current speed, not the maximum");
assert.deepEqual(mac.gpu, { pct: 23, name: "", mem: null, temp: null });
assert.equal(mac.swapUsed, 1684.06);
assert.deepEqual(mac.disks.map((d) => d.name), ["Macintosh HD", "Backup Disk"]);
assert.deepEqual(mac.net, { dev: "en0", type: "Wi-Fi", ip: "192.168.1.20", rx: 123456, tx: 654321 });
assert.deepEqual(mac.batt, { pct: 75, state: "discharging", min: 482, cycles: 211 });
assert.deepEqual(mac.procs, [{ cpu: 35, rss: 409600, name: "WindowServer" }, { cpu: 12.5, rss: 2097152, name: "node" }]);
assert.deepEqual(mac.tools, ["macmon", "ismc", "brew"]);
assert.equal(mac.ping, 14.2);

// Linux: lm-sensors (CPU chips only for the temperature), nvidia-smi, the battery from /sys, swap in K.
const linux = parseStats(`os=linux
cpu=7
mem=20
disk=55
swapused=2097148K
swaptotal=4194300K
sensors={"coretemp-isa-0000":{"Package id 0":{"temp1_input":52.0}},"nvme-pci-0100":{"Composite":{"temp1_input":70.0}},"nct6798-isa-0290":{"fan2":{"fan2_input":1140.0}}}
zone=x86_pkg_temp 61000
nvidia=NVIDIA GeForce RTX 4070, 9, 3174, 12282, 54
battpct=54
battstate=Charging
pm=apt`);
assert.equal(linux.temp, 52, "lm-sensors' CPU chip, not the NVMe disk");
assert.equal(linux.fan, 1140);
assert.equal(linux.fanUnread, false);
assert.deepEqual(linux.gpu, { pct: 9, name: "RTX 4070", mem: [3174, 12282], temp: 54 });
assert.equal(linux.swapUsed, 2097148 / 1024);
assert.deepEqual(linux.batt, { pct: 54, state: "charging", min: null, cycles: null });
assert.equal(linux.pm, "apt");
assert.equal(linux.net, null);
// Fans that all read 0: not measured. Thermal zones when nothing else reads the CPU.
const quiet = parseStats("cpu=1\nmem=2\ndisk=3\nfanin=0\nzone=acpitz 45000\nzone=iwlwifi 39000");
assert.equal(quiet.fanUnread, true);
assert.equal(quiet.fan, null);
assert.equal(quiet.temp, 45);
// Windows: the release name only.
assert.equal(parseStats("os=windows\nosv=Microsoft Windows 11 Pro 10.0.26100\ncpu=1\nmem=2\ndisk=3").osv, "Windows 11");
// No CPU, memory or disk: no reading.
assert.equal(parseStats("cpu=1\nmem=2"), null);
assert.equal(parseStats(""), null);

// main.js's pure helpers, taken as written.
const main = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const grab = (re) => re.exec(main)[0];
let LANG = "fr";
const T = { "unit.day": "j", "ago.s": "{n} s", "ago.min": "{n} min", "ago.h": "{n} h" };
const t = (k, v = {}) => (T[k] ?? k).replace(/\{(\w+)\}/g, (_m, x) => String(v[x]));
const H = new Function("t", "lang", `${grab(/const DRAWN = [^;]*;|const SPAN = .*;/)}
${grab(/const thin = [\s\S]*?\n};/)}
${grab(/const fr = .*;/)}
${grab(/const whole = .*;/)}
${grab(/const two = .*;/)}
${grab(/const thousands = .*;/)}
${grab(/const hm = .*;/)}
${grab(/const uptime = [\s\S]*?\n};/)}
${grab(/const ESC = .*;/)}
${grab(/const plain = .*;/)}
${grab(/function ansi[\s\S]*?\n}/)}
return { thin, fr, whole, thousands, hm, uptime, plain, ansi, DRAWN };`)(t, () => LANG);

// A curve as DRAWN points at most: each slice's peak, the latest reading last.
const pts = Array.from({ length: 300 }, (_, i) => [i, i === 100 ? 99 : 1]);
const thinned = H.thin(pts);
assert.equal(thinned.length, H.DRAWN);
assert.deepEqual(thinned.at(-1), [299, 1]);
assert.equal(Math.max(...thinned.map((p) => p[1])), 99, "a short peak survives");
assert.equal(H.thin(pts.slice(0, 10)).length, 10);

// Numbers in the language shown.
assert.equal(H.fr(1.25), "1,3");
assert.equal(H.whole(2), "2");
assert.equal(H.thousands(1830), "1 830");
LANG = "en";
assert.equal(H.fr(1.25, 2), "1.25");
assert.equal(H.thousands(1234567), "1,234,567");
assert.equal(H.hm(482), "8 h 02");
assert.equal(H.uptime(93784), "1 j 2 h");
assert.equal(H.uptime(86400), "1 j");
assert.equal(H.uptime(3900), "1 h 05");
assert.equal(H.uptime(59), "0 min");

// Install output: colours as runs, escape sequences gone, a \r redraw keeps its last state.
assert.deepEqual(H.ansi("\x1b[1;32m==> \x1b[0mPouring\r"), [{ text: "==> ", fg: 2, bold: true, dim: false }, { text: "Pouring", fg: null, bold: false, dim: false }]);
assert.deepEqual(H.ansi("10%\r55%\r\x1b[91m100%"), [{ text: "100%", fg: 9, bold: false, dim: false }]);
assert.deepEqual(H.ansi("\x1b]0;title\x07plain"), [{ text: "plain", fg: null, bold: false, dim: false }]);
assert.equal(H.plain("\x1b[33m== lm-sensors : code 0 ==\x1b[0m"), "== lm-sensors : code 0 ==");

console.log("stats check: ok");
