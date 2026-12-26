# Changelog

## 2026.12.26.7
- The documentation says "this machine" everywhere, like the interface.

## 2026.12.26.6
- Waiting reviews open in a dialog in the middle of the app. A ghost review no longer shows after a reboot (reused process number). Unreachable machines no longer flicker in the list. "this machine" everywhere instead of "this computer".

## 2026.12.26.5
- Layout: an update (--update, --add, --remove) never moves a block already in place; it only adds new blocks and drops those of removed mods
Docs: screenshots refreshed on the current UI (Revive, timesheet, DevPod, Reviews, containers, calendar, overview, wallpaper)

## 2026.12.26.4
- Rules by folder: the tabs list every machine with Claude Code as soon as the section opens; past 4 machines, machine choices become a dropdown
Rules by folder: "Test a folder" has a title and an explanation, offers only the machines a rule names, and hides when the tab has no rule

## 2026.12.26.3
- Rules by folder: each rule shows on the machine that keeps it. A remote machine's tab shows only its Claude accounts; link browsers, remote folders included, are set in this machine's tab
Rules by folder: a rule can now pick a machine's ~/.claude account (it was taken for "By default")

## 2026.12.26.2
- One window: Volchan's Herd has 7 sections (Overview, Mods, Agents, Rules by folder, Appearance, Updates, General), Updates built in with a badge on the rail, Browsers and Claude accounts together in Rules by folder, Uninstall always in General
Overview: what is left to do, then the setup's state in 4 rows (version, agents, connections, Revive)
Several machines: install with the same selection as another machine (--like, or a button in the welcome), General says what follows the space on each remote machine
Layout: the empty "Clean up branches" column added by mistake on the right is gone

## 2026.12.26.1
- Guided first launch: the Volchan's Herd window opens once after install, agents already set, recommended mods pre-checked, one button
Reversible mods: an Install checkbox and a Remove button on every mod (its settings are kept), Later and Never are gone, Settings opens the mod's window with a way back to Volchan's Herd
Agents and Claude accounts: Agents shows only agents, accounts and folder rules live in Claude accounts, a page shown only where Claude Code is found
Fewer interruptions: no dialog when a remote space opens, no daily sensors prompt, Today's schedule behind a setting
Installer: English unless the system is in French, a final summary, removing a mod (--remove), a missing setup folder named with the command to restore it
Requirements computed on each machine (this Mac, this PC, this machine) with the install command, calendar on Outlook by default on a PC, one word per thing, an Install page in the docs
Ports: a Plannotator review avoids the port ranges Windows reserves

## 2026.12.25.2
- Claude accounts by folder: a Claude accounts page in Volchan's Herd (an account per folder, subfolders included, remote machines too, with a folder explorer), "Claude account…" in a space's menu, the choice in Agents; other tools that already pick the account are found and kept, a running Claude Code session keeps its account
Reviews: Plannotator reviews waiting on every machine, in a rail button, with a violet mark on their space; each review takes a free port and goes through the Ports mod
Branch clean-up: from a space's menu, delete merged branches, branches gone from the remote and old worktrees, safe ones checked
Code typed with JSDoc and checked by tsc, tests added for the mods' logic, dialogs scroll when their content is taller than the window

## 2026.12.25.1
- Windows: the core guard also starts the core at logon when none runs, so sessions can be resumed without opening Herdr first.

## 2026.12.24.3
- Claude Code accounts: an update keeps the accounts unchecked in Volchan's Herd, instead of giving them the setup's settings again.

## 2026.12.24.2
- Browsers: a default browser per machine and folder exceptions (subfolders included, per link kind: Claude links, Plannotator, ports), a Browsers page in Volchan's Herd with the icons of the browsers found, "Browser…" in a space's menu, BROWSER exported for gh and other tools
- Claude Code accounts: the setup goes into every account found (default folder, ~/.claude-*, shell profiles, programs.json), checked in Volchan's Herd › Agents; the session bar names the account when there are several
- Timesheet: Atiméüs called from this computer, comments written on the linked space; Agent settings with one row per account and its state, instant to open; expired Claude login shown with "Sign in again"
- Ports: Linux servers detached from their Herdr terminal (Plannotator) are forwarded

