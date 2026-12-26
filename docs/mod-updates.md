# Mod updates

[Français](mod-updates.fr.md)

The Mod updates window keeps the external mods the setup uses up to date, on the computer that publishes the setup. It
lists every external mod the setup follows with what changed at its origin, shows the incoming code before it is merged
with the setup's own changes, and hands conflicts to a coding agent. Every update is applied without restarting Herdr,
after a backup.

The publishing computer is recognised by the key its versions are signed with: the private key
`~/.ssh/herdr-setup-signing` is there, and its public half (`herdr-setup-signing.pub` beside it, or the key loaded in
ssh-agent) is one the setup trusts. The private key itself is never read, so it can have a passphrase. Every other copy
gets the external mods with the setup's updates, in Volchan's Herd › [Updates](volchan-herd.md#updates): there, opening
Mod updates (from the palette or an old notification) goes straight to that section.

## Where to find it

- **Rail button**: **Mod updates** (circular arrows icon), at the bottom of the rail, only on the publishing computer.
  When external mods have an update, the icon turns the accent colour and shows a **number badge** with their count.

It opens as a window over the dimmed app, 80 % of the app window wide and 85 % high, so it grows with
the app (from the rail button too). It opens at once on the last state shown, greyed as last known while it checks
again: never an empty window. **Esc**, the **x** button or a click on the dimmed area closes it.

## Requirements

- The setup, installed with its installer (a clone of the setup repository), Python 3.9 or later and git.
- The signing key of the setup (see above).
- A network connection: the original repositories of the external mods are fetched from GitHub. They are public: no
  GitHub account is needed.
- Resolving a conflict with an agent needs one of the coding agents chosen in the
  [Volchan's Herd window](volchan-herd.md).
- macOS, Linux or Windows.

## Features

### How the setup checks for updates

- **External mods**: checked when this window opens (and with **Check again**). Each mod is checked separately, so an
  origin that does not respond does not block the others.
- **Setup version**: checked by every installed copy, shown in Volchan's Herd › [Updates](volchan-herd.md#updates).

### Header

- The title **Mod updates** with the **Publisher** chip and its key icon (tooltip: "This machine signs Volchan's Herd:
  it publishes the setup, it doesn't update it") and a headline coloured by state, for example **Everything is up to
  date**, **3 updates available, 1 check failed**, **1 conflict, 2 updates ready**, **Claude Code is resolving
  kanban**, **The check failed**.
- On the right: "3 of 9" while checking, then "checked just now" or "checked 5 min ago".
- **Check again** (circular arrows) runs the checks again. **x** closes.

### Mods list

![The mods list: the mods to handle first, then every up to date mod](images/mod-updates-review.png)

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
  up the mod and merges the origin commit whose code was shown with the setup's changes, even if the origin got newer
  commits since (they come as a new update, to review in turn); the mod then reloads by itself. Line endings don't
  count (a Windows copy in CRLF merges like the origin's LF); a binary file (image, icon) changed on both sides is a
  conflict: the setup's copy is kept until someone picks one. Then:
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

![A mod being merged by Claude Code in the background, its question waiting in its terminal](images/mod-updates-agent.png)

- While it works, the row reads **{agent} is resolving {files}**, the header **{agent} is resolving {mod}**, and
  the mod's pane shows "{agent} is merging in the background. Updates checks again once it is done." above a card
  **{agent} is working in its terminal** (**{agent} is starting…** at first). When the agent asks something, the card
  turns amber: **{agent} is waiting for an answer** (**{agent} asks for a permission** when it waits on one), "Its
  question waits in its terminal."
- **Open the terminal** closes Mod updates and shows the agent's terminal over the current tab. **Stop** ends the agent.
- When it is done, the agent writes its summary to `~/.config/herdr-app/.merge/<mod>.summary.md` and ends its own
  session. Mod updates checks once, and the mod's pane shows the summary under **Agent's summary**.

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

The footer's main button **Update all (N)** updates every reviewed mod without conflict, one
after the other. Rows move from **Queued** to **Running** to **Applied, already active**.

- Disabled while something runs (**An update is running**) or when no mod has been reviewed yet (**Review a mod's
  code to update it**).
- The footer line says what is left: "{mods} is waiting to be reviewed", "{mods} is set aside, the rest can go
  ahead", **Everything is reviewed**.
- When there is nothing to do, the button is simply **Close**.

## Settings

None in the window. The setup's own checks are available from the command line: `python3 setup/configure.py
--check`, then `--update` (see the [README](../README.md#updates)).

## Troubleshooting

- **"This mod's origin isn't responding"** (red card, **Check failed**): "{repo} didn't answer" within 30 seconds. The
  last known state is kept and the other mods are not touched. Click **Retry** in a moment. Git's own message is under
  **Technical detail** on the card; it can be in French.
- **Update all stays disabled**: open each mod marked **To review** so its code is shown once.
- **"Conflict in …"** and no agent: install one of the supported agents, choose it in the
  [Volchan's Herd window](volchan-herd.md), then come back. Alternatively, merge the files by hand.
- **The badge counts mods but the list says up to date**: the badge is refreshed after a check. Open the window
  and let the check finish.
- **"The mods' state can't be read"**: the setup's list of external mods (`upstream.json`) is missing or broken.
  Run the installer again from the clone.

<!-- IMAGES:
mod-updates-review.png: publisher view, whole window: Publisher chip, "1 conflict, 1 update ready", list To handle (2): kanban (conflict in main.js), notes (Reviewed), Up to date (9) with every mod listed; notes selected: origin line acme-tools/herdr-notes, commits | files side by side, the diff marked Reviewed; footer "kanban is set aside, the rest can go ahead", "Update all (1)".
mod-updates-diff.png: the detail pane of notes (publisher view): subtitle "3 files changed at the origin, 2 setup changes kept, 1 touched on both sides", Update, origin line, What changes (3 commits) | Files icons/pin.svg new / main.js merged / search.js new, the coloured diff with the Reviewed eye mark.
mod-updates-conflict.png: the detail pane of kanban in conflict: amber "Conflict in main.js. Nothing will be applied for this mod", the explanation (Claude Code merges in the background, in a terminal of its own), Merge kanban with Claude Code (one agent chosen, no menu arrow), origin line, What changes (2 commits) | Files main.js conflict / move.js new, the start of the Origin code block.
mod-updates-agent.png: publisher view, whole window: header "Claude Code is resolving kanban, 1 update ready", row kanban "Claude Code is resolving main.js"; kanban pane "Claude Code is merging in the background...", the amber card "Claude Code is waiting for an answer" / "Its question waits in its terminal.", Open the terminal / Stop. The asking state is set on the view (shots.json).
mod-updates-summary.png: the detail pane of kanban after the merge: up to date, Origin (copied from the new head), Setup changes, Agent's summary from .merge/kanban.summary.md with a "Noticed, not done" list.
-->
