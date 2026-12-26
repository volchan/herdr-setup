# Volchan's Herd window

[Français](volchan-herd.fr.md)

The Volchan's Herd window is the home of the setup. A sidebar splits it into sections: **Overview** (what is left to do,
then what is in place), **Agents**, **Connections** (GitHub, calendars, sensors), **Browsers** (which browser opens
links, by folder), **Claude accounts** (which Claude Code account an agent starts on, by folder), **Appearance** (wallpaper and islands opacity), **Revive**, **Mods** (the optional mods and their
install), **Machines** (remote machines and their agents, read-only) and **Backup** (the way back to the Herdr folder from before the setup). It
also switches every setup mod between English and French.

## Welcome

At the first Herdr launch after a first install, the window opens once by itself, on a single 720-wide screen: the
setup's only spontaneous window. Its header says **Base installed, already active**. **Already done** lists the islands
layout, theme and font, the agents the installer found and applied (Claude Code as the main one when it is there;
**Change** opens [Agents](#agents) in the full window) and the backup of the config from before. **Mods offered for
this Mac** (this PC, this machine) shows every optional mod in two columns, each with its requirement line, or what it
brings when it needs nothing; the recommended ones are checked (File tree, Git graph, Machine stats, Claude Code
session bar, Pull requests, Automatic titles, Revive, and Today's calendar on a Mac or on a PC with classic Outlook),
those whose requirements are missing can't be. **Install N mods** starts the install and opens the full window on
[Mods](#mods), which follows it; **Later** and **Esc** just close. It is marked as seen as soon as it shows
(setup.json `welcomed`), so it never comes back, and an existing install updated to this version never sees it.

![The welcome after a first install](images/volchan-herd-welcome.png)

## Where to find it

- **Rail button**: the package icon at the bottom of the rail, labelled **Volchan's Herd**, below Containers (Revive
  sits between it and **Updates** when installed). The icon turns the accent colour, with a small mark, while
  something is left: agents not chosen yet, a setting to do (GitHub not connected, calendars, Revive incomplete…),
  or new optional mods (added by a version and not shown in [Mods](#mods) yet; an unchecked mod never counts).
  Agents and mods are read from the setup's files, so the mark shows even if the window was never opened.
- **Command palette**: **Wallpaper** opens the window straight on its [Appearance section](wallpaper.md), **Revive
  settings** on its [Revive section](#revive).
- **From Revive**: **M** or the settings button of the [Revive](revive.md) window opens it on its Revive section.
- **From Updates**: the **Open Mods** button and the "other mods of the setup are in Mods" line open it
  on its [Mods section](#mods).
- **By itself**, only at launch: once on its [welcome](#welcome) at the first launch after a first install, and when
  an install started from this window is still running after a reload (it opens on Mods, to follow the install to the
  end). Otherwise it doesn't open by itself, after an install, at launch or when a space opens on a remote machine:
  the mark on the rail button says when something is left. An install that wrote no progress for 15 minutes counts as interrupted and doesn't reopen it.

It opens as a window of 960 x 720 (smaller when the app window is) over the dimmed app, on **Overview** unless
opened for a given section. Close it with **Esc**, the **x** button, or a click on the dimmed area around it. Opened
from Revive or Updates, it takes the same size.

## Requirements

- The setup, installed with its installer (the window reads the clone of the setup repository and runs
  `setup/configure.py` with Python 3: `python3`, or `python` on Windows).
- macOS, Linux or Windows. Labels say "this Mac" on macOS, "this PC" on Windows and "this machine" on Linux.
- The GitHub row needs `gh`; the sensors row needs the Machine stats mod; the Backup section needs the backup made at
  the first install.

## Features

### Sidebar

- At the top, the name **Volchan's Herd** and the installed setup version.
- One entry per section, with its state on the right:
  - a number in an accent pill: **Overview** counts the things to do, **Mods** the new optional mods;
  - an accent dot: something to do in that section (agents to choose, GitHub or calendars to connect);
  - a state mark: green when set (agents chosen, connections done, Revive ready), amber when Revive's setup is
    incomplete or no agent was found, red when Revive's state can't be read or an install failed, the working mark
    while mods install.
- **Revive** shows while [Revive](revive.md) is installed; **Backup** while the backup from before the first install
  exists.
- While mods install, a small card at the bottom follows it from any section: **Installing…** and the mod being
  downloaded (or **Copying the mods and setting them up…**), then **N mods installed** or **Install failed**. The
  count of downloads is in the Mods footer. A click on the card leads to **Mods**.
- **Language switch** (tooltip **Language of the setup's mods**), at the bottom: pick **EN** or **FR**. Every setup
  mod redraws in that language immediately, and the choice is kept for updates. Some labels from the external mods'
  original projects exist in English only (each mod's page points them out).
- When the window is narrower than 760 px, the sidebar keeps only the icons (the names show as tooltips, the states
  as small dots), and the language switch becomes a single icon button at the bottom: its tooltip names the current
  language, a click switches to the other one.

### Header

Each section has the section's name, a one-line status under it coloured by state (for Overview: **Reading the
setup…**, **Base installed. N things to do**, **Base installed. No agent found** in amber, **Base installed. Choose
the optional mods**, **Setup done, already active** in green, or the install's state), and **x** to close.

### Overview

![Overview with one thing left to do](images/volchan-herd-overview.png)

- **TO DO**: one card per thing left, each with one button that leads to it:
  - **Choose the agents on this Mac** (or **on this PC**, **on this machine**), "N found. The setup configures the checked ones":
    **Choose** opens [Agents](#agents);
  - the connections left: **Connect GitHub**, **Choose calendars**, **Install sensors** (optional): see
    [Connections](#connections);
  - **Revive** while its setup is incomplete ("Incomplete: Codex hooks missing"): **Complete** opens
    [Revive](#revive);
  - **N new mods**, "Added by the last version. Nothing installs without a check": **See the mods** opens
    [Mods](#mods), which marks them as seen.
- Under the list: "Each line leads to its section".
- **ALREADY IN PLACE**: one line per section with nothing left to do, with a one-line summary and a chevron; a click
  opens that section. For example **Agents** "Claude Code (main), Codex", **Connections** "GitHub connected. 2
  calendars active", **Appearance** "Image, fills the window. Islands at 95%", **Revive** "Ready · 3 agents · zsh ·
  after-reboot message on", **Mods** "12 installed", **Machines** "build-box: Claude Code",
  **Backup** "Config from before the setup kept".
- When nothing is left: a green card **Everything is in place**, "Nothing left to do. Settings change at any time, in
  the sections on the left", then the same lines under **SETTINGS**.

### Agents

![The Agents section on a first install](images/volchan-herd-agents.png)

The coding agents found on this machine (Claude Code, Codex, Pi, oh-my-pi, Cursor, Gemini, Copilot, OpenCode), and
which ones the setup works with.

- **Looking for agents…** with two placeholder rows while the search runs.
- **One agent found**: "{agent} found. The setup configures it".
- **Several found**: **Agents on this Mac** (or **on this PC**, **on this machine**), "N found. The setup configures the checked
  ones". Each row has a checkbox, the agent's icon and name, and what the setup brings for it, for example
  Claude Code: "Session bar, pages open here, Revive"; Codex: "Revive. Pages: link to click".
  - With two or more checked, a line under the list: **For single-agent tasks:** and a list of the checked agents.
    The main agent is the one used for actions that take only one, like resolving a mod conflict in
    [Updates](mod-updates.md).
  - **Apply** shows only when the choice differs from the one applied. When nothing is checked, it is disabled, with
    the tooltip **Check at least one agent**. After **Change** with nothing changed, **Cancel** goes back.
- **Claude Code's line**: under Claude Code's row, one line on its accounts here and one button; accounts, rules and
  the setup's settings per account live in [Claude accounts](#claude-accounts).
  - "2 Claude Code accounts · Acme by default, 2 folder rules" (or "1 account: Acme"), **Manage** opens Claude
    accounts.
  - Several accounts and no rule: "Every agent starts on Acme", **Give a folder an account** opens Claude accounts
    on a new rule.
  - Another tool picks the account by folder: "direnv already picks the account in 2 folders", **Manage**.
  - A rule on an account not signed in: amber, "1 rule points to an account not signed in", **Sign in**.
- **Show other agents** / **Hide agents not installed** toggles the list of agents the setup knows but that are not
  installed here (dimmed, **Not installed**), plus how many other agents Herdr knows without setup settings.
- **No agent**: an amber card **No coding agent on this Mac**: Herdr works without one, but Revive and resolving
  mod conflicts need one. **Check again** searches again once an agent is installed.
- **After applying**: a check mark, "{agent} set up" or "N agents set up", the list (the main one marked
  "(main)") and **Applied, already active**. **Change** reopens the choice. Under it, one line per agent the setup
  cannot fully support, for example "Codex: no session bar; pages don't open by themselves, the link stays
  clickable". Claude Code's line follows when Claude Code is among them.
- If applying fails: **Agents not applied:** followed by the error.

The agents already chosen and still installed are checked; if none, every installed one is.

### Connections

One card per connection the installed mods need, with an icon, a title, a short text and one button. A done one shows
a green check instead. A card added by a newly installed mod carries a **new** chip; optional ones carry **Optional**.
With none of these mods installed: "GitHub, calendars and sensors show here once their mods are installed".

| Card | Shown when | Button | Done state |
|------|------------|--------|------------|
| **Connect GitHub** | `gh` is installed and Pull requests or GitHub project is installed, but `gh` is not signed in | **Connect**: closes the window and opens a terminal at the bottom running `gh auth login` | **GitHub connected** |
| **Choose calendars** | Today's calendar is installed | **Choose**: opens the calendar settings window | **N calendars active**, button **Change** |
| **Install sensors** (optional) | Machine stats is installed and the temperature/fan tools are missing (`macmon` and iSMC on macOS, `sensors` on Linux, LibreHardwareMonitor on Windows) | **Install**: asks for the administrator password | If declined in Machine stats: **Sensors not installed**, a quiet line |

### Browsers

![The Browsers section: default browser, rules by folder and a missing browser](images/volchan-herd-browsers.png)

Which browser opens the links Herdr opens: pages of Claude Code and Plannotator, forwarded ports, links from the mods
(calendar, git graph, file tree). Each machine that runs Herdr keeps its own list (`~/.local/state/herdr/browsers.json`,
outside the setup's folder), so the section only shows this Mac's (or this PC's). Links clicked in a terminal are out of
reach: Herdr opens them in the system browser.

- **Default browser**: **System browser** (the system's choice, named on the right) or one of the browsers found on this
  machine, with each of its profiles (Chromium family: Chrome, Helium, Brave, Edge, Vivaldi…; Firefox). Browsers are
  looked for the first time the section shows, then kept; **Look again** after installing one. Each shows its own icon,
  or its initial when it has none.
- **Rules by folder**: one row per rule, with its folder, the machine the folder is on, the links it covers
  (**All links**, **Claude links**, **Plannotator**, **Forwarded ports**) and its browser and profile; the pencil edits
  it, the bin removes it after a click on **Remove**. Subfolders are included; the deepest folder wins (at the same
  depth, a given kind of link before **All links**), then the default browser, then the system browser.
- **The folder of a link**: the folder of the program that opens it (Claude Code, Plannotator), else the active space's
  folder (forwarded ports, mods). A link opened on a remote machine carries that machine's folder: a rule for it
  names the machine.
- **Missing browser**: when a rule's browser is no longer installed, its row is struck through and a red card says
  "{browser} is no longer installed on this Mac", with **Choose another**; meanwhile its links follow the next rule. The
  header shows "1 rule points to a missing browser" and the sidebar entry a dot.
- **Add a rule**:

  ![Adding a rule from a space's menu](images/volchan-herd-browsers-add.png)

  - **Folder**: typed (`~` is the home folder of the machine chosen below) or picked with **Browse…**, the folder
    explorer of [Add a rule](#claude-accounts), on that machine (remote ones too); **Subfolders included** under it.
  - **Machine the folder is on**: this Mac or one of Herdr's remote machines.
  - **Links**: **All links**, **Claude links**, **Plannotator** or **Forwarded ports**.
  - **Browser**: a list of the browsers found, each profile on its own line, **System browser** first.
  - A line under it compares with the other rules: "Deeper than ~/code (Claude links, Helium): it wins for this
    folder", "~/code/app stays deeper: its links keep Chrome", or "Replaces the rule already set on this folder for
    these links".
  - **Add the rule** (or **Save** when editing) writes the list; **Cancel** leaves it as it was.
- **From a space**: **Browser…** in the [space menu](islands.md#right-click-menus) opens this section with a new
  rule filled in from the space's folder and machine.
- **Try a folder**: a folder, a machine and a kind of link give the browser that would open it and why ("Rule
  ~/code/acme-shop (Claude links)", "No rule: this Mac's default browser").

### Claude accounts

![The Claude accounts page: accounts with their setup settings, folder rules](images/volchan-herd-claude-accounts.png)

Which Claude Code account an agent starts on, by folder (see
[Account by folder](../README.md#account-by-folder)). Each machine keeps its own accounts and rules: a bar at the top
switches between this Mac (or this PC) and Herdr's remote machines (macOS and Linux; a machine without `sh` says so).
Rules apply when an agent starts: running agents keep their account. The section, its Overview line and each machine
in the bar show only where Claude Code is installed or a rules file exists (or for the machine of a space whose menu
opened it).

- **Accounts on {machine}**: one row per Claude Code config folder, with its organisation, its folder, **Default** on
  the one that starts every agent no rule covers, **Make default** on the others, and **Signed in** or **Sign in** (a
  terminal opens Claude Code's sign-in; on a remote machine it opens in a space on that machine, so one must be open).
  **Sign in to another account** asks for a name, creates `~/.claude-<name>` and opens the sign-in. **Look again**
  reads the accounts again.
  - **Setup settings** (this Mac, when Claude Code is among the agents): a switch per account, on by default, puts the
    setup's Claude Code settings in it or takes them out (configure.py `--claude-accounts`; setup.json
    `claude_accounts_off` keeps the ones left out, and an account found later gets them). An account a rule uses keeps
    them: its switch is locked, with the tooltip "Used by the rule ~/code/acme".
- **Already in place**: when something else already picks the account on that machine, one row per tool found, with
  the files it was found in: direnv or mise ("direnv already picks the account in 2 folders"), a hook in a shell
  profile, a tool such as claudenv, the Claude Accounts mod, aliases that pick an account by command, an account
  swapper (cswap, caam…: amber, it changes who is signed in to one config folder for every folder) or a
  `CLAUDE_CONFIG_DIR` exported for every shell (amber, it wins over the rules in terminals). They keep working. A tool
  that acts only in a terminal shell gets an amber line: agents Herdr starts itself (new agent, Revive) skip the shell
  and start on the default account in those folders. **Copy its N folders into the rules** adds its folders as rules
  (its files stay); the button goes once they are all in.

  ![Claude accounts: direnv already picks the account](images/volchan-herd-claude-accounts-in-place.png)

- **Folder rules**: one row per rule, with its folder and its account (the pencil edits it, the bin removes it).
  Subfolders are included; the deepest folder wins, then the machine's default account. With none: "No rule: every
  agent starts on the default account". A rule whose account is not signed in turns amber: "{account} is not signed in
  on {machine}. Agents started in {folder} will ask to sign in first", and the sidebar entry gets a dot.
- **Add a rule**:

  ![Adding a folder rule from a space's menu](images/volchan-herd-claude-accounts-add.png)

  - **Folder** (typed, `~` is the home of the machine below, or picked with **Browse…**), **Machine the folder
    is on** and **Account** (the accounts of that machine, or a new one).
  - **Browse…** unfolds a folder explorer under the field, on the machine chosen below (this Mac or a remote machine,
    Windows included): the path in clickable steps (`build-box › ~ › code`), the folders of the spaces open on that
    machine as shortcuts, then the subfolders (a click enters one, `..` goes up; **Show hidden** adds the hidden ones).
    It starts at the folder already typed, else the home. **Use ~/code/infra** fills the field and folds it, **Close**
    folds it. Keyboard: ↑/↓ select a folder, Enter enters it, Backspace goes up, Esc folds the explorer. A machine
    that can't be reached says so in the explorer, and the field stays free to type.

    ![The folder explorer of a rule on a remote machine](images/volchan-herd-claude-accounts-browse.png)

  - A line compares with the rules in place: "Today agents here start on Personal, from the rule ~/work", "No rule
    above this folder…" or "A rule already covers this folder: saving replaces it". A folder that doesn't exist on
    that machine is refused.
  - **Add the rule** (or **Save**) writes the rules and the shell files (see the README), and gives an account that
    lacks them the setup's settings (`--claude-on`; on a remote machine without the setup, a line says so).
- **From a space**: **Claude account…** in the [space menu](islands.md#right-click-menus) opens this page on the rule
  of the space's folder, or a new one filled in from it.
- **Other ways found**: a line names another way that also sets an account (direnv, mise, a hook, a tool), an alias
  that picks an account by command, an account swapper, or a `CLAUDE_CONFIG_DIR` exported for every shell.
- **Try a folder**: a folder gives the account an agent started there would use, and why ("From the rule ~/work/acme",
  "This Mac's default account").

### Appearance

The wallpaper and the islands opacity: see [Wallpaper](wallpaper.md).

### Revive

The settings of [Revive](revive.md), opened from its sidebar entry, the **Revive settings** palette entry, or **M**
in the Revive window. **Esc** closes the window (in a text field, **Esc** first leaves the field). The header says
**Ready, already active** or **Incomplete**, with Revive's version. Without Revive installed (opened from the palette),
the section holds one quiet line, **Revive isn't installed**, with **See the mods**, which opens [Mods](#mods).

![The Revive section](images/volchan-herd-revive.png)

- **AGENTS AND SHELL**: each agent Revive found, with **Hooks in place**, **Extension in place** or **Plugin in place**
  (in amber when missing), the shells with **Startup block in place**, and "A session is remembered from its first
  message". While something is missing, the card is highlighted and **Install** sets it up ("Sets up what is missing,
  no Herdr restart"); the result shows under it.
- **AFTER A REBOOT**: **Send a message after a reboot** (a switch) and its text: the first message of the sessions
  resumed after the machine reboots (Claude Code, Codex, Cursor, Antigravity CLI).
- **BEFORE A REBOOT**: the text typed into every running agent by **Warn the agents**, sent from the Revive window.
- Texts are saved as they are typed; **Reset to default** appears once a text differs from Revive's. A text that can't
  be saved shows **Message not saved** and is tried again at the next keystroke.
- Closing the window (**Esc**, **x** or a click on the dimmed area) first saves a text still being typed;
  if that save fails, the window stays open on this section with **Message not saved**. Going to another section
  doesn't stop a save under way.

### Mods

![The Mods section: installed mods as rows, then the available ones](images/volchan-herd-optional-mods.png)

![The Installed card: GitHub mods to connect first, a removal asked in its row](images/volchan-herd-mod-settings.png)

- **Reading installed mods…** until the check answers. Under the title, the state: "12 installed, 2 to set" while
  something needs doing.
- **INSTALLED**: one row per installed mod, the ones with something to do first. Each row has its icon, its name
  (hovering it shows its ID and where it comes from) and a state line from the mod ("This machine: 11 of 12 metrics
  on · reading every 2 s", "GitHub connected", or its description). A to-do line is in the accent colour and comes
  with its action: **Connect** (GitHub not connected), **Allow access** (access to Calendar refused) or **Settings**.
  - **Settings**, for the mods that have their own window (**Machine stats**, **Today's calendar**, **Atiméüs
    timesheet**): it opens that window directly, even when the layout hides the mod's block; its header has a
    **Volchan's Herd** link that comes back here. **Revive**'s opens the Revive section.
  - **Remove**, on every installed mod: confirmed in the row ("Remove Git graph?", "Its settings and data are kept:
    installing it again brings them back") with **Cancel** and **Remove**. The removal takes the mod's folder, files and
    layout block out after a dated backup; its data and settings stay, so a reinstall finds them. While it runs, the
    row says so and the footer reads "Removing Git graph…"; then "Git graph removed". If it fails, a card says "The mod
    is still installed". Remove is greyed out on the publishing machine (the setup's mods live in that folder).
- **AVAILABLE**: one row per optional mod not yet installed, limited to mods that run on this system. Each row has:
  - an **Install** checkbox (unchecked to begin with: nothing installs without a check), its name, a **new** chip for a
    mod added by a version and not shown before, and what it brings. Hovering the name shows its ID and where it comes
    from: "{id} · downloaded from {repo}, with the setup's changes" for external mods, "{id} · a mod of the setup"
    otherwise;
  - its requirement line, computed on this machine (never from the catalogue's text) and naming it: what was found
    ("gh found, signed in to GitHub", "devpod found", **Nothing to install**), what is set after the install
    ("gh found, not signed in: to connect after the install"; Today's calendar: "macOS Calendar · macOS will ask for
    access", "Classic Outlook, found on this PC", or "To set afterwards: an iCal address…"), or what is missing, dimmed
    ("devpod absent from this Mac", "Neither gh nor az on this machine"). A missing tool adds this system's install
    command with **Copy** (`brew install gh`, `winget install GitHub.cli`), or **How to install {tool}** on Linux, and
    **Check again**. Never in red.
- Under the list: "Each mod can be removed later; its settings are kept". Unchecked mods stay in the list and count
  nowhere: a mod can be installed at any time. Showing the list marks the new ones as seen (`configure.py --later`), so
  the rail and the sidebar stop counting them; their **new** chip stays until the window closes.
- When a prerequisite is missing, the checkbox is greyed out (tooltip: the requirement line). While an install or a
  removal runs, every checkbox is locked (tooltip **An install is running**).
- **Every optional mod is installed** when nothing is left.
- Footer, while at least one mod is checked: "N checked" and **Install N mods**.

#### Install progress

Clicking **Install N mods** puts an **INSTALLING** list at the top of the section, one row per mod, in the order they
are handled: mods that come with the setup first, then each download, then the copy. Nothing restarts; each mod is
active as soon as it is installed, and the other sections stay open meanwhile (the sidebar card follows the install).
The checkboxes come back once the install ends.

![Installing three mods](images/volchan-herd-install.png)

- Row states: **Queued**, **Waiting for the download**, **Downloading from {repo}…**, **Downloaded, waiting for the
  install**, **Comes with the setup, ready**, **Installing {mod}…**, then **Downloaded from {repo}, setup changes
  applied. Already active** or **Setup mod, installed. Already active**.
- The footer says what is happening: **Preparing…**, **Preparing the base mods…**, **Download 2 of
  3: {name}…**, **Copying the mods and setting them up…**.
- When everything is done, the footer reads **Every chosen mod is installed and already active**. The
  list clears when another section is opened; the new mods' settings show in Overview (and in their own section).
- After an install that added [Today's calendar](calendar-day.md), one window may follow, once: with nothing to show
  (no source on Linux or a PC without classic Outlook, or macOS access refused), Volchan's Herd closes and the
  calendar's settings open (see its first run). On a Mac the footer says **macOS asks for access to Calendar** while
  macOS's question is up. Every other mod's settings stay rows in Overview.
- A failed mod shows **Failed, nothing was applied** with a **Retry** button, and a card that explains:
  - a download that failed: "{mod} wasn't downloaded. {repo} didn't answer. Nothing was applied for this mod, the N
    others are installed.";
  - another error: "{mod} wasn't installed", the error, and "Nothing was applied for this mod."
- An install with no progress for 15 minutes (machine asleep, process stopped) is shown as
  **Install interrupted (machine asleep or process stopped). Nothing is lost: start the install again.**

Agents checked but not yet applied are saved together with the mods.

### Machines

Herdr's remote machines (added with **Add a machine**), read-only: nothing to choose, and nothing opens when a space
starts on one. One row per machine: its name and the coding agents installed there, "Claude Code, Codex found" (or
**No coding agent found**). The section asks each machine again when it opens; the last list known shows meanwhile,
and a machine that doesn't answer keeps it with an amber **Not answering: last known list**. With none: **No remote
machine**. A line recalls that agents are found when a space opens on the machine.

### Backup

Shown when the backup made before the first install exists (`~/.config/herdr-app.backup-before-volchan-herd`).

- The backup path, "Herdr config from before the setup, copied before any change, never deleted", and **Open
  folder** (opens it in Finder, Explorer or the file manager).
- **Uninstall the setup** (red) opens a confirmation card, **Go back to the config from before the setup?**: the
  old folder is put back, then Herdr restarts; the current one is kept next to it in
  `herdr-app.removed-<date>` (nothing is deleted); the setup's Claude Code additions are removed (on Windows, also the
  core guard's tasks, see the README's installer section). Choose **Cancel** or **Uninstall and restart**
  (**Uninstalling…** while it runs). An error shows in red next to the button. The button is disabled while an
  install runs.

![The Backup section with the uninstall confirmation](images/volchan-herd-uninstall.png)

### Footer

The **Esc to close** hint, at the same height in every section. Only Mods adds to it: **Install N mods** with the
count of choices, then the install's step, then **Every chosen mod is installed and already active**. The other
actions sit in the sections themselves (each Overview card's button).

## Settings

Everything is set from the window itself. The language and the choices are stored in `~/.config/herdr-app/setup.json`
(`lang`, `agents`, `main_agent`, which a first install fills with the agents found, Claude Code as the main one;
`welcomed`, set once the welcome has shown, and by every update so an existing install never sees it; `known` and
`later` list the mods already shown). A removed mod's `config.json` waits in `data/removed-mods/` until it is
installed again. The same choices are available from the command line: see the
[README](../README.md#command-line).

## Troubleshooting

- **The sections stay empty / "Reading the setup…" does not go away**: the window needs the clone of the setup
  repository (the folder the setup was installed from) and Python 3. If the clone was moved or deleted, a red card
  **The setup folder can't be found** replaces that line in Mods and shows in Backup ("Expected in {path}. Without it,
  updates are no longer checked. To put it back:", the `git clone https://github.com/volchan/volchan-herd.git "<path>"`
  command with **Copy**, from the clone's address setup.json keeps as `repo` since this version), Overview gets a **Put the setup folder back** row leading there, and the rail button its
  mark; **Uninstall** is hidden meanwhile (it runs from the clone). Run the command, then reopen the window.
- **"Base installed. No agent found"**: no supported coding agent is on the `PATH`. Install one, then click
  **Check again** in Agents.
- **An install shows "Install interrupted"**: the machine went to sleep or the process was stopped. Nothing was
  applied for the unfinished mods; choose them again and click **Install N mods**.
- **"{mod} wasn't downloaded"**: the mod's original repository did not answer (network, GitHub). Click **Retry** in a
  moment. Git's own message is under **Technical detail** on the card.
- **An error card says "Revive couldn't…"**: Revive's script failed. The card says what wasn't done; its raw error is
  under **Technical detail**.
- **No Backup section**: the backup from before the first install is missing, so there is nothing to go back to from
  this window.

<!-- IMAGES:
volchan-herd-claude-accounts.png: the Claude accounts page on this Mac: Acme (~/.claude, Default, Signed in, Setup settings on), Personal (~/.claude-personal, Signed in, Setup settings locked on by its rules, Make default); rules ~/code/docs-site and ~/code/infra → Personal; Try a folder at the bottom.
volchan-herd-claude-accounts-add.png: a new rule as the space menu's Claude account… fills it: folder ~/code/docs-site/blog on this Mac, hint naming the rule it overrides (~/code/docs-site → Personal), account picker closed, two folder rules below.
volchan-herd-claude-accounts-in-place.png: Claude accounts on this Mac with direnv found and no rule: the accounts (Setup settings on), the Already in place card (direnv already picks the account in 2 folders, the two .envrc files, the amber shell-only line, Copy its 2 folders into the rules), Folder rules empty below.
volchan-herd-welcome.png: the 720-wide welcome right after a first install, English, dark theme: header "Volchan's Herd", "Base installed, already active", FR/EN switch; ALREADY DONE: islands layout, theme and font; Agents Claude Code with Change; the backup path. MODS OFFERED FOR THIS MAC: 12 picks in two columns, the 8 recommended checked first, each with its requirement line or benefit; the hint; footer Esc, Later, Install 8 mods.
volchan-herd-overview.png: the whole window on Overview with one thing to do ("1 new mod", Git graph added by a version and not shown yet; Mods with a count of 1) and ALREADY IN PLACE: Agents, Connections, Browsers, Claude accounts, Appearance, Revive, Machines. Footer with the Esc hint only.
volchan-herd-agents.png: the Agents section on a first install: Claude Code and OpenCode found, both checked; under Claude Code "2 Claude Code accounts · Acme by default, 2 folder rules" with Manage; "For single-agent tasks:" Claude Code; Show other agents and Apply.
volchan-herd-optional-mods.png: the Mods section: INSTALLED as rows (icon, name, state line; Settings on Machine stats and Revive; Remove on each), then AVAILABLE as checkbox rows: Git graph, DevPod controls with "devpod absent from this Mac" dimmed, checkbox greyed out, "brew install devpod" with Copy and Check again, Today's calendar checked with the "new" chip; the hint "Each mod can be removed later; its settings are kept"; footer with the Esc hint, "1 checked" and "Install 1 mod".
volchan-herd-mod-settings.png: the top of the Mods section, "12 installed, 2 to set": Pull requests and GitHub project first, "GitHub not connected" in the accent colour with Connect; Git graph's removal asked in its row ("Remove Git graph?", "Its settings and data are kept: installing it again brings them back", Cancel, Remove); Machine stats with Settings.
volchan-herd-install.png: the Mods section during an install of 3 mods (File tree, Git graph, Today's calendar): INSTALLING with "Comes with the setup, ready", "Downloading from github.com/acme/…" (File tree), "Waiting for the download" (Git graph); the sidebar's amber card "Installing…" with "File tree"; footer with the Esc hint and "Download 1 of 2: File tree…".
volchan-herd-uninstall.png: the Backup section (no version row) with the path ~/.config/herdr-app.backup-before-volchan-herd, "Open folder", and the red confirmation card "Go back to the config from before the setup?" with Cancel and "Uninstall and restart".
volchan-herd-revive.png: the Revive section: "Ready, already active", v0.20.0; AGENTS AND SHELL (Claude Code, Codex, OpenCode, zsh, all in place); AFTER A REBOOT (switch on, text); BEFORE A REBOOT (text, "Sent from the Revive window: Warn the agents"); footer with the Esc hint only.
-->
