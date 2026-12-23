# DevPod controls

[Français](devpod-controls.fr.md)

DevPod controls lists the DevPod workspaces (development containers) on this computer with their state, and can
start, stop, restart, rebuild, delete or create one without leaving Herdr. Each operation runs in the background
with its own log, and Herdr sends a notification when it is done. It also stops ssh, and therefore Herdr, from
silently waking up a stopped workspace.

![The DevPod card with a running, a stopped and a rebuilding workspace, and the Ports card below it](images/devpod-controls-card.png)

## Where to find it

- **The DevPod card**: an island in the left column of the islands layout, above the Ports card. Drag it by its
  header to move it.
- **The actions menu**: the **⋯** button at the end of a workspace row.
- **New DevPod workspace**: the **+** button in the card's header.
- Confirmation, logs and creation open as small windows over the Herdr window; click outside or press **Esc** to
  close them.

## Requirements

- **DevPod**, the desktop app, installed in `/Applications/DevPod.app` (macOS). The mod uses the command-line tool
  inside the app (`/Applications/DevPod.app/Contents/MacOS/devpod-cli`), not a `devpod` found on the `PATH`.
  Install it from [devpod.sh](https://devpod.sh) or with Homebrew:

  ```sh
  brew install --cask devpod
  ```

- At least one DevPod provider set up in the app (Docker, for example).
- macOS only: the setup offers it on macOS alone.
- Python 3 at `/usr/bin/python3` for the ssh guard (present on macOS once the command-line tools are installed:
  `xcode-select --install`).

On Linux and Windows the card shows **DevPod unavailable**: the mod only looks for the DevPod app at its macOS
location.

## Features

### The card

- Header: **DevPod** and a **+** button (**Create a workspace**).
- One row per workspace: a state icon, the workspace name, a state chip and the **⋯** button (**Actions**).

  | State | Icon | Chip |
  |-------|------|------|
  | Running | green check | **running** |
  | Stopped | grey | **stopped** |
  | Busy (DevPod is working on it) | amber | **busy** |
  | Anything else | red | the state, or **unknown** |

  Hover over the name to see DevPod's raw state.
- While an operation started from the card runs on a workspace, its row shows an amber icon and **Starting…**, **Stopping…**,
  **Restarting…**, **Rebuilding…**, **Deleting…** or **Creating…**. A workspace being created shows as an extra
  row before DevPod lists it.
- The list scrolls when it is longer than the card.
- The card reads DevPod every 30 seconds, or every 5 seconds while an operation runs or a workspace is busy. It
  stops reading while the Herdr window is hidden.

### The actions menu

- **Logs** (always).
- When the workspace is not busy: **Start** (or **Stop** when it is running), **Restart**, **Rebuild**, then
  **Delete** in red.
- A busy workspace only offers **Logs**.

![The actions menu open on a running workspace: Logs, Stop, Restart, Rebuild and a red Delete](images/devpod-controls-menu.png)

### Confirmation

**Start** runs immediately. The others ask for confirmation first, in a window titled with the action and the
workspace ("Rebuild
api?"):

| Action | Warning |
|--------|---------|
| **Stop** | The DevPod workspace stops: the terminals and agents of its space are cut off. |
| **Restart** | A stop, then a start. What runs inside is cut off. |
| **Rebuild** | The container is recreated. What runs inside is cut off, and it can take several minutes. |
| **Delete** | The DevPod workspace and its container are deleted. |

Buttons: **Cancel** and the action (red for Stop and Delete). The **Esc** key or the **Esc** chip closes the window.

![Confirmation before deleting a workspace](images/devpod-controls-confirm.png)

### Operations and notifications

- Each operation runs as a background Herdr terminal, so its output is a live log. One operation runs at a time per
  workspace; operations on two different workspaces can run side by side.
- Rebuild recreates the container (`devpod up --recreate`); Restart is a stop followed by a start.
- On success, a notification such as "DevPod api started" (or stopped, restarted, rebuilt, deleted, created).
- On failure, an error notification: "DevPod rebuild failed: api" with "Exit code 1. Open the logs (file icon)
  to see why."

### Logs

- **Logs · {workspace}**, with the operation and its state: "rebuild · running", "finished", "failed (exit 1)", "log
  terminal removed".
- With no operation started from the card, it shows DevPod's own logs for the workspace ("workspace logs").
- The last 400 lines, refreshed every second, following the end as it grows. Close it with the **x** or **Esc**.

![The log window of a rebuild in progress](images/devpod-controls-logs.png)

### New DevPod workspace

- "Where the project comes from":
  - **GitHub repository** (default): `owner/repo` (taken as `github.com/owner/repo`) or any git URL
    (`https://…`, `git@…`, `ssh://…`).
  - **Local folder**: a path, or **Browse…** to pick it in the system's folder picker.
- **NAME**: optional; lowercase letters, digits and dashes. Without a name, DevPod picks one based on the source.
- Errors under the fields: "Use owner/repo or a git URL", "Pick a folder or type its absolute path", "Name: lowercase
  letters, digits and dashes".
- **Cancel** / **Create**. **Enter** in any field creates the workspace; **Esc** closes the window.
- The workspace is created without opening an IDE (`--ide none`): open it from a Herdr space on that machine.

![The New DevPod workspace window, with a GitHub repository (left) and with a local folder and its error (right)](images/devpod-controls-new.png)

### The ssh guard

After each operation, the card runs `~/.config/herdr-app/bin/devpod-ssh-guard --install`. It edits the DevPod
entries of `~/.ssh/config` so that an ssh connection to a workspace that is not running is refused ("devpod api is
Stopped: not started by ssh") instead of starting it silently. A Herdr space on a stopped workspace therefore stays
disconnected until the workspace is started. Only DevPod's `ProxyCommand` lines are changed; the rest of the file is
left untouched.

## Settings

None. The card lists every workspace that `devpod list` returns.

## Troubleshooting

- **DevPod unavailable** (red): the DevPod command-line tool did not respond. Check that the app is installed in
  `/Applications/DevPod.app` and opens. On Linux and Windows this is expected.
- **No workspace**: DevPod has no workspace yet. Create one with **+**.
- **A row shows "unknown"**: DevPod could not read that workspace's state (its provider is down, Docker is not
  running…). Open **Logs** to see DevPod's message.
- **An operation failed**: open **Logs** from the **⋯** menu, read the end of the output, fix the cause (Docker
  stopped, disk full, devcontainer error) and run it again.
- **A Herdr space on a DevPod workspace does not connect**: the workspace is stopped and the ssh guard refuses to
  start it. **Start** it from the card.
- **Rebuild takes a long time**: it recreates the container from its image and devcontainer file; several minutes
  is normal. The row says **Rebuilding…** until it ends.

<!-- IMAGES:
devpod-controls-card.png: the DevPod card with three fictive workspaces: "acme-web" running (green), "billing-api" stopped (grey), "infra" with "Rebuilding…" (amber icon). Ports card visible under it.
devpod-controls-menu.png: the actions menu open on the "acme-web" row: Logs, Stop, Restart, Rebuild, separator, Delete in red.
devpod-controls-confirm.png: confirmation window "Delete acme-web?" with the red alert tile, the warning "The DevPod workspace and its container are deleted." in red, buttons Cancel and Delete (red).
devpod-controls-logs.png: Logs · infra window, status "rebuild · running", a dozen lines of fictive DevPod output (no real paths or hosts).
devpod-controls-new.png: two crops side by side: New DevPod workspace with GitHub repository selected ("acme/storefront", NAME empty); and with Local folder selected and the red error "Pick a folder or type its absolute path".
-->
