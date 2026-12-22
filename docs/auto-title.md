# Automatic titles

[Français](auto-title.fr.md)

Automatic titles names tabs after what they are doing, for example `acme-shop › SHOP-142` (the branch, cut to its
ticket ID), `acme-shop › Add checkout validation` (the agent's current task), `nvim › cart.ts` or `ssh › build-box`.
Long names are cut. A setting adds a position number. It uses no AI service: the task comes from the agent's own
terminal title or session files, the running program, the git branch and the folder. A tab renamed by hand is left
alone.

![Tabs named by Automatic titles](images/auto-title-tabs.png)

The work is done by a small separate program, `herdr-auto-title`, which runs in the background as a login service.
The mod itself is a popup that installs, starts and updates that program.

## Where to find it

- **Cmd+Alt+T** on macOS, **Ctrl+Shift+A** on Windows and Linux, opens the popup at the bottom right of the
  window.
- The popup also opens by itself, once, when the service finds a new release.
- Optional mod: install it from the [Volchan's Herd window](volchan-herd.md) (**Automatic titles**).

**Esc** closes the popup.

## Requirements

- macOS, Linux or Windows, on x86_64 or arm64.
- `curl` and `sh` for the install (Windows: Git Bash, or PowerShell 5.1).
- The service runs at login: launchd on macOS, a systemd user unit on Linux, the Task Scheduler on Windows.
- Remote machines need their own install of the program.

## Origin and what the setup changes

The mod and the program come from [github.com/kryptamine/herdr-auto-title](https://github.com/kryptamine/herdr-auto-title).
The installer downloads the mod at a recorded commit and applies the setup's changes:

- **checked downloads**: the install no longer trusts the checksum file published with the release; it checks the
  downloaded program against checksums recorded in the setup for each version. A replaced release cannot vouch for
  itself. Version 0.26.1 is pinned.
- **French and English**: the popup's texts and the install tab's name follow the setup's language. What the install
  tab prints stays in English.

## Features

### The popup

![The popup, running and up to date](images/auto-title-popup.png)

A small card with a coloured dot, **Auto Title**, **Esc**, one status line and at most one button.

| Status line | Button |
|-------------|--------|
| **Checking…** | |
| **Not installed. Tabs keep the names Herdr gives them.** | **Install 0.26.1** |
| "Version 0.26.1 is running and names your tabs." | |
| "Version 0.22.3 is running. Version 0.26.1 is out." | **Update to 0.26.1** |
| "Version 0.22.3 is installed but not running." | **Start** (or **Update to …** when a newer one is out) |
| An error from the program, for example "desktop status: …" | **Reinstall 0.26.1** |
| "Not available on {system} yet." | |

### Install and update

![The popup with an update](images/auto-title-update.png)

**Install**, **Update to** or **Reinstall** opens a terminal tab named "Auto Title install" (on this computer, even
when a remote space is shown). It prints "Downloading Auto Title {version}" with a progress bar, checks the download,
installs the service, then closes its tab. Meanwhile, the popup says "Installing {version} in a new tab…". On failure,
the tab shows the reason and "Press Enter to close.", and the popup shows the error above its button, for example
**The install failed.** or **The install tab did not finish.** (after 10 minutes).

**Start** starts an installed service that is not running ("Starting…").

### How tabs are named

- `{project}` for a shell in a project folder (with the tab's position in front, if that setting is on);
- `› {branch}` when the branch is not the default one, cut to a ticket ID when it has one;
- `› {task}` for an agent, from its terminal title or session;
- `{program} › {file}` for an editor, `ssh › {host}` for SSH sessions;
- a tab renamed by hand keeps that name; clear the name to hand it back to the service.

## Settings

None in the popup. The program reads an optional file `~/.config/herdr-auto-title/config.env` (length limits,
position number, agent preference, icons…); see the original project's README for the keys.

## Troubleshooting

- **"Not installed…"**: click **Install 0.26.1**.
- **"… is installed but not running."**: click **Start**. If it stops again, reinstall.
- **An update to a version newer than 0.26.1 fails** with "… is not pinned in SHA256SUMS.pinned" or "… does not match
  its pinned hash": the setup has not checked that release yet. Keep the current version; the setup pins newer
  versions in its updates.
- **Tabs keep their old names**: a tab renamed by hand is never touched; clear its name. Check that the popup says the
  service is running.

<!-- IMAGES:
auto-title-tabs.png: the top bar with tabs named by the service, without position numbers: "acme-shop", "acme-shop › SHOP-142", a long task name cut with "…", and the active tab "Shell".
auto-title-popup.png: the popup at the bottom right, blue dot, "Version 0.26.1 is running and names your tabs.", no button.
auto-title-update.png: the popup with "Version 0.22.3 is running. Version 0.26.1 is out." and the "Update to 0.26.1" button.
-->
