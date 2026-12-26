# Atiméüs timesheet

[Français](timesheet.fr.md)

The Atiméüs timesheet panel shows the month's timesheet as a grid of working days, coloured by state, and says
what needs doing: late days, today, comments still missing. A click on a day opens an editor to declare time
per project, in quarter days, with comments that Claude drafts from that day's git commits. The panel talks
to Atiméüs through Claude Code and the claude.ai **Atimeus** connector: nothing is typed into the Atiméüs website.

![The timesheet panel](images/timesheet-panel.png)

## Where to find it

- **The Timesheet panel**: in the right column of the islands layout, under the calendar bar and above Pull
  requests. It grows and shrinks with the number of weeks shown. Drag it by its header to move it.
- **The day editor**: click a day square, or the to-do banner.
- **Timesheet settings**: the gear at the right of the panel's header, or **Settings** on Atiméüs timesheet in
  **Volchan's Herd › Mods** (even when the panel is hidden; the header's **Volchan's Herd** link goes back).
- **The legend**: hover over the (i) icon in the header.
- **The month picker**: click the month name in the header.

## Requirements

- **Claude Code** (`claude`), signed in, on this computer: Atiméüs is called from here.
- The claude.ai **Atimeus** connector, connected to the user's Atiméüs account: on claude.ai, open
  **Settings › Connectors**, find Atimeus and connect it. Claude Code uses the connectors of the claude.ai account it
  is signed in with; with several accounts on this computer, the one to use is picked in the settings (**Agent**).
- **Python 3** on this computer (`python3`, or `python` on Windows).
- **git** and **Claude Code** (signed in) on the machines of the spaces linked to projects, for the comments drafted
  from commits. Without them, only the suggested comments are missing.
- macOS only: the setup offers it on macOS once Claude Code is on this computer. `--all`
  leaves it out: it is installed only when asked for (`--add timesheet`).

### Installing the Atiméüs connector