## 2026.12.24.1
- Security: publisher key checked by its public half, exact merge of the reviewed commit, older versions refused, Windows task without admin-editable code, remote HTML page served behind a token, scp copies over SFTP.
Updates: setup changes kept in renamed mods, removed files deleted, uninstall possible after a first install, Python 3.9 and Herdr 0.1.21 minimum.
Native Herdr settings dialogs (Esc or click outside to close).
Ports: only programs started in a Herdr terminal are forwarded, red chip for a port already taken.
Fixes: calendar on Intel Macs and events after midnight, filetree scrollbar, Azure CLI on Windows, French typography, git-graph in French, revive 0.20.1.
Open source: MIT licence, contributing guide, code of conduct, security policy, issue and PR templates.

## 2026.12.23.3
- Images: the whole-setup image rebuilt on fictive data, with Containers and notes that no longer cross text
- Timesheet: the settings window is tall enough when the "no space linked" card wraps to two lines

## 2026.12.23.2
- Containers: the docker mod becomes containers, detects OrbStack, Docker Desktop or Docker Engine, with the right icon, version and updates for each runtime
- Settings: a Mod settings block in Volchan's Herd › Mods opens each mod's settings; the calendar, stats and timesheet settings windows share one pattern and save at once
- Calendar: configurable work hours, the frieze follows them, "Workday over" after the end
- Terminal: right-click with Copy, Paste and Select all (Shift+drag in Claude Code)
- Filetree: open a remote file with this computer's app, HTML pages through an SSH tunnel with their styles and scripts
- Stats: only sensor tools that work on the machine are offered (architecture, VM, container), architecture shown
- Updates: the published version beside the Publisher chip

## 2026.12.23.1
- Volchan's Herd: new window with sections (Overview, Agents, Connections, Appearance, Revive, Mods, Machines), wallpaper and opacity in Appearance (light previews, opacity kept by updates), Revive settings, Revive button in the rail
- File tree: move a file by dragging it onto a folder (a folder held 1 s opens), drop onto a remote machine from Windows, "Edit with Neovim"
- Calendar: "No more meetings today" instead of "Day over", all-day events (day off) shown in the bar with their count

## 2026.12.22.10
- - Updates: the agent merge runs in the background; its output shows in a colored console, with a field to answer its questions and its summary at the end
- Updates: the window opens at once on the last known state and lists every mod
- Revive: updated to 0.20.0 (recovery board, session snapshots, reboot messages, fork into a Git worktree, new agents, Windows)
- Revive: the Other sessions frame uses the same background as the other panels
- Updates and Revive docs rewritten, with new screenshots

## 2026.12.22.9
- Revive: its engine's messages (errors, reasons, worktree status) now show in French too
- Revive: an error raised as the window opens is no longer blank
- Updates: the list shows as soon as its last known state is read

## 2026.12.22.8
- Updates: redesigned, bigger window; one page for installs, a grouped list on the publishing computer
- Updates: one merge button per mod, with the mod's context for the agent
- Updates: a merge done by the agent shows without reopening the window
- Revive: moves to its origin's version 0.20.0, still in English and French

## 2026.12.22.7
- Updates: only the computer holding the setup's signing key merges external mods; other copies get them with the setup's updates
- Updates: files changed locally, external mods included, are listed even before a new version, then merged at the update (with an agent on conflicts)

## 2026.12.22.6
- Updates: the window of the agent resolving a conflict takes 85% of the Herdr window
- Updates: the list checks again by itself each time the agent stops working

## 2026.12.22.5
- Windows: a logon task restarts the Herdr core in the desktop session when an SSH connection started it first (installed with one UAC prompt, removed on uninstall)
- Updates: "Resolve with…" opens the agent in a window over Updates, which stays open; a bar shows when the prompt is sent

