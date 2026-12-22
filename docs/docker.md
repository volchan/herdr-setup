# Docker

[Français](docker.fr.md)

The Docker window manages Docker on the current space's machine, whether this computer or a remote one: containers
grouped by Compose project, their logs and details, images, volumes, networks, disk use and the engine itself.
Terminals and logs open as Herdr panes in the current space, on the same machine. It is part of the base setup.

![The Docker window, Containers tab, with Compose projects and their containers](images/docker-containers.png)

## Where to find it

- **Rail button**: **Docker** (whale icon), at the bottom of the rail. It only appears when the shown space's machine
  has the `docker` command (or, for a devcontainer without Docker, when this computer has it). It follows the
  shown space: switch to a space on another machine and the button follows that machine.
- When a Docker update is available for that machine, the button carries an accent dot and its label reads
  "Docker · update {version} available".

The window opens over the dimmed app and can be moved by its header. **Esc** closes an open confirmation first, then
the window. A click on the dimmed area also closes it.

## Requirements

- The Docker CLI on the space's machine: Docker Desktop on macOS and Windows, Docker Engine on Linux.
- Optional, for the matching features: Docker Compose, `buildx` (builds), Docker Model Runner (models), the
  `docker desktop` command (Docker Desktop restart, stop and updates).
- Remote machines are reached through Herdr (added with **Add a machine**).
- The engine must be reachable by the current user: through membership of the `docker` group, rootless Docker, or
  `sudo docker` without a password. The window works out which one applies.

## Features

### Header and footer

- The Docker icon, **Docker**, a machine chip ("mac", **this machine** or the machine's name) with **local**, **remote**
  or **devcontainer host {name}**, and an amber chip **via sudo** or **rootless** when the engine is reached that way.
- A state pill (**Engine running** in green, **Missing**, **Stopped**, **Access denied**, **Unreachable** or
  **Searching…**) and the engine version, for example "v29.1.2".
- **Refresh** (circular arrows) and **Esc** (tooltip **Close**).
- On the left, five sections with their counts: **Containers** ("running/total"), **Images**, **Volumes**, **Networks**,
  **System**. They are greyed out while the engine is not running.
- Footer: **Live** (green dot), "12 containers · 5 running", total CPU. On the right, the result of the last action
  for 6 seconds (green, or red for an error), or the hint **Terminal and logs: new Herdr pane on the space's machine**.
- Destructive actions ask for confirmation in a small dialog (**Cancel** and a red **Delete**, **Down**, **Clean up** or
  **Stop**). **Esc** or a click outside cancels.

### Update bar

When the rail has found a Docker update for this machine, an accent bar under the header says
"Docker Desktop {version} is available." or "Docker {version} is available (apt)." with an **Update** button
(**Updating…** while it runs).

![The Docker window with its update bar above the sections; the rail is visible on the left](images/docker-update.png)

- Docker Desktop: asks **Update Docker Desktop to {version}?** (it downloads the update, then restarts; running
  containers stop and restart according to their policy), then reports "Docker Desktop is up to date and restarting".
- Docker Engine on Linux: opens a pane on the machine running the `apt-get` or `dnf` upgrade, where `sudo` asks for
  the password.

The rail checks for updates at most once an hour per machine.

### Containers

- **Containers**, an **All N** / **Running N** / **Stopped N** filter, a **Filter** field (name or image), and
  **Clean up stopped** when some are stopped (asks "Delete the stopped containers?").
- Columns **Name**, **Image**, **Ports**, **CPU**, **Memory**, **Actions**. The list refreshes every 4 seconds; the
  last listing is kept per machine, so reopening is instant.
- **Compose projects**: containers are grouped by project, "No project" last. Click a group header to collapse it. The
  header shows "Compose · 3 containers · 2 running" and actions: **Project logs in a pane**, **Restart the project**,
  **Stop the project** / **Start the project**, **Down: delete the project's containers** (asks "Down on {name}?":
  its containers and networks are deleted; volumes and images stay).
- **Each container**: a state mark (green for running, a mark for paused or restarting, red for an error exit, grey
  for stopped), the service or container name (click it for details), its status ("Up 2 hours", "Exited (0) 3 days ago"),
  the image, up to two port chips (click one to open `http://localhost:<port>` in the browser), CPU and memory (a dash
  until they are read), and actions:
  - **Stop** / **Start**, **Resume** for a paused one, **Restart**;
  - **Terminal in a Herdr pane** (a shell inside the container; greyed out with **Start the container to open a
    terminal** when stopped);
  - **Logs and details**;
  - **Delete** (a running container is stopped first; its image and named volumes stay).
- Empty states: **Reading containers…**, **No container matches.**, **No container on this machine.**

### Container details

![Container details, Logs tab, with the resources, ports, mounts and configuration cards](images/docker-details.png)

Click a container's name or its logs icon.

- A path back (**← Containers / project / service**), the name, "image · short id · status · healthy", a
  `localhost:<port>` button when it publishes a port, and the same action buttons.
- **Logs**: a **Filter logs** field (showing "N lines" when filtering), **Timestamps** and **Follow** toggles (with
  Follow on, new lines arrive every second and the view scrolls), **Open in a pane**, and **Copy the logs**. The last
  3,000 lines are kept. Lines containing error, fatal or panic are red; warn and warning are amber. Empty states: **No logs yet.** and
  **No line matches.**
- **Inspect**: the container's full description.
- **Variables**: its environment variables.
- **Processes**: what runs inside ("The container isn't running." when stopped).
- Side cards: **Resources** (CPU, memory, network, processes), ports ("localhost:3000 open", clickable), **Mounts**
  (volume or bound folder, read-write or read-only), **Configuration** (network, IP, restart policy, **Health**).

