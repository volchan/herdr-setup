// Self-check of the docker probe (PROBE + probe() against a fake docker), the row helpers and the i18n keys: node mods/containers/containers.check.mjs
// @ts-nocheck: a Node script, while jsconfig.json describes the Herdr runtime (no fs, assert, URL or child_process types there)
import fs from "fs"; import os from "os"; import path from "path"; import net from "net"; import assert from "assert"; import { execFileSync, spawnSync } from "child_process";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const fn = (name) => new Function(`${new RegExp(`const ${name} = [\\s\\S]*?;\\n`).exec(src)[0]} return ${name};`)();
const jsonLines = fn("jsonLines"), lastLine = fn("lastLine"), label = fn("label"), hostPorts = fn("hostPorts");
const containerState = new Function("c", /containerState\(c\) \{ (return [^\n]*) \}/.exec(src)[1]);
const raw = (name) => new RegExp(`const ${name} = String\\.raw\`([\\s\\S]*?)\`;`).exec(src)[1];
const PROBE = raw("PROBE").replace("${RUNTIME}", raw("RUNTIME"));
const probe = new Function("exec", "window", "PROBE", `${/export async function probe[\s\S]*?\n}\n/.exec(src)[0].replace("export ", "")} return probe;`);

assert.deepEqual(jsonLines('{"a":1}\nnot json\n\n{"b":2}'), [{ a: 1 }, { b: 2 }]);
assert.equal(lastLine({ stdout: "x", stderr: "warn\nError: no such container\n" }), "Error: no such container", "stderr first, its last line");
assert.equal(lastLine({ stdout: "a\nb" }), "b");
assert.equal(label("com.docker.compose.project=shop,com.docker.compose.service=db", "com.docker.compose.service"), "db");
assert.equal(label("x.project=a", "project"), null, "a key is matched whole");
assert.equal(label(undefined, "k"), null);
assert.deepEqual(hostPorts("0.0.0.0:8080->80/tcp, [::]:8080->80/tcp, 5432/tcp, 127.0.0.1:3000-3001->3000-3001/tcp"), ["8080", "3000-3001"], "published host ports, IPv6 duplicates and unpublished ones out");
assert.deepEqual(hostPorts(""), []);
assert.equal(containerState({ State: "running", Status: "Up 2 hours" }), "success");
assert.equal(containerState({ State: "restarting", Status: "Restarting (1) 3 seconds ago" }), "paused");
assert.equal(containerState({ State: "exited", Status: "Exited (0) 2 days ago" }), "stopped", "a clean exit is not a failure");
assert.equal(containerState({ State: "exited", Status: "Exited (137) 5 minutes ago" }), "failed");
assert.equal(containerState({ State: "dead", Status: "Dead" }), "failed");

// A fake docker: FAKE says which way docker info answers (plain, rootless only, sudo only, denied, down).
const bin = fs.mkdtempSync(path.join(os.tmpdir(), "containers-check-"));
const script = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
for (const tool of ["grep", "head", "cut", "id", "sed"]) fs.symlinkSync(execFileSync("/bin/sh", ["-c", `command -v ${tool}`]).toString().trim(), path.join(bin, tool));
script("readlink", "exit 1");
script("sudo", '[ "$1" = -n ] && shift; VIA_SUDO=1 exec "$@"');
const docker = `case "$1" in
context) echo "\${CTX:-default}";;
--version) echo "Docker version 27.3.1, build ce12230";;
desktop) [ "$CTX" = desktop-linux ] && echo "Docker Desktop 4.37.1 (178610)" || exit 1;;
info) ok=; case "$FAKE" in plain) ok=1;; rootless) [ -n "$DOCKER_HOST" ] && ok=1;; sudo) [ -n "$VIA_SUDO" ] && ok=1;; esac
  if [ -n "$ok" ]; then echo "27.3.1|\${OSNAME:-Ubuntu 24.04.1 LTS}"; exit 0; fi
  [ "$FAKE" = denied ] && echo "permission denied while trying to connect to the Docker daemon socket" >&2 || echo "Cannot connect to the Docker daemon" >&2; exit 1;;
esac`;
const run = (env) => probe((cmd, args) => {
  const r = spawnSync(cmd === "sh" ? "/bin/sh" : cmd, args, { env: { PATH: bin, XDG_RUNTIME_DIR: bin, ...env } });
  return Promise.resolve({ code: r.status, stdout: r.stdout.toString(), stderr: r.stderr.toString() });
}, () => ({ platform: "macos" }), PROBE)("box");

assert.deepEqual(await run({}), { state: "absent", mode: "plain", version: undefined, host: undefined, container: false, runtime: null });
script("docker", docker);
const engine = { kind: "engine", version: "27.3.1" };
assert.deepEqual(await run({ FAKE: "plain" }), { state: "up", mode: "plain", version: "27.3.1", host: undefined, container: false, runtime: engine });
assert.deepEqual(await run({ FAKE: "sudo" }), { state: "up", mode: "sudo", version: "27.3.1", host: undefined, container: false, runtime: engine });
assert.deepEqual(await run({ FAKE: "denied" }), { state: "denied", mode: "plain", version: undefined, host: undefined, container: false, runtime: engine });
assert.deepEqual(await run({ FAKE: "down" }), { state: "down", mode: "plain", version: undefined, host: undefined, container: false, runtime: engine });
assert.deepEqual((await run({ FAKE: "plain", CTX: "desktop-linux", OSNAME: "Docker Desktop" })).runtime, { kind: "desktop", version: "4.37.1" });
// An orb command alone makes it OrbStack.
script("orb", 'echo "Version: 1.9.2 (19002)"');
assert.deepEqual((await run({ FAKE: "plain", OSNAME: "Ubuntu 24.04.1 LTS" })).runtime, { kind: "orbstack", version: "1.9.2" });
assert.deepEqual((await run({ FAKE: "plain", CTX: "orbstack", OSNAME: "OrbStack" })).runtime, { kind: "orbstack", version: "1.9.2" });
// A rootless daemon: its socket in XDG_RUNTIME_DIR, not in DOCKER_HOST.
const sock = path.join(bin, "docker.sock"), server = net.createServer();
await new Promise((ok) => server.listen(sock, ok));
const rootless = await run({ FAKE: "rootless" });
server.close();
assert.deepEqual([rootless.state, rootless.mode, rootless.version, rootless.host], ["up", "rootless", "27.3.1", `unix://${sock}`]);
assert.equal((await probe(() => Promise.reject(new Error("unreachable")), () => null, PROBE)("box")).state, "unreachable");
fs.rmSync(bin, { recursive: true });

// Every key the window asks for exists in both languages (plurals as .one / .other).
const strings = (l) => JSON.parse(fs.readFileSync(new URL(`./i18n/${l}.json`, import.meta.url), "utf8"));
const fr = strings("fr"), en = strings("en");
assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort(), "same keys in fr.json and en.json");
const keys = new Set([...src.matchAll(/\btr\("([^"]+)"/g)].map((m) => m[1]));
for (const k of ["up", "absent", "down", "denied", "unreachable", "searching"]) keys.add(`pill.${k}`);
for (const k of ["orbstack", "desktop", "engine"]) keys.add(`runtime.${k}`);
for (const [tab] of fn("NAV")) keys.add(`nav.${tab}`);
for (const k of keys) assert.ok(k in fr || (`${k}.one` in fr && `${k}.other` in fr), `missing string ${k}`);
console.log("containers check: ok");