## 2026.12.22.4
- Stats: the card grows with its content, processes stay visible with several disks
- Documentation: stats and Updates window screenshots re-shot, Updates window text corrected

## 2026.12.22.3
- Stats: one line per disk in the card (C:, D:…), the local IP in a chip that copies it on click

## 2026.12.22.2
- Updates: the detail pane scrolls, the origin code shows in full
- Updates: "Resolve with" opens the agent in a window over the tab, on the computer where Herdr runs
- Updates on Windows: file paths with /, the guard against paths outside the mod works

## 2026.12.22.1
- Full documentation in English and French: README with the whole install, one page per mod, screenshots and a setup overview image
- Windows and Linux: Herdr's default shortcuts (Ctrl+Shift…), Ctrl+Shift+R for Revive, Ctrl+Shift+A for automatic titles; Ctrl+Enter saves the timesheet
- Wallpaper: kept across updates, file picker on Linux, set from the Volchan's Herd window
- French texts in the session bar, spaces, file tree, Revive, automatic titles and other mods
- Revive follows its origin: its updates go through the Updates window, icons included
- A clear message when the setup repository can't be reached

## 2026.12.20.22
- Mod install: the count covers the chosen mods only (base mods come from the local cache), list sorted from the start
- Install in the terminal: one line per external mod, downloaded or already downloaded

## 2026.12.20.21
- Mod install: the list follows the actual run (mods that come with the setup first, then the downloads in their order), with a "Download 4 of 11" count

## 2026.12.20.20
- Volchan's Herd: the "Install" button also records the checked agents, the page no longer asks for the agent after the install
- Mod install: each mod shows its own state (waiting, downloading, downloaded, installing), no more status jumping from one mod to another
- Volchan's Herd: "this machine" instead of "this Mac" on Windows and Linux

## 2026.12.20.19
- Volchan's Herd: an "Uninstall the setup" button that puts back the config from before the setup, deleting nothing (the removed config is kept next to it)
- Settings windows: the veil always covers the whole Herdr window, even after a resize
- Settings windows: opened straight from the sidebar, no more dark flash
- Settings windows: the veil carries over from one window to the next, no more flash between two settings

## 2026.12.20.18
- Mod install: the install screen stays until Next is clicked, once every mod is installed

## 2026.12.20.17
- Mod install: the status no longer jumps between mods, they all progress together with the current step (download, install)

## 2026.12.20.16
- Calendar: the morning popup waits for the settings window to close instead of opening over it
- Calendar: adding the first calendar shows the day once the settings window closes

## 2026.12.20.15
- Settings windows: one at a time, backdrops no longer stack
- Calendar: Google Calendar's public address is accepted, with a clear message when the calendar isn't public

## 2026.12.20.14
- Calendar: exact steps for the iCal address of Google Calendar, Outlook.com, work Outlook on the web and iCloud
- Calendar: a pasted public Google address is flagged as such, pointing to the secret address instead
- Catalogue: the calendar description names Google Calendar, Outlook and iCloud

## 2026.12.20.13
- Updates: no more "To set up" block, the settings icon already flags it

## 2026.12.20.12
- Mod install on Windows: no more PowerShell windows opening over Herdr
- Calendar: the setup window no longer opens on its own at first launch
- Volchan's Herd: the "Setup base" section becomes "Previous setup backup"

## 2026.12.20.11
- Mod install: every chosen mod installs in one run, with a single backup
- Mod install: progress survives Herdr reloads, the Volchan's Herd window reopens to follow it
- Update: only changed files are rewritten, unchanged mods no longer reload
- Update: local edits to setup mods are kept, conflicts are resolved with an agent
- Changelog in English and French, shown in the setup's language
- Proofreading: spelling and wording fixed across every setup mod

## 2026.12.20.10
- Install: pick the language with the ↑ ↓ arrows, then Enter (Windows, macOS, Linux)
- README: one-line Windows install command that also works when PowerShell scripts are blocked

