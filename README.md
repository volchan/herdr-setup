# Volchan's Herd

[Français](README.fr.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![macOS · Linux · Windows](https://img.shields.io/badge/platform-macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-lightgrey.svg)

A complete setup for [Herdr](https://herdr.dev), the desktop app for terminals and coding agents:
the **islands** layout (glass background, sidebar panels, rounded islands), a theme, settings, and a set of mods
for git, pull requests, calendars, machines, containers and more. It runs on macOS (Apple silicon), Linux
(x86_64, arm64) and Windows (x86_64), in English or French.

![Volchan's Herd: the whole setup](docs/images/setup.png)

- [What's included](#whats-included)
- [Install](#install)
- [First launch](#first-launch-the-volchans-herd-window)
- [Updates](#updates)
- [Uninstall](#uninstall)
- [Backups and personal files](#backups-and-personal-files)
- [External mods](#external-mods)
- [Command line](#command-line)
- [Troubleshooting](#troubleshooting)
- [Versions](#versions)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)
- [Mod documentation](docs/README.md)

## What's included

**Always installed (the base)**

| Mod | What it does |
|-----|--------------|
| [Volchan's Herd](docs/volchan-herd.md) | The setup's home: agents, connections, browsers by folder, appearance, Revive, optional mods, machines, backup and uninstall |
| [Updates](docs/mod-updates.md) | Setup updates and every external mod the setup follows, with what changed |
| [Reviews](docs/reviews.md) | Plannotator reviews waiting on every machine, in a rail button, with a violet mark on their space |
| [Wallpaper](docs/wallpaper.md) | The window's background image, how it fits, and the islands' opacity |
| [Islands](docs/islands.md) | The islands look: sidebar, rail, tabs, spaces, agents list, panes, menus, toasts |
| [Branch clean-up](docs/branch-cleanup.md) | From the space menu: delete a repository's merged branches, branches gone from the remote and old worktrees, safe ones checked |

**Optional, offered in the Volchan's Herd window**

| Mod | What it does | Needs |
|-----|--------------|-------|
| [File tree](docs/filetree.md) | Files panel: tree, git status, search | |
| [Git graph](docs/git-graph.md) | Git panel: history as a graph, branches | git |
| [Machine stats](docs/stats-panel.md) | CPU, memory and disk in the sidebar | |
| [Claude Code session bar](docs/session-bar.md) | Model, context and 5h / 7d quotas under the terminal | Claude Code |
| [Pull requests](docs/pull-requests.md) | Own pull requests and those awaiting review | `gh` or `az` |
| [GitHub project](docs/gh-project.md) | The GitHub Project board of the active repository | `gh` |
| [DevPod controls](docs/devpod-controls.md) | Start, stop and rebuild DevPod workspaces | `devpod` |
| [Forwarded ports](docs/port-forward.md) | Ports of remote machines, forwarded to this one | `ssh` |
| [Today's calendar](docs/calendar-day.md) | Today's events, with a morning summary | an iCal address |
| [Atiméüs timesheet](docs/timesheet.md) | Monthly timesheet for Atiméüs, filled with Claude | Claude Code |
| [Automatic titles](docs/auto-title.md) | Tab titles written from what the agent works on | |
| [Revive](docs/revive.md) | Reopens agent sessions after a restart; snapshots, forks, reboot messages | |

[Containers](docs/containers.md) has its own window (rail button) when the active machine has `docker` (OrbStack, Docker Desktop or Docker Engine).

## Install

### 1. Requirements

Only git. The repository is public: cloning it and updating need no GitHub account. The installer adds the
rest (Python, Herdr, the font).

### 2. Clone and run the installer

`<repository url>` is this repository's address, from the **Code** button on its GitHub page.

**macOS / Linux**

```sh
git clone <repository url> ~/herdr-setup
~/herdr-setup/install.sh
```

**Windows** (PowerShell)

```powershell
git clone <repository url> $HOME\herdr-setup; powershell -ExecutionPolicy Bypass -File $HOME\herdr-setup\install.ps1
```

No git on Windows? Run `winget install Git.Git`, then open a new PowerShell window. On a PC that runs an SSH server,
Windows asks once for permission during the install: it adds the core guard (step 6 below).

Keep the clone where it is: updates go through it.

### 3. Pick the language

The first step asks **Langue / Language**: choose with the arrow keys, then press Enter (the system language is preselected).
It sets the language of the installer and of every mod in the setup, and is kept for updates.
`--lang en` or `--lang fr` skips the question.

### 4. What the installer does

1. Installs what is missing: Herdr and herdr-core (official scripts from herdr.dev), git and Python 3
   (on Windows, Git for Windows also brings `sh` and `bash`). It needs Python 3.9 or later and Herdr 0.1.21 or later
   (`min_herdr` in `setup/mods.json`); with an older Herdr it stops and says to update it.
2. Backs up the current Herdr folder (see [Backups](#backups-and-personal-files)). The first install replaces
   `settings.json` and `keys.json` with the setup's and says so; the previous ones stay in that backup.
3. Downloads the external mods from their original repositories, one line per mod
   (`Downloading islands-agents from github.com/…`), and applies the setup's changes to them.
4. Copies the base of the setup, installs the JetBrainsMono Nerd Font and switches Herdr to the islands layout.
5. Lists the coding agents it finds (Claude Code, Codex, Copilot, Cursor, Gemini, OpenCode, Pi). Which ones the
   setup works with is chosen in Herdr.
6. Windows, on a PC that runs an SSH server (OpenSSH, service `sshd`): adds the core guard, with one Windows
   permission prompt (UAC). After a reboot, Herdr on another machine can reconnect over SSH before anyone logs in and
   start Herdr's core there, elevated and outside the desktop session; the desktop Herdr then cannot reach it ("cannot
   access its pipe"). At each logon the Task Scheduler task **Herdr core guard** (elevated) stops a core that runs outside the
   desktop session, then, when no core runs in the desktop session, runs **Herdr core start** (unelevated,
   `bin/herdr-core-guard.ps1 -Start`), which starts it there: sessions can be resumed right after logon, without opening
   Herdr first. The elevated task
   runs only Windows' own programs with a command written at install: nothing in the Herdr folder, which the account
   can change, runs elevated. One line in `%LOCALAPPDATA%\herdr-core\guard.log` each time it starts the core.
   Updates ask nothing once the tasks are there (tasks from an older version are replaced once, with one prompt). Permission refused: the install goes on without the guard (see
   [Troubleshooting](#troubleshooting)).

It needs a network connection. Offline, it stops before changing anything.

### Install with an agent

Give this repository to a coding agent (such as Claude Code) and ask it to "install this setup". It follows
[INSTALL.md](INSTALL.md), which runs without interactive questions and only asks for what the agent cannot do itself.

## First launch: the Volchan's Herd window

After the install, open the **Volchan's Herd** window with the package icon at the bottom of the rail. The icon
carries a small mark while something is left to do (agents to choose, settings, optional mods to decide; mods set to
**Never** don't count; agents and mods even before the window was ever opened). The window opens on **Overview**,
which lists what is left under **To do**, then what is already in place; a sidebar leads to each section (Agents,
Connections, Browsers, Appearance, Revive, Mods, Machines, Backup). The window doesn't open by itself, except to follow an
install still running after a reload, or to ask a new remote machine's agents.

![The Volchan's Herd window](docs/images/volchan-herd-welcome.png)

1. **Agents**: check the coding agents the setup should work with, and pick the main one.
2. **Mods**: each card says what the mod does and what it needs. Choose **Install**, **Later** or
   **Never** for each one; mods whose requirements are missing start on Later.
3. Click **Install N mods**. The checked agents are recorded with them. The list tracks the install as it goes:
   mods that come with the setup first, then each download, then the copy. Nothing restarts.
4. When everything is installed, the footer says so. Open **Overview** from the sidebar: it shows what is
   left to set up (connect GitHub, choose calendars…), each with its button.

![Installing mods](docs/images/volchan-herd-install.png)

The window stays available afterwards: it is where to change agents, add a skipped mod, find the first backup or uninstall.
See [docs/volchan-herd.md](docs/volchan-herd.md).

Its **Browsers** section picks the browser that opens Herdr's links (Claude Code and Plannotator pages, forwarded
ports, links from the mods), with exceptions by folder and machine; each machine that runs Herdr keeps its own list.
Links Cmd-clicked (Ctrl-clicked) in a terminal are not covered: they open in the system browser.

## Updates

Every installed copy checks this repository every 10 minutes. When a new version is out, Herdr shows a
notification and a badge on the **Updates** button of the rail. The Updates window
shows what changed (in the setup's language) and offers **Update to {version}**, which applies without restarting Herdr. Skipped
mods stay skipped; new mods are offered.

Every version is signed: an update whose tag does not match the setup's signing key is refused, and so is a version
that is not newer than the installed one.

The check runs in the background, without prompts.

By hand: `python3 setup/configure.py --check`, then `--update` (Windows: `python`).

## Uninstall

In the Volchan's Herd window, in the **Backup** section, click **Uninstall the setup**. After confirmation, it:

1. puts back the Herdr folder from before the setup (`~/.config/herdr-app.backup-before-volchan-herd`),
2. keeps the current one next to it, in `~/.config/herdr-app.removed-<date>`: nothing is deleted,
3. removes what the setup added to Claude Code in each of its accounts (hooks, environment, the session-bar plugin,
   the Plannotator line in `CLAUDE.md` when it is still as written)
   and, on Windows, the core
   guard's tasks (one permission prompt),
4. restarts Herdr.

By hand: `python3 setup/configure.py --uninstall --restart`.
To return to the setup, run the install command again.

## Backups and personal files

- Before the first install, the Herdr folder is copied to `~/.config/herdr-app.backup-before-volchan-herd`.
  That copy is kept for good: it is what Uninstall puts back.
- Every later install or update creates `~/.config/herdr-app.backup-<date>`; the last 5 are kept.
  Several mods installed at once make a single copy.
- Personal files survive updates: mod settings (`mods/*/config.json`), `data/`, mod state, and the wallpaper
  (the choice in the layout and its image in `backgrounds/`). Local edits to setup files are merged into the new
  version.
- A file the new version no longer ships is removed when it is still as shipped (`setup.json` lists the installed
  files); one changed here stays, and the update lists it.
- `AGENTS.local.md` (the notes every agent reads) is installed only when missing and never replaced. The same goes
  for `CLAUDE.md`, unless it is a copy shipped by an older version of the setup.

## Several Claude Code accounts

Claude Code keeps an account in a config folder: `~/.claude` by default, another one when it runs with
`CLAUDE_CONFIG_DIR` set (for example a work account in `~/.claude-work`). The setup finds the accounts of this computer
the same way everywhere:

- `~/.claude`, the default account;
- each `~/.claude-*` folder that holds a `.claude.json`;
- each folder a shell profile sets `CLAUDE_CONFIG_DIR` to: `.zshrc`, `.zprofile`, `.zshenv`, `.bashrc`, `.bash_profile`,
  `.profile`, fish's `config.fish` and the PowerShell profile, a hook that picks the account by folder included;
- each folder named in Herdr's `programs.json` (an agent started as `env CLAUDE_CONFIG_DIR=… claude`).

What the setup does with them:

- The installer adds its Claude Code settings (pages open on the viewing machine, a free port for each Plannotator
  review, the session-bar plugin) to every account, and uninstalling removes them from every account. When Plannotator
  is installed, it also adds one line to the account's `CLAUDE.md`, so agents read a review's address instead of
  assuming a port: "Never pick or assume a Plannotator port: read the review's URL (`url`) in
  `~/.plannotator/sessions/<pid>.json`." A line that already mentions `~/.plannotator/sessions` or `PLANNOTATOR_PORT`,
  edited or not, is left as it is and nothing is added. With several accounts, the Volchan's Herd window lists
  them under Claude Code in [Agents](docs/volchan-herd.md#agents), each with a checkbox, all checked by default: the
  setup goes into the checked ones and is taken out of the others. An account found later gets the settings at the
  next install or update.
- The [session bar](docs/session-bar.md) names the account a Claude Code session runs under (its organisation) when
  there are several.
- The [timesheet](docs/timesheet.md) lists them in its Agent settings, each with whether it reaches Atiméüs, and calls
  Atiméüs with the one picked.
- Claude Code runs under the default account with `CLAUDE_CONFIG_DIR` unset (on macOS, setting it to `~/.claude` is
  another login), under the others with it set. A session gets whatever its environment holds when `claude` starts: a
  shell profile's export, a tool such as direnv or mise, or the rules by folder below.

### Account by folder

Volchan's Herd's [Claude accounts](docs/volchan-herd.md#claude-accounts) page gives folders an account: an agent started
below `~/work/acme` runs on `~/.claude-acme`, the other folders on the default account. The deepest folder wins. Rules
are kept per machine, remote machines included (they are written from the Mac or PC that runs Herdr, over its SSH
link), in `~/.local/state/herdr/claude-accounts.json`.

- They apply wherever `claude` starts: Herdr's new agent and Revive, a terminal and an editor's terminal. The page
  writes `claude-accounts.sh` (and `claude-accounts.ps1` on Windows) next to the rules, and one line at the top of
  `.zshenv`, `.bashrc` (when bash is used), the first of `.bash_profile` / `.bash_login` / `.profile`, and the
  PowerShell profiles loads it. The line ends with `# herdr claude accounts`; uninstalling removes it.
- A `CLAUDE_CONFIG_DIR` set from outside (a personal export, direnv, a command run as
  `CLAUDE_CONFIG_DIR=… claude`) wins over the rules.
- A running Claude Code session keeps its account: the shells it starts (status line, hooks, its Bash tool) don't
  follow the folder they run in.
- Another way that already picks the account by folder (direnv, mise, a hook in a shell profile, a tool such as
  claudenv, the Claude Accounts mod) is named in [Agents](docs/volchan-herd.md#agents) and kept: its folders can be
  copied into the rules, its files are not touched. Account swappers (which change who is signed in to one config
  folder) leave the rules off by default: together, a folder can open on the wrong account.
- An account given to a folder gets the setup's settings (`--claude-on`). fish is not covered.

## External mods

Some mods come from other projects: filetree, file-icons, session-bar, git-graph, auto-title and the islands mods
with their layout (list and commits in `home/upstream.json`). They are not copied in this repository: the installer
downloads each one from its original repository at the recorded commit, keeps it in `~/.cache/herdr-upstream`, then
applies the setup's changes (`setup/patches/`). What the setup changes in each is described in its documentation.

## Command line

Run from the clone (`python` on Windows).

| Command | What it does |
|---------|--------------|
| `install.sh` / `install.ps1` | First install, or reinstall the same mods |
| `python3 setup/configure.py --list` | List the optional mods and their IDs |
| `python3 setup/configure.py --add a,b` | Install these optional mods |
| `python3 setup/configure.py --never a,b` | Stop offering these mods |
| `python3 setup/configure.py --agents claude,codex --main claude` | Set the agents the setup works with |
| `… --claude-accounts ~/.claude,~/.claude-work` | With `--agents`: the Claude Code accounts the setup goes into (see [Several Claude Code accounts](#several-claude-code-accounts)) |
| `python3 setup/configure.py --claude-on ~/.claude-acme` | Add the setup's settings to these Claude Code accounts (the Claude accounts page runs it for an account given to a folder) |
| `python3 setup/configure.py --check` | Check for a newer version (JSON) |
| `python3 setup/configure.py --update` | Update, keeping the installed mods and earlier choices |
| `python3 setup/configure.py --doctor` | Show what is installed and what each mod still needs (JSON) |
| `python3 setup/configure.py --uninstall [--restart]` | Go back to the Herdr folder from before the setup |

Other options: `--lang en|fr`, `--no-font`, `--home <dir>` (default `$HERDR_APP_HOME` or `~/.config/herdr-app`).
`--all` (install) adds every optional mod this machine runs and has what it needs for, except timesheet (only on
request). An unknown option stops with a message before anything changes.

## Troubleshooting

- **The installer stops with `ACTION:`**: it needs a manual step (a password, a system window). Complete it, then run
  the same command again.
- **Windows, Claude Code session bar stays empty**: the original plugin `session-bar@herdr-mods` writes to
  `C:\c\Users\<name>\…`. The setup installs a fixed copy, `session-bar@herdr-setup`. If the original was installed by
  hand, run `claude plugin uninstall session-bar@herdr-mods`. Pass Windows paths to `claude` with `/`, not `\`.
- **Windows, after a reboot Herdr says the core exists but it "cannot access its pipe"**: Herdr on another machine
  started the core over SSH before the logon. Without the core guard (permission refused at install): run
  `hc server stop` in an administrator terminal, then **Retry** in Herdr. To add the guard, run the installer again and
  accept the prompt. With the guard, see what it did in `%LOCALAPPDATA%\herdr-core\guard.log`.
- **`~/.local/bin` not in PATH** (macOS, Linux): the installer says so; add it to the shell profile. On Windows,
  open a new terminal after the install.

## Versions

`VERSION` follows `YYYY.M.D.N` (publication date, Nth of the day). Each version has a signed `v…` tag, a GitHub
release and an entry in [CHANGELOG.md](CHANGELOG.md) ([French](CHANGELOG.fr.md)). To go back to a version, run
`git checkout v<version>` in the clone, then `python3 setup/configure.py` (reinstalls the same mods).

## Contributing

Bug reports, ideas and pull requests are welcome, in English or French: see [CONTRIBUTING.md](CONTRIBUTING.md)
and the [Code of Conduct](CODE_OF_CONDUCT.md). Questions go to [Discussions](../../discussions). Pull requests are
not merged on GitHub: once approved, they are published in the next signed release, which credits their author.

## Security

Report vulnerabilities privately, never in a public issue: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) for this repository's own content. External mods, icons and fonts keep their own licences:
see [THIRD_PARTY.md](THIRD_PARTY.md).
