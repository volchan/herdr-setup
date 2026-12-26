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
| [Volchan's Herd](docs/volchan-herd.md) | The setup's home: optional mods, agents, rules by folder (browser and Claude Code account), appearance, updates, language, machines, backup and uninstall |
| [Mod updates](docs/mod-updates.md) | On the computer that publishes the setup: every external mod the setup follows, with what changed |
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
| [Today's calendar](docs/calendar-day.md) | Today's events, with a morning summary | macOS Calendar, classic Outlook on Windows, or an iCal address |
| [Atiméüs timesheet](docs/timesheet.md) | Monthly timesheet for Atiméüs, filled with Claude | Claude Code |
| [Automatic titles](docs/auto-title.md) | Tab titles written from what the agent works on | |
| [Revive](docs/revive.md) | Reopens agent sessions after a restart; snapshots, forks, reboot messages | |

[Containers](docs/containers.md) has its own window (rail button) when the active machine has `docker` (OrbStack, Docker Desktop or Docker Engine).

## Install

**macOS / Linux**

```sh
git clone https://github.com/volchan/volchan-herd.git ~/herdr-setup
~/herdr-setup/install.sh
```

**Windows** (PowerShell)

```powershell
git clone https://github.com/volchan/volchan-herd.git $HOME\herdr-setup; powershell -ExecutionPolicy Bypass -File $HOME\herdr-setup\install.ps1
```

It installs Herdr when missing, then the base of the setup (islands layout, theme, font, base mods); the optional mods
are chosen afterwards in Herdr, and the clone stays where it is, as updates go through it (moved or deleted, Volchan's
Herd says so in red, with the command that puts it back). The Herdr config from
before is backed up first and kept for good. To go back: Volchan's Herd › General › Uninstall.

Requirements, language, every step, the Windows core guard and the install by a coding agent:
[docs/install.md](docs/install.md).

## First launch: the Volchan's Herd window

At the first Herdr launch after the install, the **Volchan's Herd** window opens once, on its welcome: the only
window the setup ever opens by itself.

![The welcome of Volchan's Herd](docs/images/volchan-herd-welcome.png)

1. **Already done**: the islands layout, theme and font; the agents the installer found and applied (Claude Code as
   the main one when it is there; **Change** leads to Agents); the backup of the config from before.
2. **Mods offered for this Mac** (this PC, this machine): the recommended ones are checked: File tree, Git graph,
   Machine stats, Claude Code session bar, Pull requests, Automatic titles, Revive, and Today's calendar on a Mac or
   on a PC with classic Outlook. Each line says what the mod finds here or still needs; one whose requirements are
   missing can't be checked. On a second machine, a **Same selection as build-box** button above the mods (one per
   machine Herdr knows that has the setup) checks that machine's mods instead, those this system runs.
3. Click **Install N mods**: the full window opens on Mods and tracks the install (mods that come with the setup
   first, then each download, then the copy). Nothing restarts. **Later** just closes: the mods stay in Mods.
   Each installed mod can be removed later from Mods (**Remove**); its settings are kept for a reinstall.

The window is then opened with the package icon at the bottom of the rail. The icon carries a small mark while
something is left to do (a setting, new optional mods a version added, the setup folder gone). It opens on
**Overview**, which lists what is left under **To do**, then the setup's health; a sidebar leads to each section
(Mods, Agents, Rules by folder, Appearance, Updates, General).

![Installing mods](docs/images/volchan-herd-install.png)

The window stays available afterwards: it is where to change agents, add a skipped mod, find the first backup or uninstall.
See [docs/volchan-herd.md](docs/volchan-herd.md).

Its **Rules by folder** section picks, by folder and machine, the browser that opens Herdr's links (Claude Code and
Plannotator pages, forwarded ports, links from the mods) and the Claude Code account an agent starts on. Browser rules
live on the machine that shows Herdr, remote folders included (a remote space's links open there); account rules live
on the machine where Claude Code runs.
Links Cmd-clicked (Ctrl-clicked) in a terminal are not covered: they open in the system browser.

## Updates

Every installed copy checks this repository every 10 minutes. When a new version is out, Herdr shows a
notification and a number on the Volchan's Herd button of the rail. Its
[Updates](docs/volchan-herd.md#updates) section shows what changed (in the setup's language) and offers **Update to
{version}**, which applies without restarting Herdr. Skipped mods stay skipped; the recommended mods new with the
version are checked and installed with the update.

Every version is signed: an update whose tag does not match the setup's signing key is refused, and so is a version
that is not newer than the installed one.

The check runs in the background, without prompts.

By hand: `python3 setup/configure.py --check`, then `--update` (Windows: `python`).

## Uninstall

In the Volchan's Herd window, in **General**, click **Uninstall**. After confirmation, it:

1. puts back the Herdr folder from before the setup (`~/.config/herdr-app.backup-before-volchan-herd`); without
   that backup, Herdr starts again from its own settings,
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
- An update never moves a block already in place: where each one sits, its order and its size stay. It only adds the blocks
  of newly installed mods, after their neighbour in the setup's layout, drops those of removed mods, and follows a
  renamed mod in place.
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
  edited or not, is left as it is and nothing is added. In the Volchan's Herd window,
  [Rules by folder](docs/volchan-herd.md#claude-code-accounts) gives each account a **Setup settings** switch, on by
  default: off takes the setup's settings out of that account. An account found later gets the settings at the
  next install or update.
- The [session bar](docs/session-bar.md) names the account a Claude Code session runs under (its organisation) when
  there are several.
- The [timesheet](docs/timesheet.md) lists them in its Agent settings, each with whether it reaches Atiméüs, and calls
  Atiméüs with the one picked.
- Claude Code runs under the default account with `CLAUDE_CONFIG_DIR` unset (on macOS, setting it to `~/.claude` is
  another login), under the others with it set. A session gets whatever its environment holds when `claude` starts: a
  shell profile's export, a tool such as direnv or mise, or the rules by folder below.

### Account by folder

Volchan's Herd's [Rules by folder](docs/volchan-herd.md#rules-by-folder) section gives folders an account: an agent started
below `~/work/acme` runs on `~/.claude-acme`, the other folders on the default account. The deepest folder wins. Rules
are kept per machine, remote machines included (they are written from the Mac or PC that runs Herdr, over its SSH
link), in `~/.local/state/herdr/claude-accounts.json`.

- They apply wherever `claude` starts: Herdr's new agent and Revive, a terminal and an editor's terminal. The section
  writes `claude-accounts.sh` (and `claude-accounts.ps1` on Windows) next to the rules, and one line at the top of
  `.zshenv`, `.bashrc` (when bash is used), the first of `.bash_profile` / `.bash_login` / `.profile`, and the
  PowerShell profiles loads it. The line ends with `# herdr claude accounts`; uninstalling removes it.
- A `CLAUDE_CONFIG_DIR` set from outside (a personal export, direnv, a command run as
  `CLAUDE_CONFIG_DIR=… claude`) wins over the rules.
- A running Claude Code session keeps its account: the shells it starts (status line, hooks, its Bash tool) don't
  follow the folder they run in.
- Another way that already picks the account by folder (direnv, mise, a hook in a shell profile, a tool such as
  claudenv, the Claude Accounts mod) is listed under **Already in place** in
  [Rules by folder](docs/volchan-herd.md#claude-code-accounts) and kept: its folders can be copied into the rules, its files
  are not touched. Account swappers (which change who is signed in to one config folder) are pointed out in amber:
  used with rules, a folder can open on the wrong account.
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
| `install.sh --like build-box.json` | Install the same optional mods as another machine, from its `setup.json` (see [Install](docs/install.md#same-mods-as-another-machine)) |
| `python3 setup/configure.py --remove a,b` | Remove these optional mods (their settings are kept, for a reinstall) |
| `python3 setup/configure.py --agents claude,codex --main claude` | Set the agents the setup works with |
| `… --claude-accounts ~/.claude,~/.claude-work` | With `--agents`: the Claude Code accounts the setup goes into (see [Several Claude Code accounts](#several-claude-code-accounts)) |
| `python3 setup/configure.py --claude-on ~/.claude-acme` | Add the setup's settings to these Claude Code accounts (Rules by folder runs it for an account given to a folder) |
| `python3 setup/configure.py --check` | Check for a newer version (JSON) |
| `python3 setup/configure.py --update` | Update, keeping the installed mods and earlier choices |
| `python3 setup/configure.py --doctor` | Show what is installed and what each mod still needs (JSON) |
| `python3 setup/configure.py --uninstall [--restart]` | Go back to the Herdr folder from before the setup |

Other options: `--lang en|fr`, `--no-font`, `--home <dir>` (default `$HERDR_APP_HOME` or `~/.config/herdr-app`).
`--all` (install) adds every optional mod this machine runs and has what it needs for, except timesheet (only on
request). An unknown option stops with a message before anything changes.

## Troubleshooting

- **The installer stops on a step for a person** (a password, a system window): it says which one, then the command
  to run again. Run by an agent or a script (output not a terminal), the same step comes as a last line starting with
  `ACTION:`.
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