## 2026.12.20.9
- Volchan's Herd: the setup's new name, a configuration window (agents, optional mods, settings) opened from the sidebar or Updates
- Install: the base only, the rest inside Herdr; the backup of the previous config is kept for good; French or English language
- Agents: the setup detects the installed coding agents, choice of the agents used and the main one; “Resolve with” offers the chosen agent
- External mods: downloaded from their origin, with the setup's changes applied on top
- Updates: setup files changed here are kept and merged; on a conflict, nothing is changed and an agent merges
- Timesheet: the temps mod becomes timesheet, data and settings kept
- Text in French and English in every mod of the setup

## 2026.12.20.8
- Files: after a setup update, the Files tab is again the one open by default (no longer Git)

## 2026.12.20.7
- Claude Code pages: only a publish opens a page, no longer just reading an artifact

## 2026.12.20.6
- Updates: “setup changes” instead of “your changes”

## 2026.12.20.5
- Updates: no more “first” badge on the setup

## 2026.12.20.4
- Updates: the list shows at once, without flicker
- Setup: checked every 10 minutes instead of once an hour
- Mac: shows its published version like the other machines

## 2026.12.20.3
- Updates: instant list, checks in parallel (under a second), an error no longer empties the list
- Updates: catalogue of the setup's mods, with Install, Later and Never

## 2026.12.20.2
- Artifacts open only once, at their first publish, no longer at every revision

## 2026.12.20.1
- Claude Code pages (artifacts, plannotator) open on the machine that shows Herdr, whatever the remote machine
- Stats: LibreHardwareMonitor installed machine-wide by winget is now recognised

## 2026.12.19.11
- Updates: up-to-date mods open too (origin, copied version, local changes)

## 2026.12.19.10
- Updates: new two-pane window, list on the left, detail and code on the right
- Updates: no more need to restart Herdr after an update
- Setup design system (DESIGN.md) followed by every mod

## 2026.12.19.9
- Pull requests: follows the active terminal's repository, even in a single space
- Pull requests: no more old list shown under “No git repository”

## 2026.12.19.8
- Project: the block no longer closes when GitHub limits requests or an update fails; it keeps its last data or shows the error

## 2026.12.19.7
- Project: the block comes back after a restart or an update that had left it hidden

## 2026.12.19.6
- Project: when gh is no longer signed in, the block shows “GitHub signed out” with a “Sign in again” button

## 2026.12.19.5
- Calendar: very large Google calendars (several MB) are read too; past 8 MB, a message says so

## 2026.12.19.4
- Calendar: large iCal calendars (Google) no longer get stuck on “Reading the calendar”

## 2026.12.19.3
- Calendar on every OS: setup window with several sources (macOS Calendar, Google Calendar, iCal addresses, classic Outlook), calendar choice, alerts and sound
- Layout: the calendar and stats blocks of mods not installed are now removed

## 2026.12.19.2
- Signed versions: installs check the signature before updating
- auto-title: binary fingerprints pinned in the mod

## 2026.12.19.1
- Faster stats (1-5 s frequency), static state icons instead of spinners, security fixes and less polling

## 2026.12.18.9
- Drag and drop: no highlight or hover card (calendar, stats, agents) during a move.
- Calendar: the day card takes the island's full width, with a small margin.
- Layout: Pull requests at the top of the right column.

## 2026.12.18.8
- Notifications: Herdr toasts take the calendar alerts' style (tinted icon tile, title above the text, Open button, time-left bar at the bottom).
- Notifications: no more double border; toasts and calendar alerts share the same 8 px radius, which the bar follows.

## 2026.12.18.7
- Calendar: an island to the right of the top bar, as wide as the right column; current or next meeting, time left, day timeline, the full day on hover. The date leaves the top bar; the Today block leaves the column.
- Calendar: “Today's schedule” popup at the day's first use, and meeting alerts (10 min, 1 min, start, overrun) at the bottom right with their own macOS sounds.
- Calendar: the next meeting on a working day when the day is over or empty.
- Updates: the layout merge removes the containers the setup deleted.

