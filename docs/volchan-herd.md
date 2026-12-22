# Volchan's Herd window

[Français](volchan-herd.fr.md)

The Volchan's Herd window is the home of the setup. It shows what is left to set up (coding agents, GitHub
sign-in, calendars, sensors, remote machines) and the wallpaper, installs the optional mods skipped earlier, switches every setup
mod between English and French, and offers the way back to the Herdr folder from before the setup.

![The Volchan's Herd window after a first install](images/volchan-herd-welcome.png)

## Where to find it

- **Rail button**: the package icon at the bottom of the rail, labelled **Volchan's Herd** (between Docker and
  **Updates**). The icon turns the accent colour, with a small dot, when something still needs attention (no
  agent chosen yet, GitHub not connected, and so on).
- **Automatically**:
  - right after a first install;
  - at launch, when an install started from this window was interrupted by a reload, so it can be followed to the end;
  - as a smaller **remote machine dialog** the first time a space opens on a remote machine the setup has not
    seen yet (see [Remote machine dialog](#remote-machine-dialog)).
- **From Updates**: the **Setup catalogue** row, the **Open the catalogue** button and the "other setup mods are
  in the catalogue" line open this window.

It opens as a movable window over the dimmed app. Drag it by its header. Close it with **Esc**, the **x** button,
**Later**, or a click on the dimmed area around it.

## Requirements

- The setup, installed with its installer (the window reads the clone of the setup repository and runs
  `setup/configure.py` with Python 3: `python3`, or `python` on Windows).
- macOS, Linux or Windows. Labels say "this Mac" on macOS and "this computer" elsewhere.
- The GitHub row needs `gh`; the sensors row needs the Machine stats mod; Uninstall needs the backup made at the
  first install.

## Features

### Header

- An icon, the name **Volchan's Herd** and a one-line status under it, coloured by state:
  - **Reading the setup…** while it loads;
  - **Installing N mods**, then **N mods installed**;
  - **Installing {mod} failed, nothing was applied** (red);
  - **Base installed. No agent found** (amber);
  - **Base installed. N settings to do**;
  - **Base installed. Choose the optional mods**;
  - **Setup done, already active** (green) when nothing is left.
- The installed setup version, on the right.
- **Language switch** (tooltip **Language of the setup's mods**): pick **EN** or **FR**. Every setup mod redraws in
  that language immediately, and the choice is kept for updates. Some labels from the external mods' original
  projects exist in English only (each mod's page points them out).
- **x** to close.

### To set up

#### Agents

The first card lists the coding agents found on this machine (Claude Code, Codex, Pi, oh-my-pi, Cursor, Gemini,
Copilot, OpenCode) and sets which ones the setup works with.

- **Looking for agents…** with two placeholder rows while the search runs.
- **One agent found**: "{agent} found. The setup configures it" and a **Use {agent}** button.
- **Several found**: **Agents on this Mac** (or **on this computer**), "N found. The setup configures the checked
  ones". Each row has a checkbox, the agent's icon and name, and what the setup brings for it, for example
  Claude Code: "Session bar, pages open here, Revive"; Codex: "Revive. Pages: link to click".
  - With two or more checked, each checked row gets a **Main** radio button. The main agent is the one used for
    actions that take only one, like resolving a mod conflict in [Updates](mod-updates.md).
  - **Use these N agents** applies the choice. When nothing is checked, it is disabled, with the tooltip **Check at
    least one agent**.
- **Show other agents** / **Hide agents not installed** toggles the list of agents the setup knows but that are not
  installed here (dimmed, **Not installed**), plus how many other agents Herdr knows without setup settings.
- **No agent**: an amber card **No coding agent on this Mac**: Herdr works without one, but Revive and resolving
  mod conflicts need one. **Check again** searches again once an agent is installed.
- **After applying**: a check mark, "{agent} set up" or "N agents set up", the list (the main one marked
  "(main)") and **Applied, already active**. **Change** reopens the choice. Under it, one line per agent the setup
  cannot fully support, for example "Codex: no session bar; pages don't open by themselves, the link stays
  clickable".
- If applying fails: **Agents not applied:** followed by the error.

The first time, the agents already chosen and still installed are checked; otherwise every installed agent is.

#### Rows to set up

Each row is a card with an icon, a title, a short text and one button. A done row shows a green check instead
(the Wallpaper row shows a small preview).
A row added by a newly installed mod carries a **new** chip; optional rows carry **Optional**.

| Row | Shown when | Button | Done state |
|-----|------------|--------|------------|
| **Connect GitHub** | `gh` is installed and Pull requests or GitHub project is installed, but `gh` is not signed in | **Connect**: closes the window and opens a terminal at the bottom running `gh auth login` | **GitHub connected** |
| **Choose calendars** | Today's calendar is installed | **Choose**: opens the calendar settings window | **N calendars active**, button **Change** |
| **Install sensors** (optional) | Machine stats is installed and the temperature/fan tools are missing (`macmon` and iSMC on macOS, `sensors` on Linux, LibreHardwareMonitor on Windows) | **Install**: asks for the administrator password | If declined in Machine stats: **Sensors not installed**, a quiet line with no button |
| **Choose the agents on {machine}** | The agent choice for a remote machine was put off | **Choose**: opens the remote machine dialog | |
| **Wallpaper** | Always, last | **Change**: opens the [Wallpaper window](background-settings.md) in place of this one | Always settled: a small preview of the wallpaper (the theme colour when there is none) and **Image, fills the window**, **Image, fits in the window** or **Theme colour** |

![The Wallpaper row at the end of the To set up list](images/volchan-herd-wallpaper.png)

### Remote machines

Shown once at least one remote machine has a recorded choice. One row per machine: the machine name, then
"{agents}. Choice recorded" or **No agent. The space works without one**, and a **Change** (or **Check again**)
button that opens the remote machine dialog.

### Optional mods

![Optional mods, one with a missing prerequisite](images/volchan-herd-optional-mods.png)

- **Reading installed mods…** until the check answers.
- The mods already installed, as small pills (newly installed ones have a green border).
- A grid of cards, one per optional mod not yet installed, limited to mods that run on this system. Each card has:
  - an icon, name, ID and two-line description;
  - where it comes from: **Downloaded from {repo}, setup changes applied** for external mods, or **Setup mod**;
  - its prerequisites: "{tool} found" in green, "{tool} not found" in red, or **No prerequisite**;
  - a three-way choice **Install** / **Later** / **Never**.
- **Later** and **Never** are recorded immediately. **Install** waits for the footer button.
- When a prerequisite is missing, **Install** is greyed out (tooltip "{tool} not found on this computer") and the
  card starts on **Later**. While an install runs, every choice is locked (tooltip **An install is running**).
- **Every optional mod is installed** when nothing is left. A footnote points out that mods on **Later** and **Never**
  stay in the list: a mod can be installed at any time.

### Install progress

Clicking **Install N mods** replaces the window's body with one row per mod, in the order they are handled: mods
that come with the setup first, then each download, then the copy. Nothing restarts; each mod is active as soon as
it is installed.

![Installing three mods](images/volchan-herd-install.png)

- Row states: **Queued**, **Waiting for the download**, **Downloading from {repo}…**, **Downloaded, waiting for the
  install**, **Comes with the setup, ready**, **Installing {mod}…**, then **Downloaded from {repo}, setup changes
  applied. Already active** or **Setup mod, installed. Already active**.
- The footer says what is happening: **Preparing…**, **Preparing the base mods…**, **Download 2 of 3: {name}…**,
  **Copying the mods and setting them up…**. The main button reads **Installing…** and is disabled.
- When everything is done: **Every chosen mod is installed and already active** and a **Next** button, which brings
  back the normal view with the new mods' rows to set up.
- A failed mod shows **Failed, nothing was applied** with a **Retry** button, and a card that explains:
  - no network: "{mod} wasn't downloaded. {repo} isn't responding: no connection. Nothing was applied for this mod,
    the N others are installed.";
  - another error: "{mod} wasn't installed", the error, and "Nothing was applied for this mod."
- An install with no progress for 15 minutes (machine asleep, process stopped) is shown as
  **Install interrupted (machine asleep or process stopped). Nothing is lost: start the install again.**

Agents checked but not yet applied are saved together with the mods.

### Previous setup backup

Shown when the backup made before the first install exists (`~/.config/herdr-app.backup-before-volchan-herd`).

- The installed version, the backup path, "Herdr config from before the setup, copied before any change, never
  deleted", and **Open folder** (opens it in Finder, Explorer or the file manager).
- **Uninstall the setup** (red) opens a confirmation card, **Go back to the config from before the setup?**: the
  old folder is put back, then Herdr restarts; the current one is kept next to it in
  `herdr-app.removed-<date>` (nothing is deleted); the setup's Claude Code additions are removed (on Windows, also the
  core guard's tasks, see the README's installer section). Choose **Cancel** or **Uninstall and restart**
  (**Uninstalling…** while it runs). An error shows in red next to the button. The button is disabled while an
  install runs.

![The Previous setup backup section with the uninstall confirmation](images/volchan-herd-uninstall.png)

### Footer

- Left: **Esc to close**.
- Right: one main button, the first of these that applies: **Installing…** (disabled), **Next**, **Install N mods** (with the
  count "N to install, N later, N never"), the action of the first open row (for example **Connect GitHub**,
  **Choose calendars**), or **Close**.
- **Later** closes the window when mods or rows are still waiting.

### Remote machine dialog

A smaller window that opens the first time a space runs on a remote machine (added with **Add a machine**) that the
setup does not know yet. It asks which agents on that machine the setup works with, once per machine per
session.

![Remote machine dialog](images/volchan-herd-remote.png)

- Header: a server icon, **First launch on {machine}** (or "Looking for agents on {machine}…") and a chip with the
  machine name (tooltip **Remote machine**).
- **The choice is only recorded: nothing is installed or changed, on that machine or here.**
- The same agents card as above, for that machine ("Agents on {machine}"). While it searches: **The space is already
  open, nothing waits for this choice**. None found: **No coding agent on {machine}**, "The space works without one.
  Once an agent is installed on this machine, Check again finds it."
- Footer: **Later** and **Use {agent}** / **Use these N agents**; with no agent: **Check again** and **Close**.
- **Later**, **Esc** or **x** without a choice puts it off: a **Choose the agents on {machine}** row then waits in the
  main window.

## Settings

Everything is set from the window itself. The language and the choices are stored in `~/.config/herdr-app/setup.json`
(`lang`, `agents`, `main_agent`, `later`, `never`). The same choices are available from the command line: see the
[README](../README.md#command-line).

## Troubleshooting

- **The sections stay empty / "Reading the setup…" does not go away**: the window needs the clone of the setup
  repository (the folder the setup was installed from) and Python 3. If the clone was moved or deleted, clone it again
  and run the installer.
- **"Base installed. No agent found"**: no supported coding agent is on the `PATH`. Install one, then click **Check again**.
- **An install shows "Install interrupted"**: the machine went to sleep or the process was stopped. Nothing was
  applied for the unfinished mods; choose them again and click **Install N mods**.
- **"{mod} wasn't downloaded"**: the mod's original repository did not answer. Check the connection, then click **Retry**.
- **No "Previous setup backup" section**: the backup from before the first install is missing, so there is nothing
  to go back to from this window.
- **Clicking the dimmed area of the remote machine dialog** closes it without recording anything: the question
  comes back next session. Use **Later** to keep it as a row instead.

<!-- IMAGES:
volchan-herd-welcome.png: the full window right after a first install, English, dark theme. Header "Base installed. 2 settings to do". Agents card with three agents found (Claude Code, Codex, Pi), Claude Code and Codex checked, Claude Code selected as Main, hint line visible. Row "Connect GitHub", then the settled "Wallpaper" row (preview of the setup's wallpaper, "Image, fills the window", Change). Optional mods below (pills, then the first cards, cut off by the window). Footer: "Later" and "Install 3 mods" with the count line.
volchan-herd-optional-mods.png: the Optional mods section only: installed mods as pills (one with the green "just installed" border), then 4 cards; one card (DevPod controls) with "devpod not found" in red and Install greyed out (no tooltip shown); one card on Never; one on Install. Footnote visible.
volchan-herd-install.png: install in progress for 3 mods (File tree, Git graph, Today's calendar): one row "Comes with the setup, ready", one "Downloading from github.com/acme/…" (File tree), one "Waiting for the download" (Git graph); footer "Download 1 of 2: File tree…" and the disabled "Installing…" button.
volchan-herd-uninstall.png: the "Previous setup backup" section with the path ~/.config/herdr-app.backup-before-volchan-herd, "Open folder", and the red confirmation card "Go back to the config from before the setup?" with Cancel and "Uninstall and restart".
volchan-herd-wallpaper.png: the full window with every row settled but one, English: "Claude Code set up", "Choose the agents on build-box" (to do), "GitHub connected", "2 calendars active", then "Wallpaper" with the preview of the setup's wallpaper, "Image, fills the window" and Change; optional mods all installed. Footer "Later" and "Choose".
volchan-herd-remote.png: the remote machine dialog for a machine named "build-box": header "First launch on build-box", machine chip, intro line, two agents found (Claude Code checked, Codex unchecked), footer "Later" and "Use Claude Code".
-->