The mod comes with the setup (pick it in the Volchan's Herd window). Its backend, `temps.py`, runs on this computer
straight from the mod folder: there is nothing to copy. The steps below follow `mods/timesheet/INSTALL.md`, which a
coding agent can also carry out ("install the timesheet mod following mods/timesheet/INSTALL.md").

1. **Connect the connector.** On claude.ai, open **Settings › Connectors** and connect Atimeus, with the claude.ai
   account Claude Code is signed in with on this computer.

2. **Pick the account.** Open the settings (gear in the panel's header): the **Agent** section checks the Claude
   Code accounts of this computer. With several accounts, pick the one whose organisation has the connector. The
   chosen account's row must say **Atiméüs ready**. Without a choice, the first account that reaches Atiméüs is kept.

   To check by hand, ask Claude which Atimeus tools it sees (it must list some):

   ```sh
   claude -p "List the names of the tools whose name contains atimeus. Do not call any." --model haiku
   ```

   For an account other than the default one, prefix the command with its folder:
   `CLAUDE_CONFIG_DIR=~/.claude-work claude -p "…" --model haiku`.

3. **Place the panel** (only for a layout other than islands, which already has it). Add this block to a sidebar
   column of the layout (clone a layout shipped by Herdr before editing it):

   ```json
   { "id": "timesheet", "type": "block", "content": { "mod": "timesheet" },
     "size": { "px": 340 }, "min": 340, "max": 340 }
   ```

4. **Check.** The panel says **Reading Atiméüs…**, then shows the month (one to two minutes the first time).
   `~/.local/state/herdr/atimeus-YYYY-MM.json` appears on this computer.

5. **Link projects to spaces**: open the settings (gear) and link each project to the Herdr space of its
   repository, or switch it to manual entry. See [Settings](#settings).

## Features

### Header

- **Timesheet**, then the month shown with a chevron (month picker). The month name is in the accent colour when
  it is not the current month; the year is added when it is not the current year.
- A lock when the month is locked in Atiméüs; its tooltip says **month completed**, **month validated** or **month
  closed**.
- A time indicator for the last read, next to the refresh button, with the tooltip
  "Last read from Atiméüs · auto update at 17:15".
- The **Refresh** button (a working icon while the panel reads Atiméüs), the legend (i) and the **Settings** gear.

### The to-do banner

One line under the header shows the most urgent item. Clicking it (or its chip) acts on it. In order of priority:

| Banner | Chip | Click |
|--------|------|-------|
| **Project without a space** (warning, red): "Automatic entry without a linked space: Acme Platform" | **Set up** | opens the settings |
| "3 days to catch up in November · Mon 24, Tue 25, Fri 28" (last month still open, current month shown) | **See** | shows that month |
| "2 days to catch up · Mon 14, Tue 15 · + today" (late days) | **Enter** | opens the first one |
| **Today to enter** (accent): "Click to enter the day" (after the "Ask for the current day" time) | **Enter** | opens today |
| "2 comments to add · Wed 9, Thu 10" (amber, declared days without comment) | **Complete** | opens the first one |
| **Up to date** (green): "15/23 d declared over 5 weeks" | | opens the last open day |

The banner's tooltip gives the details.

![Banner variants: late days, today to enter, comments to add, up to date](images/timesheet-banners.png)

### The grid

- One row per week, Monday to Friday, for every week that holds a day of the month (so a few days of the
  neighbouring months show too). The week label ("W51", tooltip "week of Dec 14") is on the left and the week's
  total on the right ("2.5/5", red when the week has a late day, with a green check when it is complete).
- Day squares, coloured by state (hover over the (i) icon for the legend):

  | State | Meaning |
  |-------|---------|
  | **Declared, commented** | the whole day is declared, every line has a comment |
  | **Declared, no comment** | the whole day is declared, a comment is missing |
  | **Partial** (amber) | less than a day declared; tooltip "0.5 d of 1" |
  | **Late** (red) | a past working day with nothing declared |
  | **Today** (yellow border) | today, to enter after the "Ask for the current day" time |
  | **Upcoming** | a future day |
  | **Leave** (violet) | a day declared as leave |
  | **Public holiday** (grey) | not open in Atiméüs; not clickable when empty |

- Days of a locked month are faded; days of another month are more faded.
- Tooltip on a square: "Mon 14 · late · month locked · 2 projects".
- A click opens the day editor.

### Month picker and legend

- **Month picker**: the year with previous / next arrows (no future years) and the 12 months. The month shown is
  filled, the current month has a yellow border, future months are disabled.
- **Legend**: a swatch per state plus **Month locked**, and a note with the "Ask for the current day" and
  "Automatic update" times.

![Month picker and legend card](images/timesheet-picker-legend.png)

### The day editor

- **Header**: the date ("Monday December 14"), previous / next day arrows, a state pill (**to enter**,
  **incomplete**, **declared**, **not saved**, **refreshing…**, **public holiday**, or a lock with **month
  closed**), the day's total ("0.75 / 1 d", red when over one day, tooltip "0.25 d left to enter"), and an **Esc**
  chip.
- **Week strip**: the week's five days with a colour bar for their state (today in yellow; tooltip "Changed, not
  saved yet" on edited days), and a link "Next to enter: Tue 15" to jump to the next day to fill in.
- **Project lines**, one card each:
  - a project dropdown grouped by project and activity category, with a check on the current one;
  - the quantity: **¼ ½ ¾ 1 d** (plus the existing value if Atiméüs holds another one);
  - a remove button (x);
  - a comment box, placeholder "What was done (optional)", growing up to 6 lines.
- **Suggested comment**: under a project linked to a space that had commits that day, a box with sparkles:
  - "Suggestion · 5 commits" with the text Claude wrote from the commit messages, and **Use** (empty comment) or
    **Replace** (existing comment);
  - "Suggestion used · 5 commits" when the comment is the suggestion, with **Redo** to ask for another one;
  - **Suggest a comment** / **Suggest again** asks Claude for a new one (**Writing…** meanwhile);
  - hints "No suggestion yet: it will be written from the commits." or "A comment already exists: a new suggestion
    can be written from the commits."; "no commit that day" when there is nothing to work from.
- **Prefill of an empty day**: the day's draft if one exists; otherwise one line per linked project with commits
  that day, the day split by their number of commits in quarter days, with their suggestions as comments; otherwise
  the default project for one day.
- **Add a project** (dashed button) adds a line.
- **Shortcuts**: **Full day** (one day on the default project, tooltip "Full day on Acme Platform · Development"),
  **Copy Mon 14** (the last day with work entries), **Leave** (one day of paid leave).
- **Read-only days**: in a locked month the lines show their project, "1 d" and their comment (or "No comment"), or
  "Nothing declared that day.". A public holiday says "Public holiday: nothing to declare, barring exceptions.". An
  empty open day says "Nothing declared. Start from a shortcut or add a project."
- **Footer**: the note on the left shows the current status: "0.25 d left to enter", **Full day** (green), "0.25 d too
  many" (red), "Changed, not saved yet · ⌘ Enter" (Ctrl Enter on Windows and Linux), "Choose a project for each line.", "More than one day: lower a
  quantity.", **Saving…**, **Saved**, **Nothing to change**, or "Error: …". Buttons:
  - **Delete all** (red text): removes every line; on a saved day it turns into **Confirm deletion**;
  - **Cancel** (when something changed): back to what is saved;
  - **Save** (main button): disabled until something changed and every line is valid.
- Edits are kept per day while moving between days; each day is saved separately.
- The save runs in the panel: closing the editor does not cancel it. After a save, the panel reads Atiméüs again.

Keyboard:

| Key | Action |
|-----|--------|
| Esc | closes an open dropdown, then the editor |
| ⌘ Enter (macOS), Ctrl+Enter (Windows, Linux) | save, or confirm the deletion |
| Alt + Left / Alt + Right | previous / next day |

![Day editor with two projects, suggested comments and unsaved changes](images/timesheet-editor.png)

### Reminder

After the evening automatic update, when days are left to declare and the reminder is on, Herdr shows a
notification for 15 seconds: **Time to enter**, "2 days to declare in Atiméüs".

### When the panel reads Atiméüs

- At launch, if there is no data for today, and every day at the **Automatic update** time (one try per day).
- Each computer reads Atiméüs itself and keeps its own cache in `~/.local/state/herdr/`, read again every 10
  minutes.
- On **Refresh**, and after each save.
- Before each read, the panel collects the user's commits (author = the git `user.name`) in the linked spaces, from a
  week before the start of the month. Commit messages are only sent to Claude to write comments.
- The suggested comments are written on the machine of the space linked to each project, in that space's folder, by
  its `claude` (Haiku model, no tool, no MCP server); a space on this computer uses the account picked in the
  settings. If that machine is unreachable or its `claude` is signed out, only the suggestion is missing: reading and
  saving Atiméüs never depend on it.
- Old data stays on screen while it reads.

## Settings

Open them with the gear in the header. The **Timesheet** window has three sections, **Agent**, **Schedule** and
**Projects and spaces**, with each control on the right. The line under the title says how many projects need a
space, else "Automatic update at 17:15", and "Applied, already active" for a few seconds after a change. Every change
is saved immediately; closing the window after a link change refreshes the panel. **Esc** or the × closes the window;
there is no Close button.

| Setting | What it does | Default |
|---------|--------------|---------|
| **Agent** | "Calls Atiméüs from this computer": the agent and, with several, the Claude Code account. | Claude Code, the first account that reaches Atiméüs |
| **Automatic update** | "Every day at this time, the panel reads Atiméüs again." Use − / + (15 min steps) or type 17:30, 17h30 or 1730. | 17:15 |
| **Ask for the current day** | "Before this time, today isn't counted as a day to enter." | 17:15 |
| **Reminder notification** | "After the automatic update, when days are left to enter." | on |
| **Projects and spaces** | Per project: **Automatic** or **Manual** entry, and the linked space. | Automatic, no space |

**Agent**, the Claude Code account that calls Atiméüs:

- **Agent**: the agents installed on this computer (Claude Code, OpenCode, Codex, Gemini CLI). Only Claude Code can
  be picked, since Atimeus is a claude.ai connector; the others are dimmed, with the tooltip "Atiméüs not available for
  this agent".
- One row per Claude Code account, under the agent: `~/.claude` (marked **default**), each `~/.claude-*` folder that
  has its own `.claude.json`, and each folder a shell profile or `programs.json` sets `CLAUDE_CONFIG_DIR` to. Each row
  shows the organisation, the folder and its state: **Atiméüs ready** (green), **Reconnect** (amber, with **Open
  claude.ai** on the chosen account), **No Atiméüs**, **Signed out** (red, with **Sign in**, which opens a terminal
  running `claude auth login` for that account) or **Not checked**. With several accounts, a click on a row picks it
  (radio, highlighted row). Under the list, the chosen account's problem in full, e.g. "Atiméüs connector to
  reconnect on claude.ai (Settings › Connectors)".
- Fast to open: the last answers show at once (`~/.local/state/herdr/timesheet-agent.json`), the sign-in state of
  every account follows in a fraction of a second, and only the chosen account's connector is asked (`claude mcp
  list`, up to ten seconds), skipped when Atiméüs answered within the hour (a successful read counts). The section's
  header says "checking…" or "checked 3 min ago"; the circular arrow (**Check again**) asks again. Without Claude
  Code: "Claude Code not found on this computer: install it, then check again".
- The choice is saved in `~/.config/herdr-app/mods/timesheet/config.json` as
  `"agent": { "id": "claude", "configDir": "<folder>" }` (no `configDir` for the default account). Without a choice,
  the first account that reaches Atiméüs is kept automatically.

**Projects and spaces**, one card per Atiméüs project:

- **Automatic**: the linked space's commits prefill the project's comment and split the day. **Space:** shows the
  linked space (name, machine; tooltip "machine · folder"; x to unlink), and **Link a space** / **Change** opens
  the list of Herdr spaces (with their machine, or "this Mac"). A space already linked to another project shows
  "also Acme Platform": its commits will count for both projects.
- Automatic without a space shows an amber card, **No space linked**: "Automatic entry without a space: no comment can
  be prefilled. Link a space or switch to manual entry."
- **Manual**: "Comment typed by hand: no commit read, no summary generated."
- With no project listed: "No project: refresh the panel."

![Timesheet settings: Claude Code and its accounts, the chosen one with Atiméüs ready, the schedule, a linked project and a manual one](images/timesheet-settings.png)

## Troubleshooting

- **Reading Atiméüs…** for a long time: the first read takes one to two minutes (Claude asks Atiméüs for the month
  and the list of projects). Later reads come from the cache.
- **An error in red under the grid**: the backend's message. Old data stays visible. Messages from the backend can
  be in French whatever the language of the setup. Common ones:
  - nothing printed, or the connector is refused: reconnect **Atimeus** on claude.ai (Settings › Connectors). A
    connector added twice in the organisation is refused too: keep one.
  - `claude` not found: install Claude Code on this computer, sign in, then check again in **Settings › Agent**.
- **Claude login expired** (`Connexion Claude expirée`, with a **Sign in again** chip): the chip opens a terminal
  running `claude auth login` for the account picked in the settings. Sign in, then click **Refresh**.
- **No Atiméüs for this account** (Settings › Agent): the account's organisation has no Atimeus connector. Pick the
  account of the organisation that has it, or connect Atimeus on claude.ai with that account.
- **Atiméüs connector to reconnect** (Settings › Agent): the connector needs to be connected again on claude.ai
  (**Settings › Connectors**). Then click the circular arrow (**Check again**).
- **Project without a space**: a project in Automatic mode has no linked space. Click **Set up**, then link a space
  or switch the project to **Manual**.
- **No suggestion**: the space linked to the project had no commit that day by the git `user.name`, or the space's
  folder is not a git repository. Check `git config user.name` in that repository. The space's machine may also be
  unreachable, or its `claude` signed out: **Suggest a comment** in the day editor then says why. Sign in there with
  `claude auth login` in one of its terminals.
- **The Leave shortcut does nothing**: it needs a paid-leave activity in the Atiméüs projects.
- **A day cannot be edited**: its month is completed, validated or closed in Atiméüs (lock icon).
- Files on this computer, in `~/.local/state/herdr/`: `atimeus-YYYY-MM.json` (the month's cache), `tasks.json` (the
  Atiméüs projects), `temps-drafts.json` (days prefilled but not saved yet), `temps-journal.jsonl` (every change Claude
  made), `temps-backup-<day>.json` (the day's entries before a save), `temps-propositions-projets.json` (the suggested
  comments).

<!-- IMAGES:
timesheet-panel.png: the Timesheet panel in the right column, December, green "Up to date · 19/24 d declared over 5 weeks" banner, 5 week rows with mostly "declared" squares, one leave day (violet), one public holiday (grey), today with the yellow border, week totals with green checks. Fictive data only.
timesheet-banners.png: four crops stacked: "2 days to catch up · Mon 21, Tue 22 · + today" with Enter chip (red squares visible in the grid crop), "Today to enter · Click to enter the day", "2 comments to add · Tue 15, Wed 16" (amber, Complete), "Project without a space" warning with Set up chip (text cut off).
timesheet-picker-legend.png: side by side: the month picker open (year with arrows, current month yellow border, future months disabled) and the legend card (swatches for every state, Month locked, note with 17:15 times).
timesheet-editor.png: day editor on a day prefilled with two projects split ½ + ½, each with a suggestion box ("Suggestion · 5 commits" with Redo and Use, "Suggestion used · 2 commits" with Redo), week strip with "Next to enter", shortcuts, footer "Changed, not saved yet · ⌘ Enter" with Delete all, Cancel and Save. Commit-based text is fictive.
timesheet-settings.png: Timesheet settings, 640 × 720, top of the scroll: header "Timesheet" / "1 project needs a space", Agent section (header "checked 1 min ago" + re-check icon; Agent: Claude Code; account rows: "Acme · default ~/.claude" selected with green "Atiméüs ready", "Personal ~/.claude-personal" with "Not checked"), Schedule (Automatic update 17:15, Ask for the current day 17:15 with − / +, Reminder notification switch on), Projects and spaces with "Acme storefront · Development" Automatic linked to acme-web and "Billing API · Development" Manual (the third card, Automatic without space, is below the fold). Footer Esc to close only. Fictive accounts (Acme, Personal).
-->