## 2026.12.18.6
- Agents in the status bar: chips for agents that are asking, have finished or are running; the full list on hover, above the bar. The Agents block leaves the layout.
- Machine stats (CPU, RAM, disk) as mini gauges in an island to the left of the top bar, as wide as the left column; the This machine block leaves the layout.
- The Files / Changes / Git island moves by dragging it by its buttons; hand cursor on the tabs.
- Rail: the Docker icon comes back after a layout change.
- Updates: the layout merge follows the blocks the setup moves into a new column and removes the ones it deleted.

## 2026.12.18.5
- Updates keep each machine's layout (moved blocks, sizes): only the setup's settings, its new blocks and the blocks of removed mods change

## 2026.12.18.4
- Drag and drop side-column blocks by their header, from one column to another: a skeleton shows where the block lands, a ghost follows the mouse

## 2026.12.18.3
- Project: a 0.5 s pre-check shows the block as soon as a repository not seen yet has a project, before the full load

## 2026.12.18.2
- Ports: opens on the Mac the links sent by a remote machine (Claude Code artifacts)

## 2026.12.18.1
- Pull requests: one light GitHub query (3 points instead of ~300 a refresh); the panel no longer runs out of GitHub's API quota and stays empty
- Pull requests: errors in a card above the last list (amber for GitHub's rate limit, red otherwise); a check run twice is listed once (an old failed run no longer turns the CI red)
- Pull requests, Project: the refresh counter counts seconds, keeps the last success (amber after a failure), fixed width in a mono font
- Project: shows at once with “Loading…” for a repo known to have a project, instead of popping in once GitHub answers
- Project, Timesheet, Stats, Ports, Docker footer: blocks slide (220 ms) when they appear, disappear or change size

## 2026.12.17.1
- New GitHub project mod; an update offers the new mods (Install, Later, Never) and any setup mod installs afterwards; Windows fixes (stats, Neovim, ports)

## 2026.12.12.4
- Files (filetree): deleting works on Windows (Recycle Bin) and Linux (desktop trash, gio); it moved to macOS's ~/.Trash
- Git (git-graph): repositories are found on Windows (Windows' find.exe ran instead of find)
- File viewer: old copies are cleaned on Windows too
- File icons: folders with a space or ' in their name list on Windows
- Port forward: works on Windows with Git's ssh (Windows' OpenSSH has no control master)
- Background, DevPod: Windows file and folder pickers
- Timesheet: runs with python when python3 is the Microsoft Store shortcut

## 2026.12.12.3
- Windows, Linux: the window buttons are traffic lights at the top of the rail, as on macOS (close, minimize, maximize; glyphs on hover); the rail is 78 px there too, lights centred on the tab bar
- Top bar: the commands box no longer overflows on Windows; the shortcut reads "Ctrl ⇧ P"
- Rail: back on it while it folds, it opens again
- Install from PowerShell 7: Herdr switches to the islands layout (it failed on the JSON quotes)
- Update notes keep their accents on Windows

## 2026.12.12.2
- Session bar: the installer adds its Claude Code plugin (session-bar@herdr-setup, a copy with the Windows fix of cybertron288/herdr-mods PR #4); on Windows the original wrote the meters to C:\c\Users\… and the bar stayed empty
- Setup update: left-out mods are no longer copied then deleted (a running Herdr loaded them and Windows failed with "directory not empty")
- Setup update: a mod left out while Herdr is open is deleted with retries; errors in Mod updates keep their accents; two runs in the same second no longer share a backup folder
- README: Windows note for the session bar (old plugin to uninstall, C:\c to delete, paths with /)

## 2026.12.12.1
- Windows installer: installing Git or Python no longer ends in a call-depth overflow (the winget helper called itself)
- Windows installer: no open Herdr window no longer fails the install on Windows PowerShell 5.1
- Windows installer: accented messages no longer garbled on Windows PowerShell 5.1 (script saved as UTF-8 with BOM)

## 2026.12.11.14
- Pull requests: a running CI turns (spinner), a queued one is a still ring
- Pull requests: compact rows (one 26 px line per PR: CI dot, number, title, then conflict, comments, auto-merge, vote and author initial as icons); flat section headers; the hover card keeps the detail

## 2026.12.11.13
- Dead code: space.colors writer, sidebar.collapsed flag, stale see-through comments, unused layout imports and 3 unused icons removed; spaces git dirs without the old shim; one Python launcher in Mod updates (the status check now gets brew's PATH too)
- Docker: volume export mounts only ~/docker-exports, never overwrites (dated name) and gives the archive back to the user; sudo rule refused unless docker's real binary and its folder are root-owned and not writable by others
- DevPod ssh guard keeps a symlinked ~/.ssh/config and creates its temp file with the final permissions; mod updates skip upstream paths that would leave the mod folder
- Tabs swipe ignores sub-pixel and horizontal scrolls; Files search rescans after new files during a scan; Changes commit confirmation doesn't carry over to another space; Pull requests keeps its key while a slow first load runs
- Top bar: one setup check at a time, a failed one retried in 5 minutes instead of every minute; unused image import, sidebar icon and recheck=true case removed
- Timesheet: a tool Claude wasn't asked to use is journaled and reported instead of cutting the save short; a failed task-list refresh is retried in an hour; tasks.json never committed nor published
- Pull requests: approve/reject refused when the PR got new commits since shown; merge modes read fresh when merging; own PRs fetched by author past 100 open PRs; who-am-I cached 10 min; a failed Azure rights check isn't cached; Azure URLs encode project names
- Setup publish: a failed commit really restores VERSION/CHANGELOG/source; a run finishes a previous one's push, tag and release even without an upstream; release notes go through the personal-data scan
- Files: “Send to agent” from the menu puts the clipboard back (the panel sends it); Claude activity watch retries instead of stopping on the first error
- Tabs: a trackpad swipe moves one tab instead of several; the + button's room is kept so the last tab no longer overflows; dragging a tab that just closed no longer throws
- Space menu: one git call instead of two to know if the space is a worktree
- Space menu: a click in the 400 ms after the worktree rows appear is ignored instead of hitting the row that moved in
- DevPod: requests queue up, two quick clicks both run
- DevPod ssh guard: ~/.ssh/config rewritten atomically with its permissions kept; a host without --user is left as is instead of crashing
- Timesheet settings: saves run one after another, quick ± clicks no longer drop a value
- Timesheet: save check tolerates the quantity format and comment spacing Claude sends (no false “unrequested call(s)”)
- Mod updates: a file deleted on one side and changed on the other leaves a .CONFLICT note that blocks apply until resolved
- Pull requests: only the focused tab's folders pick the repo (no other space's PRs); Azure: seen-review state kept per repo (“New review” no longer lost), project and repo names with spaces work
- Mod updates: honours a custom Herdr home, upstream.json written atomically
- Setup publish: gh identity checked before any file changes, version files restored on a failed commit, a failed push is retried on the next publish, gh found from the Mod updates window, a blocked publish shows what it found; Claude conflict tab works without zsh and with a custom home
- Session bar: no git poll every 8 s while the window is hidden
- Calendar: no Calendar read every minute while the window is hidden
- Docker updates: checked once an hour per machine (switching spaces reuses the answer); after an apt/dnf upgrade the check waits 3 minutes instead of seeing the old version
- DevPod: logs past 400 lines no longer jump back to the bottom every second; workspace poll never overlaps and pauses while hidden
- Git graph: no 15 s refresh while the window is hidden
- Files: with a working folder watch, the full reload runs once a minute instead of every 10 s; none while hidden; stale watches cancelled; one search scan at a time; remote search index refreshed
- Timesheet: devpod cache read every 10 minutes instead of every minute, devpod state asked once a minute, an away machine is retried by refreshing (no more stuck “Connecting…”)
- Pull requests: who I am, merge modes and rights cached an hour, one PR list per refresh (GitHub 6 calls → 2, Azure 2 lists → 1), no refresh while the window is hidden
- Spaces: branch check without walking untracked files, one cached rev-parse per place instead of two per check
- Spaces: look for new spaces and finished commands every second instead of 4 times a second, and not while the window is hidden
- Spaces: remove unused rowHeight, MARK/fill, glyph and tone
- Islands menu: remove the pane and global item sets (only tabs and spaces open this menu)
- Tabs: remove the unreachable per-space panel memory and an unused import
- Chrome: remove the unreachable no-props bar, toggleSidebar, button(), updatesRow and the source Mac's unused setup check (a Python run every minute)
- Remove 29 unused icons (chrome, docker, devpod)
- Pull requests: remove unused dot/ciDot and the always-failing side detection (the island is always on the right)
- Stats: keep only the machine card the layout shows (-85 lines, no hidden Claude reads every 4 s), no overlapping reads, no stale machine numbers after a space switch
- Remove the dead see-through/wallpaper code from 12 mods (backgrounds.seeThrough is written by nothing); the main pane's faded color now follows a theme change
- Remove dead mods: terminals-bar-edited, islands-workspace-status, sysstats, claude-quotas (in no layout, opened by nothing)
- Timesheet: a space can be linked to several projects
- Timesheet: a connector error no longer replaces the project list (validated before writing, unusable list retried hourly)
- Windows and Linux: minimize, maximize and close at the right end of the top bar (the islands layout hides the title bar)
- Revert tabs-strip window controls (they belong in the top bar)
- Tabs: window controls drawn at the end of the tabs strip on Windows and Linux (the islands layout never placed the actions card)
- Wallpaper: only delete files this dialog copied (strict name check)
- Timesheet: claude runs without built-in tools (summaries without any MCP either) and stops on an unrequested tool, startup keeps config.json, Cmd-Enter follows the visible button (delete confirmation)
- Setup export: scan catches tokens and private keys, uppercase and Windows home paths, accented blocklist words, and the -m notes
- Changes: one folder watch at a time (no pile-up per pane switch), refresh requested mid-run reruns, commit asks before adding untracked files
- Pull requests: actions target the repo of the shown list, merges pinned to the shown head commit, unknown actions refused, no stacked reloads, merge confirmation expires
- Ports: no ssh connection leak on a stale socket, target passed without shell interpolation, master closed when a machine leaves
- Docker: safe NOPASSWD rule (root-owned docker only, visudo check, root warning), working volume export, refresh after context/Desktop actions and Back
- Mod updates: details stage in a temp folder (no longer wipes a conflict being resolved), commit only the updated mod

## 2026.12.11.12
- Docker mod, unified island titles, Changes and Git tabs without a border

## 2026.12.11.11
- Mod updates badge counts only updates to install; its icon is neutral at zero

## 2026.12.11.10
- Stop tracking runtime layout state; setup status ignores files the export never publishes

## 2026.12.11.9
- Full redesign: rail and drawer, top bar, columns, dialogs, toasts

## 2026.12.11.8
- Install doable by an agent: no question outside the terminal, exit code 2 and an ACTION line when the person is needed
- New --doctor: JSON diagnosis of the prerequisites and of what each mod is missing
- INSTALL.md rewritten as a procedure for an agent

## 2026.12.11.7
- Setup check: a missing setup.json reads as null, not an error

## 2026.12.11.6
- Setup status in the sidebar refreshes every minute on the source Mac

## 2026.12.11.5
- Mod updates always shows the setup: Publish on the source Mac, Update or the error on installed copies

## 2026.12.11.4
- Setup update lives in the Mod updates dialog, no separate row or dialog

## 2026.12.11.3
- Setup update: clear the sidebar row when no setup is installed

## 2026.12.11.2
- Setup update: full title
- herdr-setup-export: push the version tag

## 2026.12.11.1
- First version
