# Revive

[Français](revive.fr.md)

Revive remembers which coding-agent session runs in which Herdr terminal and brings it back after a reboot or a
restart of herdr-core: the terminal's new shell resumes the same session by itself. Its window lists the sessions that
need attention, resumes lost ones, forks a running or stopped session into a new pane or tab (or, for Codex, into a
separate Git worktree), keeps named snapshots of a group of sessions, and sends a message to every agent before a
reboot. Its settings (install, reboot messages, version) are a section of the [Volchan's Herd window](volchan-herd.md).

![The Revive window](images/revive-window.png)

## Where to find it

- **Cmd+Shift+R** on macOS, **Ctrl+Shift+R** on Windows and Linux: opens the Revive window.
- The **Revive** button at the foot of the rail ([islands](islands.md)), shown while Revive is installed. Its icon,
  an arrow turning back around a clock, is Revive's.
- Its settings: the **Revive** section of the Volchan's Herd window, **Revive settings** in the command palette, or **M**
  and the settings button in the Revive window.
- Optional mod: install it from the [Volchan's Herd window](volchan-herd.md) (**Revive**).

The resume itself works in the background, even when the window is closed. **Esc** goes back one view, or closes the
window.

## Requirements

- Node.js 22 or later on the `PATH` (Revive's engine is a Node script).
- herdr-core (`hc`), installed with Herdr.
- A shell Revive can add a short startup block to, so a new shell can resume its session: zsh or bash on macOS and
  Linux, PowerShell 7 or Windows PowerShell 5.1 on Windows. Under WSL, the Linux shell and agents inside the
  distribution.
- One of the supported agents:

  | Agents | Resume | Fork | Remember a session already running |
  |--------|:------:|:----:|:----------------------------------:|
  | Claude Code, Codex, Grok CLI | Yes | Yes | Yes |
  | Droid, Pi, oh-my-pi | Yes | Yes | No |
  | Antigravity CLI, Copilot CLI, Cursor, Muse, OpenCode | Yes | No | No |

  Every agent but Claude Code is marked experimental upstream. Muse is not supported on Windows. Gemini is not
  supported.
- This computer only: sessions in remote spaces are not handled yet.

## Origin and what the setup changes

Revive comes from [github.com/dmazlum/herdr-revive](https://github.com/dmazlum/herdr-revive). The setup ships a copy of
version 0.20.0 with its texts in English and French (they follow the setup's language), including the messages written
by Revive's engine (errors, why a session can't be remembered or restored); a new engine message stays in English until
the next merge. The **Other sessions** list also sits on the window's glass, like the other blocks, instead of a lighter
grey. The setup offers Revive as an optional mod and binds **Cmd+Shift+R** to open it (**Ctrl+Shift+R** on Windows and
Linux).

The setup also moves Revive's settings out of its window, into a Revive page of the Volchan's Herd window: the
install check and **Install**, the after-reboot and before-reboot messages, and the version (see
[Revive settings](#revive-settings)). The window keeps the sessions and the actions on them, including **Warn the
agents**, which now asks for a confirmation that shows the message and the agents it reaches. Revive's own
"new release" strip, whose prompt had an agent replace the whole folder (and lose the setup's changes), is removed:
new Revive releases come with the setup's [updates](volchan-herd.md#updates) like the other external mods, merged
with the setup's changes on the publishing computer ([Mod updates](mod-updates.md)).

## Features

### First use: Install

The window's footer says whether Revive is set up:

- **Ready** (green check), then the number of agents set up and the shells, for example "3 agents · zsh" (the
  tooltip names them);
- **Setup isn't complete** (amber) with what is missing, for example "Claude Code hooks missing · shell block missing"
  ("extension missing" for Pi and oh-my-pi, "plugin missing" for Muse and OpenCode), and an **Install** button
  (**Installing…**). It sets up each agent that looks installed: hooks for Claude Code, Codex, Droid, Cursor, Copilot
  CLI, Antigravity CLI and Grok, extensions for Pi and oh-my-pi, plugins for Muse and OpenCode, and the startup block
  of zsh, bash or PowerShell. A notification confirms: "Installed. New agent sessions are remembered from now on."

The footer also has **Warn the agents** (**P**, see [Warn the agents](#warn-the-agents)) and **Refresh** (**R**). From
then on, a session is remembered at its first message. The same check, agent by agent, with its own **Install**, is on
the [Revive settings](#revive-settings) section.

![Setup isn't complete](images/revive-setup.png)

### Header and strips

- **Revive**, the version, and a summary such as "3 running · 2 need attention", with **Recovery** and **Snapshots**
  on the right, a settings button (**M**: "Revive settings in Volchan's Herd") and a close button.
- **Came back** (green): "2 sessions came back", how long ago, and where ("Claude Code in billing-api · webhook
  retries, Claude Code in infra · autoscaling review"), with **Dismiss**. Shown for sessions resumed in the last 15
  minutes, after a reboot, a core restart or a **Resume**.

### Focused terminal

A card for the terminal that was focused when the window opened: the agent's icon and name, the short session ID, the
folder, carried options as small chips (for example `--model opus`), and a state:

| State | Meaning | Buttons |
|-------|---------|---------|
| **Running** (green) | The session runs here | **Fork right** (**F**), **Below** (**D**), **New tab** (**T**): a new terminal starts a fork of this session, in the same folder. For Codex, also **Fork into Worktree** (**W**) |
| **Lost to a restart** (amber) | The terminal came back without its session | **Resume** (**Enter**), and the fork buttons when Revive can check the conversation on this computer |
| **Interrupted** (amber) | The session stopped without ending | Same as above |
| **Resume failed** (red) | The automatic resume did not work | Same as above |

![A session lost to a restart](images/revive-lost.png)

- A fork has its own conversation history, but works on the same files ("Fork starts a separate conversation in the
  same folder. File changes are shared."). A stopped session can be forked when its folder is safe and its local
  session data is found; not for Grok, which forks only while running.
- A Claude Code, Codex or Grok session started before Revive was installed shows **Remember** (**Remembering…**). A
  running Codex session found through Herdr Core is marked "Herdr Core".
- An agent whose conversation Revive cannot identify yet shows **Not recorded** with what to do (for Copilot CLI and
  Antigravity CLI: "Send a first message to record the session, then refresh.").
- Forking is disabled when the session has no message yet ("Send it one first"), and for agents that can't fork
  (Antigravity CLI, Copilot CLI, Cursor, Muse, OpenCode).
- A session started with another config folder (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`…) shows the command to run by hand
  in a shell, with **Copy command** (PowerShell syntax on Windows). With Claude account
  [rules by folder](../README.md#account-by-folder), a Claude Code session on its folder's account comes back by itself
  after a reboot (the shell sets the account before Revive types the resume line); the **Resume** button keeps showing
  the command for it.
- A session whose folder is missing, owned by another user, or writable by others is not resumed (the card says why).
- Other cards: **No agent in this terminal** ("Start one here and Revive remembers it from its first message."),
  **The focused terminal is on another machine** ("Revive works on this computer for now."), **Looking…**.

### Needs attention, Other sessions

- **NEEDS ATTENTION** (with a count, amber frame): sessions lost, interrupted or failed. Each row has the agent, the
  short ID, where it ran ("billing-api · 1"), its state, an **Auto** switch and a **Resume** button.
- **OTHER SESSIONS** (with a count): the rest, for example "infra · autoscaling review · resumed 12m ago", with their
  **Auto** switch.
- **Auto** turns the automatic resume on or off for that terminal. oh-my-pi rows also have **Continue**: the resumed
  session goes on with its unfinished turn, and may run its tools again.
- Sessions Revive does not know yet show "not remembered" (or "Herdr Core") and, when possible, **Remember**.
- Click a row to close the window and go to that terminal.

### Recovery

**Recovery** in the header opens the recovery board: every session remembered on this computer, in groups, with a
filter button per group and its count (**All**, **Recoverable**, **Failed**, **Missing**, **Running**, **Saved**).

![The recovery board](images/revive-recovery.png)

- Each row shows the agent, the short ID, the terminal, where it ran and its folder, then the reason in the group's
  colour ("Terminal restarted", "Agent interrupted", "Working folder is missing.", "Active in this terminal").
- **Focus** closes the window and goes to the terminal. **Resume** (recoverable), **Retry** (failed) and **Forget**
  (missing: the folder or the session data is gone) act on one row.
- When a group has several rows, a button such as **Resume 2…** lists them first and asks to confirm ("Resume 2
  sessions?"). **Forget** always asks: it only removes Revive's record, terminals, conversations and snapshots stay.
- **Saved**: a record kept for a terminal where Herdr Core now sees another Codex session.
- **Back** returns to the main view, **Refresh** (**R**) reads the list again.

### Snapshots

**Snapshots** in the header keeps a group of sessions under a name, to reopen them later in new tabs, for example
before closing terminals or switching tasks. Snapshots are saved on this computer only; the conversations stay with
each agent.

![The snapshot list](images/revive-snapshots.png)

- The list shows each snapshot's name, date and number of sessions, with **View** and a trash button (**Delete**
  after a confirmation: "Delete this snapshot? The sessions stay intact.").
- **New snapshot**: a name (1 to 80 characters), the current sessions that will be saved, and **Save snapshot**.
- **View** opens a snapshot: each session with its agent, short ID, space, terminal, Git branch, model and folder,
  and a state (**Ready to check** before a restore).

![A snapshot opened](images/revive-snapshot.png)

- **Restore snapshot** asks Herdr for a new tab per session, in its saved folder. Each row then says what happened:
  **Open requested**, **Running** (already open elsewhere, skipped), **Skipped** with the reason (folder missing or
  unsafe, local session data unavailable, agent CLI unavailable…), or **Failed**. A request still pending can be
  cleared with **Clear pending request**, only if the agent did not start.
- From a remote space, restoring is disabled ("Switch to a local space to restore.").

### Fork into a Git worktree

For a running Codex session, **Fork into Worktree** (**W**) continues the conversation in a separate Git checkout, on
a new branch, so the fork's edits don't touch the original folder. Revive checks the Codex version first; other agents
don't offer it yet.

![Fork into Worktree](images/revive-worktree.png)

- The preview shows the current branch, the `HEAD` commit, the folder, and the staged, unstaged and untracked changes
  (**Local changes** or **Clean**): the fork starts from `HEAD`, local changes stay in the source folder.
- **NEW BRANCH**: the proposed name, editable. **DESTINATION**: a new folder next to the repository.
- **Create and fork** creates the branch and the worktree, then opens Codex there in a new tab. Two notifications
  follow: the worktree created, then whether the fork was verified.
- Back on the same terminal, **Review worktree fork** shows the saved branch, path and result, even after an
  interruption.

### Warn the agents

**Warn the agents** (**P**, in the footer) types the before-reboot message into every agent running on this computer,
as if it were typed by hand. A confirmation above the footer shows it first: "Send this message to 3 running agents?",
the message as it will be typed, and the agents it reaches ("Claude Code in acme-web · wishlist, …"), with **Cancel**
(**Esc**) and **Send**; opening **Snapshots** or **Recovery** closes it too. Agents waiting on a question are skipped.
The result lists the agents reached, and the ones not reached with why. The message itself is written on the [Revive
settings](#revive-settings) section.

![Warn the agents](images/revive-warn.png)

### Revive settings

The settings are a page of the [Volchan's Herd window](volchan-herd.md#revive): **Settings** on Revive's row in its Mods
section, **Revive settings** in the command palette, or **M** and the settings button here open it (this window
closes). The page says **Ready,
already active** or **Incomplete**, and holds:

- **AGENTS AND SHELL**: each agent Revive found with "Hooks in place", "Extension in place" or "Plugin in place" (or
  missing, in amber), the shells with "Startup block in place", and **Install** while something is missing ("Sets up
  what is missing, no Herdr restart").
- **AFTER A REBOOT**: **Send a message after a reboot** (off by default) and its text. Sent only on an automatic resume
  after a machine reboot (not a core restart, not a **Resume** in the window), as the first prompt of Claude Code,
  Codex, Cursor and Antigravity CLI.
- **BEFORE A REBOOT**: the text **Warn the agents** sends.
- Each text is saved as it is typed, and **Reset to default** puts the default back.

![Revive settings in Volchan's Herd](images/volchan-herd-revive.png)

### Empty state

**No sessions yet**: "Start an agent in a local terminal and send a message. Sessions appear here for recovery,
snapshots and forks.", with the agents installed here.

### Keyboard

**Esc** back or close · **R** refresh · **Enter** resume · **F** / **D** / **T** fork right, below or in a new tab ·
**W** fork into a worktree (Codex) · **P** warn the agents · **M** Revive settings (in Volchan's Herd). The window
refreshes every 4 seconds while open.

## Settings

- **Auto** per terminal, and **Continue** for oh-my-pi, in the window.
- Install and the reboot messages in the [Revive settings](#revive-settings) section of Volchan's Herd.
- `REVIVE_AUTO=0` in the environment turns the automatic resume off everywhere.
- Reboot messages are kept in `~/.local/state/herdr-revive/messages.json` (only what differs from the defaults);
  snapshots in the same `herdr-revive` folder.

## Troubleshooting

- **"Setup isn't complete"**: click **Install** (in the footer or in the Revive settings section). Run it again after
  installing a new agent.
- **"Couldn't run Revive"** (red note): Node.js is not installed or not on the `PATH` Herdr sees. Install Node.js 22
  or later and restart the terminal.
- **A session does not come back after a reboot**: it must have been remembered first (it needs one message), the
  shell block must be installed (footer **Ready**), and **Auto** must be on for that terminal. Use **Resume** in the
  window or in **Recovery**.
- **"Resume failed"**: open the window and try **Resume**, or **Retry** in **Recovery** once the terminal is ready.
- **Fork buttons disabled on a stopped session**: Revive could not check the conversation on this computer (folder
  moved, session data missing). Check the folder, then **Refresh**.
- **Nothing for a remote space**: Revive works on this computer only for now.

<!-- IMAGES:
revive-window.png: the window with the green "2 sessions came back" strip, a focused Claude Code session Running (chips --model opus, buttons Fork right / Below / New tab), NEEDS ATTENTION with 2 sessions (Codex lost, Claude Code interrupted, Resume buttons), OTHER SESSIONS with 2 rows and Auto switches, footer "Ready 3 agents · zsh" with Warn the agents and Refresh, settings button in the header. Neutral folder and space names.
revive-setup.png: footer "Setup isn't complete" with "Claude Code hooks missing · shell block missing" and the Install button, and the green "2 sessions came back" strip under the header.
revive-lost.png: the focused terminal card, Codex "Lost to a restart", with Resume and the fork buttons of a stopped session.
revive-recovery.png: the recovery board: filters with counts, Recoverable (2, Resume 2…), Missing (OpenCode, Forget), Running.
revive-snapshots.png: the snapshot list with two snapshots and New snapshot.
revive-snapshot.png: the "Billing release" snapshot opened, three sessions Ready to check, Restore snapshot.
revive-worktree.png: Fork into Worktree for a Codex session: branch, HEAD, change counts, new branch, destination, Create and fork.
revive-warn.png: the Warn the agents confirmation above the footer: the before-reboot message, the 3 running agents, Cancel and Send.
volchan-herd-revive.png: the Revive settings page of the Volchan's Herd window (Mods highlighted) (sidebar on the left): agents and shell, after-reboot switch and text, before-reboot text.
-->
