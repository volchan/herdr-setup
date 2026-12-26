# Forwarded ports

[Français](port-forward.fr.md)

Forwarded ports makes the web servers and other ports opened on remote machines reachable on this computer, at
`localhost`, without running any command. It finds the ports the user's programs open on each machine connected to
Herdr, forwards each one over ssh, and lists them: one click opens the port in the browser.

![The Ports card with two machines, under the DevPod card](images/port-forward-card.png)

## Where to find it

- **The Ports card**: an island in the left column of the islands layout, under the DevPod card. It grows and
  shrinks with its content. Drag it by its header to move it.
- There is no window, setting or notification: everything happens in the card.

## Requirements

- **ssh** on this computer, at `/usr/bin/ssh`, with control connections (OpenSSH on macOS and Linux; on Windows the
  ssh of Git for Windows, not Windows' own OpenSSH).
- Remote machines added to Herdr (a DevPod workspace, a server…) and reachable with a key, without a password
  prompt: the forwarding runs in the background and cannot ask for one. Test with:

  ```sh
  ssh -o BatchMode=yes <target> true
  ```

- To list the ports, on a Linux machine: `ss` (package `iproute2`, present on most systems), else `netstat -p`
  (package `net-tools`, or a BusyBox built with it). On a macOS machine: `lsof` (built in). On a Windows machine:
  PowerShell.

## Features

### Automatic forwarding

- Every 5 seconds, the card checks Herdr's machines and keeps the connected ones (temporary machines are left
  out).
- Every 15 seconds (immediately for a new machine), it lists the ports listening on each machine and keeps:
  - TCP ports from 1024 up,
  - opened by programs started from a Herdr terminal on that machine (its own services and apps, Docker Desktop,
    editors, AirPlay, system daemons, stay out),
  - listening on every address or on `127.0.0.1` (IPv6-only servers work too).
- Ports opened by Claude Code and the other coding agents Herdr knows are ignored, so their internal servers do not
  show up. So are ssh's (tunnels, this card's own forwards on a machine that runs Herdr) and DevPod's ssh proxy.
- A server started another way (a database run by `docker compose` or a system service) is not forwarded: start it
  from a Herdr terminal, or forward it by hand with `ssh -L`.
- Each kept port is forwarded to the same port on this computer: `localhost:5173` reaches port 5173 on the machine.
  A port that closes on the machine is released here.
- One ssh connection per machine carries all its ports. It is checked every minute (and after a failed forward)
  and restarted if it has dropped. It is closed when the machine leaves Herdr.

### The card

- Header: **Ports** and a counter, "3 forwarded" (all machines).
- One line per machine: its name, then a chip per port (`:3000`, `:5173`). Long names are cut; hover over one for the
  full name.
- Hovering over a chip shows `http://localhost:5173`; clicking it opens the page in the browser.
- Machines without a forwarded port are not listed, unless their connection is down.
- **Tunnel down**: the machine's name turns red with the failed mark (a filled circle with a cross), and its tooltip reads "{name} · tunnel down". The
  card keeps trying.
- **Ports can't be listed**: the machine's name turns red with the failed mark (a filled circle with a cross), and its tooltip reads "{name} · ports could not
  be listed (ss, netstat or lsof missing)". The ports already forwarded stay.
- **Port already taken**: a red chip with the failed mark (`:3000`) when that port is already in use on this computer,
  often the same port forwarded from another machine; its tooltip names it ("Port 3000 is already forwarded here from
  build-box: this one follows once it is free"). The card tries again on every listing.
- Empty states: **No remote machine** (no connected machine), **No open port** (machines are connected, none has a
  port to forward).

![A machine whose tunnel is down (its name in red with the failed mark), the empty card with "No open port", and a red :3000 chip on staging for a port build-box already forwards](images/port-forward-states.png)

### Opening pages from a remote machine

- A review page of the Plannotator tool opens in the browser automatically when it appears. It is recognised by its
  program, whatever its port (each review takes a free one). When that port is already in use on this computer, the
  page opens on the next free one (up to 8 further, then a free one between 20000 and 29999: Windows reserves whole
  ranges of high ports for Hyper-V and WSL) and its chip shows both, `:52114 → :52115`.
- A program that left its terminal (Plannotator's server, a background agent) is still found on Linux and macOS, by the
  terminal it came from. On a Windows machine only the programs still under Herdr's core are found.
- A remote machine can ask this computer to open a claude.ai or console.anthropic.com page: write the address on its own
  line in `~/.local/state/herdr/open-urls` on that machine. The card reads the file every 5 seconds, opens each
  address once, and empties it. The setup uses this so that links Claude Code shows on a remote machine open in
  the browser of this computer. Other addresses are ignored.

## Settings

None.

## Troubleshooting

- **No remote machine**: no machine is connected in Herdr. Open a space on a remote machine (or start its DevPod
  workspace).
- **No open port**: nothing listens on the machine, or only on ports below 1024, on an address other than
  `127.0.0.1`, or from another user. A dev server bound to an address of the machine's network (for example
  `10.0.0.5`) is also skipped: start it on `0.0.0.0` or `127.0.0.1`.
- **A machine in red, tunnel down**: the ssh connection failed. Run `ssh -o BatchMode=yes <target> true` in a
  terminal on this computer; it must succeed without prompting for anything. A DevPod workspace that is stopped cannot be
  reached: start it.
- **A red port chip**: that port is already in use on this computer, by another program or by the same port forwarded
  from another machine (its tooltip names it). The card tries again on every listing and forwards it once the port is
  free; otherwise stop the local program, or start the remote server on another port.
- **A machine in red, ports could not be listed**: install `ss` (`iproute2`) or `netstat` (`net-tools`) on that
  Linux machine; a BusyBox `netstat` without `-p` cannot tell which user opened a port.
- **Windows**: if nothing is ever forwarded, check that `/usr/bin/ssh` exists in Git Bash (`ls /usr/bin/ssh`).

<!-- IMAGES:
port-forward-card.png: the Ports card in the left column, header "Ports" + "4 forwarded", two fictive machines: "build-box" with :3000 :5173 :8080, "staging" with :4000. DevPod card visible above.
port-forward-states.png: three crops: the card with "staging" in red with the failed mark (no tooltips); the empty card "0 forwarded" with "No open port"; and "4 forwarded" with build-box :3000 :5173 :8080 and staging :4000 plus a red :3000 chip (the port build-box already forwards).
-->
