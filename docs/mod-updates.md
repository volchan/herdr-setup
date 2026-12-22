# Updates

[Français](mod-updates.fr.md)

The Updates window keeps the setup and the external mods it uses up to date. It shows when a new version of
Volchan's Herd is out and what changed, lists every external mod the setup follows with what changed at its
origin, shows the incoming code before it is merged with the setup's own changes, and hands conflicts to a coding
agent. Every update is applied without restarting Herdr, after a backup.

External mods are merged only on the computer that publishes the setup, recognised by the private key its versions
are signed with (a setting or a file can't stand in for it). Every other copy gets them with the
setup's updates: there, the window shows the setup alone, and the files changed locally, external mods
included, are kept and merged at each update, with an agent for the lines both sides changed.

![The Updates window: a setup update, mods to review and one conflict](images/mod-updates-review.png)

## Where to find it

- **Rail button**: **Updates** (circular arrows icon), at the bottom of the rail. When something is waiting, the
  icon turns the accent colour and shows a **number badge**: the number of external mods with an update (on the computer that publishes the setup), plus one
  when a new setup version or new optional mods are out.
- **Notification**: when a new setup version is published, a notification **Volchan's Herd update** /
  "Version {latest} available (installed: {current})" appears for 15 seconds. **Open** opens this window.

![The Updates button with its badge, and the update notification](images/mod-updates-rail-badge.png)

It opens as a movable window over the dimmed app. **Esc**, the **x** button or a click on the dimmed area closes it.

## Requirements

- The setup, installed with its installer (a clone of the setup repository), Python 3 and git.
- A network connection: the setup repository and the original repositories of the external mods are fetched from GitHub.
  The setup repository is private, so this machine needs a GitHub login for git (`gh auth login`, then
  `gh auth setup-git`).
- Resolving a conflict with an agent needs one of the coding agents chosen in the
  [Volchan's Herd window](volchan-herd.md).
- macOS, Linux or Windows.

## Features

### How the setup checks for updates

- **Setup version**: every installed copy checks the setup repository every 10 minutes (2 minutes after a failed
  check). A new version raises the badge and the notification once per version.
- **External mods** (on the computer that publishes the setup): checked when this window opens (and with **Check again**). Each mod is checked separately,
  so an origin that does not respond does not block the others.

### Layout

Two panes: the list on the left, the details of the selected item on the right. **↑** and **↓** move the selection.

### Header

- The title **Updates** and a headline coloured by state, for example **Everything is up to date**, **3 updates
  available, 1 check failed**, **1 conflict, 2 updates ready**, **Checking 9 items, each on its own**,
  **New mods are offered**, **Setup applied, already active**, **The check failed**.
- On the right: "3 of 9" while checking, then "checked just now" or "checked 5 min ago".
- **Check again** (circular arrows) runs the checks again. **x** closes.

### The list

- **Volchan's Herd** card, first: its state and a short line, for example "2026.12.20.22 · checking…",
  "to 2026.12.21.1", "2 versions", "1 mod offered", "{version}, up to date", **Updating…**,
  "{version}, applied, already active" with a **done** chip, **Check failed**. It has an accent border when it needs
  attention.
- **Setup catalogue** (tooltip **Open Volchan's Herd**): how many setup mods exist and how many are not installed,
  with a "N new" chip when a version brings new mods. Clicking it opens the [Volchan's Herd window](volchan-herd.md).
- Mods added during this session, indented under an accent line, with a **new** chip.
- **Tracked mods (N)**: one row per external mod. Each row shows a state mark, the name, a short line and sometimes
  a chip:
  - **checking…** chip: the row is greyed and shows the last known state until the origin answers;
  - up to date: a green mark, "Same as the origin" or "N setup changes";
  - update available: "N commits, N files", with a **To review** chip (amber) that turns **Reviewed** (green) once
    its code has been viewed;
  - **Looking for conflicts…**, then **Conflict in {files}**;
  - **Queued**, **Running**, **Applied, already active**, **Failed, nothing was applied**, **Check failed**.

The setup card is selected when the window opens.

### Setup update

Select the **Volchan's Herd** card.

![A new setup version with its changelog and an offered mod](images/mod-updates-setup.png)

- **Checking the published version…** during the check, with an explanation of the order (the setup installs
  before the mods, then each mod checks itself from its new version).
- **Up to date**: "{version}, up to date", when it was checked, how many setup mods are installed and how many
  others are in the catalogue, and **Open the catalogue**.
- **Update available**: the jump "{current} to {latest}", an **Update** button, and **What changes**: the changelog
  of every version in between, in the setup's language. A note that starts with an area ("Docker: …") shows the area as
  a small label.
- **Changes made here**: the list of setup files edited locally, external mods included, if any, shown even before
  a new version is out. They are kept and merged with the new version.
- **Local conflicts**: when local edits and the new version touch the same lines, an amber card
  "N files changed here conflict with the new version". Nothing was changed. The files to merge are listed, and
  **Resolve with {agent}** opens the agent to merge both; **Update** then takes its merge.
- **Offered mods** / **New with this version**: a card per optional mod with **Install** / **Later** / **Never**
  (Install by default). **Later** offers it again with the next version; **Never** stops offering it (it stays
  installable from the catalogue). When there is no new version but mods are offered, **Apply my choices** applies
  these choices on their own.
- **Updating…**: "Backup, then apply. Nothing restarts".
- **Applied**: "Applied, already active, without restarting Herdr. Backup kept"; the mods added by this version
  are listed (clicking one selects it) and join the list with a **new** chip.
- **Failed**: **Failed, nothing was applied**, a **Retry** button and the error.

### Reviewing an external mod

Select a mod with an update.

![A mod's incoming code, shown and marked Reviewed](images/mod-updates-diff.png)

- The subtitle sums it up: "N files changed at the origin, N setup changes kept, N touched on both sides".
- A mod that is up to date (or being checked, or whose check failed) shows instead **Origin** (repository and path), **Copied version** (the commit the installed copy comes from) and **Setup
  changes** ("N files changed by the setup, kept at every update", or **None: the mod is the same as the origin**).
- **What changes (N commits)**: up to 6 commits (short hash, subject, date), then "and N others".
- **Files**: up to 12 files, each labelled **new**, **merged**, **same**, **removed** or **conflict**.
- **Origin code that will be merged**: the incoming diff in colour (up to 400 lines), at full length: the pane
  scrolls to read it all. Once it has been shown, an eye mark shows **Reviewed** and the row's chip turns green.
- **Update** is disabled until the code has been shown (tooltip **The origin code must be shown first**). It backs
  up the mod and merges the origin with the setup's changes; the mod then reloads by itself. Then:
  "N files updated. Applied, already active, without restarting Herdr", with the backup path.
- A mod whose origin has not changed: **Up to date: the origin has changed nothing since the last update**.

### Conflicts

When the origin and the setup's changes touched the same lines of a mod:

![A conflict, with the Resolve with Claude Code button](images/mod-updates-conflict.png)

- Amber state **Conflict in {files}. Nothing will be applied for this mod**. The other mods can still be updated.
- **Resolve with {agent}** (the main agent): the agent opens in a window on top of this one, on the computer where
  Herdr runs (never the machine of the space on screen), in the setup's folder. The Updates window stays open
  underneath and checks again by itself each time the agent stops working. The agent window's bar shows its first message on its way:
  **The prompt goes in once {agent} is ready**, **{agent} asks something first: the prompt follows** while a question
  (trusting the folder) waits for an answer, then **Prompt sent**. That message asks it to resolve the conflict; it sees
  both versions and suggests a merge to approve. **Keep as tab** moves the agent to a tab; the x closes the window and
  leaves the agent running. The arrow next to the button opens **Resolve with another agent** with the other chosen
  agents. If the agent can't start, a notification says why.
- No agent installed: **Resolve with an agent** is disabled: **No coding agent installed: the merge is done by hand**.
- After a failed update, the files are set aside in `~/.config/herdr-app/.merge/<mod>`.

### Update all

The footer's main button **Update all (N)** updates the setup first (if a new version is out), then every reviewed
mod without conflict, one after the other. Rows move from **Queued** to **Running** to **Applied, already active**.

- Disabled while something runs (**An update is running**) or when no mod has been reviewed yet (**Review a mod's
  code to update it**).
- The footer line says what is left: "{mods} is waiting to be reviewed", "{mods} is set aside, the rest can go
  ahead", **Everything is reviewed**.
- When there is nothing to do, the button is simply **Close**.

## Settings

None in the window. Choices for offered mods are stored with the others in `~/.config/herdr-app/setup.json`.
The same checks are available from the command line: `python3 setup/configure.py --check`, then `--update`
(see the [README](../README.md#updates)).

## Troubleshooting

- **"The setup can't be checked"** with "Access to the setup repository denied": the repository is private and this
  machine has no GitHub login for git. Run `gh auth login`, then `gh auth setup-git`, then **Check again**.
- **"This mod's origin isn't responding"** (red card, **Check failed**): the mod's original repository did not respond
  within 30 seconds. The last known state is kept and the other mods are not touched. Click **Retry** in a moment.
  The error detail under the card can be in French.
- **Update all stays disabled**: open each mod marked **To review** so its code is shown once.
- **"Conflict in …"** and no agent: install one of the supported agents, choose it in the
  [Volchan's Herd window](volchan-herd.md), then come back. Alternatively, merge the files by hand.
- **The badge counts mods but the list says up to date**: the badge is refreshed after a check. Open the window
  and let the check finish.
- **"The mods' state can't be read"**: the setup's list of external mods (`upstream.json`) is missing or broken.
  Run the installer again from the clone.

<!-- IMAGES:
mod-updates-review.png: the whole window, English. Left: Volchan's Herd card "2 versions", Setup catalogue row "12 mods, all installed", Tracked mods (11): filetree and auto-title "To review", git-graph in conflict, the rest up to date. Right: the setup update (versions, one changed file, changelog). Footer: "git-graph is set aside, the rest can go ahead", "Update all (1)".
mod-updates-setup.png: Volchan's Herd card selected with an update: "2026.12.20.22 to 2026.12.21.1", Update button, What changes with notes for two versions (area labels), "Changes made here" listing one file, and a "New with this version" card (port-forward) with Install / Later / Never.
mod-updates-diff.png: the whole window, English, with fictive external mods (origins acme-tools/herdr-notes and acme-tools/herdr-kanban). "notes" selected with an update: subtitle "3 files changed at the origin, 2 setup changes kept, 1 touched on both sides", 3 commits, Files icons/pin.svg new / main.js merged / search.js new, the coloured diff block with the "Reviewed" eye mark (row chip Reviewed; the pane scrolls to the rest of the diff), Update enabled. Header "1 conflict, 2 updates ready"; left: Volchan's Herd card "2 versions", Setup catalogue "12 mods, all installed", Tracked mods (11) with kanban in conflict; footer "kanban is set aside, the rest can go ahead", "Update all (2)".
mod-updates-conflict.png: the detail pane of a tracked mod in conflict (fictive "kanban"): amber "Conflict in main.js. Nothing will be applied for this mod", the Resolve with Claude Code button (one agent chosen, so no menu arrow), the explanation, What changes (2 commits), Files main.js conflict / move.js new, and the start of the Origin code block (the pane scrolls to the rest).
mod-updates-rail-badge.png: two crops side by side: the rail foot with the Updates icon and a number badge, and the "Volchan's Herd update" notification with its Open button.
-->
