# Volchan's Herd window

[Français](volchan-herd.fr.md)

The Volchan's Herd window is the home of the setup. A sidebar splits it into sections: **Overview** (what is left to do,
then what is in place), **Agents**, **Connections** (GitHub, calendars, sensors), **Browsers** (which browser opens
links, by folder), **Claude accounts** (which Claude Code account an agent starts on, by folder), **Appearance** (wallpaper and islands opacity), **Revive**, **Mods** (the optional mods and their
install), **Machines** (remote machines) and **Backup** (the way back to the Herdr folder from before the setup). It
also switches every setup mod between English and French.

![The Volchan's Herd window after a first install](images/volchan-herd-welcome.png)

## Where to find it

- **Rail button**: the package icon at the bottom of the rail, labelled **Volchan's Herd**, below Containers (Revive
  sits between it and **Updates** when installed). The icon turns the accent colour, with a small mark, while
  something is left: agents not chosen yet, a setting to do (GitHub not connected, calendars, Revive incomplete…),
  or optional mods still to decide (never offered yet, or put off with **Later**; mods set to **Never** don't count).
  Agents and mods are read from the setup's files, so the mark shows even if the window was never opened.
- **Command palette**: **Wallpaper** opens the window straight on its [Appearance section](wallpaper.md), **Revive
  settings** on its [Revive section](#revive).
- **From Revive**: **M** or the settings button of the [Revive](revive.md) window opens it on its Revive section.
- **From Updates**: the **Open the catalogue** button and the "other setup mods are in the catalogue" line open it
  on its [Mods section](#mods).
- **By itself**, only:
  - at launch, when an install started from this window is still running after a reload: it opens on Mods, to follow
    the install to the end;
  - as a smaller **remote machine dialog** the first time a space opens on a remote machine the setup has not
    seen yet (see [Remote machine dialog](#remote-machine-dialog)).

  Otherwise it doesn't open by itself, after an install or at launch: the mark on the rail button says when
  something is left. An install that wrote no progress for 15 minutes counts as interrupted and doesn't reopen it.

It opens as a window of 960 x 720 (smaller when the app window is) over the dimmed app, on **Overview** unless
opened for a given section. Close it with **Esc**, the **x** button, or a click on the dimmed area around it. Opened
from Revive or Updates, it takes the same size.

## Requirements

- The setup, installed with its installer (the window reads the clone of the setup repository and runs
  `setup/configure.py` with Python 3: `python3`, or `python` on Windows).
- macOS, Linux or Windows. Labels say "this Mac" on macOS and "this computer" elsewhere.
- The GitHub row needs `gh`; the sensors row needs the Machine stats mod; the Backup section needs the backup made at
  the first install.

## Features

### Sidebar

- At the top, the name **Volchan's Herd** and the installed setup version.
- One entry per section, with its state on the right:
  - a number in an accent pill: **Overview** counts the things to do, **Mods** the optional mods to decide;
  - an accent dot: something to do in that section (agents to choose, GitHub or calendars to connect, a remote
    machine put off);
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
  - **Choose the agents on this Mac** (or **on this computer**), "N found. The setup configures the checked ones":
    **Choose** opens [Agents](#agents);
  - the connections left: **Connect GitHub**, **Choose calendars**, **Install sensors** (optional): see
    [Connections](#connections);
  - **Choose the agents on {machine}** for a remote machine put off: **Choose** opens the remote machine dialog;
  - **Revive** while its setup is incomplete ("Incomplete: Codex hooks missing"): **Complete** opens
    [Revive](#revive);
  - **N optional mods to decide**, "Install, Later or Never. Later keeps the reminder, Never takes it off":
    **See the mods** opens [Mods](#mods).
- Under the list: "Each line leads to its section".
- **ALREADY IN PLACE**: one line per section with nothing left to do, with a one-line summary and a chevron; a click
  opens that section. For example **Agents** "Claude Code (main), Codex", **Connections** "GitHub connected. 2
  calendars active", **Appearance** "Image, fills the window. Islands at 95%", **Revive** "Ready · 3 agents · zsh ·
  after-reboot message on", **Mods** "12 installed, 1 on Never", **Machines** "build-box: Claude Code",
  **Backup** "Config from before the setup kept".
- When nothing is left: a green card **Everything is in place**, "Nothing left to do. Settings change at any time, in
  the sections on the left", then the same lines under **SETTINGS**.

### Agents

![The Agents section on a first install](images/volchan-herd-agents.png)

The coding agents found on this machine (Claude Code, Codex, Pi, oh-my-pi, Cursor, Gemini, Copilot, OpenCode), and
which ones the setup works with.

- **Looking for agents…** with two placeholder rows while the search runs.
- **One agent found**: "{agent} found. The setup configures it" and a **Use {agent}** button.
- **Several found**: **Agents on this Mac** (or **on this computer**), "N found. The setup configures the checked
  ones". Each row has a checkbox, the agent's icon and name, and what the setup brings for it, for example
  Claude Code: "Session bar, pages open here, Revive"; Codex: "Revive. Pages: link to click".
  - With two or more checked, each checked row gets a **Main** radio button. The main agent is the one used for
    actions that take only one, like resolving a mod conflict in [Updates](mod-updates.md).
  - **Use these N agents** applies the choice. When nothing is checked, it is disabled, with the tooltip **Check at
    least one agent**.
- **Claude Code accounts**: with several accounts on this computer (see
  [Several Claude Code accounts](../README.md#several-claude-code-accounts)), Claude Code's row, while checked, is
  followed by "Claude Code accounts found: the setup applies to the checked ones" and one row per account: a
  checkbox, its organisation and its folder (**Not signed in** in amber when it has no login yet; the tooltip gives the
  folder). All are checked by default; the setup goes into the checked ones and is taken out of the others. After
  applying, a line under the check mark says "Claude Code: accounts {names}" (or "no account checked").
- **Pick the account by folder**: under Claude Code's row, when it is checked, with the
  [Claude accounts](#claude-accounts) rules in one step.

  ![Agents: picking the account by folder](images/volchan-herd-agents-folder-rules.png)

  - With several accounts and nothing that picks one by folder: a switch "Pick the account by folder", on by default.
    Up to three rows give a folder (typed or picked with the folder button, the explorer of
    [Add a rule](#claude-accounts)) an account; **Add a folder** adds one, the cross removes
    one; **Every other folder** gives the rest their account. **Use these N agents** (or the mods' install button)
    writes the rules, then "N folder rules" follows the accounts line after applying. Off: nothing is written.
  - Another way already picks the account by folder (direnv, mise, a hook in a shell profile, a tool such as
    claudenv): it is named ("direnv already picks the account in 2 folders") with the files it was found in, and the
    switch is off. **Keep direnv as it is** changes nothing; **Also copy its folders into Herdr** copies them into the
    rules (its files stay). A tool that acts only in a terminal shell gets an amber card: agents Herdr starts itself
    (new agent, Revive) skip the shell and start on the default account in those folders.

    ![Agents: direnv already picks the account](images/volchan-herd-agents-direnv.png)

  - The Claude Accounts mod is named the same way; **Keep the mod** stays, moving its folders into the rules is not
    offered yet.
  - An account swapper (cswap, caam…) changes who is signed in to one config folder for every folder: an amber card
    says so, and the switch starts off ("Off while cswap is in use. Can still be turned on").
  - Aliases that pick an account by command (`alias claude-work=…`) are listed; they stay. A `CLAUDE_CONFIG_DIR`
    exported for every shell is pointed out: it wins over the rules in terminals.
  - Rules already set on this machine: "N folder rules on this machine: changed on the Claude accounts page" and a
    button to that page instead of the rows.
  - With a single account: a quiet question "Another Claude account for some folders?" (**No** / **Yes**). **Yes**
    asks for a name, its config folder (`~/.claude-<name>`, editable) and the folder it is for; **Sign in to this
    account** opens Claude Code's sign-in in a terminal. Until then: "Not signed in yet: agents there will ask to sign
    in first".
- **Show other agents** / **Hide agents not installed** toggles the list of agents the setup knows but that are not
  installed here (dimmed, **Not installed**), plus how many other agents Herdr knows without setup settings.
- **No agent**: an amber card **No coding agent on this Mac**: Herdr works without one, but Revive and resolving
  mod conflicts need one. **Check again** searches again once an agent is installed.
- **After applying**: a check mark, "{agent} set up" or "N agents set up", the list (the main one marked
  "(main)") and **Applied, already active**. **Change** reopens the choice. Under it, one line per agent the setup
  cannot fully support, for example "Codex: no session bar; pages don't open by themselves, the link stays
  clickable".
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

![The Browsers section: default browser, folder exceptions and a missing browser](images/volchan-herd-browsers.png)

Which browser opens the links Herdr opens: pages of Claude Code and Plannotator, forwarded ports, links from the mods
(calendar, git graph, file tree). Each machine that runs Herdr keeps its own list (`~/.local/state/herdr/browsers.json`,
outside the setup's folder), so the section only shows this Mac's (or this PC's). Links clicked in a terminal are out of
reach: Herdr opens them in the system browser.

- **Default browser**: **System browser** (the system's choice, named on the right) or one of the browsers found on this
  machine, with each of its profiles (Chromium family: Chrome, Helium, Brave, Edge, Vivaldi…; Firefox). Browsers are
  looked for the first time the section shows, then kept; **Look again** after installing one. Each shows its own icon,
  or its initial when it has none.
- **Folder exceptions**: one row per exception, with its folder, the machine the folder is on, the links it covers
  (**All links**, **Claude links**, **Plannotator**, **Forwarded ports**) and its browser and profile; the pencil edits
  it, the bin removes it after a click on **Remove**. Subfolders are included; the deepest folder wins (at the same
  depth, a given kind of link before **All links**), then the default browser, then the system browser.
- **The folder of a link**: the folder of the program that opens it (Claude Code, Plannotator), else the active space's
  folder (forwarded ports, mods). A link opened on a remote machine carries that machine's folder: an exception for it
  names the machine.
- **Missing browser**: when an exception's browser is no longer installed, its row is struck through and a red card says
  "{browser} is no longer installed on this Mac", with **Choose another**; meanwhile its links follow the next rule. The
  header shows "1 exception points to a missing browser" and the sidebar entry a dot.
- **Add an exception**:

  ![Adding an exception from a space's menu](images/volchan-herd-browsers-add.png)

  - **Folder**: typed (`~` is the home folder of the machine chosen below) or picked with **Browse…**, the folder
    explorer of [Add a rule](#claude-accounts), on that machine (remote ones too); **Subfolders included** under it.
  - **Machine the folder is on**: this Mac or one of Herdr's remote machines.
  - **Links**: **All links**, **Claude links**, **Plannotator** or **Forwarded ports**.
  - **Browser**: a list of the browsers found, each profile on its own line, **System browser** first.
  - A line under it compares with the other exceptions: "Deeper than ~/code (Claude links, Helium): it wins for this
    folder", "~/code/app stays deeper: its links keep Chrome", or "Replaces the exception already set on this folder for
    these links".
  - **Add the exception** (or **Save** when editing) writes the list; **Cancel** leaves it as it was.
- **From a space**: **Browser…** in the [space menu](islands.md#right-click-menus) opens this section with a new
  exception filled in from the space's folder and machine.
- **Try a folder**: a folder, a machine and a kind of link give the browser that would open it and why ("Exception
  ~/code/acme-shop (Claude links)", "No exception: this Mac's default browser").

### Claude accounts

![The Claude accounts page: accounts, folder rules and a signed-out account](images/volchan-herd-claude-accounts.png)

Which Claude Code account an agent starts on, by folder (see
[Account by folder](../README.md#account-by-folder)). Each machine keeps its own accounts and rules: a bar at the top
switches between this Mac (or this PC) and Herdr's remote machines (macOS and Linux; a machine without `sh` says so).
Rules apply when an agent starts: running agents keep their account.

- **Accounts on {machine}**: one row per Claude Code config folder, with its organisation, its folder, **Default** on
  the one that starts every agent no rule covers, **Make default** on the others, and **Signed in** or **Sign in** (a
  terminal opens Claude Code's sign-in; on a remote machine it opens in a space on that machine, so one must be open).
  **Sign in to another account** asks for a name, creates `~/.claude-<name>` and opens the sign-in. **Look again**
  reads the accounts again.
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

![The Mods section, one mod with a missing prerequisite](images/volchan-herd-optional-mods.png)

![The Mod settings block with Machine stats, Today's calendar, Atiméüs timesheet and Revive](images/volchan-herd-mod-settings.png)

- **Reading installed mods…** until the check answers.
- **MOD SETTINGS**, at the top: one row per installed mod that has a settings window (**Machine stats**, **Today's
  calendar**, **Atiméüs timesheet**), with its icon, its name, a one-line summary and a chevron. The summary comes from
  the mod ("This machine: 11 of 12 metrics on · reading every 2 s", "2 sources · 2 calendars shown · work hours
  09:00–18:00", "Update at 17:15"); in the accent colour, with a dot, when something needs doing. A mod that has not
  said anything yet shows its catalogue description. A click closes this window and opens the mod's settings window.
  The window opens from the mod's island: when the layout hides it, the row is dimmed and says to show it first.
  **Revive**, when installed, has a row too, marked **in this window**: it opens the Revive section. The block is
  hidden when no such mod is installed. Footnote: "Each line opens the mod's own settings window; this one closes".
- **INSTALLED**: the mods already installed, as small pills (newly installed ones have a green border).
- **TO DECIDE**: "Offered when their prerequisites are on this machine", then a grid of cards, one per optional mod
  not yet installed, limited to mods that run on this system. Each card has:
  - an icon, name, ID and two-line description;
  - where it comes from: **Downloaded from {repo}, setup changes applied** for external mods, or **Setup mod**;
  - its prerequisites: "{tool} found" in green, "{tool} not found" in red, or **No prerequisite**;
  - a three-way choice **Install** / **Later** / **Never**.
- **Later** and **Never** are recorded immediately. **Install** waits for the **Install N mods** button.
- When a prerequisite is missing, **Install** is greyed out (tooltip "{tool} not found on this computer") and the
  card starts on **Later**. While an install runs, every choice is locked (tooltip **An install is running**).
- **Every optional mod is installed** when nothing is left. A footnote points out that mods on **Later** and **Never**
  stay in the list: a mod can be installed at any time.
- Footer, while at least one mod is on **Install**: the count "N to install, N later, N never" and **Install N
  mods**.

#### Install progress

Clicking **Install N mods** puts an **INSTALLING** list at the top of the section, one row per mod, in the order they
are handled: mods that come with the setup first, then each download, then the copy. Nothing restarts; each mod is
active as soon as it is installed, and the other sections stay open meanwhile (the sidebar card follows the install).
The choices come back once the install ends.

![Installing three mods](images/volchan-herd-install.png)

- Row states: **Queued**, **Waiting for the download**, **Downloading from {repo}…**, **Downloaded, waiting for the
  install**, **Comes with the setup, ready**, **Installing {mod}…**, then **Downloaded from {repo}, setup changes
  applied. Already active** or **Setup mod, installed. Already active**.
- The footer says what is happening: **Preparing…**, **Preparing the base mods…**, **Download 2 of
  3: {name}…**, **Copying the mods and setting them up…**.
- When everything is done, the footer reads **Every chosen mod is installed and already active**. The
  list clears when another section is opened; the new mods' settings show in Overview (and in their own section).
- A failed mod shows **Failed, nothing was applied** with a **Retry** button, and a card that explains:
  - no network: "{mod} wasn't downloaded. {repo} isn't responding: no connection. Nothing was applied for this mod,
    the N others are installed.";
  - another error: "{mod} wasn't installed", the error, and "Nothing was applied for this mod."
- An install with no progress for 15 minutes (machine asleep, process stopped) is shown as
  **Install interrupted (machine asleep or process stopped). Nothing is lost: start the install again.**

Agents checked but not yet applied are saved together with the mods.

### Machines

The remote machines the setup has met. A machine put off shows first, as a **Choose the agents on {machine}** card
with **Choose**. Then one row per machine with a recorded choice: the machine name, "{agents}. Choice recorded" or
**No agent. The space works without one**, and a **Change** (or **Check again**) button that opens the remote machine
dialog. With none yet: **No remote machine**. A line recalls that a space opened on a remote machine asks for its
agents once, and that the choice is only recorded: nothing is installed there.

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

### Remote machine dialog

A smaller window (640 x 480) that opens the first time a space runs on a remote machine (added with **Add a machine**)
that the setup does not know yet. It asks which agents on that machine the setup works with, once per machine per
session.

![Remote machine dialog](images/volchan-herd-remote.png)

- Header: a server icon, **First launch on {machine}** (or "Looking for agents on {machine}…"), a chip with the
  machine name (tooltip **Remote machine**) and the language switch.
- **The choice is only recorded: nothing is installed or changed, on that machine or here.**
- The same agents card as in [Agents](#agents), for that machine ("Agents on {machine}"). While it searches: **The
  space is already open, nothing waits for this choice**. None found: **No coding agent on {machine}**, "The space
  works without one. Once an agent is installed on this machine, Check again finds it."
- Footer: **Later** and **Use {agent}** / **Use these N agents**; with no agent: **Check again** and **Close**.
- **Later**, **Esc**, **x** or a click on the dimmed area without a choice puts it off: a **Choose the agents on
  {machine}** card then waits in Overview and Machines.

## Settings

Everything is set from the window itself. The language and the choices are stored in `~/.config/herdr-app/setup.json`
(`lang`, `agents`, `main_agent`, `later`, `never`). The same choices are available from the command line: see the
[README](../README.md#command-line).

## Troubleshooting

- **The sections stay empty / "Reading the setup…" does not go away**: the window needs the clone of the setup
  repository (the folder the setup was installed from) and Python 3. If the clone was moved or deleted, clone it again
  and run the installer.
- **"Base installed. No agent found"**: no supported coding agent is on the `PATH`. Install one, then click
  **Check again** in Agents.
- **An install shows "Install interrupted"**: the machine went to sleep or the process was stopped. Nothing was
  applied for the unfinished mods; choose them again and click **Install N mods**.
- **"{mod} wasn't downloaded"**: the mod's original repository did not answer. Check the connection, then click **Retry**.
- **No Backup section**: the backup from before the first install is missing, so there is nothing to go back to from
  this window.

<!-- IMAGES:
volchan-herd-claude-accounts.png: the Claude accounts page on this Mac: Personal (~/.claude, Default, Signed in), Acme Corp (~/.claude-acme, Signed in), Globex Labs (~/.claude-globex, Sign in); rules ~/work/acme → Acme Corp, ~/work/globex → Globex Labs in amber with its card; try field on ~/work/acme/api.
volchan-herd-claude-accounts-add.png: a new rule as the space menu's Claude account… fills it: folder ~/code/docs-site/blog on this Mac, hint naming the rule it overrides (~/code/docs-site → Personal), account picker closed, two folder rules below.
volchan-herd-agents-folder-rules.png: Agents with Claude Code checked and three accounts: "Pick the account by folder" on, rows ~/work/acme → Acme Corp, ~/work/globex → Globex Labs, Every other folder → Personal.
volchan-herd-agents-direnv.png: Agents with direnv found: "direnv already picks the account in 2 folders", Keep / Also copy radios, the amber shell-only card.
volchan-herd-welcome.png: the whole window on Overview right after a first install, English, dark theme. Sidebar with counts (Overview 3, Mods 3) and accent dots (Agents, Connections), Revive with a green mark, FR/EN switch at the bottom. Header "Overview", "Base installed. 3 things to do". TO DO: "Choose the agents on this Mac", "Connect GitHub", "3 optional mods to decide"; ALREADY IN PLACE: Appearance, Revive, Machines. Footer with the Esc hint only.
volchan-herd-overview.png: the whole window on Overview with one thing to do ("Choose the agents on build-box", put off) and ALREADY IN PLACE: Agents, Connections, Appearance, Revive, Mods. Machines with an accent dot. Footer with the Esc hint only.
volchan-herd-agents.png: the Agents section on a first install: the agents found (Claude Code, OpenCode), both checked, Claude Code as Main, "Show other agents" and "Use these 2 agents".
volchan-herd-optional-mods.png: the Mods section: installed mods as pills (one with the green "just installed" border), then TO DECIDE with the intro and the cards; one card (DevPod controls) with "devpod not found" in red and Install greyed out; one card on Never; one on Install; footer with the Esc hint, the count line and "Install N mods".
volchan-herd-install.png: the Mods section during an install of 3 mods (File tree, Git graph, Today's calendar): INSTALLING with "Comes with the setup, ready", "Downloading from github.com/acme/…" (File tree), "Waiting for the download" (Git graph); the sidebar's amber card "Installing…" with "File tree"; footer with the Esc hint and "Download 1 of 2: File tree…".
volchan-herd-uninstall.png: the Backup section (no version row) with the path ~/.config/herdr-app.backup-before-volchan-herd, "Open folder", and the red confirmation card "Go back to the config from before the setup?" with Cancel and "Uninstall and restart".
volchan-herd-revive.png: the Revive section: "Ready, already active", v0.20.0; AGENTS AND SHELL (Claude Code, Codex, OpenCode, zsh, all in place); AFTER A REBOOT (switch on, text); BEFORE A REBOOT (text, "Sent from the Revive window: Warn the agents"); footer with the Esc hint only.
volchan-herd-remote.png: the remote machine dialog for a machine named "build-box": header "First launch on build-box", machine chip, intro line, two agents found (Claude Code checked, Codex unchecked), footer "Later" and "Use Claude Code".
-->
