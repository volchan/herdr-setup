// Self-check of LIST_PORTS (netstat and lsof rows turned into ss rows) and parsePorts: node mods/port-forward/ports.check.mjs
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert"; import { execFileSync, spawnSync } from "child_process";

const src = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const literal = (name, vars = {}) => new Function(...Object.keys(vars), `return \`${new RegExp(`const ${name} = \`([\\s\\S]*?)\`;`).exec(src)[1]}\`;`)(...Object.values(vars));
const IGNORED_PROCESSES = new Function(`${/const IGNORED_PROCESSES = .*;/.exec(src)[0]} return IGNORED_PROCESSES;`)();
const parsePorts = new Function("IGNORED_PROCESSES", `${/function parsePorts[\s\S]*?\n}\n/.exec(src)[0]}; return parsePorts;`)(IGNORED_PROCESSES);
const LIST_PORTS = literal("LIST_PORTS");

const bin = fs.mkdtempSync(path.join(os.tmpdir(), "ports-check-"));
const fake = (name, out, code = 0) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\ncat <<'EOF'\n${out}\nEOF\nexit ${code}\n`, { mode: 0o755 });
for (const tool of ["awk", "cat", "sed"]) fs.symlinkSync(execFileSync("/bin/sh", ["-c", `command -v ${tool}`]).toString().trim(), path.join(bin, tool));
const list = (uname) => { fake("uname", uname); return spawnSync("/bin/sh", ["-c", LIST_PORTS], { env: { PATH: bin } }); };

// Only processes under herdr-core (started in Herdr terminals) count: not launchd's postgres, VS Code's helper or docker-proxy.
fake("ps", `    1     0 /sbin/launchd
   10     1 /Users/me/.local/share/herdr-core/active/Herdr Core.app/Contents/MacOS/herdr-core
   11    10 /bin/zsh
 1235     1 /opt/homebrew/opt/postgresql/bin/postgres
 2000    11 node
 2100   900 /Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app/Contents/MacOS/Code Helper
 2200  2000 python3
59530    11 python3
 1403    11 claude
 1404    11 2.1.357
59531    11 python3
    7    11 node
  900     1 docker-proxy
 4242   800 plannotator`);
// Detached from its terminal (systemd-run, setsid) but still carrying HC_TERMINAL_ID: counts on Linux.
fake("grep", "/proc/4242/environ");
fake("netstat", `Active Internet connections (only servers)
Proto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program name
tcp        0      0 127.0.0.1:20150         0.0.0.0:*               LISTEN      59530/python3
tcp        0      0 0.0.0.0:22              0.0.0.0:*               LISTEN      -
tcp        0      0 127.0.0.1:38427         0.0.0.0:*               LISTEN      1403/claude
tcp        0      0 127.0.0.1:36557         0.0.0.0:*               LISTEN      1404/2.1.357
tcp6       0      0 ::1:20151               :::*                    LISTEN      59531/python3
tcp6       0      0 :::5173                 :::*                    LISTEN      7/node
tcp        0      0 0.0.0.0:3001            0.0.0.0:*               LISTEN      900/docker-proxy
tcp        0      0 127.0.0.1:19432         0.0.0.0:*               LISTEN      4242/plannotator`);
let r = list("Linux");
assert.equal(r.status, 0);
assert.deepEqual([...parsePorts(r.stdout.toString())], [[20150, "127.0.0.1"], [20151, "[::1]"], [5173, "[::1]"], [19432, "127.0.0.1"]]);

fake("netstat", "netstat: invalid option -- 'p'", 1);
assert.equal(list("Linux").status, 3, "a netstat without -p is a failure, not an empty list");

fake("lsof", `COMMAND        PID USER   FD   TYPE             DEVICE SIZE/OFF NODE NAME
postgres      1235 me      7u  IPv6 0x1111111111111111      0t0  TCP [::1]:5432 (LISTEN)
node          2000 me     23u  IPv6 0x2222222222222222      0t0  TCP *:3000 (LISTEN)
Code\\x20Helper 2100 me     40u  IPv4 0x3333333333333333      0t0  TCP 127.0.0.1:4100 (LISTEN)
python3       2200 me      3u  IPv4 0x4444444444444444      0t0  TCP *:8000 (LISTEN)`);
r = list("Darwin");
assert.equal(r.status, 0);
assert.deepEqual([...parsePorts(r.stdout.toString())], [[3000, "[::1]"], [8000, "127.0.0.1"]]);

assert.equal(list("FreeBSD").status, 3);
fs.unlinkSync(path.join(bin, "lsof"));
assert.equal(list("Darwin").status, 3, "no lsof");
// The ports part runs in a subshell after the URL queue's: the whole script must still parse.
assert.equal(spawnSync("/bin/sh", ["-n", "-c", literal("TAKE_URLS_AND_PORTS", { TAKE_URLS: literal("TAKE_URLS"), SEP: "x", LIST_PORTS })]).status, 0);
fs.rmSync(bin, { recursive: true });
console.log("ports check: ok");