### Images

- "8 images · 3 unused", a filter, an "image:tag to pull" field with **Pull**, and **Delete unused**.
- Columns Image / Tag / Size / Created / Actions. A chip says how many containers use the image, or **free**.
- Actions: **Run in a pane (docker run --rm -it)**, **Update (pull)**, **Layers in a pane**, **Delete** (refused while
  containers use it).

### Volumes

- "5 volumes · 1 unused", a "volume name" field with **Create**, and **Delete unused** (irreversible, asks first).
- Columns Volume / Size / Used by (container names, or **Unused** in amber) / Actions:
  - **Browse in a pane**: a shell with the volume mounted at `/data`, read-only;
  - **Export as .tar.gz to the home folder**: writes `~/docker-exports/<volume>-<date>.tar.gz` on the engine's
    machine and reports "Exported: {path}";
  - **Delete**.

### Networks

- "4 networks", a "network name" field with **Create**, and **Delete unused** (keeps bridge, host and none).
- Columns Network / Driver / Subnet / Containers / Actions (delete, except built-in networks).

### System

![The System tab: engine, disk use, builds, models and Docker Hub search](images/docker-system.png)

- The Docker version and **Clean up everything** (removes stopped containers, unused images, networks and build
  cache; volumes stay).
- **Engine**: Docker contexts as chips (the current one highlighted; click another to switch), the engine summary
  (CPUs, memory, name), and the **Disk** use of images, containers, volumes and build cache, each with what can be
  reclaimed and a **Clean up** button. Docker Desktop on this computer: **Restart** and **Stop** (which asks first).
  Elsewhere: **Restart** opens a pane running `sudo systemctl restart docker`.
- **Builds**: the last 6 builds with their state and a button for their logs in a pane, or
  "buildx history isn't available here."
- **Models** (Docker Model Runner): models with their size and **Chat** (opens a pane to talk to the model);
  "No model. docker model pull ai/llama3.2 adds one."; "Model Runner is stopped." with **Enable**.
- **Docker Hub**: a **Search Docker Hub** field (**Enter**), up to 6 results with an **Official** chip and stars, and
  **Pull**.

### Engine states

When the engine is not running, the window shows what is wrong and what to do, with **Check again** in every case.

| State | Shows | Actions |
|-------|-------|---------|
| Searching | **Looking for Docker…** | |
| Missing | **Docker isn't installed**: it installs in a Herdr pane on the machine; the sudo password is asked there, never stored | **Install Docker** (remote machines) |
| Access denied | **Access to the engine denied**: Docker runs but the current user cannot reach it | **Join the docker group** (opens a pane; sign in again afterwards), **Allow sudo docker without a password** (explains the risk first, then opens a pane that installs the rule) |
| Stopped | **The Docker engine is stopped** | **Start Docker Desktop** (macOS, this computer), **Start Docker** (remote machines, `sudo systemctl enable --now docker`) |
| Unreachable | **Machine unreachable**: no response from the machine | |

![The window when the engine is stopped](images/docker-stopped.png)

A devcontainer without Docker uses the Docker of the machine that hosts it ("devcontainer host" chip). Panes
cannot be opened there: "Unavailable: this space is a devcontainer without Docker; its terminal can't reach the host."

## Settings

None. The window follows the shown space's machine and the current Docker context.

## Troubleshooting

- **No Docker button in the rail**: the shown space's machine has no `docker` command on its `PATH`. Install Docker
  Desktop or Docker Engine, then switch spaces or wait a minute.
- **"The Docker engine is stopped"**: on macOS, **Start Docker Desktop**, then wait for it (the window checks again
  after 8 seconds). On Windows and Linux on this computer, start Docker Desktop or the `docker` service manually,
  then **Check again**. On a remote machine, **Start Docker**.
- **"Access to the engine denied"**: the current user cannot use the Docker socket. **Join the docker group**, then sign in
  to the machine again. **Allow sudo docker without a password** also works, but gives this user root access without
  a password on that machine; rootless Docker is the only isolated option.
- **"Machine unreachable"**: the remote machine did not respond (asleep, offline or waiting for a login). Check it in the rail's
  spaces list, then **Check again**.
- **"Docker isn't installed"** on a remote machine: **Install Docker** runs Docker's install script in a pane on that
  machine. Sign in to the machine again afterwards so the `docker` group applies.
- **An action fails**: the footer shows "docker {command} failed" and Docker's message in red.

<!-- IMAGES:
docker-containers.png: Containers tab, engine running on this computer (chip "mac", "local"), two Compose projects "shop" (web, db, cache; db healthy, port chips 8080 and 5432) and "blog" (1 container) folded, plus a loose container "old-worker" exited with an error (red mark); CPU and memory filled; footer "Live · 5 containers · 3 running".
docker-details.png: details of "shop-web-1": Logs tab with Follow on, a red error line and an amber warning line, side cards Resources, Ports (localhost:8080 open), Mounts, Configuration with Health healthy.
docker-system.png: System tab: two contexts (default highlighted), Docker Desktop engine summary, Disk rows with reclaimable sizes and Clean up, Builds with 3 entries (one failed), Models with one model and Chat, Docker Hub results for "postgres" with the Official chip.
docker-stopped.png: the window on a stopped Docker Desktop: pill "Stopped", the message "The Docker engine is stopped" with "Start Docker Desktop" and "Check again", left sections greyed out.
docker-update.png: the accent update bar under the header "Docker Desktop 4.37.1 is available." with Update, over the System tab; the rail is visible on the left with the app behind.
-->
