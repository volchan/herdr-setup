# Updates

[Français](mod-updates.fr.md)

The Updates window keeps the setup and the external mods it uses up to date. It shows when a new version of
Volchan's Herd is out and what changed, lists every external mod the setup follows with what changed at its
origin, shows the incoming code before it is merged with the setup's own changes, and hands conflicts to a coding
agent. Every update is applied without restarting Herdr, after a backup.

External mods are merged only on the computer that publishes the setup, recognised by the private key its versions
are signed with (a setting or a file can't stand in for it). Every other copy gets them with the
setup's updates. So the window has two views:

- **Install view** (every installed copy): one column about Volchan's Herd alone, read like a release note: the
  version jump, what changes, the offered mods, and the files changed locally (external mods included), which are kept
  and merged at each update, with an agent for the lines both sides changed.
- **Publisher view** (the computer that holds the signing key): the list of external mods and the details of the
  selected one, with a **Publisher** chip and the published version next to the title.

![The install view: a new setup version with its notes, an offered mod and the files changed here](images/mod-updates-setup.png)

## Where to find it

- **Rail button**: **Updates** (circular arrows icon), at the bottom of the rail. When something is waiting, the
  icon turns the accent colour and shows a **number badge**: the number of external mods with an update (on the computer that publishes the setup), plus one
  when a new setup version or new optional mods are out.
- **Notification**: when a new setup version is published, a notification **Volchan's Herd update** /
  "Version {latest} available (installed: {current})" appears for 15 seconds. **Open** opens this window.

![The Updates button with its badge, and the update notification](images/mod-updates-rail-badge.png)

It opens as a movable window over the dimmed app, 80 % of the app window wide and 85 % high, so it grows with
the app (from the rail button too). It opens at once on the last state shown, greyed as last known while it checks
again: never an empty window. **Esc**, the **x** button or a click on the dimmed area closes it.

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

### Header

- The title **Updates** (with the **Publisher** chip and its key icon on the publishing computer; tooltip: "This
  computer signs Volchan's Herd: it publishes the setup, it doesn't update it") and a headline coloured by state, for
  example **Everything is up to date**, **Version 2026.12.21.1 is available**, **1 conflict to merge before updating**,
  **3 updates available, 1 check failed**, **1 conflict, 2 updates ready**, **Claude Code is resolving kanban**,
  **Setup applied, already active**, **The check failed**.
- On the right: "checking…" (or "3 of 9" in the publisher view) while checking, then "checked just now" or "checked 5 min ago".
- **Check again** (circular arrows) runs the checks again. **x** closes.

### Install view

One centred column, from top to bottom: what needs a decision first, then what happens by itself. The main button
is in the footer.

- **Volchan's Herd**, with the version: "{current} → {latest}" when a new version is out, "{version}, up to date",
  "{version}, installed" while checking, "{version}, applied" after an update, and a short line under it ("2 versions,
  1 mod offered", **Checking the published version…**, "Checked just now").
- **What changes**: the changelog of every version in between, in the setup's language. A note that starts with an
  area ("Docker: …") shows the area as a small label.
- **New with this version** / **Offered mods**: a card per optional mod with **Install** / **Later** / **Never**
  (Install by default). **Later** offers it again with the next version; **Never** stops offering it (it stays
  installable from the catalogue). When there is no new version but mods are offered, the main button is **Apply my
  choices**.
- **Changes made here**: the setup files edited locally, external mods included, shown even before a new version is
  out (also while checking, from the last check). They are kept and merged with the new version.
- Footer: **Update to {latest}** ("Backup first, nothing restarts"), and **Open the catalogue**, which opens the
  [Volchan's Herd window](volchan-herd.md). When everything is up to date, the button is **Close** and a line
  "The N other setup mods are in the catalogue." opens the catalogue too.
- **Updating…**: "Backup, then apply. Nothing restarts". **Applied**: "Applied, already active, without restarting
  Herdr. Backup kept", the mods added by this version under **Added by this version**, and the files changed here
  that were kept and merged.
- **The check failed**: a red card **The setup can't be checked** with the error and **Check again**. A failed
  update shows **Failed, nothing was applied**, the error and **Retry**.

#### Local conflicts

When the files changed here and the new version touch the same lines:

![A local conflict: the conflict card comes first and Update waits for the merge](images/mod-updates-install-conflict.png)

- An amber card comes first: "N files changed here conflict with the new version". Nothing was changed. The files to
  merge are listed, and **Resolve with {agent}** becomes the action. **Update** is disabled ("Merge the file changed
  here first").
- The agent runs in the background, in a terminal of its own (no window), like a mod's merge (see
  [Conflicts](#conflicts)): an amber card **{agent} is merging {files}**, "In the background. Updates checks again by
  itself once {agent} is done.", then the agent's console with its output, the answer band when it asks something,
  **Open the terminal** and **Stop**. **Update** waits ("{agent} is working").
- When it is done, the agent writes its summary to `~/.config/herdr-app/.merge/_setup.summary.md` and ends its own
  session; Updates checks once. Once no conflict marker is left: a green card **Merge ready**, the agent's summary
  under **Agent's summary**, and **Update to {latest}** is the main button again ("Takes the merge"). If a file is
  still in conflict, the amber card comes back.

### Publisher view

![The publisher view: the mods to handle first, then every up to date mod](images/mod-updates-review.png)

Two panes: the list on the left, the details of the selected mod on the right. **↑** and **↓** move the selection.

The list is grouped by what the mod needs:

- **To handle (N)**: updates to review, conflicts, mods being checked or updated.
- **Check failed (N)**: origins that did not answer; the last known state is kept.
- **Done (N)**: mods updated during this session.
- **Up to date (N)**: every up to date mod, always listed.

Each row shows a state mark, the name, a short line and sometimes a chip:

- **checking…** chip: the row is greyed and shows the last known state until the origin answers;
- up to date: a green mark, "Same as the origin" or "N setup changes";
- update available: "N commits, N files", with a **To review** chip (amber) that turns **Reviewed** (green) once its
  code has been viewed;
- **Looking for conflicts…**, then **Conflict in {files}**, and **{agent} is resolving {files}** while an agent
  merges it;
- **Queued**, **Running**, **Applied, already active**, **Failed, nothing was applied**, **Check failed**.

The first mod to handle is selected when the window opens.

### Reviewing an external mod

Select a mod with an update.

![A mod's incoming code, shown and marked Reviewed](images/mod-updates-diff.png)

- The subtitle sums it up: "N files changed at the origin, N setup changes kept, N touched on both sides", and the
  **Update** button.
- The origin line: repository · path, and "copied from {commit}" (the commit the installed copy comes from; the full
  address in the tooltip).
- **What changes (N commits)** and **Files** side by side: up to 6 commits (short hash, subject, date), then "and N
  others"; up to 12 files, each labelled **new**, **merged**, **same**, **removed** or **conflict**.
- **Origin code that will be merged**: the incoming diff in colour (up to 400 lines), at full length: the pane
  scrolls to read it all. Once it has been shown, an eye mark shows **Reviewed** and the row's chip turns green.
- **Update** is disabled until the code has been shown (tooltip **The origin code must be shown first**). It backs
  up the mod and merges the origin with the setup's changes; the mod then reloads by itself. Then:
  "N files updated. Applied, already active, without restarting Herdr", with the backup path.
- A mod that is up to date (or being checked, or whose check failed) shows **Origin** and **Setup changes** ("N files
  changed by the setup, kept at every update", or **None: the mod is the same as the origin**); one whose origin has
  not changed says **Up to date: the origin has changed nothing since the last update**.

### Conflicts

When the origin and the setup's changes touched the same lines of a mod:

![A conflict, with the Merge kanban with Claude Code button](images/mod-updates-conflict.png)

- Amber state **Conflict in {files}. Nothing will be applied for this mod**. The other mods can still be updated.
- **Merge {mod} with {agent}** (the main agent): the agent runs in the background, in a terminal of its own (no
  window), on the computer where Herdr runs (never the machine of the space on screen), in the setup's folder. It
  gets this mod only: its name, the files in conflict, its origin (repository and path), the copied commit and the
  new one, the upstream commits (subject and hash), and the mod's **merge note** (below). Claude Code and Codex get
  this prompt as their first argument; another agent gets it typed in once it is ready.
- The agent only does the merge: no other fix, no push. What else it notices goes in its summary under **Noticed,
  not done**, to be asked for separately.

![A mod being merged by Claude Code in the background: its output, and the answer it waits for](images/mod-updates-agent.png)

- While it works, the row reads **{agent} is resolving {files}**, the header **{agent} is resolving {mod}**, and
  the mod's pane shows "{agent} is merging in the background. Updates checks again once it is done." above the
  agent's console:
  - its header: **{agent}'s output**, the number of lines, **Copy** (the whole output to the clipboard) and a state
    pill: **Starting**, **Working** or **Waiting for an answer**;
  - the end of its output, live and coloured: tool calls in bold after a green dot, their results dimmed, added and
    removed lines in green and red, the "working" line in amber. The console fills the pane and follows the end
    unless it is scrolled up;
  - when the agent asks something, an amber band **{agent} is waiting for an answer** (**{agent} asks for a
    permission** when it waits on one) with a field and **Send**: the answer goes to its terminal. For a choice in a
    list, open the terminal.
- **Open the terminal** closes Updates and shows the agent's terminal over the current tab. **Stop** ends the agent.
- When it is done, the agent writes its summary to `~/.config/herdr-app/.merge/<mod>.summary.md` and ends its own
  session. Updates checks once, and the mod's pane shows the summary under **Agent's summary**.

![After the merge: the mod is up to date and its pane shows the agent's summary](images/mod-updates-summary.png)

- The arrow next to the button opens **Resolve with another agent** with the other chosen agents. If the agent can't
  start, a notification says why.
- No agent installed: the button is disabled: **No coding agent installed: the merge is done by hand**.
- After a failed update, the files are set aside in `~/.config/herdr-app/.merge/<mod>`.

#### Merge notes

Each external mod has a short note in `~/.config/herdr-app/merge-notes/<mod>.md` (`layout-islands.md` for the
islands layout): what the setup changed in it and why (English and French texts, theme and glass fixes, icons,
behaviour changes), and what must never be taken from the origin as is. The agent gets it with the conflict so it
keeps those changes, and updates it at the end when the merge changed what the setup's patch does (it writes one when
a mod has none). The notes stay on the publishing computers: they are not part of the published setup.

### Update all

In the publisher view, the footer's main button **Update all (N)** updates every reviewed mod without conflict, one
after the other. Rows move from **Queued** to **Running** to **Applied, already active**.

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
mod-updates-setup.png: install view, whole window (1200x799, app 1500x940), English: Volchan's Herd 2026.12.20.22 -> 2026.12.21.1, "2 versions, 1 mod offered", What changes with notes for two versions (area labels), New with this version: port-forward with Install / Later / Never, Changes made here listing one file; footer "Backup first, nothing restarts", Open the catalogue, Update to 2026.12.21.1.
mod-updates-install-conflict.png: install view with a local conflict: header "1 conflict to merge before updating", "1 file to merge first", the amber conflict card first (file, Resolve with Claude Code), What changes below; footer "Merge the file changed here first" and Update to ... disabled.
mod-updates-review.png: publisher view, whole window: Publisher chip, "1 conflict, 1 update ready", list To handle (2): kanban (conflict in main.js), notes (Reviewed), Up to date (9) with every mod listed; notes selected: origin line acme-tools/herdr-notes, commits | files side by side, the diff marked Reviewed; footer "kanban is set aside, the rest can go ahead", "Update all (1)".
mod-updates-diff.png: the detail pane of notes (publisher view): subtitle "3 files changed at the origin, 2 setup changes kept, 1 touched on both sides", Update, origin line, What changes (3 commits) | Files icons/pin.svg new / main.js merged / search.js new, the coloured diff with the Reviewed eye mark.
mod-updates-conflict.png: the detail pane of kanban in conflict: amber "Conflict in main.js. Nothing will be applied for this mod", the explanation (Claude Code merges in the background, its output and questions show here), Merge kanban with Claude Code (one agent chosen, no menu arrow), origin line, What changes (2 commits) | Files main.js conflict / move.js new, the start of the Origin code block.
mod-updates-agent.png: publisher view, whole window: header "Claude Code is resolving kanban, 1 update ready", row kanban "Claude Code is resolving main.js"; kanban pane "Claude Code is merging in the background...", the console (Claude Code's output, 19 lines, Copy, Waiting for an answer pill), the amber answer band with "0.7, as recommended" typed and Send, coloured output (Read/Bash/Update calls, results, +/- lines, the question at the end), Open the terminal / Stop. Fictive output set on the view (shots.json).
mod-updates-summary.png: the detail pane of kanban after the merge: up to date, Origin (copied from the new head), Setup changes, Agent's summary from .merge/kanban.summary.md with a "Noticed, not done" list.
mod-updates-rail-badge.png: two crops side by side: the rail foot with the Updates icon and a number badge, and the "Volchan's Herd update" notification with its Open button.
-->
